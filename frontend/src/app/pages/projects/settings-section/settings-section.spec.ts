// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { Auth } from '../../../core/auth/auth';
import { ProjectContext } from '../../../core/project/project-context';
import { Project } from '../../../model/project';
import { SettingsSection, SettingsSectionName } from './settings-section';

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

describe('SettingsSection', () => {
  let fixture: ComponentFixture<SettingsSection>;
  let http: HttpTestingController;

  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testId}"]`);

  const show = async (section: SettingsSectionName, project: Project) => {
    await TestBed.configureTestingModule({
      imports: [
        SettingsSection,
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
        { provide: ActivatedRoute, useValue: { snapshot: { data: { section } } } },
      ],
    }).compileComponents();
    TestBed.inject(Auth).me.set({
      id: 2,
      username: 'me',
      email: 'm@x.io',
      firstName: 'M',
      lastName: 'E',
      admin: false,
    });
    TestBed.inject(ProjectContext).set(project);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(SettingsSection);
    await fixture.whenStable();
  };

  it('shows only the board columns of the project type, named like its sidebar entry', async () => {
    await show('columns', { ...base, type: 'KANBAN' });
    expect(el('kn-project-settings-title')?.textContent).toContain(
      'project.sidebar.entries.columns.KANBAN',
    );
    // The page says what it holds once, under its title: the card repeats neither.
    expect(el('kn-project-settings-title-subtitle')?.textContent).toContain(
      'settings.columns.hint',
    );
    expect(el('kn-board-columns-KANBAN')?.querySelector('h2, h3, .kn-section-hint')).toBeNull();
    const boards = http
      .match((req) => req.url === '/api/v1/projects/5/board-columns')
      .map((req) => req.request.params.get('board'));
    expect(boards).toEqual(['KANBAN']);
    expect(el('kn-board-columns-KANBAN')).toBeTruthy();
    expect(el('kn-board-columns-SCRUM')).toBeNull();
  });

  it('lists the story templates, editable for a scrum master', async () => {
    await show('templates', base);
    http.expectOne('/api/v1/projects/5/story-templates').flush([]);
    await fixture.whenStable();
    expect(el('kn-story-templates')).toBeTruthy();
    expect(el('kn-story-templates-new')).toBeTruthy();
    expect(el('kn-board-columns-SCRUM')).toBeNull();
  });

  it('lists the notes templates, editable for a scrum master only', async () => {
    await show('notes-templates', base);
    http.expectOne('/api/v1/projects/5/notes-templates').flush([]);
    await fixture.whenStable();
    expect(el('kn-project-settings-title')?.textContent).toContain(
      'project.sidebar.entries.notes-templates',
    );
    expect(el('kn-notes-templates-new')).toBeTruthy();
  });

  it('shows the notes templates read-only to a team member', async () => {
    await show('notes-templates', { ...base, myRoles: ['TEAM_MEMBER'] });
    http.expectOne('/api/v1/projects/5/notes-templates').flush([]);
    await fixture.whenStable();
    expect(el('kn-notes-templates')).toBeTruthy();
    expect(el('kn-notes-templates-new')).toBeNull();
  });

  it('sends a Kanban project member who types the notes templates address back', async () => {
    const navigate = vi.spyOn(Router.prototype, 'navigate').mockResolvedValue(true);
    await show('notes-templates', { ...base, type: 'KANBAN' });
    expect(navigate).toHaveBeenCalledWith(
      ['../general'],
      expect.objectContaining({ replaceUrl: true }),
    );
    navigate.mockRestore();
  });

  it('sends a visitor who types the repositories address back to the general page', async () => {
    const navigate = vi.spyOn(Router.prototype, 'navigate').mockResolvedValue(true);
    await show('repositories', { ...base, myRoles: [] });
    expect(navigate).toHaveBeenCalledWith(
      ['../general'],
      expect.objectContaining({ replaceUrl: true }),
    );
    navigate.mockRestore();
  });

  it('lets a scrum master manage the project tags', async () => {
    await show('tags', base);
    http.expectOne('/api/v1/projects/5/tags?includeArchived=true').flush([]);
    await fixture.whenStable();
    expect(el('kn-tag-catalog-new')).toBeTruthy();
  });

  it('sends a developer who types the tags address back to the general page', async () => {
    const navigate = vi.spyOn(Router.prototype, 'navigate').mockResolvedValue(true);
    await show('tags', { ...base, myRoles: ['TEAM_MEMBER'] });
    expect(navigate).toHaveBeenCalledWith(
      ['../general'],
      expect.objectContaining({ replaceUrl: true }),
    );
    expect(el('kn-tag-catalog')).toBeNull();
    navigate.mockRestore();
  });
});
