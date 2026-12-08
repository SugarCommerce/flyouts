/**
 * The chart component's script (Assets, `{prefix}-chart`).
 */

import domReady from '@wordpress/dom-ready';

import { bindCharts } from './components/chart';

domReady( bindCharts );
