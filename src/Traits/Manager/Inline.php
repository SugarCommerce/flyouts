<?php
/**
 * A Flyout Drawn in the Page
 *
 * @package SugarCommerce\Flyouts
 */

declare( strict_types=1 );

namespace SugarCommerce\Flyouts\Traits\Manager;

use SugarCommerce\Flyouts\Utils\Runtime;

/**
 * A flyout's form as part of a page rather than in a panel over it.
 *
 * The same fields, the same `load` and `save`, with no header and no footer:
 * for a record that has a page of its own -- a post in the block editor --
 * whose other half the page holds. The page saves it (`inline.saveWithPost()`
 * in the script), and what the page shows itself is left out of the form.
 *
 * @since 1.0.0
 */
trait Inline {

	/**
	 * The place in a page a flyout is drawn in.
	 *
	 * Empty until the script loads the form into it.
	 *
	 * @param string               $flyout_id The flyout.
	 * @param array<string, mixed> $data      Data attributes: the record's `id`,
	 *                                        or none for one that does not exist yet.
	 *
	 * @return string HTML, or empty when the current user may not open it.
	 * @since 1.0.0
	 */
	public function get_inline( string $flyout_id, array $data = [] ): string {
		if ( ! $this->can_access( $flyout_id ) ) {
			return '';
		}

		$attrs = [
			'class'               => 'wp-flyout-holder',
			'data-flyout-manager' => $this->prefix,
			'data-flyout'         => $flyout_id,
			'data-flyout-build'   => Runtime::handle(),
		];

		foreach ( $data as $key => $value ) {
			$key = sanitize_key( (string) $key );

			if ( '' !== $key ) {
				$attrs[ 'data-' . $key ] = (string) $value;
			}
		}

		$html = '<div';

		foreach ( $attrs as $name => $value ) {
			$html .= sprintf( ' %s="%s"', $name, esc_attr( $value ) );
		}

		return $html . '></div>';
	}

	/**
	 * A flyout's configuration as it is drawn in a page.
	 *
	 * The flyout's `inline` is handed its configuration, every filter having
	 * run, and answers with the one to draw: fields the page shows itself
	 * taken out, the rest on tabs of their own. Without one it is the whole
	 * form.
	 *
	 * @param array<string, mixed> $config The flyout.
	 *
	 * @return array<string, mixed>
	 * @since 1.0.0
	 */
	public function inline_config( array $config ): array {
		// Nothing of the panel round the form: the page has a title, and a
		// button that saves.
		$plain = array_merge(
			$config,
			[
				'subtitle' => '',
				'eyebrow'  => '',
				'badge'    => '',
				'tags'     => '',
				'menu'     => [],
				'header'   => null,
				'actions'  => [],
			]
		);

		$inline = is_callable( $config['inline'] ?? null ) ? $config['inline']( $plain ) : $plain;

		return [ 'is_inline' => true ] + ( is_array( $inline ) ? $inline : $plain );
	}

	/**
	 * What a form drawn in a page submitted, with the fields it left out as
	 * the record has them.
	 *
	 * A `save` reads a field that was not sent as one that was emptied. So
	 * it is handed every field the flyout has, whichever way the flyout was
	 * drawn: these are the page's to change, and stay as they are.
	 *
	 * @param array<string, mixed> $config The flyout.
	 * @param array<string, mixed> $shown  The same, from inline_config().
	 * @param array<string, mixed> $values What was submitted, sanitized.
	 * @param mixed                $record What `load` returned.
	 *
	 * @return array<string, mixed>
	 * @since 1.0.0
	 */
	public function inline_values( array $config, array $shown, array $values, $record ): array {
		if ( ! is_object( $record ) ) {
			return $values;
		}

		$left_out = array_diff_key( (array) $config['fields'], (array) $shown['fields'] );

		foreach ( $this->normalize_fields( $left_out ) as $key => $field ) {
			$name = (string) $field['name'];

			if ( ! array_key_exists( $name, $values ) && isset( $record->{$name} ) && ! $this->is_component( $field, (string) $key, $record ) ) {
				$values[ $name ] = $record->{$name};
			}
		}

		return $values;
	}
}
