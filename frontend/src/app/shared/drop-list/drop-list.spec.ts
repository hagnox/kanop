// SPDX-License-Identifier: AGPL-3.0-only
import {
  CdkDrag,
  CdkDragDrop,
  CdkDragEnd,
  CdkDragStart,
  CdkDropList,
} from '@angular/cdk/drag-drop';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService } from '@taiga-ui/core';
import { of } from 'rxjs';
import { DRAG_CLASSES, DragSession } from '../../core/drag/drag-session';
import { DRAG_CONFIG, DropList } from './drop-list';

@Component({
  imports: [CdkDrag, CdkDropList, DropList],
  template: `
    <ul cdkDropList knDropList [knDropListData]="data()" (knDropped)="dropped.push($event)">
      @for (item of items(); track item) {
        <li cdkDrag [cdkDragData]="item">{{ item }}</li>
      }
    </ul>
  `,
})
class Host {
  readonly data = signal({ column: 1 });
  readonly items = signal(['a', 'b']);
  readonly dropped: CdkDragDrop<{ column: number }, { column: number }>[] = [];
}

describe('DropList', () => {
  const open = vi.fn(() => of(undefined));

  beforeEach(() => {
    open.mockClear();
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: { common: { dropCancelled: 'Cancelled' } } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [{ provide: TuiNotificationService, useValue: { open } }],
    });
  });

  function setup() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    TestBed.tick();
    const list = fixture.debugElement.query(By.directive(CdkDropList));
    const drags = fixture.debugElement
      .queryAll(By.directive(CdkDrag))
      .map((item) => item.injector.get(CdkDrag));
    return {
      fixture,
      host: fixture.componentInstance,
      element: list.nativeElement as HTMLElement,
      dropList: list.injector.get(CdkDropList),
      drags,
      session: TestBed.inject(DragSession),
    };
  }

  function drop(
    dropList: CdkDropList,
    isPointerOverContainer: boolean,
  ): CdkDragDrop<{ column: number }> {
    dropList.element.nativeElement.getBoundingClientRect = () => new DOMRect(100, 100, 200, 300);
    const event = {
      currentIndex: 1,
      previousIndex: 0,
      container: dropList,
      dropPoint: isPointerOverContainer ? { x: 150, y: 200 } : { x: 10, y: 10 },
    } as unknown as CdkDragDrop<{ column: number }>;
    dropList.dropped.emit(event);
    return event;
  }

  afterEach(() => TestBed.inject(DragSession).stop());

  it('gives every card of the list the shared preview options', () => {
    const { drags } = setup();

    expect(drags).toHaveLength(2);
    for (const drag of drags) {
      expect(drag.previewClass).toBe(DRAG_CONFIG.previewClass);
      expect(drag.previewContainer).toBe('parent');
    }
  });

  it('passes its data to the CDK list', () => {
    const { fixture, host, dropList } = setup();
    expect(dropList.data).toEqual({ column: 1 });

    host.data.set({ column: 2 });
    fixture.detectChanges();

    expect(dropList.data).toEqual({ column: 2 });
  });

  it('emits drops released over a list only', () => {
    const { host, dropList } = setup();

    const accepted = drop(dropList, true);
    drop(dropList, false);

    expect(host.dropped).toEqual([accepted]);
  });

  it('announces a drop released over nothing instead of losing it silently', () => {
    const { dropList } = setup();

    drop(dropList, false);

    expect(open).toHaveBeenCalledWith('Cancelled', { appearance: 'warning' });
  });

  it('drops nothing after Escape', () => {
    const { host, dropList, drags } = setup();
    drags[0].started.emit({ source: drags[0] } as CdkDragStart);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    drags[0].ended.emit({ source: drags[0] } as CdkDragEnd);
    drop(dropList, true);

    expect(host.dropped).toEqual([]);
    expect(open).not.toHaveBeenCalled();
  });

  it('starts the drag session and marks itself as the source while its card is dragged', () => {
    const { fixture, element, drags } = setup();

    drags[1].started.emit({ source: drags[1] } as CdkDragStart);
    fixture.detectChanges();
    expect(document.documentElement.classList.contains(DRAG_CLASSES.dragging)).toBe(true);
    expect(element.classList.contains('kn-drop-source')).toBe(true);

    drags[1].ended.emit({ source: drags[1] } as CdkDragEnd);
    fixture.detectChanges();
    expect(document.documentElement.classList.contains(DRAG_CLASSES.dragging)).toBe(false);
    expect(element.classList.contains('kn-drop-source')).toBe(false);
  });

  it('follows cards added after the first render', () => {
    const { fixture, host } = setup();
    host.items.set(['a', 'b', 'c']);
    fixture.detectChanges();
    TestBed.tick();
    const added = fixture.debugElement
      .queryAll(By.directive(CdkDrag))
      .map((item) => item.injector.get(CdkDrag))[2];

    added.started.emit({ source: added } as CdkDragStart);

    expect(document.documentElement.classList.contains(DRAG_CLASSES.dragging)).toBe(true);
  });

  it('ends a running drag when the source list goes away', () => {
    const { fixture, drags } = setup();
    drags[0].started.emit({ source: drags[0] } as CdkDragStart);
    fixture.detectChanges();

    fixture.destroy();

    expect(document.documentElement.classList.contains(DRAG_CLASSES.dragging)).toBe(false);
  });
});
