// SPDX-License-Identifier: AGPL-3.0-only
/// <reference types="vite/client" />
import { Component, Provider, Sanitizer, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import {
  TuiDialogService,
  TuiError,
  TuiHint,
  TuiHintDirective,
  TuiNotificationService,
  TuiRoot,
  provideTaiga,
} from '@taiga-ui/core';
import { appConfig } from '../../app.config';
import { ClampHint } from '../../shared/clamp-hint/clamp-hint';
import { TextSanitizer } from './text-sanitizer';

const NAME = 'R1 <b>bold</b> <img src="x"> & co';

@Component({
  imports: [TuiRoot, TuiHint, TuiError, ClampHint],
  template: `
    <tui-root>
      <span data-testid="hinted" [tuiHint]="name" [tuiHintManual]="true"></span>
      <tui-error data-testid="error" [error]="name" />
      <p data-testid="clamp" knClampHint>{{ name }}</p>
    </tui-root>
  `,
})
class Sinks {
  protected readonly name = NAME;
  readonly dialogs = inject(TuiDialogService);
  readonly notifications = inject(TuiNotificationService);
}

function sanitizerProvider(): Provider {
  const found = appConfig.providers.find(
    (provider) =>
      typeof provider === 'object' &&
      provider !== null &&
      'provide' in provider &&
      provider.provide === Sanitizer,
  );
  expect(found, 'app.config.ts must provide the TextSanitizer').toEqual({
    provide: Sanitizer,
    useExisting: TextSanitizer,
  });
  return found as Provider;
}

describe('Text sanitizer guard', () => {
  it('shows a typed name as text in Taiga hints, errors, dialog titles and notifications', async () => {
    TestBed.configureTestingModule({ providers: [provideTaiga(), sanitizerProvider()] });
    const fixture = TestBed.createComponent(Sinks);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.componentInstance.dialogs.open('', { label: NAME }).subscribe();
    fixture.componentInstance.notifications.open(NAME, { label: NAME }).subscribe();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const body = document.body;
    expect(body.querySelector('[data-testid="error"]')?.textContent).toContain(NAME);
    expect(body.querySelector('tui-hint')?.textContent).toContain(NAME);
    expect(body.querySelector('tui-dialog h2')?.textContent).toContain(NAME);
    expect(body.querySelector('tui-notification-alert')?.textContent).toContain(NAME);
    expect(body.querySelectorAll('b, img')).toHaveLength(0);
  });

  it('shows a cut name as text in the clamp hint, which copies the element text', async () => {
    TestBed.configureTestingModule({ providers: [provideTaiga(), sanitizerProvider()] });
    const fixture = TestBed.createComponent(Sinks);
    fixture.detectChanges();
    const clamp = fixture.debugElement.query(By.directive(ClampHint));
    Object.defineProperty(clamp.nativeElement, 'scrollWidth', { value: 200 });
    clamp.injector.get(ClampHint).refresh();
    clamp.injector.get(TuiHintDirective).toggle(true);
    fixture.detectChanges();
    await fixture.whenStable();

    const hints = Array.from(document.body.querySelectorAll('tui-hint'));
    expect(hints.map((hint) => hint.textContent).join()).toContain(NAME);
    expect(document.body.querySelectorAll('b, img')).toHaveLength(0);
  });

  it('allows trusted HTML only in the Markdown view', () => {
    const sources = import.meta.glob<string>(['/src/app/**/*.ts', '!/src/app/**/*.spec.ts'], {
      query: '?raw',
      import: 'default',
      eager: true,
    });
    const trusting = Object.entries(sources)
      .filter(([, text]) => text.includes('.bypassSecurityTrustHtml('))
      .map(([path]) => path);
    expect(Object.keys(sources).length).toBeGreaterThan(100);
    expect(trusting).toEqual(['/src/app/shared/markdown-view/markdown-view.ts']);
  });
});
