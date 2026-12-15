// SPDX-License-Identifier: AGPL-3.0-only
import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { PluralKeyPipe } from './plural-key-pipe';

describe('PluralKeyPipe', () => {
  let lang = 'en';

  function pipe(): PluralKeyPipe {
    TestBed.configureTestingModule({
      providers: [{ provide: TranslocoService, useValue: { getActiveLang: () => lang } }],
    });
    return TestBed.runInInjectionContext(() => new PluralKeyPipe());
  }

  it('picks the singular key for one in English', () => {
    lang = 'en';
    const plural = pipe();
    expect(plural.transform('a.b', 1)).toBe('a.bOne');
    expect(plural.transform('a.b', 0)).toBe('a.bOther');
    expect(plural.transform('a.b', null)).toBe('a.bOther');
  });

  it('uses the French rules where zero is singular', () => {
    lang = 'fr';
    expect(pipe().transform('a.b', 0)).toBe('a.bOne');
  });
});
