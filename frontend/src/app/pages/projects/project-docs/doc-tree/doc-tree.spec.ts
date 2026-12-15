// SPDX-License-Identifier: AGPL-3.0-only
import { CdkDragDrop } from '@angular/cdk/drag-drop';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { DocPageNode } from '../../../../model/doc';
import { buildTree } from '../doc-tree-model';
import { SAMPLE_PAGES } from '../testing';
import { DocTree, DocTreeMove, DocTreeToggle } from './doc-tree';

describe('DocTree', () => {
  let fixture: ComponentFixture<DocTree>;
  const el = (id: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${id}"]`);

  async function render(
    expanded: number[],
    canWrite: boolean,
    selectedId: number | null = null,
    pages: readonly DocPageNode[] = SAMPLE_PAGES,
  ) {
    fixture.componentRef.setInput('pages', pages);
    fixture.componentRef.setInput('tree', buildTree(pages));
    fixture.componentRef.setInput('expanded', new Set(expanded));
    fixture.componentRef.setInput('home', ['/projects', 'KAN', 'docs']);
    fixture.componentRef.setInput('canWrite', canWrite);
    fixture.componentRef.setInput('selectedId', selectedId);
    await fixture.whenStable();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        DocTree,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideRouter([]), provideTaiga()],
    }).compileComponents();
    fixture = TestBed.createComponent(DocTree);
  });

  it('shows the root pages with links, and the sub-pages of the open ones', async () => {
    await render([1], false, 3);
    expect(el('kn-doc-tree-link-1')?.getAttribute('href')).toBe('/projects/KAN/docs/1');
    expect(el('kn-doc-tree-title-5')?.textContent).toBe('Notes');
    expect(el('kn-doc-tree-row-3')?.classList).toContain('row_selected');
    expect(el('kn-doc-tree-link-3')?.getAttribute('aria-current')).toBe('page');
    // The cut title's hint is described by the link, so it also shows on keyboard focus.
    expect(el('kn-doc-tree-link-1')?.id).toBe('kn-doc-tree-link-1');
    const expand = el('kn-doc-tree')!.querySelectorAll('tui-tree-item.t-children, tui-expand');
    expect(expand.length).toBeGreaterThan(0);
  });

  it('lines a top page without sub-pages up with the chevrons, when another top page has some', async () => {
    await render([], false);
    expect(el('kn-doc-tree-row-5')?.classList).toContain('row_rootLeaf');
    expect(el('kn-doc-tree-row-1')?.classList).not.toContain('row_rootLeaf');

    const flat = SAMPLE_PAGES.filter((page) => page.parentId === null);
    await render([], false, null, flat);
    expect(el('kn-doc-tree-row-5')?.classList).not.toContain('row_rootLeaf');
  });

  it('asks to toggle a page when its chevron is clicked', async () => {
    await render([], false);
    const toggles: DocTreeToggle[] = [];
    fixture.componentInstance.toggled.subscribe((toggle) => toggles.push(toggle));
    el('kn-doc-tree-toggle-1')!.click();
    expect(toggles).toEqual([{ pageId: 1, open: true }]);
  });

  it('hides the page menu from readers and offers it to writers', async () => {
    await render([1], false);
    expect(el('kn-doc-tree-menu-1')).toBeNull();
    await render([1], true);
    expect(el('kn-doc-tree-menu-1')?.getAttribute('aria-label')).toBe('docs.tree.actions');
  });

  it('emits the menu actions for the page', async () => {
    await render([], true);
    const picked: string[] = [];
    const instance = fixture.componentInstance;
    instance.create.subscribe((page) => picked.push(`create ${page.id}`));
    instance.rename.subscribe((page) => picked.push(`rename ${page.id}`));
    instance.moveTo.subscribe((page) => picked.push(`move ${page.id}`));
    instance.remove.subscribe((page) => picked.push(`delete ${page.id}`));
    const run = (action: string, page: DocPageNode) =>
      (instance as unknown as { run(action: string, page: DocPageNode): void }).run(action, page);
    for (const action of ['create', 'rename', 'moveTo', 'delete']) {
      run(action, SAMPLE_PAGES[4]);
    }
    expect(picked).toEqual(['create 5', 'rename 5', 'move 5', 'delete 5']);
  });

  it('turns a drop over the middle of a row into a move under that page', async () => {
    await render([1], true);
    const moves: DocTreeMove[] = [];
    fixture.componentInstance.moved.subscribe((move) => moves.push(move));
    const rows = el('kn-doc-tree')!.querySelectorAll<HTMLElement>('[data-doc-row]');
    rows.forEach((row) => {
      const top = Number(row.dataset['pageId']) * 40;
      row.getBoundingClientRect = () => new DOMRect(0, top, 200, 40);
    });
    const drop = (y: number) =>
      (
        fixture.componentInstance as unknown as { onDropped(event: CdkDragDrop<unknown>): void }
      ).onDropped({
        item: { data: SAMPLE_PAGES[4] },
        dropPoint: { x: 50, y },
      } as unknown as CdkDragDrop<unknown>);

    drop(2 * 40 + 20);
    expect(moves).toEqual([{ page: SAMPLE_PAGES[4], request: { parentId: 2, rank: 1 } }]);
    drop(2 * 40 + 2);
    expect(moves[1].request).toEqual({ parentId: 1, rank: 1 });
    drop(5 * 40 + 20);
    expect(moves).toHaveLength(2);
  });
});
