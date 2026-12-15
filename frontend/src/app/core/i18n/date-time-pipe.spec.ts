// SPDX-License-Identifier: AGPL-3.0-only
import { TestBed } from '@angular/core/testing';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';
import { DateTimePipe } from './date-time-pipe';
import { formatDate, formatDateTime, formatRelative, formatShortDate } from './date-time';

describe('DateTimePipe', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [DateTimePipe],
    });
  });

  it('formats in the active language and follows switches', () => {
    const pipe = TestBed.inject(DateTimePipe);
    const iso = '2026-11-08T10:00:00Z';
    expect(pipe.transform(iso)).toBe(formatDateTime(iso, 'en'));
    TestBed.inject(TranslocoService).setActiveLang('fr');
    expect(pipe.transform(iso)).toBe(formatDateTime(iso, 'fr'));
  });

  it('gives the short date alone with the short style', () => {
    const pipe = TestBed.inject(DateTimePipe);
    const iso = '2026-11-08T10:00:00Z';
    expect(pipe.transform(iso, 'short')).toBe(formatShortDate(iso, 'en'));
    expect(pipe.transform(iso)).toBe(formatDateTime(iso, 'en'));
  });

  it('gives the date with the month spelled out with the date style', () => {
    const pipe = TestBed.inject(DateTimePipe);
    const iso = '2026-11-08T10:00:00Z';
    expect(pipe.transform(iso, 'date')).toBe(formatDate(iso, 'en'));
    expect(pipe.transform(iso, 'date')).toBe('Nov 8, 2026');
  });

  it('gives the relative date with the relative style', () => {
    const pipe = TestBed.inject(DateTimePipe);
    const iso = new Date(Date.now() - 2 * 3600 * 1000).toISOString();
    expect(pipe.transform(iso, 'relative')).toBe(formatRelative(iso, 'en', Date.now()));
    expect(pipe.transform(iso, 'relative')).toContain('2 hours ago');
  });

  it('renders nothing for a missing value', () => {
    expect(TestBed.inject(DateTimePipe).transform(null)).toBe('');
  });
});
