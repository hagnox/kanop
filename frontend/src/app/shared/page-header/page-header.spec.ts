// SPDX-License-Identifier: AGPL-3.0-only
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDataList, provideTaiga } from '@taiga-ui/core';
import { ProjectContext } from '../../core/project/project-context';
import { mountPortals, settlePortals } from '../../core/testing-root';
import { Project } from '../../model/project';
import { PageCrumb, PageHeader } from './page-header';
import { PageMenu } from './page-menu';
import { PageToolbar } from './page-toolbar';

const PROJECT: Project = {
  id: 5,
  pkey: 'KAN',
  name: 'Kanop',
  description: null,
  startDate: null,
  endDate: null,
  privateProject: false,
  archived: false,
  planningPoker: 'FIBONACCI',
  owner: { id: 1, username: 'o', firstName: 'O', lastName: 'O' },
  myRoles: [],
  owned: false,
  team: { id: 1, name: 'Team' },
};

@Component({
  imports: [PageHeader, PageMenu, PageToolbar, TuiDataList],
  template: `
    <kn-page-header
      [heading]="heading()"
      testId="kn-title"
      [window]="window()"
      [crumbs]="crumbs()"
      [subtitle]="subtitle()"
    >
      @if (custom()) {
        <span knPageTitle data-testid="kn-custom-title">Sprint 3</span>
      }
      <button knPageActions type="button" data-testid="kn-action">New</button>
      @if (withMenu()) {
        <ng-template knPageMenu>
          <tui-data-list>
            <button tuiOption type="button" data-testid="kn-item" (click)="picked.set(true)">
              Import
            </button>
          </tui-data-list>
        </ng-template>
      }
      @if (withToolbar()) {
        <kn-page-toolbar data-testid="kn-toolbar">filters</kn-page-toolbar>
      }
    </kn-page-header>
  `,
})
class Host {
  readonly heading = signal('Backlog');
  readonly window = signal<string | null>(null);
  readonly crumbs = signal<PageCrumb[]>([]);
  readonly subtitle = signal<string | null>(null);
  readonly custom = signal(false);
  readonly withMenu = signal(false);
  readonly withToolbar = signal(false);
  readonly picked = signal(false);
}

describe('PageHeader', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        Host,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              pageHeader: { projects: 'Projects', more: 'More actions' },
              project: { tabs: { board: 'Task board', members: 'Members' } },
              admin: { title: 'Administration' },
            },
            fr: {},
          },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga(), provideRouter([{ path: 'projects/:id/:page', component: Host }])],
    }).compileComponents();
  });

  async function render(setup: (host: Host) => void = () => undefined) {
    const fixture = TestBed.createComponent(Host);
    setup(fixture.componentInstance);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const query = <T extends HTMLElement = HTMLElement>(id: string) =>
      root.querySelector<T>(`[data-testid="${id}"]`);
    return { fixture, root, query };
  }

  it('shows the title and the actions, no breadcrumb, menu or toolbar outside a project', async () => {
    const { query } = await render();
    expect(query('kn-title')?.tagName).toBe('H1');
    expect(query('kn-title')?.textContent?.trim()).toBe('Backlog');
    expect(query('kn-action')).not.toBeNull();
    expect(query('kn-page-breadcrumbs')).toBeNull();
    expect(query('kn-page-menu-button')).toBeNull();
    expect(query('kn-toolbar')).toBeNull();
  });

  it('starts the breadcrumb with Projects, the open project and its window', async () => {
    TestBed.inject(ProjectContext).set(PROJECT);
    const { query, root } = await render((host) => host.window.set('board'));
    const links = [...root.querySelectorAll('[data-testid="kn-page-breadcrumbs"] a')];
    expect(links.map((link) => link.textContent?.trim())).toEqual([
      'Projects',
      'Kanop',
      'Task board',
    ]);
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/projects',
      '/projects/KAN',
      '/projects/KAN/board',
    ]);
    expect(query('kn-page-crumb-project')).not.toBeNull();
    expect(query('kn-page-crumb-board')).not.toBeNull();
  });

  it("ends the project levels with the route's window when the page names none", async () => {
    TestBed.inject(ProjectContext).set(PROJECT);
    const harness = await RouterTestingHarness.create('/projects/5/members');
    const links = [
      ...harness.routeNativeElement!.querySelectorAll('[data-testid="kn-page-breadcrumbs"] a'),
    ];
    expect(links.map((link) => link.textContent?.trim())).toEqual(['Projects', 'Kanop', 'Members']);
    expect(links[2].getAttribute('href')).toBe('/projects/KAN/members');
  });

  it('adds no window level on a route that is not a project window', async () => {
    TestBed.inject(ProjectContext).set(PROJECT);
    const harness = await RouterTestingHarness.create('/projects/5/unknown');
    const links = [
      ...harness.routeNativeElement!.querySelectorAll('[data-testid="kn-page-breadcrumbs"] a'),
    ];
    expect(links.map((link) => link.textContent?.trim())).toEqual(['Projects', 'Kanop']);
  });

  it('shows the given crumbs outside a project', async () => {
    const { root } = await render((host) =>
      host.crumbs.set([{ key: 'admin.title', link: '/admin', testId: 'kn-crumb' }]),
    );
    const links = [...root.querySelectorAll('[data-testid="kn-page-breadcrumbs"] a')];
    expect(links.map((link) => link.getAttribute('data-testid'))).toEqual(['kn-crumb']);
    expect(links[0].getAttribute('href')).toBe('/admin');
    expect(links[0].textContent?.trim()).toBe('Administration');
  });

  it('shows a subtitle and projected title content', async () => {
    const { query } = await render((host) => {
      host.subtitle.set('Administration');
      host.heading.set('');
      host.custom.set(true);
    });
    expect(query('kn-custom-title')?.textContent).toBe('Sprint 3');
    expect(query('kn-title')?.textContent).not.toContain('Backlog');
    expect(query('kn-title-subtitle')?.textContent).toBe('Administration');
    expect(query('kn-title')?.contains(query('kn-title-subtitle'))).toBe(false);
  });

  it('opens the "..." menu, closes it after an item is clicked and focuses its button', async () => {
    const { fixture, query } = await render((host) => host.withMenu.set(true));
    mountPortals();
    document.body.appendChild(fixture.nativeElement);
    const button = query('kn-page-menu-button')!;
    expect(button.getAttribute('aria-label')).toBe('More actions');
    button.click();
    await settlePortals();
    document.querySelector<HTMLElement>('[data-testid="kn-item"]')!.click();
    await settlePortals();
    expect(fixture.componentInstance.picked()).toBe(true);
    expect(document.querySelector('[data-testid="kn-item"]')).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it('renders the toolbar row as a window bar after the title row', async () => {
    const { query } = await render((host) => host.withToolbar.set(true));
    const toolbar = query('kn-toolbar')!;
    expect(toolbar.classList).toContain('kn-window-bar');
    expect(query('kn-page-header')!.compareDocumentPosition(toolbar)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });
});
