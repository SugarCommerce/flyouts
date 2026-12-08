<?php
/**
 * A person.
 *
 * @package SugarCommerce\Flyouts
 */

declare( strict_types=1 );

namespace SugarCommerce\Flyouts\Tests\Components;

use SugarCommerce\Flyouts\Components\Person;
use PHPUnit\Framework\TestCase;

/**
 * A picture, a name and an address beside it; lines and tags under the
 * name; the address escaped; nothing for nobody.
 */
final class PersonTest extends TestCase {

	public function test_a_picture_a_name_and_an_address(): void {
		$this->assertSame(
			'<div class="wp-flyout-person"><img src="a.png"><div class="wp-flyout-person__text"><span class="wp-flyout-person__name"><a href="#c">Ann</a></span><span class="wp-flyout-person__email">ann&amp;co@example.test</span></div></div>',
			Person::card(
				[
					'avatar' => '<img src="a.png">',
					'name'   => '<a href="#c">Ann</a>',
					'email'  => 'ann&co@example.test',
				]
			)
		);
	}

	public function test_lines_and_tags_go_under_the_name(): void {
		$html = Person::card(
			[
				'name'  => 'Ann',
				'lines' => [ '<span class="since">Since May</span>', '' ],
				'tags'  => [ '<span class="badge">First order</span>' ],
				'class' => 'mine',
			]
		);

		$this->assertStringStartsWith( '<div class="wp-flyout-person has-more mine">', $html );
		$this->assertStringContainsString( '<span class="wp-flyout-person__name">Ann</span><span class="since">Since May</span><div class="wp-flyout-person__tags"><span class="badge">First order</span></div>', $html );
		$this->assertStringNotContainsString( '__email', $html );
	}

	public function test_an_address_alone_is_the_name_and_nobody_is_nothing(): void {
		$this->assertStringContainsString( '<span class="wp-flyout-person__name">b&lt;b@example.test</span></div>', Person::card( [ 'email' => 'b<b@example.test' ] ) );
		$this->assertSame( '', Person::card( [ 'avatar' => '<img>' ] ) );
	}

	public function test_the_look_is_the_packages(): void {
		$css = (string) file_get_contents( dirname( __DIR__, 2 ) . '/assets/css/wp-flyout.css' );

		$this->assertStringContainsString( '.wp-flyout-person.has-more {', $css );
		$this->assertStringContainsString( '.wp-flyout-person__email {', $css );
	}
}
