<?php
/**
 * A panel's form drawn in a page.
 *
 * @package SugarCommerce\Flyouts
 */

declare( strict_types=1 );

namespace SugarCommerce\Flyouts\Tests\Rest;

use SugarCommerce\Flyouts\Flyouts;
use SugarCommerce\Flyouts\Manager;
use SugarCommerce\Flyouts\RestApi;
use PHPUnit\Framework\TestCase;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;

/**
 * The page has the product's name; the form under it has the rest. So the
 * form is drawn without the name and without a panel's furniture, a save is
 * handed the name as the record has it, and what comes back is the form as
 * it is now stored. It can also be asked whether it could be saved, with
 * nothing written.
 */
final class InlineTest extends TestCase {

	/**
	 * What `save` was handed, each time.
	 *
	 * @var array<int, array<int, mixed>>
	 */
	private static array $saved = [];

	/**
	 * A clean slate, and a user who may do anything.
	 */
	protected function setUp(): void {
		$GLOBALS['fk_filters'] = [];
		$GLOBALS['fk_actions'] = [];
		$GLOBALS['wf_caps']    = null;
		self::$saved           = [];
	}

	/**
	 * A shop whose product panel leaves the name to the page.
	 *
	 * @param string               $prefix The manager's prefix.
	 * @param array<string, mixed> $config More configuration.
	 *
	 * @return Manager
	 */
	private function shop( string $prefix, array $config = [] ): Manager {
		$manager = new Manager( $prefix );
		$product = $config + [
			'title'  => 'Product',
			'badge'  => 'Draft',
			'menu'   => [
				[
					'label' => 'View on site',
					'url'   => 'https://example.test/kit',
				],
			],
			'tabs'   => [ 'details' => 'Details' ],
			'fields' => [
				'name'  => [ 'type' => 'text', 'label' => 'Name', 'tab' => 'details' ],
				'price' => [ 'type' => 'number', 'label' => 'Price', 'tab' => 'details' ],
			],
			'load'   => static fn( $id ) => (object) [
				'name'  => 'Kit ' . $id,
				'price' => 5,
			],
			'save'   => static function ( $id, $values ) {
				self::$saved[] = [ $id, $values ];

				return (int) $id > 0 ? (int) $id : 31;
			},
			'inline' => static function ( array $panel ): array {
				unset( $panel['fields']['name'] );

				$panel['tabs']                  = [ 'prices' => 'Prices' ];
				$panel['fields']['price']['tab'] = 'prices';

				return $panel;
			},
		];

		$manager->register_flyout( 'product', $product );
		$manager->register_flyout( 'productnew', [ 'saved_as' => 'product' ] + $product );

		return $manager;
	}

	/**
	 * Ask a route something about the form in a page.
	 *
	 * @param string               $route  load, save or check.
	 * @param string               $prefix The manager.
	 * @param array<string, mixed> $params What else it carries.
	 *
	 * @return mixed A response's data, or an error.
	 */
	private function ask( string $route, string $prefix, array $params = [] ) {
		$request = new WP_REST_Request( 'POST', '/' . $route );

		foreach (
			$params + [
				'manager'   => $prefix,
				'flyout'    => 'product',
				'item_id'   => 7,
				'inline'    => true,
				'form_data' => [ 'price' => '9' ],
			] as $key => $value
		) {
			$request->set_param( $key, $value );
		}

		$answer = [ RestApi::class, 'handle_' . $route ]( $request );

		return $answer instanceof WP_REST_Response ? $answer->get_data() : $answer;
	}

	/**
	 * Its tabs and its fields, and nothing of a panel round them.
	 */
	public function test_the_form_is_drawn_without_the_panel(): void {
		$this->shop( 'inl_draw' );

		$html = $this->ask( 'load', 'inl_draw' )['html'];

		$this->assertStringContainsString( 'wp-flyout-inline', $html );
		$this->assertStringContainsString( 'role="group"', $html );
		$this->assertStringContainsString( 'data-tab="prices"', $html );
		$this->assertStringContainsString( 'name="price"', $html );

		foreach ( [ 'name="name"', 'role="dialog"', 'wp-flyout-header', 'wp-flyout-footer', 'View on site' ] as $panel ) {
			$this->assertStringNotContainsString( $panel, $html );
		}
	}

	/**
	 * The same flyout, opened as a panel, is as it was.
	 */
	public function test_the_panel_is_unchanged(): void {
		$this->shop( 'inl_panel' );

		$html = $this->ask( 'load', 'inl_panel', [ 'inline' => false ] )['html'];

		foreach ( [ 'name="name"', 'role="dialog"', 'wp-flyout-header', 'wp-flyout-save', 'data-tab="details"' ] as $panel ) {
			$this->assertStringContainsString( $panel, $html );
		}

		$this->assertStringNotContainsString( 'wp-flyout-inline', $html );
	}

	/**
	 * Down its side the tabs have an icon each; across a panel the same ones
	 * have none.
	 */
	public function test_its_tabs_have_icons(): void {
		$tabs = [
			'prices' => [
				'label' => 'Prices',
				'icon'  => 'heroicons-outline:chart-bar',
			],
		];

		$this->shop(
			'inl_icons',
			[
				'tabs'   => $tabs,
				'fields' => [
					'price' => [
						'type'  => 'number',
						'label' => 'Price',
						'tab'   => 'prices',
					],
				],
				'inline' => null,
			]
		);

		$page  = $this->ask( 'load', 'inl_icons' )['html'];
		$panel = $this->ask( 'load', 'inl_icons', [ 'inline' => false ] )['html'];

		$this->assertMatchesRegularExpression( '/role="tab"[^>]*data-tab="prices"[^>]*>\s*<svg[^>]*sugarcommerce-icon[^>]*>.*<\/svg>\s*Prices\s*<\/a>/s', $page );
		$this->assertStringContainsString( 'aria-orientation="vertical"', $page );
		$this->assertDoesNotMatchRegularExpression( '/data-tab="prices"[^>]*>\s*<svg/', $panel );
		$this->assertStringContainsString( 'aria-orientation="horizontal"', $panel );
	}

	/**
	 * A tab's sections stand side by side where it says so, and only there.
	 */
	public function test_a_tab_can_have_its_sections_as_cards(): void {
		$this->shop(
			'inl_cards',
			[
				'sections' => [
					'size' => 'Size',
					'look' => 'Look',
				],
				'tabs'     => [
					'facts' => [
						'label'  => 'Facts',
						'layout' => 'cards',
					],
					'rest'  => [ 'label' => 'Rest' ],
				],
				'fields'   => [
					'width'  => [
						'type'    => 'number',
						'tab'     => 'facts',
						'section' => 'size',
					],
					'colour' => [
						'type'    => 'text',
						'tab'     => 'facts',
						'section' => 'look',
					],
				],
				'inline'   => null,
			]
		);

		$page = $this->ask( 'load', 'inl_cards' )['html'];

		$this->assertMatchesRegularExpression( '/id="tab-facts"\s+class="[^"]* wp-flyout-tab-content--cards"/', $page );
		$this->assertDoesNotMatchRegularExpression( '/id="tab-rest"\s+class="[^"]*--cards/', $page );
	}

	/**
	 * A flyout that says nothing about it is drawn whole.
	 */
	public function test_without_its_own_layout_every_field_is_drawn(): void {
		$this->shop( 'inl_whole', [ 'inline' => null ] );

		$html = $this->ask( 'load', 'inl_whole' )['html'];

		$this->assertStringContainsString( 'name="name"', $html );
		$this->assertStringContainsString( 'name="price"', $html );
		$this->assertStringNotContainsString( 'wp-flyout-footer', $html );
	}

	/**
	 * What the page has is handed to `save` as the record has it: not
	 * missing, which is emptied, and not as somebody sent it.
	 */
	public function test_a_save_has_the_fields_the_page_has(): void {
		$this->shop( 'inl_save' );

		$answer = $this->ask(
			'save',
			'inl_save',
			[
				'form_data' => [
					'price' => '9',
					'name'  => 'Sent from elsewhere',
				],
			]
		);

		$this->assertSame( 7, self::$saved[0][0] );
		$this->assertSame( 'Kit 7', self::$saved[0][1]['name'] );
		$this->assertEquals( 9, self::$saved[0][1]['price'] );
		$this->assertSame( 7, $answer['id'] );
		$this->assertSame( 'product', $answer['flyout'] );
		$this->assertStringContainsString( 'wp-flyout-inline', $answer['html'] );
	}

	/**
	 * A panel's save answers as it always did, and posts every field.
	 */
	public function test_a_panels_save_is_unchanged(): void {
		$this->shop( 'inl_plain' );

		$answer = $this->ask( 'save', 'inl_plain', [ 'inline' => false ] );

		$this->assertSame( [ 'success', 'message' ], array_keys( $answer ) );
		$this->assertArrayNotHasKey( 'html', $answer );
		$this->assertNotSame( 'Kit 7', self::$saved[0][1]['name'] ?? '' );
	}

	/**
	 * A record made by the panel that adds is shown, once it is saved, by
	 * the one for a record there is.
	 */
	public function test_a_new_record_is_drawn_as_one_there_is(): void {
		$this->shop( 'inl_new' );

		$answer = $this->ask(
			'save',
			'inl_new',
			[
				'flyout'  => 'productnew',
				'item_id' => 0,
			]
		);

		$this->assertSame( 31, $answer['id'] );
		$this->assertSame( 'product', $answer['flyout'] );
		$this->assertMatchesRegularExpression( '/name="id" value="31"/', $answer['html'] );
	}

	/**
	 * Saved, and the form cannot be drawn: said to be saved, with no form.
	 */
	public function test_a_save_that_cannot_be_drawn_is_still_a_save(): void {
		$loads = 0;

		$this->shop(
			'inl_lost',
			[
				'load' => static function () use ( &$loads ) {
					if ( ++$loads > 1 ) {
						throw new \RuntimeException( 'Gone.' );
					}

					return (object) [ 'name' => 'Kit' ];
				},
			]
		);

		$answer = $this->ask( 'save', 'inl_lost' );

		$this->assertCount( 1, self::$saved );
		$this->assertTrue( $answer['success'] );
		$this->assertSame( '', $answer['html'] );
	}

	/**
	 * Asked whether it could be saved, it is not; and a refusal names its
	 * field as a save's does.
	 */
	public function test_a_check_writes_nothing_and_says_what_is_wrong(): void {
		$asked = [];

		$this->shop(
			'inl_check',
			[
				'check' => static function ( $id, $values ) use ( &$asked ) {
					$asked = [ $id, $values['name'] ];

					return (int) $values['price'] > 10
						? new WP_Error( 'too_high', 'Too much.', [ 'field' => 'price' ] )
						: true;
				},
			]
		);

		$this->assertSame( [ 'success' => true ], $this->ask( 'check', 'inl_check' ) );
		$this->assertSame( [ 7, 'Kit 7' ], $asked );

		$refused = $this->ask( 'check', 'inl_check', [ 'form_data' => [ 'price' => '11' ] ] );

		$this->assertInstanceOf( WP_Error::class, $refused );
		$this->assertSame( [ 'price' => 'Too much.' ], $refused->get_error_data()['fields'] );
		$this->assertSame( [], self::$saved );
	}

	/**
	 * A check runs the panel's `validate` too.
	 */
	public function test_a_check_validates(): void {
		$this->shop( 'inl_valid', [ 'validate' => static fn(): bool => false ] );

		$refused = $this->ask( 'check', 'inl_valid' );

		$this->assertInstanceOf( WP_Error::class, $refused );
		$this->assertSame( 'flyout_validation_failed', $refused->get_error_code() );
	}

	/**
	 * The place it is drawn in names the panel and the record, and is not
	 * there for somebody who may not open it.
	 */
	public function test_the_place_names_the_panel_and_the_record(): void {
		$this->shop( 'inlplace' );

		$place = Flyouts::inline( 'inlplace_product', [ 'id' => 7 ] );

		$this->assertStringContainsString( 'class="wp-flyout-holder"', $place );
		$this->assertStringContainsString( 'data-flyout-manager="inlplace"', $place );
		$this->assertStringContainsString( 'data-flyout="product"', $place );
		$this->assertStringContainsString( 'data-id="7"', $place );

		$GLOBALS['wf_caps'] = [];

		$this->assertSame( '', Flyouts::inline( 'inlplace_product', [ 'id' => 7 ] ) );
		$this->assertSame( '', Flyouts::inline( 'nobody_product' ) );
	}
}
