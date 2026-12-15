// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { EMPTY, of } from 'rxjs';
import { Auth } from '../../../core/auth/auth';
import { PortfolioMember, PortfolioRole } from '../../../model/portfolio';
import { portfolio } from '../testing';
import { PortfolioMembers } from './portfolio-members';

describe('PortfolioMembers', () => {
  let fixture: ComponentFixture<PortfolioMembers>;
  let http: HttpTestingController;
  const confirm = vi.fn((..._args: unknown[]) => of<unknown>(true));
  const notify = vi.fn((..._args: unknown[]) => of(undefined));

  const member = (id: number, username: string, role: PortfolioMember['role']) => ({
    user: { id, username, firstName: username, lastName: 'Doe' },
    role,
  });
  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  async function show(canManage: boolean, members: PortfolioMember[]): Promise<void> {
    notify.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        PortfolioMembers,
        TranslocoTestingModule.forRoot({
          langs: { en: { errors: { PORTFOLIO_LAST_BUSINESS_OWNER: 'keep one owner' } } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        { provide: TuiDialogService, useValue: { open: confirm } },
        { provide: TuiNotificationService, useValue: { open: notify } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PortfolioMembers);
    fixture.componentRef.setInput('portfolio', portfolio());
    fixture.componentRef.setInput('canManage', canManage);
    fixture.detectChanges();
    http.expectOne('/api/v1/portfolios/7/members').flush(members);
    http.match('/api/v1/portfolios/7/invitations').forEach((request) => request.flush([]));
    await fixture.whenStable();
  }

  it('lets a business owner remove a member and keeps the last business owner', async () => {
    await show(true, [member(1, 'alice', 'BUSINESS_OWNER'), member(2, 'bob', 'STAKEHOLDER')]);
    expect(el('kn-portfolio-members-protected-alice')).toBeTruthy();
    expect(el('kn-portfolio-invitations')).toBeTruthy();

    el('kn-portfolio-members-remove-button-bob')!.click();
    http.expectOne('/api/v1/portfolios/7/members/2').flush(null);
    await fixture.whenStable();
    expect(el('kn-portfolio-members-row-bob')).toBeNull();
  });

  it('changes a role with the list the server answers', async () => {
    await show(true, [member(1, 'alice', 'BUSINESS_OWNER'), member(2, 'bob', 'STAKEHOLDER')]);
    const table = fixture.debugElement.query((d) => d.name === 'kn-members-table');
    table.componentInstance.roleChange.emit({
      member: member(2, 'bob', 'STAKEHOLDER'),
      role: 'BUSINESS_OWNER',
    });
    const put = http.expectOne('/api/v1/portfolios/7/members/2');
    expect(put.request.body).toEqual({ role: 'BUSINESS_OWNER' });
    put.flush([member(1, 'alice', 'BUSINESS_OWNER'), member(2, 'bob', 'BUSINESS_OWNER')]);
    await fixture.whenStable();
    expect(el('kn-portfolio-members-protected-alice')).toBeNull();
  });

  it('says why the last business owner cannot leave', async () => {
    await show(true, [member(1, 'alice', 'BUSINESS_OWNER'), member(2, 'bob', 'BUSINESS_OWNER')]);
    el('kn-portfolio-members-remove-button-bob')!.click();
    http
      .expectOne('/api/v1/portfolios/7/members/2')
      .flush({ code: 'PORTFOLIO_LAST_BUSINESS_OWNER' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(notify).toHaveBeenCalledWith('keep one owner', expect.anything());
  });

  it('tells the page when the signed-in user steps down or leaves', async () => {
    await show(true, [member(1, 'alice', 'BUSINESS_OWNER'), member(2, 'bob', 'BUSINESS_OWNER')]);
    TestBed.inject(Auth).me.set({ id: 2, username: 'bob' } as never);
    const own: (PortfolioRole | null)[] = [];
    fixture.componentInstance.ownRoleChange.subscribe((role) => own.push(role));
    const table = fixture.debugElement.query((d) => d.name === 'kn-members-table');

    table.componentInstance.roleChange.emit({
      member: member(1, 'alice', 'BUSINESS_OWNER'),
      role: 'STAKEHOLDER',
    });
    http
      .expectOne('/api/v1/portfolios/7/members/1')
      .flush([member(1, 'alice', 'STAKEHOLDER'), member(2, 'bob', 'BUSINESS_OWNER')]);
    table.componentInstance.roleChange.emit({
      member: member(2, 'bob', 'BUSINESS_OWNER'),
      role: 'STAKEHOLDER',
    });
    http
      .expectOne('/api/v1/portfolios/7/members/2')
      .flush([member(1, 'alice', 'BUSINESS_OWNER'), member(2, 'bob', 'STAKEHOLDER')]);
    table.componentInstance.remove.emit(member(2, 'bob', 'STAKEHOLDER'));
    http.expectOne('/api/v1/portfolios/7/members/2').flush(null);

    expect(own).toEqual(['STAKEHOLDER', null]);
  });

  it('asks a business owner to confirm before making themselves stakeholder', async () => {
    await show(true, [member(1, 'alice', 'BUSINESS_OWNER'), member(2, 'bob', 'BUSINESS_OWNER')]);
    TestBed.inject(Auth).me.set({ id: 2, username: 'bob' } as never);
    const table = fixture.debugElement.query((d) => d.name === 'kn-members-table');
    confirm.mockClear();

    table.componentInstance.roleChange.emit({
      member: member(1, 'alice', 'BUSINESS_OWNER'),
      role: 'STAKEHOLDER',
    });
    http
      .expectOne('/api/v1/portfolios/7/members/1')
      .flush([member(1, 'alice', 'STAKEHOLDER'), member(2, 'bob', 'BUSINESS_OWNER')]);
    expect(confirm).not.toHaveBeenCalled();

    confirm.mockReturnValueOnce(EMPTY);
    table.componentInstance.roleChange.emit({
      member: member(2, 'bob', 'BUSINESS_OWNER'),
      role: 'STAKEHOLDER',
    });
    expect(confirm).toHaveBeenCalledTimes(1);
    http.expectNone('/api/v1/portfolios/7/members/2');
    fixture.detectChanges();
    expect(table.componentInstance.revision()).toBe(1);

    table.componentInstance.roleChange.emit({
      member: member(2, 'bob', 'BUSINESS_OWNER'),
      role: 'STAKEHOLDER',
    });
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(http.expectOne('/api/v1/portfolios/7/members/2').request.body).toEqual({
      role: 'STAKEHOLDER',
    });
  });

  it('shows a stakeholder the members without any action', async () => {
    await show(false, [member(1, 'alice', 'BUSINESS_OWNER'), member(2, 'bob', 'STAKEHOLDER')]);
    expect(el('kn-portfolio-members-role-bob')).toBeTruthy();
    expect(el('kn-portfolio-members-remove-button-bob')).toBeNull();
    expect(el('kn-portfolio-invitations')).toBeNull();
  });
});
