<?php
/**
 * Loading, Saving and Deleting
 *
 * @package SugarCommerce\Flyouts
 */

declare( strict_types=1 );

namespace SugarCommerce\Flyouts\Traits\RestApi;

use SugarCommerce\Flyouts\Manager;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;

/**
 * The record routes: loading a flyout's markup, saving what it posts, and
 * deleting the record.
 *
 * @since 1.0.0
 */
trait Records {

	/**
	 * Handle flyout load request.
	 *
	 * Calls the flyout's load callback, builds the flyout HTML, and returns it.
	 *
	 * @param WP_REST_Request $request Full request object.
	 *
	 * @return WP_REST_Response|WP_Error
	 * @since 1.0.0
	 */
	public static function handle_load( WP_REST_Request $request ) {
		$manager = self::resolve_manager( $request );
		if ( is_wp_error( $manager ) ) {
			return $manager;
		}

		$config = self::resolve_flyout( $manager, $request );
		if ( is_wp_error( $config ) ) {
			return $config;
		}

		$item_id = $request->get_param( 'item_id' );

		// The load callback, and the panel's `_data` filter over what it
		// returned -- see Manager::load_record().
		$data = self::run( [ $manager, 'load_record' ], 'load', (string) $request->get_param( 'flyout' ), $item_id );

		if ( is_wp_error( $data ) ) {
			return $data;
		}

		if ( $data === false ) {
			return new WP_Error(
				'flyout_load_failed',
				__( 'Record not found.', 'sugarcommerce' ),
				[ 'status' => 404 ]
			);
		}

		$html = self::draw( $manager, self::shown( $manager, $config, $request ), $data, $item_id, (string) $request->get_param( 'flyout' ) );

		if ( is_wp_error( $html ) ) {
			return $html;
		}

		return new WP_REST_Response( [
			'success' => true,
			'html'    => $html,
		] );
	}

	/**
	 * Whether a request is about a form drawn in a page.
	 *
	 * @param WP_REST_Request $request Full request object.
	 *
	 * @return bool
	 * @since 1.0.0
	 */
	private static function is_inline( WP_REST_Request $request ): bool {
		return true === $request->get_param( 'inline' );
	}

	/**
	 * The flyout as a request's form is drawn: in a page (`inline`), in the
	 * view the request names, or in the flyout's own `view`.
	 *
	 * @param Manager              $manager The manager.
	 * @param array<string, mixed> $config  The flyout.
	 * @param WP_REST_Request      $request Full request object.
	 *
	 * @return array<string, mixed>
	 * @since 1.0.0
	 */
	private static function shown( Manager $manager, array $config, WP_REST_Request $request ): array {
		return self::is_inline( $request )
			? $manager->inline_config( $config )
			: $manager->view_config( $config, (string) $request->get_param( 'view' ) );
	}

	/**
	 * Draw a flyout for a record, in a panel or for a page.
	 *
	 * Inside the same guard as the other callbacks, because it runs some: a
	 * title, a badge or a menu may each be a function of the record, and one
	 * that throws should be a message in the panel like any other.
	 *
	 * @param Manager              $manager   The manager.
	 * @param array<string, mixed> $shown     The flyout as it is drawn: in a
	 *                                        panel, a view or a page.
	 * @param mixed                $data      What `load` returned.
	 * @param mixed                $item_id   The record's id.
	 * @param string               $flyout_id The flyout's id, as registered.
	 *
	 * @return string|WP_Error
	 * @since 1.0.0
	 */
	private static function draw( Manager $manager, array $shown, $data, $item_id, string $flyout_id ) {
		return self::run(
			static fn(): string => $manager->build_flyout( $shown, $data, $item_id, $flyout_id )->render(),
			'render'
		);
	}

	/**
	 * What a form submitted, ready for `save`: each value coerced by its
	 * own type -- the same coercion the same field gets on a settings page
	 * or in a metabox -- a key the flyout does not declare dropped, and the
	 * flyout's `validate` passed.
	 *
	 * @param Manager              $manager The manager.
	 * @param array<string, mixed> $config  The flyout.
	 * @param WP_REST_Request      $request Full request object.
	 *
	 * @return array<string, mixed>|WP_Error
	 * @since 1.0.0
	 */
	private static function submitted( Manager $manager, array $config, WP_REST_Request $request ) {
		$form_data = (array) $request->get_param( 'form_data' );
		$shown     = self::shown( $manager, $config, $request );
		$sanitized = $manager->sanitize( $shown['fields'], $form_data );

		// The fields the form left out -- the page's, or those its view
		// does not show -- as the record has them now.
		if ( ! empty( $shown['is_inline'] ) || isset( $shown['shown_as'] ) ) {
			$record = self::run( [ $manager, 'load_record' ], 'load', (string) $request->get_param( 'flyout' ), $request->get_param( 'item_id' ) );

			if ( is_wp_error( $record ) ) {
				return $record;
			}

			$sanitized = $manager->left_out_values( $config, $shown, $sanitized, $record );
		}

		$sanitized = apply_filters( 'wp_flyout_before_save_' . $manager->get_prefix(), $sanitized, $config );

		// Run validation callback if provided.
		if ( ! empty( $config['validate'] ) && is_callable( $config['validate'] ) ) {
			$validation = self::run( $config['validate'], 'validate', $sanitized );

			if ( is_wp_error( $validation ) ) {
				return self::with_fields( $validation );
			}

			if ( $validation === false ) {
				return new WP_Error(
					'flyout_validation_failed',
					__( 'Validation failed.', 'sugarcommerce' ),
					[ 'status' => 422 ]
				);
			}
		}

		return $sanitized;
	}

	/**
	 * Handle a request to check a form without saving it.
	 *
	 * For a form drawn in a page: the page asks before it saves itself, so
	 * that a price nobody can read stops the whole save rather than half of
	 * it. The flyout's `validate` runs, and then its `check`, which is handed
	 * the id and the values as `save` is and answers true or a WP_Error. A
	 * `save` still makes its own checks: nothing makes a request come here
	 * first.
	 *
	 * @param WP_REST_Request $request Full request object.
	 *
	 * @return WP_REST_Response|WP_Error
	 * @since 1.0.0
	 */
	public static function handle_check( WP_REST_Request $request ) {
		$manager = self::resolve_manager( $request );
		if ( is_wp_error( $manager ) ) {
			return $manager;
		}

		$config = self::resolve_flyout( $manager, $request );
		if ( is_wp_error( $config ) ) {
			return $config;
		}

		$values = self::submitted( $manager, $config, $request );

		if ( is_wp_error( $values ) ) {
			return $values;
		}

		$checked = is_callable( $config['check'] ?? null )
			? self::run( $config['check'], 'check', $request->get_param( 'item_id' ), $values )
			: true;

		if ( is_wp_error( $checked ) ) {
			return self::with_fields( $checked );
		}

		return new WP_REST_Response( [ 'success' => true ] );
	}

	/**
	 * Handle flyout save request.
	 *
	 * Sanitizes form data and calls the flyout's save callback.
	 *
	 * @param WP_REST_Request $request Full request object.
	 *
	 * @return WP_REST_Response|WP_Error
	 * @since 1.0.0
	 */
	public static function handle_save( WP_REST_Request $request ) {
		$manager = self::resolve_manager( $request );
		if ( is_wp_error( $manager ) ) {
			return $manager;
		}

		$config = self::resolve_flyout( $manager, $request );
		if ( is_wp_error( $config ) ) {
			return $config;
		}

		if ( empty( $config['save'] ) || ! is_callable( $config['save'] ) ) {
			return new WP_Error(
				'flyout_save_not_configured',
				__( 'Save not configured for this flyout.', 'sugarcommerce' ),
				[ 'status' => 500 ]
			);
		}

		$item_id   = $request->get_param( 'item_id' );
		$sanitized = self::submitted( $manager, $config, $request );

		if ( is_wp_error( $sanitized ) ) {
			return $sanitized;
		}

		// Resolve the ID — may come from form data or request param.
		$id = $sanitized['id'] ?? $item_id;

		$result = self::run( $config['save'], 'save', $id, $sanitized );

		do_action( 'wp_flyout_after_save_' . $manager->get_prefix(), $result, $id, $sanitized, $config );

		if ( is_wp_error( $result ) ) {
			return self::with_fields( $result );
		}

		if ( $result === false ) {
			return new WP_Error(
				'flyout_save_failed',
				__( 'Save failed.', 'sugarcommerce' ),
				[ 'status' => 500 ]
			);
		}

		$prefix    = $manager->get_prefix();
		$flyout_id = (string) $request->get_param( 'flyout' );

		// A new record's id is what the save handed back; an existing one's
		// is the one it was asked to save.
		$saved = is_int( $result ) && $result > 0 ? $result : $id;

		/**
		 * Fires once one panel has saved, and only when it has.
		 *
		 * Named for the panel, so an add-on that put a field on it writes
		 * that field here and is not called for every other panel the
		 * manager has. A save that was refused wrote nothing, so there is
		 * nothing to write beside it and this does not fire.
		 *
		 * The values have been through each field's own sanitising, an
		 * added field's included.
		 *
		 * @param int|string           $saved  The record's id.
		 * @param array<string, mixed> $values What was submitted, sanitized.
		 * @param array<string, mixed> $config The panel.
		 *
		 * @since 1.0.0
		 */
		do_action( "wp_flyout_{$prefix}_{$flyout_id}_saved", $saved, $sanitized, $config );

		return new WP_REST_Response( [
			'success' => true,
			'message' => __( 'Saved successfully.', 'sugarcommerce' ),
		] + ( self::is_inline( $request ) ? self::drawn_again( $manager, $config, $flyout_id, $saved ) : [] ) );
	}

	/**
	 * A form that stays on the page once it is saved, drawn again: what was
	 * added to it has an id of its own now, and saved twice without it would
	 * be added twice.
	 *
	 * A record made by a flyout that only adds is shown by the one it names
	 * as `saved_as` from then on.
	 *
	 * @param Manager              $manager   The manager.
	 * @param array<string, mixed> $config    The flyout that saved.
	 * @param string               $flyout_id Its id.
	 * @param mixed                $item_id   The record's id.
	 *
	 * @return array{id: mixed, flyout: string, html: string} No `html` when it
	 *                                                         could not be drawn.
	 * @since 1.0.0
	 */
	private static function drawn_again( Manager $manager, array $config, string $flyout_id, $item_id ): array {
		$next   = (string) ( $config['saved_as'] ?? '' );
		$next   = $manager->has_flyout( $next ) ? $next : $flyout_id;
		$record = self::run( [ $manager, 'load_record' ], 'load', $next, $item_id );
		$html   = is_object( $record ) && ! is_wp_error( $record )
			? self::draw( $manager, $manager->inline_config( (array) $manager->get_flyout( $next ) ), $record, $item_id, $next )
			: '';

		return [
			'id'     => $item_id,
			'flyout' => $next,
			'html'   => is_string( $html ) ? $html : '',
		];
	}

	/**
	 * Handle flyout delete request.
	 *
	 * @param WP_REST_Request $request Full request object.
	 *
	 * @return WP_REST_Response|WP_Error
	 * @since 1.0.0
	 */
	public static function handle_delete( WP_REST_Request $request ) {
		$manager = self::resolve_manager( $request );
		if ( is_wp_error( $manager ) ) {
			return $manager;
		}

		$config = self::resolve_flyout( $manager, $request );
		if ( is_wp_error( $config ) ) {
			return $config;
		}

		if ( empty( $config['delete'] ) || ! is_callable( $config['delete'] ) ) {
			return new WP_Error(
				'flyout_delete_not_configured',
				__( 'Delete not configured for this flyout.', 'sugarcommerce' ),
				[ 'status' => 500 ]
			);
		}

		$item_id = $request->get_param( 'item_id' );

		$item_id = apply_filters( 'wp_flyout_before_delete_' . $manager->get_prefix(), $item_id, $config );

		$result = self::run( $config['delete'], 'delete', $item_id );

		do_action( 'wp_flyout_after_delete_' . $manager->get_prefix(), $result, $item_id, $config );

		if ( is_wp_error( $result ) ) {
			return $result;
		}

		if ( $result === false ) {
			return new WP_Error(
				'flyout_delete_failed',
				__( 'Delete failed.', 'sugarcommerce' ),
				[ 'status' => 500 ]
			);
		}

		return new WP_REST_Response( [
			'success' => true,
			'message' => __( 'Deleted successfully.', 'sugarcommerce' ),
		] );
	}
}
