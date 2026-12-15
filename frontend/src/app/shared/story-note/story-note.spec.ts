// SPDX-License-Identifier: AGPL-3.0-only
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { feature, story } from '../../core/backlog/testing';
import { StoryNote } from './story-note';

describe('StoryNote', () => {
  async function render(overrides = {}, withFeature = false, selected = false, key?: string) {
    await TestBed.configureTestingModule({
      imports: [
        StoryNote,
        TranslocoTestingModule.forRoot({
          langs: {
            en: { storyNote: { effort: 'Effort {{value}}', effortLabel: 'Effort' } },
            fr: {},
          },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
    const fixture = TestBed.createComponent(StoryNote);
    fixture.componentRef.setInput('story', story({ uid: 42, name: 'Upload', ...overrides }));
    if (withFeature) {
      fixture.componentRef.setInput('feature', feature({ color: '#7a1f1f' }));
    }
    fixture.componentRef.setInput('selected', selected);
    if (key) {
      fixture.componentRef.setInput('key', key);
    }
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the type icon, uid, name, effort and state on a neutral card without band', async () => {
    const host = await render({ effort: 3, taskCount: 2 });
    expect(host.classList).toContain('kn-card');
    expect(host.querySelector('.uid')?.textContent).toBe('42');
    expect(
      host.querySelector('[data-testid="kn-story-row-type"]')?.getAttribute('aria-label'),
    ).toBe('backlog.type.USER_STORY');
    expect(host.querySelector('[data-testid="kn-story-row-name"]')?.textContent).toBe('Upload');
    expect(host.querySelector('[data-testid="kn-story-row-effort"]')?.textContent).toBe('Effort 3');
    expect(host.querySelector('[data-testid="kn-story-row-tasks"]')?.textContent).toContain('2');
    expect(host.style.getPropertyValue('--kn-card-band')).toBe('');
    expect(host.querySelector('[data-testid="kn-story-row-feature"]')).toBeNull();
  });

  it('shows a paperclip with the number of attached files, none without', async () => {
    const host = await render({ attachmentCount: 2 });
    const counter = host.querySelector('[data-testid="kn-story-row-attachments"]');
    expect(counter?.querySelector('tui-icon')?.getAttribute('icon')).toBe('@tui.paperclip');
    expect(counter?.textContent).toContain('2');
    expect(counter?.querySelector('.kn-visually-hidden')?.textContent).toContain(
      'details.counts.filesOther',
    );
    TestBed.resetTestingModule();
    const without = await render({ attachmentCount: 0 });
    expect(without.querySelector('[data-testid="kn-story-row-attachments"]')).toBeNull();
  });

  it("is filled with the story's own colour and readable text, the feature chip stays", async () => {
    const host = await render({ color: '#22C55E' }, true);
    expect(host.classList).toContain('kn-card-owned');
    expect(host.style.getPropertyValue('--kn-card-own')).toBe('#22c55e');
    expect(host.style.getPropertyValue('--kn-note-fg')).toBe('#000000');
    expect(host.querySelector('[data-testid="kn-story-row-feature"]')).not.toBeNull();
    TestBed.resetTestingModule();
    const navy = await render({ color: '#1f2a5c' });
    expect(navy.style.getPropertyValue('--kn-note-fg')).toBe('#ffffff');
  });

  it('is not filled for a story without a colour', async () => {
    const host = await render({ color: null });
    expect(host.classList).not.toContain('kn-card-owned');
    expect(host.style.getPropertyValue('--kn-card-own')).toBe('');
    expect(host.style.getPropertyValue('--kn-note-fg')).toBe('');
  });

  it('shows the full key instead of the uid when given', async () => {
    const host = await render({}, false, false, 'KAN-42');
    expect(host.querySelector('[data-testid="kn-story-row-key"]')?.textContent).toBe('KAN-42');
  });

  it('lights up when selected', async () => {
    expect((await render({}, true)).classList).not.toContain('selected');
    TestBed.resetTestingModule();
    expect((await render({}, true, true)).classList).toContain('selected');
  });

  it('takes the feature colour as its band and shows the feature chip', async () => {
    const host = await render({}, true);
    expect(host.style.getPropertyValue('--kn-card-band')).toBe('#7a1f1f');
    expect(host.querySelector('[data-testid="kn-story-row-feature"]')?.textContent?.trim()).toBe(
      'Authentication',
    );
  });

  it('keeps hostile content whole: 80-char name, 40-char word, effort 999.5, long tags', async () => {
    const name = `${'N'.repeat(40)} ${'w'.repeat(40)}`;
    const tags = ['t'.repeat(30), 'u'.repeat(30), 'v'.repeat(30), 'extra'];
    const host = await render({ name, effort: 999.5, tags });
    const label = host.querySelector('[data-testid="kn-story-row-name"]') as HTMLElement;
    expect(label.textContent).toBe(name);
    expect(label.hasAttribute('knclamphint')).toBe(true);
    expect(host.querySelector('[data-testid="kn-story-row-effort"]')?.textContent).toBe(
      'Effort 999.5',
    );
    expect(host.querySelectorAll('[data-testid="kn-note-tag"]').length).toBe(3);
  });
});
