// SPDX-License-Identifier: AGPL-3.0-only
import { Navigation, Router, UrlTree } from '@angular/router';
import { navigationPaths, redirectInPlace } from './project-navigation';

describe('project navigation', () => {
  const tree = new UrlTree();
  const router = (navigated: boolean, navigation: Partial<Navigation> | null = null): Router =>
    ({ navigated, currentNavigation: () => navigation }) as unknown as Router;

  it('replaces an address opened on a fresh load, so Back never returns to it', () => {
    const command = redirectInPlace(router(false), tree);
    expect(command.redirectTo).toBe(tree);
    expect(command.navigationBehaviorOptions?.replaceUrl).toBe(true);
  });

  it('keeps the page a link inside the app was followed from', () => {
    const command = redirectInPlace(router(true, { extras: {} }), tree);
    expect(command.navigationBehaviorOptions?.replaceUrl).toBe(false);
  });

  it('replaces when the navigation itself asked to', () => {
    const command = redirectInPlace(router(true, { extras: { replaceUrl: true } }), tree);
    expect(command.navigationBehaviorOptions?.replaceUrl).toBe(true);
  });

  it('reads no path outside a navigation', () => {
    expect(navigationPaths(router(true))).toEqual([]);
  });
});
