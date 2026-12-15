// SPDX-License-Identifier: AGPL-3.0-only
import { Service } from '@angular/core';

export const CLIENT_ID_STORAGE_KEY = 'kn-client-id';

export function randomId(): string {
  if (typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // randomUUID only exists in secure contexts (HTTPS or localhost).
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

function stored(): string | null {
  try {
    return sessionStorage.getItem(CLIENT_ID_STORAGE_KEY);
  } catch {
    return null;
  }
}

function store(id: string): void {
  try {
    sessionStorage.setItem(CLIENT_ID_STORAGE_KEY, id);
  } catch {
    // Storage blocked: the id then lives as long as the page.
  }
}

/**
 * Random id of this tab, sent as `X-Kanop-Client` so the events of its own changes are skipped.
 * Kept in `sessionStorage` so a reload keeps it; a duplicated tab copies it and renews it when
 * another tab claims it (see `Events`).
 */
@Service()
export class ClientId {
  private current = stored() ?? this.create();

  value(): string {
    return this.current;
  }

  renew(): void {
    this.current = this.create();
  }

  private create(): string {
    const id = randomId();
    store(id);
    return id;
  }
}
