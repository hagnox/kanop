// SPDX-License-Identifier: AGPL-3.0-only
import { TuiTreeItem } from '@taiga-ui/kit';
import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { DocTreeController } from './doc-tree-controller';
import { buildTree } from '../doc-tree-model';
import { SAMPLE_PAGES } from '../testing';

@Component({
  imports: [DocTreeController],
  template: `<div [knDocTreeController]="open()" (toggled)="toggled.push($event.page.id)"></div>`,
})
class Host {
  readonly open = signal<ReadonlySet<number>>(new Set([1]));
  readonly toggled: number[] = [];
}

describe('DocTreeController', () => {
  it('reads the open state from the ids and tells the items again when they change', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const controller = fixture.debugElement.children[0].injector.get(DocTreeController);
    const [guide, notes] = buildTree(SAMPLE_PAGES);
    const item = { checkChanges: vi.fn() } as unknown as TuiTreeItem;
    const other = { checkChanges: vi.fn() } as unknown as TuiTreeItem;
    controller.register(item, guide);
    controller.register(other, notes);
    await Promise.resolve();
    expect(item.checkChanges).toHaveBeenCalledTimes(1);
    expect(controller.isExpanded(item)).toBe(true);
    expect(controller.isExpanded(other)).toBe(false);

    fixture.componentInstance.open.set(new Set([5]));
    TestBed.tick();
    expect(item.checkChanges).toHaveBeenCalledTimes(2);
    expect(controller.isExpanded(other)).toBe(true);

    controller.toggle(item);
    expect(fixture.componentInstance.toggled).toEqual([1]);
    controller.unregister(item);
    expect(controller.isExpanded(item)).toBe(false);
  });
});
