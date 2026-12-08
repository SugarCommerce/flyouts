<?php
/**
 * InfoGrid Component
 *
 * Displays information in a clean grid layout.
 *
 * @package     SugarCommerce\Flyouts\Components
 * @copyright   Copyright (c) 2025, ArrayPress Limited
 * @license     GPL2+
 */

declare( strict_types=1 );

namespace SugarCommerce\Flyouts\Components;

use SugarCommerce\Flyouts\Identity;
use SugarCommerce\Flyouts\Renderable;
use SugarCommerce\Flyouts\Utils\Icon;
use SugarCommerce\Fields\Support\Display;

/**
 * Labels and their values, laid out in a grid.
 *
 * @since 1.0.0
 */
class InfoGrid implements Renderable {

    /**
     * Component configuration
     *
     * @var array
     */
    private array $config;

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
            $this->config['id'] = 'info-grid-' . wp_generate_uuid4();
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
			'class'       => '',
			'items'       => [],
			'columns'     => 2,
			'divided'     => false,
			'empty_value' => '—',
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
        if ( empty( $this->config['items'] ) ) {
            return '';
        }

        $classes = [
			'wp-flyout-info-grid',
			'columns-' . $this->config['columns'],
        ];

        if ( ! empty( $this->config['divided'] ) ) {
            $classes[] = 'is-divided';
        }

        if ( ! empty( $this->config['class'] ) ) {
            $classes[] = $this->config['class'];
        }

        ob_start();
        ?>
        <div id="<?php echo esc_attr( $this->config['id'] ); ?>"
            class="<?php echo esc_attr( implode( ' ', $classes ) ); ?>"
            data-columns="<?php echo esc_attr( $this->config['columns'] ); ?>">
            <?php foreach ( $this->config['items'] as $item ) : ?>
                <?php $this->render_item( $item ); ?>
            <?php endforeach; ?>
        </div>
        <?php
        return ob_get_clean();
    }

    /**
     * A grid of facts as markup, for putting under something else a panel
     * drew.
     *
     * The component is a field, and a field is a whole row of a card to
     * itself. A card that wants its facts directly under a person or a
     * payment it drew builds one piece of markup and ends it with this --
     * the same markup and classes as the component, so the two cannot be
     * told apart on a panel.
     *
     * The values here are markup, and escaping them is the caller's job;
     * the labels and titles are escaped here. A row with no label or no
     * value is left out, so a fact a record does not have takes no room.
     *
     * `divided` sets the grid apart from what the card drew above it -- a
     * person, a payment -- by a rule across the card, with room either
     * side of it.
     *
     *     InfoGrid::grid( [
     *         [ 'label' => 'Country', 'value' => $flag . esc_html( $country ) ],
     *         [ 'label' => 'Browser', 'value' => esc_html( 'Chrome on a Mac' ), 'title' => $user_agent ],
     *     ], [ 'divided' => true ] );
     *
     * @param array<int, array{label?: string, value?: string, title?: string}> $rows Each a `label`,
     *                                         a `value` (markup, already escaped) and optionally a
     *                                         `title` shown on hover.
     * @param array{columns?: int, divided?: bool, class?: string}             $args How many columns
     *                                         (2), whether a rule sets it apart from
     *                                         what is above it (false), and a class
     *                                         of the caller's own.
     *
     * @return string Markup. Empty when no row has anything to say.
     * @since 1.0.0
     */
    public static function grid( array $rows, array $args = [] ): string {
        $columns = max( 1, (int) ( $args['columns'] ?? 2 ) );
        $class   = trim( 'wp-flyout-info-grid columns-' . $columns . ( empty( $args['divided'] ) ? '' : ' is-divided' ) . ' ' . (string) ( $args['class'] ?? '' ) );
        $items   = '';

        foreach ( $rows as $row ) {
            if ( ! is_array( $row ) ) {
                continue;
            }

            $label = is_scalar( $row['label'] ?? null ) ? trim( (string) $row['label'] ) : '';
            $value = is_scalar( $row['value'] ?? null ) ? trim( (string) $row['value'] ) : '';
            $title = is_scalar( $row['title'] ?? null ) ? trim( (string) $row['title'] ) : '';

            if ( '' === $label || '' === $value ) {
                continue;
            }

            [ $lead, $copy ] = self::extras( $row, $value );

            $items .= sprintf(
                '<div class="wp-flyout-info-item"><div class="wp-flyout-info-label">%1$s</div><div class="wp-flyout-info-value%4$s"%3$s>%5$s%2$s%6$s</div></div>',
                esc_html( $label ),
                $value,
                '' === $title ? '' : ' title="' . esc_attr( $title ) . '"',
                ( '' !== $lead ? ' has-lead' : '' ) . ( '' !== $copy ? ' has-copy' : '' ),
                $lead,
                $copy
            );
        }

        return '' === $items
            ? ''
            : sprintf( '<div class="%1$s" data-columns="%2$d">%3$s</div>', esc_attr( $class ), $columns, $items );
    }

    /**
     * What goes around a fact's value, whichever way the grid is drawn: a
     * picture before it -- an icon (`set:name`) or an image, a flag or a
     * brand's mark, at the text's size -- and a button that copies it after
     * (`copy => true` copies the value as it reads, a string copies that
     * instead). Neither beside a value that is not there.
     *
     * @param array<string, mixed> $item  The fact.
     * @param string               $value Its value, as markup or text.
     *
     * @return array{0: string, 1: string} The picture and the button, as markup.
     * @since 1.0.0
     */
    private static function extras( array $item, string $value ): array {
        $given = is_scalar( $item['value'] ?? null ) ? trim( (string) $item['value'] ) : '';

        if ( '' === $given ) {
            return [ '', '' ];
        }

        $lead = '';

        if ( is_string( $item['image'] ?? null ) && '' !== $item['image'] ) {
            $lead = sprintf( '<img class="wp-flyout-info-image" src="%s" width="16" height="16" alt="" loading="lazy">', esc_url( $item['image'] ) );
        } elseif ( is_string( $item['icon'] ?? null ) && '' !== $item['icon'] ) {
            $lead = Icon::render( $item['icon'], [
				'size' => 16,
				'class' => 'wp-flyout-info-icon',
			] );
        }

        $copy = empty( $item['copy'] ) ? '' : Identity::copy_button( is_string( $item['copy'] ) ? $item['copy'] : trim( html_entity_decode( wp_strip_all_tags( $value ), ENT_QUOTES ) ) );

        return [ $lead, $copy ];
    }

    /**
     * Render a single grid item
     *
     * @param array $item Item configuration
     *
     * @since 1.0.0
     */
    private function render_item( array $item ): void {
        if ( empty( $item['label'] ) ) {
            return;
        }

        // Through the fields package, which decides what "empty" is and escapes what it
        // prints. Both were wrong here: `empty()` made a count of nought
        // render as a dash, and escaping the result a second time printed the
        // placeholder's own markup as visible tags.
        //
        // Unless the item says its value is markup (`html => true`): a flag
        // beside a country, a link, a copy button. Then it is printed as it
        // is, which is the caller's promise that it was escaped where it was
        // built -- a value from the panel's `load`, never from a request.
        $markup = ! empty( $item['html'] ) && is_scalar( $item['value'] ?? null ) && '' !== trim( (string) $item['value'] );
        $value  = $markup
            ? (string) $item['value']
            : Display::text( $item['value'] ?? '', (string) $this->config['empty_value'] );

        // What the value is short for, on hover: the date behind "2 weeks
        // ago", the user agent behind "Chrome on a Mac". On the value only,
        // so the label is not read out with it.
        $title = is_scalar( $item['title'] ?? null ) ? trim( (string) $item['title'] ) : '';

        [ $lead, $copy ] = self::extras( $item, $markup ? $value : (string) ( $item['value'] ?? '' ) );
        ?>
        <div class="wp-flyout-info-item">
            <div class="wp-flyout-info-label">
                <?php echo esc_html( $item['label'] ); ?>
            </div>
            <div class="wp-flyout-info-value<?php echo '' !== $lead ? ' has-lead' : ''; ?><?php echo '' !== $copy ? ' has-copy' : ''; ?>"<?php echo '' === $title ? '' : ' title="' . esc_attr( $title ) . '"'; ?>>
                <?php echo $lead . $value . $copy; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped where each was built. ?>
            </div>
        </div>
        <?php
    }
}