/**
 * Drawing a panel again after a component's action asked for it.
 */

import { all } from '../lib/dom';
import { settings } from '../lib/config';
import { reload } from '../lib/page';
import { panelConfig } from '../lib/store';

/**
 * Open the panel again from the trigger that opened it, or load the page
 * again when there is no such trigger. A form in a page draws itself again.
 *
 * @param {Element} flyout The panel.
 */
export function reloadFlyout( flyout ) {
	const { redraw } = panelConfig( flyout );

	if ( redraw ) {
		redraw();
		return;
	}

	const trigger = all( '[data-flyout-instance]' ).find(
		( element ) => element.dataset.flyoutInstance === flyout.id
	);
	const panel = settings().panel;

	if ( ! trigger || ! panel ) {
		reload();
		return;
	}

	panel.close( flyout.id );
	setTimeout( () => trigger.click(), 300 );
}
