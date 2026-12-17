/**
 * A form in the block editor, saved with the post it is under.
 *
 * Checked before the post is saved, so what cannot be saved stops the whole
 * save and nothing is half done; saved after it, once the post's own title
 * and status are stored. What either says is wrong is said at the top of the
 * editor as well as in the form.
 */

import { addAction, addFilter } from '@wordpress/hooks';

import { build } from '../lib/config';

// What WordPress calls the notice that a save failed.
const NOTICE = 'editor-save';

/**
 * Say why a save was refused, in place of WordPress's notice: "Updating
 * failed. Keep this page open and try again", with why behind a button.
 * Nothing is the matter with the connection, and trying again is no help.
 *
 * @param {Function} work What may refuse it.
 * @return {Promise<*>} What it settles with.
 */
async function explained( work ) {
	try {
		return await work();
	} catch ( error ) {
		replaceNotice( error.message );

		throw error;
	}
}

/**
 * Put words of our own where WordPress is about to say a save failed, which
 * it does once the refusal has reached it.
 *
 * @param {string} message What to say.
 */
function replaceNotice( message ) {
	const { dispatch, select, subscribe } = window.wp?.data || {};

	if ( ! subscribe ) {
		return;
	}

	const { createErrorNotice, removeNotice } = dispatch( 'core/notices' );

	// One from a save before this is not the one being waited for.
	removeNotice( NOTICE );

	const stop = subscribe( () => {
		const { getNotices } = select( 'core/notices' );

		if ( getNotices().some( ( { id } ) => NOTICE === id ) ) {
			stop();
			createErrorNotice( message, { id: NOTICE } );
		}
	}, 'core/notices' );
}

/**
 * Save a form whenever the post is saved, and ask before the page is left
 * with changes in it.
 *
 * An autosave leaves it alone, as it leaves a meta box.
 *
 * @param {Object}   form            From mount().
 * @param {Object}   [options]       How.
 * @param {Function} [options.id]    The record the post was given, asked once
 *                                   the post is saved, for a form drawn before
 *                                   there was one. It may throw, to say why
 *                                   there is none.
 * @param {Function} [options.check] Anything else the post has to have before it
 *                                   is saved: handed what is about to be, it
 *                                   throws to refuse, saying why.
 */
export function saveWithPost( form, { id, check } = {} ) {
	const name = `${ build() || 'sugarcommerce-flyouts' }/inline`;

	addFilter( 'editor.preSavePost', name, async ( edits, options ) => {
		if ( ! options?.isAutosave ) {
			await explained( async () => {
				await check?.( edits );

				if ( form.isDirty() ) {
					await form.check();
				}
			} );
		}

		return edits;
	} );

	// After WordPress has posted the meta boxes, which saves the post again.
	addAction(
		'editor.savePost',
		name,
		async ( post, options ) => {
			if ( options?.isAutosave ) {
				return;
			}

			await form.ready;

			if ( form.isThere() && ( form.isDirty() || form.isNew() ) ) {
				await explained( () =>
					form.save( form.isNew() && id ? id( post ) : 0 )
				);
			}
		},
		20
	);

	window.addEventListener( 'beforeunload', ( event ) => {
		if ( form.isDirty() ) {
			event.preventDefault();
		}
	} );
}
