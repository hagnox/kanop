// SPDX-License-Identifier: AGPL-3.0-only
import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { LocalizedNumberPipe } from './localized-number-pipe';

describe('LocalizedNumberPipe', () => {
  let lang = 'en';

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        LocalizedNumberPipe,
        { provide: TranslocoService, useValue: { getActiveLang: () => lang } },
      ],
    });
  });

  it('follows the active language, including a switch', () => {
    const pipe = TestBed.inject(LocalizedNumberPipe);

    lang = 'en';
    expect(pipe.transform(1038.5)).toBe('1,038.5');
    lang = 'fr';
    expect(pipe.transform(1038.5)).toBe('1 038,5');
  });

  it('keeps at most two decimals and renders nothing for a missing value', () => {
    lang = 'en';
    const pipe = TestBed.inject(LocalizedNumberPipe);

    expect(pipe.transform(0.125)).toBe('0.13');
    expect(pipe.transform(null)).toBe('');
    expect(pipe.transform(undefined)).toBe('');
  });
});
