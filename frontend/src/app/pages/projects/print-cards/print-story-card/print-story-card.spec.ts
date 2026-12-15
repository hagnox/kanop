// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { feature, story } from '../../../../core/backlog/testing';
import { Story } from '../../../../model/backlog';
import { PrintStoryCard } from './print-story-card';

describe('PrintStoryCard', () => {
  let fixture: ComponentFixture<PrintStoryCard>;
  const query = (testid: string): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testid}"]`);

  async function render(item: Story, dependsOn: Story | null = null, withFeature = false) {
    await TestBed.configureTestingModule({
      imports: [
        PrintStoryCard,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
    fixture = TestBed.createComponent(PrintStoryCard);
    fixture.componentRef.setInput('story', item);
    fixture.componentRef.setInput('dependsOn', dependsOn);
    fixture.componentRef.setInput(
      'feature',
      withFeature ? feature({ name: 'Login', color: '#ff0000' }) : null,
    );
    fixture.detectChanges();
  }

  it('shows the key, name, effort, state, description, feature and dependency', async () => {
    await render(
      story({
        ref: 'KAN-4',
        name: 'Sign in',
        effort: 3,
        state: 'IN_PROGRESS',
        description: 'As a user',
      }),
      story({ ref: 'KAN-2', name: 'Accounts' }),
      true,
    );
    expect(query('kn-print-story-key')?.textContent).toBe('KAN-4');
    expect(query('kn-print-story-name')?.textContent).toBe('Sign in');
    expect(query('kn-print-story-effort')?.textContent).toContain('backlog.detail.pointsOther');
    expect(query('kn-print-story-state')?.textContent).toContain('backlog.state.IN_PROGRESS');
    expect(query('kn-print-story-description')?.textContent).toBe('As a user');
    expect(query('kn-print-story-depends')?.textContent).toContain('KAN-2 Accounts');
    expect(fixture.nativeElement.querySelector('kn-feature-chip')).not.toBeNull();
    expect(query('kn-print-story')?.classList).toContain('banded');
  });

  it('counts the acceptance tests per state, leaving out the empty states', async () => {
    await render(
      story({
        acceptanceTestCount: 4,
        acceptanceTestFailedCount: 1,
        acceptanceTestToCheckCount: 0,
      }),
    );
    const tests = query('kn-print-story-tests')?.textContent ?? '';
    expect(tests).toContain('print.testsFailedOne');
    expect(tests).toContain('print.testsSuccessOther');
    expect(tests).not.toContain('print.testsToCheck');
  });

  it('leaves out what the story does not have', async () => {
    await render(story({ effort: null, description: null }));
    expect(query('kn-print-story-effort')).toBeNull();
    expect(query('kn-print-story-description')).toBeNull();
    expect(query('kn-print-story-tests')).toBeNull();
    expect(query('kn-print-story-depends')).toBeNull();
    expect(query('kn-print-story')?.classList).not.toContain('banded');
  });
});
