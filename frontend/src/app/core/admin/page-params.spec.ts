// SPDX-License-Identifier: AGPL-3.0-only
import { pageParams } from './page-params';

describe('pageParams', () => {
  it('sets the page and size and only the filters that have a value', () => {
    const params = pageParams(2, 20, { kind: 'HOOK', status: null, query: '' });
    expect(params.get('page')).toBe('2');
    expect(params.get('size')).toBe('20');
    expect(params.get('kind')).toBe('HOOK');
    expect(params.has('status')).toBe(false);
    expect(params.has('query')).toBe(false);
  });
});
