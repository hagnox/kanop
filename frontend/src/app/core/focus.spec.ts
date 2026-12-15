// SPDX-License-Identifier: AGPL-3.0-only
import { Injector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { focusFirstInvalid, restoreFocus } from './focus';

describe('restoreFocus', () => {
  let root: HTMLElement;
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  beforeEach(() => {
    root = document.createElement('div');
    root.innerHTML = `<button data-testid="first">First</button><button data-testid="second">Second</button>`;
    document.body.append(root);
  });

  afterEach(() => root.remove());

  function run(ids: string[]): void {
    restoreFocus(TestBed.inject(Injector), root, ids);
    TestBed.tick();
  }

  it('focuses the first target that exists', async () => {
    run(['missing', 'second', 'first']);
    await wait(10);

    expect(document.activeElement).toBe(root.querySelector('[data-testid="second"]'));
  });

  it('waits while the app is inert under a closing modal', async () => {
    root.setAttribute('inert', '');
    run(['first']);
    await wait(10);
    expect(document.activeElement).toBe(document.body);

    root.removeAttribute('inert');
    await wait(100);

    expect(document.activeElement).toBe(root.querySelector('[data-testid="first"]'));
  });

  it('leaves a field the user is typing in', async () => {
    const input = document.createElement('input');
    root.append(input);
    input.focus();
    run(['first']);
    await wait(10);

    expect(document.activeElement).toBe(input);
  });
});

describe('focusFirstInvalid', () => {
  let root: HTMLElement;

  beforeEach(() => {
    root = document.createElement('div');
    root.innerHTML = `<input data-testid="name" class="ng-valid" /><textarea class="ng-invalid" data-testid="text"></textarea><input class="ng-invalid" />`;
    document.body.append(root);
  });

  afterEach(() => root.remove());

  it('focuses the first invalid field', () => {
    focusFirstInvalid(TestBed.inject(Injector), root);
    TestBed.tick();
    expect(document.activeElement).toBe(root.querySelector('[data-testid="text"]'));
  });

  it('falls back on the given field when no field is invalid', () => {
    root.querySelectorAll('.ng-invalid').forEach((field) => field.classList.remove('ng-invalid'));
    focusFirstInvalid(TestBed.inject(Injector), root, 'name');
    TestBed.tick();
    expect(document.activeElement).toBe(root.querySelector('[data-testid="name"]'));
  });
});
