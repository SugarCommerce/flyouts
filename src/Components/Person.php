<?php
/**
 * Person Component
 *
 * Who a record is about, as one line: a picture, a name, an address.
 *
 * @package     SugarCommerce\Flyouts\Components
 * @copyright   Copyright (c) 2026, ArrayPress Limited
 * @license     GPL2+
 */

declare( strict_types=1 );

namespace SugarCommerce\Flyouts\Components;

/**
 * A person, for the top of a card a panel draws: their picture, their name
 * -- the way to them, often -- with their address quietly under it, any
 * lines about them under that, and a row of tags.
 *
 *     Person::card( [
 *         'avatar' => get_avatar( $email, 40 ),
 *         'name'   => '<a href="' . esc_url( $url ) . '">' . esc_html( $name ) . '</a>',
 *         'email'  => $email,
 *         'lines'  => [ '<span class="my-summary">Customer since March</span>' ],
 *         'tags'   => [ $first_order_badge ],
 *     ] ) . InfoGrid::grid( $facts, [ 'divided' => true ] );
 *
 * The picture, the name, the lines and the tags are markup, escaped by the
 * caller; the address is text, escaped here. The name and the address
 * shorten before they push the panel wider; the lines wrap. With lines or
 * tags under the name, the picture stays beside the name.
 *
 * @since 1.0.0
 */
final class Person {

	/**
	 * A person as markup.
	 *
	 * @param array{avatar?: string, name?: string, email?: string, lines?: string[], tags?: string[], class?: string} $args
	 *        The picture, the name, the address (text), lines under them,
	 *        tags in a row, and a class of the caller's own.
	 *
	 * @return string Markup. Empty with no name and no address.
	 * @since 1.0.0
	 */
	public static function card( array $args ): string {
		$name  = trim( (string) ( $args['name'] ?? '' ) );
		$email = trim( (string) ( $args['email'] ?? '' ) );

		if ( '' === $name && '' === $email ) {
			return '';
		}

		$lines = array_values( array_filter( array_map( 'trim', array_map( 'strval', (array) ( $args['lines'] ?? [] ) ) ) ) );
		$tags  = array_values( array_filter( array_map( 'trim', array_map( 'strval', (array) ( $args['tags'] ?? [] ) ) ) ) );
		$class = trim( 'wp-flyout-person' . ( [] !== $lines || [] !== $tags ? ' has-more' : '' ) . ' ' . (string) ( $args['class'] ?? '' ) );

		return sprintf(
			'<div class="%1$s">%2$s<div class="wp-flyout-person__text"><span class="wp-flyout-person__name">%3$s</span>%4$s%5$s%6$s</div></div>',
			esc_attr( $class ),
			(string) ( $args['avatar'] ?? '' ),
			'' !== $name ? $name : esc_html( $email ),
			'' !== $name && '' !== $email ? '<span class="wp-flyout-person__email">' . esc_html( $email ) . '</span>' : '',
			implode( '', $lines ),
			[] !== $tags ? '<div class="wp-flyout-person__tags">' . implode( '', $tags ) . '</div>' : ''
		);
	}
}
