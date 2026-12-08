/**
 * The chart component: says the point under the pointer, or under the
 * arrow keys once the chart has focus -- a rule down the plot, a dot on
 * the line and the point's sentence under it. Leaving puts the summary back.
 *
 * Delegated from the document: a panel arrives over REST long after this
 * has run, and is replaced by the next one.
 */

import { on } from '../lib/dom';

// Which point each chart is showing, kept on the element.
const AT = Symbol.for( 'sugarcommerce-flyouts-chart' );

/**
 * Show one point of a chart, or none.
 *
 * @param {Element}      chart The `.wp-flyout-chart`.
 * @param {Element|null} hit   The point's strip, or null for none.
 */
export function point( chart, hit ) {
	const readout = chart.querySelector( '.wp-flyout-chart-readout' );
	const dot = chart.querySelector( '.wp-flyout-chart-dot' );
	const rule = chart.querySelector( '.wp-flyout-chart-rule' );
	chart[ AT ] = hit || null;

	if ( ! hit ) {
		if ( readout ) {
			readout.textContent = readout.getAttribute( 'data-summary' ) || '';
		}

		if ( dot ) {
			dot.hidden = true;
		}

		if ( rule ) {
			rule.setAttribute( 'hidden', 'hidden' );
		}

		return;
	}

	const box = chart.querySelector( 'svg' ).viewBox.baseVal;
	const x = parseFloat( hit.getAttribute( 'data-x' ) );
	const y = parseFloat( hit.getAttribute( 'data-y' ) );

	if ( readout ) {
		readout.textContent = hit.getAttribute( 'data-label' ) || '';
	}

	// The drawing is stretched to its box, so a place in it is a share of
	// the box's width and height.
	if ( dot ) {
		dot.hidden = false;
		dot.style.left = ( x / box.width ) * 100 + '%';
		dot.style.top = ( y / box.height ) * 100 + '%';
	}

	if ( rule ) {
		rule.removeAttribute( 'hidden' );
		rule.setAttribute( 'x1', x );
		rule.setAttribute( 'x2', x );
	}
}

/**
 * Which point a key moves to, from the one shown (-1 for none).
 *
 * @param {string} key   The key pressed.
 * @param {number} at    The point shown.
 * @param {number} count How many points there are.
 * @return {number|null} The point, or null for a key that moves nothing.
 */
export function step( key, at, count ) {
	switch ( key ) {
		case 'ArrowRight':
			return -1 === at ? 0 : Math.min( count - 1, at + 1 );
		case 'ArrowLeft':
			return -1 === at ? count - 1 : Math.max( 0, at - 1 );
		case 'Home':
			return 0;
		case 'End':
			return count - 1;
	}

	return null;
}

/**
 * Listen for the pointer and the keys on every chart, now or later.
 */
export function bindCharts() {
	const show = ( event, hit ) =>
		point( hit.closest( '.wp-flyout-chart' ), hit );

	on( document, 'mouseover', '.wp-flyout-chart-hit', show );
	on( document, 'touchstart', '.wp-flyout-chart-hit', show );

	// Out of the chart altogether, not from one strip to the next.
	on( document, 'mouseout', '.wp-flyout-chart', ( event, chart ) => {
		if ( ! chart.contains( event.relatedTarget ) ) {
			point( chart, null );
		}
	} );

	on( document, 'focusout', '.wp-flyout-chart', ( event, chart ) =>
		point( chart, null )
	);

	on( document, 'keydown', '.wp-flyout-chart', ( event, chart ) => {
		const hits = Array.from(
			chart.querySelectorAll( '.wp-flyout-chart-hit' )
		);
		const to = step( event.key, hits.indexOf( chart[ AT ] ), hits.length );

		if ( null === to ) {
			return;
		}

		event.preventDefault();
		point( chart, hits[ to ] );
	} );
}
