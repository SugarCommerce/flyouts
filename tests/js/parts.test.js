/**
 * Parts of a panel shown by a field's value: the rule per part, the parts
 * named on the panel as the field changes, the mirror told, and the panel
 * moved off a tab that has gone.
 */

import { beforeAll, expect, test } from 'vitest';

import { applyParts, bindParts, rulesFor } from '../../assets/js/panel/parts';

const CONFIG = {
	field: 'type',
	parts: {
		files: { fields: [ 'files' ] },
		previews: { sections: [ 'gallery' ] },
		specs: { tabs: [ 'specs' ] },
	},
	values: {
		download: [ 'files', 'previews', 'specs' ],
		service: [ 'previews' ],
	},
	fallback: 'download',
	mirror: 'hidden_parts',
};

/**
 * A panel with the Type cards, two tabs, a card and two price rows.
 *
 * @param {string} type The ticked type, or '' for none.
 * @return {Element} The panel.
 */
const draw = ( type ) => {
	const radio = ( value ) =>
		`<input type="radio" name="type" value="${ value }"${
			value === type ? ' checked' : ''
		}>`;
	const row =
		'<div class="field-kit__field" data-field-key="hidden_parts"><input type="hidden" value=" "></div>';

	document.body.innerHTML =
		`<div class="wp-flyout" id="p" data-flyout-parts='${ JSON.stringify(
			CONFIG
		) }'>` +
		'<button class="wp-flyout-tab" data-tab="details">D</button><button class="wp-flyout-tab active" data-tab="specs">S</button>' +
		`<div class="field-kit__field field-kit__field--card_choice" data-field-key="type">${ radio(
			'download'
		) }${ radio( 'service' ) }</div>` +
		'<div class="wp-flyout-section--gallery"></div>' +
		row +
		row +
		'</div>';

	return document.getElementById( 'p' );
};

beforeAll( bindParts );

test( 'each part has a rule, scoped to the panels it is configured for', () => {
	const rules = rulesFor( CONFIG, 'k' );

	expect( rules ).toContain(
		'.wp-flyout[data-flyout-parts-key="k"][data-flyout-without~="files"] .field-kit__field[data-field-key="files"]'
	);
	expect( rules ).toContain(
		'.wp-flyout[data-flyout-parts-key="k"][data-flyout-without~="files"] .wp-flyout-field:has(> [data-field-key="files"])'
	);
	expect( rules ).toContain(
		'[data-flyout-without~="files"] .field-kit__accordion[data-field-key="files"]'
	);
	expect( rules ).toContain(
		'[data-flyout-without~="previews"] .wp-flyout-section--gallery'
	);
	expect( rules ).toContain(
		'[data-flyout-without~="specs"] .wp-flyout-tab[data-tab="specs"]'
	);
	expect( rules ).toContain( '[data-flyout-without~="specs"] #tab-specs' );
	expect( rules.split( '{ display: none !important; }' ) ).toHaveLength( 4 );
} );

test( 'the value names what it hides; the mirror is told; a gone tab is left', () => {
	const flyout = draw( 'service' );
	const told = [];
	let clicked = '';

	flyout
		.querySelectorAll( '[data-field-key="hidden_parts"] input' )
		.forEach( ( input ) =>
			input.addEventListener( 'change', () => told.push( input.value ) )
		);
	flyout
		.querySelector( '[data-tab="details"]' )
		.addEventListener( 'click', () => ( clicked = 'details' ) );

	expect( applyParts( flyout ) ).toEqual( [ 'files', 'specs' ] );
	expect( flyout.getAttribute( 'data-flyout-without' ) ).toBe(
		'files specs'
	);
	expect( told ).toEqual( [ ' files specs ', ' files specs ' ] );
	expect( clicked ).toBe( 'details' );

	const key = flyout.getAttribute( 'data-flyout-parts-key' );

	expect( document.getElementById( `wp-flyout-parts-${ key }` ) ).not.toBe(
		null
	);
} );

test( 'changing the field shows the parts again; nothing ticked is the fallback', () => {
	const flyout = draw( '' );

	expect( applyParts( flyout ) ).toEqual( [] );

	const service = flyout.querySelector( 'input[value="service"]' );

	service.checked = true;
	service.dispatchEvent( new window.Event( 'change', { bubbles: true } ) );
	expect( flyout.getAttribute( 'data-flyout-without' ) ).toBe(
		'files specs'
	);

	const download = flyout.querySelector( 'input[value="download"]' );

	download.checked = true;
	download.dispatchEvent( new window.Event( 'change', { bubbles: true } ) );
	expect( flyout.getAttribute( 'data-flyout-without' ) ).toBe( '' );
	expect(
		flyout.querySelector( '[data-field-key="hidden_parts"] input' ).value
	).toBe( ' ' );
} );

test( 'a row added later starts told what the rest are', () => {
	const flyout = draw( 'service' );
	const template = document.createElement( 'template' );

	template.innerHTML =
		'<li><div class="field-kit__field" data-field-key="hidden_parts"><input type="hidden" value=" "></div></li>';
	flyout.appendChild( template );
	applyParts( flyout );

	const row = template.content.cloneNode( true );

	expect( row.querySelector( 'input' ).value ).toBe( ' files specs ' );
} );

test( 'one stylesheet for the same configuration, however many panels', () => {
	applyParts( draw( 'service' ) );
	applyParts( draw( 'download' ) );

	expect(
		document.head.querySelectorAll( 'style[id^="wp-flyout-parts-"]' )
	).toHaveLength( 1 );
} );

test( 'a panel with no parts is left alone', () => {
	document.body.innerHTML = '<div class="wp-flyout" id="q"></div>';

	expect( applyParts( document.getElementById( 'q' ) ) ).toEqual( [] );
	expect(
		document.getElementById( 'q' ).hasAttribute( 'data-flyout-without' )
	).toBe( false );
} );
