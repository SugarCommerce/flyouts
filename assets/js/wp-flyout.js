/**
 * The panels: opening and closing them, loading and saving a record,
 * the header's menu and arrows, the questions a panel asks, the form an
 * action asks for, and alerts.
 *
 * Registered as `{prefix}-wp-flyout`, with `-manager`, `-alert` and
 * `-prompt` kept as handles that bring it (Assets::register_assets()).
 * Publishes the panel API (panel/panel.js) in its build's own entry,
 * `window.SugarCommerceFlyouts[ prefix ].panel`, and beside it `inline`, for
 * a form drawn in a page (inline/inline.js) -- never as a page global
 * another plugin's copy would overwrite.
 */

import domReady from '@wordpress/dom-ready';

import { bindAlerts } from './lib/alert';
import { saveWithPost } from './inline/editor';
import { mount } from './inline/inline';
import { own } from './lib/config';
import { init as initManager } from './manager/init';
import { watchEscape } from './panel/escape';
import panel from './panel/panel';
import { bindParts } from './panel/parts';

// Asked on the way down, before any widget in a panel has handled it.
watchEscape();

own().panel = panel;
own().inline = { mount, saveWithPost };

domReady( () => {
	panel.init();
	initManager();
	bindAlerts();
	bindParts();
} );
