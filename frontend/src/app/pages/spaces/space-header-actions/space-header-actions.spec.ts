// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { computed, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { Observable, of } from 'rxjs';
import { DocSpace } from '../../../model/doc-space';
import { SpaceContext } from '../space-context';
import { docSpace } from '../testing';
import { SpaceHeaderActions } from './space-header-actions';

describe('SpaceHeaderActions', () => {
  let fixture: ComponentFixture<SpaceHeaderActions>;
  let http: HttpTestingController;
  let answer: Observable<unknown>;
  const open = vi.fn((..._args: unknown[]) => answer);
  const notify = vi.fn((..._args: unknown[]) => of(undefined));
  const space = signal<DocSpace | null>(null);
  const update = vi.fn((value: DocSpace) => space.set(value));
  const refresh = vi.fn();

  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  const internals = () =>
    fixture.componentInstance as unknown as { rename(): void; delete(): void };

  async function setUp(role: DocSpace['role']): Promise<void> {
    space.set(docSpace({ role }));
    open.mockClear();
    notify.mockClear();
    update.mockClear();
    refresh.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        SpaceHeaderActions,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        { provide: TuiDialogService, useValue: { open } },
        { provide: TuiNotificationService, useValue: { open: notify } },
        {
          provide: SpaceContext,
          useValue: {
            space,
            canManage: computed(() => space()?.role === 'MANAGER'),
            update,
            refresh,
          },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(SpaceHeaderActions);
    await fixture.whenStable();
  }

  afterEach(() => http.verify());

  it('shows the members to everyone, the space menu to managers only', async () => {
    await setUp('READER');
    expect(el('kn-space-members-button')).toBeTruthy();
    expect(el('kn-space-menu-button')).toBeNull();

    answer = of(undefined);
    el('kn-space-members-button')!.click();
    const options = open.mock.calls[0][1] as { data: { canManage: boolean } };
    expect(options.data.canManage).toBe(false);
    expect(refresh).toHaveBeenCalled();
  });

  it('renames the space and keeps the caller role', async () => {
    await setUp('MANAGER');
    expect(el('kn-space-menu-button')).toBeTruthy();
    answer = of('Guide');
    internals().rename();
    const request = http.expectOne('/api/v1/doc-spaces/3');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ name: 'Guide' });
    request.flush(docSpace({ name: 'Guide', role: null }));
    expect(update).toHaveBeenCalledWith(docSpace({ name: 'Guide', role: 'MANAGER' }));
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it('sends nothing when the name is unchanged', async () => {
    await setUp('MANAGER');
    answer = of('Handbook');
    internals().rename();
    http.expectNone('/api/v1/doc-spaces/3');
  });

  it('deletes the space after confirmation and goes back to the list', async () => {
    await setUp('MANAGER');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    answer = of(true);
    internals().delete();
    const request = http.expectOne('/api/v1/doc-spaces/3');
    expect(request.request.method).toBe('DELETE');
    request.flush(null);
    expect(navigate).toHaveBeenCalledWith(['/spaces']);
  });
});
