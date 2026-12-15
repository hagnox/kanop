// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { DocContainer } from '../../../../core/docs/doc-container';
import { ProjectContext } from '../../../../core/project/project-context';
import { DocPageToReview } from '../../../../model/doc';
import { ProjectRole } from '../../../../model/project';
import { DocReviewsStore } from '../doc-reviews-store';
import { DocTreeStore } from '../doc-tree-store';
import { docReview, docsProject } from '../testing';
import { DocsReviews } from './docs-reviews';

const REVIEWS = '/api/v1/projects/5/docs/reviews';

function toReview(
  pageId: number,
  title: string,
  repositoryWebUrl: string | null = 'https://github.com/acme/kanop',
): DocPageToReview {
  return {
    pageId,
    uid: pageId,
    reference: `KAN-D${pageId}`,
    title,
    repositoryId: 41,
    repositoryPath: 'acme/kanop',
    repositoryWebUrl,
    reviews: [docReview()],
  };
}

describe('DocsReviews', () => {
  let fixture: ComponentFixture<DocsReviews>;
  let http: HttpTestingController;
  const notify = vi.fn((_text: unknown, _options: unknown) => of(undefined));
  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  async function create(roles: ProjectRole[], pages: DocPageToReview[], appOn = true) {
    TestBed.configureTestingModule({
      imports: [
        DocsReviews,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideTaiga(),
        DocReviewsStore,
        { provide: DocTreeStore, useValue: { projectId: () => 5 } },
        { provide: DocContainer, useValue: { codeLinks: () => appOn } },
        { provide: TuiNotificationService, useValue: { open: notify } },
      ],
    });
    TestBed.inject(ProjectContext).project.set(docsProject({ myRoles: roles }));
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DocsReviews);
    fixture.detectChanges();
    http.expectOne(REVIEWS).flush(pages);
    await fixture.whenStable();
  }

  afterEach(() => http.verify());

  it('lists the pages to review with their merged requests; marking one takes it out', async () => {
    await create(['TEAM_MEMBER'], [toReview(2, 'Signing'), toReview(3, 'Sessions')]);
    expect(el('kn-docs-reviews-row-2')?.textContent).toContain('KAN-D2');
    expect(el('kn-docs-reviews-row-2')?.textContent).toContain('#128 Rotate the signing keys');

    el('kn-docs-reviews-mark-button-2')!.click();
    const request = http.expectOne('/api/v1/projects/5/docs/pages/2/reviewed');
    expect(request.request.method).toBe('POST');
    request.flush({});
    await fixture.whenStable();
    expect(el('kn-docs-reviews-row-2')).toBeNull();
    expect(el('kn-docs-reviews-row-3')).not.toBeNull();
  });

  it('links the repository to the forge when its address is known', async () => {
    await create(['TEAM_MEMBER'], [toReview(2, 'Signing'), toReview(3, 'Sessions', null)]);
    const rows = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
      '[data-testid="kn-docs-reviews-repository"]',
    );
    const link = rows[0].querySelector<HTMLAnchorElement>(
      '[data-testid="kn-docs-reviews-repository-link"]',
    );
    expect(link?.href).toBe('https://github.com/acme/kanop');
    expect(link?.textContent?.trim()).toBe('acme/kanop');
    expect(rows[1].querySelector('a')).toBeNull();
    expect(rows[1].textContent).toContain('acme/kanop');
  });

  it('reads the list again when opened after the layout read it', async () => {
    await create(['TEAM_MEMBER'], [toReview(2, 'Signing')]);
    TestBed.createComponent(DocsReviews);
    http.expectOne(REVIEWS).flush([]);
    expect(TestBed.inject(DocReviewsStore).count()).toBe(0);
  });

  it('reads the list even with the code links app off, as an old link may open it', async () => {
    await create(['TEAM_MEMBER'], [toReview(2, 'Signing')], false);
    expect(el('kn-docs-reviews-loading')).toBeNull();
    expect(el('kn-docs-reviews-row-2')).not.toBeNull();
  });

  it('keeps a page whose marking failed and says so', async () => {
    await create(['TEAM_MEMBER'], [toReview(2, 'Signing')]);
    el('kn-docs-reviews-mark-button-2')!.click();
    http
      .expectOne('/api/v1/projects/5/docs/pages/2/reviewed')
      .flush({ code: 'FORBIDDEN' }, { status: 403, statusText: 'Forbidden' });
    await fixture.whenStable();
    expect(el('kn-docs-reviews-row-2')).not.toBeNull();
    expect(notify).toHaveBeenCalled();
  });

  it('shows a stakeholder the list without the action', async () => {
    await create(['STAKEHOLDER'], [toReview(2, 'Signing')]);
    expect(el('kn-docs-reviews-row-2')).not.toBeNull();
    expect(el('kn-docs-reviews-mark-button-2')).toBeNull();
  });

  it('says when no page is to review', async () => {
    await create(['TEAM_MEMBER'], []);
    expect(el('kn-docs-reviews-empty')).not.toBeNull();
    expect(el('kn-docs-reviews-back-link')?.getAttribute('href')).toBe('/');
  });
});
