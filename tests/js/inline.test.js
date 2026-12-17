/**
 * A panel's form drawn in a page: loaded into its place, checked and saved
 * by the page it is part of, and drawn again as it was stored with nobody
 * losing their place. Against a stand-in for the REST routes, and for the
 * block editor the hooks it saves a post through.
 */

import {
	addAction,
	applyFiltersAsync,
	doActionAsync,
	removeAllActions,
	removeAllFilters,
} from '@wordpress/hooks';
import { afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';

import { saveWithPost } from '../../assets/js/inline/editor';
import { mount } from '../../assets/js/inline/inline';
import { clear } from '../../assets/js/manager/load';
import { layout } from './support/layout';
import { BUILD, publish, server } from './support/server';

const rest = vi.hoisted( () => ( { fetch: null } ) );

vi.mock( '@wordpress/api-fetch', () => ( {
	default: ( options ) => rest.fetch( options ),
} ) );

let routes;

/**
 * A form as the server draws it for a page.
 *
 * @param {string|number} id     The record.
 * @param {string}        [more] More fields.
 * @return {string} Markup.
 */
const drawn = ( id, more = '' ) =>
	`<div id="f-${ id }" class="wp-flyout wp-flyout-inline" role="group" data-flyout-build="${ BUILD }">
	<div class="wp-flyout-tabs"><nav role="tablist">
		<a href="#tab-prices" class="wp-flyout-tab active" role="tab" data-tab="prices">Prices</a>
		<a href="#tab-media" class="wp-flyout-tab" role="tab" data-tab="media">Media</a>
	</nav></div>
	<div class="wp-flyout-body">
		<div id="tab-prices" class="wp-flyout-tab-content active">
			<div class="wp-flyout-field"><input type="text" name="price" value="5" required></div>
			<button type="button" class="field-kit__repeater-toggle" aria-expanded="false">Row</button>
			${ more }
		</div>
		<div id="tab-media" class="wp-flyout-tab-content"><input type="text" name="caption" value=""></div>
		<input type="hidden" name="id" value="${ id || '' }">
	</div>
</div>`;

/**
 * A place in a page, filled.
 *
 * @param {string|number} id       The record.
 * @param {string}        [flyout] The panel.
 * @return {Promise<{holder: Element, form: Object}>} Both.
 */
async function place( id, flyout = 'product' ) {
	document.body.innerHTML = `<main><div class="wp-flyout-holder" data-flyout-manager="shop" data-flyout="${ flyout }" data-flyout-build="${ BUILD }" data-id="${ id }"></div></main>`;

	const holder = document.querySelector( '.wp-flyout-holder' );
	const form = mount( holder );

	await form.ready;

	return { holder, form };
}

/**
 * Type into a field.
 *
 * @param {Element} holder The form's place.
 * @param {string}  name   The field.
 * @param {string}  value  What is typed.
 */
function type( holder, name, value ) {
	const control = holder.querySelector( `[name="${ name }"]` );

	control.value = value;
	control.dispatchEvent( new window.Event( 'input', { bubbles: true } ) );
}

/**
 *
 * @param route
 */
/**
 * The requests a route was sent.
 *
 * @param {string} route The route.
 * @return {Object[]} Them.
 */
const sent = ( route ) => routes.calls.filter( ( c ) => route === c.route );

beforeAll( () => {
	layout();

	// What the fields package does for a repeater's rows.
	document.addEventListener( 'click', ( { target } ) => {
		if ( target.matches( '.field-kit__repeater-toggle' ) ) {
			target.setAttribute(
				'aria-expanded',
				String( 'true' !== target.getAttribute( 'aria-expanded' ) )
			);
		}
	} );
} );

beforeEach( () => {
	publish();
	routes = server();
	rest.fetch = routes.fetch;
	routes.answer( '/load', ( body ) => ( {
		success: true,
		html: drawn( body.item_id ),
	} ) );
	routes.answer( '/check', { success: true } );
	routes.answer( '/save', ( body ) => ( {
		success: true,
		id: body.item_id,
		flyout: 'product',
		html: drawn( body.item_id ).replace(
			'value="5"',
			`value="${ body.form_data.price }"`
		),
	} ) );
} );

afterEach( () => {
	removeAllFilters( 'editor.preSavePost' );
	removeAllActions( 'editor.savePost' );
	document.body.innerHTML = '';
} );

test( 'it is loaded into its place, as a form for a page', async () => {
	const { holder, form } = await place( 7 );

	expect( sent( '/load' )[ 0 ].body ).toEqual( {
		manager: 'shop',
		flyout: 'product',
		item_id: '7',
		inline: true,
	} );
	expect( holder.querySelector( 'form [name="price"]' ).value ).toBe( '5' );
	expect( form.isThere() ).toBe( true );
	expect( form.isDirty() ).toBe( false );
	expect( mount( holder ) ).toBe( form );
} );

test( 'a load that fails says so in its place, and has nothing to save', async () => {
	routes.refuse( '/load', { message: 'No product.', data: {} } );

	const { holder, form } = await place( 7 );

	expect( holder.textContent ).toContain( 'No product.' );
	expect( form.isThere() ).toBe( false );
	expect( form.isDirty() ).toBe( false );
} );

test( 'a save sends what is in it and draws what was stored', async () => {
	const { holder, form } = await place( 7 );

	type( holder, 'price', '9' );
	expect( form.isDirty() ).toBe( true );

	await form.save();

	const { body } = sent( '/save' )[ 0 ];

	expect( body.inline ).toBe( true );
	expect( body.form_data.price ).toBe( '9' );
	expect( holder.querySelectorAll( '.wp-flyout-inline' ) ).toHaveLength( 1 );
	expect( holder.querySelector( '[name="price"]' ).value ).toBe( '9' );
	expect( form.isDirty() ).toBe( false );
} );

test( 'it is held still while it is sent', async () => {
	const { holder, form } = await place( 7 );
	let still;

	routes.answer( '/check', () => {
		still = holder.querySelector( '.wp-flyout-inline' ).inert;

		return { success: true };
	} );

	await form.check();

	expect( still ).toBe( true );
	expect( holder.querySelector( '.wp-flyout-inline' ).inert ).toBe( false );
} );

test( 'drawn again, it is on the same tab with the same rows open and the caret where it was', async () => {
	const { holder, form } = await place( 7 );

	holder.querySelector( '[data-tab="media"]' ).click();
	holder.querySelector( '.field-kit__repeater-toggle' ).click();
	type( holder, 'caption', 'A walk' );
	holder.querySelector( '[name="caption"]' ).focus();

	await form.save();

	expect( holder.querySelector( '.wp-flyout-tab.active' ).dataset.tab ).toBe(
		'media'
	);
	expect(
		holder
			.querySelector( '.field-kit__repeater-toggle' )
			.getAttribute( 'aria-expanded' )
	).toBe( 'true' );
	expect( document.activeElement.name ).toBe( 'caption' );
	expect( document.activeElement.isConnected ).toBe( true );
} );

test( 'a refusal is said under its field and passed on, with nothing lost', async () => {
	const { holder, form } = await place( 7 );

	type( holder, 'price', '9,99,9' );
	routes.refuse( '/save', {
		message: 'That is not a price.',
		data: { status: 422, fields: { price: 'That is not a price.' } },
	} );

	await expect( form.save() ).rejects.toThrow( 'That is not a price.' );

	expect( holder.querySelector( '.wp-flyout-field-error' ).textContent ).toBe(
		'That is not a price.'
	);
	expect( holder.querySelector( '[name="price"]' ).value ).toBe( '9,99,9' );
	expect( form.isDirty() ).toBe( true );
} );

test( 'a required field left empty is refused without asking', async () => {
	const { holder, form } = await place( 7 );

	type( holder, 'price', '' );

	await expect( form.check() ).rejects.toThrow( 'required' );
	expect( sent( '/check' ) ).toHaveLength( 0 );
	expect( holder.querySelector( '[name="price"].error' ) ).not.toBeNull();
} );

test( 'saved and not drawn, it is loaded again rather than left to be added twice', async () => {
	const { form } = await place( 7 );

	routes.answer( '/save', {
		success: true,
		id: 7,
		flyout: 'product',
		html: '',
	} );

	await form.save();

	expect( sent( '/load' ) ).toHaveLength( 2 );
} );

test( 'a panel opened over the page leaves it where it is', async () => {
	const { holder } = await place( 7 );

	document.body.insertAdjacentHTML(
		'beforeend',
		`<div id="over" class="wp-flyout" data-flyout-build="${ BUILD }"></div>`
	);
	clear();

	expect( document.getElementById( 'over' ) ).toBeNull();
	expect( holder.querySelector( '.wp-flyout-inline' ) ).not.toBeNull();
} );

/**
 * Save the post as the block editor does.
 *
 * @param {Object} [options] WordPress's, such as `isAutosave`.
 * @return {Promise<string[]>} What happened, in order.
 */
async function savePost( options = {} ) {
	const log = [];

	addAction( 'editor.savePost', 'test/boxes', () => log.push( 'boxes' ) );

	try {
		await applyFiltersAsync( 'editor.preSavePost', {}, options );
		log.push( 'post' );
		await doActionAsync( 'editor.savePost', { id: 3 }, options );
	} catch ( error ) {
		log.push( error.message );
	}

	return log;
}

test( 'with a post, it is checked before and saved after', async () => {
	const { holder, form } = await place( 7 );

	saveWithPost( form );
	await savePost();

	// Nothing changed in it.
	expect( sent( '/check' ).concat( sent( '/save' ) ) ).toHaveLength( 0 );

	type( holder, 'price', '9' );
	await savePost( { isAutosave: true } );
	expect( sent( '/check' ).concat( sent( '/save' ) ) ).toHaveLength( 0 );

	expect( await savePost() ).toEqual( [ 'post', 'boxes' ] );
	expect( routes.calls.map( ( { route } ) => route ) ).toEqual( [
		'/load',
		'/check',
		'/save',
	] );
} );

test( 'what cannot be saved stops the post being saved', async () => {
	const { holder, form } = await place( 7 );

	saveWithPost( form );
	type( holder, 'price', 'x' );
	routes.refuse( '/check', { message: 'That is not a price.', data: {} } );

	expect( await savePost() ).toEqual( [ 'That is not a price.' ] );
	expect( sent( '/save' ) ).toHaveLength( 0 );
} );

test( 'what the post has to have is asked first, and an autosave is not', async () => {
	const { holder, form } = await place( 7 );
	const check = vi.fn( ( edits ) => {
		if ( ! edits.title ) {
			throw new Error( 'It needs a title.' );
		}
	} );

	saveWithPost( form, { check } );
	type( holder, 'price', '9' );

	expect( await savePost() ).toEqual( [ 'It needs a title.' ] );
	expect( sent( '/check' ) ).toHaveLength( 0 );

	expect( await savePost( { isAutosave: true } ) ).toContain( 'post' );
	expect( check ).toHaveBeenCalledTimes( 1 );
} );

test( 'why is what the editor says, each time', async () => {
	const { holder, form } = await place( 7 );
	const listeners = new Set();
	let notices = [];

	const change = ( next ) => {
		notices = next;
		[ ...listeners ].forEach( ( listener ) => listener() );
	};
	const put = ( content, { id } ) =>
		change( [
			...notices.filter( ( n ) => n.id !== id ),
			{ id, content },
		] );

	window.wp = {
		data: {
			dispatch: () => ( {
				createErrorNotice: put,
				removeNotice: ( id ) =>
					change( notices.filter( ( n ) => n.id !== id ) ),
			} ),
			select: () => ( { getNotices: () => notices } ),
			subscribe: ( listener ) => {
				listeners.add( listener );

				return () => listeners.delete( listener );
			},
		},
	};

	saveWithPost( form );
	type( holder, 'price', 'x' );

	for ( const message of [ 'That is not a price.', 'Nor is that.' ] ) {
		routes.refuse( '/check', { message, data: {} } );
		await savePost();

		// What WordPress does once a save has failed.
		change( [ ...notices ] );
		put( 'Updating failed.', { id: 'editor-save' } );

		expect( notices ).toEqual( [
			{ id: 'editor-save', content: message },
		] );
		expect( listeners.size ).toBe( 0 );
	}

	delete window.wp;
} );

test( 'a new one is saved with the record its post was given, changed or not', async () => {
	const { holder, form } = await place( '', 'productnew' );

	saveWithPost( form, { id: () => 31 } );
	expect( form.isNew() ).toBe( true );

	await savePost();

	expect( sent( '/save' )[ 0 ].body ).toMatchObject( {
		flyout: 'productnew',
		item_id: 31,
	} );
	expect( form.isNew() ).toBe( false );

	// From then on it is that record's.
	type( holder, 'price', '9' );
	await savePost();

	expect( sent( '/save' )[ 1 ].body ).toMatchObject( {
		flyout: 'product',
		item_id: 31,
	} );
} );

test( 'a page left with a change in it asks first', async () => {
	const { holder, form } = await place( 7 );
	const leave = () => {
		const event = new window.Event( 'beforeunload', { cancelable: true } );

		window.dispatchEvent( event );

		return event.defaultPrevented;
	};

	saveWithPost( form );
	expect( leave() ).toBe( false );

	type( holder, 'price', '9' );
	expect( leave() ).toBe( true );
} );

test( 'the arrow keys go from one tab to the next, and round', async () => {
	const { holder } = await place( 7 );
	const tab = ( name ) => holder.querySelector( `[data-tab="${ name }"]` );
	const press = ( from, key ) => {
		from.focus();
		from.dispatchEvent(
			new window.KeyboardEvent( 'keydown', {
				key,
				bubbles: true,
				cancelable: true,
			} )
		);
	};

	press( tab( 'prices' ), 'ArrowDown' );
	expect( document.activeElement ).toBe( tab( 'media' ) );
	expect( tab( 'media' ).classList.contains( 'active' ) ).toBe( true );

	press( tab( 'media' ), 'ArrowDown' );
	expect( document.activeElement ).toBe( tab( 'prices' ) );

	press( tab( 'prices' ), 'End' );
	expect( tab( 'media' ).classList.contains( 'active' ) ).toBe( true );

	press( tab( 'media' ), 'a' );
	expect( document.activeElement ).toBe( tab( 'media' ) );
} );

/**
 * Scroll a pane down a form taller than it, which jsdom cannot.
 *
 * @param {Element}  pane What scrolls.
 * @param {Function} form Gives the form in it.
 * @param {number}   to   How far.
 */
const scroll = ( pane, form, to ) => {
	pane.style.overflowY = 'auto';
	Object.defineProperties( pane, {
		scrollHeight: { configurable: true, value: 900 },
		clientHeight: { configurable: true, value: 400 },
	} );
	pane.getBoundingClientRect = () => ( { top: 50 } );
	pane.scrollTop = to;
	form().getBoundingClientRect = () => ( { top: 50 - pane.scrollTop } );
};

test( 'another tab is shown from its top', async () => {
	const { holder, form } = await place( 7 );
	const pane = holder.parentElement;

	scroll( pane, form.element, 300 );
	holder.querySelector( '[data-tab="media"]' ).click();

	expect( pane.scrollTop ).toBe( 0 );
} );

test( 'a save leaves the page scrolled where it was', async () => {
	const { holder, form } = await place( 7 );
	const pane = holder.parentElement;
	const heights = [];

	holder.querySelector( '[data-tab="media"]' ).click();
	Object.defineProperty( holder, 'offsetHeight', { value: 900 } );
	scroll( pane, form.element, 120 );

	// As tall as it was for as long as there is nothing in it.
	const replace = holder.replaceChildren;

	holder.replaceChildren = ( ...nodes ) => {
		heights.push( holder.style.minHeight );
		replace.apply( holder, nodes );
	};

	await form.save();

	expect( heights ).toEqual( [ '900px' ] );
	expect( holder.style.minHeight ).toBe( '' );
	expect( pane.scrollTop ).toBe( 120 );
	expect(
		holder
			.querySelector( '[data-tab="media"]' )
			.classList.contains( 'active' )
	).toBe( true );
} );
