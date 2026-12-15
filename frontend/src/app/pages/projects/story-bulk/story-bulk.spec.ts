// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { story, tag } from '../../../core/backlog/testing';
import { ProjectContext } from '../../../core/project/project-context';
import { Project, ProjectRole } from '../../../model/project';
import { Tag } from '../../../model/tag';
import { StoryBulk } from './story-bulk';

function project(roles: ProjectRole[]): Project {
  return {
    id: 5,
    pkey: 'KAN',
    name: 'Kanop',
    description: null,
    startDate: null,
    endDate: null,
    privateProject: false,
    archived: false,
    planningPoker: 'FIBONACCI',
    owner: { id: 9, username: 'o', firstName: 'O', lastName: 'O' },
    myRoles: roles,
    owned: false,
    team: { id: 1, name: 'Team' },
  };
}

describe('StoryBulk', () => {
  let fixture: ComponentFixture<StoryBulk>;
  let http: HttpTestingController;
  const el = (id: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(`[data-testid="${id}"]`);

  async function render(roles: ProjectRole[]) {
    await TestBed.configureTestingModule({
      imports: [
        StoryBulk,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        { provide: TuiNotificationService, useValue: { open: vi.fn(() => of(undefined)) } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(ProjectContext).set(project(roles));
    fixture = TestBed.createComponent(StoryBulk);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('stories', [
      story({ id: 1, uid: 1, state: 'SUGGESTED', tags: ['Java'] }),
      story({ id: 2, uid: 2, state: 'SUGGESTED', tags: [] }),
    ]);
    await fixture.whenStable();
  }

  afterEach(() => http.verify());

  it('accepts every selected story and adds a tag once to each', async () => {
    await render(['PRODUCT_OWNER']);
    let changed = 0;
    fixture.componentInstance.changed.subscribe(() => changed++);
    expect(el('kn-story-bulk-title')?.textContent).toContain('backlog.bulk.title');
    el('kn-story-bulk-accept-button')!.click();
    for (const id of [1, 2]) {
      http.expectOne(`/api/v1/projects/5/stories/${id}/accept`).flush(story({ id }));
    }
    await fixture.whenStable();
    expect(changed).toBe(1);

    const bulk = fixture.componentInstance as unknown as {
      tag: WritableSignal<string | null>;
      tagOptions: Signal<Tag[]>;
    };
    expect(bulk.tagOptions()).toEqual([]);
    http
      .expectOne('/api/v1/projects/5/tags?includeArchived=true')
      .flush([tag({ name: 'Java' }), tag({ id: 4, name: 'Old', archived: true })]);
    expect(bulk.tagOptions().map((option) => option.name)).toEqual(['Java']);
    bulk.tag.set('Java');
    await fixture.whenStable();
    el('kn-story-bulk-tag-button')!.click();
    const first = http.expectOne({ method: 'PUT', url: '/api/v1/projects/5/stories/1' });
    const second = http.expectOne({ method: 'PUT', url: '/api/v1/projects/5/stories/2' });
    expect(first.request.body.tags).toEqual(['Java']);
    expect(second.request.body.tags).toEqual(['Java']);
    first.flush(story({ id: 1 }));
    second.flush(story({ id: 2 }));
  });

  it('offers no write action to a stakeholder', async () => {
    await render(['STAKEHOLDER']);
    expect(el('kn-story-bulk-accept-button')).toBeNull();
    expect(el('kn-story-bulk-tag-select')).toBeNull();
    expect(el('kn-story-bulk-delete-button')).toBeNull();
  });
});
