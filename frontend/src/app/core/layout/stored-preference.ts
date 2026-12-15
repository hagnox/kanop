// SPDX-License-Identifier: AGPL-3.0-only
import { WritableSignal, effect, signal } from '@angular/core';
import { instanceKey } from '../instance-key';

/**
 * A per-viewer view preference remembered in the browser (a convenience only: storage may be
 * blocked or empty, the fallback is used then and the value lasts for the page). `parse` returns
 * null for a missing or unknown stored text. Call it in an injection context.
 */
export function storedPreference<T>(
  key: string,
  parse: (raw: string | null) => T | null,
  fallback: T,
): WritableSignal<T> {
  const value = signal(read(key, parse) ?? fallback);
  effect(() => {
    const current = String(value());
    try {
      localStorage.setItem(instanceKey(key), current);
    } catch {
      // Storage unavailable (private window, blocked site data).
    }
  });
  return value;
}

function read<T>(key: string, parse: (raw: string | null) => T | null): T | null {
  try {
    return parse(localStorage.getItem(instanceKey(key)));
  } catch {
    return null;
  }
}

/** A stored on / off preference ("true" / "false"). */
export function storedFlag(key: string, fallback: boolean): WritableSignal<boolean> {
  return storedPreference(
    key,
    (raw) => (raw === 'true' ? true : raw === 'false' ? false : null),
    fallback,
  );
}
