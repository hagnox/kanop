// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { Project, ProjectSummary } from '../../../model/project';
import { mountPortals, settlePortals } from '../../testing-root';
import { ProjectSwitcher } from './project-switcher';

@Component({ template: '' })
class Blank {}

const current = {
  id: 1,
  pkey: 'KAN',
  name: 'Kanop',
  privateProject: false,
  archived: false,
  type: 'SCRUM',
  myRoles: [],
} as unknown as Project;

const summary = (
  id: number,
  pkey: string,
  extra: Partial<ProjectSummary> = {},
): ProjectSummary => ({
  id,
  pkey,
  name: `Project ${pkey}`,
  privateProject: false,
  archived: false,
  type: 'SCRUM',
  myRoles: [],
  team: { id: 1, name: 'Team' },
  ...extra,
});

describe('ProjectSwitcher', () => {
  let fixture: ComponentFixture<ProjectSwitcher>;
  let http: HttpTestingController;
  /** The button lives in the fixture, the list in the Taiga portal. */
  const el = (testId: string) => {
    const selector = `[data-testid="${testId}"]`;
    return (
      (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(selector) ??
      document.querySelector<HTMLElement>(selector)
    );
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        ProjectSwitcher,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              project: {
                switcher: {
                  header: 'Switch project',
                  headerPage: 'Switch project – stays on {{ page }}',
                },
                tabs: { board: 'Task board' },
              },
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([{ path: '**', component: Blank }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ProjectSwitcher);
    fixture.componentRef.setInput('project', current);
    fixture.componentRef.setInput('page', 'board');
    await fixture.whenStable();
    mountPortals();
    // Mounting the Taiga root replaces the fixture's root element: attach it again so it can focus.
    document.body.appendChild(fixture.nativeElement);
  });

  afterEach(() => http.verify());

  async function open(projects: ProjectSummary[]): Promise<void> {
    el('kn-project-switcher-button')!.click();
    await settlePortals();
    http.expectOne('/api/v1/projects?scope=mine').flush(projects);
    await settlePortals();
  }

  it('is a Projects list button that names the open project to assistive technologies', async () => {
    const button = el('kn-project-switcher-button')!;
    expect(button.textContent?.trim()).toBe('project.switcher.label');
    expect(button.getAttribute('aria-label')).toBe('project.switcher.buttonIn');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(button.getAttribute('aria-haspopup')).toBe('dialog');
    await open([]);
    expect(button.getAttribute('aria-expanded')).toBe('true');
  });

  it('lists the projects with the current one checked, private ones locked, then All projects', async () => {
    await open([current, summary(7, 'OPS', { privateProject: true })]);
    expect(el('kn-project-switcher-header')?.textContent?.trim()).toBe(
      'Switch project – stays on Task board',
    );
    const list = document.querySelector('tui-data-list')!;
    expect(list.getAttribute('role')).toBe('listbox');
    const header = el('kn-project-switcher-header')!;
    expect(header.id).not.toBe('');
    expect(list.getAttribute('aria-labelledby')).toBe(header.id);
    expect(list.closest('tui-dropdown')?.getAttribute('role')).toBe('dialog');
    expect(list.closest('tui-dropdown')?.getAttribute('aria-labelledby')).toBe(header.id);
    const options = Array.from(list.querySelectorAll('[tuiOption]')).map((option) =>
      option.getAttribute('data-testid'),
    );
    expect(options).toEqual([
      'kn-project-switcher-option-1',
      'kn-project-switcher-option-7',
      'kn-project-switcher-all',
    ]);
    expect(list.querySelector('[tuiOption]')?.getAttribute('role')).toBe('option');
    expect(el('kn-project-switcher-option-1')?.getAttribute('aria-current')).toBe('true');
    expect(el('kn-project-switcher-current-1')).toBeTruthy();
    expect(el('kn-project-switcher-current-7')).toBeNull();
    expect(el('kn-project-switcher-private-7')).toBeTruthy();
    expect(el('kn-project-switcher-private-1')).toBeNull();
    expect(el('kn-project-switcher-all')?.getAttribute('href')).toBe('/projects');
  });

  it('lists the open project first when the user is not one of its members', async () => {
    await open([summary(7, 'OPS')]);
    expect(
      el('kn-project-switcher-option-1')?.nextElementSibling?.getAttribute('data-testid'),
    ).toBe('kn-project-switcher-option-7');
  });

  it('opens the same page in the chosen project, without the item state', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/projects/KAN/board?sprint=S3&task=9');
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    await open([current, summary(7, 'OPS')]);
    el('kn-project-switcher-option-7')!.click();
    expect(navigate).toHaveBeenCalledWith('/projects/OPS/board');
  });

  it('opens the home of a project that has no such page', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/projects/KAN/board');
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    await open([current, summary(8, 'FLOW', { type: 'KANBAN' })]);
    el('kn-project-switcher-option-8')!.click();
    expect(navigate).toHaveBeenCalledWith('/projects/FLOW');
  });

  it('outside a project, lists the projects with none checked and opens the chosen one', async () => {
    fixture.componentRef.setInput('project', null);
    await fixture.whenStable();
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/teams/3');
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    expect(el('kn-project-switcher-button')!.getAttribute('aria-label')).toBeNull();
    await open([summary(7, 'OPS')]);
    expect(el('kn-project-switcher-current-7')).toBeNull();
    el('kn-project-switcher-option-7')!.click();
    expect(navigate).toHaveBeenCalledWith('/projects/OPS');
  });

  it('only closes the list when the open project is chosen, focus back on the button', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');
    await open([current]);
    el('kn-project-switcher-option-1')!.click();
    await settlePortals();
    expect(navigate).not.toHaveBeenCalled();
    expect(el('kn-project-switcher-panel')).toBeNull();
    expect(document.activeElement).toBe(el('kn-project-switcher-button'));
  });

  /** Taiga's autofocus runs in a microtask after the option is rendered. */
  async function focusSettled(): Promise<void> {
    await settlePortals();
    await new Promise((resolve) => setTimeout(resolve));
  }

  it('moves the focus to the open project when the list opens, arrows move through it', async () => {
    await open([current, summary(7, 'OPS')]);
    await focusSettled();
    expect(document.activeElement).toBe(el('kn-project-switcher-option-1'));
    el('kn-project-switcher-option-1')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
    );
    expect(document.activeElement).toBe(el('kn-project-switcher-option-7'));
  });

  it('closes on Escape and gives the focus back to the button', async () => {
    await open([current, summary(7, 'OPS')]);
    await focusSettled();
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    await settlePortals();
    expect(el('kn-project-switcher-panel')).toBeNull();
    expect(document.activeElement).toBe(el('kn-project-switcher-button'));
  });

  it('gives the focus back to the button when All projects is chosen', async () => {
    await open([current]);
    el('kn-project-switcher-all')!.click();
    await settlePortals();
    expect(el('kn-project-switcher-panel')).toBeNull();
    expect(document.activeElement).toBe(el('kn-project-switcher-button'));
  });

  it('focuses the switcher rebuilt in the chosen project', async () => {
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    await open([current, summary(7, 'OPS')]);
    el('kn-project-switcher-option-7')!.click();
    await settlePortals();
    fixture.destroy();
    const next = TestBed.createComponent(ProjectSwitcher);
    next.componentRef.setInput('project', { ...current, id: 7, pkey: 'OPS' });
    await next.whenStable();
    const button = (next.nativeElement as HTMLElement).querySelector(
      '[data-testid="kn-project-switcher-button"]',
    );
    expect(document.activeElement).toBe(button);
  });

  it('offers a retry when the projects cannot be loaded', async () => {
    el('kn-project-switcher-button')!.click();
    await settlePortals();
    expect(el('kn-project-switcher-loading')).toBeTruthy();
    http
      .expectOne('/api/v1/projects?scope=mine')
      .flush(null, { status: 500, statusText: 'Server Error' });
    await settlePortals();
    expect(el('kn-project-switcher-error')).toBeTruthy();
    el('kn-project-switcher-retry-button')!.click();
    http.expectOne('/api/v1/projects?scope=mine').flush([current]);
    await settlePortals();
    expect(el('kn-project-switcher-option-1')).toBeTruthy();
  });
});
