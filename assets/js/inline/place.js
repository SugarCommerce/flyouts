/**
 * Where the page is scrolled to, kept still while a form in it is drawn
 * again and brought back to the form's top when another of its tabs is
 * chosen.
 */

/**
 * What scrolls an element: the nearest pane round it that does, or the page.
 *
 * @param {Element} element The element.
 * @return {Element} The scroller.
 */
export function scrollerOf( element ) {
	const { defaultView: view, documentElement } = element.ownerDocument;

	for ( let at = element.parentElement; at; at = at.parentElement ) {
		if (
			/auto|scroll/.test( view.getComputedStyle( at ).overflowY ) &&
			at.scrollHeight > at.clientHeight
		) {
			return at;
		}
	}

	return documentElement;
}

/**
 * Start a form from its top, when that has been scrolled past. Another tab
 * would otherwise be shown from as far down as the last was read to.
 *
 * @param {Element} form The form.
 */
export function toStart( form ) {
	const scroller = scrollerOf( form );
	const page = scroller === form.ownerDocument.documentElement;
	const top = page
		? parseFloat(
				form.ownerDocument.defaultView.getComputedStyle( scroller )
					.paddingTop
			) || 0
		: scroller.getBoundingClientRect().top;
	const past = top - form.getBoundingClientRect().top;

	if ( past > 0 ) {
		scroller.scrollTop -= past;
	}
}

/**
 * Keep an element as tall as it is while what is in it is put in again: a
 * page that got shorter, if only for a moment, is scrolled back up.
 *
 * @param {Element}  element The element.
 * @param {Function} work    Puts it in.
 */
export function keepingHeight( element, work ) {
	const was = element.style.minHeight;

	element.style.minHeight = `${ element.offsetHeight }px`;

	try {
		work();
	} finally {
		element.style.minHeight = was;
	}
}
