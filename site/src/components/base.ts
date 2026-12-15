// SPDX-License-Identifier: AGPL-3.0-only
/** Puts the base the site is built under (`/0.17/`, `/next/`, or none at the root) in front of a site path. */
export const withBase = (path: string) =>
	path.startsWith('/') ? import.meta.env.BASE_URL.replace(/\/$/, '') + path : path;
