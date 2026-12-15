// SPDX-License-Identifier: AGPL-3.0-only
import { TranslocoService } from '@jsverse/transloco';
import { ImportMessage } from '../../model/project-import';

/**
 * The translation of an import preview message. A field rule (`INVALID_VALUE`) is translated from its `check`;
 * a code or a rule the screen does not know yet falls back to the server's English text.
 */
export function importMessage(transloco: TranslocoService, message: ImportMessage): string {
  const params = { ...message.params };
  if (message.code === 'INVALID_VALUE') {
    params['rule'] =
      translated(transloco, `projects.import.rules.${message.params['check']}`, message.params) ??
      message.params['rule'];
  }
  return translated(transloco, `projects.import.issues.${message.code}`, params) ?? message.text;
}

function translated(
  transloco: TranslocoService,
  key: string,
  params: Record<string, string | number>,
): string | null {
  const text = transloco.translate(key, params);
  return text && text !== key ? text : null;
}
