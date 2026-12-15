// SPDX-License-Identifier: AGPL-3.0-only
import { TestBed } from '@angular/core/testing';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';
import { type TuiDialogContext, TuiDialogService } from '@taiga-ui/core';
import { of } from 'rxjs';
import { DiscardGuard, discardGuardOptions, guardDiscard } from './discard-guard';

describe('discard guard', () => {
  let dialogs: TuiDialogService;
  let transloco: TranslocoService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
    });
    dialogs = TestBed.inject(TuiDialogService);
    transloco = TestBed.inject(TranslocoService);
  });

  const context = (closable: unknown, dismissible: unknown) =>
    ({ closable, dismissible }) as unknown as TuiDialogContext<void, undefined>;

  function answers(guard: DiscardGuard): boolean[] {
    const values: boolean[] = [];
    guard.subscribe((value) => values.push(value));
    return values;
  }

  it('allows closing right away while the form is clean', () => {
    const open = vi.spyOn(dialogs, 'open');
    const options = discardGuardOptions(dialogs, transloco);
    guardDiscard(context(options.closable, options.dismissible), () => false);

    expect(options.closable).toBe(options.dismissible);
    expect(answers(options.closable as DiscardGuard)).toEqual([true]);
    expect(open).not.toHaveBeenCalled();
  });

  it('asks before closing a dirty form and only closes when the user discards', () => {
    const open = vi.spyOn(dialogs, 'open');
    const guard = discardGuardOptions(dialogs, transloco).dismissible as DiscardGuard;
    guardDiscard(context(guard, guard), () => true);

    open.mockReturnValueOnce(of(false));
    expect(answers(guard)).toEqual([]);
    open.mockReturnValueOnce(of(true));
    expect(answers(guard)).toEqual([true]);
    expect(open).toHaveBeenCalledTimes(2);
    expect(open.mock.calls[0][1]).toMatchObject({
      label: 'common.discardTitle',
      data: { yes: 'common.discard', no: 'common.keepEditing', appearance: 'primary-destructive' },
    });
  });

  it('ignores dialogs opened without the guard', () => {
    expect(() => guardDiscard(context(true, true), () => true)).not.toThrow();
  });
});
