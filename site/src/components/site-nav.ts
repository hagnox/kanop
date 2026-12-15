// SPDX-License-Identifier: AGPL-3.0-only
import { withBase } from './base';

export interface SiteTab {
	label: string;
	href: string;
	current: boolean;
}

type Locale = 'en' | 'fr';

const LABELS: Record<Locale, { docs: string; guide: string; api: string; mcp: string; start: string; nav: string }> = {
	en: { docs: 'Documentation', guide: 'Guide', api: 'API', mcp: 'MCP', start: 'Start', nav: 'Sections' },
	fr: { docs: 'Documentation', guide: 'Guide', api: 'API', mcp: 'MCP', start: 'Démarrer', nav: 'Rubriques' },
};

function section(pageId: string): 'home' | 'guide' | 'api' | 'mcp' | 'docs' {
	if (pageId === '' || pageId === 'index') return 'home';
	if (pageId.startsWith('user-guide/')) return 'guide';
	if (pageId === 'api/mcp' || pageId === 'integrations/mcp-workflows') return 'mcp';
	if (pageId.startsWith('api/')) return 'api';
	return 'docs';
}

/** Header tabs of the site, with the one that holds the current page marked. */
export function siteNav(locale: string | undefined, routeId: string) {
	const lang: Locale = locale === 'fr' ? 'fr' : 'en';
	const pageId = routeId.replace(/^(en|fr)(\/|$)/, '').replace(/\/$/, '');
	const current = section(pageId);
	const l = LABELS[lang];
	const tab = (key: typeof current, label: string, path: string): SiteTab => ({
		label,
		href: withBase(`/${lang}/${path}/`),
		current: current === key,
	});
	return {
		label: l.nav,
		tabs: [
			tab('docs', l.docs, 'getting-started'),
			tab('guide', l.guide, 'user-guide/projects-and-roles'),
			tab('api', l.api, 'api/rest'),
			tab('mcp', l.mcp, 'api/mcp'),
		],
		start: { label: l.start, href: withBase(`/${lang}/getting-started/`) },
	};
}
