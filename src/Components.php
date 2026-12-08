<?php
/**
 * Component Registry
 *
 * @package     SugarCommerce\Flyouts
 * @copyright   Copyright (c) 2025, ArrayPress Limited
 * @license     GPL2+
 * @since       1.0.0
 */

declare( strict_types=1 );

namespace SugarCommerce\Flyouts;

use SugarCommerce\Fields\Support\Resolve;
use SugarCommerce\Flyouts\Utils\Runtime;
use InvalidArgumentException;

/**
 * What a flyout can put on a panel that is not a field.
 *
 * A field collects a value and the fields package draws it. A component displays
 * something — an activity feed, a set of stats, a table of line items — and this is
 * the list of them, in the same shape as the fields package's own type registry: a
 * constant map, plus whatever a consumer registered on top.
 *
 * Each entry says three things. The class that draws it. The `data` its
 * configuration expects, which is what lets a component be populated from
 * whatever the `load` callback returned rather than spelled out by hand. And
 * the asset handle it needs, or null.
 *
 * There used to be two more — a `category` and a `description` — and five
 * public methods for reading them back. Nothing ever called any of the five.
 * They described a component browser that was never built, and a description
 * nobody reads is a comment that has to be kept true.
 *
 * @since 1.0.0
 */
class Components {

	/**
	 * Component type => class, data keys, asset handle.
	 *
	 * @var array<string, array{class: class-string, data: string|string[], asset: string|null}>
	 */
	private const array COMPONENTS = [
		// ---- Display ----
		'header'         => [
			'class' => Components\Header::class,
			'data'  => [
				'title',
				'subtitle',
				'image',
				'icon',
				'badges',
				'meta',
				'description',
				'attachment_id',
				'editable',
				'image_size',
				'image_shape',
				'fallback_image',
				'fallback_attachment_id',
			],

			// The one asset that depends on configuration rather than type:
			// a header only needs the media frame when it is editable.
			'asset' => null,
		],
		'alert'          => [
			'class' => Components\Alert::class,
			'data'  => [ 'type', 'message', 'title' ],
			'asset' => null,
		],
		'empty_state'    => [
			'class' => Components\EmptyState::class,
			'data'  => [ 'icon', 'title', 'description', 'action_text' ],
			'asset' => null,
		],
		'stats'          => [
			'class' => Components\Stats::class,
			'data'  => 'items',
			'asset' => 'stats',
		],
		// A small area chart of one record over time, which says the
		// point under the pointer or the arrow keys. See Components\Chart.
		'chart'          => [
			'class' => Components\Chart::class,
			'data'  => [ 'points', 'summary', 'start', 'end', 'empty' ],
			'asset' => 'chart',
		],

		// ---- Interactive ----
		'action_buttons' => [
			'class' => Components\ActionButtons::class,
			'data'  => 'buttons',
			'asset' => 'action-buttons',
		],
		// What happened to the record, and the notes written about it, in
		// one list -- replacing `timeline` and `notes`, which drew the same
		// history twice and never agreed. See Components\Activity.
		'activity'       => [
			'class' => Components\Activity::class,
			'data'  => 'events',
			'asset' => 'activity',
		],

		// ---- Commerce ----
		// Generic enough for any record that is bought, billed or paid for
		// -- an order, an invoice, a booking, a membership -- and kept out
		// of the core above so the rest of the library stays domain-free.
		// Each takes its amounts in the unit `money` names.
		'line_items'     => [
			'class' => Components\LineItems::class,
			'data'  => 'items',
			'asset' => 'line-items',
		],
		'refund_form'    => [
			'class' => Components\RefundForm::class,
			'data'  => [ 'amount_paid', 'amount_refunded', 'currency' ],
			'asset' => 'refund-form',
		],
		'price_summary'  => [
			'class' => Components\PriceSummary::class,
			'data'  => [ 'items', 'subtotal', 'tax', 'discount', 'charges', 'total', 'currency' ],
			'asset' => 'price-summary',
		],

		// ---- Layout ----
		'accordion'      => [
			'class' => Components\Accordion::class,
			'data'  => 'items',
			'asset' => 'accordion',
		],

		// ---- Data ----
		'data_table'     => [
			'class' => Components\DataTable::class,
			'data'  => [ 'columns', 'data' ],
			'asset' => null,
		],

		// Markup the plugin drew itself, printed as it is: trusted, so it
		// is read from the panel's `load` and never from a request. See
		// Components\Markup.
		'markup'         => [
			'class' => Components\Markup::class,
			'data'  => 'html',
			'asset' => null,
		],
		'info_grid'      => [
			'class' => Components\InfoGrid::class,
			'data'  => 'items',
			'asset' => null,
		],
	];

	/*
	 * Dropped rather than moved.
	 *
	 * `action_menu` was a dropdown of actions inside a panel that already has
	 * an action bar along the bottom and an `action_buttons` component — a
	 * third way to trigger the same thing, and the one that did not work.
	 *
	 * `articles` drew article cards with images and excerpts, which is a
	 * content-listing widget and has nothing to do with editing a record.
	 *
	 * `timeline` and `notes` were one record's history drawn in two places
	 * that did not know about each other: a note added in one never appeared
	 * in the other, a timeline had no paging and no links, and each had its
	 * own idea of a date. `activity` is both.
	 */

	/*
	 * Not registered, deliberately, and each for the same reason.
	 *
	 * `feature_list`, `key_value_list` and `file_manager` were lists with add,
	 * remove and reorder written out by hand — about 1,700 lines of stylesheet
	 * and script between them — and each is a repeater the fields package has with its
	 * columns already decided: `list`, `key_value` and `files`.
	 *
	 * `gallery` and `image` duplicated a fields type each, with their own markup,
	 * their own unprefixed class names and 290 lines of stylesheet — a picker
	 * that looked like neither core nor the rest of the panel.
	 *
	 * `card_choice`, `ajax_select` and `separator` likewise.
	 *
	 * `unit_input` was a number with a unit, which is what `amount_type` is,
	 * and `code_generator` is a fields type now — both were carrying a stylesheet
	 * with a hand-rolled chevron SVG of their own.
	 *
	 * `price_config` and `discount_config` were compound fields all along: an
	 * amount with a unit beside it, and a couple of things that only matter
	 * depending on what the unit says. That is a group with a `depends`, and
	 * FormField expands them into one — same submitted shape, no markup, no
	 * stylesheet and no script.
	 *
	 * FormField aliases every one of the old names, so a configuration
	 * written against them still works; it reaches the fields package instead of a
	 * second implementation.
	 */

	/**
	 * The components that show money, and so take a panel's `money` unit
	 * when their field does not name one.
	 *
	 * @since 1.0.0
	 * @var string[]
	 */
	public const array MONEY = [ 'line_items', 'price_summary', 'refund_form' ];

	/**
	 * Components a consumer registered at runtime.
	 *
	 * @var array<string, array{class: class-string, data: string|string[], asset: string|null}>
	 */
	private static array $custom = [];

	/**
	 * Register a component of your own.
	 *
	 * @param string $type   Component type identifier.
	 * @param array  $config Component configuration.
	 *
	 * @return void
	 * @throws InvalidArgumentException When the class is missing or does not exist.
	 *
	 * @since 1.0.0
	 */
	public static function register( string $type, array $config ): void {
		if ( ! isset( $config['class'] ) ) {
			throw new InvalidArgumentException(
				esc_html( sprintf( 'Component "%s" must have a class defined', $type ) )
			);
		}

		if ( ! class_exists( $config['class'] ) ) {
			throw new InvalidArgumentException(
				esc_html( sprintf( 'Component class "%s" does not exist', $config['class'] ) )
			);
		}

		self::$custom[ $type ] = [
			'class' => $config['class'],

			// `data_fields` was the old spelling, and a consumer's array is
			// the one place it could still appear.
			'data'  => $config['data'] ?? $config['data_fields'] ?? 'value',
			'asset' => $config['asset'] ?? null,
		];
	}

	/**
	 * Every registered component.
	 *
	 * @return array<string, array{class: class-string, data: string|string[], asset: string|null}>
	 * @since 1.0.0
	 */
	public static function all(): array {
		return array_merge( self::COMPONENTS, self::$custom );
	}

	/**
	 * A component's configuration.
	 *
	 * @param string $type Component type.
	 *
	 * @return array{class: class-string, data: string|string[], asset: string|null}|null
	 * @since 1.0.0
	 */
	public static function get( string $type ): ?array {
		return self::$custom[ $type ] ?? self::COMPONENTS[ $type ] ?? null;
	}

	/**
	 * Whether a type is a component rather than a field.
	 *
	 * @param string $type Component type to check.
	 *
	 * @return bool
	 * @since 1.0.0
	 */
	public static function is_component( string $type ): bool {
		return null !== self::get( $type );
	}

	/**
	 * Build a component.
	 *
	 * @param string $type   Component type.
	 * @param array  $config Component configuration.
	 * @param string $prefix The manager's prefix, which scopes the filter.
	 *
	 * @return object|null Null when the type is not a component.
	 * @since 1.0.0
	 */
	public static function create( string $type, array $config, string $prefix = '' ) {
		$component = self::get( $type );

		if ( null === $component ) {
			return null;
		}

		$class = $component['class'];

		// Scoped by the manager as well as the type, so two plugins bundling
		// this library do not filter each other's components.
		$config = apply_filters( "wp_flyout_component_{$prefix}_{$type}_config", $config, $class );

		return new $class( $config );
	}

	/**
	 * The asset handle a component needs, if any.
	 *
	 * @param string $type   Component type.
	 * @param array  $config The field's configuration.
	 *
	 * @return string|null
	 * @since 1.0.0
	 */
	public static function get_asset( string $type, array $config = [] ): ?string {
		// A header only needs the media frame when it can be edited, which is
		// the one asset that depends on configuration rather than type.
		if ( 'header' === $type ) {
			return empty( $config['editable'] ) ? null : 'image-picker';
		}

		return self::get( $type )['asset'] ?? null;
	}

	/**
	 * Populate a component's configuration from a data source.
	 *
	 * A component is configured rather than valued: a feed wants `events`,
	 * a price summary wants six keys. This finds them on whatever the
	 * `load` callback returned, so a flyout does not have to spell out what
	 * the row already knows.
	 *
	 * Two shapes are accepted, because both are natural. A source may hold
	 * the whole configuration at the field's own key — an `activity_data()`
	 * method returning `[ 'events' => [ ... ], 'more' => true ]` — or it may hold each key
	 * separately, which is what a plain database row looks like.
	 *
	 * @param string $type      Component type.
	 * @param string $field_key Field identifier.
	 * @param mixed  $data      Data source, object or array.
	 *
	 * @return array<string, mixed>
	 * @since 1.0.0
	 */
	public static function resolve_data( string $type, string $field_key, $data ): array {
		$component = self::get( $type );

		if ( null === $component ) {
			return [ 'value' => self::resolve_value( $field_key, $data ) ];
		}

		$keys     = $component['data'];
		$resolved = self::resolve_value( $field_key, $data );

		// The whole configuration, at the field's own key.
		if ( is_array( $resolved ) ) {
			foreach ( (array) $keys as $key ) {
				if ( isset( $resolved[ $key ] ) ) {
					return $resolved;
				}
			}
		}

		// A component with one key takes whatever was there.
		if ( is_string( $keys ) ) {
			return [ $keys => $resolved ];
		}

		// Otherwise each key is looked up in its own right. `value` is the
		// exception: it means the field's own key, not a column called
		// "value".
		$result = [];

		foreach ( $keys as $key ) {
			$result[ $key ] = self::resolve_value( 'value' === $key ? $field_key : $key, $data );
		}

		return $result;
	}

	/**
	 * Find a named value on whatever the `load` callback returned.
	 *
	 * The walk is the fields package's — `{key}_data()`, an array key, `get_{key}()`,
	 * then a property — because it is the same question a field set asks of
	 * the same object, and the two answers had better agree.
	 *
	 * @param string $key  Property, method or array key to resolve.
	 * @param mixed  $data Data source, object or array.
	 *
	 * @return mixed Null when it is not there.
	 * @since 1.0.0
	 */
	public static function resolve_value( string $key, $data ) {
		return Resolve::value( $data, $key );
	}
}
