// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { mountPortals, settlePortals } from '../../../core/testing-root';
import { RetrospectiveCard as Card } from '../../../model/retrospective';
import { RetrospectiveCard } from './retrospective-card';

const card = (overrides: Partial<Card> = {}): Card => ({
  id: 7,
  column: 'keep',
  text: 'Pairing',
  votes: 1,
  voted: false,
  mine: true,
  canEdit: true,
  canDelete: true,
  edited: false,
  action: null,
  ...overrides,
});

describe('RetrospectiveCard', () => {
  let fixture: ComponentFixture<RetrospectiveCard>;
  const query = <T extends HTMLElement = HTMLElement>(testid: string): T | null =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testid}"]`);

  async function render(value: Card, canVote = true, votesLeft = 3, canAct = false) {
    await TestBed.configureTestingModule({
      imports: [
        RetrospectiveCard,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
    fixture = TestBed.createComponent(RetrospectiveCard);
    fixture.componentRef.setInput('card', value);
    fixture.componentRef.setInput('canVote', canVote);
    fixture.componentRef.setInput('votesLeft', votesLeft);
    fixture.componentRef.setInput('canAct', canAct);
    fixture.componentRef.setInput('projectKey', 'KAN');
    if (canAct) {
      mountPortals();
    }
    fixture.detectChanges();
    await fixture.whenStable();
  }

  it('edits its own text in place', async () => {
    await render(card());
    const saved: string[] = [];
    fixture.componentInstance.save.subscribe((change) => saved.push(change.text));
    query('kn-retrospective-card-7-edit')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const input = query<HTMLTextAreaElement>('kn-retrospective-card-7-input')!;
    input.value = '  More pairing ';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
    query('kn-retrospective-card-7-save')!.click();
    expect(saved).toEqual(['More pairing']);
  });

  it('shows only the count to a reader who may not vote, and no edit for the others', async () => {
    await render(card({ mine: false, canEdit: false, canDelete: false }), false);
    expect(query('kn-retrospective-card-7-vote')).toBeNull();
    expect(query('kn-retrospective-card-7-votes')).not.toBeNull();
    expect(query('kn-retrospective-card-7-edit')).toBeNull();
    expect(query('kn-retrospective-card-7-delete')).toBeNull();
    expect(query('kn-retrospective-card-7-mine')).toBeNull();
  });

  it('keeps the vote button to take a vote back when none is left', async () => {
    await render(card({ voted: true }), true, 0);
    const vote = query('kn-retrospective-card-7-vote')!;
    expect(vote.getAttribute('aria-pressed')).toBe('true');
  });

  it('offers the Scrum Master to make the card an action', async () => {
    await render(card(), true, 3, true);
    const picked: unknown[] = [];
    fixture.componentInstance.act.subscribe((change) => picked.push(change.request));
    query('kn-retrospective-card-7-act')!.click();
    await fixture.whenStable();
    await settlePortals();
    document.body
      .querySelector<HTMLElement>('[data-testid="kn-retrospective-card-7-act-recurrentTask"]')!
      .click();
    expect(picked).toEqual([{ kind: 'TASK', taskType: 'RECURRENT' }]);
  });

  it('shows the task or story a card became, with its reference', async () => {
    await render(
      card({ action: { kind: 'TASK', id: 4, uid: 12, name: 'Cache the build', sprintId: 9 } }),
      true,
      3,
      true,
    );
    expect(query('kn-retrospective-card-7-action')!.getAttribute('data-kind')).toBe('TASK');
    expect(query('kn-retrospective-card-7-act')).toBeNull();
  });
});
