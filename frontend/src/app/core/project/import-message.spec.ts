// SPDX-License-Identifier: AGPL-3.0-only
import { TranslocoService } from '@jsverse/transloco';
import { importMessage } from './import-message';

describe('importMessage', () => {
  const dictionary: Record<string, string> = {
    'projects.import.issues.INVALID_VALUE': '{{ path }} : {{ rule }}',
    'projects.import.issues.YEAR_RANGE': '{{ path }} : entre {{ first }} et {{ last }}',
    'projects.import.rules.AT_MOST_CHARACTERS': 'au plus {{ max }} caractères',
  };
  const transloco = {
    translate: (key: string, params: Record<string, string | number> = {}) =>
      (dictionary[key] ?? key).replace(/\{\{ (\w+) }}/g, (_, name: string) =>
        String(params[name] ?? ''),
      ),
  } as unknown as TranslocoService;

  it('translates a code with its values', () => {
    expect(
      importMessage(transloco, {
        code: 'YEAR_RANGE',
        params: { path: 'sprints[0].startDate', first: 1900, last: 9999 },
        text: 'sprints[0].startDate: must be between the years 1900 and 9999',
      }),
    ).toBe('sprints[0].startDate : entre 1900 et 9999');
  });

  it('translates the rule a field broke', () => {
    expect(
      importMessage(transloco, {
        code: 'INVALID_VALUE',
        params: {
          path: 'stories[0].name',
          rule: 'at most 100 characters',
          check: 'AT_MOST_CHARACTERS',
          max: 100,
        },
        text: 'stories[0].name: at most 100 characters',
      }),
    ).toBe('stories[0].name : au plus 100 caractères');
  });

  it('keeps the English rule when the screen does not know it', () => {
    expect(
      importMessage(transloco, {
        code: 'INVALID_VALUE',
        params: { path: 'project.pkey', rule: 'must start with a letter', check: 'OTHER' },
        text: 'project.pkey: must start with a letter',
      }),
    ).toBe('project.pkey : must start with a letter');
  });

  it('shows the server text for a code the screen does not know', () => {
    expect(
      importMessage(transloco, {
        code: 'SOMETHING_NEW',
        params: {},
        text: 'Something new happened',
      }),
    ).toBe('Something new happened');
  });
});
