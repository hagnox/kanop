// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';
import { forgeIssue, repository } from '../../../core/scm/testing';
import { ForgeIssue } from '../../../model/scm';
import { IssueImportDialog } from './issue-import-dialog';

describe('IssueImportDialog', () => {
  let fixture: ComponentFixture<IssueImportDialog>;
  let http: HttpTestingController;
  const completeWith = vi.fn();
  const issuesUrl = '/api/v1/projects/5/scm/repositories/8/issues';

  const host = () => fixture.nativeElement as HTMLElement;
  const el = <T extends HTMLElement = HTMLElement>(testId: string) =>
    host().querySelector<T>(`[data-testid="${testId}"]`);

  beforeEach(async () => {
    completeWith.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        IssueImportDialog,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              errors: { SCM_FORGE_ACCESS_DENIED: 'denied', UNKNOWN: 'unknown' },
              backlog: {
                import: {
                  imported: 'Imported as {{ id }}',
                  selected: '{{ count }} selected',
                  full: '{{ max }} selected, the most one import takes',
                  page: 'Page {{ page }}',
                },
              },
            },
            fr: {},
          },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        {
          provide: POLYMORPHEUS_CONTEXT,
          useValue: {
            completeWith,
            $implicit: { complete: vi.fn() },
            data: { projectId: 5, pkey: 'KAN' },
          },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(IssueImportDialog);
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  const repositories = async (count = 1) => {
    http
      .expectOne('/api/v1/projects/5/scm/repositories')
      .flush(count === 0 ? [] : [repository({ id: 8, fullPath: 'acme/kanop' })]);
    await fixture.whenStable();
  };

  const page = async (items: ForgeIssue[], hasMore = false, expectedParams?: string) => {
    const req = http.expectOne((request) => request.url === issuesUrl);
    if (expectedParams !== undefined) {
      expect(req.request.params.toString()).toBe(expectedParams);
    }
    req.flush({
      items,
      page: Number(req.request.params.get('page')),
      perPage: Number(req.request.params.get('perPage')),
      hasMore,
    });
    await fixture.whenStable();
  };

  const check = async (number: number) => {
    el<HTMLInputElement>(`kn-issue-import-issue-${number}-checkbox`)!.click();
    await fixture.whenStable();
  };

  it('explains how to link a repository when none is linked', async () => {
    await repositories(0);
    expect(el('kn-issue-import-no-repository')).not.toBeNull();
    expect(el<HTMLButtonElement>('kn-issue-import-submit-button')!.disabled).toBe(true);
  });

  it('lists the open issues of the first repository, imported ones disabled with their story', async () => {
    await repositories();
    await page(
      [
        forgeIssue({
          number: 13,
          title: '<img src=x onerror=alert(1)>',
          labels: ['a', 'b', 'c', 'd'],
        }),
        forgeIssue({ number: 12, story: { id: 40, uid: 3, name: 'Crash on login' } }),
      ],
      false,
      'state=OPEN&page=1&perPage=20',
    );
    expect(el('kn-issue-import-issue-13-title')!.textContent).toBe('<img src=x onerror=alert(1)>');
    expect(host().querySelector('img')).toBeNull();
    expect(el('kn-issue-import-issue-13')!.textContent).toContain('+1');
    expect(el<HTMLInputElement>('kn-issue-import-issue-12-checkbox')!.disabled).toBe(true);
    expect(el('kn-issue-import-issue-12-imported')!.textContent).toContain('Imported as KAN-3');
    expect(el<HTMLAnchorElement>('kn-issue-import-issue-13-link')!.rel).toBe('noopener noreferrer');
  });

  it('drops a link that is not http(s)', async () => {
    await repositories();
    await page([forgeIssue({ url: 'javascript:alert(1)' })]);
    expect(el('kn-issue-import-issue-12-link')).toBeNull();
  });

  it('keeps the selection across pages and imports it', async () => {
    await repositories();
    await page([forgeIssue({ number: 13 })], true);
    await check(13);
    expect(el('kn-issue-import-selected')!.textContent).toContain('1 selected');

    el<HTMLButtonElement>('kn-issue-import-next-button')!.click();
    await page([forgeIssue({ number: 9 })], false, 'state=OPEN&page=2&perPage=20');
    expect(el('kn-issue-import-page')!.textContent).toContain('Page 2');
    expect(el<HTMLButtonElement>('kn-issue-import-next-button')!.disabled).toBe(true);
    await check(9);

    el<HTMLButtonElement>('kn-issue-import-submit-button')!.click();
    const req = http.expectOne(`${issuesUrl}/import`);
    expect(req.request.body).toEqual({ numbers: [13, 9] });
    const results = [
      { number: 13, status: 'IMPORTED', story: { id: 1, uid: 1, name: 'x' }, code: null },
    ];
    req.flush(results);
    expect(completeWith).toHaveBeenCalledWith(results);
  });

  it('pages on with the smaller page size the server fell back to', async () => {
    await repositories();
    http
      .expectOne((request) => request.url === issuesUrl)
      .flush({ items: [forgeIssue()], page: 1, perPage: 5, hasMore: true });
    await fixture.whenStable();
    el<HTMLButtonElement>('kn-issue-import-next-button')!.click();
    await page([forgeIssue({ number: 9 })], false, 'state=OPEN&page=2&perPage=5');
    el<HTMLButtonElement>('kn-issue-import-state-ALL')!.click();
    await fixture.whenStable();
    await page([], false, 'state=ALL&page=1&perPage=20');
  });

  it('filters by state and label from page one', async () => {
    await repositories();
    await page([], true);
    expect(el('kn-issue-import-empty')).not.toBeNull();
    expect(el<HTMLButtonElement>('kn-issue-import-next-button')!.disabled).toBe(false);

    el<HTMLButtonElement>('kn-issue-import-state-CLOSED')!.click();
    await fixture.whenStable();
    await page([forgeIssue({ state: 'CLOSED' })], false, 'state=CLOSED&page=1&perPage=20');

    const label = el<HTMLInputElement>('kn-issue-import-label-input')!;
    label.value = ' ux ';
    label.dispatchEvent(new Event('input'));
    label.dispatchEvent(new Event('blur'));
    await fixture.whenStable();
    await page([], false, 'state=CLOSED&page=1&perPage=20&label=ux');
  });

  it('shows the forge error with a retry, and an import refusal under the list', async () => {
    await repositories();
    http
      .expectOne((request) => request.url === issuesUrl)
      .flush({ code: 'SCM_FORGE_ACCESS_DENIED' }, { status: 422, statusText: 'Unprocessable' });
    await fixture.whenStable();
    expect(el('kn-issue-import-error')!.textContent).toContain('denied');

    el<HTMLButtonElement>('kn-issue-import-retry-button')!.click();
    await page([forgeIssue()]);
    await check(12);
    el<HTMLButtonElement>('kn-issue-import-submit-button')!.click();
    http
      .expectOne(`${issuesUrl}/import`)
      .flush({ code: 'FORBIDDEN' }, { status: 403, statusText: 'Forbidden' });
    await fixture.whenStable();
    expect(el('kn-issue-import-submit-error')).not.toBeNull();
    expect(completeWith).not.toHaveBeenCalled();
  });
});
