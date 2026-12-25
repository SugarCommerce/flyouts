/**
 * The form an action asks for before it runs: a small dialog over the
 * panel with a few fields, a button that sends them and a way out.
 *
 * An action answers with `form` when it needs something written first:
 *
 *     {
 *         title: 'Send an email',
 *         description: '',
 *         submit: 'Send',
 *         fields: [
 *             { name: 'to', label: 'To', type: 'static', value: 'ada@example.com' },
 *             { name: 'subject', label: 'Subject', type: 'text', required: true, maxlength: 200 },
 *             { name: 'message', label: 'Message', type: 'textarea', required: true, rows: 8 }
 *         ]
 *     }
 *
 * `static` is shown and not sent: the server already knows it, and a value
 * that came back from the browser is not one it should trust. Everything
 * else goes back to the same action as `fields`.
 *
 * `html` is a control the server drew -- one of the fields package's, such
 * as a file to choose -- given as markup; what is named in it is sent.
 *
 * `copy` is something the action made for somebody to take away -- a link,
 * a key -- in a box that cannot be typed in, selected when it has focus,
 * with a Copy button. Not sent either.
 *
 * `submit: false` is a form that only shows something: no button sends
 * it, and its one button, Done (or `cancel`), closes it.
 *
 * An action may answer what was sent with another `form`: the next step, or
 * the same one filled in again after a test. `written: true` says what is in
 * it is the reader's own words, asked about before they are thrown away.
 *
 * It is a dialog in its own right. Focus goes to the first field and stays
 * inside; Escape and Cancel close it, asking first when something has been
 * typed; Command or Ctrl with Enter sends; and focus goes back to whatever
 * opened it.
 */

import { all, isShown, make, on } from '../lib/dom';
import { copy } from '../manager/copy';

let count = 0;

/**
 * The browser's own controls a field can ask for, by what it calls them;
 * anything else is a line of text. `datetime` is the fields package's name.
 */
const INPUTS = {
	email: 'email',
	date: 'date',
	datetime: 'datetime-local',
	time: 'time',
	number: 'number',
};

const FOCUSABLE =
	'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), ' +
	'select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Say something under a field, and that it is about the field.
 *
 * @param {Element}      wrap    The field.
 * @param {Element|null} control Its control.
 * @param {string}       text    What to say; nothing for none.
 * @param {string}       id      The field's id.
 */
function explain( wrap, control, text, id ) {
	if ( ! text ) {
		return;
	}

	wrap.append(
		make( 'p', { class: 'wp-flyout-prompt-note', id: id + '-note' }, text )
	);

	if ( control ) {
		control.setAttribute( 'aria-describedby', id + '-note' );
	}
}

/**
 * Something to copy: a box that cannot be typed in, and a Copy button
 * that says whether it worked. Where the clipboard says no, the text is
 * selected for copying by hand.
 *
 * @param {Element} wrap    The field, its label in it.
 * @param {string}  value   What to copy.
 * @param {string}  id      An id for the box.
 * @param {Object}  strings The sentences, translated.
 * @return {Element} The box.
 */
function copyBox( wrap, value, id, strings ) {
	const line = make( 'div', { class: 'wp-flyout-prompt-copy' } );
	const box = make( 'input', {
		type: 'text',
		id,
		readonly: '',
		spellcheck: 'false',
		autocomplete: 'off',
		class: 'wp-flyout-prompt-control wp-flyout-prompt-copy-text',
		'data-initial': value,
	} );
	const button = make(
		'button',
		{ type: 'button', class: 'button wp-flyout-prompt-copy-button' },
		strings.copy || 'Copy'
	);
	const said = make( 'span', {
		class: 'screen-reader-text',
		role: 'status',
	} );
	let timer = 0;

	box.value = value;

	// All of it selected, and the start of it in view: a link reads by its
	// address, not by the end of its token.
	box.addEventListener( 'focus', () => {
		box.select();
		box.scrollLeft = 0;
	} );

	button.addEventListener( 'click', () => {
		copy( value ).then( ( copied ) => {
			const text = copied
				? strings.copied || 'Copied'
				: strings.copyFailed || 'That could not be copied.';

			said.textContent = text;
			window.clearTimeout( timer );

			if ( ! copied ) {
				box.focus();
				return;
			}

			button.textContent = text;
			button.classList.add( 'is-copied' );
			timer = window.setTimeout( () => {
				button.textContent = strings.copy || 'Copy';
				button.classList.remove( 'is-copied' );
			}, 2000 );
		} );
	} );

	line.append( box, button );
	wrap.append( line, said );

	return box;
}

/**
 * A drop-down.
 *
 * @param {Object} [options] Value to label, in the order to offer them.
 * @return {Element} The select.
 */
function dropDown( options = {} ) {
	const select = make( 'select' );

	Object.keys( options || {} ).forEach( ( key ) =>
		select.append( make( 'option', { value: key }, options[ key ] ) )
	);

	return select;
}

/**
 * A control with a drop-down at its end, drawn as one box: a number and
 * what it is counted in. Each is sent under its own name.
 *
 * @param {Element} control The control.
 * @param {Object}  spec    The drop-down: `name`, `label`, `options` and `value`.
 * @return {Element} The two.
 */
function join( control, spec ) {
	const line = make( 'div', { class: 'wp-flyout-prompt-joined' } );
	const select = dropDown( spec.options );

	select.setAttribute( 'name', spec.name || '' );
	select.setAttribute( 'aria-label', spec.label || '' );
	select.classList.add( 'wp-flyout-prompt-control' );

	if ( null !== spec.value && undefined !== spec.value ) {
		select.value = String( spec.value );
	}

	select.setAttribute( 'data-initial', select.value );
	line.append( control, select );

	return line;
}

/**
 * One field of the form.
 *
 * @param {Object} spec      `name`, `label`, `type`, and what its type takes.
 * @param {string} id        An id for its control.
 * @param {Object} [strings] The sentences, translated.
 * @return {Element} The field.
 */
export function field( spec, id, strings = {} ) {
	const wrap = make( 'div', { class: 'wp-flyout-prompt-field' } );
	const value =
		null === spec.value || undefined === spec.value
			? ''
			: String( spec.value );
	let control;

	if ( 'static' === spec.type ) {
		wrap.classList.add( 'wp-flyout-prompt-field--static' );
		wrap.append(
			make(
				'span',
				{ class: 'wp-flyout-prompt-label' },
				spec.label || ''
			),
			make( 'span', { class: 'wp-flyout-prompt-static' }, value )
		);

		return wrap;
	}

	const label = make(
		'label',
		{ class: 'wp-flyout-prompt-label', for: id },
		spec.label || ''
	);

	wrap.append( label );

	if ( 'copy' === spec.type ) {
		wrap.classList.add( 'wp-flyout-prompt-field--copy' );
		control = copyBox( wrap, value, id, strings );
		explain( wrap, control, spec.description, id );

		return wrap;
	}

	if ( 'html' === spec.type ) {
		// The server's own markup, as the panel it is in is.
		wrap.insertAdjacentHTML( 'beforeend', spec.html || '' );

		control = wrap.querySelector( 'input, textarea, select' );

		if ( control ) {
			control.id = control.id || id;
			control.classList.add( 'wp-flyout-prompt-control' );
			control.setAttribute( 'data-initial', control.value );
			label.setAttribute( 'for', control.id );
		}

		explain( wrap, control, spec.description, id );

		return wrap;
	}

	if ( 'textarea' === spec.type ) {
		control = make( 'textarea', { rows: spec.rows || 6 } );
	} else if ( 'select' === spec.type ) {
		control = dropDown( spec.options );
	} else {
		control = make( 'input', { type: INPUTS[ spec.type ] || 'text' } );

		[ 'min', 'max', 'step' ].forEach( ( name ) => {
			if (
				null !== spec[ name ] &&
				undefined !== spec[ name ] &&
				'' !== spec[ name ]
			) {
				control.setAttribute( name, spec[ name ] );
			}
		} );
	}

	control.id = id;
	control.setAttribute( 'name', spec.name || '' );
	control.setAttribute( 'data-initial', value );
	control.classList.add( 'wp-flyout-prompt-control' );
	control.value = value;

	if ( spec.required ) {
		control.required = true;
		control.setAttribute( 'aria-required', 'true' );
	}

	if ( spec.maxlength ) {
		control.setAttribute( 'maxlength', spec.maxlength );
	}

	if ( spec.placeholder ) {
		control.setAttribute( 'placeholder', spec.placeholder );
	}

	wrap.append( spec.joined ? join( control, spec.joined ) : control );
	explain( wrap, control, spec.description, id );

	return wrap;
}

/**
 * Take any form off a panel, without asking.
 *
 * @param {Element} flyout The panel.
 */
export function close( flyout ) {
	all( '.wp-flyout-prompt-layer', flyout ).forEach( ( layer ) =>
		layer.remove()
	);
	flyout.classList.remove( 'has-prompt' );
}

/**
 * Open a form over a panel.
 *
 * @param {Element}  flyout            The panel.
 * @param {Object}   form              What the action asked for.
 * @param {Object}   options           What the prompt asks, and what is done with the answer.
 * @param {Function} options.submit    Given the fields; returns a promise of the answer.
 * @param {Function} [options.done]    Given the answer, once it is a success.
 * @param {Function} [options.start]   Given the dialog once it is in the page, to start what the server drew in it.
 * @param {Element}  [options.opener]  What to hand focus back to.
 * @param {Object}   [options.strings] The sentences, translated.
 * @return {Element} The dialog.
 */
export function open( flyout, form, options ) {
	const id = 'wp-flyout-prompt-' + ++count;
	const strings = options.strings || {};
	const back = options.opener || flyout.ownerDocument.activeElement;
	let busy = false;

	close( flyout );

	const layer = make( 'div', { class: 'wp-flyout-prompt-layer' } );
	const dialog = make( 'div', {
		class: 'wp-flyout-prompt',
		role: 'dialog',
		'aria-modal': 'true',
		id,
		'aria-labelledby': id + '-title',
	} );
	const sheet = make( 'form', {
		class: 'wp-flyout-prompt-form',
		novalidate: '',
	} );

	layer.append( dialog );
	dialog.append( sheet );

	sheet.append(
		make(
			'h3',
			{ class: 'wp-flyout-prompt-title', id: id + '-title' },
			form.title || ''
		)
	);

	if ( form.description ) {
		sheet.append(
			make(
				'p',
				{ class: 'wp-flyout-prompt-description', id: id + '-about' },
				form.description
			)
		);
		dialog.setAttribute( 'aria-describedby', id + '-about' );
	}

	const error = make( 'div', {
		class: 'wp-flyout-prompt-error',
		role: 'alert',
		hidden: '',
	} );
	const fields = make( 'div', { class: 'wp-flyout-prompt-fields' } );

	sheet.append( error, fields );

	( form.fields || [] ).forEach( ( one, index ) =>
		fields.append( field( one, id + '-field-' + index, strings ) )
	);

	// A form that only shows something has one button, and it closes.
	const shows = false === form.submit;
	const ask = make( 'div', { class: 'wp-flyout-prompt-ask', hidden: '' } );
	const actions = make( 'div', { class: 'wp-flyout-prompt-actions' } );
	const cancel = make(
		'button',
		{
			type: 'button',
			class: shows
				? 'button button-primary wp-flyout-prompt-done'
				: 'button button-link wp-flyout-prompt-cancel',
		},
		form.cancel ||
			( shows ? strings.done || 'Done' : strings.cancel || 'Cancel' )
	);
	const submit = make(
		'button',
		{
			type: 'submit',
			class: 'button button-primary wp-flyout-prompt-submit',
		},
		form.submit || strings.send || 'Send'
	);

	actions.append( cancel );

	if ( ! shows ) {
		actions.append( submit );
	}

	sheet.append( ask, actions );

	// What is sent: every control with a name. A box to copy from has none.
	const controls = () =>
		all( 'input, textarea, select', fields ).filter(
			( control ) => '' !== control.name
		);
	// Where focus starts: the first box, a box to copy from included (its
	// text selected, ready for Command or Ctrl and C).
	const first = () =>
		all( 'input, textarea, select', fields ).find( isShown );

	// Asked again with what was already written in it (`written`), none of
	// it is new and all of it would be lost.
	const typed = () =>
		controls().some(
			( control ) =>
				'' !== ( control.value || '' ).trim() &&
				( true === form.written ||
					control.value !== control.getAttribute( 'data-initial' ) )
		);

	// Every listener this dialog put outside itself, to take away with it.
	const away = [];

	const shut = () => {
		away.forEach( ( stop ) => stop() );
		layer.remove();
		flyout.classList.remove( 'has-prompt' );

		if (
			back &&
			document.contains( back ) &&
			'function' === typeof back.focus
		) {
			back.focus();
		}
	};

	// Asked in the dialog itself, where the buttons already are.
	const leave = () => {
		if ( busy ) {
			return;
		}

		if ( ! typed() ) {
			shut();
			return;
		}

		ask.replaceChildren();
		ask.hidden = false;
		actions.hidden = true;

		const keep = make(
			'button',
			{ type: 'button', class: 'button' },
			strings.keepWriting || 'Keep Writing'
		);
		const drop = make(
			'button',
			{ type: 'button', class: 'button field-kit__button--delete' },
			strings.promptDrop || 'Discard'
		);

		ask.append(
			make(
				'strong',
				{ class: 'wp-flyout-prompt-ask-text' },
				form.discard ||
					strings.promptDiscard ||
					'Discard what you have written?'
			),
			keep,
			drop
		);

		drop.addEventListener( 'click', shut );
		keep.addEventListener( 'click', () => {
			ask.hidden = true;
			ask.replaceChildren();
			actions.hidden = false;

			const start = first();

			if ( start ) {
				start.focus();
			}
		} );

		keep.focus();
	};

	const fail = ( message, data ) => {
		const names = ( data && data.fields ) || {};
		let focus = null;

		if (
			data &&
			'string' === typeof data.field &&
			data.field &&
			undefined === names[ data.field ]
		) {
			names[ data.field ] = message;
		}

		all( '.wp-flyout-prompt-field', fields ).forEach( ( wrap ) => {
			const control = wrap.querySelector( 'input, textarea, select' );
			const said = control
				? names[ control.getAttribute( 'name' ) ]
				: undefined;

			all( '.wp-flyout-prompt-field-error', wrap ).forEach( ( note ) =>
				note.remove()
			);

			if ( ! control ) {
				return;
			}

			control.removeAttribute( 'aria-invalid' );

			if ( undefined === said ) {
				return;
			}

			control.setAttribute( 'aria-invalid', 'true' );
			wrap.append(
				make(
					'p',
					{ class: 'wp-flyout-prompt-field-error', role: 'alert' },
					said
				)
			);
			focus = focus || control;
		} );

		if ( focus ) {
			error.hidden = true;
			error.replaceChildren();
			focus.focus();
		} else {
			error.textContent =
				message ||
				strings.requestFailed ||
				'Something went wrong. Please try again.';
			error.hidden = false;
		}
	};

	const send = () => {
		const values = {};
		const empty = {};

		if ( shows || busy || ! ask.hidden ) {
			return;
		}

		controls().forEach( ( control ) => {
			// A select the server gave no value to starts with nothing
			// chosen, and sends null until something is.
			values[ control.name ] =
				'SELECT' === control.nodeName && control.selectedIndex < 0
					? null
					: control.value;

			if ( control.required && '' === ( control.value || '' ).trim() ) {
				empty[ control.name ] =
					strings.promptEmpty || 'This needs filling in.';
			}
		} );

		if ( Object.keys( empty ).length ) {
			fail( '', { fields: empty } );
			return;
		}

		busy = true;
		error.hidden = true;
		error.replaceChildren();
		submit.classList.add( 'is-busy' );
		submit.setAttribute( 'aria-busy', 'true' );
		submit.setAttribute( 'aria-disabled', 'true' );
		dialog.setAttribute( 'aria-busy', 'true' );

		const settle = () => {
			busy = false;
			submit.classList.remove( 'is-busy' );
			submit.removeAttribute( 'aria-busy' );
			submit.removeAttribute( 'aria-disabled' );
			dialog.removeAttribute( 'aria-busy' );
		};

		options.submit( values ).then(
			( answer ) => {
				settle();

				if ( ! answer || ! answer.success ) {
					fail( answer && answer.message, answer && answer.data );
					return;
				}

				shut();

				if ( 'function' === typeof options.done ) {
					options.done( answer );
				}
			},
			( problem ) => {
				settle();
				fail( problem && problem.message, problem && problem.data );
			}
		);
	};

	sheet.addEventListener( 'submit', ( event ) => {
		event.preventDefault();
		send();
	} );

	cancel.addEventListener( 'click', leave );

	// What was wrong with a field stops being said once the field is being
	// put right.
	on( fields, 'input', 'input, textarea, select', ( event, control ) => {
		control.removeAttribute( 'aria-invalid' );

		const wrap = control.closest( '.wp-flyout-prompt-field' );

		if ( wrap ) {
			all( '.wp-flyout-prompt-field-error', wrap ).forEach( ( note ) =>
				note.remove()
			);
		}
	} );

	// A press on the dimmed panel around the dialog is a way out too.
	layer.addEventListener( 'mousedown', ( event ) => {
		if ( event.target === layer ) {
			leave();
		}
	} );

	layer.addEventListener( 'keydown', ( event ) => {
		if ( 'Escape' === event.key ) {
			// The dialog's, and not the panel's under it as well.
			event.preventDefault();
			event.stopPropagation();

			if ( ! ask.hidden ) {
				const keep = ask.querySelector( 'button' );

				if ( keep ) {
					keep.click();
				}
			} else {
				leave();
			}

			return;
		}

		if ( 'Enter' === event.key && ( event.metaKey || event.ctrlKey ) ) {
			event.preventDefault();
			event.stopPropagation();
			send();
			return;
		}

		if ( 'Tab' !== event.key ) {
			return;
		}

		// Tab stays in the dialog, and the panel's own trap, which would
		// walk the header behind it, never hears of it.
		event.stopPropagation();

		const stops = all( FOCUSABLE, dialog ).filter( isShown );
		const head = stops[ 0 ];
		const tail = stops[ stops.length - 1 ];

		const focused = dialog.ownerDocument.activeElement;

		if ( event.shiftKey && focused === head ) {
			event.preventDefault();
			tail.focus();
		} else if ( ! event.shiftKey && focused === tail ) {
			event.preventDefault();
			head.focus();
		}
	} );

	// Focus that gets out some other way is brought back.
	const refocus = ( event ) => {
		if (
			document.contains( layer ) &&
			! layer.contains( event.target ) &&
			flyout.contains( event.target )
		) {
			const stop = all( FOCUSABLE, dialog ).find( isShown );

			if ( stop ) {
				stop.focus();
			}
		}
	};

	// Closing the panel under a half-written form asks the same question
	// Cancel does, instead of throwing the form away.
	const guard = ( event ) => {
		const detail = event.detail || {};

		if (
			document.contains( layer ) &&
			detail.element === flyout &&
			! detail.force &&
			typed()
		) {
			event.preventDefault();
			leave();
		}
	};

	document.addEventListener( 'focusin', refocus );
	document.addEventListener( 'wpflyout:closing', guard );
	away.push(
		() => document.removeEventListener( 'focusin', refocus ),
		() => document.removeEventListener( 'wpflyout:closing', guard )
	);

	flyout.classList.add( 'has-prompt' );
	flyout.append( layer );

	if ( 'function' === typeof options.start ) {
		options.start( dialog );
	}

	( first() || cancel ).focus();

	return dialog;
}
