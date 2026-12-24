/**
 * The manager: a trigger loads a record into a panel, which asks before it
 * throws a change away, saves, runs its actions and steps to its
 * neighbours. Against a stand-in for the REST routes (support/server.js),
 * with jQuery on the page as it is in the admin, listening the way the
 * plugins that use the panels do.
 */

import jQuery from 'jquery';
import {
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
	vi,
} from 'vitest';

import { init } from '../../assets/js/manager/init';
import {
	keyIsTaken,
	neighbours,
	position,
} from '../../assets/js/manager/steps';
import { bindAlerts } from '../../assets/js/lib/alert';
import { reload, go } from '../../assets/js/lib/page';
import { watchEscape } from '../../assets/js/panel/escape';
import panel from '../../assets/js/panel/panel';
import { layout } from './support/layout';
import { panel as drawn, trigger } from './support/panels';
import { flush, publish, server } from './support/server';

const rest = vi.hoisted( () => ( { fetch: null } ) );

vi.mock( '@wordpress/api-fetch', () => ( {
	default: ( options ) => rest.fetch( options ),
} ) );

vi.mock( '../../assets/js/lib/page', () => ( {
	reload: vi.fn(),
	go: vi.fn(),
} ) );

let routes;
let heard;

beforeAll( () => {
	layout();
	watchEscape();
	panel.init();
	init();
	bindAlerts();
	window.jQuery = jQuery;
} );

beforeEach( () => {
	vi.useFakeTimers();
	publish();
	routes = server();
	rest.fetch = routes.fetch;
	routes.answer( '/load', ( body ) => ( {
		success: true,
		html: drawn( { id: String( body.item_id ) } ),
	} ) );
	panel.active = [];
	panel.openers = {};
	document.body.innerHTML = `<table>${ [ 7, 8, 9 ]
		.map( ( id ) => `<tr><td>${ trigger( id ) }</td></tr>` )
		.join( '' ) }</table>${ trigger( '' ) }`;

	// Listening the way SugarCart and the fields package do.
	heard = [];
	jQuery( document ).on(
		'wpflyout:opened wpflyout:closed wpflyout:dirty wpflyout:row-action wpflyout:menu-action wpflyout:prompt-action',
		function ( event, ...args ) {
			heard.push( [ event.type, event.target, ...args ] );
		}
	);
	reload.mockClear();
	go.mockClear();
} );

afterEach( () => {
	jQuery( document ).off();
	vi.runOnlyPendingTimers();
	vi.useRealTimers();
} );

/**
 * Click a record's trigger and wait for its panel.
 *
 * @param {number} id The record.
 * @return {Promise<HTMLElement>} The panel.
 */
const open = async ( id = 7 ) => {
	document.querySelector( `.wp-flyout-trigger[data-id="${ id }"]` ).click();
	await flush( vi );

	return document.getElementById( `wp-flyout-order-${ id }` );
};

/**
 * Type into a field as a person would: set it, then say so.
 *
 * @param {HTMLInputElement} input The field.
 * @param {string}           value What is typed.
 */
const type = ( input, value ) => {
	input.value = value;
	input.dispatchEvent( new Event( 'input', { bubbles: true } ) );
};

/**
 * The events of one name that were heard, in order.
 *
 * @param {string} wanted The event's name.
 * @return {Array} Each as `[ name, target, ...args ]`.
 */
const heardOf = ( wanted ) => heard.filter( ( [ name ] ) => name === wanted );

describe( 'opening', () => {
	test( 'a trigger shows a placeholder at once, then the record in its place', async () => {
		document.querySelector( '.wp-flyout-trigger[data-id="8"]' ).click();

		const placeholder = document.querySelector( '.wp-flyout-loading' );

		expect( placeholder.classList.contains( 'wp-flyout-large' ) ).toBe(
			true
		);
		expect(
			placeholder.querySelector( '.wp-flyout-loading-text' ).textContent
		).toBe( 'Loading…' );
		expect(
			placeholder.querySelectorAll( '.wp-flyout-step' )
		).toHaveLength( 2 );

		await flush( vi );

		const flyout = document.getElementById( 'wp-flyout-order-8' );

		expect( document.querySelector( '.wp-flyout-loading' ) ).toBeNull();
		expect( flyout.classList.contains( 'active' ) ).toBe( true );
		expect( routes.calls[ 0 ].body ).toEqual( {
			manager: 'shop',
			flyout: 'order',
			item_id: '8',
		} );
		expect(
			flyout
				.querySelector( '.wp-flyout-close' )
				.getAttribute( 'aria-label' )
		).toBe( 'Close' );
		expect( flyout.querySelector( '.wp-flyout-prev' ).disabled ).toBe(
			false
		);
		expect( flyout.querySelector( '.wp-flyout-next' ).disabled ).toBe(
			false
		);
		expect(
			flyout.querySelector( ':scope > .wp-flyout-toast[role="status"]' )
		).not.toBeNull();
		// Nothing changed yet, on a record that exists.
		expect( flyout.querySelector( '.wp-flyout-save' ).disabled ).toBe(
			true
		);
		expect(
			heardOf( 'wpflyout:opened' ).map( ( [ , , detail ] ) => detail.id )
		).toContain( 'wp-flyout-order-8' );
	} );

	test( 'a new record’s Save is live from the start, and it has no arrows', async () => {
		routes.answer( '/load', { success: true, html: drawn( { id: '' } ) } );
		document.querySelector( '.wp-flyout-trigger:not([data-id])' ).click();
		await flush( vi );

		const flyout = document.getElementById( 'wp-flyout-order-' );

		expect( flyout.querySelector( '.wp-flyout-save' ).disabled ).toBe(
			false
		);
		expect( flyout.querySelector( '.wp-flyout-step' ) ).toBeNull();
		expect( routes.calls[ 0 ].body.item_id ).toBe( 0 );
	} );

	test( 'a record that will not load says so in the panel', async () => {
		routes.refuse( '/load', {
			code: 'nope',
			message: 'Not yours.',
			data: { status: 403 },
		} );
		document.querySelector( '.wp-flyout-trigger[data-id="7"]' ).click();
		await flush( vi );

		const flyout = document.querySelector( '.wp-flyout' );

		expect( flyout.querySelector( '.wp-flyout-title' ).textContent ).toBe(
			'This could not be opened'
		);
		expect(
			flyout.querySelector( '.wp-flyout-alert .alert-message' )
				.textContent
		).toBe( 'Not yours.' );
		expect( document.activeElement ).toBe(
			flyout.querySelector( '.wp-flyout-close' )
		);
	} );

	test( 'an answer overtaken by a newer question is dropped', async () => {
		let first;

		rest.fetch = ( options ) =>
			JSON.parse( options.body ).item_id === '7'
				? new Promise( ( resolve ) => ( first = resolve ) )
				: routes.fetch( options );

		document.querySelector( '.wp-flyout-trigger[data-id="7"]' ).click();
		document.querySelector( '.wp-flyout-trigger[data-id="9"]' ).click();
		await flush( vi );
		first( { success: true, html: drawn( { id: '7' } ) } );
		await flush( vi );

		expect( document.getElementById( 'wp-flyout-order-7' ) ).toBeNull();
		expect( document.getElementById( 'wp-flyout-order-9' ) ).not.toBeNull();
	} );

	test( 'the panel’s scripts are made again so they run, and its templates are left alone', async () => {
		routes.answer( '/load', {
			success: true,
			html: drawn( {
				extra: '<script class="run" data-x="1">window.ranByPanel = 1;</script><script type="text/template" class="tpl">{{name}}</script>',
			} ),
		} );

		const made = vi.spyOn( document, 'createElement' );

		await open();

		const scripts = made.mock.results
			.map( ( result ) => result.value )
			.filter( ( element ) => 'SCRIPT' === element.tagName );

		made.mockRestore();

		// jsdom runs no scripts; a browser runs one that is made, not parsed.
		expect( scripts ).toHaveLength( 1 );
		expect( scripts[ 0 ].isConnected ).toBe( true );
		expect( scripts[ 0 ].className ).toBe( 'run' );
		expect( scripts[ 0 ].dataset.x ).toBe( '1' );
		expect( scripts[ 0 ].textContent ).toBe( 'window.ranByPanel = 1;' );
		expect( document.querySelector( '.tpl' ).textContent ).toBe(
			'{{name}}'
		);
	} );

	test( 'the fields package starts on the markup, and stops when it closes', async () => {
		const fields = { init: vi.fn(), destroy: vi.fn() };

		window.SugarCommerceFields = {
			'sugarcommerce-fields': { modules: fields },
		};
		const flyout = await open();

		expect( fields.init ).toHaveBeenCalledWith( flyout );
		panel.close( flyout.id );
		expect( fields.destroy ).toHaveBeenCalledWith( flyout );
		delete window.SugarCommerceFields;
	} );
} );

describe( 'unsaved changes', () => {
	test( 'a change marks the panel dirty once, and the fields guard hears it', async () => {
		const flyout = await open();

		type( flyout.querySelector( '[name="name"]' ), 'Grace' );
		await flush( vi );
		type( flyout.querySelector( '[name="name"]' ), 'Grace Hopper' );
		await flush( vi );

		expect( flyout.classList.contains( 'is-dirty' ) ).toBe( true );
		expect( flyout.querySelector( '.wp-flyout-save' ).disabled ).toBe(
			false
		);
		expect( heardOf( 'wpflyout:dirty' ) ).toEqual( [
			[ 'wpflyout:dirty', flyout, true ],
		] );

		// Put back as it was: nothing to lose, and the guard is told.
		type( flyout.querySelector( '[name="name"]' ), 'Ada' );
		await flush( vi );

		expect( flyout.classList.contains( 'is-dirty' ) ).toBe( false );
		expect(
			heardOf( 'wpflyout:dirty' ).map( ( [ , , dirty ] ) => dirty )
		).toEqual( [ true, false ] );
	} );

	test( 'closing a changed panel asks; Keep editing keeps it, Discard closes it', async () => {
		const flyout = await open();

		type( flyout.querySelector( '[name="name"]' ), 'Grace' );
		await flush( vi );
		flyout.querySelector( '.wp-flyout-close' ).click();

		const bar = flyout.querySelector( '.wp-flyout-confirm' );

		expect( bar.getAttribute( 'role' ) ).toBe( 'alertdialog' );
		expect(
			bar.nextElementSibling.classList.contains( 'wp-flyout-footer' )
		).toBe( true );
		expect( document.activeElement ).toBe(
			bar.querySelector( '.wp-flyout-confirm-cancel' )
		);
		expect(
			bar
				.querySelector( '.wp-flyout-confirm-accept' )
				.classList.contains( 'field-kit__button--delete' )
		).toBe( true );
		expect( panel.active ).toEqual( [ flyout.id ] );

		bar.querySelector( '.wp-flyout-confirm-cancel' ).click();
		await flush( vi );
		expect( flyout.querySelector( '.wp-flyout-confirm' ) ).toBeNull();
		expect( panel.active ).toEqual( [ flyout.id ] );

		flyout.querySelector( '.wp-flyout-cancel' ).click();
		flyout.querySelector( '.wp-flyout-confirm-accept' ).click();
		await flush( vi );

		expect( panel.active ).toEqual( [] );
		expect( heardOf( 'wpflyout:closed' ) ).toHaveLength( 1 );
	} );

	test( 'a panel that does not ask closes with its changes, unasked', async () => {
		const flyout = await open();

		flyout.classList.add( 'wp-flyout-no-discard-prompt' );
		type( flyout.querySelector( '[name="name"]' ), 'Grace' );
		await flush( vi );
		flyout.querySelector( '.wp-flyout-close' ).click();
		await flush( vi );

		expect( flyout.querySelector( '.wp-flyout-confirm' ) ).toBeNull();
		expect( panel.active ).toEqual( [] );
	} );

	test( 'Escape answers the question no, and does not close the panel too', async () => {
		const flyout = await open();

		type( flyout.querySelector( '[name="name"]' ), 'Grace' );
		await flush( vi );
		document.dispatchEvent(
			new KeyboardEvent( 'keydown', { key: 'Escape', bubbles: true } )
		);

		const cancel = flyout.querySelector( '.wp-flyout-confirm-cancel' );

		cancel.dispatchEvent(
			new KeyboardEvent( 'keydown', {
				key: 'Escape',
				bubbles: true,
				cancelable: true,
			} )
		);
		await flush( vi );

		expect( flyout.querySelector( '.wp-flyout-confirm' ) ).toBeNull();
		expect( panel.active ).toEqual( [ flyout.id ] );
	} );

	test( 'stepping away from a change asks first', async () => {
		const flyout = await open();

		type( flyout.querySelector( '[name="name"]' ), 'Grace' );
		await flush( vi );
		flyout.querySelector( '.wp-flyout-next' ).click();
		await flush( vi );

		expect( routes.calls ).toHaveLength( 1 );
		flyout.querySelector( '.wp-flyout-confirm-accept' ).click();
		await flush( vi );
		expect( document.getElementById( 'wp-flyout-order-8' ) ).not.toBeNull();
	} );

	test( 'a forced close does not ask, and lets go of the panel', async () => {
		const fields = { init: vi.fn(), destroy: vi.fn() };

		window.SugarCommerceFields = {
			'sugarcommerce-fields': { modules: fields },
		};
		const flyout = await open();

		type( flyout.querySelector( '[name="name"]' ), 'Grace' );
		await flush( vi );
		panel.close( flyout.id, { force: true } );

		expect( flyout.querySelector( '.wp-flyout-confirm' ) ).toBeNull();
		expect( fields.destroy ).toHaveBeenCalledWith( flyout );
		delete window.SugarCommerceFields;
	} );

	test( 'an action that asks for the panel again asks first, when there is a change', async () => {
		routes.answer( '/action', { success: true, refresh_flyout: true } );
		const flyout = await open();

		type( flyout.querySelector( '[name="name"]' ), 'Grace' );
		await flush( vi );
		flyout
			.querySelector( 'form' )
			.insertAdjacentHTML(
				'beforeend',
				'<button type="button" class="wp-flyout-row-action" data-action="x">X</button>'
			);
		flyout.querySelector( '.wp-flyout-row-action' ).click();
		await flush( vi );

		expect( routes.calls.map( ( c ) => c.route ) ).toEqual( [
			'/load',
			'/action',
		] );
		expect( flyout.querySelector( '.wp-flyout-confirm' ) ).not.toBeNull();
	} );

	test( 'a link in the menu asks before it leaves a change behind', async () => {
		routes.answer( '/load', {
			success: true,
			html: drawn( {
				menu: '<a class="wp-flyout-menu-item" role="menuitem" href="/elsewhere">Elsewhere</a>',
			} ),
		} );
		const flyout = await open();

		type( flyout.querySelector( '[name="name"]' ), 'Grace' );
		await flush( vi );
		flyout.querySelector( '.wp-flyout-menu-item' ).click();
		flyout.querySelector( '.wp-flyout-confirm-accept' ).click();
		await flush( vi );

		expect( go ).toHaveBeenCalledWith( '/elsewhere' );
	} );
} );

describe( 'saving', () => {
	test( 'a required field left empty is marked and focused, and nothing is sent', async () => {
		const flyout = await open();

		type( flyout.querySelector( '[name="name"]' ), '' );
		await flush( vi );
		flyout.querySelector( '.wp-flyout-save' ).click();

		expect(
			flyout
				.querySelector( '[name="name"]' )
				.classList.contains( 'error' )
		).toBe( true );
		expect( document.activeElement ).toBe(
			flyout.querySelector( '[name="name"]' )
		);
		expect(
			flyout.querySelector( '.wp-flyout-alert .alert-message' )
				.textContent
		).toBe( 'Please fill in all required fields.' );
		expect( routes.calls.map( ( c ) => c.route ) ).toEqual( [ '/load' ] );

		type( flyout.querySelector( '[name="name"]' ), 'G' );
		expect(
			flyout
				.querySelector( '[name="name"]' )
				.classList.contains( 'error' )
		).toBe( false );
	} );

	test( 'sends the form, says Saved, closes and loads the page again', async () => {
		routes.answer( '/save', { success: true } );
		const flyout = await open();

		type( flyout.querySelector( '[name="total"]' ), '12' );
		await flush( vi );
		document.dispatchEvent(
			new KeyboardEvent( 'keydown', {
				key: 's',
				metaKey: true,
				bubbles: true,
				cancelable: true,
			} )
		);

		expect(
			flyout
				.querySelector( '.wp-flyout-save' )
				.classList.contains( 'is-busy' )
		).toBe( true );
		await flush( vi );

		expect( routes.calls[ 1 ] ).toMatchObject( {
			route: '/save',
			body: {
				manager: 'shop',
				flyout: 'order',
				item_id: '7',
				form_data: { id: '7', name: 'Ada', total: '12' },
			},
		} );
		expect( flyout.querySelector( '.wp-flyout-toast' ).textContent ).toBe(
			'Saved'
		);
		expect( reload ).toHaveBeenCalledTimes( 1 );
		// Closed whatever was asked: it was saved.
		expect( panel.active ).toEqual( [] );
		expect(
			heardOf( 'wpflyout:dirty' ).map( ( [ , , dirty ] ) => dirty )
		).toEqual( [ true, false ] );
	} );

	test( 'a trigger that names a view loads and saves in it', async () => {
		routes.answer( '/save', { success: true } );
		document.body.innerHTML = trigger( 5, 'data-view="quick"' );

		const flyout = await open( 5 );

		type( flyout.querySelector( '[name="total"]' ), '12' );
		await flush( vi );
		flyout.querySelector( '.wp-flyout-save' ).click();
		await flush( vi );

		expect( routes.calls.map( ( c ) => [ c.route, c.body.view ] ) ).toEqual(
			[
				[ '/load', 'quick' ],
				[ '/save', 'quick' ],
			]
		);
	} );

	test( 'a trigger that names none leaves the view to the server', async () => {
		routes.answer( '/save', { success: true } );
		const flyout = await open();

		type( flyout.querySelector( '[name="total"]' ), '12' );
		await flush( vi );
		flyout.querySelector( '.wp-flyout-save' ).click();
		await flush( vi );

		expect( routes.calls.map( ( c ) => 'view' in c.body ) ).toEqual( [
			false,
			false,
		] );
	} );

	test( 'an error that names a field is said under it, in its tab', async () => {
		routes.refuse( '/save', {
			code: 'too_low',
			message: 'A total cannot be negative.',
			data: { status: 400, field: 'total' },
		} );
		const flyout = await open();
		const total = flyout.querySelector( '[name="total"]' );

		total.setAttribute( 'aria-describedby', 'note' );
		type( total, '-1' );
		await flush( vi );
		flyout.querySelector( '.wp-flyout-save' ).click();
		await flush( vi );

		const error = flyout.querySelector( '.wp-flyout-field-error' );

		expect( error.textContent ).toBe( 'A total cannot be negative.' );
		expect( error.getAttribute( 'role' ) ).toBe( 'alert' );
		expect( total.getAttribute( 'aria-invalid' ) ).toBe( 'true' );
		expect( total.getAttribute( 'aria-describedby' ) ).toBe(
			'note ' + error.id
		);
		expect( document.activeElement ).toBe( total );
		expect( flyout.querySelector( '.wp-flyout-alert' ) ).toBeNull();
		expect( reload ).not.toHaveBeenCalled();

		type( total, '1' );
		expect( flyout.querySelector( '.wp-flyout-field-error' ) ).toBeNull();
		expect( total.getAttribute( 'aria-describedby' ) ).toBe( 'note' );
		expect( total.hasAttribute( 'aria-invalid' ) ).toBe( false );
	} );

	test( 'an error inside the fields package’s wrapper goes inside it; an unknown field goes to the top', async () => {
		routes.answer( '/save', {
			success: false,
			message: 'No.',
			data: { fields: { name: 'Who?', nowhere: 'Lost.' } },
		} );
		const flyout = await open();

		type( flyout.querySelector( '[name="total"]' ), '3' );
		await flush( vi );
		flyout.querySelector( '.wp-flyout-save' ).click();
		await flush( vi );

		expect(
			flyout.querySelector( '.field-kit__field > .wp-flyout-field-error' )
				.textContent
		).toBe( 'Who?' );
		expect(
			flyout.querySelector( '.wp-flyout-alert .alert-message' )
				.textContent
		).toBe( 'Lost.' );
	} );

	test( 'an error about a field in a repeater’s row is said there, with the row and its tab open', async () => {
		routes.refuse( '/save', {
			code: 'too_low',
			message: 'That is too little.',
			data: { status: 400, field: 'prices[1][amount]' },
		} );
		const flyout = await open();
		const total = flyout.querySelector( '[name="total"]' );
		const row = ( at ) =>
			`<li class="field-kit__repeater-row is-closed"><button type="button" class="field-kit__repeater-toggle"></button>` +
			`<button type="button" aria-controls="more-${ at }"></button><div id="more-${ at }" hidden>` +
			`<div class="field-kit__field" data-field-key="amount"><input name="prices[${ at }][amount]" value="1"></div></div></li>`;

		total
			.closest( 'form' )
			.insertAdjacentHTML(
				'beforeend',
				`<div class="wp-flyout-field"><ul>${ row( 0 ) }${ row( 1 ) }</ul></div>`
			);

		const rows = flyout.querySelectorAll( '.field-kit__repeater-row' );

		rows.forEach( ( each ) => {
			const [ toggle, tab ] = each.querySelectorAll( 'button' );

			toggle.addEventListener( 'click', () =>
				each.classList.toggle( 'is-closed' )
			);
			tab.addEventListener( 'click', () => {
				each.querySelector( 'div' ).hidden = false;
			} );
		} );

		type( total, '3' );
		await flush( vi );
		flyout.querySelector( '.wp-flyout-save' ).click();
		await flush( vi );

		const amount = rows[ 1 ].querySelector( 'input' );

		expect(
			rows[ 1 ].querySelector(
				'[data-field-key="amount"] > .wp-flyout-field-error'
			).textContent
		).toBe( 'That is too little.' );
		expect(
			flyout.querySelectorAll( '.wp-flyout-field-error' )
		).toHaveLength( 1 );
		expect( rows[ 1 ].classList.contains( 'is-closed' ) ).toBe( false );
		expect( rows[ 1 ].querySelector( 'div' ).hidden ).toBe( false );
		expect( rows[ 0 ].classList.contains( 'is-closed' ) ).toBe( true );
		expect( document.activeElement ).toBe( amount );

		type( amount, '9' );
		expect( flyout.querySelector( '.wp-flyout-field-error' ) ).toBeNull();
	} );

	test( 'what was typed while a save was on its way is still a change', async () => {
		let answer;

		rest.fetch = ( options ) =>
			options.url.endsWith( '/save' )
				? new Promise( ( resolve ) => ( answer = resolve ) )
				: routes.fetch( options );
		const flyout = await open();

		type( flyout.querySelector( '[name="total"]' ), '12' );
		await flush( vi );
		flyout.querySelector( '.wp-flyout-save' ).click();
		type( flyout.querySelector( '[name="total"]' ), '13' );
		answer( { success: true } );
		await vi.advanceTimersByTimeAsync( 200 );

		expect( flyout.classList.contains( 'is-dirty' ) ).toBe( true );
	} );

	test( 'a named field’s own message wins over the error’s', async () => {
		routes.refuse( '/save', {
			code: 'bad',
			message: 'Something is wrong.',
			data: {
				status: 400,
				field: 'total',
				fields: { total: 'Too high.' },
			},
		} );
		const flyout = await open();

		type( flyout.querySelector( '[name="total"]' ), '99' );
		await flush( vi );
		flyout.querySelector( '.wp-flyout-save' ).click();
		await flush( vi );

		expect(
			flyout.querySelector( '.wp-flyout-field-error' ).textContent
		).toBe( 'Too high.' );
	} );

	test( 'Delete asks, then deletes and loads the page again', async () => {
		routes.answer( '/delete', { success: true, message: 'Gone.' } );
		const flyout = await open();

		flyout.querySelector( '.wp-flyout-delete' ).click();
		expect(
			flyout.querySelector( '.wp-flyout-confirm-title' ).textContent
		).toBe( 'Are you sure you want to delete this item?' );
		flyout.querySelector( '.wp-flyout-confirm-accept' ).click();
		await flush( vi );

		expect( routes.calls[ 1 ] ).toMatchObject( {
			route: '/delete',
			body: { item_id: '7' },
		} );
		expect( reload ).toHaveBeenCalledTimes( 1 );
	} );
} );

describe( 'actions', () => {
	test( 'a row action sends its data-*, redraws what it names, and SugarCart hears ( event, response, action )', async () => {
		routes.answer( '/action', ( body ) => ( {
			success: true,
			message: 'Removed.',
			updates: { '.cell': '<b>new</b>' },
			echo: body,
		} ) );
		const flyout = await open();

		flyout
			.querySelector( 'form' )
			.insertAdjacentHTML(
				'beforeend',
				'<p class="cell">old</p><button type="button" class="wp-flyout-row-action" data-action="remove_product" data-product-id="12" data-confirm="Sure?" data-manager="evil">Remove</button>'
			);
		flyout.querySelector( '.wp-flyout-row-action' ).click();
		flyout.querySelector( '.wp-flyout-confirm-accept' ).click();
		await flush( vi );

		expect( routes.calls[ 1 ].body ).toEqual( {
			product_id: '12',
			manager: 'shop',
			flyout: 'order',
			action_key: 'remove_product',
			item_id: '7',
		} );
		expect( flyout.querySelector( '.cell' ).innerHTML ).toBe(
			'<b>new</b>'
		);

		const [ [ , target, response, action ] ] = heardOf(
			'wpflyout:row-action'
		);

		expect( target ).toBe( flyout );
		expect( response.message ).toBe( 'Removed.' );
		expect( action ).toBe( 'remove_product' );
	} );

	test( 'focus stays where the pressed button stood once the list is drawn again', async () => {
		const rows = ( ids ) =>
			ids
				.map(
					( id ) =>
						`<li><button type="button" class="wp-flyout-row-action" data-action="remove" data-id="${ id }">Remove ${ id }</button></li>`
				)
				.join( '' );

		routes.answer( '/action', {
			success: true,
			updates: { '.rows': rows( [ 1, 3 ] ) },
		} );
		const flyout = await open();

		flyout
			.querySelector( 'form' )
			.insertAdjacentHTML(
				'beforeend',
				`<ul class="rows">${ rows( [ 1, 2, 3 ] ) }</ul>`
			);

		const second = flyout.querySelectorAll( '.wp-flyout-row-action' )[ 1 ];

		second.focus();
		second.click();
		await flush( vi );

		// The row after it, now in its place.
		expect( document.activeElement.textContent ).toBe( 'Remove 3' );

		// The last one gone: the one before it.
		routes.answer( '/action', {
			success: true,
			updates: { '.rows': rows( [ 1 ] ) },
		} );
		document.activeElement.click();
		await flush( vi );

		expect( document.activeElement.textContent ).toBe( 'Remove 1' );
	} );

	test( 'an action can name where focus goes', async () => {
		routes.answer( '/action', {
			success: true,
			updates: {
				'.rows':
					'<li><a href="#a">A</a></li><li><a href="#b">B</a></li>',
			},
			focus: '.rows li:nth-child(2) a',
		} );
		const flyout = await open();

		flyout
			.querySelector( 'form' )
			.insertAdjacentHTML(
				'beforeend',
				'<ul class="rows"><li><a href="#a">A</a></li></ul><button type="button" class="wp-flyout-row-action" data-action="more">More</button>'
			);
		flyout.querySelector( '.wp-flyout-row-action' ).click();
		await flush( vi );

		expect( document.activeElement.textContent ).toBe( 'B' );
	} );

	test( 'reload_on_close loads the page again once the panel closes, and not before', async () => {
		routes.answer( '/action', { success: true, reload_on_close: true } );
		const flyout = await open();

		flyout
			.querySelector( 'form' )
			.insertAdjacentHTML(
				'beforeend',
				'<button type="button" class="wp-flyout-row-action" data-action="x">X</button>'
			);
		flyout.querySelector( '.wp-flyout-row-action' ).click();
		await flush( vi );
		flyout.querySelector( '.wp-flyout-row-action' ).click();
		await flush( vi );
		vi.advanceTimersByTime( 5000 );

		expect( reload ).not.toHaveBeenCalled();

		panel.close( flyout.id );
		vi.advanceTimersByTime( 5000 );

		expect( reload ).toHaveBeenCalledTimes( 1 );

		// Another panel closing afterwards asks for nothing.
		const other = await open( 8 );

		panel.close( other.id );
		vi.advanceTimersByTime( 5000 );

		expect( reload ).toHaveBeenCalledTimes( 1 );
	} );

	test( 'a native listener reads the response and the action from detail', async () => {
		const native = vi.fn();

		routes.answer( '/action', { success: true } );
		const flyout = await open();

		document.addEventListener( 'wpflyout:row-action', native );
		flyout
			.querySelector( 'form' )
			.insertAdjacentHTML(
				'beforeend',
				'<button type="button" class="wp-flyout-row-action" data-action="more">More</button>'
			);
		flyout.querySelector( '.wp-flyout-row-action' ).click();
		await flush( vi );
		document.removeEventListener( 'wpflyout:row-action', native );

		expect( native ).toHaveBeenCalledTimes( 1 );
		expect( native.mock.calls[ 0 ][ 0 ].detail ).toEqual( {
			response: { success: true },
			action: 'more',
		} );
	} );

	test( 'a refused action says why and fires nothing', async () => {
		routes.answer( '/action', { success: false, message: 'Not today.' } );
		const flyout = await open();

		flyout
			.querySelector( 'form' )
			.insertAdjacentHTML(
				'beforeend',
				'<button type="button" class="wp-flyout-row-action" data-action="x">X</button>'
			);
		flyout.querySelector( '.wp-flyout-row-action' ).click();
		await flush( vi );

		expect(
			flyout.querySelector( '.wp-flyout-alert .alert-message' )
				.textContent
		).toBe( 'Not today.' );
		expect( heardOf( 'wpflyout:row-action' ) ).toEqual( [] );
		expect(
			flyout
				.querySelector( '.wp-flyout-row-action' )
				.classList.contains( 'is-busy' )
		).toBe( false );
	} );

	test( 'a menu action that asks for a form opens it, and sends what is typed', async () => {
		routes.answer( '/action', ( body ) =>
			body.fields
				? { success: true, message: 'Sent.', reload: true }
				: {
						success: true,
						form: {
							title: 'Email',
							fields: [
								{
									name: 'subject',
									type: 'text',
									label: 'Subject',
									required: true,
								},
							],
						},
					}
		);
		routes.answer( '/load', {
			success: true,
			html: drawn( {
				menu: '<button type="button" class="wp-flyout-menu-item" role="menuitem" data-action="email">Email</button>',
			} ),
		} );
		const flyout = await open();

		flyout.querySelector( '.wp-flyout-menu-toggle' ).click();
		expect( document.activeElement ).toBe(
			flyout.querySelector( '.wp-flyout-menu-item' )
		);
		flyout.querySelector( '.wp-flyout-menu-item' ).click();
		await flush( vi );

		const prompt = flyout.querySelector( '.wp-flyout-prompt' );

		expect( flyout.classList.contains( 'has-prompt' ) ).toBe( true );
		expect( document.activeElement.name ).toBe( 'subject' );
		type( prompt.querySelector( '[name="subject"]' ), 'Hello' );
		prompt
			.querySelector( 'form' )
			.dispatchEvent( new Event( 'submit', { cancelable: true } ) );
		await flush( vi );

		expect( routes.calls[ 2 ].body ).toEqual( {
			manager: 'shop',
			flyout: 'order',
			action_key: 'email',
			item_id: '7',
			fields: { subject: 'Hello' },
		} );
		expect( flyout.querySelector( '.wp-flyout-prompt' ) ).toBeNull();
		expect(
			heardOf( 'wpflyout:prompt-action' ).map( ( [ , , r, a ] ) => [
				r.message,
				a,
			] )
		).toEqual( [ [ 'Sent.', 'email' ] ] );
		expect( heardOf( 'wpflyout:menu-action' ) ).toEqual( [] );
		expect( reload ).toHaveBeenCalledTimes( 1 );
	} );

	test( 'an answer to a form with a form of its own says what it did and opens that one', async () => {
		const asks = ( value, written ) => ( {
			title: 'Email',
			written,
			fields: [ { name: 'subject', type: 'text', value } ],
		} );

		routes.answer( '/action', ( body ) =>
			body.fields
				? {
						success: true,
						message: 'Test sent.',
						form: asks( body.fields.subject, true ),
					}
				: { success: true, form: asks( '', false ) }
		);
		routes.answer( '/load', {
			success: true,
			html: drawn( {
				menu: '<button type="button" class="wp-flyout-menu-item" role="menuitem" data-action="email">Email</button>',
			} ),
		} );
		const flyout = await open();

		flyout.querySelector( '.wp-flyout-menu-item' ).click();
		await flush( vi );
		type( flyout.querySelector( '[name="subject"]' ), 'Hello' );
		flyout
			.querySelector( '.wp-flyout-prompt form' )
			.dispatchEvent( new Event( 'submit', { cancelable: true } ) );
		await flush( vi );

		expect( flyout.querySelectorAll( '.wp-flyout-prompt' ) ).toHaveLength(
			1
		);
		expect( flyout.querySelector( '[name="subject"]' ).value ).toBe(
			'Hello'
		);
		expect( document.body.textContent ).toContain( 'Test sent.' );
	} );

	test( 'a trigger that names a menu item presses it once the record is in, and only then', async () => {
		routes.answer( '/action', ( body ) =>
			body.fields
				? { success: true, refresh_flyout: true }
				: { success: true, form: { title: 'Move', fields: [] } }
		);
		routes.answer( '/load', {
			success: true,
			html: drawn( {
				menu: '<button type="button" class="wp-flyout-menu-item" data-action="other">Other</button><button type="button" class="wp-flyout-menu-item" data-action="move">Move…</button>',
			} ),
		} );
		document.body.insertAdjacentHTML(
			'beforeend',
			trigger( 7, 'data-flyout-menu="move"' )
		);
		document.querySelector( '[data-flyout-menu]' ).click();
		await flush( vi );

		const asked = () =>
			routes.calls
				.filter( ( call ) => call.body.action_key )
				.map( ( call ) => call.body.action_key );
		const prompt = () => document.querySelector( '.wp-flyout-prompt' );

		expect( asked() ).toEqual( [ 'move' ] );
		expect( prompt() ).not.toBeNull();

		// Drawn again by what it did: read, and not asked a second time.
		prompt()
			.querySelector( 'form' )
			.dispatchEvent( new Event( 'submit', { cancelable: true } ) );
		await flush( vi );
		await flush( vi );

		expect( asked() ).toEqual( [ 'move', 'move' ] );
		expect( prompt() ).toBeNull();
	} );

	test( 'a trigger that names an item the menu does not have only opens the record', async () => {
		document.body.insertAdjacentHTML(
			'beforeend',
			trigger( 7, 'data-flyout-menu="gone"' )
		);
		document.querySelector( '[data-flyout-menu]' ).click();
		await flush( vi );

		expect( panel.active ).toEqual( [ 'wp-flyout-order-7' ] );
		expect( routes.calls ).toHaveLength( 1 );
	} );

	test( 'a menu item that is itself a Cancel is left with Go Back, and not a second Cancel', async () => {
		routes.answer( '/load', {
			success: true,
			html: drawn( {
				menu: '<button type="button" class="wp-flyout-menu-item" data-action="cancel" data-confirm="Sure?">Cancel Booking…</button><button type="button" class="wp-flyout-menu-item" data-action="trash" data-confirm="Sure?">Trash</button>',
			} ),
		} );
		const flyout = await open();
		const no = () =>
			flyout.querySelector( '.wp-flyout-confirm-cancel' ).textContent;
		const items = flyout.querySelectorAll( '.wp-flyout-menu-item' );

		items[ 0 ].click();
		expect( no() ).toBe( 'Go Back' );
		items[ 1 ].click();
		expect( no() ).toBe( 'Cancel' );
	} );

	test( 'a menu item that confirms asks in red, and runs on yes', async () => {
		routes.answer( '/action', { success: true, message: 'Refunded.' } );
		routes.answer( '/load', {
			success: true,
			html: drawn( {
				menu: '<button type="button" class="wp-flyout-menu-item is-danger" data-action="refund" data-confirm="Refund it?">Refund</button>',
			} ),
		} );
		const flyout = await open();

		flyout.querySelector( '.wp-flyout-menu-item' ).click();
		expect(
			flyout.querySelector( '.wp-flyout-confirm-accept' ).textContent
		).toBe( 'Refund' );
		flyout.querySelector( '.wp-flyout-confirm-accept' ).click();
		await flush( vi );

		expect(
			heardOf( 'wpflyout:menu-action' ).map( ( [ , , r, a ] ) => [
				r.message,
				a,
			] )
		).toEqual( [ [ 'Refunded.', 'refund' ] ] );
		expect( flyout.querySelector( '.wp-flyout-toast' ).textContent ).toBe(
			'Refunded.'
		);
	} );

	test( 'a confirm button takes its item’s words without the “…”', async () => {
		routes.answer( '/load', {
			success: true,
			html: drawn( {
				menu: '<button type="button" class="wp-flyout-menu-item" data-action="link" data-confirm="Make one?">Make Link…</button><button type="button" class="wp-flyout-menu-item" data-action="old" data-confirm="Sure?">Tidy...</button>',
			} ),
		} );
		const flyout = await open();
		const items = flyout.querySelectorAll( '.wp-flyout-menu-item' );

		items[ 0 ].click();
		expect(
			flyout.querySelector( '.wp-flyout-confirm-accept' ).textContent
		).toBe( 'Make Link' );
		flyout.querySelector( '.wp-flyout-confirm-cancel' ).click();
		await flush( vi );

		items[ 1 ].click();
		expect(
			flyout.querySelector( '.wp-flyout-confirm-accept' ).textContent
		).toBe( 'Tidy' );
	} );

	test( 'a record drawn again opens on the tab it was on, another on its first', async () => {
		const tabs =
			'<a class="wp-flyout-tab active" data-tab="one">One</a><a class="wp-flyout-tab" data-tab="two">Two</a>' +
			'<div id="tab-one" class="wp-flyout-tab-content active"></div><div id="tab-two" class="wp-flyout-tab-content">' +
			'<button type="button" class="wp-flyout-row-action" data-action="x">X</button></div>';

		routes.answer( '/load', ( body ) => ( {
			success: true,
			html: drawn( { id: String( body.item_id ), extra: tabs } ),
		} ) );
		routes.answer( '/action', { success: true, refresh_flyout: true } );

		const shown = () =>
			document.querySelector( '.wp-flyout-tab-content.active' ).id;
		const flyout = await open();

		expect( shown() ).toBe( 'tab-one' );
		flyout.querySelector( '[data-tab="two"]' ).click();
		flyout.querySelector( '.wp-flyout-row-action' ).click();
		await flush( vi );
		await vi.runAllTimersAsync();

		expect( routes.calls.map( ( c ) => c.route ) ).toEqual( [
			'/load',
			'/action',
			'/load',
		] );
		expect( shown() ).toBe( 'tab-two' );

		document.querySelector( '[data-id="8"]' ).click();
		await flush( vi );
		await vi.runAllTimersAsync();

		expect( document.getElementById( 'wp-flyout-order-8' ) ).not.toBeNull();
		expect( shown() ).toBe( 'tab-one' );
	} );

	test( 'refresh_flyout loads the panel again', async () => {
		routes.answer( '/action', { success: true, refresh_flyout: true } );
		const flyout = await open();

		flyout
			.querySelector( 'form' )
			.insertAdjacentHTML(
				'beforeend',
				'<button type="button" class="wp-flyout-row-action" data-action="x">X</button>'
			);
		flyout.querySelector( '.wp-flyout-row-action' ).click();
		await flush( vi );

		expect( routes.calls.map( ( c ) => c.route ) ).toEqual( [
			'/load',
			'/action',
			'/load',
		] );
	} );
} );

describe( 'the menu', () => {
	const menu =
		'<button type="button" class="wp-flyout-menu-item" data-action="a">A</button><button type="button" class="wp-flyout-menu-item" data-action="b">B</button>';

	test( 'arrows, Home, End and Escape, which is the menu’s and not the panel’s', async () => {
		routes.answer( '/load', { success: true, html: drawn( { menu } ) } );
		const flyout = await open();
		const toggle = flyout.querySelector( '.wp-flyout-menu-toggle' );
		const items = flyout.querySelectorAll( '.wp-flyout-menu-item' );
		const key = ( name ) =>
			document.activeElement.dispatchEvent(
				new KeyboardEvent( 'keydown', {
					key: name,
					bubbles: true,
					cancelable: true,
				} )
			);

		toggle.focus();
		key( 'ArrowUp' );
		expect( document.activeElement ).toBe( items[ 1 ] );
		expect( toggle.getAttribute( 'aria-expanded' ) ).toBe( 'true' );
		key( 'ArrowDown' );
		expect( document.activeElement ).toBe( items[ 0 ] );
		key( 'End' );
		expect( document.activeElement ).toBe( items[ 1 ] );
		key( 'Home' );
		expect( document.activeElement ).toBe( items[ 0 ] );
		key( 'Escape' );
		expect( flyout.querySelector( '.wp-flyout-menu-list' ).hidden ).toBe(
			true
		);
		expect( document.activeElement ).toBe( toggle );
		expect( panel.active ).toEqual( [ flyout.id ] );

		toggle.click();
		document.body.click();
		expect( flyout.querySelector( '.wp-flyout-menu-list' ).hidden ).toBe(
			true
		);
	} );
} );

describe( 'previous and next', () => {
	test( 'the arrow loads the next row in place, keeps focus on itself and says where it is', async () => {
		const flyout = await open( 7 );

		flyout.querySelector( '.wp-flyout-next' ).click();
		await flush( vi );

		const next = document.getElementById( 'wp-flyout-order-8' );

		expect( next.classList.contains( 'active' ) ).toBe( true );
		expect( document.activeElement ).toBe(
			next.querySelector( '.wp-flyout-next' )
		);
		expect(
			next.querySelector( '.wp-flyout-step-status' ).textContent
		).toBe( 'Order 8, 2 of 3' );
	} );

	test( 'at the end, focus is on the arrow that still goes somewhere', async () => {
		const flyout = await open( 8 );

		flyout.querySelector( '.wp-flyout-next' ).click();
		await flush( vi );

		const last = document.getElementById( 'wp-flyout-order-9' );

		expect( last.querySelector( '.wp-flyout-next' ).disabled ).toBe( true );
		expect( document.activeElement ).toBe(
			last.querySelector( '.wp-flyout-prev' )
		);
	} );

	test( 'J and K step, from the panel, for a panel that asked; past the end it says so', async () => {
		const flyout = await open( 8 );
		const press = ( key, at = document.activeElement ) =>
			at.dispatchEvent(
				new KeyboardEvent( 'keydown', {
					key,
					bubbles: true,
					cancelable: true,
				} )
			);

		flyout.focus();
		press( 'k' );
		await flush( vi );
		expect( document.getElementById( 'wp-flyout-order-7' ) ).not.toBeNull();
		expect( document.activeElement.id ).toBe( 'wp-flyout-order-7' );

		press( 'K' );
		await flush( vi );
		expect( document.querySelector( '.wp-flyout-toast' ).textContent ).toBe(
			'That is the end of the list.'
		);

		// Typing a J is a J.
		const name = document.querySelector(
			'#wp-flyout-order-7 [name="name"]'
		);

		name.focus();
		press( 'j' );
		await flush( vi );
		expect( document.getElementById( 'wp-flyout-order-7' ) ).not.toBeNull();
	} );

	test( 'neighbours are one trigger per record, not in a panel, not the Add button', () => {
		document.body.insertAdjacentHTML(
			'beforeend',
			trigger( 7 ) +
				trigger( 10 ).replace(
					'data-flyout="order"',
					'data-flyout="other"'
				) +
				`<div class="wp-flyout">${ trigger( 11 ) }</div>` +
				trigger( 0 )
		);

		const config = { flyout: 'order', manager: 'shop', data: { id: '9' } };
		const list = neighbours( config );

		expect( list.map( ( t ) => t.dataset.id ) ).toEqual( [
			'7',
			'8',
			'9',
		] );
		expect( position( config, list ) ).toBe( 2 );
		expect( position( { ...config, data: {} }, list ) ).toBe( -1 );
	} );

	test.each( [
		[ '<textarea></textarea>', false, true ],
		[ '<input type="text">', false, true ],
		[ '<input type="checkbox">', false, false ],
		[ '<input type="checkbox">', true, true ],
		[ '<button>b</button>', true, false ],
		[ '<a href="#">a</a>', true, false ],
		[ '<div role="tablist"><button>t</button></div>', true, true ],
		[ '<div role="menu"><button>m</button></div>', false, true ],
		[ '<span tabindex="0">s</span>', true, true ],
		[ '<span tabindex="0">s</span>', false, false ],
		[ '<div contenteditable="true">e</div>', false, true ],
	] )( 'keyIsTaken( %s, arrow %s ) is %s', ( markup, arrow, taken ) => {
		document.body.innerHTML = `<div class="wp-flyout">${ markup }</div>`;

		const target =
			document
				.querySelector( '.wp-flyout' )
				.firstElementChild.querySelector( 'button' ) ||
			document.querySelector( '.wp-flyout' ).firstElementChild;

		expect( keyIsTaken( target, arrow ) ).toBe( taken );
		expect(
			keyIsTaken( document.querySelector( '.wp-flyout' ), arrow )
		).toBe( false );
	} );
} );

test( 'the copy button copies what it carries and says Copied', async () => {
	window.isSecureContext = true;
	const writeText = vi.fn( () => Promise.resolve() );

	Object.defineProperty( window.navigator, 'clipboard', {
		value: { writeText },
		configurable: true,
	} );
	routes.answer( '/load', {
		success: true,
		html: drawn().replace(
			'</h2>',
			'</h2><button type="button" class="wp-flyout-copy" data-copy="ada@example.com">Copy</button>'
		),
	} );
	const flyout = await open();

	flyout.querySelector( '.wp-flyout-copy' ).click();
	await vi.advanceTimersByTimeAsync( 0 );

	expect( writeText ).toHaveBeenCalledWith( 'ada@example.com' );
	expect( flyout.querySelector( '.wp-flyout-toast' ).textContent ).toBe(
		'Copied'
	);
	delete window.navigator.clipboard;
} );
