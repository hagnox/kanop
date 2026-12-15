// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { Auth } from '../../../core/auth/auth';
import { DocSpace } from '../../../model/doc-space';
import { docSpace, signedIn } from '../testing';
import { SpaceList } from './space-list';

describe('SpaceList', () => {
  let fixture: ComponentFixture<SpaceList>;
  let http: HttpTestingController;
  const open = vi.fn(() => of(docSpace({ id: 9, key: 'NEW' })));
  const notify = vi.fn(() => of(undefined));

  const all = (testId: string) =>
    Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
        `[data-testid="${testId}"]`,
      ),
    );
  const el = (testId: string) => all(testId)[0] ?? null;
  const flush = async (spaces: DocSpace[]) => {
    http.expectOne('/api/v1/doc-spaces').flush(spaces);
    await fixture.whenStable();
  };

  async function setUp(admin: boolean): Promise<void> {
    open.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        SpaceList,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([{ path: 'spaces/:key', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        { provide: Auth, useValue: { me: signal(signedIn({ admin })) } },
        { provide: TuiDialogService, useValue: { open } },
        { provide: TuiNotificationService, useValue: { open: notify } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(SpaceList);
    await fixture.whenStable();
  }

  it('lists the spaces by name with their key, role and link', async () => {
    await setUp(false);
    await flush([
      docSpace({ id: 4, key: 'OPS', name: 'Operations', role: 'READER' }),
      docSpace({ id: 3, key: 'HB', name: 'Handbook', role: 'MANAGER' }),
    ]);
    expect(all('kn-spaces-card-key').map((e) => e.textContent?.trim())).toEqual(['HB', 'OPS']);
    expect(all('kn-spaces-card-role-badge').map((e) => e.textContent?.trim())).toEqual([
      'spaces.roles.MANAGER',
      'spaces.roles.READER',
    ]);
    expect(el('kn-spaces-card-HB')?.getAttribute('href')).toBe('/spaces/HB');
    expect(el('kn-spaces-create-button')).toBeNull();
  });

  it('shows an administrator outside the space as such', async () => {
    await setUp(true);
    await flush([docSpace({ role: null })]);
    expect(el('kn-spaces-card-role-badge')?.textContent?.trim()).toBe('spaces.roles.ADMIN');
  });

  it('tells a member without space that an administrator creates them', async () => {
    await setUp(false);
    await flush([]);
    expect(el('kn-spaces-empty')?.textContent).toContain('spaces.emptyMember');
    expect(el('kn-spaces-empty-create-button')).toBeNull();
  });

  it('lets an administrator create a space and opens it', async () => {
    await setUp(true);
    await flush([]);
    expect(el('kn-spaces-empty')?.textContent).toContain('spaces.emptyAdmin');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    el('kn-spaces-empty-create-button')!.click();
    expect(open).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith(['/spaces', 'NEW']);
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it('shows the create button in the header once spaces exist', async () => {
    await setUp(true);
    await flush([docSpace()]);
    expect(el('kn-spaces-create-button')).toBeTruthy();
  });

  it('shows an error with a retry action', async () => {
    await setUp(false);
    http
      .expectOne('/api/v1/doc-spaces')
      .flush({ code: 'UNKNOWN' }, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    expect(el('kn-spaces-error')).toBeTruthy();
    el('kn-spaces-retry-button')!.click();
    await flush([docSpace()]);
    expect(el('kn-spaces-error')).toBeNull();
    expect(all('kn-spaces-card-key')).toHaveLength(1);
  });
});
