// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { EMPTY, Observable, of } from 'rxjs';
import { DiscardGuard } from '../../../../../core/discard-guard';
import { DocPageCodeLink } from '../../../../../model/doc';
import { DocReviewsStore } from '../../doc-reviews-store';
import { DocTreeStore } from '../../doc-tree-store';
import { docCodeLink, docReview } from '../../testing';
import { DocPageCodeLinkPanel } from './doc-page-code-link';

const LINK = '/api/v1/projects/5/docs/pages/2/code-link';

describe('DocPageCodeLinkPanel', () => {
  let fixture: ComponentFixture<DocPageCodeLinkPanel>;
  let http: HttpTestingController;
  let dialogAnswer: DocPageCodeLink | null;
  const open = vi.fn((_component: unknown, _options: unknown): Observable<unknown> =>
    of(dialogAnswer),
  );
  const notify = vi.fn((_text: unknown, _options: unknown) => of(undefined));
  const reviews = { load: vi.fn(), reviewed: vi.fn() };
  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  beforeEach(() => {
    open.mockClear();
    notify.mockClear();
    reviews.load.mockClear();
    reviews.reviewed.mockClear();
    TestBed.configureTestingModule({
      imports: [
        DocPageCodeLinkPanel,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        { provide: DocTreeStore, useValue: { projectId: () => 5 } },
        { provide: DocReviewsStore, useValue: reviews },
        { provide: TuiDialogService, useValue: { open } },
        { provide: TuiNotificationService, useValue: { open: notify } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function create(link: DocPageCodeLink, { writable = true, editable = false } = {}) {
    fixture = TestBed.createComponent(DocPageCodeLinkPanel);
    fixture.componentRef.setInput('pageId', 2);
    fixture.componentRef.setInput('writable', writable);
    fixture.componentRef.setInput('editable', editable);
    fixture.detectChanges();
    http.expectOne(LINK).flush(link);
    await fixture.whenStable();
  }

  it('shows the repository and paths of a linked page, and nothing of an unlinked one', async () => {
    await create(docCodeLink());
    expect(el('kn-doc-code-link-repository')?.getAttribute('href')).toBe(
      'https://forge.example/acme/kanop',
    );
    expect(el('kn-doc-code-link-path')?.textContent).toBe('src/auth/**');
    expect(el('kn-doc-code-review')).toBeNull();
    expect(el('kn-doc-code-link-edit-button')).toBeNull();

    fixture.componentRef.setInput('pageId', 3);
    fixture.detectChanges();
    http
      .expectOne('/api/v1/projects/5/docs/pages/3/code-link')
      .flush(docCodeLink([], { pageId: 3, repositoryId: null, paths: [] }));
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent?.trim()).toBe('');
  });

  it('marks a page to review reviewed and hands the new state to the page', async () => {
    await create(docCodeLink([docReview()]));
    expect(el('kn-doc-code-review')?.textContent).toContain('#128 Rotate the signing keys');
    expect(fixture.componentInstance.link()?.toReview).toBe(true);

    el('kn-doc-code-review-mark-button')!.click();
    const request = http.expectOne(`/api/v1/projects/5/docs/pages/2/reviewed`);
    expect(request.request.method).toBe('POST');
    request.flush(docCodeLink());
    await fixture.whenStable();
    expect(el('kn-doc-code-review')).toBeNull();
    expect(fixture.componentInstance.link()?.toReview).toBe(false);
    expect(reviews.reviewed).toHaveBeenCalledWith(2);
  });

  it('shows up to four paths on the line, past that three and a chip for the rest', async () => {
    const paths = (count: number) => Array.from({ length: count }, (_, i) => `src/p${i}`);
    const shown = () =>
      Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll(
          '[data-testid="kn-doc-code-link-path"]',
        ),
        (path) => path.textContent,
      );
    await create(docCodeLink([], { paths: paths(4) }));
    expect(shown()).toEqual(paths(4));
    expect(el('kn-doc-code-link-more-paths')).toBeNull();

    fixture.componentInstance.link.set(docCodeLink([], { paths: paths(6) }));
    fixture.detectChanges();
    expect(shown()).toEqual(paths(3));
    const more = el('kn-doc-code-link-more-paths')!;
    expect(more.textContent?.trim()).toBe('+3');
    expect(more.getAttribute('aria-label')).toBe('docs.codeLink.morePaths');
  });

  it('keeps the notice without the action for a reader who cannot write', async () => {
    await create(docCodeLink([docReview()]), { writable: false });
    expect(el('kn-doc-code-review')).not.toBeNull();
    expect(el('kn-doc-code-review-mark-button')).toBeNull();
  });

  it('opens the editor in write mode and takes the link it saved or removed', async () => {
    await create(docCodeLink([], { repositoryId: null, paths: [] }), { editable: true });
    dialogAnswer = docCodeLink([], { paths: ['docs/**'] });
    el('kn-doc-code-link-add-button')!.click();
    await fixture.whenStable();
    expect(open).toHaveBeenCalledTimes(1);
    const options = open.mock.calls[0][1] as Record<string, unknown>;
    expect(options['dismissible']).toBeInstanceOf(DiscardGuard);
    expect(options['closable']).toBe(options['dismissible']);
    expect(el('kn-doc-code-link-path')?.textContent).toBe('docs/**');
    expect(notify).toHaveBeenLastCalledWith('docs.codeLink.saved', { appearance: 'positive' });
    expect(reviews.load).toHaveBeenCalledTimes(1);

    dialogAnswer = null;
    el('kn-doc-code-link-edit-button')!.click();
    await fixture.whenStable();
    expect(el('kn-doc-code-link')).toBeNull();
    expect(el('kn-doc-code-link-add-button')).not.toBeNull();
    expect(notify).toHaveBeenLastCalledWith('docs.codeLink.removed', { appearance: 'positive' });
    expect(reviews.load).toHaveBeenCalledTimes(2);
  });

  it('says nothing when the editor is closed without saving', async () => {
    fixture = TestBed.createComponent(DocPageCodeLinkPanel);
    fixture.componentRef.setInput('pageId', 2);
    fixture.componentRef.setInput('editable', true);
    fixture.detectChanges();
    http.expectOne(LINK).flush(docCodeLink());
    await fixture.whenStable();
    open.mockReturnValueOnce(EMPTY);
    el('kn-doc-code-link-edit-button')!.click();
    await fixture.whenStable();
    expect(notify).not.toHaveBeenCalled();
    expect(el('kn-doc-code-link-path')?.textContent).toBe('src/auth/**');
  });

  it('says when the link could not be loaded and loads it again on retry', async () => {
    fixture = TestBed.createComponent(DocPageCodeLinkPanel);
    fixture.componentRef.setInput('pageId', 2);
    fixture.detectChanges();
    http.expectOne(LINK).flush(null, { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    el('kn-doc-code-link-retry-button')!.click();
    http.expectOne(LINK).flush(docCodeLink());
    await fixture.whenStable();
    expect(el('kn-doc-code-link-error')).toBeNull();
    expect(el('kn-doc-code-link-path')).not.toBeNull();
  });
});
