// SPDX-License-Identifier: AGPL-3.0-only
import { signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { apiError, errorMessage } from '../api-error';
import { ScmErrorTarget, scmErrorTarget, scmFieldTarget } from './scm-errors';

/**
 * The server error of the last submit of a forge form, placed on the field it belongs to.
 * `record` returns the code and its target; a null target means "show a toast".
 */
export class ScmFormErrors {
  private readonly current = signal<{ target: ScmErrorTarget; code: string } | null>(null);

  constructor(private readonly transloco: TranslocoService) {}

  record(error: unknown): { code: string; target: ScmErrorTarget | null } {
    const { code, fields } = apiError(error);
    const target = scmErrorTarget(code) ?? scmFieldTarget(fields);
    this.current.set(target ? { target, code } : null);
    return { code, target };
  }

  /** Translated message when the last error belongs to `target`. */
  message(target: ScmErrorTarget): string | null {
    const current = this.current();
    return current?.target === target ? errorMessage(this.transloco, current.code) : null;
  }

  /** Code of the last error when it belongs to `target`. */
  code(target: ScmErrorTarget): string | null {
    const current = this.current();
    return current?.target === target ? current.code : null;
  }

  clear(target?: ScmErrorTarget): void {
    if (target === undefined || this.current()?.target === target) {
      this.current.set(null);
    }
  }
}
