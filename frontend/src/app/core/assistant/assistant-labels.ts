// SPDX-License-Identifier: AGPL-3.0-only
import { inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoService } from '@jsverse/transloco';
import { humanize } from './assistant-items';

/** Names of tools and their arguments, translated when the language file has them. */
export interface AssistantLabels {
  /** `plan_story` -> "Plan the story" (`assistant.tools.*`), else `Plan story`. */
  tool(name: string): string;
  /** `sprintId` -> "Sprint" (`assistant.fields.*`), else `Sprint id`. */
  field(name: string): string;
  /** `acceptance_tests` -> "acceptance tests" (`assistant.subjects.*`), else the words. */
  subject(name: string): string;
}

/**
 * Labels that follow the active language (read in templates and computed signals, so a change of
 * language or a late language file shows them again). Call it in an injection context.
 */
export function assistantLabels(): AssistantLabels {
  const transloco = inject(TranslocoService);
  const loaded = toSignal(transloco.selectTranslation());
  const translated = (key: string, fallback: string): string => {
    loaded();
    const text = transloco.translate(key);
    return text && text !== key ? text : fallback;
  };
  return {
    tool: (name) => translated(`assistant.tools.${name}`, humanize(name)),
    field: (name) => translated(`assistant.fields.${name}`, humanize(name)),
    subject: (name) => translated(`assistant.subjects.${name}`, humanize(name).toLowerCase()),
  };
}
