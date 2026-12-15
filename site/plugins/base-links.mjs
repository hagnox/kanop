// SPDX-License-Identifier: AGPL-3.0-only
const SITE_PATH = /^\/(en|fr)(\/|$|#)/;

/**
 * Pages link to each other with root paths such as `/en/api/rest/`. Astro adds the build's base to the links it
 * writes itself, not to Markdown links, so a site built under `/0.17/` or `/next/` would send readers back to the
 * root version. This plugin puts the base in front of those links.
 */
export const baseLinks = (base) => {
	const prefix = base.replace(/\/$/, '');
	const rewrite = (node, ctx) => {
		if (SITE_PATH.test(node.url)) ctx.replaceNode(node, { ...node, url: prefix + node.url });
	};
	return { name: 'kanop-base-links', link: rewrite, definition: rewrite };
};
