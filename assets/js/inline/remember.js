/**
 * How a form drawn in a page was left, so that drawing it again after a
 * save does not lose the place: its tab, what is unfolded, and the control
 * with the caret in it.
 */

import { all, one } from '../lib/dom';

// What folds and unfolds: a repeater's rows, the folds in them, and a tab
// of a row. Not a menu or a list of choices, which open over the page.
const TOGGLES =
	'.field-kit__repeater-toggle, [aria-controls][aria-expanded]:not([role="combobox"]):not([aria-haspopup]), [role="tab"]:not(.wp-flyout-tab)';

/**
 * Whether one of those is open, or chosen.
 *
 * @param {Element} toggle The button.
 * @return {boolean} Open.
 */
const isOpen = ( toggle ) =>
	'true' ===
	( toggle.getAttribute( 'aria-expanded' ) ??
		toggle.getAttribute( 'aria-selected' ) );

/**
 * Remember how a form is.
 *
 * @param {Element|null} flyout The form.
 * @return {Object} For restore().
 */
export function remember( flyout ) {
	if ( ! flyout ) {
		return {};
	}

	const holder = flyout.ownerDocument.activeElement;

	return {
		tab: one( '.wp-flyout-tab.active', flyout )?.dataset.tab || '',
		toggles: all( TOGGLES, flyout ).map( isOpen ),
		folds: all( 'details', flyout ).map( ( fold ) => fold.open ),
		focus:
			holder && flyout.contains( holder )
				? holder.getAttribute( 'name' ) || ''
				: '',
	};
}

/**
 * Put a form drawn again the way it was.
 *
 * What is open is matched by its place, so only when the two have as many:
 * a form with other rows in it than the one that was sent opens as it is
 * drawn.
 *
 * @param {Element} flyout The form.
 * @param {Object}  was    From remember().
 */
export function restore( flyout, was ) {
	if ( was.tab ) {
		all( '.wp-flyout-tab:not(.active)', flyout )
			.filter( ( tab ) => tab.dataset.tab === was.tab )
			.forEach( ( tab ) => tab.click() );
	}

	const toggles = all( TOGGLES, flyout );

	if ( was.toggles && was.toggles.length === toggles.length ) {
		toggles.forEach( ( toggle, at ) => {
			// A tab is left by choosing another, never by pressing it again.
			const differs = isOpen( toggle ) !== was.toggles[ at ];

			if ( differs && ( was.toggles[ at ] || ! isTab( toggle ) ) ) {
				toggle.click();
			}
		} );
	}

	const folds = all( 'details', flyout );

	if ( was.folds && was.folds.length === folds.length ) {
		folds.forEach( ( fold, at ) => {
			fold.open = was.folds[ at ];
		} );
	}

	if ( was.focus ) {
		all( '[name]', flyout )
			.find( ( control ) => control.getAttribute( 'name' ) === was.focus )
			?.focus( { preventScroll: true } );
	}
}

/**
 * Whether a toggle is a tab.
 *
 * @param {Element} toggle The button.
 * @return {boolean} A tab.
 */
function isTab( toggle ) {
	return 'tab' === toggle.getAttribute( 'role' );
}
