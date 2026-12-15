// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';
import { Auth } from '../../../core/auth/auth';
import { team, teamUser } from '../../../core/team/testing';
import { ProjectCreateDialog } from './project-create-dialog';

describe('ProjectCreateDialog', () => {
  let fixture: ComponentFixture<ProjectCreateDialog>;
  let http: HttpTestingController;
  const completeWith = vi.fn();

  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      `[data-testid="${testId}"]`,
    )!;
  const type = async (testId: string, value: string) => {
    const input = el(testId);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };
  const submit = async () => {
    el('kn-project-create-submit-button').click();
    await fixture.whenStable();
  };

  beforeEach(async () => {
    completeWith.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        ProjectCreateDialog,
        TranslocoTestingModule.forRoot({
          langs: {
            en: { errors: { PROJECT_KEY_TAKEN: 'taken' }, validation: { required: 'required' } },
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
          useValue: { completeWith, $implicit: { complete: vi.fn() } },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(Auth).me.set({
      id: 1,
      username: 'alice',
      email: 'a@x.io',
      firstName: 'Alice',
      lastName: 'Doe',
      admin: false,
    });
    fixture = TestBed.createComponent(ProjectCreateDialog);
    await fixture.whenStable();
  });

  it('uppercases the key and does not call the API when the form is invalid', async () => {
    await type('kn-project-create-pkey-input', 'kan');
    expect(el('kn-project-create-pkey-input').value).toBe('KAN');
    await submit();
    http.expectNone('/api/v1/projects');
    expect(el('kn-project-create-pkey-error')).toBeTruthy();
  });

  it('marks the key in error only after a submit, not when it loses focus', async () => {
    const key = el('kn-project-create-pkey-input');
    key.dispatchEvent(new Event('focus'));
    key.dispatchEvent(new Event('blur'));
    await fixture.whenStable();
    expect(key.closest('tui-textfield')?.getAttribute('data-mode')).toBe('valid');
    expect(
      el('kn-project-create-name-input').closest('tui-textfield')?.getAttribute('data-mode'),
    ).toBe('valid');
    await submit();
    http.expectNone('/api/v1/projects');
    expect(key.closest('tui-textfield')?.getAttribute('data-mode')).toBe('invalid');
  });

  it('rejects a key made only of digits', async () => {
    await type('kn-project-create-pkey-input', '123');
    await type('kn-project-create-name-input', 'Kanop');
    await submit();
    http.expectNone('/api/v1/projects');
  });

  it('creates a Kanban project when the type is chosen', async () => {
    expect(el('kn-project-create-type-select')).toBeTruthy();
    expect(el('kn-project-create-type-description').textContent).toContain('SCRUM');
    (
      fixture.componentInstance as unknown as {
        form: { controls: { type: { setValue(v: string): void } } };
      }
    ).form.controls.type.setValue('KANBAN');
    await fixture.whenStable();
    expect(el('kn-project-create-type-description').textContent).toContain('KANBAN');
    await type('kn-project-create-pkey-input', 'KAN');
    await type('kn-project-create-name-input', 'Kanop');
    await submit();
    const req = http.expectOne('/api/v1/projects');
    expect(req.request.body.type).toBe('KANBAN');
    req.flush({});
  });

  it('shows the translated PROJECT_KEY_TAKEN error', async () => {
    await type('kn-project-create-pkey-input', 'KAN');
    await type('kn-project-create-name-input', 'Kanop');
    await submit();
    const req = http.expectOne('/api/v1/projects');
    expect(req.request.body.pkey).toBe('KAN');
    expect(req.request.body.planningPoker).toBe('FIBONACCI');
    expect(req.request.body.type).toBe('SCRUM');
    req.flush({ code: 'PROJECT_KEY_TAKEN' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(el('kn-project-create-pkey-error').textContent).toContain('taken');
    expect(completeWith).not.toHaveBeenCalled();
  });

  it('completes the dialog with the created project', async () => {
    await type('kn-project-create-pkey-input', 'KAN');
    await type('kn-project-create-name-input', 'Kanop');
    await submit();
    http
      .expectOne('/api/v1/projects')
      .flush({ id: 4, pkey: 'KAN' }, { status: 201, statusText: 'Created' });
    expect(completeWith).toHaveBeenCalledWith({ id: 4, pkey: 'KAN' });
  });

  it('creates the sample project and completes the dialog with it', async () => {
    fixture.nativeElement.querySelector('[data-testid="kn-project-create-sample-button"]').click();
    http
      .expectOne('/api/v1/projects/sample')
      .flush({ id: 9, pkey: 'PETALICE' }, { status: 201, statusText: 'Created' });
    expect(completeWith).toHaveBeenCalledWith({ id: 9, pkey: 'PETALICE' });
  });

  it('offers a new team or the teams the user owns, and sends the chosen team', async () => {
    http
      .expectOne('/api/v1/teams')
      .flush([team(), team({ id: 9, name: 'Other', owner: teamUser(5, 'eve') })]);
    await fixture.whenStable();
    const internals = fixture.componentInstance as unknown as {
      teamChoices(): unknown[];
      form: { controls: { team: { setValue(v: unknown): void } } };
    };
    expect(internals.teamChoices()).toEqual(['new', 4]);
    expect(el('kn-project-create-team-description').textContent).toContain(
      'projects.create.newTeamHint',
    );
    internals.form.controls.team.setValue(4);
    await fixture.whenStable();
    expect(el('kn-project-create-team-description').textContent).toContain(
      'projects.create.existingTeamHint',
    );
    await type('kn-project-create-pkey-input', 'KAN');
    await type('kn-project-create-name-input', 'Kanop');
    await submit();
    expect(http.expectOne('/api/v1/projects').request.body.teamId).toBe(4);
  });

  it('creates a new team when none is chosen, even if the teams cannot be listed', async () => {
    http
      .expectOne('/api/v1/teams')
      .flush({ code: 'UNKNOWN' }, { status: 500, statusText: 'Server Error' });
    await type('kn-project-create-pkey-input', 'KAN');
    await type('kn-project-create-name-input', 'Kanop');
    await submit();
    expect(http.expectOne('/api/v1/projects').request.body).not.toHaveProperty('teamId');
  });
});
