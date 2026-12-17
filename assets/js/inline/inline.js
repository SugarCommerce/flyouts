/**
 * A panel's form drawn in a page (PHP: Flyouts::inline(), which prints the
 * empty `.wp-flyout-holder` this fills).
 *
 * The same fields, scripts and checks as in a panel, with no Save of its
 * own: the page it is part of saves it. Published as its build's
 * `window.SugarCommerceFlyouts[ prefix ].inline`:
 *
 *     const form = inline.mount( holder );
 *
 *     form.isDirty();       // Something in it is not saved.
 *     await form.check();   // Rejects, with the field marked, if it could not be.
 *     await form.save();    // Saved, and drawn again as it is stored.
 *
 * Fires `wpflyout:inline-drawn` on the holder each time it is drawn, with
 * the form as `detail.element`.
 */

import { strings } from '../lib/config';
import { all, insert, make, on, one } from '../lib/dom';
import { emit } from '../lib/events';
import { showAlert } from '../lib/feedback';
import { collect, missing } from '../lib/form';
import { api } from '../lib/request';
import { stash } from '../lib/store';
import { isDirty, watch } from '../manager/dirty';
import { clearFieldErrors, showFailure } from '../manager/errors';
import {
	ensureForm,
	extractConfig,
	startFields,
	teardown,
} from '../manager/load';
import { bindForm } from '../manager/save';
import panel from '../panel/panel';
import { applyParts } from '../panel/parts';
import { keepingHeight, toStart } from './place';
import { remember, restore } from './remember';

// As long as a panel that appears in place waits before it is ready.
const SETTLES = 10;

/**
 * Fill a holder with its form, and answer for it from then on.
 *
 * @param {Element} holder A `.wp-flyout-holder`.
 * @return {Object} `element()`, `isThere()`, `isDirty()`, `isNew()`,
 *                  `check()`, `save( id )`, `reload()` and `ready`, which
 *                  settles once the form is drawn or has said why not.
 */
export function mount( holder ) {
	const kept = stash( holder );

	if ( kept.form ) {
		return kept.form;
	}

	const config = extractConfig( holder );

	const element = () => one( '.wp-flyout-inline', holder );

	const ask = ( route, data = {} ) =>
		api( route, {
			manager: config.manager,
			flyout: config.flyout,
			item_id: config.data.id || 0,
			inline: true,
			...data,
		} );

	/**
	 * Put the form the server drew in the page, over any there was.
	 *
	 * @param {string} html Its markup.
	 */
	const draw = ( html ) => {
		const old = element();
		const was = remember( old );

		if ( old ) {
			teardown( old );
		}

		let flyout;

		keepingHeight( holder, () => {
			holder.replaceChildren();
			insert( holder, html );

			flyout = element();

			if ( ! flyout ) {
				throw new Error( strings().loadFailed );
			}

			stash( flyout ).config = config;
			ensureForm( flyout );
			bindForm( flyout, config );
			panel.initTabs( flyout );
			applyParts( flyout );
			startFields( flyout );
			restore( flyout, was );
			watch( flyout );
		} );

		// From here on it is somebody choosing a tab, not the form put back
		// on the one it was on.
		on( flyout, 'click', '.wp-flyout-tab', () => toStart( flyout ) );

		// A field that sets itself up a moment after it is drawn has not
		// been changed by anybody: see watch().
		setTimeout( () => emit( flyout, 'flyout:ready' ), SETTLES );

		emit( holder, 'wpflyout:inline-drawn', {
			detail: { element: flyout },
		} );
	};

	/**
	 * Say in the form's place that it is not there.
	 *
	 * @param {string} message Why.
	 */
	const fail = ( message ) => {
		const shell = make( 'div', { class: 'wp-flyout wp-flyout-inline' } );

		shell.append( make( 'div', { class: 'wp-flyout-body' } ) );
		holder.replaceChildren( shell );
		showAlert( shell, message || strings().requestFailed, 'error' );
	};

	/**
	 * Load it, from the server, as it is stored.
	 *
	 * @return {Promise<void>} Once it is drawn, or has said why not.
	 */
	const load = () => {
		holder.setAttribute( 'aria-busy', 'true' );

		return ask( '/load' )
			.then( ( response ) => draw( response.html ) )
			.catch( ( error ) => fail( error.message ) )
			.finally( () => holder.removeAttribute( 'aria-busy' ) );
	};

	/**
	 * Hold the form still while it is sent: a letter typed after it was
	 * read would be gone when what was stored is drawn over it.
	 *
	 * @param {Function} work Does the sending.
	 * @return {Promise<*>} What it settles with.
	 */
	const held = ( work ) => {
		const flyout = element();
		const was = remember( flyout );
		const release = () => {
			flyout.inert = false;
			holder.removeAttribute( 'aria-busy' );

			// `inert` took the caret away.
			restore( flyout, { focus: was.focus } );
		};

		flyout.inert = true;
		holder.setAttribute( 'aria-busy', 'true' );

		return work().finally( release );
	};

	/**
	 * Show what was wrong, where it is wrong, and pass it on.
	 *
	 * @param {Error} error From the route.
	 */
	const refused = ( error ) => {
		showFailure( element(), error.message, error.data );

		throw error;
	};

	/**
	 * What the form would send, or a refusal when a required field in it is
	 * empty.
	 *
	 * @param {Element} flyout The form.
	 * @return {Object} The data.
	 */
	const filled = ( flyout ) => {
		const form = one( 'form', flyout );

		if ( ! form ) {
			throw new Error( strings().loadFailed );
		}

		clearFieldErrors( flyout );
		all( '.wp-flyout-alert', flyout ).forEach( ( alert ) =>
			alert.remove()
		);

		const empty = missing( form );

		if ( empty.length ) {
			empty.forEach( ( control ) => control.classList.add( 'error' ) );
			showAlert( flyout, strings().required, 'error' );
			empty[ 0 ].focus();

			throw new Error( strings().required );
		}

		return collect( form );
	};

	kept.form = {
		element,
		isThere: () => !! one( '.wp-flyout-inline form', holder ),

		// One taken off the page has nothing left to lose.
		isDirty: () =>
			holder.isConnected && !! element() && isDirty( element() ),
		isNew: () => ! config.data.id || '0' === String( config.data.id ),
		reload: load,

		/**
		 * Ask whether it could be saved as it stands.
		 *
		 * @return {Promise<void>} Rejects with what is wrong, once the
		 *                         form says it too.
		 */
		check: async () => {
			const data = filled( element() );

			await held( () => ask( '/check', { form_data: data } ) ).catch(
				refused
			);
		},

		/**
		 * Save it, and draw it again as it was stored.
		 *
		 * @param {number|string} [id] The record, for a form that was drawn
		 *                             before there was one.
		 * @return {Promise<void>} Rejects with what is wrong, once the form
		 *                         says it too.
		 */
		save: async ( id ) => {
			if ( id ) {
				config.data.id = id;
			}

			const data = filled( element() );
			const response = await held( () =>
				ask( '/save', { form_data: data } )
			).catch( refused );

			config.flyout = response.flyout || config.flyout;
			config.data.id = response.id || config.data.id;

			// Saved, and not drawn: never left as it was, or the next save
			// would add again what this one has added.
			if ( response.html ) {
				draw( response.html );
			} else {
				await load();
			}
		},
	};

	// How an action in it draws it again: as here, not in a panel.
	config.redraw = load;
	kept.form.ready = load();

	return kept.form;
}
