// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { Auth } from '../../../core/auth/auth';
import { ProjectContext } from '../../../core/project/project-context';
import { Project } from '../../../model/project';
import { ProjectSettings } from './project-settings';

const base: Project = {
  id: 5,
  pkey: 'KAN',
  name: 'Kanop',
  description: 'desc',
  startDate: '2026-01-15',
  endDate: null,
  privateProject: false,
  archived: false,
  planningPoker: 'FIBONACCI',
  owner: { id: 1, username: 'o', firstName: 'O', lastName: 'O' },
  myRoles: ['SCRUM_MASTER'],
  owned: false,
  team: { id: 1, name: 'Team' },
};

describe('ProjectSettings', () => {
  let fixture: ComponentFixture<ProjectSettings>;
  let context: ProjectContext;
  let http: HttpTestingController;
  const confirm = vi.fn((..._args: unknown[]) => of(true));

  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      `[data-testid="${testId}"]`,
    );
  const show = async (project: Project, admin = false) => {
    TestBed.inject(Auth).me.set({
      id: 2,
      username: 'me',
      email: 'm@x.io',
      firstName: 'M',
      lastName: 'E',
      admin,
    });
    context.set(project);
    await fixture.whenStable();
  };

  beforeEach(async () => {
    confirm.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        ProjectSettings,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        { provide: TuiDialogService, useValue: { open: confirm } },
        { provide: TuiNotificationService, useValue: { open: () => of(null) } },
      ],
    }).compileComponents();
    context = TestBed.inject(ProjectContext);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ProjectSettings);
    await fixture.whenStable();
  });

  it('fills the form and enables it for a scrum master', async () => {
    await show(base);
    expect(el('kn-project-settings-title')?.textContent).toContain(
      'project.sidebar.entries.general',
    );
    expect(el('kn-project-settings-name-input')?.value).toBe('Kanop');
    expect(el('kn-project-settings-name-input')?.readOnly).toBe(false);
    expect(el('kn-project-settings-save-button')).toBeTruthy();
    expect(el('kn-project-settings-archive-button')).toBeTruthy();
    expect(el('kn-project-settings-delete-button')).toBeNull();
  });

  it('shows the visibility read only to a scrum master who is not the owner', async () => {
    await show(base);
    expect(el('kn-project-settings-private-switch')).toBeNull();
    expect(el('kn-project-settings-visibility')?.value).toBe('project.settings.visibilityPublic');
    expect(el('kn-project-settings-visibility-hint')?.textContent).toContain(
      'project.settings.visibilityOwnerOnly',
    );
  });

  it('lets the owner and an admin switch the visibility', async () => {
    await show({ ...base, owned: true });
    expect(el('kn-project-settings-private-switch')).toBeTruthy();
    expect(el('kn-project-settings-visibility-hint')).toBeNull();
    await show(base, true);
    expect(el('kn-project-settings-private-switch')).toBeTruthy();
  });

  it('offers the project export to a product owner or scrum master, archived projects included', async () => {
    await show({ ...base, archived: true, myRoles: ['PRODUCT_OWNER'] });
    const link = el('kn-project-settings-export-button') as unknown as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe(`./api/v1/projects/${base.id}/export`);
    expect(link.hasAttribute('download')).toBe(true);
    await show({ ...base, myRoles: ['TEAM_MEMBER', 'STAKEHOLDER'] });
    expect(el('kn-project-settings-export')).toBeNull();
  });

  it('is read only for a team member', async () => {
    await show({ ...base, myRoles: ['TEAM_MEMBER'] });
    const name = el('kn-project-settings-name-input')!;
    expect(name.readOnly).toBe(true);
    expect(name.disabled).toBe(false);
    expect(el('kn-project-settings-start-input')?.readOnly).toBe(true);
    expect(el('kn-project-settings-start-input')?.value).toBe('Jan 15, 2026');
    expect(el('kn-project-settings-poker-select')?.readOnly).toBe(true);
    expect(el('kn-project-settings-private-switch')).toBeNull();
    expect(el('kn-project-settings-visibility')?.value).toBe('project.settings.visibilityPublic');
    expect(el('kn-project-settings-save-button')).toBeNull();
    expect(el('kn-project-settings-readonly')).toBeTruthy();
    expect(el('kn-project-settings-archived-notice')).toBeNull();
  });

  it('stays editable for an admin on an archived project, with an admin notice', async () => {
    await show({ ...base, archived: true, owned: true }, true);
    expect(el('kn-project-settings-name-input')?.readOnly).toBe(false);
    expect(el('kn-project-settings-save-button')).toBeTruthy();
    expect(el('kn-project-settings-archived-notice')?.textContent).toContain(
      'common.archivedAdminNotice',
    );
    expect(el('kn-project-settings-unarchive-button')).toBeTruthy();
    expect(el('kn-project-settings-delete-button')).toBeTruthy();
    expect(el('kn-project-settings-danger-hint')?.textContent).toContain(
      'project.settings.dangerZoneArchivedHint',
    );
  });

  it('is read only for the owner on an archived project', async () => {
    await show({ ...base, archived: true, owned: true });
    expect(el('kn-project-settings-name-input')?.readOnly).toBe(true);
    expect(el('kn-project-settings-save-button')).toBeNull();
    expect(el('kn-project-settings-archived-notice')?.textContent).toContain(
      'project.settings.archivedNotice',
    );
    expect(el('kn-project-settings-unarchive-button')).toBeNull();
    expect(el('kn-project-settings-delete-button')).toBeTruthy();
    expect(el('kn-project-settings-danger-hint')?.textContent).toContain(
      'project.settings.dangerZoneDeleteHint',
    );
  });

  it('becomes editable again once unarchived', async () => {
    await show({ ...base, archived: true }, true);
    el('kn-project-settings-unarchive-button')!.click();
    http.expectOne('/api/v1/projects/5/unarchive').flush({ ...base, archived: false });
    await fixture.whenStable();
    expect(el('kn-project-settings-archived-notice')).toBeNull();
    expect(el('kn-project-settings-name-input')?.readOnly).toBe(false);
    expect(el('kn-project-settings-save-button')).toBeTruthy();
  });

  it('saves through PUT and updates the context', async () => {
    await show(base);
    const input = el('kn-project-settings-name-input')!;
    input.value = 'Renamed';
    input.dispatchEvent(new Event('input'));
    el('kn-project-settings-save-button')!.click();
    const req = http.expectOne('/api/v1/projects/5');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({
      name: 'Renamed',
      description: 'desc',
      startDate: '2026-01-15',
      privateProject: false,
      planningPoker: 'FIBONACCI',
      type: 'SCRUM',
    });
    req.flush({ ...base, name: 'Renamed' });
    expect(context.project()?.name).toBe('Renamed');
    await fixture.whenStable();
    // Saved, so clean again: the next change made elsewhere shows at once.
    context.set({ ...base, name: 'Renamed elsewhere' });
    await fixture.whenStable();
    expect(el('kn-project-settings-name-input')?.value).toBe('Renamed elsewhere');
  });

  it('keeps unsaved edits when the project changes elsewhere', async () => {
    await show(base);
    const input = el('kn-project-settings-name-input')!;
    input.value = 'My draft';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    context.set({ ...base, description: 'Changed by a teammate' });
    await fixture.whenStable();
    expect(el('kn-project-settings-name-input')?.value).toBe('My draft');
  });

  it('asks for confirmation before changing the type, then saves it', async () => {
    await show(base);
    const form = (
      fixture.componentInstance as unknown as {
        form: { controls: { type: { setValue(v: string): void } } };
      }
    ).form;
    form.controls.type.setValue('KANBAN');
    el('kn-project-settings-save-button')!.click();
    expect(confirm).toHaveBeenCalledTimes(1);
    const label = (confirm.mock.calls[0][1] as { label: string }).label;
    expect(label).toBe('project.settings.typeChangeTitle');
    const req = http.expectOne('/api/v1/projects/5');
    expect(req.request.body.type).toBe('KANBAN');
    req.flush({ ...base, type: 'KANBAN' });
    expect(context.type()).toBe('KANBAN');
  });

  it('describes the selected type and what a change hides before Save', async () => {
    await show(base);
    const notice = () => el('kn-project-settings-type-description')!.textContent ?? '';
    expect(notice()).toContain('projects.type.description.SCRUM');
    expect(notice()).not.toContain('typeChangeHidden');
    (
      fixture.componentInstance as unknown as {
        form: { controls: { type: { setValue(v: string): void } } };
      }
    ).form.controls.type.setValue('KANBAN');
    await fixture.whenStable();
    expect(notice()).toContain('projects.type.description.KANBAN');
    expect(notice()).toContain('project.settings.typeChangeHidden.KANBAN');
    expect(el('kn-project-settings-type-description')!.getAttribute('data-appearance')).toBe(
      'warning',
    );
  });

  it('archives after confirmation', async () => {
    await show(base);
    el('kn-project-settings-archive-button')!.click();
    expect(confirm).toHaveBeenCalledTimes(1);
    expect((confirm.mock.calls[0][1] as { data: { yes: string } }).data.yes).toBe(
      'project.settings.archive',
    );
    http.expectOne('/api/v1/projects/5/archive').flush({ ...base, archived: true });
    await fixture.whenStable();
    expect(context.project()?.archived).toBe(true);
    expect(el('kn-project-settings-save-button')).toBeNull();
  });

  it('deletes for the owner and unarchives for an admin', async () => {
    await show({ ...base, owned: true });
    el('kn-project-settings-delete-button')!.click();
    expect(http.expectOne('/api/v1/projects/5').request.method).toBe('DELETE');

    await show({ ...base, archived: true }, true);
    expect(el('kn-project-settings-unarchive-button')).toBeTruthy();
    expect(el('kn-project-settings-archive-button')).toBeNull();
  });
});
