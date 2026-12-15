// SPDX-License-Identifier: AGPL-3.0-only
import { TestBed } from '@angular/core/testing';
import { CLIENT_ID_STORAGE_KEY, ClientId, randomId } from './client-id';

describe('ClientId', () => {
  beforeEach(() => sessionStorage.removeItem(CLIENT_ID_STORAGE_KEY));
  afterEach(() => sessionStorage.removeItem(CLIENT_ID_STORAGE_KEY));

  it('creates a random id and keeps it in the session storage of the tab', () => {
    const id = TestBed.inject(ClientId).value();
    expect(id).toMatch(/^[0-9a-f-]{32,36}$/);
    expect(sessionStorage.getItem(CLIENT_ID_STORAGE_KEY)).toBe(id);
  });

  it('reuses the stored id after a reload', () => {
    sessionStorage.setItem(CLIENT_ID_STORAGE_KEY, 'kept');
    expect(TestBed.inject(ClientId).value()).toBe('kept');
  });

  it('renews the id and stores the new one', () => {
    sessionStorage.setItem(CLIENT_ID_STORAGE_KEY, 'copied');
    const clientId = TestBed.inject(ClientId);
    clientId.renew();
    expect(clientId.value()).not.toBe('copied');
    expect(sessionStorage.getItem(CLIENT_ID_STORAGE_KEY)).toBe(clientId.value());
  });

  it('still works when the storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    expect(TestBed.inject(ClientId).value()).toBeTruthy();
    vi.restoreAllMocks();
  });

  it('falls back to random bytes outside a secure context', () => {
    const own = Object.getOwnPropertyDescriptor(crypto, 'randomUUID');
    Object.defineProperty(crypto, 'randomUUID', { configurable: true, value: undefined });
    try {
      expect(randomId()).toMatch(/^[0-9a-f]{32}$/);
    } finally {
      if (own) {
        Object.defineProperty(crypto, 'randomUUID', own);
      } else {
        delete (crypto as { randomUUID?: unknown }).randomUUID;
      }
    }
    expect(typeof crypto.randomUUID).toBe('function');
  });
});
