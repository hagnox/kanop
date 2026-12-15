// SPDX-License-Identifier: AGPL-3.0-only
import { ApplicationRef, Injector, runInInjectionContext, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EMPTY, Subject, of } from 'rxjs';
import { closeWhenSettled } from './close-when-settled';

describe('closeWhenSettled', () => {
  const stable = () => TestBed.inject(ApplicationRef).whenStable();

  function build(pending = signal(false), confirm = () => of(true)) {
    const close = vi.fn();
    const request = runInInjectionContext(TestBed.inject(Injector), () =>
      closeWhenSettled(pending, confirm, close),
    );
    return { pending, close, request };
  }

  it('closes at once when nothing is pending', () => {
    const { close, request } = build();
    request();
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('waits for the pending request to answer before closing', async () => {
    const { pending, close, request } = build(signal(true));
    await stable();
    request();
    await stable();
    expect(close).not.toHaveBeenCalled();
    pending.set(false);
    await stable();
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('waits for a request started in the same tick', async () => {
    const { pending, close, request } = build();
    await stable();
    pending.set(true);
    request();
    await stable();
    expect(close).not.toHaveBeenCalled();
    pending.set(false);
    await stable();
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('ignores calls while confirming and stays open when the user keeps editing', () => {
    const answer = new Subject<boolean>();
    const confirm = vi.fn(() => answer.asObservable());
    const { close, request } = build(signal(false), confirm);
    request();
    request();
    expect(confirm).toHaveBeenCalledTimes(1);
    answer.complete();
    expect(close).not.toHaveBeenCalled();
    confirm.mockReturnValue(EMPTY);
    request();
    expect(confirm).toHaveBeenCalledTimes(2);
  });
});
