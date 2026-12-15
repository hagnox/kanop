// SPDX-License-Identifier: AGPL-3.0-only
import { TestBed } from '@angular/core/testing';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';
import { TUI_DATE_FORMAT } from '@taiga-ui/core';
import { provideDateFormat } from './date-format';

describe('provideDateFormat', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideDateFormat()],
    });
  });

  it('follows the active language', () => {
    const format = TestBed.inject(TUI_DATE_FORMAT);
    expect(format()).toEqual({ mode: 'mm/dd/yyyy', separator: '/' });
    TestBed.inject(TranslocoService).setActiveLang('fr');
    expect(format()).toEqual({ mode: 'dd/mm/yyyy', separator: '/' });
  });
});
