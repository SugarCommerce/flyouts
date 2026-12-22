/**
 * A panel in a real browser: a trigger opens it as a named dialog with
 * the record in it and focus inside; Tab and Shift+Tab stay in it;
 * Escape and the close button close it and hand focus back to the
 * trigger; a changed form asks before Escape throws the change away; and
 * a second trigger puts its own record in the panel. A drop-down in a
 * dialog over a panel keeps its arrow. The triggers, the
 * panels and the settings are drawn by the package (panel.php), the
 * script is the build, and the load route is answered here.
 *
 * Run:
 *   npm run test:browser
 *
 * Environment:
 *   PHP_BINARY   The PHP that draws the panels (default `php`).
 *   WP_CORE_DIR  The WordPress whose stylesheets are used (default: the
 *                one this package sits in).
 *   PW_CHANNEL   The browser channel (default `chrome`).
 */
import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const pkg = resolve( dirname( fileURLToPath( import.meta.url ) ), '../..' );
const drawn = JSON.parse(
	execFileSync( process.env.PHP_BINARY ?? 'php', [
		join( pkg, 'tests/browser/panel.php' ),
	] ).toString()
);
const SITE = 'https://example.test/wp-admin/';

/**
 * The WordPress whose admin stylesheets the page is built from.
 *
 * @return {string} Its root folder.
 */
function wordpress() {
	const candidates = [ process.env.WP_CORE_DIR ].filter( Boolean );

	for ( let dir = pkg; dirname( dir ) !== dir; dir = dirname( dir ) ) {
		candidates.push( dir );
	}

	const root = candidates.find( ( dir ) =>
		existsSync( join( dir, 'wp-admin/css/common.css' ) )
	);

	if ( ! root ) {
		throw new Error(
			'No WordPress found above this package: set WP_CORE_DIR to one.'
		);
	}

	return root;
}

const styles = [
	...[
		'wp-includes/css/dashicons.css',
		'wp-includes/css/buttons.css',
		'wp-admin/css/common.css',
		'wp-admin/css/forms.css',
	].map( ( file ) => join( wordpress(), file ) ),
	join( pkg, 'vendor/sugarcommerce/fields/assets/css/field-kit.css' ),
	join( pkg, 'vendor/sugarcommerce/fields/assets/css/fields-controls.css' ),
	join( pkg, 'assets/css/wp-flyout.css' ),
].map( ( file ) => `<style>${ readFileSync( file, 'utf8' ) }</style>` );

/**
 * WordPress's dom-ready and api-fetch, kept to what the script uses: the
 * load route answers with the record's panel, as the package drew it.
 */
const fakes = `window.wp = {
	domReady: ( fn ) => 'loading' === document.readyState
		? document.addEventListener( 'DOMContentLoaded', fn ) : fn(),
	apiFetch: ( options ) => {
		const body = JSON.parse( options.body || '{}' );
		const panels = ${ JSON.stringify( drawn.panels ) };
		return /\\/load$/.test( options.url ) && panels[ body.item_id ]
			? Promise.resolve( { success: true, html: panels[ body.item_id ] } )
			: Promise.reject( { code: 'rest_no_route', message: 'No route.', data: { status: 404 } } );
	},
};`;

const page = `<!doctype html><html><head><meta charset="utf-8">
	<meta name="viewport" content="width=device-width,initial-scale=1">
	${ styles.join( '' ) }<script>${ fakes }</script>
	</head><body class="wp-admin wp-core-ui js">
	<div id="wpwrap"><div id="wpcontent"><div id="wpbody"><div id="wpbody-content"><div class="wrap">
	<h1>Customers</h1><p>${ drawn.triggers }</p>
	</div></div></div></div></div>
	<script>${ drawn.inline }</script>
	<script id="${ drawn.handle }-js">${ readFileSync(
		join( pkg, 'assets/build/wp-flyout.js' ),
		'utf8'
	) }</script>
	</body></html>`;

/**
 * Open the screen, and a record's panel from its trigger.
 *
 * @param {import('@playwright/test').Page} browser The page.
 * @param {string}                          [name]  The trigger's text.
 * @return {Promise<import('@playwright/test').Locator>} The open panel.
 */
async function open( browser, name = 'Open Ada' ) {
	await browser.route( `${ SITE }**`, ( route ) =>
		route.fulfill( { contentType: 'text/html', body: page } )
	);
	await browser.goto( `${ SITE }admin.php?page=customers` );
	await browser.getByRole( 'button', { name } ).click();

	const dialog = browser.getByRole( 'dialog', { name: 'Customer' } );

	await expect( dialog ).toBeVisible();
	await expect( dialog.getByLabel( 'Name' ) ).toBeVisible();

	return dialog;
}

/**
 * Whether focus is somewhere in the panel.
 *
 * @param {import('@playwright/test').Locator} dialog The panel.
 * @return {Promise<boolean>} Whether it is.
 */
const focusIn = ( dialog ) =>
	dialog.evaluate( ( panel ) =>
		panel.contains( panel.ownerDocument.activeElement )
	);

test( 'a trigger opens its record in a named dialog, with focus in it', async ( {
	page: browser,
} ) => {
	const dialog = await open( browser );

	await expect( dialog.getByLabel( 'Name' ) ).toHaveValue( 'Ada Lovelace' );
	await expect( dialog ).toHaveAttribute( 'aria-modal', 'true' );
	await expect.poll( () => focusIn( dialog ) ).toBe( true );

	// On screen, inside the window.
	const box = await dialog.boundingBox();
	const width = browser.viewportSize().width;

	expect( box.x ).toBeGreaterThanOrEqual( 0 );
	expect( box.x + box.width ).toBeLessThanOrEqual( width + 1 );
} );

test( 'Tab and Shift+Tab stay inside the panel', async ( {
	page: browser,
} ) => {
	const dialog = await open( browser );
	const inside = () => focusIn( dialog );

	await expect.poll( inside ).toBe( true );

	for ( let press = 0; press < 8; press++ ) {
		await browser.keyboard.press( 'Tab' );
		expect( await inside() ).toBe( true );
	}

	for ( let press = 0; press < 8; press++ ) {
		await browser.keyboard.press( 'Shift+Tab' );
		expect( await inside() ).toBe( true );
	}
} );

test( 'Escape closes the panel and hands focus back to the trigger', async ( {
	page: browser,
} ) => {
	const dialog = await open( browser );

	await browser.keyboard.press( 'Escape' );

	await expect( dialog ).toBeHidden();
	await expect(
		browser.getByRole( 'button', { name: 'Open Ada' } )
	).toBeFocused();
} );

test( 'the close button closes the panel', async ( { page: browser } ) => {
	const dialog = await open( browser );

	await dialog.getByRole( 'button', { name: 'Close' } ).click();

	await expect( dialog ).toBeHidden();
	await expect(
		browser.getByRole( 'button', { name: 'Open Ada' } )
	).toBeFocused();
} );

test( 'a changed form asks before Escape throws the change away', async ( {
	page: browser,
} ) => {
	const dialog = await open( browser );

	await dialog.getByLabel( 'Name' ).fill( 'Ada King' );
	await browser.keyboard.press( 'Escape' );

	const ask = browser.getByRole( 'alertdialog' );

	await expect( ask ).toContainText( 'Discard unsaved changes?' );
	await ask.getByRole( 'button', { name: 'Keep editing' } ).click();

	await expect( dialog ).toBeVisible();
	await expect( dialog.getByLabel( 'Name' ) ).toHaveValue( 'Ada King' );

	await browser.keyboard.press( 'Escape' );
	await browser
		.getByRole( 'alertdialog' )
		.getByRole( 'button', { name: 'Discard changes' } )
		.click();

	await expect( dialog ).toBeHidden();
} );

test( 'another trigger puts its own record in the panel', async ( {
	page: browser,
} ) => {
	const dialog = await open( browser, 'Open Grace' );

	await expect( dialog.getByLabel( 'Name' ) ).toHaveValue( 'Grace Hopper' );
	await expect( browser.getByRole( 'dialog' ) ).toHaveCount( 1 );
} );

for ( const [ field, unit ] of [
	[ 'wait', 'select' ],
	[ 'depth', '.field-kit__dimension-unit--fixed' ],
] ) {
	test( `a number and its unit are one box: ${ field }`, async ( {
		page: browser,
	} ) => {
		const panel = await open( browser );
		const box = panel.locator( '.field-kit__dimension', {
			has: browser.locator( `[name^="${ field }["]` ),
		} );
		const edges = ( part ) =>
			part.evaluate( ( el ) => {
				const style = window.getComputedStyle( el );

				return {
					top: style.borderTopWidth,
					start: style.borderInlineStartWidth,
					end: style.borderInlineEndWidth,
					round: style.borderStartEndRadius,
					shadow: style.boxShadow,
				};
			} );
		const bare = { top: '0px', end: '0px', round: '0px', shadow: 'none' };
		const number = box.locator( 'input[type="number"]' );

		// One edge, around both; and one line, between them.
		expect( await edges( box ) ).toMatchObject( {
			top: '1px',
			start: '1px',
			end: '1px',
		} );
		expect( await edges( number ) ).toEqual( { ...bare, start: '0px' } );
		expect( await edges( box.locator( unit ) ) ).toEqual( {
			...bare,
			start: '1px',
		} );

		// And one ring, around both, whichever is being typed in.
		await number.focus();
		expect( ( await edges( number ) ).shadow ).toBe( 'none' );
		await expect
			.poll( async () => ( await edges( box ) ).shadow )
			.toContain( '3px' );
	} );
}

test( 'a drop-down in a dialog keeps its arrow, with room for it', async ( {
	page: browser,
} ) => {
	await browser.setContent(
		page.replace(
			'<h1>Customers</h1>',
			`<div class="wp-flyout-prompt"><select class="wp-flyout-prompt-control"><option>The Studio</option></select></div>`
		)
	);

	const select = browser.locator( 'select.wp-flyout-prompt-control' );

	await expect( select ).toHaveCSS( 'background-image', /svg/ );
	await expect( select ).toHaveCSS( 'background-repeat', 'no-repeat' );
	await expect( select ).toHaveCSS( 'padding-right', '28px' );
} );
