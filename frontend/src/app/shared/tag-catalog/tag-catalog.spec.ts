// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { tag } from '../../core/backlog/testing';
import { Tag } from '../../model/tag';
import { TagCatalog } from './tag-catalog';

describe('TagCatalog', () => {
  let fixture: ComponentFixture<TagCatalog>;
  let http: HttpTestingController;
  const confirm = vi.fn(() => of(true));
  const projectUrl = '/api/v1/projects/5/tags';
  const adminUrl = '/api/v1/admin/tags';
  const query = <T extends HTMLElement = HTMLElement>(testid: string): T | null =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testid}"]`);

  async function render(projectId: number | null, tags: Tag[], editable = true) {
    await TestBed.configureTestingModule({
      imports: [
        TagCatalog,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        { provide: TuiDialogService, useValue: { open: confirm } },
        { provide: TuiNotificationService, useValue: { open: () => of(undefined) } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(TagCatalog);
    fixture.componentRef.setInput('projectId', projectId);
    fixture.componentRef.setInput('editable', editable);
    await fixture.whenStable();
    http
      .expectOne((request) => request.url === (projectId === null ? adminUrl : projectUrl))
      .flush(tags);
    await fixture.whenStable();
  }

  afterEach(() => {
    confirm.mockClear();
    http.verify();
  });

  it('lists the project tags and the global ones without actions', async () => {
    await render(5, [
      tag({ id: 3 }),
      tag({ id: 4, name: 'Old', archived: true }),
      tag({ id: 9, name: 'Bug', scope: 'GLOBAL', projectId: null }),
    ]);
    expect(query('kn-tag-3-name')!.textContent).toContain('Java');
    expect(query('kn-tag-4-archived')).toBeTruthy();
    expect(query('kn-tag-3-edit')).toBeTruthy();
    expect(query('kn-tag-catalog-global')!.textContent).toContain('Bug');
    expect(query('kn-tag-9-edit')).toBeNull();
    expect(query('kn-tag-9-delete')).toBeNull();
    // Two lists on the page: each keeps its own title.
    expect(query('kn-tag-catalog')!.querySelector('h2')!.textContent).toContain(
      'tags.catalog.projectTitle',
    );
  });

  it('asks for archived tags too', async () => {
    await render(5, []);
    expect(query('kn-tag-catalog-empty')).toBeTruthy();
    fixture.componentRef.setInput('projectId', 6);
    await fixture.whenStable();
    const request = http.expectOne('/api/v1/projects/6/tags?includeArchived=true');
    request.flush([]);
  });

  it('shows the global tags of the instance without a project', async () => {
    await render(null, [tag({ id: 9, name: 'Bug', scope: 'GLOBAL', projectId: null })]);
    expect(query('kn-tag-9-edit')).toBeTruthy();
    expect(query('kn-tag-catalog-global')).toBeNull();
    // The administration page's header already names the one list.
    expect(query('kn-tag-catalog')!.querySelector('h2')).toBeNull();
  });

  it('hides the actions when read-only', async () => {
    await render(5, [tag({ id: 3 })], false);
    expect(query('kn-tag-catalog-new')).toBeNull();
    expect(query('kn-tag-3-delete')).toBeNull();
  });

  it('creates a tag and reloads the list', async () => {
    await render(5, []);
    query('kn-tag-catalog-new')!.click();
    await fixture.whenStable();
    const name = query<HTMLInputElement>('kn-tag-form-name-input')!;
    name.value = 'Java';
    name.dispatchEvent(new Event('input'));
    query<HTMLFormElement>('kn-tag-form')!.dispatchEvent(new Event('submit'));
    const create = http.expectOne(projectUrl);
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual({
      name: 'Java',
      color: '#ff6b1c',
      description: null,
      archived: false,
    });
    create.flush(tag({ id: 3 }));
    await fixture.whenStable();
    http.expectOne(`${projectUrl}?includeArchived=true`).flush([tag({ id: 3 })]);
    await fixture.whenStable();
    expect(query('kn-tag-form')).toBeNull();
    expect(query('kn-tag-3-name')).toBeTruthy();
  });

  it('says how many items lose the tag before deleting it', async () => {
    await render(5, [tag({ id: 3 })]);
    query('kn-tag-3-delete')!.click();
    http.expectOne(`${projectUrl}/3/usage`).flush({ stories: 2, tasks: 1, features: 0 });
    expect(confirm).toHaveBeenCalledTimes(1);
    const options = (confirm.mock.calls[0] as unknown[])[1] as { data: { content: string } };
    expect(JSON.stringify(options)).toContain('tags.catalog.deleteConfirm');
    const remove = http.expectOne(`${projectUrl}/3`);
    expect(remove.request.method).toBe('DELETE');
    remove.flush(null);
    http.expectOne(`${projectUrl}?includeArchived=true`).flush([]);
    await fixture.whenStable();
    expect(query('kn-tag-catalog-empty')).toBeTruthy();
  });

  it('deletes nothing when the confirmation is refused', async () => {
    confirm.mockReturnValueOnce(of(false));
    await render(null, [tag({ id: 9, scope: 'GLOBAL', projectId: null })]);
    query('kn-tag-9-delete')!.click();
    http.expectOne(`${adminUrl}/9/usage`).flush({ stories: 0, tasks: 0, features: 0 });
    http.expectNone(`${adminUrl}/9`);
  });
});
