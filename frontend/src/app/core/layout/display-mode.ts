// SPDX-License-Identifier: AGPL-3.0-only
import { WritableSignal } from '@angular/core';
import { storedPreference } from './stored-preference';

export const DISPLAY_MODES = ['list', 'small', 'grid'] as const;
export type DisplayMode = (typeof DISPLAY_MODES)[number];

const PREFIX = 'kn-display-mode-';

/** Icons of the keyboard move buttons: a list runs top to bottom, a grid of notes sideways. */
export function moveIcons(mode: DisplayMode): { before: string; after: string } {
  return mode === 'list'
    ? { before: '@tui.chevron-up', after: '@tui.chevron-down' }
    : { before: '@tui.chevron-left', after: '@tui.chevron-right' };
}

/**
 * Display mode of a window, remembered per view in the browser (the default is used when storage
 * is blocked). Call it in an injection context.
 */
export function storedDisplayMode(
  view: string,
  modes: readonly DisplayMode[],
  fallback: DisplayMode,
): WritableSignal<DisplayMode> {
  return storedPreference(
    PREFIX + view,
    (raw) => modes.find((mode) => mode === raw) ?? null,
    fallback,
  );
}
