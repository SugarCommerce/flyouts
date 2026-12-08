<?php
/**
 * Stylesheet tests.
 *
 * @package SugarCommerce\Flyouts
 */

declare( strict_types=1 );

namespace SugarCommerce\Flyouts\Tests\Package;

use PHPUnit\Framework\TestCase;

/**
 * Two things a stylesheet can get wrong silently.
 *
 * CSS has no errors. A rule naming a custom property nobody defined does not
 * warn — the declaration is simply dropped, so the element renders with
 * whatever it inherited and looks almost right. Renaming one variable and
 * missing a caller is how a delete button ends up with no colour at all.
 *
 * And a colour written as a hex where core publishes a variable is a panel
 * that stays blue when the user picks Midnight.
 */
final class StylesheetTest extends TestCase {

	/**
	 * Every stylesheet this library ships.
	 *
	 * @return array<string, array{0: string}>
	 */
	public static function stylesheetProvider(): array {
		$files = new \RecursiveIteratorIterator(
			new \RecursiveDirectoryIterator( dirname( __DIR__, 2 ) . '/assets/css' )
		);

		$cases = [];

		foreach ( $files as $file ) {
			if ( $file->isFile() && 'css' === $file->getExtension() ) {
				$cases[ $file->getFilename() ] = [ $file->getPathname() ];
			}
		}

		ksort( $cases );

		return $cases;
	}

	/**
	 * Every custom property a rule names is defined somewhere.
	 *
	 * @dataProvider stylesheetProvider
	 *
	 * @param string $path The stylesheet.
	 */
	#[\PHPUnit\Framework\Attributes\DataProvider( 'stylesheetProvider' )]
	public function test_every_variable_used_is_defined( string $path ): void {
		$used = [];

		preg_match_all( '/var\(\s*(--wp-flyout-[a-z0-9-]+)/i', (string) file_get_contents( $path ), $matches );

		$used = array_unique( $matches[1] );

		$undefined = array_values( array_diff( $used, self::defined() ) );

		$this->assertSame(
			[],
			$undefined,
			sprintf( '%s names %s, which nothing defines.', basename( $path ), implode( ', ', $undefined ) )
		);
	}

	/**
	 * The accent follows the admin colour scheme.
	 *
	 * Core publishes --wp-admin-theme-color and recolours it per scheme, so a
	 * panel hardcoding #2271b1 is the one thing on the page that does not
	 * change when someone picks Midnight or Ectoplasm.
	 *
	 * @dataProvider stylesheetProvider
	 *
	 * @param string $path The stylesheet.
	 */
	#[\PHPUnit\Framework\Attributes\DataProvider( 'stylesheetProvider' )]
	public function test_no_stylesheet_hardcodes_cores_blue( string $path ): void {
		$css = strtolower( (string) file_get_contents( $path ) );

		// The fallbacks in the variable definitions themselves are the point
		// of a fallback, so the file that defines them is exempt from this
		// one — it is checked by eye and by the test above.
		if ( str_contains( $css, '--wp-flyout-primary:' ) ) {
			$this->assertStringContainsString( '--wp-admin-theme-color', $css );

			return;
		}

		foreach ( [ '#2271b1', '#135e96', '#0a4b78', '#3858e9' ] as $blue ) {
			$this->assertStringNotContainsString(
				$blue,
				$css,
				sprintf( '%s hardcodes %s rather than following the admin colour scheme.', basename( $path ), $blue )
			);
		}
	}

	/**
	 * No stylesheet invents a button core does not have.
	 *
	 * Core has two weights and one destructive treatment. `button-danger`,
	 * `button-success` and `button-warning` were hardcoded red, green and
	 * amber fills — not core's notice palette, and blind to the admin colour
	 * scheme. The fields package draws buttons now.
	 *
	 * @dataProvider stylesheetProvider
	 *
	 * @param string $path The stylesheet.
	 */
	#[\PHPUnit\Framework\Attributes\DataProvider( 'stylesheetProvider' )]
	public function test_no_stylesheet_invents_a_button_variant( string $path ): void {
		$css = (string) file_get_contents( $path );

		foreach ( [ 'button-danger', 'button-success', 'button-warning' ] as $invented ) {
			$this->assertDoesNotMatchRegularExpression(
				sprintf( '/\.%s\b/', preg_quote( $invented, '/' ) ),
				$css,
				sprintf( '%s styles .%s, which core does not have.', basename( $path ), $invented )
			);
		}
	}

	/**
	 * Every custom property defined anywhere in the library.
	 *
	 * @return string[]
	 */
	private static function defined(): array {
		static $names = null;

		if ( null !== $names ) {
			return $names;
		}

		$names = [];

		foreach ( self::stylesheetProvider() as [ $path ] ) {
			preg_match_all( '/(--wp-flyout-[a-z0-9-]+)\s*:/i', (string) file_get_contents( $path ), $matches );

			$names = array_merge( $names, $matches[1] );
		}

		$names = array_values( array_unique( $names ) );

		return $names;
	}

	/**
	 * No rule starts at a bare `.column-{name}`.
	 *
	 * That is the class WP_List_Table puts on every cell of an admin list
	 * table, and these sheets load on the screens that have one. A bare
	 * `.column-total { text-align: right; width: 100px }`, written for the
	 * line-items table, right-aligned the Total column of an orders list
	 * under a heading core aligns left.
	 *
	 * @dataProvider stylesheetProvider
	 *
	 * @param string $path The stylesheet.
	 */
	#[\PHPUnit\Framework\Attributes\DataProvider( 'stylesheetProvider' )]
	public function test_no_rule_reaches_a_list_tables_columns( string $path ): void {
		$css = (string) preg_replace( '#/\*.*?\*/#s', '', (string) file_get_contents( $path ) );

		preg_match_all( '/(?:^|[{}])([^{}@]+)\{/', $css, $rules );

		$bare = [];

		foreach ( $rules[1] as $list ) {
			foreach ( explode( ',', $list ) as $selector ) {
				if ( preg_match( '/^\.column-[a-z0-9_-]+/i', trim( $selector ) ) ) {
					$bare[] = trim( $selector );
				}
			}
		}

		$this->assertSame(
			[],
			$bare,
			sprintf( '%s styles %s wherever it appears.', basename( $path ), implode( ', ', $bare ) )
		);
	}

	/**
	 * In the title row, what does not fit beside the name goes under it
	 * whole, and the name is never what gives.
	 *
	 * Kept on one line, the tags were clipped by the buttons at the end of
	 * the header: "Featu" on a phone. Shrinking the tags by a factor instead
	 * had taken letters from the name.
	 */
	public function test_tags_wrap_whole_and_the_title_never_gives(): void {
		$css = (string) file_get_contents( dirname( __DIR__, 2 ) . '/assets/css/wp-flyout.css' );

		$this->assertMatchesRegularExpression( '/\.wp-flyout-header--identity \.wp-flyout-title-row\s*\{[^}]*flex-wrap:\s*wrap;/', $css );
		$this->assertMatchesRegularExpression( '/\.wp-flyout-tags\s*\{[^}]*flex-wrap:\s*wrap;/', $css );
		$this->assertDoesNotMatchRegularExpression( '/\.wp-flyout-tags\s*\{[^}]*overflow:\s*hidden/', $css, 'The tags are clipped again.' );
		$this->assertDoesNotMatchRegularExpression( '/\.wp-flyout-title-row \.wp-flyout-title\s*\{[^}]*flex-shrink/s', $css, 'The title was made to shrink faster.' );
	}

	/**
	 * The shapes a cell or a card's markup draws: a stack cut to one line a
	 * line, a picture's label as lines, and a title drawn among the fields
	 * spaced by the grid alone.
	 */
	public function test_markup_shapes_a_plugin_draws(): void {
		$css = (string) file_get_contents( dirname( __DIR__, 2 ) . '/assets/css/wp-flyout.css' );

		$this->assertMatchesRegularExpression( '/\.wp-flyout-stack--truncate \.wp-flyout-stack-title,\s*\.wp-flyout-stack--truncate \.wp-flyout-stack-meta\s*\{[^}]*text-overflow:\s*ellipsis;[^}]*white-space:\s*nowrap;/', $css );
		$this->assertMatchesRegularExpression( '/\.wp-flyout-thumb-label\s*\{[^}]*display:\s*flex;[^}]*flex-direction:\s*column;/', $css );
		$this->assertMatchesRegularExpression( '/\.wp-flyout-section-fields \.wp-flyout-section-title\s*\{\s*margin:\s*0;/', $css );
	}

	/**
	 * The dot between the facts under a name ends a line, never starts one.
	 */
	public function test_a_separator_never_starts_a_line(): void {
		$css = (string) file_get_contents( dirname( __DIR__, 2 ) . '/assets/css/wp-flyout.css' );

		// No mark between the facts at all -- room and icons -- so none can
		// be left at either end of a line when they wrap.
		$this->assertDoesNotMatchRegularExpression( '/\.wp-flyout-meta-item[^{]*::(after|before)/', $css );
		$this->assertMatchesRegularExpression( '/\.wp-flyout-meta\s*\{[^}]*gap:\s*2px 16px/', $css );
	}

	/**
	 * A receipt's total is the card's bold row, not a dark bar, and the
	 * header component's badge is the panel's pill, not capitals.
	 */
	public function test_receipt_totals_and_badges_speak_the_panels_language(): void {
		$summary = (string) file_get_contents( dirname( __DIR__, 2 ) . '/assets/css/components/price-summary.css' );
		$items   = (string) file_get_contents( dirname( __DIR__, 2 ) . '/assets/css/components/line-items.css' );
		$css     = (string) file_get_contents( dirname( __DIR__, 2 ) . '/assets/css/wp-flyout.css' );

		$this->assertDoesNotMatchRegularExpression( '/\.price-summary-footer\s*\{[^}]*#1f2937/', $summary );
		$this->assertDoesNotMatchRegularExpression( '/\.price-summary-total \.label\s*\{[^}]*uppercase/', $summary );
		$this->assertDoesNotMatchRegularExpression( '/\.total-label\s*\{[^}]*uppercase/', $items );
		$this->assertDoesNotMatchRegularExpression( '/\.entity-header-title \.badge\s*\{[^}]*uppercase/', $css );

		// No spinner on the quantity, and items stack on a phone.
		$this->assertMatchesRegularExpression( '/\.quantity-input\s*\{[^}]*appearance:\s*textfield/', $items );
		$this->assertMatchesRegularExpression( '/@media screen and \(max-width: 600px\)[\s\S]*grid-template-areas/', $items );
	}

	/**
	 * A Dashicon in a trigger button keeps its own line height.
	 *
	 * WordPress 7.1 gives every Dashicon in a button `line-height: 1.9`
	 * through `.wp-core-ui .button .dashicons` (and four classes for the
	 * button sizes). The trigger's icon rule has to outrank that, or the
	 * glyph sits below the words beside it.
	 */
	public function test_a_dashicon_in_a_trigger_outranks_cores_button_icons(): void {
		$css = (string) file_get_contents( dirname( __DIR__, 2 ) . '/assets/css/wp-flyout.css' );

		$this->assertSame( 1, preg_match( '/\.wp-core-ui \.wp-flyout-trigger \.dashicons\.wp-flyout-trigger-icon\s*\{[^}]*line-height:\s*1;/s', $css ) );
	}
}
