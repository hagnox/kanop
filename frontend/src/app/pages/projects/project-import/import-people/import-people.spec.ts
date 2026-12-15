// SPDX-License-Identifier: AGPL-3.0-only
import { Component, signal } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { ImportFileUser } from '../../../../model/project-import';
import { ImportPeople, ImportPeopleChoice } from './import-people';

const tm: ImportFileUser = {
  fileUserId: 7,
  username: 'tm',
  firstName: 'Tom',
  lastName: 'Member',
  email: 'tm@x.io',
  teamRole: 'TEAM_MEMBER',
  projectRoles: [],
  proposedUser: null,
};
const sh: ImportFileUser = {
  ...tm,
  fileUserId: 8,
  username: 'sh',
  firstName: null,
  lastName: null,
  email: null,
  teamRole: null,
  projectRoles: ['STAKEHOLDER'],
};

@Component({
  imports: [ImportPeople],
  template: `<kn-import-people [users]="users" [(choice)]="choice" />`,
})
class Host {
  readonly users = [tm, sh];
  readonly choice = signal<ImportPeopleChoice>({
    7: { id: 3, username: 'tm', firstName: 'Tom', lastName: 'Member' },
    8: null,
  });
}

describe('ImportPeople', () => {
  let fixture: ComponentFixture<Host>;
  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        Host,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideTaiga()],
    }).compileComponents();
    fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
  });

  it('lists each person with their name, roles and chosen user', () => {
    const row = el('kn-import-people-row-7')!;
    expect(row.textContent).toContain('Tom Member');
    expect(row.textContent).toContain('tm@x.io');
    expect(row.textContent).toContain('roles.TEAM_MEMBER');
    expect(el('kn-import-people-chosen-7')!.textContent).toContain('Tom Member');
    expect(el('kn-import-people-user-7')).toBeNull();
    expect(el('kn-import-people-user-8')).toBeTruthy();
    expect(el('kn-import-people-row-8')!.textContent).toContain('roles.STAKEHOLDER');
    expect(el('kn-import-people-nobody-8')).toBeTruthy();
  });

  it('keeps a chosen user while it is being changed, until another choice', async () => {
    el('kn-import-people-change-7')!.click();
    await fixture.whenStable();
    expect(el('kn-import-people-user-7')).toBeTruthy();
    expect(el('kn-import-people-chosen-7')!.textContent).toContain('Tom Member');
    expect(fixture.componentInstance.choice()[7]?.id).toBe(3);

    el('kn-import-people-keep-7')!.click();
    await fixture.whenStable();
    expect(el('kn-import-people-user-7')).toBeNull();
    expect(fixture.componentInstance.choice()[7]?.id).toBe(3);

    el('kn-import-people-change-7')!.click();
    await fixture.whenStable();
    el('kn-import-people-set-nobody-7')!.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.choice()).toEqual({ 7: null, 8: null });
    expect(el('kn-import-people-nobody-7')).toBeTruthy();
    expect(el('kn-import-people-user-7')).toBeTruthy();
  });
});
