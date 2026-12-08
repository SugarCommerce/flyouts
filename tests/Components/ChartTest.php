<?php
/**
 * The chart.
 *
 * @package SugarCommerce\Flyouts
 */

declare( strict_types=1 );

namespace SugarCommerce\Flyouts\Tests\Components;

use SugarCommerce\Flyouts\Assets;
use SugarCommerce\Flyouts\Components;
use SugarCommerce\Flyouts\Components\Chart;
use PHPUnit\Framework\TestCase;

/**
 * A small area chart that says each point in words: a strip per point with
 * its sentence, the summary under it, the two ends, and what it says when
 * there is no line to draw.
 */
final class ChartTest extends TestCase {

	/**
	 * Three points, oldest first.
	 *
	 * @var array<int, array{value: int, label: string}>
	 */
	private const POINTS = [
		[ 'value' => 0, 'label' => 'Monday: nothing' ],
		[ 'value' => 5, 'label' => 'Tuesday: £5 & more' ],
		[ 'value' => 10, 'label' => 'Wednesday: £10' ],
	];

	/**
	 * Render a chart.
	 *
	 * @param array<string, mixed> $config The field.
	 *
	 * @return string
	 */
	private function render( array $config ): string {
		return ( new Chart( $config + [ 'id' => 'sales' ] ) )->render();
	}

	public function test_a_strip_for_each_point_carries_its_sentence(): void {
		$html = $this->render( [ 'points' => self::POINTS ] );

		$this->assertSame( 3, substr_count( $html, 'class="wp-flyout-chart-hit"' ) );
		$this->assertStringContainsString( 'data-label="Tuesday: £5 &amp; more"', $html );
		$this->assertStringContainsString( '<title>Tuesday: £5 &amp; more</title>', $html );

		// The first point's strip starts at the left edge and the last at
		// its half step before the right one: 600 units over two steps.
		$this->assertStringContainsString( 'x="0" y="0" width="300" height="120" data-x="0"', $html );
		$this->assertStringContainsString( 'x="450" y="0" width="300" height="120" data-x="600"', $html );
	}

	public function test_the_summary_labels_the_picture_and_is_said_under_it(): void {
		$html = $this->render(
			[
				'points'  => self::POINTS,
				'summary' => '£15 in three days.',
				'start'   => '1 Dec',
				'end'     => 'Today',
				'class'   => 'my-chart',
			]
		);

		$this->assertStringContainsString( '<figure id="sales" class="wp-flyout-chart my-chart" tabindex="0" aria-describedby="sales-readout">', $html );
		$this->assertStringContainsString( 'aria-label="£15 in three days."', $html );
		$this->assertStringContainsString( 'id="sales-readout" data-summary="£15 in three days." aria-live="polite">£15 in three days.</figcaption>', $html );
		$this->assertStringContainsString( '<span>1 Dec</span><span>Today</span>', $html );
		$this->assertStringContainsString( 'class="wp-flyout-chart-rule"', $html );
		$this->assertStringContainsString( '<span class="wp-flyout-chart-dot" hidden></span>', $html );
	}

	public function test_fewer_than_two_points_is_its_empty_words_or_nothing(): void {
		$this->assertSame(
			'<p class="wp-flyout-chart-empty">A chart appears after the second sale.</p>',
			$this->render( [ 'points' => [ self::POINTS[0] ], 'empty' => 'A chart appears after the second sale.' ] )
		);
		$this->assertSame( '', $this->render( [ 'points' => [] ] ) );
		$this->assertSame( '', $this->render( [ 'points' => 'not a list' ] ) );
	}

	public function test_one_with_no_id_is_given_one(): void {
		$html = ( new Chart( [ 'points' => self::POINTS ] ) )->render();

		$this->assertMatchesRegularExpression( '/<figure id="wp-flyout-chart-[0-9a-f-]{36}"/', $html );
		$this->assertStringContainsString( 'aria-describedby="wp-flyout-chart-', $html );
	}

	public function test_it_is_a_component_with_its_own_script_and_stylesheet(): void {
		$this->assertSame( Chart::class, Components::get( 'chart' )['class'] );
		$this->assertSame( 'chart', Components::get_asset( 'chart' ) );
		$this->assertContains( 'summary', Components::get( 'chart' )['data'] );
		$this->assertTrue( Assets::enqueue_component( 'chart' ) );
	}
}
