// SPDX-License-Identifier: AGPL-3.0-only
import { TestBed } from '@angular/core/testing';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';
import { ColumnNamePipe, columnDisplayName } from './column-name-pipe';

describe('ColumnNamePipe', () => {
  let pipe: ColumnNamePipe;
  let transloco: TranslocoService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: {
            en: { board: { state: { TODO: 'To do', IN_PROGRESS: 'In progress', DONE: 'Done' } } },
            fr: { board: { state: { TODO: 'À faire', IN_PROGRESS: 'En cours', DONE: 'Terminé' } } },
          },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
    });
    transloco = TestBed.inject(TranslocoService);
    pipe = TestBed.runInInjectionContext(() => new ColumnNamePipe());
  });

  it('translates the seeded default names', () => {
    transloco.setActiveLang('fr');
    expect(pipe.transform('To do')).toBe('À faire');
    expect(pipe.transform('In progress')).toBe('En cours');
    expect(pipe.transform('Done')).toBe('Terminé');
  });

  it('keeps names the user chose', () => {
    transloco.setActiveLang('fr');
    expect(pipe.transform('Code review')).toBe('Code review');
  });

  it('keeps the english names in english', () => {
    expect(pipe.transform('In progress')).toBe('In progress');
  });

  it('names columns in code through the same rule', () => {
    transloco.setActiveLang('fr');
    expect(columnDisplayName(transloco, 'To do')).toBe('À faire');
    expect(columnDisplayName(transloco, 'Code review')).toBe('Code review');
  });
});
