// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { ProjectContext } from '../../../core/project/project-context';
import { Actor } from '../../../model/actor';
import { Project } from '../../../model/project';
import { ProjectActors } from './project-actors';

const URL = '/api/v1/projects/5/actors';

function actor(overrides: Partial<Actor> = {}): Actor {
  return { id: 3, uid: 1, name: 'Customer', storyCount: 2, ...overrides };
}

describe('ProjectActors', () => {
  let fixture: ComponentFixture<ProjectActors>;
  let http: HttpTestingController;
  const confirm = vi.fn(() => of(true));
  const query = <T extends HTMLElement = HTMLElement>(testid: string): T | null =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testid}"]`);

  async function render(actors: Actor[], editable = true) {
    await TestBed.configureTestingModule({
      imports: [
        ProjectActors,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        provideRouter([]),
        { provide: TuiDialogService, useValue: { open: confirm } },
        { provide: TuiNotificationService, useValue: { open: () => of(undefined) } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(ProjectContext).set({ id: 5, pkey: 'KAN' } as Project);
    fixture = TestBed.createComponent(ProjectActors);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('editable', editable);
    await fixture.whenStable();
    http.expectOne(URL).flush(actors);
    await fixture.whenStable();
  }

  async function typeName(name: string): Promise<void> {
    const input = query<HTMLInputElement>('kn-actor-form-name-input')!;
    input.value = name;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  afterEach(() => {
    confirm.mockClear();
    http.verify();
  });

  it('lists the actors with the number of their stories', async () => {
    await render([actor(), actor({ id: 4, name: 'Admin', storyCount: 0 })]);
    expect(query('kn-actor-3-name')!.textContent).toContain('Customer');
    expect(query('kn-actor-3-count')!.textContent).toContain('details.counts.storiesOther');
    expect(query('kn-actor-4-edit')).toBeTruthy();
  });

  it('links the number of stories to the backlog filtered on the actor', async () => {
    await render([actor(), actor({ id: 4, name: 'Admin', storyCount: 0 })]);
    expect(query('kn-actor-3-count')!.getAttribute('href')).toBe(
      '/projects/KAN/backlog?view=all&actor=3',
    );
    expect(query('kn-actor-4-count')!.tagName).toBe('SPAN');
  });

  it('shows the actors without actions to a reader', async () => {
    await render([actor()], false);
    expect(query('kn-actor-3-name')).toBeTruthy();
    expect(query('kn-actors-new')).toBeNull();
    expect(query('kn-actor-3-edit')).toBeNull();
    expect(query('kn-actor-3-delete')).toBeNull();
  });

  it('creates an actor and lists it again', async () => {
    await render([]);
    expect(query('kn-actors-empty')).toBeTruthy();
    query('kn-actors-new')!.click();
    await fixture.whenStable();
    await typeName('  Customer ');
    query('kn-actor-form-save')!.click();
    const request = http.expectOne((r) => r.method === 'POST' && r.url === URL);
    expect(request.request.body).toEqual({ name: 'Customer' });
    request.flush(actor({ storyCount: 0 }));
    http.expectOne(URL).flush([actor({ storyCount: 0 })]);
    await fixture.whenStable();
    expect(query('kn-actor-form')).toBeNull();
    expect(query('kn-actor-3-name')!.textContent).toContain('Customer');
  });

  it('keeps the form open on a name already taken', async () => {
    await render([actor()]);
    query('kn-actor-3-edit')!.click();
    await fixture.whenStable();
    expect(query<HTMLInputElement>('kn-actor-form-name-input')!.value).toBe('Customer');
    await typeName('Admin');
    query('kn-actor-form-save')!.click();
    http
      .expectOne((r) => r.method === 'PUT' && r.url === `${URL}/3`)
      .flush({ code: 'ACTOR_NAME_TAKEN' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(query('kn-actor-form')).toBeTruthy();
    expect(query('kn-actor-form-name-error')!.textContent).toContain('errors.ACTOR_NAME_TAKEN');
  });

  it('replaces the row by the form while renaming, and Escape puts it back', async () => {
    await render([actor()]);
    query('kn-actor-3-edit')!.click();
    await fixture.whenStable();
    expect(query('kn-actor-3-name')).toBeNull();
    expect(query('kn-actor-3-delete')).toBeNull();
    query('kn-actor-form-name-input')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    await fixture.whenStable();
    expect(query('kn-actor-form')).toBeNull();
    expect(query('kn-actor-3-name')).toBeTruthy();
  });

  it('deletes an actor once confirmed, saying how many stories lose it', async () => {
    await render([actor()]);
    query('kn-actor-3-delete')!.click();
    expect(confirm).toHaveBeenCalled();
    http.expectOne((r) => r.method === 'DELETE' && r.url === `${URL}/3`).flush(null);
    http.expectOne(URL).flush([]);
    await fixture.whenStable();
    expect(query('kn-actors-empty')).toBeTruthy();
  });
});
