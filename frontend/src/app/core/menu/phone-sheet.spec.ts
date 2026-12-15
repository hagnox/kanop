// SPDX-License-Identifier: AGPL-3.0-only
import { Injector, TemplateRef, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TuiDialogService } from '@taiga-ui/core';
import { Observable, Subscriber } from 'rxjs';
import { PhoneSheet } from './phone-sheet';

describe('PhoneSheet', () => {
  let dialog: Subscriber<unknown> | null;
  let closedByUnsubscribe: boolean;
  let button: HTMLButtonElement;
  const content = {} as TemplateRef<unknown>;

  beforeEach(() => {
    vi.useFakeTimers();
    dialog = null;
    closedByUnsubscribe = false;
    TestBed.configureTestingModule({
      providers: [
        {
          provide: TuiDialogService,
          useValue: {
            open: () =>
              new Observable((subscriber) => {
                dialog = subscriber;
                return () => (closedByUnsubscribe = true);
              }),
          },
        },
      ],
    });
    button = document.createElement('button');
    document.body.append(button);
  });

  afterEach(() => {
    button.remove();
    vi.useRealTimers();
  });

  function create(): PhoneSheet {
    return runInInjectionContext(TestBed.inject(Injector), () => new PhoneSheet());
  }

  it('runs the action at once, with the focus on the button, when no sheet is open', () => {
    const action = vi.fn(() => expect(document.activeElement).toBe(button));

    create().close(button, action);

    expect(action).toHaveBeenCalledTimes(1);
  });

  it('closes the sheet and waits for the focus to come back to the button', () => {
    const sheet = create();
    const action = vi.fn();
    sheet.show(content, 'Menu', () => undefined);

    sheet.close(button, action);

    expect(closedByUnsubscribe).toBe(true);
    expect(action).not.toHaveBeenCalled();
    button.focus();
    expect(action).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1000);
    expect(action).toHaveBeenCalledTimes(1);
  });

  it('runs the action after the leave animation when the button gets no focus', () => {
    const sheet = create();
    const action = vi.fn();
    sheet.show(content, 'Menu', () => undefined);

    sheet.close(button, action);
    vi.advanceTimersByTime(1000);

    expect(action).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(button);
  });

  it('keeps a pending action when the menu is closed again without an entry', () => {
    const sheet = create();
    const action = vi.fn();
    sheet.show(content, 'Menu', () => undefined);
    sheet.close(button, action);

    sheet.close(null);
    vi.advanceTimersByTime(1000);

    expect(action).toHaveBeenCalledTimes(1);
  });

  it('drops an action still waiting when another entry is chosen', async () => {
    const sheet = create();
    const first = vi.fn();
    const second = vi.fn();
    const other = document.createElement('button');
    document.body.append(other);
    sheet.show(content, 'Menu', () => undefined);
    sheet.close(other, first);
    sheet.show(content, 'Menu', () => undefined);
    sheet.close(button, second);

    other.focus();
    vi.advanceTimersByTime(1000);

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    other.remove();
  });

  it('tells when the user closes the sheet', () => {
    const closed = vi.fn();
    create().show(content, 'Menu', closed);

    dialog?.complete();

    expect(closed).toHaveBeenCalledTimes(1);
  });
});
