<?php
/**
 * Events
 *
 * @package SugarCommerce\Flyouts\Components
 */

declare( strict_types=1 );

namespace SugarCommerce\Flyouts\Traits\Components\Activity;

use ArrayAccess;
use JsonSerializable;
use SugarCommerce\Flyouts\Utils\Icon;

/**
 * Turning a record's history into events the feed can draw: the types,
 * the parts of each sentence and the notes.
 *
 * @since 1.0.0
 */
trait Events {

	/**
	 * The events a feed shows, and whether there are earlier ones.
	 *
	 * What the field was handed (from `load`, or written into the
	 * configuration) when it was handed anything, and otherwise what its
	 * `source` says for the record being shown.
	 *
	 * @param array<string, mixed> $config The field.
	 *
	 * @return array{events: array<int, array<string, mixed>>, more: bool}
	 * @since 1.0.0
	 */
	public static function feed_data( array $config ): array {
		$config = self::configure( $config );

		if ( null === $config['events'] && is_callable( $config['source'] ) && self::has_record( $config['record_id'] ) ) {
			$answer = call_user_func( $config['source'], $config['record_id'], [ 'number' => self::per_page( $config ) ] );

			return self::events_from( $answer, $config );
		}

		return self::events_from(
			[
				'events' => $config['events'],
				'more'   => $config['more'],
			],
			$config
		);
	}

	/**
	 * Events out of whatever a load or a source answered.
	 *
	 * `[ 'events' => [...], 'more' => bool ]`, or a plain list of events.
	 *
	 * @param mixed                $answer What came back.
	 * @param array<string, mixed> $config The field.
	 *
	 * @return array{events: array<int, array<string, mixed>>, more: bool}
	 * @since 1.0.0
	 */
	public static function events_from( $answer, array $config ): array {
		if ( $answer instanceof JsonSerializable ) {
			$answer = $answer->jsonSerialize();
		}

		$answer = is_array( $answer ) ? $answer : [];
		$listed = array_key_exists( 'events', $answer );
		$events = $listed ? $answer['events'] : $answer;
		$types  = self::types( $config );
		$all    = [];

		foreach ( is_array( $events ) ? $events : [] as $event ) {
			$normalised = self::event( $event, $types );

			if ( null !== $normalised ) {
				$all[] = $normalised;
			}
		}

		return [
			'events' => $all,
			'more'   => $listed && ! empty( $answer['more'] ),
		];
	}

	/**
	 * One page of a feed gathered from several sources: every event newest
	 * first, the page cut from it, and whether there are earlier ones.
	 *
	 * What a `source` callback answers with when a record's history is in
	 * more than one table -- its orders, its refunds, its notes -- each read
	 * for its newest `$offset + $number + 1` rows, so the one past the page
	 * says whether there is more:
	 *
	 *     return Activity::page( array_merge( $orders, $refunds, $notes ), 0, $args['number'] );
	 *
	 * @param array<int, mixed>    $events Every event gathered: arrays, or
	 *                                     objects that read as one.
	 * @param int                  $offset How many of the newest to skip.
	 * @param int                  $number How many to give.
	 * @param array<string, mixed> $args   {
	 *     @type bool     $last_gathered Of two at the same moment, put the one
	 *                                   gathered later first. Default false:
	 *                                   the order they were gathered in.
	 *     @type callable $time          `( mixed $event ): ?int`, an event's
	 *                                   moment; its `time` read as the feed
	 *                                   reads it by default.
	 * }
	 *
	 * @return array{events: array<int, mixed>, more: bool}
	 * @since 1.0.0
	 */
	public static function page( array $events, int $offset, int $number, array $args = [] ): array {
		$offset = max( 0, $offset );
		$number = max( 0, $number );
		$sorted = self::newest_first( $events, ! empty( $args['last_gathered'] ), $args['time'] ?? null );

		return [
			'events' => array_slice( $sorted, $offset, $number ),
			'more'   => count( $sorted ) > $offset + $number,
		];
	}

	/**
	 * Events newest first, each kept as it was handed over.
	 *
	 * Sorted by the moment and nothing else, so two at the same second need
	 * a rule, and a feed says which: the order they were gathered in, or the
	 * reverse of it -- a source that gathers in the order things happen
	 * (placed, paid, the receipt) wants the later of two in one second on
	 * top. An event with no moment goes last.
	 *
	 * @param array<int, mixed> $events        The events.
	 * @param bool              $last_gathered Of two at the same moment, put
	 *                                         the one gathered later first.
	 * @param callable|null     $time          `( mixed $event ): ?int`, an
	 *                                         event's moment; its `time` by
	 *                                         default.
	 *
	 * @return array<int, mixed>
	 * @since 1.0.0
	 */
	public static function newest_first( array $events, bool $last_gathered = false, ?callable $time = null ): array {
		$events = array_values( $events );
		$time ??= static fn( $event ): ?int => self::timestamp( self::time_of( $event ) );
		$times  = array_map( static fn( $event ): int => (int) ( $time( $event ) ?? 0 ), $events );
		$order  = array_keys( $events );

		usort(
			$order,
			static function ( int $a, int $b ) use ( $times, $last_gathered ): int {
				$when = $times[ $b ] <=> $times[ $a ];

				if ( 0 !== $when ) {
					return $when;
				}

				return $last_gathered ? $b <=> $a : $a <=> $b;
			}
		);

		return array_map( static fn( int $index ) => $events[ $index ], $order );
	}

	/**
	 * An event's `time`, however it was handed over.
	 *
	 * @param mixed $event An array, an object that reads as one, or one
	 *                     that serialises to one.
	 *
	 * @return mixed
	 * @since 1.0.0
	 */
	private static function time_of( $event ) {
		if ( is_array( $event ) || $event instanceof ArrayAccess ) {
			return $event['time'] ?? null;
		}

		if ( $event instanceof JsonSerializable ) {
			$data = $event->jsonSerialize();

			return is_array( $data ) ? ( $data['time'] ?? null ) : null;
		}

		return null;
	}

	/**
	 * The kinds of event this feed knows: the field's own, and any an add-on
	 * declared for every feed of this manager.
	 *
	 * @param array<string, mixed> $config The field.
	 *
	 * @return array<string, array{icon?: string, tone?: string}>
	 * @since 1.0.0
	 */
	public static function types( array $config ): array {
		$prefix = sanitize_key( (string) ( $config['manager'] ?? '' ) );
		$types  = is_array( $config['types'] ?? null ) ? $config['types'] : [];

		/**
		 * Filter the kinds of event a manager's activity feeds know.
		 *
		 * An add-on that records events of its own declares how they are
		 * drawn once, here, rather than on every event it records.
		 *
		 * @param array<string, array{icon?: string, tone?: string}> $types  Type => its icon and tone.
		 * @param array<string, mixed>                                $config The field.
		 *
		 * @since 1.0.0
		 */
		$filtered = apply_filters( "wp_flyout_{$prefix}_activity_types", $types, $config );

		return is_array( $filtered ) ? $filtered : $types;
	}

	/**
	 * One event, in the shape this draws, or null for something that is not
	 * one.
	 *
	 * Anything that is neither an array nor an object that serialises to
	 * one is dropped: a filter that appends a string has made a mistake, and
	 * one bad entry is not a reason to lose the feed.
	 *
	 * @param mixed                                               $event An event.
	 * @param array<string, array{icon?: string, tone?: string}> $types The kinds this feed knows.
	 *
	 * @return array{id: string, type: string, time: mixed, icon: string, tone: string, text: string, parts: array<int, array<string, mixed>>, meta: array<int, string>, note: array{id: int, content: string, author: string, can_delete: bool}|null, data: array<string, mixed>}|null
	 * @since 1.0.0
	 */
	public static function event( $event, array $types = [] ): ?array {
		if ( $event instanceof JsonSerializable ) {
			$event = $event->jsonSerialize();
		}

		if ( ! is_array( $event ) ) {
			return null;
		}

		$type = self::text( $event['type'] ?? '' );
		$kind = is_array( $types[ $type ] ?? null ) ? $types[ $type ] : [];

		$icon = self::text( $event['icon'] ?? '' );
		$icon = '' !== $icon ? $icon : self::text( $kind['icon'] ?? '' );

		$tone = self::text( $event['tone'] ?? '' );
		$tone = '' !== $tone ? $tone : self::text( $kind['tone'] ?? '' );

		return [
			'id'    => self::text( $event['id'] ?? '' ),
			'type'  => $type,
			'time'  => $event['time'] ?? null,
			'icon'  => '' !== $icon ? $icon : Icon::DEFAULTS['event'],
			'tone'  => in_array( $tone, self::TONES, true ) ? $tone : '',
			'text'  => self::text( $event['text'] ?? '' ),
			'parts' => self::parts( $event['parts'] ?? [] ),
			'meta'  => self::meta_words( $event['meta'] ?? [] ),
			'note'  => 'note' === $type ? self::note( $event['note'] ?? null ) : null,

			// The event as it came, for a callback that wants something only
			// one kind of event carries.
			'data'  => $event,
		];
	}

	/**
	 * The sentence in pieces: each a `text`, and where it names something,
	 * a `url` or a `flyout` and `id` (`panel` is read as `flyout`).
	 *
	 * @param mixed $parts What the event gave.
	 *
	 * @return array<int, array<string, mixed>>
	 * @since 1.0.0
	 */
	private static function parts( $parts ): array {
		$clean = [];

		foreach ( is_array( $parts ) ? $parts : [] as $part ) {
			if ( ! is_array( $part ) || '' === self::text( $part['text'] ?? '' ) ) {
				continue;
			}

			$piece  = [ 'text' => self::text( $part['text'] ) ];
			$url    = self::text( $part['url'] ?? '' );
			$flyout = sanitize_key( self::text( $part['flyout'] ?? $part['panel'] ?? '' ) );
			$id     = $part['id'] ?? null;

			if ( '' !== $url ) {
				$piece['url'] = $url;
			} elseif ( '' !== $flyout && is_scalar( $id ) && '' !== (string) $id && '0' !== (string) $id ) {
				$piece['flyout'] = $flyout;
				$piece['id']     = is_int( $id ) || ctype_digit( (string) $id ) ? (int) $id : (string) $id;

				// Kept for a `link` callback written against the old name.
				$piece['panel'] = $flyout;
			}

			$clean[] = $piece;
		}

		return $clean;
	}

	/**
	 * The quiet words, without anything blank or anything that is not text.
	 *
	 * @param mixed $meta What the event gave.
	 *
	 * @return array<int, string>
	 * @since 1.0.0
	 */
	private static function meta_words( $meta ): array {
		$words = [];

		foreach ( (array) $meta as $said ) {
			if ( is_scalar( $said ) && '' !== trim( (string) $said ) ) {
				$words[] = (string) $said;
			}
		}

		return $words;
	}

	/**
	 * A note's `id`, `content`, `author`, and whether it may be deleted.
	 *
	 * @param mixed $note What the event gave.
	 *
	 * @return array{id: int, content: string, author: string, can_delete: bool}|null
	 * @since 1.0.0
	 */
	private static function note( $note ): ?array {
		if ( ! is_array( $note ) ) {
			return null;
		}

		return [
			'id'         => (int) ( $note['id'] ?? 0 ),
			'content'    => self::text( $note['content'] ?? '' ),
			'author'     => self::text( $note['author'] ?? '' ),

			// A note that says it may not be deleted -- one the system wrote
			// -- has no Delete. Anything else may be.
			'can_delete' => ! array_key_exists( 'can_delete', $note ) || ! empty( $note['can_delete'] ),
		];
	}
}
