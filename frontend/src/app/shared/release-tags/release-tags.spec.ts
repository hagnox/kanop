// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { releaseTag } from '../../core/scm/testing';
import { ReleaseTags } from './release-tags';

describe('ReleaseTags', () => {
  let fixture: ComponentFixture<ReleaseTags>;
  let http: HttpTestingController;
  const url = '/api/v1/projects/5/scm/release-tags?releaseId=3';
  const query = <T extends HTMLElement = HTMLElement>(testid: string): T | null =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testid}"]`);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        ReleaseTags,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideTaiga()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ReleaseTags);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('releaseId', 3);
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  it('lists the tags of the release with a link to the forge, never a non-http one', async () => {
    expect(query('kn-release-tags-loading')).toBeTruthy();
    http.expectOne(url).flush([
      releaseTag({
        id: 1,
        name: 'v1.2.0',
        url: 'https://github.com/acme/kanop/releases/tag/v1.2.0',
      }),
      releaseTag({
        id: 2,
        name: 'v1.2.0',
        url: 'javascript:alert(1)',
        repositoryPath: 'acme/web',
      }),
    ]);
    await fixture.whenStable();
    const link = query<HTMLAnchorElement>('kn-release-tag-1-name')!;
    expect(link.tagName).toBe('A');
    expect(link.href).toBe('https://github.com/acme/kanop/releases/tag/v1.2.0');
    expect(link.rel).toBe('noopener noreferrer');
    expect(query('kn-release-tag-2-name')!.tagName).toBe('SPAN');
    expect(query('kn-release-tag-2-repository')!.textContent).toContain('acme/web');
    expect(fixture.nativeElement.textContent).toContain('a1b2c3d');
  });

  it('says when no tag is linked, and offers a retry after a failure', async () => {
    http.expectOne(url).flush(null, { status: 500, statusText: 'x' });
    await fixture.whenStable();
    query('kn-release-tags-retry')!.click();
    http.expectOne(url).flush([]);
    await fixture.whenStable();
    expect(query('kn-release-tags-empty')!.textContent).toContain('releaseTags.empty');
  });
});
