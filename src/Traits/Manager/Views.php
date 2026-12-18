<?php
/**
 * A Flyout's Views
 *
 * @package SugarCommerce\Flyouts
 */

declare( strict_types=1 );

namespace SugarCommerce\Flyouts\Traits\Manager;

/**
 * The same flyout with fewer fields, for one place it is opened from.
 *
 * A flyout's `views` name changes to its configuration, as `inline` is one:
 * a quick edit from a list that shows the few fields people change most, or
 * a panel opened from a page that has some of the fields itself. A request
 * names the view it was drawn in (a trigger's `view` data, sent with its load
 * and save); one that names none gets the flyout's `view`, a name or a
 * callable answering one, so the choice can depend on who is asking. Either
 * way the same `load` and `save` serve it, and `save` is still handed every
 * field (left_out_values()).
 *
 * @since 1.0.0
 */
trait Views {

	/**
	 * A flyout's configuration as a view draws it.
	 *
	 * @param array<string, mixed> $config The flyout.
	 * @param string               $view   The view a request named, or ''
	 *                                     for the flyout's own `view`.
	 *
	 * @return array<string, mixed> The view's configuration, marked with
	 *                              `shown_as`; the flyout itself where the
	 *                              view is none of its `views`.
	 * @since 1.0.0
	 */
	public function view_config( array $config, string $view = '' ): array {
		if ( '' === $view ) {
			$view = is_callable( $config['view'] ?? null ) ? (string) $config['view']() : (string) ( $config['view'] ?? '' );
		}

		$change = $config['views'][ $view ] ?? null;

		if ( '' === $view || ! is_callable( $change ) ) {
			return $config;
		}

		$shown = $change( $config );

		return is_array( $shown ) ? [ 'shown_as' => $view ] + $shown : $config;
	}

	/**
	 * What a form drawn with fewer fields than its flyout has submitted, with
	 * the fields it left out as the record has them.
	 *
	 * A `save` reads a field that was not sent as one that was emptied. So
	 * it is handed every field the flyout has, whichever way the flyout was
	 * drawn -- in a page (`inline`) or in a view: the fields left out are
	 * not this form's to change, and stay as they are.
	 *
	 * @param array<string, mixed> $config The flyout.
	 * @param array<string, mixed> $shown  The same, as it was drawn.
	 * @param array<string, mixed> $values What was submitted, sanitized.
	 * @param mixed                $record What `load` returned.
	 *
	 * @return array<string, mixed>
	 * @since 1.0.0
	 */
	public function left_out_values( array $config, array $shown, array $values, $record ): array {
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
