// SPDX-License-Identifier: AGPL-3.0-only
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCREENSHOT = /\/assets\/screenshots\/[^/]+\/light\/[^/]+\.png$/;

/**
 * Shows each screenshot of a page in the reader's theme. `![alt](…/en/light/board.png)` is rendered as the light
 * image and its `…/en/dark/board.png` sibling, each in a span hidden by Starlight's `dark:sl-hidden` /
 * `light:sl-hidden` classes: the `data-theme` attribute those classes follow is set from the theme picker and from
 * the system preference in auto mode, so the image changes with the theme without a reload. The class sits on a
 * span because a class on the image itself is also written out as a literal `className` attribute by Astro's
 * Markdown image pass. A screenshot without its dark sibling fails the build.
 */
export const themeScreenshots = {
	name: 'kanop-theme-screenshots',
	image(node, ctx) {
		if (!ctx.fileURL || !SCREENSHOT.test(node.url)) return;
		const dark = node.url.replace(/\/light\/([^/]+)$/, '/dark/$1');
		const page = fileURLToPath(ctx.fileURL);
		if (!existsSync(resolve(dirname(page), decodeURI(dark)))) {
			throw new Error(`${page}: ${node.url} has no dark variant ${dark}`);
		}
		const shown = (hiddenIn, url) => ({
			type: 'emphasis',
			data: { hName: 'span', hProperties: { class: `${hiddenIn}:sl-hidden` } },
			children: [{ type: 'image', url, alt: node.alt, title: node.title }],
		});
		ctx.replaceNode(node, [shown('dark', node.url), shown('light', dark)]);
	},
};
