// SPDX-License-Identifier: AGPL-3.0-only
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { feature } from '../../core/backlog/testing';
import { FeatureNote } from './feature-note';

describe('FeatureNote', () => {
  it('shows the uid, name, story progress and state on the feature color', async () => {
    await TestBed.configureTestingModule({
      imports: [
        FeatureNote,
        TranslocoTestingModule.forRoot({
          langs: { en: { backlog: { featureState: { IN_PROGRESS: 'In progress' } } }, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
    const fixture = TestBed.createComponent(FeatureNote);
    fixture.componentRef.setInput(
      'feature',
      feature({
        uid: 7,
        name: 'Auth',
        color: '#000000',
        state: 'IN_PROGRESS',
        storyCount: 4,
        doneStoryCount: 1,
      }),
    );
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const text = (id: string) => host.querySelector(`[data-testid="${id}"]`)?.textContent?.trim();
    expect(host.querySelector('.kn-note-corner')?.textContent).toBe('7');
    expect(text('kn-feature-row-name')).toBe('Auth');
    expect(
      host.querySelector('[data-testid="kn-feature-row-name"]')?.hasAttribute('knclamphint'),
    ).toBe(true);
    expect(text('kn-feature-row-count')).toBe('1/4');
    expect(text('kn-feature-row-state')).toBe('In progress');
    expect(host.style.getPropertyValue('--kn-note-fg')).toBe('#ffffff');
    expect((host.querySelector('.bar') as HTMLElement).style.inlineSize).toBe('25%');
  });

  it('lights up when selected, with its colour on the note itself for the halo', async () => {
    await TestBed.configureTestingModule({
      imports: [FeatureNote, TranslocoTestingModule.forRoot({ langs: { en: {} } })],
      providers: [provideTaiga()],
    }).compileComponents();
    const fixture = TestBed.createComponent(FeatureNote);
    fixture.componentRef.setInput('feature', feature({ color: '#336699' }));
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.classList).not.toContain('selected');
    fixture.componentRef.setInput('selected', true);
    await fixture.whenStable();
    expect(host.classList).toContain('selected');
    expect(host.style.getPropertyValue('--kn-note-bg')).toBe('#336699');
  });

  it('grows its folded corner for a four-digit number', async () => {
    await TestBed.configureTestingModule({
      imports: [FeatureNote, TranslocoTestingModule.forRoot({ langs: { en: {} } })],
      providers: [provideTaiga()],
    }).compileComponents();
    const fixture = TestBed.createComponent(FeatureNote);
    fixture.componentRef.setInput('feature', feature({ uid: 999 }));
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.classList).not.toContain('kn-note-long-uid');
    fixture.componentRef.setInput('feature', feature({ uid: 1000 }));
    await fixture.whenStable();
    expect(host.classList).toContain('kn-note-long-uid');
  });
});
