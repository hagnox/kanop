// SPDX-License-Identifier: AGPL-3.0-only
const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const SEGMENT = /[^.,()]+/g;
const hyphenatedSegment = (segment) => segment.length > 1 && segment.includes('-');
const span = (segment) => `<span class="kn-hyphenated">${segment}</span>`;
const protectHyphens = (text) =>
	text.replace(SEGMENT, (segment) => (hyphenatedSegment(segment) ? span(segment) : segment));
// URLs and paths keep wrapping at their hyphens: they are often wider than a phone and have no other break.
const protect = (word) => (word.includes('/') ? word : protectHyphens(word));
// Long words in table cells (paths, query strings, SNAKE_CASE names) get a break after each separator instead, so
// their hyphenated pieces can stay whole too. Short words are left whole.
const LONG_WORD = 20;
const AFTER_SEPARATOR = /(?<=[/?|_]|&amp;)/;
const LONE_SEPARATOR = /^([/?|_]|&amp;)$/;
const SEPARATOR = /(?<=[/?|_&])/;
const piecesOf = (word) => (word.length <= LONG_WORD ? [word] : word.split(SEPARATOR));
/** Length of the longest piece of `value` that `breakLongWords` keeps on one line. */
export const longestPiece = (value) =>
	Math.max(0, ...value.split(/\s+/).flatMap(piecesOf).map((piece) => piece.length));
const breakableWord = (word) => {
	if (word.length <= LONG_WORD) return protectHyphens(word);
	const pieces = word.split(AFTER_SEPARATOR);
	if (pieces.length > 1 && LONE_SEPARATOR.test(pieces[0])) pieces.splice(0, 2, pieces[0] + pieces[1]);
	return pieces.map(protectHyphens).join('<wbr>');
};

/**
 * Browsers may wrap a line after any hyphen, which cut `--kanop.push.enabled=false` between its two dashes and
 * `__Host-XSRF-TOKEN` after `__Host-`. Each hyphenated piece of a word, up to a dot, comma or parenthesis, goes
 * into a `kn-hyphenated` span that custom.css keeps on one line. The code still wraps at spaces (and after dots
 * with `breakAfterDots`, and after the separators of long words with `breakLongWords`). Spans and `<wbr>` are not
 * copied with the text.
 */
export const inlineCodeHtml = (value, { breakAfterDots = false, breakLongWords = false } = {}) => {
	let html = escape(value)
		.split(/(\s+)/)
		.map(breakLongWords ? breakableWord : protect)
		.join('');
	if (breakAfterDots) html = html.replace(/\./g, '.<wbr>');
	return `<code>${html}</code>`;
};

const needsProtection = (value) =>
	value.split(/\s+/).some((word) => !word.includes('/') && (word.match(SEGMENT) ?? []).some(hyphenatedSegment));

export const inlineCode = {
	name: 'kanop-inline-code',
	inlineCode(node, ctx) {
		if (node.data || !needsProtection(node.value)) return;
		ctx.replaceNode(node, { type: 'html', value: inlineCodeHtml(node.value) });
	},
};
