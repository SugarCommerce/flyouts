<?php
/**
 * Parts of a panel shown by a field's value.
 *
 * @package SugarCommerce\Flyouts
 */

declare( strict_types=1 );

namespace SugarCommerce\Flyouts\Tests\Panel;

use SugarCommerce\Flyouts\Manager;
use SugarCommerce\Flyouts\Parts;
use PHPUnit\Framework\TestCase;

/**
 * `show_parts`: what the panel carries for its script, and which parts a
 * value hides -- the fallback for a value not listed, the mirror field's
 * spaced string -- with anything unsafe or empty left out.
 */
final class PartsTest extends TestCase {

	/**
	 * A clean hook registry, and a user who may do anything.
	 */
	protected function setUp(): void {
		$GLOBALS['fk_filters'] = [];
		$GLOBALS['wf_caps']    = null;
	}

	/**
	 * A product's Type deciding its files, its pictures and its Specs tab.
	 *
	 * @return array<string, mixed>
	 */
	private static function parts(): array {
		return [
			'field'    => 'type',
			'parts'    => [
				'files'    => [ 'fields' => [ 'files', 'files_labels' ] ],
				'previews' => [ 'sections' => [ 'gallery' ] ],
				'specs'    => [ 'tabs' => [ 'specs' ] ],
				'nothing'  => [ 'fields' => [] ],
			],
			'values'   => [
				'download' => [ 'files', 'previews', 'specs', 'unknown' ],
				'service'  => [ 'previews' ],
				'bundle'   => [ 'files', 'previews', 'specs' ],
			],
			'fallback' => 'download',
			'mirror'   => 'hidden_parts',
		];
	}

	public function test_the_configuration_is_cleaned_for_the_script(): void {
		$clean = Parts::clean( self::parts() + [ 'extra' => 'dropped' ] );

		$this->assertSame( [ 'files', 'previews', 'specs' ], array_keys( $clean['parts'] ) );
		$this->assertSame( [ 'files', 'previews', 'specs' ], $clean['values']['download'] );
		$this->assertSame( 'hidden_parts', $clean['mirror'] );
		$this->assertArrayNotHasKey( 'extra', $clean );

		$this->assertSame( [], Parts::clean( [ 'field' => 'type' ] ) );
		$this->assertSame( [], Parts::clean( [ 'parts' => self::parts()['parts'] ] ) );
		$this->assertSame( [], Parts::clean( 'type' ) );
	}

	public function test_a_value_hides_what_it_does_not_show(): void {
		$this->assertSame( [ 'files', 'specs' ], Parts::hidden( self::parts(), 'service' ) );
		$this->assertSame( [], Parts::hidden( self::parts(), 'bundle' ) );

		// Not listed: what the fallback shows.
		$this->assertSame( [], Parts::hidden( self::parts(), 'course' ) );

		// Not listed and no fallback: nothing shows.
		$this->assertSame( [ 'files', 'previews', 'specs' ], Parts::hidden( [ 'fallback' => '' ] + self::parts(), 'course' ) );
	}

	public function test_the_mirror_holds_them_spaced(): void {
		$this->assertSame( ' files specs ', Parts::held( self::parts(), 'service' ) );
		$this->assertSame( ' ', Parts::held( self::parts(), 'bundle' ) );
	}

	public function test_the_panel_carries_it_and_a_callback_is_asked_with_the_record(): void {
		$parts = self::parts();
		$html  = ( new Manager( 'parts' ) )->build_flyout(
			[
				'id'         => 'panel',
				'title'      => 'Product',
				'show_parts' => static fn( $data ): array => [ 'fallback' => $data->kind ] + $parts,
				'fields'     => [ 'type' => [ 'type' => 'text', 'label' => 'Type' ] ],
			],
			(object) [ 'kind' => 'service' ],
			null
		)->render();

		$this->assertSame( 1, preg_match( '/data-flyout-parts="([^"]+)"/', $html, $found ) );

		$printed = json_decode( html_entity_decode( $found[1], ENT_QUOTES ), true );

		$this->assertSame( 'type', $printed['field'] );
		$this->assertSame( 'service', $printed['fallback'] );
		$this->assertSame( [ 'tabs' => [ 'specs' ] ], $printed['parts']['specs'] );
	}

	public function test_a_panel_without_it_carries_nothing(): void {
		$html = ( new Manager( 'parts' ) )->build_flyout( [ 'id' => 'panel', 'title' => 'Product', 'fields' => [] ], (object) [], null )->render();

		$this->assertStringNotContainsString( 'data-flyout-parts', $html );
	}
}
