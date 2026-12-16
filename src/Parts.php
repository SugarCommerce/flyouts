<?php
/**
 * Parts of a panel shown by a field's value
 *
 * @package     SugarCommerce\Flyouts
 * @copyright   Copyright (c) 2026, ArrayPress Limited
 * @license     GPL2+
 * @since       1.0.0
 */

declare( strict_types=1 );

namespace SugarCommerce\Flyouts;

/**
 * A panel whose fields, cards and tabs follow one field's value: a
 * product's Type cards showing the files for a download and the included
 * products for a bundle.
 *
 * A flyout's `show_parts` names the field, the parts -- each a list of
 * `fields` (by key, anywhere in the panel, a repeater's rows included; a
 * fold among them by its marker's key, with everything in it),
 * `sections` (cards) and `tabs` -- and which parts each value shows:
 *
 *     'show_parts' => [
 *         'field'    => 'type',
 *         'parts'    => [
 *             'files'    => [ 'fields' => [ 'files' ] ],
 *             'previews' => [ 'sections' => [ 'gallery' ] ],
 *             'specs'    => [ 'tabs' => [ 'specs' ] ],
 *         ],
 *         'values'   => [
 *             'download' => [ 'files', 'previews', 'specs' ],
 *             'service'  => [ 'previews' ],
 *         ],
 *         'fallback' => 'download',
 *         'mirror'   => 'hidden_parts',
 *     ],
 *
 * A part a value does not name is hidden by a rule, never taken out: it
 * stays in the form and is posted, so switching to another value and back
 * loses nothing, and a repeater row added later is covered by the same
 * rule. A value not in `values` -- nothing chosen, or a choice that has
 * gone -- shows what `fallback` shows. `mirror` is a hidden field's key
 * (any number of them, a repeater's rows included) told which parts are
 * hidden, as " files specs ": what a condition or a row's summary reads.
 *
 * The panel carries it as `data-flyout-parts`; the panel script names the
 * hidden parts on the panel (`data-flyout-without`) as it arrives and as
 * the field changes, and moves off a tab that has just been hidden.
 *
 * @since 1.0.0
 */
final class Parts {

	/**
	 * What a part can be made of.
	 *
	 * @since 1.0.0
	 */
	private const array KINDS = [ 'fields', 'sections', 'tabs' ];

	/**
	 * The configuration as the script reads it: keys made safe, parts with
	 * nothing in them left out, values naming only parts that exist.
	 *
	 * @param mixed $config A flyout's `show_parts`.
	 *
	 * @return array{field: string, parts: array<string, array<string, string[]>>, values: array<string, string[]>, fallback: string, mirror: string}|array{}
	 *         Empty when there is no field or no part.
	 * @since 1.0.0
	 */
	public static function clean( mixed $config ): array {
		if ( ! is_array( $config ) ) {
			return [];
		}

		$field = sanitize_key( (string) ( $config['field'] ?? '' ) );
		$parts = [];

		foreach ( (array) ( $config['parts'] ?? [] ) as $part => $where ) {
			$part = sanitize_key( (string) $part );

			foreach ( self::KINDS as $kind ) {
				$names = array_values( array_filter( array_map( 'sanitize_key', (array) ( ( (array) $where )[ $kind ] ?? [] ) ) ) );

				if ( '' !== $part && [] !== $names ) {
					$parts[ $part ][ $kind ] = $names;
				}
			}
		}

		if ( '' === $field || [] === $parts ) {
			return [];
		}

		$values = [];

		foreach ( (array) ( $config['values'] ?? [] ) as $value => $shows ) {
			$values[ (string) $value ] = array_values( array_intersect( array_map( 'strval', (array) $shows ), array_keys( $parts ) ) );
		}

		return [
			'field'    => $field,
			'parts'    => $parts,
			'values'   => $values,
			'fallback' => (string) ( $config['fallback'] ?? '' ),
			'mirror'   => sanitize_key( (string) ( $config['mirror'] ?? '' ) ),
		];
	}

	/**
	 * The parts a value hides.
	 *
	 * @param mixed  $config A flyout's `show_parts`.
	 * @param string $value  The field's value; one not in `values` is read
	 *                       as the fallback, and with no fallback either
	 *                       it shows nothing.
	 *
	 * @return string[]
	 * @since 1.0.0
	 */
	public static function hidden( mixed $config, string $value ): array {
		$config = self::clean( $config );

		if ( [] === $config ) {
			return [];
		}

		$shows = $config['values'][ $value ] ?? $config['values'][ $config['fallback'] ] ?? [];

		return array_values( array_diff( array_keys( $config['parts'] ), $shows ) );
	}

	/**
	 * The parts a value hides as the `mirror` field holds them: each with a
	 * space either side, so " licenses " is found and " license" is not --
	 * a lone space when nothing is hidden. What the script writes as the
	 * field changes, and what the panel loads it with.
	 *
	 * @param mixed  $config A flyout's `show_parts`.
	 * @param string $value  The field's value.
	 *
	 * @return string
	 * @since 1.0.0
	 */
	public static function held( mixed $config, string $value ): string {
		$hidden = self::hidden( $config, $value );

		return ' ' . implode( ' ', $hidden ) . ( [] === $hidden ? '' : ' ' );
	}
}
