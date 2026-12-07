<?php
/**
 * A markup field marked `hide_empty`.
 *
 * @package SugarCommerce\Flyouts
 */

declare( strict_types=1 );

namespace SugarCommerce\Flyouts\Tests\Panel;

use SugarCommerce\Flyouts\Manager;
use PHPUnit\Framework\TestCase;

/**
 * A card that is one piece of markup is left off a record it has nothing to
 * say about: the field goes, and with it the card it would have opened.
 */
final class HideEmptyTest extends TestCase {

	/**
	 * A clean hook registry, and a user who may do anything.
	 */
	protected function setUp(): void {
		$GLOBALS['fk_filters'] = [];
		$GLOBALS['wf_caps']    = null;
	}

	/**
	 * A panel with a details card and a Saved card of one markup field.
	 *
	 * @param array<string, mixed> $saved The Saved field's options.
	 *
	 * @return array<string, mixed>
	 */
	private static function config( array $saved = [] ): array {
		return [
			'id'       => 'panel',
			'title'    => 'Customer',
			'sections' => [
				'details' => 'Details',
				'saved'   => 'Saved',
			],
			'fields'   => [
				'name'  => [ 'type' => 'text', 'label' => 'Name', 'section' => 'details' ],
				'saved' => [ 'type' => 'markup', 'section' => 'saved', 'hide_empty' => true ] + $saved,
			],
		];
	}

	/**
	 * Render a panel over a record.
	 *
	 * @param array<string, mixed> $config Flyout configuration.
	 * @param object               $data   The record.
	 *
	 * @return string
	 */
	private function render( array $config, object $data ): string {
		return ( new Manager( 'hide' ) )->build_flyout( $config, $data, 1 )->render();
	}

	public function test_an_empty_field_and_its_card_are_not_drawn(): void {
		foreach ( [ '', '   ', null ] as $empty ) {
			$html = $this->render( self::config(), (object) [ 'name' => 'Ada', 'saved' => $empty ] );

			$this->assertStringContainsString( 'wp-flyout-section--details', $html );
			$this->assertStringNotContainsString( 'wp-flyout-section--saved', $html );
			$this->assertStringNotContainsString( '>Saved<', $html );
		}
	}

	public function test_a_field_with_something_to_show_is_drawn(): void {
		$html = $this->render( self::config(), (object) [ 'saved' => '<ul><li>A pack</li></ul>' ] );

		$this->assertStringContainsString( 'wp-flyout-section--saved', $html );
		$this->assertStringContainsString( '<li>A pack</li>', $html );
	}

	public function test_its_own_html_counts(): void {
		$html = $this->render( self::config( [ 'html' => '<p>Fixed</p>' ] ), (object) [] );

		$this->assertStringContainsString( 'wp-flyout-section--saved', $html );
	}

	public function test_without_the_option_an_empty_card_is_still_drawn(): void {
		$config = self::config();
		unset( $config['fields']['saved']['hide_empty'] );

		$this->assertStringContainsString( 'wp-flyout-section--saved', $this->render( $config, (object) [ 'saved' => '' ] ) );
	}

	public function test_a_card_with_another_field_stays(): void {
		$config                    = self::config();
		$config['fields']['since'] = [ 'type' => 'text', 'label' => 'Since', 'section' => 'saved' ];

		$html = $this->render( $config, (object) [ 'saved' => '' ] );

		$this->assertStringContainsString( 'wp-flyout-section--saved', $html );
		$this->assertStringContainsString( 'Since', $html );
	}
}
