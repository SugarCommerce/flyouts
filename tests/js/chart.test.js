/**
 * The chart: the point under the pointer or the keys, and the summary back
 * when it is left.
 */

import { beforeAll, expect, test } from 'vitest';

import { bindCharts, step } from '../../assets/js/components/chart';

beforeAll( bindCharts );

/**
 * A chart of three points, as Components\Chart draws one.
 *
 * @return {Element} The figure.
 */
const draw = () => {
	const hit = ( x, y, label ) =>
		`<rect class="wp-flyout-chart-hit" x="${ x }" y="0" width="300" height="120" data-x="${ x }" data-y="${ y }" data-label="${ label }"></rect>`;

	document.body.innerHTML =
		'<figure class="wp-flyout-chart" tabindex="0"><div class="wp-flyout-chart-plot">' +
		'<svg viewBox="0 0 600 120"><line class="wp-flyout-chart-rule" hidden="hidden"></line>' +
		hit( 0, 120, 'One' ) +
		hit( 300, 60, 'Two' ) +
		hit( 600, 4, 'Three' ) +
		'</svg><span class="wp-flyout-chart-dot" hidden></span></div>' +
		'<figcaption class="wp-flyout-chart-readout" data-summary="All of it">All of it</figcaption></figure>';

	return document.querySelector( '.wp-flyout-chart' );
};

/**
 * What the chart says under it.
 *
 * @param {Element} chart The chart.
 * @return {string} Its readout.
 */
const readout = ( chart ) =>
	chart.querySelector( '.wp-flyout-chart-readout' ).textContent;

/**
 * Press a key on the chart.
 *
 * @param {Element} chart The chart.
 * @param {string}  name  The key.
 * @return {boolean} Whether nothing stopped it.
 */
const key = ( chart, name ) =>
	chart.dispatchEvent(
		new window.KeyboardEvent( 'keydown', {
			key: name,
			bubbles: true,
			cancelable: true,
		} )
	);

test( 'the pointer over a point says it, with a rule and a dot there', () => {
	const chart = draw();
	const hits = chart.querySelectorAll( '.wp-flyout-chart-hit' );

	hits[ 1 ].dispatchEvent(
		new window.MouseEvent( 'mouseover', { bubbles: true } )
	);

	const dot = chart.querySelector( '.wp-flyout-chart-dot' );
	const rule = chart.querySelector( '.wp-flyout-chart-rule' );

	expect( readout( chart ) ).toBe( 'Two' );
	expect( dot.hidden ).toBe( false );
	expect( dot.style.left ).toBe( '50%' );
	expect( dot.style.top ).toBe( '50%' );
	expect( rule.hasAttribute( 'hidden' ) ).toBe( false );
	expect( rule.getAttribute( 'x1' ) ).toBe( '300' );
} );

test( 'leaving the chart puts the summary back; moving within it does not', () => {
	const chart = draw();
	const hits = chart.querySelectorAll( '.wp-flyout-chart-hit' );

	hits[ 0 ].dispatchEvent(
		new window.MouseEvent( 'mouseover', { bubbles: true } )
	);
	hits[ 0 ].dispatchEvent(
		new window.MouseEvent( 'mouseout', {
			bubbles: true,
			relatedTarget: hits[ 1 ],
		} )
	);
	expect( readout( chart ) ).toBe( 'One' );

	hits[ 0 ].dispatchEvent(
		new window.MouseEvent( 'mouseout', {
			bubbles: true,
			relatedTarget: document.body,
		} )
	);
	expect( readout( chart ) ).toBe( 'All of it' );
	expect( chart.querySelector( '.wp-flyout-chart-dot' ).hidden ).toBe( true );
} );

test( 'the arrow keys, Home and End walk the points; other keys are left alone', () => {
	const chart = draw();

	key( chart, 'ArrowRight' );
	expect( readout( chart ) ).toBe( 'One' );
	key( chart, 'ArrowRight' );
	expect( readout( chart ) ).toBe( 'Two' );
	key( chart, 'End' );
	expect( readout( chart ) ).toBe( 'Three' );
	key( chart, 'ArrowRight' );
	expect( readout( chart ) ).toBe( 'Three' );
	key( chart, 'Home' );
	expect( readout( chart ) ).toBe( 'One' );

	expect( key( chart, 'Tab' ) ).toBe( true );

	chart.dispatchEvent(
		new window.FocusEvent( 'focusout', { bubbles: true } )
	);
	expect( readout( chart ) ).toBe( 'All of it' );
} );

test( 'ArrowLeft from nothing starts at the end', () => {
	expect( step( 'ArrowLeft', -1, 5 ) ).toBe( 4 );
	expect( step( 'ArrowRight', -1, 5 ) ).toBe( 0 );
	expect( step( 'ArrowLeft', 0, 5 ) ).toBe( 0 );
	expect( step( 'a', 2, 5 ) ).toBe( null );
} );
