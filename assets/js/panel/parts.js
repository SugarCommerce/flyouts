/**
 * Parts of a panel shown by a field's value (PHP: Parts, a flyout's
 * `show_parts`, printed on the panel as `data-flyout-parts`).
 *
 * Hidden by a rule, never taken out: the panel names the parts its value
 * does not show on itself (`data-flyout-without`), and a rule per part --
 * written once for each configuration, into the page's head -- hides that
 * part's fields, cards and tabs. Everything stays in the form and is posted
 * with it, and a repeater row added later is covered by the same rule.
 */

import { all, on } from '../lib/dom';

const ATTR = 'data-flyout-without';

/**
 * A value safe inside a CSS attribute selector's quotes.
 *
 * @param {string} value The value.
 * @return {string} Escaped.
 */
const quoted = ( value ) => String( value ).replace( /["\\]/g, '\\$&' );

/**
 * A short name for a configuration, the same for the same text.
 *
 * @param {string} text The configuration as printed.
 * @return {string} Its key.
 */
export function keyOf( text ) {
	let hash = 0;

	for ( let i = 0; i < text.length; i++ ) {
		hash = ( hash * 31 + text.charCodeAt( i ) ) % 2147483647;
	}

	return hash.toString( 36 );
}

/**
 * A panel's configuration, if it has one.
 *
 * @param {Element} flyout The panel.
 * @return {Object|null} What PHP printed.
 */
function configOf( flyout ) {
	try {
		return JSON.parse( flyout.getAttribute( 'data-flyout-parts' ) || '' );
	} catch {
		return null;
	}
}

/**
 * The rules that hide each part of a configuration.
 *
 * @param {Object} config The configuration.
 * @param {string} key    Its key, which scopes the rules to its panels.
 * @return {string} The stylesheet.
 */
export function rulesFor( config, key ) {
	return Object.keys( config.parts || {} )
		.map( ( part ) => {
			const where = config.parts[ part ] || {};
			const scope = `.wp-flyout[data-flyout-parts-key="${ key }"][${ ATTR }~="${ quoted(
				part
			) }"] `;
			const selectors = [];

			( where.fields || [] ).forEach( ( name ) => {
				const field = `[data-field-key="${ quoted( name ) }"]`;

				selectors.push( `${ scope }.field-kit__field${ field }` );
				selectors.push(
					`${ scope }.wp-flyout-field:has(> ${ field })`
				);

				// A fold in a repeater's rows, with everything in it.
				selectors.push( `${ scope }.field-kit__accordion${ field }` );
			} );

			( where.sections || [] ).forEach( ( name ) =>
				selectors.push( `${ scope }.wp-flyout-section--${ name }` )
			);

			( where.tabs || [] ).forEach( ( name ) => {
				selectors.push(
					`${ scope }.wp-flyout-tab[data-tab="${ quoted( name ) }"]`
				);
				selectors.push( `${ scope }#tab-${ name }` );
			} );

			return selectors.length
				? selectors.join( ',\n' ) + ' { display: none !important; }'
				: '';
		} )
		.filter( Boolean )
		.join( '\n' );
}

/**
 * The field's value: the ticked choice, the selected option, the text.
 *
 * @param {Element} flyout The panel.
 * @param {string}  field  The field's key.
 * @return {string|null} Its value, or null for none.
 */
function valueOf( flyout, field ) {
	const box = flyout.querySelector(
		`.field-kit__field[data-field-key="${ quoted( field ) }"]`
	);

	if ( ! box ) {
		return null;
	}

	const choices = box.querySelectorAll(
		'input[type="radio"], input[type="checkbox"]'
	);

	if ( choices.length ) {
		const ticked = Array.from( choices ).find( ( input ) => input.checked );

		return ticked ? ticked.value : null;
	}

	const control = box.querySelector( 'select, input, textarea' );

	return control ? control.value : null;
}

/**
 * Name the parts the panel's value does not show, on the panel; tell the
 * mirror fields; and move off a tab that has just gone.
 *
 * @param {Element|null} flyout The panel.
 * @return {string[]} The parts hidden.
 */
export function applyParts( flyout ) {
	const config = flyout ? configOf( flyout ) : null;

	if ( ! config || ! config.field || ! config.parts ) {
		return [];
	}

	const text = flyout.getAttribute( 'data-flyout-parts' );
	const key = keyOf( text );
	const id = `wp-flyout-parts-${ key }`;

	if ( ! document.getElementById( id ) ) {
		const style = document.createElement( 'style' );

		style.id = id;
		style.textContent = rulesFor( config, key );
		document.head.appendChild( style );
	}

	const values = config.values || {};
	const value = valueOf( flyout, config.field );
	const shows =
		( null !== value && values[ value ] ) ||
		values[ config.fallback ] ||
		[];
	const without = Object.keys( config.parts ).filter(
		( part ) => -1 === shows.indexOf( part )
	);

	flyout.setAttribute( 'data-flyout-parts-key', key );
	flyout.setAttribute( ATTR, without.join( ' ' ) );

	// What a row's summary or a condition reads. Told as a change, so
	// whatever reads it reads it again.
	if ( config.mirror ) {
		const held = without.length ? ` ${ without.join( ' ' ) } ` : ' ';
		const mirrors = `.field-kit__field[data-field-key="${ quoted(
			config.mirror
		) }"] input`;

		flyout.querySelectorAll( mirrors ).forEach( ( input ) => {
			if ( input.value === held ) {
				return;
			}

			input.value = held;
			input.dispatchEvent(
				new window.Event( 'change', { bubbles: true } )
			);
		} );

		// And the row a new one is copied from, so a row added after the
		// value was changed starts as the rest are.
		flyout
			.querySelectorAll( 'template' )
			.forEach( ( template ) =>
				template.content
					.querySelectorAll( mirrors )
					.forEach( ( input ) => input.setAttribute( 'value', held ) )
			);
	}

	// Off a tab that has just gone: to the first one left. Read from the
	// configuration, not the page, so it holds before the panel is shown.
	const gone = without.flatMap( ( part ) => config.parts[ part ].tabs || [] );
	const tabs = Array.from( flyout.querySelectorAll( '.wp-flyout-tab' ) );
	const active = tabs.find( ( tab ) => tab.classList.contains( 'active' ) );

	if ( active && gone.includes( active.getAttribute( 'data-tab' ) ) ) {
		const first = tabs.find(
			( tab ) => ! gone.includes( tab.getAttribute( 'data-tab' ) )
		);

		if ( first ) {
			first.click();
		}
	}

	return without;
}

/**
 * Follow the field in every panel with parts, now and later.
 */
export function bindParts() {
	on(
		document,
		'change',
		'[data-flyout-parts] [data-field-key]',
		( event ) => {
			const flyout = event.target.closest( '[data-flyout-parts]' );
			const config = configOf( flyout );
			const box =
				config &&
				event.target.closest(
					`.field-kit__field[data-field-key="${ quoted( config.field ) }"]`
				);

			if ( box ) {
				applyParts( flyout );
			}
		}
	);

	all( '.wp-flyout[data-flyout-parts]' ).forEach( applyParts );
}
