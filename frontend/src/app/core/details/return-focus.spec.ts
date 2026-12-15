// SPDX-License-Identifier: AGPL-3.0-only
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { returnFocusOnClose } from './return-focus';

@Component({ template: '<input data-testid="inside" />' })
class Panel {
  constructor() {
    returnFocusOnClose(() => ['fallback']);
  }
}

describe('returnFocusOnClose', () => {
  function button(testId: string): HTMLButtonElement {
    const element = document.createElement('button');
    element.dataset['testid'] = testId;
    document.body.append(element);
    return element;
  }

  afterEach(() => document.body.querySelectorAll('button').forEach((element) => element.remove()));

  it('gives the focus back to the trigger once the panel closes', () => {
    const trigger = button('row-1-open');
    trigger.focus();
    const fixture = TestBed.createComponent(Panel);
    document.body.append(fixture.nativeElement);
    (fixture.nativeElement as HTMLElement).querySelector('input')!.focus();
    fixture.destroy();
    expect(document.activeElement).toBe(trigger);
  });

  it('finds the row again by its test id, then the fallback, when the trigger is gone', () => {
    const trigger = button('row-1-open');
    trigger.focus();
    const fixture = TestBed.createComponent(Panel);
    trigger.remove();
    const fallback = button('fallback');
    const moved = button('row-1-open');
    fixture.destroy();
    expect(document.activeElement).toBe(moved);
    moved.remove();
    moved.blur();
    const second = TestBed.createComponent(Panel);
    second.destroy();
    expect(document.activeElement).toBe(fallback);
  });

  it('waits for the confirm dialog that closed the panel to leave', async () => {
    const trigger = button('row-1-open');
    trigger.focus();
    const fixture = TestBed.createComponent(Panel);
    const dialog = document.createElement('tui-dialog');
    const discard = document.createElement('button');
    dialog.append(discard);
    document.body.append(dialog);
    discard.focus();
    fixture.destroy();
    expect(document.activeElement).toBe(discard);
    dialog.remove();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(document.activeElement).toBe(trigger);
  });

  it('leaves the focus alone when the user already moved it elsewhere', () => {
    const trigger = button('row-1-open');
    trigger.focus();
    const fixture = TestBed.createComponent(Panel);
    const elsewhere = button('search');
    elsewhere.focus();
    fixture.destroy();
    expect(document.activeElement).toBe(elsewhere);
  });
});
