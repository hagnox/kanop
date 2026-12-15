// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';
import { of } from 'rxjs';
import { DocSpaceMember, DocSpaceRole } from '../../../model/doc-space';
import { docSpace, spaceMember } from '../testing';
import { SpaceMembersDialog } from './space-members-dialog';

interface Internals {
  selectedUser: { set(user: DocSpaceMember['user'] | null): void };
  newRole: { set(role: DocSpaceRole): void };
  add(): void;
  changeRole(member: DocSpaceMember, role: DocSpaceRole): void;
}

describe('SpaceMembersDialog', () => {
  let fixture: ComponentFixture<SpaceMembersDialog>;
  let http: HttpTestingController;
  const confirm = vi.fn((..._args: unknown[]) => of(true));
  const notify = vi.fn((..._args: unknown[]) => of(undefined));
  const complete = vi.fn();
  const members = [spaceMember(2, 'bob', 'MANAGER'), spaceMember(3, 'carol', 'READER')];

  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  const internals = () => fixture.componentInstance as unknown as Internals;
  const url = '/api/v1/doc-spaces/3/members';

  async function setUp(canManage: boolean): Promise<void> {
    confirm.mockClear();
    notify.mockClear();
    complete.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        SpaceMembersDialog,
        TranslocoTestingModule.forRoot({
          langs: { en: { errors: { DOC_SPACE_LAST_MANAGER: 'last manager', UNKNOWN: 'unknown' } } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        { provide: TuiDialogService, useValue: { open: confirm } },
        { provide: TuiNotificationService, useValue: { open: notify } },
        {
          provide: POLYMORPHEUS_CONTEXT,
          useValue: { data: { space: docSpace(), canManage }, $implicit: { complete } },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(SpaceMembersDialog);
    await fixture.whenStable();
  }

  afterEach(() => http.verify());

  it('lets a reader see the members and their roles, without changing them', async () => {
    await setUp(false);
    http.expectOne(url).flush(members);
    await fixture.whenStable();
    expect(el('kn-space-members-row-bob')).toBeTruthy();
    expect(el('kn-space-members-role-carol')?.textContent?.trim()).toBe('spaces.roles.READER');
    expect(el('kn-space-members-add-form')).toBeNull();
    expect(el('kn-space-members-remove-button-bob')).toBeNull();
    el('kn-space-members-close-button')!.click();
    expect(complete).toHaveBeenCalled();
  });

  it('adds a member with the chosen role', async () => {
    await setUp(true);
    http.expectOne(url).flush(members);
    await fixture.whenStable();
    internals().selectedUser.set(spaceMember(4, 'dave', 'READER').user);
    internals().newRole.set('WRITER');
    internals().add();
    const request = http.expectOne(`${url}/4`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ role: 'WRITER' });
    request.flush(spaceMember(4, 'dave', 'WRITER'));
    await fixture.whenStable();
    expect(el('kn-space-members-row-dave')).toBeTruthy();
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it('keeps the saved role when the last manager would be demoted', async () => {
    await setUp(true);
    http.expectOne(url).flush(members);
    await fixture.whenStable();
    internals().changeRole(members[0], 'READER');
    http
      .expectOne(`${url}/2`)
      .flush({ code: 'DOC_SPACE_LAST_MANAGER' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    const options = notify.mock.calls[0][1] as { appearance: string };
    expect(options.appearance).toBe('negative');
    expect(notify.mock.calls[0][0]).toBe('last manager');
  });

  it('keeps the only manager from being removed or demoted', async () => {
    await setUp(true);
    http.expectOne(url).flush(members);
    await fixture.whenStable();
    expect(el('kn-space-members-remove-button-bob')).toBeNull();
    expect(el('kn-space-members-role-select-bob')).toBeNull();
    expect(el('kn-space-members-protected-bob')).toBeTruthy();
    expect(el('kn-space-members-role-select-carol')).toBeTruthy();
  });

  it('removes a member after confirmation', async () => {
    await setUp(true);
    http.expectOne(url).flush(members);
    await fixture.whenStable();
    el('kn-space-members-remove-button-carol')!.click();
    expect(confirm).toHaveBeenCalledTimes(1);
    const request = http.expectOne(`${url}/3`);
    expect(request.request.method).toBe('DELETE');
    request.flush(null);
    await fixture.whenStable();
    expect(el('kn-space-members-row-carol')).toBeNull();
  });

  it('offers a retry when the list fails to load', async () => {
    await setUp(true);
    http.expectOne(url).flush(null, { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    el('kn-space-members-retry-button')!.click();
    http.expectOne(url).flush(members);
    await fixture.whenStable();
    expect(el('kn-space-members-table')).toBeTruthy();
  });
});
