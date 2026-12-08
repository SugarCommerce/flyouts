<?php
/**
 * Component data resolution tests.
 *
 * @package SugarCommerce\Flyouts
 */

declare( strict_types=1 );

namespace SugarCommerce\Flyouts\Tests\Components;

use SugarCommerce\Flyouts\Components;
use SugarCommerce\Flyouts\Components\InfoGrid;
use PHPUnit\Framework\TestCase;

/**
 * How a flyout finds a field's value in whatever the `load` callback handed
 * back. It accepts several shapes, and the one it did not accept is the one
 * everybody uses: a plain object's property.
 */
final class ComponentsTest extends TestCase {

	/**
	 * A value is found on a plain object's property.
	 *
	 * Which is what a `load` callback usually returns — a row cast to an
	 * object, or a WP_Post, whose post_title is a property and not a getter.
	 * Without this the flyout opened with every field empty, and this
	 * library's own README example — `'load' => fn( $id ) => get_post( $id )`
	 * — could not have worked.
	 */
	public function test_a_value_is_read_from_a_property(): void {
		$row = (object) [ 'name' => 'Ada Lovelace', 'amount' => 0 ];

		$this->assertSame( 'Ada Lovelace', Components::resolve_value( 'name', $row ) );

		// Zero is a value.
		$this->assertSame( 0, Components::resolve_value( 'amount', $row ) );

		$this->assertNull( Components::resolve_value( 'nothing', $row ) );
	}

	/**
	 * A getter still wins over a property of the same name.
	 */
	public function test_a_getter_is_preferred_to_a_property(): void {
		$object = new class {
			public $name = 'from the property';

			public function get_name(): string {
				return 'from the getter';
			}
		};

		$this->assertSame( 'from the getter', Components::resolve_value( 'name', $object ) );
	}

	/**
	 * An array still resolves by key.
	 */
	public function test_an_array_resolves_by_key(): void {
		$this->assertSame( 'blue', Components::resolve_value( 'colour', [ 'colour' => 'blue' ] ) );
		$this->assertNull( Components::resolve_value( 'missing', [ 'colour' => 'blue' ] ) );
	}
	/**
	 * Every registered component names a class that exists.
	 *
	 * The map is a constant, so a renamed or deleted class is not an error
	 * until someone puts that component on a panel — at which point it is a
	 * fatal on their screen rather than a failure here.
	 */
	public function test_every_component_names_a_real_class(): void {
		$missing = [];

		foreach ( Components::all() as $type => $component ) {
			if ( ! class_exists( $component['class'] ) ) {
				$missing[] = sprintf( '%s => %s', $type, $component['class'] );
			}
		}

		$this->assertSame( [], $missing, 'Missing: ' . implode( ', ', $missing ) );
	}

	/**
	 * A component is told apart from a field.
	 *
	 * Which is the one question the whole registry exists to answer: a field
	 * goes through the fields package's field set, a component draws itself.
	 */
	public function test_a_component_is_told_apart_from_a_field(): void {
		$this->assertTrue( Components::is_component( 'activity' ) );

		// Dropped: one record's history drawn twice. `activity` is both.
		$this->assertFalse( Components::is_component( 'timeline' ) );
		$this->assertFalse( Components::is_component( 'notes' ) );
		$this->assertFalse( Components::is_component( 'text' ) );

		// Unregistered on purpose — it is a fields type now, reached through
		// FormField's aliases rather than a second implementation.
		$this->assertFalse( Components::is_component( 'gallery' ) );
		$this->assertFalse( Components::is_component( 'feature_list' ) );
	}

	/**
	 * A consumer can register one of their own.
	 */
	public function test_a_consumer_can_register_a_component(): void {
		Components::register(
			'demo_thing',
			[ 'class' => DemoComponent::class, 'data' => 'rows' ]
		);

		$this->assertTrue( Components::is_component( 'demo_thing' ) );
		$this->assertInstanceOf( DemoComponent::class, Components::create( 'demo_thing', [] ) );
	}

	/**
	 * A component that does not exist is refused at registration.
	 *
	 * Rather than at render, which is a fatal on somebody's screen.
	 */
	public function test_a_missing_class_is_refused(): void {
		$this->expectException( \InvalidArgumentException::class );

		Components::register( 'nope', [ 'class' => 'Not\\A\\Class' ] );
	}

	/**
	 * A single-key component takes whatever was at the field's key.
	 */
	public function test_a_single_key_component_takes_what_was_there(): void {
		$this->assertSame(
			[ 'events' => [ 'a', 'b' ] ],
			Components::resolve_data( 'activity', 'history', (object) [ 'history' => [ 'a', 'b' ] ] )
		);
	}

	/**
	 * A whole configuration at the field's own key is used as it stands.
	 *
	 * Which is what a `{key}_data()` method returns: the component's
	 * configuration, assembled, rather than one column.
	 */
	public function test_a_whole_configuration_is_used_as_it_stands(): void {
		$row = (object) [ 'summary' => [ 'total' => 900, 'currency' => 'GBP' ] ];

		$this->assertSame(
			[ 'total' => 900, 'currency' => 'GBP' ],
			Components::resolve_data( 'price_summary', 'summary', $row )
		);
	}

	/**
	 * Otherwise each key is looked up in its own right.
	 *
	 * Which is what a plain database row looks like — one column per key.
	 */
	public function test_separate_keys_are_looked_up_separately(): void {
		$row = (object) [ 'total' => 900, 'currency' => 'GBP' ];

		$resolved = Components::resolve_data( 'price_summary', 'summary', $row );

		$this->assertSame( 900, $resolved['total'] );
		$this->assertSame( 'GBP', $resolved['currency'] );
		$this->assertNull( $resolved['tax'] );
	}

	/**
	 * A header needs the media frame only when it can be edited.
	 *
	 * The one asset that depends on configuration rather than type, so it is
	 * the one that would be quietly lost by a simpler lookup.
	 */
	public function test_a_header_loads_the_media_frame_only_when_editable(): void {
		$this->assertNull( Components::get_asset( 'header' ) );
		$this->assertSame( 'image-picker', Components::get_asset( 'header', [ 'editable' => true ] ) );
	}

	/**
	 * A component with no asset says so.
	 */
	public function test_a_component_without_an_asset_says_so(): void {
		$this->assertNull( Components::get_asset( 'info_grid' ) );
		$this->assertNull( Components::get_asset( 'not_a_component' ) );
	}

	/**
	 * A row of an info grid can say what its value is short for.
	 *
	 * "2 weeks ago" is the date it stands for on hover. On the value and
	 * escaped, since it is as much out of somebody's database as the value.
	 */
	public function test_an_info_grid_row_carries_its_title(): void {
		$html = Components::create(
			'info_grid',
			[
				'items' => [
					[ 'label' => 'Issued', 'value' => '2 weeks ago', 'title' => '1 November 2026 "9:00"' ],
					[ 'label' => 'Expires', 'value' => 'Never' ],
				],
			]
		)->render();

		$this->assertStringContainsString( 'class="wp-flyout-info-value" title="1 November 2026 &quot;9:00&quot;"', $html );
		$this->assertSame( 1, substr_count( $html, ' title="' ), 'a row with no title has no attribute' );
	}

	/**
	 * A grid of facts can be set apart from what a card drew above it, by
	 * the component or by the markup helper, and is not unless asked.
	 */
	public function test_an_info_grid_can_be_divided(): void {
		$rows = [ [ 'label' => 'Country', 'value' => 'France' ] ];

		$this->assertStringContainsString( 'class="wp-flyout-info-grid columns-2 is-divided my-facts"', InfoGrid::grid( $rows, [ 'divided' => true, 'class' => 'my-facts' ] ) );
		$this->assertStringContainsString( 'class="wp-flyout-info-grid columns-2"', InfoGrid::grid( $rows ) );
		$this->assertStringContainsString( 'class="wp-flyout-info-grid columns-2 is-divided"', Components::create( 'info_grid', [ 'items' => $rows, 'divided' => true ] )->render() );
		$this->assertStringContainsString( 'class="wp-flyout-info-grid columns-2"', Components::create( 'info_grid', [ 'items' => $rows ] )->render() );

		$css = (string) file_get_contents( dirname( __DIR__, 2 ) . '/assets/css/wp-flyout.css' );

		$this->assertMatchesRegularExpression( '/\.wp-flyout-section \.wp-flyout-info-grid\.is-divided\s*\{[^}]*padding-top:\s*16px;[^}]*border-top:\s*1px solid/', $css );
		$this->assertMatchesRegularExpression( '/\.wp-flyout-info-item\s*\{[^}]*min-width:\s*0;/', $css, 'A long fact wraps in its column.' );
	}

	/**
	 * A records table's column that is the record itself says so, on its
	 * heading and its cells, and its link is drawn strong; any other
	 * column keeps only its own class.
	 */
	public function test_a_records_column_can_draw_its_link_strong(): void {
		$html = Components::create(
			'data_table',
			[
				'class'   => 'wp-flyout-records',
				'columns' => [
					'name'  => [ 'label' => 'Product', 'class' => 'wp-flyout-col-text', 'link' => 'strong' ],
					'buyer' => [ 'label' => 'Buyer', 'class' => 'wp-flyout-col-text', 'link' => 'loud' ],
					'total' => 'Total',
				],
				'data'    => [ [ 'name' => 'Pack', 'buyer' => 'Ann', 'total' => '£7' ] ],
			]
		)->render();

		$this->assertSame( 2, substr_count( $html, 'class="wp-flyout-col-text wp-flyout-col-strong"' ), 'the heading and the cell' );
		$this->assertSame( 2, substr_count( $html, 'class="wp-flyout-col-text"' ), 'an unknown link style is ignored' );

		$css = (string) file_get_contents( dirname( __DIR__, 2 ) . '/assets/css/wp-flyout.css' );

		$this->assertMatchesRegularExpression( '/\.wp-flyout-records \.wp-flyout-col-strong a\s*\{[^}]*font-weight:\s*600;[^}]*color:\s*var\(--wp-flyout-primary\);/', $css );
	}
}

/**
 * A component to register, for the registration test.
 */
final class DemoComponent implements \SugarCommerce\Flyouts\Renderable {

	/**
	 * Construct.
	 *
	 * @param array<string, mixed> $config Component configuration.
	 */
	public function __construct( array $config = [] ) {
	}

	/**
	 * Render.
	 *
	 * @return string
	 */
	public function render(): string {
		return '';
	}
}
