// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { provideFakeEvents } from '../../../../core/events/testing';
import { ProjectContext } from '../../../../core/project/project-context';
import { Project } from '../../../../model/project';
import { DocTreeActions } from '../doc-tree-actions';
import { DocTreeStore } from '../doc-tree-store';
import { docsProject, provideProjectDocs, SAMPLE_PAGES } from '../testing';
import { DocsHome } from './docs-home';

describe('DocsHome', () => {
  let fixture: ComponentFixture<DocsHome>;
  let http: HttpTestingController;
  const create = vi.fn();
  const el = (id: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${id}"]`);

  async function open(project: Project, pages: unknown[]): Promise<void> {
    TestBed.inject(ProjectContext).project.set(project);
    fixture = TestBed.createComponent(DocsHome);
    await fixture.whenStable();
    http.expectOne('/api/v1/projects/5/docs/pages').flush(pages);
    await fixture.whenStable();
  }

  beforeEach(async () => {
    create.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        DocsHome,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideProjectDocs(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        provideRouter([]),
        provideFakeEvents(),
        DocTreeStore,
        { provide: DocTreeActions, useValue: { create } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('offers the first page to a writer of an empty space', async () => {
    await open(docsProject(), []);
    expect(el('kn-docs-home-empty')?.textContent).toContain('docs.tree.emptyWriter');
    el('kn-docs-home-create-button')!.click();
    expect(create).toHaveBeenCalledWith(null);
  });

  it('tells a reader that nothing is written yet', async () => {
    await open(docsProject({ myRoles: ['STAKEHOLDER'] }), []);
    expect(el('kn-docs-home-empty')?.textContent).toContain('docs.tree.emptyReader');
    expect(el('kn-docs-home-create-button')).toBeNull();
  });

  it('opens the first root page of the tree in place of the home', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const pages = [...SAMPLE_PAGES].reverse();
    await open(docsProject(), pages);
    expect(navigate).toHaveBeenCalledWith([1], expect.objectContaining({ replaceUrl: true }));
    expect(el('kn-docs-home-empty')).toBeNull();
  });

  it('stays on the empty state while the tree has no page', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
    await open(docsProject(), []);
    expect(navigate).not.toHaveBeenCalled();
  });
});
