// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { feature } from '../../../core/backlog/testing';
import { Feature } from '../../../model/backlog';
import { FeatureList } from './feature-list';

describe('FeatureList', () => {
  let fixture: ComponentFixture<FeatureList>;

  const query = (testid: string): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testid}"]`);

  async function render(features: Feature[], canManage: boolean) {
    fixture = TestBed.createComponent(FeatureList);
    fixture.componentRef.setInput('features', features);
    fixture.componentRef.setInput('canManage', canManage);
    fixture.componentRef.setInput('canCreate', canManage);
    await fixture.whenStable();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        FeatureList,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
  });

  it('shows progress and total effort', async () => {
    await render([feature({ uid: 2, storyCount: 5, doneStoryCount: 2 })], false);
    expect(query('kn-feature-row-count')?.textContent).toContain('2/5');
    expect(query('kn-feature-row-count')?.getAttribute('aria-label')).toBe(
      'backlog.features.countHint',
    );
    expect(query('kn-feature-row-state')).toBeTruthy();
    expect(query('kn-feature-row-2-edit')).toBeNull();
  });

  it('shows the tags of a feature in its row and lines the rows up on shared columns', async () => {
    await render([feature({ uid: 2, tags: ['ux'] }), feature({ id: 3, uid: 3 })], true);
    expect(query('kn-feature-row-2-tags')?.textContent).toContain('ux');
    expect(query('kn-feature-row-3-tags')).toBeNull();
    const list = query('kn-feature-list')!;
    expect(query('kn-feature-row-2-tags')?.closest('.title')).toBeTruthy();
    expect(list.style.getPropertyValue('--kn-feature-state')).toMatch(
      /^calc\(\d+ch \+ 2\.25rem\)$/,
    );
  });

  it('renders feature notes in grid mode with the same row ids', async () => {
    fixture = TestBed.createComponent(FeatureList);
    fixture.componentRef.setInput('features', [feature({ uid: 4, name: 'Auth' })]);
    fixture.componentRef.setInput('mode', 'grid');
    fixture.componentRef.setInput('selectedId', 3);
    await fixture.whenStable();
    expect(query('kn-feature-row-4')?.querySelector('kn-feature-note.selected')).toBeTruthy();
    expect(query('kn-feature-row-name')?.textContent).toBe('Auth');
  });

  it('shows the empty state with the create action for managers only', async () => {
    await render([], true);
    expect(query('kn-feature-list-empty-create-button')).toBeTruthy();
    await render([], false);
    expect(query('kn-feature-list-empty')).toBeTruthy();
    expect(query('kn-feature-list-empty-create-button')).toBeNull();
  });

  it('emits move requests from the keyboard buttons', async () => {
    await render([feature({ id: 1, uid: 1 }), feature({ id: 2, uid: 2 })], true);
    const moves: number[] = [];
    fixture.componentInstance.move.subscribe((m) => moves.push(m.index));
    (query('kn-feature-row-2-up') as HTMLButtonElement).click();
    expect(moves).toEqual([0]);
  });

  it('lets every reader open a feature from its name', async () => {
    const opened = feature({ id: 7, uid: 3 });
    await render([opened], false);
    const seen: Feature[] = [];
    fixture.componentInstance.open.subscribe((f) => seen.push(f));
    (query('kn-feature-row-3-open') as HTMLButtonElement).click();
    expect(seen).toEqual([opened]);
    expect(query('kn-feature-row-3-open')?.textContent?.trim()).toBe(opened.name);
  });
});
