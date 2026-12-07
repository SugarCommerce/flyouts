<?php
/**
 * Alert Component
 *
 * Displays simple alert messages with various styles.
 *
 * @package     SugarCommerce\Flyouts\Components
 * @copyright   Copyright (c) 2025, ArrayPress Limited
 * @license     GPL2+
 */

declare( strict_types=1 );

namespace SugarCommerce\Flyouts\Components;

use SugarCommerce\Flyouts\Renderable;
use SugarCommerce\Flyouts\Utils\Icon;

/**
 * A message in one of four styles -- success, error, warning, info --
 * which can be dismissed.
 *
 * @since 1.0.0
 */
class Alert implements Renderable {

    /**
     * Component configuration
     *
     * @var array
     */
    private array $config;

    /**
     * Icon mappings for alert types
     *
     * @var array
     */
    private const array ICONS = [
		'success' => 'success',
		'error'   => 'error',
		'warning' => 'warning',
		'info'    => 'info',
    ];

    /**
     * Take the configuration over the defaults, and give the component an
     * id when it has none.
     *
     * @param array $config Configuration options
     *
     * @since 1.0.0
     */
    public function __construct( array $config = [] ) {
        $this->config = wp_parse_args( $config, self::get_defaults() );

        if ( empty( $this->config['id'] ) ) {
            $this->config['id'] = 'alert-' . wp_generate_uuid4();
        }
    }

    /**
     * Get default configuration
     *
     * @return array
     * @since 1.0.0
     */
    private static function get_defaults(): array {
        return [
			'id'          => '',
			'style'       => 'info',
			'message'     => '',
			'title'       => '',
			'dismissible' => true,
			'class'       => '',
        ];
    }

    /**
     * Render the component
     *
     * @return string
     * @since 1.0.0
     */
    #[\Override]
    public function render(): string {
        if ( empty( $this->config['message'] ) ) {
            return '';
        }

        $classes = [
			'wp-flyout-alert',
			'alert-' . $this->config['style'],
        ];

        if ( $this->config['dismissible'] ) {
            $classes[] = 'is-dismissible';
        }

        if ( ! empty( $this->config['class'] ) ) {
            $classes[] = $this->config['class'];
        }

        $icon = self::ICONS[ $this->config['style'] ] ?? 'info';

        ob_start();
        ?>
        <div id="<?php echo esc_attr( $this->config['id'] ); ?>"
            class="<?php echo esc_attr( implode( ' ', $classes ) ); ?>"
            role="alert">

            <div class="alert-content-wrapper">
                <div class="alert-icon">
                    <?php echo Icon::get( $icon ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the fields package's own markup. ?>
                </div>

                <div class="alert-content">
                    <?php if ( ! empty( $this->config['title'] ) ) : ?>
                        <h4 class="alert-title"><?php echo esc_html( $this->config['title'] ); ?></h4>
                    <?php endif; ?>

                    <div class="alert-message">
                        <?php echo wp_kses_post( $this->config['message'] ); ?>
                    </div>
                </div>
            </div>

            <?php if ( $this->config['dismissible'] ) : ?>
                <button type="button" class="alert-dismiss" data-action="dismiss-alert" aria-label="<?php esc_attr_e( 'Dismiss', 'sugarcommerce' ); ?>">
                    <?php echo Icon::get( 'close' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the fields package's own markup. ?>
                </button>
            <?php endif; ?>
        </div>
        <?php
        return ob_get_clean();
    }
}