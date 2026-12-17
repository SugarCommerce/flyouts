/**
 * A form in the block editor, saved with the post it is under.
 *
 * Checked before the post is saved, so what cannot be saved stops the whole
 * save and nothing is half done; saved after it, once the post's own title
 * and status are stored. What either says is wrong is WordPress's own
 * "Updating failed" notice as well as the form's.
 */

import { addAction, addFilter } from '@wordpress/hooks';

import { build } from '../lib/config';

/**
 * Save a form whenever the post is saved, and ask before the page is left
 * with changes in it.
 *
 * An autosave leaves it alone, as it leaves a meta box.
 *
 * @param {Object}   form         From mount().
 * @param {Object}   [options]    How.
 * @param {Function} [options.id] The record the post was given, asked once the
 *                                post is saved, for a form drawn before there
 *                                was one. It may throw, to say why there is none.
 */
export function saveWithPost( form, { id } = {} ) {
	const name = `${ build() || 'sugarcommerce-flyouts' }/inline`;

	addFilter( 'editor.preSavePost', name, async ( edits, options ) => {
		if ( ! options?.isAutosave && form.isDirty() ) {
			await form.check();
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
				await form.save( form.isNew() && id ? id( post ) : 0 );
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
