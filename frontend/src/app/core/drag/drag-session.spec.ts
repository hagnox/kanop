// SPDX-License-Identifier: AGPL-3.0-only
import { DragDropRegistry } from '@angular/cdk/drag-drop';
import { TestBed } from '@angular/core/testing';
import { BLOCKER_CLASS, DRAG_CLASSES, DragSession, DropEnd, SETTLING_CLASS } from './drag-session';

describe('DragSession', () => {
  let session: DragSession;
  let registry: DragDropRegistry;
  const body = document.documentElement.classList;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    session = TestBed.inject(DragSession);
    registry = TestBed.inject(DragDropRegistry);
  });

  afterEach(() => {
    session.stop();
    window.dispatchEvent(new Event('pointermove'));
    document.querySelectorAll('.cdk-drop-list-dragging').forEach((list) => list.remove());
  });

  function dropAt(x: number, y: number): DropEnd {
    const element = document.createElement('ul');
    element.getBoundingClientRect = () => new DOMRect(100, 100, 200, 300);
    return { container: { element: { nativeElement: element } }, dropPoint: { x, y } };
  }

  function move(clientX: number, clientY: number): void {
    document.dispatchEvent(new MouseEvent('mousemove', { clientX, clientY, bubbles: true }));
  }

  const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

  function receivingList(rect = new DOMRect(100, 100, 200, 200)): HTMLElement {
    const list = document.createElement('ul');
    list.className = 'cdk-drop-list-receiving';
    list.getBoundingClientRect = vi.fn(() => rect);
    document.body.append(list);
    return list;
  }

  function escape(): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    window.dispatchEvent(event);
    return event;
  }

  it('marks the page while a drag runs and clears every class at the end', () => {
    session.start();
    expect(body.contains(DRAG_CLASSES.dragging)).toBe(true);

    escape();
    session.stop();

    expect(Object.values(DRAG_CLASSES).some((name) => body.contains(name))).toBe(false);
  });

  it('hides hints after a drop until the pointer moves, then closes the hints opened meanwhile', () => {
    const list = document.createElement('ul');
    list.className = 'cdk-drop-list';
    const card = document.createElement('li');
    list.append(card);
    document.body.append(list);
    const left = vi.fn();
    card.addEventListener('mouseleave', left);
    try {
      session.start();
      session.stop();
      expect(body.contains(SETTLING_CLASS)).toBe(true);
      expect(left).not.toHaveBeenCalled();

      window.dispatchEvent(new Event('pointermove'));

      expect(body.contains(SETTLING_CLASS)).toBe(false);
      expect(left).toHaveBeenCalled();
    } finally {
      list.remove();
    }
  });

  it('starts a new drag without the settle state of the previous drop', () => {
    session.start();
    session.stop();
    session.start();
    expect(body.contains(SETTLING_CLASS)).toBe(false);
  });

  it('does not mark a settle when no drag was running', () => {
    session.stop();
    expect(body.contains(SETTLING_CLASS)).toBe(false);
  });

  it('accepts a drop released over a list', () => {
    session.start();

    expect(session.accepts(dropAt(150, 200))).toBe(true);
    expect(session.accepts(dropAt(99, 200))).toBe(false);
    expect(session.accepts(dropAt(150, 401))).toBe(false);
  });

  it('cancels with Escape: ends the CDK drag and refuses the drop', () => {
    const released: unknown[] = [];
    const subscription = registry.pointerUp.subscribe((event) => released.push(event));
    session.start();

    const event = escape();

    expect(event.defaultPrevented).toBe(true);
    expect(released).toHaveLength(1);
    expect(body.contains(DRAG_CLASSES.cancelled)).toBe(true);
    session.stop();
    expect(session.accepts(dropAt(150, 200))).toBe(false);
    subscription.unsubscribe();
  });

  it('tells an Escape cancel from a release outside', () => {
    session.start();
    expect(session.escaped).toBe(false);
    escape();
    expect(session.escaped).toBe(true);
  });

  it('forgets the cancel at the next drag and ignores Escape outside a drag', () => {
    session.start();
    escape();
    session.stop();

    expect(escape().defaultPrevented).toBe(false);
    session.start();
    expect(session.accepts(dropAt(150, 200))).toBe(true);
  });

  it('flags the pointer leaving the list the card is in', () => {
    const list = document.createElement('ul');
    list.className = 'cdk-drop-list-dragging';
    list.getBoundingClientRect = () => new DOMRect(100, 100, 200, 200);
    document.body.append(list);
    session.start();

    move(150, 150);
    expect(body.contains(DRAG_CLASSES.outside)).toBe(false);

    move(20, 150);
    expect(body.contains(DRAG_CLASSES.outside)).toBe(true);

    move(299, 299);
    expect(body.contains(DRAG_CLASSES.outside)).toBe(false);
  });

  it('follows a quick move into another list before the CDK updates its classes', () => {
    const source = document.createElement('ul');
    source.className = 'kn-drop-source';
    source.getBoundingClientRect = () => new DOMRect(0, 0, 100, 100);
    const target = document.createElement('ul');
    target.className = 'cdk-drop-list-receiving';
    target.getBoundingClientRect = () => new DOMRect(200, 0, 100, 100);
    document.body.append(source, target);
    session.start();

    move(250, 50);
    expect(body.contains(DRAG_CLASSES.outside)).toBe(false);

    move(150, 50);
    expect(body.contains(DRAG_CLASSES.outside)).toBe(true);

    move(50, 50);
    expect(body.contains(DRAG_CLASSES.outside)).toBe(false);
    source.remove();
    target.remove();
  });

  it('flags the pointer before the CDK handles the same move', () => {
    const list = document.createElement('ul');
    list.className = 'cdk-drop-list-receiving';
    list.getBoundingClientRect = () => new DOMRect(100, 100, 200, 200);
    document.body.append(list);
    const seen: boolean[] = [];
    const cdk = () => seen.push(body.contains(DRAG_CLASSES.outside));
    document.addEventListener('mousemove', cdk, true);
    try {
      session.start();
      move(20, 150);
      move(150, 150);
      expect(seen).toEqual([true, false]);
    } finally {
      document.removeEventListener('mousemove', cdk, true);
      list.remove();
    }
  });

  it('stops following the pointer when the drag ends', () => {
    const list = document.createElement('ul');
    list.className = 'cdk-drop-list-receiving';
    list.getBoundingClientRect = () => new DOMRect(100, 100, 200, 200);
    document.body.append(list);
    session.start();
    session.stop();
    move(20, 150);
    expect(body.contains(DRAG_CLASSES.outside)).toBe(false);
    list.remove();
  });

  it('covers the page with the blocker layer while dragging, and removes it at the end', () => {
    session.start();
    const blocker = document.querySelector(`.${BLOCKER_CLASS}`);
    expect(blocker?.getAttribute('aria-hidden')).toBe('true');

    session.stop();

    expect(document.querySelector(`.${BLOCKER_CLASS}`)).toBeNull();
  });

  it('reads the list rectangles at most once per animation frame', async () => {
    const list = receivingList();
    try {
      session.start();
      move(150, 150);
      move(20, 150);
      move(160, 160);
      expect(list.getBoundingClientRect).toHaveBeenCalledTimes(1);

      await nextFrame();
      move(20, 150);

      expect(list.getBoundingClientRect).toHaveBeenCalledTimes(2);
      expect(body.contains(DRAG_CLASSES.outside)).toBe(true);
    } finally {
      list.remove();
    }
  });

  it('looks the lists up until their classes are rendered, then keeps them for the drag', async () => {
    const query = vi.spyOn(document, 'querySelectorAll');
    const lookups = () =>
      query.mock.calls.filter(([selector]) => selector.includes('cdk-drop-list-receiving')).length;
    session.start();
    move(20, 150);
    expect(body.contains(DRAG_CLASSES.outside)).toBe(false);

    await nextFrame();
    const list = receivingList();
    move(20, 150);
    await nextFrame();
    move(150, 150);

    expect(lookups()).toBe(2);
    expect(body.contains(DRAG_CLASSES.outside)).toBe(false);
    list.remove();
    query.mockRestore();
  });

  it('tells whether a drag runs', () => {
    expect(session.active()).toBe(false);
    session.start();
    expect(session.active()).toBe(true);
    session.stop();
    expect(session.active()).toBe(false);
  });

  it('leaves the grabbed card and its content so their hints close', () => {
    const card = document.createElement('li');
    const inner = document.createElement('span');
    card.append(inner);
    const left: Element[] = [];
    [card, inner].forEach((element) =>
      element.addEventListener('mouseleave', () => left.push(element)),
    );

    session.start(card);

    expect(left).toEqual([inner, card]);
  });

  it('takes the focus off a pressed card when the drag starts, not on a click', () => {
    const card = document.createElement('li');
    const button = document.createElement('button');
    card.append(button);
    document.body.append(card);
    const press = new MouseEvent('mousedown', { clientX: 10, clientY: 10 });

    button.focus();
    session.grabbed(card, press);
    move(12, 11);
    expect(document.activeElement).toBe(button);
    window.dispatchEvent(new MouseEvent('mouseup'));
    move(30, 30);
    expect(document.activeElement).toBe(button);

    session.grabbed(card, press);
    move(10, 16);
    expect(document.activeElement).not.toBe(button);
    card.remove();
  });

  describe('placeholder under the sticky header', () => {
    let header: HTMLElement;
    let placeholder: HTMLElement;
    let scrolls: number[][];
    let scrollY: number;

    beforeEach(() => {
      header = document.createElement('header');
      header.setAttribute('tuiNavigationHeader', '');
      header.style.position = 'sticky';
      header.getBoundingClientRect = () => new DOMRect(0, 0, 500, 48);
      placeholder = document.createElement('li');
      placeholder.className = 'cdk-drag-placeholder';
      document.body.append(header, placeholder);
      scrolls = [];
      vi.spyOn(window, 'scrollBy').mockImplementation(((x: number, y: number) => {
        scrolls.push([x, y]);
      }) as unknown as typeof window.scrollBy);
      scrollY = 300;
      vi.spyOn(window, 'scrollY', 'get').mockImplementation(() => scrollY);
    });

    afterEach(() => {
      header.remove();
      placeholder.remove();
      vi.restoreAllMocks();
    });

    /** Starts a drag, lets the CDK scroll the page up a little, then moves the pointer. */
    function moveOnce(): void {
      session.start();
      scrollY = 280;
      registry.pointerMove.next(new MouseEvent('mousemove', { clientX: 5, clientY: 5 }));
    }

    it('leaves the slot of a card grabbed half under the header until the page scrolls up', () => {
      placeholder.getBoundingClientRect = () => new DOMRect(0, 30, 100, 50);

      session.start();
      registry.pointerMove.next(new MouseEvent('mousemove', { clientX: 5, clientY: 5 }));

      expect(scrolls).toEqual([]);
    });

    it('scrolls the page back by the overlap plus a gap', () => {
      placeholder.getBoundingClientRect = () => new DOMRect(0, 30, 100, 50);

      moveOnce();

      expect(scrolls).toEqual([[0, -26]]);
    });

    it('leaves the page alone while the slot is below the header', () => {
      placeholder.getBoundingClientRect = () => new DOMRect(0, 60, 100, 50);

      moveOnce();

      expect(scrolls).toEqual([]);
    });

    it('leaves the slot to the slow scroll while the pointer is in the band under the bars', () => {
      placeholder.getBoundingClientRect = () => new DOMRect(0, -200, 100, 50);

      session.start();
      registry.pointerMove.next(new MouseEvent('mousemove', { clientX: 5, clientY: 70 }));

      expect(scrolls).toEqual([]);
    });

    it('leaves out a window bar that scrolls with the page (phone)', () => {
      const bar = document.createElement('div');
      bar.className = 'kn-window-bar';
      bar.getBoundingClientRect = () => new DOMRect(0, 48, 500, 50);
      document.body.append(bar);
      placeholder.getBoundingClientRect = () => new DOMRect(0, 60, 100, 50);

      moveOnce();
      bar.remove();

      expect(scrolls).toEqual([]);
    });

    it('counts the window bar stuck under the header', () => {
      const bar = document.createElement('div');
      bar.className = 'kn-window-bar';
      bar.style.position = 'sticky';
      bar.getBoundingClientRect = () => new DOMRect(0, 48, 500, 50);
      document.body.append(bar);
      placeholder.getBoundingClientRect = () => new DOMRect(0, 60, 100, 50);

      moveOnce();
      bar.remove();

      expect(scrolls).toEqual([[0, -46]]);
    });
  });

  describe('scrolling up under the sticky bars', () => {
    let bars: HTMLElement[];
    let scrolls: number[];
    let frames: FrameRequestCallback[];
    let scrollY: number;

    beforeEach(() => {
      const header = document.createElement('header');
      header.setAttribute('tuiNavigationHeader', '');
      header.style.position = 'sticky';
      header.getBoundingClientRect = () => new DOMRect(0, 0, 500, 48);
      const bar = document.createElement('div');
      bar.className = 'kn-window-bar';
      bar.style.position = 'sticky';
      bar.getBoundingClientRect = () => new DOMRect(0, 48, 500, 50);
      bars = [header, bar];
      document.body.append(...bars);
      scrolls = [];
      frames = [];
      scrollY = 300;
      vi.spyOn(window, 'scrollY', 'get').mockImplementation(() => scrollY);
      vi.spyOn(window, 'scrollBy').mockImplementation(((x: number, y: number) => {
        scrolls.push(y);
        scrollY = Math.max(0, scrollY + y);
      }) as unknown as typeof window.scrollBy);
      vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
        frames.push(callback);
        return frames.length;
      });
    });

    afterEach(() => {
      bars.forEach((bar) => bar.remove());
      vi.restoreAllMocks();
    });

    function runFrame(): void {
      frames.splice(0).forEach((callback) => callback(0));
    }

    it('scrolls slowly in the band under the bars (column titles), faster over them', () => {
      session.start();
      move(150, 200);
      move(150, 122);
      expect(scrolls).toEqual([-2]);

      move(150, 99);
      runFrame();
      expect(scrolls).toEqual([-2, -4]);

      move(150, 30);
      runFrame();
      expect(scrolls).toEqual([-2, -4, -16]);
    });

    it('stops when the pointer leaves the band, at the top of the page and at the end of the drag', () => {
      session.start();
      move(150, 200);
      expect(scrolls).toEqual([]);

      move(150, 100);
      move(150, 300);
      runFrame();
      expect(scrolls).toHaveLength(1);

      scrollY = 10;
      move(150, 60);
      runFrame();
      runFrame();
      expect(scrollY).toBe(0);
      expect(frames).toEqual([]);

      scrollY = 300;
      move(150, 60);
      session.stop();
      runFrame();
      expect(scrollY).toBe(286);
    });

    it('keeps the band where the bars were stuck at the drag start', () => {
      session.start();
      bars[1].getBoundingClientRect = () => new DOMRect(0, 108, 500, 50);

      move(150, 200);
      move(150, 122);

      expect(scrolls).toEqual([-2]);
    });

    it('waits for a card grabbed in the band to be carried up before scrolling', () => {
      session.start();
      move(150, 125);
      move(150, 124);
      runFrame();
      expect(scrolls).toEqual([]);

      move(150, 116);
      expect(scrolls).toEqual([-3]);
    });

    it('does nothing without a drag', () => {
      move(150, 60);
      expect(scrolls).toEqual([]);
    });
  });
});
