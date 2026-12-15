// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';
import { searchHit, searchResults } from '../../../../../core/global-search/testing';
import { SAMPLE_PAGES } from '../../testing';
import { DocReferencePicker, DocReferencePickerData } from './doc-reference-picker';

const pause = () => new Promise((resolve) => setTimeout(resolve, 350));

describe('DocReferencePicker', () => {
  let fixture: ComponentFixture<DocReferencePicker>;
  let http: HttpTestingController;
  const completeWith = vi.fn();
  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  const options = () =>
    [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
        '[data-testid^="kn-doc-reference-option-"]',
      ),
    ].map((option) => option.dataset['testid']!.replace('kn-doc-reference-option-', ''));

  beforeEach(async () => {
    completeWith.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        DocReferencePicker,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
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
            data: {
              target: 5,
              projectType: 'SCRUM',
              pages: SAMPLE_PAGES,
            } satisfies DocReferencePickerData,
          },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DocReferencePicker);
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  async function type(value: string) {
    const input = el('kn-doc-reference-search') as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  it('lists the pages of the project before anything is typed', () => {
    expect(options()).toEqual(['KAN-D1', 'KAN-D2', 'KAN-D3', 'KAN-D4', 'KAN-D5']);
  });

  it('filters the pages at once and adds the matching stories, tasks and features', async () => {
    await type('us');
    expect(options()).toEqual(['KAN-D3']);
    await pause();
    http.expectOne('/api/v1/search?q=us').flush({
      stories: {
        items: [
          {
            type: 'STORY',
            id: 7,
            uid: 12,
            reference: 'KAN-12',
            name: 'User login',
            state: 'TODO',
            projectId: 5,
            projectKey: 'KAN',
          },
        ],
        more: false,
      },
      tasks: { items: [], more: false },
      features: {
        items: [
          {
            type: 'FEATURE',
            id: 3,
            uid: 2,
            reference: 'KAN-F2',
            name: 'Users',
            state: 'TODO',
            projectId: 5,
            projectKey: 'KAN',
          },
        ],
        more: false,
      },
      // The project's pages come from the tree: a page found by the search is not listed twice.
      pages: {
        items: [
          {
            type: 'DOC_PAGE',
            id: 30,
            uid: 3,
            reference: 'KAN-D3',
            name: 'User guide',
            state: null,
            projectId: 5,
            projectKey: 'KAN',
          },
        ],
        more: false,
      },
    });
    await fixture.whenStable();
    expect(options()).toEqual(['KAN-D3', 'KAN-12', 'KAN-F2']);

    el('kn-doc-reference-option-KAN-F2')!.click();
    expect(completeWith).toHaveBeenCalledWith(
      expect.objectContaining({ reference: 'KAN-F2', type: 'FEATURE', id: 3, name: 'Users' }),
    );
  });

  it('offers the pages of other projects and spaces found by the search', async () => {
    await type('hand');
    await pause();
    http.expectOne('/api/v1/search?q=hand').flush(
      searchResults([], [], [], false, [
        searchHit({
          type: 'DOC_PAGE',
          id: 41,
          uid: 2,
          reference: 'HB-D2',
          name: 'Handbook',
          projectId: null,
          projectKey: null,
          projectName: null,
          spaceId: 3,
          spaceKey: 'HB',
          spaceName: 'Handbook',
        }),
      ]),
    );
    await fixture.whenStable();
    expect(options()).toEqual(['HB-D2']);
    el('kn-doc-reference-option-HB-D2')!.click();
    expect(completeWith).toHaveBeenCalledWith(
      expect.objectContaining({
        reference: 'HB-D2',
        type: 'DOC_PAGE',
        projectId: null,
        spaceId: 3,
      }),
    );
  });

  it('says when nothing matches, and when the search fails', async () => {
    await type('zz');
    await pause();
    http.expectOne('/api/v1/search?q=zz').flush({
      stories: { items: [], more: false },
      tasks: { items: [], more: false },
      features: { items: [], more: false },
      pages: { items: [], more: false },
    });
    await fixture.whenStable();
    expect(el('kn-doc-reference-empty')).toBeTruthy();

    await type('zzz');
    await pause();
    http.expectOne('/api/v1/search?q=zzz').flush('', { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect(el('kn-doc-reference-status')?.textContent).toContain('search.failed');
  });
});
