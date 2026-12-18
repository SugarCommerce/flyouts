<?php
/**
 * A flyout drawn in one of its views.
 *
 * @package SugarCommerce\Flyouts
 */

declare( strict_types=1 );

namespace SugarCommerce\Flyouts\Tests\Rest;

use SugarCommerce\Flyouts\Manager;
use SugarCommerce\Flyouts\RestApi;
use PHPUnit\Framework\TestCase;
use WP_REST_Request;
use WP_REST_Response;

/**
 * A product's quick edit shows its name and price and leaves its notes out;
 * the panel opened from its page leaves out the name the page has. Each is
 * the same flyout through a view: drawn with the view's fields, and saved
 * with the ones it left out as the record has them, so nothing it did not
 * show is emptied.
 */
final class ViewsTest extends TestCase {

	/**
	 * What `save` was handed, each time.
	 *
	 * @var array<int, array<int, mixed>>
	 */
	private static array $saved = [];

	/**
	 * Which view the flyout picks when a request names none.
	 *
	 * @var string
	 */
	private static string $default = '';

	/**
	 * A clean slate, and a user who may do anything.
	 */
	protected function setUp(): void {
		$GLOBALS['fk_filters'] = [];
		$GLOBALS['fk_actions'] = [];
		$GLOBALS['wf_caps']    = null;
		self::$saved           = [];
		self::$default         = '';
	}

	/**
	 * A shop whose product has a name, a price and notes, a quick view of
	 * the first two, a view for its page without the name, and a page form.
	 *
	 * @param string $prefix The manager's prefix.
	 *
	 * @return Manager
	 */
	private function shop( string $prefix ): Manager {
		$manager = new Manager( $prefix );
		$only    = static function ( array $panel, array $names ): array {
			$panel['fields'] = array_intersect_key( $panel['fields'], array_flip( $names ) );

			return $panel;
		};

		$manager->register_flyout(
			'product',
			[
				'title'  => 'Product',
				'tabs'   => [ 'details' => 'Details' ],
				'fields' => [
					'name'  => [ 'type' => 'text', 'label' => 'Name', 'tab' => 'details' ],
					'price' => [ 'type' => 'number', 'label' => 'Price', 'tab' => 'details' ],
					'notes' => [ 'type' => 'textarea', 'label' => 'Notes', 'tab' => 'details' ],
				],
				'views'  => [
					'quick' => static fn( array $panel ): array => $only( $panel, [ 'name', 'price' ] ),
					'page'  => static fn( array $panel ): array => $only( $panel, [ 'price', 'notes' ] ),
				],
				'view'   => static fn(): string => self::$default,
				'inline' => static fn( array $panel ): array => $only( $panel, [ 'notes' ] ),
				'load'   => static fn( $id ) => (object) [
					'name'  => 'Kit ' . $id,
					'price' => 5,
					'notes' => 'Forty breaks.',
				],
				'save'   => static function ( $id, $values ) {
					self::$saved[] = [ $id, $values ];

					return (int) $id;
				},
			]
		);

		return $manager;
	}

	/**
	 * Ask a route about the product's panel.
	 *
	 * @param string               $route  load or save.
	 * @param string               $prefix The manager.
	 * @param array<string, mixed> $params What else it carries.
	 *
	 * @return mixed A response's data.
	 */
	private function ask( string $route, string $prefix, array $params = [] ) {
		$request = new WP_REST_Request( 'POST', '/' . $route );

		foreach (
			$params + [
				'manager'   => $prefix,
				'flyout'    => 'product',
				'item_id'   => 7,
				'form_data' => [ 'price' => '9' ],
			] as $key => $value
		) {
			$request->set_param( $key, $value );
		}

		$answer = [ RestApi::class, 'handle_' . $route ]( $request );

		return $answer instanceof WP_REST_Response ? $answer->get_data() : $answer;
	}

	/**
	 * Drawn in the view a request names: its fields, and no others.
	 */
	public function test_a_view_draws_its_own_fields(): void {
		$this->shop( 'vw_draw' );

		$html = $this->ask( 'load', 'vw_draw', [ 'view' => 'quick' ] )['html'];

		$this->assertStringContainsString( 'name="name"', $html );
		$this->assertStringContainsString( 'name="price"', $html );
		$this->assertStringNotContainsString( 'name="notes"', $html );
		$this->assertStringContainsString( 'role="dialog"', $html, 'Still a panel.' );
	}

	/**
	 * Saved in a view, `save` has every field: what the view left out as the
	 * record has it, never as emptied.
	 */
	public function test_a_save_in_a_view_keeps_what_it_left_out(): void {
		$this->shop( 'vw_save' );

		$this->ask(
			'save',
			'vw_save',
			[
				'view'      => 'page',
				'form_data' => [
					'price' => '9',
					'notes' => 'Fifty breaks.',
				],
			]
		);

		$this->assertSame( 'Kit 7', self::$saved[0][1]['name'] );
		$this->assertSame( 'Fifty breaks.', self::$saved[0][1]['notes'] );
		$this->assertEquals( 9, self::$saved[0][1]['price'] );
	}

	/**
	 * A request that names none gets the flyout's own view; one that names a
	 * view it does not have gets the whole flyout.
	 */
	public function test_the_flyouts_own_view_is_the_default(): void {
		$this->shop( 'vw_default' );

		self::$default = 'quick';

		$this->assertStringNotContainsString( 'name="notes"', $this->ask( 'load', 'vw_default' )['html'] );

		$this->ask( 'save', 'vw_default' );
		$this->assertSame( 'Forty breaks.', self::$saved[0][1]['notes'], 'Kept, as the view did not show it.' );

		self::$default = '';

		$this->assertStringContainsString( 'name="notes"', $this->ask( 'load', 'vw_default' )['html'] );
		$this->assertStringContainsString( 'name="notes"', $this->ask( 'load', 'vw_default', [ 'view' => 'nonesuch' ] )['html'] );

		// The whole flyout saved: a field not sent is the form's own, emptied.
		$this->ask( 'save', 'vw_default' );
		$this->assertSame( '', (string) ( self::$saved[1][1]['notes'] ?? '' ) );
	}

	/**
	 * A form in a page is drawn from the whole flyout, whatever its own view.
	 */
	public function test_a_page_form_is_not_a_view(): void {
		$this->shop( 'vw_inline' );

		self::$default = 'quick';

		$html = $this->ask( 'load', 'vw_inline', [ 'inline' => true ] )['html'];

		$this->assertStringContainsString( 'name="notes"', $html );
		$this->assertStringNotContainsString( 'name="price"', $html );
	}
}
