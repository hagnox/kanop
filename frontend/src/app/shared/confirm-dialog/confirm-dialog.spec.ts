// SPDX-License-Identifier: AGPL-3.0-only
import { TestBed } from '@angular/core/testing';
import { provideTaiga } from '@taiga-ui/core';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';
import { ConfirmDialog, ConfirmDialogData } from './confirm-dialog';

describe('ConfirmDialog', () => {
  async function render(appearance: ConfirmDialogData['appearance']) {
    const completeWith = vi.fn();
    await TestBed.configureTestingModule({
      imports: [ConfirmDialog],
      providers: [
        provideTaiga(),
        {
          provide: POLYMORPHEUS_CONTEXT,
          useValue: {
            data: { content: 'Line 1\nLine 2', yes: 'Delete', no: 'Cancel', appearance },
            completeWith,
          },
        },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(ConfirmDialog);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const el = (id: string) =>
      (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
        `[data-testid="${id}"]`,
      )!;
    return { el, completeWith, fixture };
  }

  afterEach(() => document.body.querySelectorAll('kn-confirm-dialog').forEach((n) => n.remove()));

  it('shows the text as text and a secondary Cancel before the confirming button', async () => {
    const { el } = await render('primary');
    expect(el('kn-confirm-dialog-content').textContent).toBe('Line 1\nLine 2');
    expect(el('kn-confirm-dialog-no').getAttribute('data-appearance')).toBe('secondary');
    expect(el('kn-confirm-dialog-yes').getAttribute('data-appearance')).toBe('primary');
    expect(el('kn-confirm-dialog-no').compareDocumentPosition(el('kn-confirm-dialog-yes'))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it('starts on the confirming button when the action is safe', async () => {
    const { el } = await render('primary');
    await vi.waitFor(() => expect(document.activeElement).toBe(el('kn-confirm-dialog-yes')));
  });

  it('starts on Cancel when the action is destructive, so Enter does not run it', async () => {
    const { el } = await render('primary-destructive');
    expect(el('kn-confirm-dialog-yes').getAttribute('data-appearance')).toBe('primary-destructive');
    await vi.waitFor(() => expect(document.activeElement).toBe(el('kn-confirm-dialog-no')));
  });

  it('answers with the button clicked', async () => {
    const { el, completeWith } = await render('primary');
    el('kn-confirm-dialog-no').click();
    el('kn-confirm-dialog-yes').click();
    expect(completeWith.mock.calls).toEqual([[false], [true]]);
  });
});
