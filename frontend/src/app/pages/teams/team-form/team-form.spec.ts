// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AdminTestBed, byTestId, configureAdminTest } from '../../../core/admin/testing';
import { team } from '../../../core/team/testing';
import { Team } from '../../../model/team';
import { TeamForm } from './team-form';

describe('TeamForm', () => {
  let fixture: ComponentFixture<TeamForm>;
  let bed: AdminTestBed;
  let saved: Team[];
  const el = (testId: string) => byTestId(fixture.nativeElement as HTMLElement, testId);

  async function render(value: Team | null) {
    bed = await configureAdminTest(TeamForm);
    fixture = TestBed.createComponent(TeamForm);
    fixture.componentRef.setInput('team', value);
    saved = [];
    fixture.componentInstance.saved.subscribe((result) => saved.push(result));
    await fixture.whenStable();
  }

  const type = async (testId: string, value: string) => {
    const input = el(testId) as HTMLInputElement | HTMLTextAreaElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };

  const submit = async () => {
    el('kn-team-form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
  };

  afterEach(() => bed.http.verify());

  it('creates a team with a trimmed name and no empty description', async () => {
    await render(null);
    expect(el('kn-team-form-submit-button')?.textContent).toContain('teams.form.create');
    await type('kn-team-form-name-input', '  Core  ');
    await submit();
    const req = bed.http.expectOne('/api/v1/teams');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ name: 'Core', description: null });
    req.flush(team());
    expect(saved).toEqual([team()]);
    expect(bed.notify).toHaveBeenCalledWith('teams.form.created', { appearance: 'positive' });
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);
  });

  it('requires a name', async () => {
    await render(null);
    await type('kn-team-form-description-input', 'about');
    await submit();
    bed.http.expectNone('/api/v1/teams');
    expect(el('kn-team-form-name-error')?.textContent).toContain('validation.required');
  });

  it('shows TEAM_NAME_TAKEN under the name until it is edited', async () => {
    await render(null);
    await type('kn-team-form-name-input', 'Core');
    await submit();
    bed.http
      .expectOne('/api/v1/teams')
      .flush({ code: 'TEAM_NAME_TAKEN' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(el('kn-team-form-name-error')?.textContent).toContain('errors.TEAM_NAME_TAKEN');
    expect(bed.notify).not.toHaveBeenCalled();
    await type('kn-team-form-name-input', 'Core 2');
    expect(el('kn-team-form-name-error')?.textContent ?? '').not.toContain(
      'errors.TEAM_NAME_TAKEN',
    );
  });

  it('fills the team and saves its changes', async () => {
    await render(team());
    expect((el('kn-team-form-name-input') as HTMLInputElement).value).toBe('Core');
    expect((el('kn-team-form-submit-button') as HTMLButtonElement).disabled).toBe(true);
    await type('kn-team-form-description-input', 'New text');
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(true);
    await submit();
    const req = bed.http.expectOne('/api/v1/teams/4');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ name: 'Core', description: 'New text' });
    req.flush(team({ description: 'New text' }));
    expect(saved.length).toBe(1);
    expect(bed.notify).toHaveBeenCalledWith('teams.form.saved', { appearance: 'positive' });
  });

  it('reports other failures in a toast', async () => {
    await render(team());
    await type('kn-team-form-name-input', 'Other');
    await submit();
    bed.http
      .expectOne('/api/v1/teams/4')
      .flush({ code: 'FORBIDDEN' }, { status: 403, statusText: 'Forbidden' });
    expect(bed.notify).toHaveBeenCalledWith('errors.UNKNOWN', {
      appearance: 'negative',
      label: 'teams.form.failed',
    });
  });
});
