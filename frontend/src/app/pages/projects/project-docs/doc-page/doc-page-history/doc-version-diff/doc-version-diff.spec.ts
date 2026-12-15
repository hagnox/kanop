// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { DocPageDiff } from '../../../../../../model/doc';
import { DocVersionDiff } from './doc-version-diff';

const DIFF: DocPageDiff = {
  from: 1,
  to: 2,
  titleChanged: true,
  lines: [
    { kind: 'SAME', oldNumber: 1, newNumber: 1, text: '# Start', count: null },
    { kind: 'SKIPPED', oldNumber: null, newNumber: null, text: '', count: 12 },
    { kind: 'REMOVED', oldNumber: 15, newNumber: null, text: 'old line', count: null },
    { kind: 'ADDED', oldNumber: null, newNumber: 15, text: 'new line', count: null },
  ],
};

describe('DocVersionDiff', () => {
  let fixture: ComponentFixture<DocVersionDiff>;
  const el = (testId: string) =>
    fixture.nativeElement.querySelector(`[data-testid="${testId}"]`) as HTMLElement | null;
  const all = (testId: string) =>
    Array.from(
      fixture.nativeElement.querySelectorAll(`[data-testid="${testId}"]`),
    ) as HTMLElement[];

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        DocVersionDiff,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              docs: {
                history: {
                  folded: '{{count}} unchanged lines',
                  omitted: '{{count}} more lines not shown',
                  added: 'Added:',
                  removed: 'Removed:',
                  summary: '{{added}} added, {{removed}} removed',
                },
              },
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [provideTaiga()],
    });
    fixture = TestBed.createComponent(DocVersionDiff);
  });

  async function render(diff: DocPageDiff) {
    fixture.componentRef.setInput('diff', diff);
    fixture.componentRef.setInput('fromTitle', 'Guide');
    fixture.componentRef.setInput('toTitle', 'User guide');
    fixture.detectChanges();
    await fixture.whenStable();
  }

  it('colours removed and added lines and folds unchanged runs', async () => {
    await render(DIFF);
    const removed = el('kn-doc-diff-line-removed')!;
    const added = el('kn-doc-diff-line-added')!;
    expect(removed.classList).toContain('line_removed');
    expect(removed.textContent).toContain('old line');
    expect(removed.textContent).toContain('Removed:');
    expect(added.classList).toContain('line_added');
    expect(added.textContent).toContain('+');
    expect(el('kn-doc-diff-fold')?.textContent).toContain('12 unchanged lines');
    expect(all('kn-doc-diff-line-same')).toHaveLength(1);
    expect(el('kn-doc-diff-summary')?.textContent).toContain('1 added, 1 removed');
  });

  it('ends a diff cut by the server with the number of lines left out', async () => {
    await render({
      ...DIFF,
      lines: [
        ...DIFF.lines,
        { kind: 'OMITTED', oldNumber: null, newNumber: null, text: '', count: 55000 },
      ],
    });
    const omitted = el('kn-doc-diff-omitted')!;
    expect(omitted.classList).toContain('fold');
    expect(omitted.textContent).toContain('55000 more lines not shown');
    expect(all('kn-doc-diff-fold')).toHaveLength(1);
  });

  it('shows the old and new titles when the title changed', async () => {
    await render(DIFF);
    const title = el('kn-doc-diff-title')!;
    expect(title.querySelector('.line_removed')?.textContent).toContain('Guide');
    expect(title.querySelector('.line_added')?.textContent).toContain('User guide');
  });

  it('hides the title block when only the body changed', async () => {
    await render({ ...DIFF, titleChanged: false });
    expect(el('kn-doc-diff-title')).toBeNull();
  });

  it('says there is no visible change when every line is the same', async () => {
    await render({
      from: 1,
      to: 2,
      titleChanged: false,
      lines: [{ kind: 'SAME', oldNumber: 1, newNumber: 1, text: 'a', count: null }],
    });
    expect(el('kn-doc-diff-unchanged')).toBeTruthy();
    expect(el('kn-doc-diff-body')).toBeNull();
  });

  it('shows a title-only change without a body block', async () => {
    await render({
      from: 1,
      to: 2,
      titleChanged: true,
      lines: [{ kind: 'SAME', oldNumber: 1, newNumber: 1, text: 'a', count: null }],
    });
    expect(el('kn-doc-diff-unchanged')).toBeNull();
    expect(el('kn-doc-diff-title')).toBeTruthy();
    expect(el('kn-doc-diff-body')).toBeNull();
    expect(el('kn-doc-diff-summary')).toBeNull();
    expect(el('kn-doc-diff-same-body')).toBeTruthy();
  });
});
