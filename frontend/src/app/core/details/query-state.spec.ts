// SPDX-License-Identifier: AGPL-3.0-only
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { bindQueryState } from './query-state';

@Component({ template: '' })
class Host {
  readonly text = signal('');
  readonly applied: string[] = [];

  constructor() {
    bindQueryState({
      keys: ['q'],
      params: () => ({ q: this.text() || null }),
      apply: (params) => {
        this.applied.push(params.get('q') ?? '');
        this.text.set(params.get('q') ?? '');
      },
    });
  }
}

/** Takes no value of `q`, as a page drops an unknown view or type. */
@Component({ template: '' })
class Rejecting {
  readonly text = signal('');

  constructor() {
    bindQueryState({
      keys: ['q'],
      params: () => ({ q: this.text() || null }),
      apply: () => this.text.set(''),
    });
  }
}

describe('bindQueryState', () => {
  let router: Router;
  let fixture: ComponentFixture<Host>;

  async function open(url: string): Promise<Host> {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    router = TestBed.inject(Router);
    await router.navigateByUrl(url);
    fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    return fixture.componentInstance;
  }

  it('reads the state from the URL, then writes its changes there', async () => {
    const host = await open('/?q=a&other=x');
    expect(host.text()).toBe('a');
    host.text.set('b');
    await fixture.whenStable();
    expect(router.url).toBe('/?q=b&other=x');
    host.text.set('');
    await fixture.whenStable();
    expect(router.url).toBe('/?other=x');
  });

  it('removes from the URL a value the state does not take', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    router = TestBed.inject(Router);
    await router.navigateByUrl('/?q=bogus&other=x');
    await TestBed.createComponent(Rejecting).whenStable();
    expect(router.url).toBe('/?other=x');
  });

  it('follows a change of the URL made elsewhere', async () => {
    const host = await open('/');
    await router.navigateByUrl('/?q=c');
    expect(host.text()).toBe('c');
  });

  it('does not go back to a value its own earlier navigation carries', async () => {
    const host = await open('/');
    host.text.set('e');
    fixture.detectChanges();
    // The first navigation is running when the next value is typed.
    await Promise.resolve();
    host.text.set('em');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(host.text()).toBe('em');
    expect(router.url).toBe('/?q=em');
    expect(host.applied).toEqual(['']);
  });
});
