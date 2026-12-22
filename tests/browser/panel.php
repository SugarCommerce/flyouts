<?php
/**
 * A panel as the package draws it, for the browser tests: two triggers
 * the way a list prints them, the panel the load route would answer with
 * for each record, and the settings the core script is handed. Printed as
 * JSON: `{ "handle": "...", "inline": "...", "triggers": "...", "panels":
 * { "7": "<div ...>", "8": "..." } }`.
 *
 * Run by panel.spec.mjs with `php tests/browser/panel.php`.
 *
 * @package SugarCommerce\Flyouts
 */

declare( strict_types=1 );

require dirname( __DIR__ ) . '/bootstrap.php';

use SugarCommerce\Flyouts\Manager;
use SugarCommerce\Flyouts\Utils\Runtime;

$GLOBALS['fk_filters'] = [];
$GLOBALS['wf_caps']    = null;

$records = [
	7 => (object) [
		'name'  => 'Ada Lovelace',
		'notes' => 'Paid by card.',
	],
	8 => (object) [
		'name'  => 'Grace Hopper',
		'notes' => '',
	],
];

$manager = new Manager( 'shop' );

$manager->register_flyout(
	'customer',
	[
		'title'  => 'Customer',
		'size'   => 'medium',
		'fields' => [
			'name'  => [
				'type'     => 'text',
				'label'    => 'Name',
				'required' => true,
			],
			'notes' => [
				'type'  => 'textarea',
				'label' => 'Notes',
			],
			'wait'  => [
				'type'  => 'dimension',
				'label' => 'Wait',
				'units' => [
					'minute' => 'Minutes',
					'hour'   => 'Hours',
				],
			],
			'depth' => [
				'type'  => 'dimension',
				'label' => 'Depth',
				'units' => [ 'cm' ],
			],
		],
		'load'   => static fn( $id ) => $records[ (int) $id ] ?? false,
		'save'   => static fn( $id, array $data ) => true,
	]
);

$manager->enqueue_assets();

$handle = Runtime::handle( 'wp-flyout' );
$config = (array) $manager->get_flyout( 'customer' );
$panels = [];

foreach ( $records as $id => $record ) {
	$panels[ $id ] = $manager->build_flyout( $config, $record, $id )->render();
}

echo wp_json_encode(
	[
		'handle'   => $handle,
		'inline'   => implode( "\n", array_column( $GLOBALS['flyouts_test_inline'][ $handle ] ?? [], 1 ) ),
		'triggers' => $manager->get_button( 'customer', [ 'id' => 7 ], [ 'text' => 'Open Ada' ] )
			. ' ' . $manager->get_button( 'customer', [ 'id' => 8 ], [ 'text' => 'Open Grace' ] ),
		'panels'   => $panels,
	]
);
