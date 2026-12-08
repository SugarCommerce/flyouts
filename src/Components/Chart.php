<?php
/**
 * Chart Component
 *
 * A small area chart of one record over time.
 *
 * @package     SugarCommerce\Flyouts\Components
 * @copyright   Copyright (c) 2026, ArrayPress Limited
 * @license     GPL2+
 * @since       1.0.0
 */

declare( strict_types=1 );

namespace SugarCommerce\Flyouts\Components;

use SugarCommerce\Flyouts\Renderable;
use SugarCommerce\Text\Display\Sparkline;

/**
 * A line with a fading fill under it: what a discount has earned since it
 * was first used, a product's sales, a subscription's payments.
 *
 * Drawn as an SVG (the text package's Sparkline) rather than by a charting
 * script: a panel arrives as markup over REST, and a charting library on
 * every screen with a panel for one small picture would cost more than the
 * picture is worth. It takes the admin's own colour.
 *
 * It says what it shows in words as well. The picture is labelled with a
 * sentence (`summary`), which is also printed under it; each point has its
 * own sentence, shown under the chart as the pointer moves along it or as
 * the arrow keys do once it has focus (the `chart` script). Without the
 * script every point still has its sentence as a tooltip.
 *
 * Fewer than two points is not a line: the chart prints `empty` instead, in
 * the quiet grey a feed says it has nothing in, or nothing at all.
 *
 * @since 1.0.0
 */
class Chart implements Renderable {

	/**
	 * The drawing's width and height, in its own units. It is stretched to
	 * its box, which the stylesheet makes 120 pixels high (96 on a phone).
	 *
	 * @since 1.0.0
	 */
	private const int WIDTH  = 600;
	private const int HEIGHT = 120;

	/**
	 * Component configuration.
	 *
	 * @var array<string, mixed>
	 * @since 1.0.0
	 */
	private array $config;

	/**
	 * Take the configuration over the defaults, and give the chart an id
	 * when it has none.
	 *
	 * @param array<string, mixed> $config {
	 *     @type string $id      The figure's id; made up when empty.
	 *     @type array  $points  What to plot, oldest first: each a `value`
	 *                           and the `label`, a sentence that says it.
	 *     @type string $summary What the whole chart shows, in a sentence.
	 *     @type string $start   What to write under its left end.
	 *     @type string $end     What to write under its right end.
	 *     @type string $empty   What to say with fewer than two points.
	 *     @type string $class   More classes for the figure.
	 * }
	 *
	 * @since 1.0.0
	 */
	public function __construct( array $config = [] ) {
		$this->config = wp_parse_args( $config, self::get_defaults() );

		if ( empty( $this->config['id'] ) ) {
			// Random, not counted: panels arrive over REST, each counting from
			// one again, and two charts must not share a gradient.
			$this->config['id'] = 'wp-flyout-chart-' . wp_generate_uuid4();
		}

		if ( ! is_array( $this->config['points'] ) ) {
			$this->config['points'] = [];
		}
	}

	/**
	 * Get default configuration.
	 *
	 * @return array<string, mixed>
	 * @since 1.0.0
	 */
	private static function get_defaults(): array {
		return [
			'id'      => '',
			'points'  => [],
			'summary' => '',
			'start'   => '',
			'end'     => '',
			'empty'   => '',
			'class'   => '',
		];
	}

	/**
	 * Render the component.
	 *
	 * @return string
	 * @since 1.0.0
	 */
	#[\Override]
	public function render(): string {
		$points = array_values( array_filter( $this->config['points'], 'is_array' ) );
		$count  = count( $points );

		if ( $count < 2 ) {
			$empty = (string) $this->config['empty'];

			return '' === $empty ? '' : '<p class="wp-flyout-chart-empty">' . esc_html( $empty ) . '</p>';
		}

		$id     = (string) $this->config['id'];
		$values = array_map( static fn( array $point ): float => (float) ( $point['value'] ?? 0 ), $points );

		// Four units clear of the top edge, so the line's own width is not
		// cut where it peaks.
		$shape = [
			'width'   => self::WIDTH,
			'height'  => self::HEIGHT,
			'padding' => [ 'top' => 4 ],
		];
		$step  = self::WIDTH / ( $count - 1 );
		$hits  = '';

		foreach ( Sparkline::points( $values, $shape ) as $index => [ $x, $y ] ) {
			$label = (string) ( $points[ $index ]['label'] ?? '' );
			$left  = round( max( 0, $x - $step / 2 ), 2 );

			// A strip the full height for each point, which is what the
			// pointer is over long before it is over the line.
			$hits .= sprintf(
				'<rect class="wp-flyout-chart-hit" x="%1$s" y="0" width="%2$s" height="%3$d" data-x="%4$s" data-y="%5$s" data-label="%6$s"><title>%7$s</title></rect>',
				esc_attr( (string) $left ),
				esc_attr( (string) round( $step, 2 ) ),
				self::HEIGHT,
				esc_attr( (string) $x ),
				esc_attr( (string) $y ),
				esc_attr( $label ),
				esc_html( $label )
			);
		}

		$summary = (string) $this->config['summary'];
		$rule    = sprintf(
			'<line class="wp-flyout-chart-rule" x1="0" x2="0" y1="0" y2="%d" vector-effect="non-scaling-stroke" hidden="hidden"/>',
			self::HEIGHT
		);

		$svg = Sparkline::svg(
			$values,
			$shape + [
				'stretch'    => true,
				'class'      => 'wp-flyout-chart-svg',
				'area_class' => 'wp-flyout-chart-area',
				'line_class' => 'wp-flyout-chart-line',
				'label'      => $summary,
				'id'         => $id . '-fill',
				'inside'     => $rule . $hits,
			]
		);

		$classes = trim( 'wp-flyout-chart ' . (string) $this->config['class'] );

		return sprintf(
			'<figure id="%1$s" class="%2$s" tabindex="0" aria-describedby="%1$s-readout">'
			. '<div class="wp-flyout-chart-plot">%3$s<span class="wp-flyout-chart-dot" hidden></span></div>'
			. '<div class="wp-flyout-chart-ends" aria-hidden="true"><span>%4$s</span><span>%5$s</span></div>'
			. '<figcaption class="wp-flyout-chart-readout" id="%1$s-readout" data-summary="%6$s" aria-live="polite">%7$s</figcaption>'
			. '</figure>',
			esc_attr( $id ),
			esc_attr( $classes ),
			$svg,
			esc_html( (string) $this->config['start'] ),
			esc_html( (string) $this->config['end'] ),
			esc_attr( $summary ),
			esc_html( $summary )
		);
	}
}
