// SPDX-License-Identifier: AGPL-3.0-only
import { inlineCodeHtml, longestPiece } from './inline-code.mjs';

const text = (node) => node.value ?? (node.children ?? []).map(text).join('');
const cellText = (cell) => text(cell).trim();
const NAME_HEADERS = new Set(['Variable', 'Property', 'Propriété']);
const STACKED = 'kn-stacked';
const SHORT_CELL = 'kn-short';
const WIDE_PAIR = 'kn-short-wide';
const LINE_CELL = 'kn-line';
const withStackedClass = (data) => {
	const classes = new Set(`${data?.hProperties?.class ?? ''} ${STACKED}`.trim().split(/\s+/));
	return { ...data, hProperties: { ...data?.hProperties, class: [...classes].join(' ') } };
};
// Label and value (text, code or links) both fit on one line of a phone up to about this many characters together.
const SHORT = 32;
const isShort = (cell, label) => {
	const value = cellText(cell);
	return (cell.children ?? []).every((child) => ['text', 'inlineCode', 'link'].includes(child.type)) && label.length + value.length <= SHORT;
};
// Estimated width of a pair in text characters; a code character and a dash are wider. Over HALF, a pair does not fit
// half a phone line.
const HALF = 24;
const CODE_CHAR = 1.12;
// An empty cell shows a dash.
const DASH = 2;
// "Label: " in English, "Libellé : " in French.
const SEPARATOR = 2.5;
// The padding of a piece of inline code.
const CODE_PADDING = 1.2;
// The 1.25rem gap between columns, in characters.
const GAP = 3;
const charCount = (value) => value.length + (value.match(/\u2014/g)?.length ?? 0) * (DASH - 1);
const valueLength = (cell) =>
	(cell.children ?? []).reduce(
		(sum, child) => sum + (child.type === 'inlineCode' ? charCount(text(child)) * CODE_CHAR + CODE_PADDING : charCount(text(child))),
		0,
	) || DASH;
const pairLength = (cell, label) => Math.ceil(label.length + SEPARATOR + valueLength(cell));
// Pair lengths per column, 0 where the cell is not a short pair; rows missing the cell do not count.
const pairColumns = (body, labels, firstLabelled) =>
	labels.map((label, index) =>
		index >= firstLabelled && label
			? body.map((row) => row.children[index]).filter(Boolean).map((cell) => (isShort(cell, label) ? pairLength(cell, label) : 0))
			: [],
	);
// A column of short pairs only sits on the grid. A column mixing short and long values shows every value after its
// label, at the pairs' size, on a line of its own: deciding per cell made the column change shape and push the next
// columns around from row to row. Making the whole column full-width labels above values instead grew tables by up
// to 518 px.
const columnKind = (lengths) => (!lengths.length || lengths.every((length) => !length) ? 'block' : lengths.every(Boolean) ? 'pair' : 'line');
// The widest column of pairs that fits half a phone line sizes the columns of the whole table, so pairs line up from
// row to row; the widest column when none does. A column too wide for half a line is wide in every row.
const pairLayout = (body, labels, firstLabelled) => {
	const columns = pairColumns(body, labels, firstLabelled);
	const own = columns.map(columnKind);
	// Next to pairs, a column of long values reads the same way, or a row would show two label styles and sizes.
	const kinds = own.some((kind) => kind !== 'block') ? own.map((kind, index) => (kind === 'block' && columns[index].length ? 'line' : kind)) : own;
	const widest = columns.map((lengths, index) => (kinds[index] === 'pair' ? Math.max(...lengths) : 0));
	const fitting = widest.filter((length) => length && length <= HALF);
	return { kinds, widest, column: Math.max(0, ...(fitting.length ? fitting : widest)) };
};
// A wide pair takes its own line on phones, and as many columns as it needs on wider screens.
const shortClass = (length, column) =>
	length > HALF ? { class: `${SHORT_CELL} ${WIDE_PAIR}`, style: `--kn-span: ${Math.ceil((length + GAP) / (column + GAP))}` } : { class: SHORT_CELL };
const kindClass = (kind, pair, column) => (kind === 'pair' ? shortClass(pair, column) : kind === 'line' ? { class: LINE_CELL } : {});
const labelled = (cell, label, kind, pair, column) => ({
	...cell,
	data: { hProperties: { 'data-label': label, ...kindClass(kind, pair, column) } },
});
const withPairWidth = (data, column) => (column ? { ...data, hProperties: { ...data.hProperties, style: `--kn-pair: ${column}` } } : data);
// Some dotted property names are wider than a phone; <wbr> lets them wrap after a dot only, and is not copied.
const breakable = (child, breakAfterDots) =>
	child.type === 'inlineCode' && !child.data
		? { type: 'html', value: inlineCodeHtml(child.value, { breakAfterDots: breakAfterDots && child.value.includes('.'), breakLongWords: true }) }
		: child;
const withBreakableCode = (cell, breakAfterDots = false) => ({
	...cell,
	children: cell.children.map((child) => breakable(child, breakAfterDots)),
});
const startsWithName = (cell) => cell?.children[0]?.type === 'inlineCode';
const longestCode = (cells) =>
	Math.max(0, ...cells.flatMap((cell) => (cell?.children ?? []).filter((child) => child.type === 'inlineCode')).map((child) => longestPiece(child.value)));
// Two columns whose longest unbreakable pieces of code add up to more than this do not fit side by side at 375 px.
const CRAMPED = 28;
const cramped = (body) => longestCode(body.map((row) => row.children[0])) + longestCode(body.map((row) => row.children[1])) > CRAMPED;

/**
 * Tables of three columns or more do not fit a phone side by side: the columns shrank until their code broke every
 * few characters, and the table still scrolled in its frame. They get the `kn-stacked` class, which custom.css
 * shows as one block per row below 50rem, the first cell as the row's title; every later cell gets its column
 * header as a `data-label`, shown above the value since the header row is hidden there. In configuration tables
 * (first header Variable or Property) the description, second, needs no label. Cells whose label and value are short
 * together (`kn-short`: yes, a default, a status code) show both on one line, and several of them share a line: the
 * rights matrix of projects-and-roles was 4,500 px tall at 375 px with one label line and one value line per role.
 * The decision is taken per column, so a column has the same shape on every row: the table's widest column of pairs
 * that fits half a phone line becomes `--kn-pair`, the width of its columns of pairs, so the pairs line up from row
 * to row; a column of wider pairs is `kn-short-wide` and spans `--kn-span` columns. A column mixing short and long
 * values is `kn-line`: label and value on a line of their own in every row, at the size of the pairs; so is a column
 * of long values in a table that has pairs.
 *
 * Two-column tables whose rows all start with names (properties, script calls, error messages, endpoints, tools)
 * ran off a phone the same way, the names alone being wider than half the screen: they are stacked too, and so are
 * two-column tables whose code cannot shrink enough to fit side by side.
 *
 * In every table, long words of inline code (paths, query strings, SNAKE_CASE names) may wrap after their
 * separators, see `inlineCodeHtml`, so cells no longer need to break code at any character.
 */
export const tables = {
	name: 'kanop-tables',
	table(node, ctx) {
		const [header, ...body] = node.children;
		const labels = header.children.map(cellText);
		const wide = labels.length >= 3;
		const names = labels.length === 2 && (body.every((row) => startsWithName(row.children[0])) || cramped(body));
		const stacked = wide || names;
		const firstLabelled = wide && !NAME_HEADERS.has(labels[0]) ? 1 : 2;
		const { kinds, widest, column } = stacked ? pairLayout(body, labels, firstLabelled) : { kinds: [], widest: [], column: 0 };
		const cellOf = (cell, index) => {
			if (index === 0) return withBreakableCode(cell, stacked);
			const code = withBreakableCode(cell);
			return stacked && index >= firstLabelled && labels[index] ? labelled(code, labels[index], kinds[index], widest[index], column) : code;
		};
		const rows = body.map((row) => ({ ...row, children: row.children.map(cellOf) }));
		const data = stacked ? withPairWidth(withStackedClass(node.data), column) : node.data;
		ctx.replaceNode(node, { ...node, data, children: [header, ...rows] });
	},
};
