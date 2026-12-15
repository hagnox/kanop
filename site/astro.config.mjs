// SPDX-License-Identifier: AGPL-3.0-only
// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import { satteri } from '@astrojs/markdown-satteri';
import { inlineCode } from './plugins/inline-code.mjs';
import { mcpTools } from './plugins/mcp-tools.mjs';
import { themeScreenshots } from './plugins/theme-screenshots.mjs';
import { tables } from './plugins/tables.mjs';
import { baseLinks } from './plugins/base-links.mjs';

// Path the site is built under: `/` for the latest release, `/0.17/` for an older one, `/next/` for main
// (scripts/site-versions.sh). Only the root version is indexed by search engines.
const base = process.env.KANOP_SITE_BASE ?? '/';

// https://astro.build/config
export default defineConfig({
	site: 'https://kanop.hagnox.co',
	base,
	// English pages live under en/ like the French ones under fr/, so the root has no page.
	redirects: { '/': `${base.replace(/\/$/, '')}/en/` },
	markdown: { processor: satteri({ mdastPlugins: [themeScreenshots, mcpTools, tables, inlineCode, baseLinks(base)] }) },
	integrations: [
		starlight({
			title: 'Kanop',
			logo: { light: './src/assets/kanop-mark-light.svg', dark: './src/assets/kanop-mark-dark.svg' },
			description: 'Agile project management platform powered by AI: Scrum and Kanban, a built-in assistant, an MCP server for AI clients, a REST API and single sign-on.',
			defaultLocale: 'en',
			locales: {
				en: { label: 'English', lang: 'en' },
				fr: { label: 'Français', lang: 'fr' },
			},
			head: base === '/' ? [] : [{ tag: 'meta', attrs: { name: 'robots', content: 'noindex' } }],
			customCss: ['./src/styles/custom.css'],
			components: {
				Header: './src/components/Header.astro',
				Hero: './src/components/Hero.astro',
				Sidebar: './src/components/Sidebar.astro',
			},
			expressiveCode: {
				themes: ['starlight-dark'],
				styleOverrides: {
					borderColor: 'var(--kn-code-border)',
					codeBackground: 'var(--kn-code-bg)',
					frames: { editorTabBarBackground: 'var(--kn-code-bg)', terminalTitlebarBackground: 'var(--kn-code-bg)', terminalBackground: 'var(--kn-code-bg)', editorBackground: 'var(--kn-code-bg)', frameBoxShadowCssValue: 'none' },
				},
			},
			sidebar: [
				{ label: 'Getting started', translations: { fr: 'Démarrage' }, slug: 'getting-started' },
				{
					label: 'User guide',
					translations: { fr: 'Guide utilisateur' },
					items: [
						{ slug: 'user-guide/projects-and-roles' },
						{ slug: 'user-guide/portfolios' },
						{ slug: 'user-guide/backlog' },
						{ slug: 'user-guide/features' },
						{ slug: 'user-guide/details' },
						{ slug: 'user-guide/story-templates' },
						{ slug: 'user-guide/tags' },
						{ slug: 'user-guide/actors' },
						{ slug: 'user-guide/planning' },
						{ slug: 'user-guide/print-cards' },
						{ slug: 'user-guide/release-notes' },
						{ slug: 'user-guide/board' },
						{ slug: 'user-guide/kanban' },
						{ slug: 'user-guide/my-tasks' },
						{ slug: 'user-guide/charts' },
						{ slug: 'user-guide/comments' },
						{ slug: 'user-guide/attachments' },
						{ slug: 'user-guide/notifications' },
						{ slug: 'user-guide/live-updates' },
						{ slug: 'user-guide/repositories' },
						{
							label: 'Documentation pages',
							translations: { fr: 'Pages de documentation' },
							items: [
								{ slug: 'user-guide/docs' },
								{ slug: 'user-guide/docs/writing' },
								{ slug: 'user-guide/docs/diagrams' },
								{ slug: 'user-guide/docs/drawio' },
								{ slug: 'user-guide/docs/code-links' },
								{ slug: 'user-guide/docs/history' },
								{ slug: 'user-guide/docs/attachments' },
								{ slug: 'user-guide/docs/spaces' },
							],
						},
						{ slug: 'user-guide/assistant' },
						{ slug: 'user-guide/apps' },
						{ slug: 'user-guide/account' },
					],
				},
				{
					label: 'Use cases',
					translations: { fr: "Cas d'usage" },
					items: [
						{ slug: 'use-cases' },
						{ slug: 'use-cases/scrum-team' },
						{ slug: 'use-cases/release-planning' },
						{ slug: 'use-cases/stakeholders' },
						{ slug: 'use-cases/ci-cd' },
						{ slug: 'use-cases/mcp-assistant' },
						{ slug: 'use-cases/enterprise-sso' },
						{ slug: 'use-cases/outbound-hooks' },
						{ slug: 'use-cases/github-webhook' },
						{ slug: 'use-cases/entitlement-reconciliation' },
					],
				},
				{
					label: 'Administration',
					translations: { fr: 'Administration' },
					items: [
						{ slug: 'administration/production-checklist' },
						{ slug: 'administration/configuration' },
						{ slug: 'administration/deployment' },
						{ slug: 'administration/existing-postgresql' },
						{ slug: 'administration/operations' },
						{ slug: 'administration/sso' },
						{ slug: 'administration/mail' },
						{ slug: 'administration/forges' },
						{ slug: 'administration/drawio' },
						{ slug: 'administration/tokens' },
						{ slug: 'administration/access' },
						{ slug: 'administration/users' },
						{ slug: 'administration/branding' },
						{ slug: 'administration/editions', label: 'Licence', translations: { fr: 'Licence' } },
						{ slug: 'administration/audit-log' },
						{ slug: 'administration/provisioning' },
						{ slug: 'administration/assistant' },
						{ slug: 'administration/upgrade-notes' },
					],
				},
				{
					label: 'API & MCP',
					translations: { fr: 'API et MCP' },
					items: [
						{ slug: 'api/rest' },
						{ slug: 'api/mcp' },
						{ slug: 'api/cli' },
						{ slug: 'api/forges-and-apps' },
					],
				},
				{
					label: 'Integrations',
					translations: { fr: 'Intégrations' },
					items: [
						{ slug: 'integrations' },
						{ slug: 'integrations/rest-recipes' },
						{ slug: 'integrations/mcp-workflows' },
						{ slug: 'integrations/identity-providers' },
						{ slug: 'integrations/scripting' },
					],
				},
				{ label: 'Contributing', translations: { fr: 'Contribuer' }, slug: 'contributing' },
			],
		}),
	],
});
