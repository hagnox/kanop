// SPDX-License-Identifier: AGPL-3.0-only
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { DocSectionFrame } from './doc-section-frame';

@Component({
  imports: [DocSectionFrame],
  template: `
    <kn-doc-section-frame
      testId="kn-frame"
      titleId="frame-title"
      saveLabel="Save"
      [saving]="saving()"
      (save)="saved = saved + 1"
      (cancel)="cancelled = cancelled + 1"
    >
      <span knFrameTitle>Editing Setup</span>
      <textarea data-testid="field"></textarea>
    </kn-doc-section-frame>
  `,
})
class Host {
  readonly saving = signal(false);
  saved = 0;
  cancelled = 0;
}

describe('DocSectionFrame', () => {
  let fixture: ComponentFixture<Host>;
  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      `[data-testid="${testId}"]`,
    )!;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        Host,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
    fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
  });

  it('puts the title above the projected fields and the buttons below', () => {
    const title = el('kn-frame-title');
    expect(title.id).toBe('frame-title');
    expect(title.textContent?.trim()).toBe('Editing Setup');
    const order = [title, el('field'), el('kn-frame-cancel'), el('kn-frame-save')];
    for (let i = 1; i < order.length; i++) {
      expect(
        order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    }
  });

  it('emits save and cancel, and holds Cancel while saving', async () => {
    el('kn-frame-save').click();
    el('kn-frame-cancel').click();
    expect(fixture.componentInstance.saved).toBe(1);
    expect(fixture.componentInstance.cancelled).toBe(1);

    fixture.componentInstance.saving.set(true);
    await fixture.whenStable();
    expect(el('kn-frame-cancel').disabled).toBe(true);
  });
});
