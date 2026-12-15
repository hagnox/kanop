// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { Router, TitleStrategy, provideRouter } from '@angular/router';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';
import { brandingSettings } from '../admin/testing';
import { Branding, DEFAULT_BRANDING } from '../branding/branding';
import { TranslatedTitleStrategy } from './translated-title-strategy';

@Component({ template: '' })
class Page {}

describe('TranslatedTitleStrategy', () => {
  let strategy: TranslatedTitleStrategy;
  let title: Title;
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: {
            en: { titles: { projects: 'Projects', settings: 'Settings', tags: 'Tags' } },
            fr: { titles: { projects: 'Projets', settings: 'Paramètres', tags: 'Tags' } },
          },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideRouter([
          { path: 'projects', title: 'titles.projects', component: Page },
          { path: 'plain', component: Page },
          {
            path: 'settings',
            title: 'titles.settings',
            component: Page,
            data: { titleSuffix: 'titles.settings' },
            children: [{ path: 'tags', title: 'titles.tags', component: Page }],
          },
        ]),
        { provide: TitleStrategy, useExisting: TranslatedTitleStrategy },
      ],
    });
    strategy = TestBed.inject(TranslatedTitleStrategy);
    title = TestBed.inject(Title);
    router = TestBed.inject(Router);
  });

  it('translates the route title and appends the application name', async () => {
    await router.navigateByUrl('/projects');
    await vi.waitFor(() => expect(title.getTitle()).toBe('Projects · Kanop'));
  });

  it('adds the suffix of a section after the title of its page', async () => {
    await router.navigateByUrl('/settings/tags');
    await vi.waitFor(() => expect(title.getTitle()).toBe('Tags · Settings · Kanop'));
    TestBed.inject(TranslocoService).setActiveLang('fr');
    await vi.waitFor(() => expect(title.getTitle()).toBe('Tags · Paramètres · Kanop'));
  });

  it('follows a language change', async () => {
    await router.navigateByUrl('/projects');
    TestBed.inject(TranslocoService).setActiveLang('fr');
    await vi.waitFor(() => expect(title.getTitle()).toBe('Projets · Kanop'));
  });

  it('shows only the application name for a route without title', async () => {
    await router.navigateByUrl('/plain');
    await vi.waitFor(() => expect(title.getTitle()).toBe('Kanop'));
  });

  it('keeps the detail when the route has no title', async () => {
    await router.navigateByUrl('/plain');
    strategy.detail.set('KAN');
    await vi.waitFor(() => expect(title.getTitle()).toBe('KAN · Kanop'));
  });

  it('ends with the organisation product name, and Kanop again after a reset', async () => {
    const branding = TestBed.inject(Branding);
    await router.navigateByUrl('/projects');
    branding.set(brandingSettings({ productName: 'Acme' }));
    await vi.waitFor(() => expect(title.getTitle()).toBe('Projects · Acme'));
    branding.set(DEFAULT_BRANDING);
    await vi.waitFor(() => expect(title.getTitle()).toBe('Projects · Kanop'));
  });

  it('inserts a page detail between the route title and the application name', async () => {
    await router.navigateByUrl('/projects');
    strategy.detail.set('KAN');
    await vi.waitFor(() => expect(title.getTitle()).toBe('Projects · KAN · Kanop'));
    strategy.detail.set(null);
    await vi.waitFor(() => expect(title.getTitle()).toBe('Projects · Kanop'));
  });
});
