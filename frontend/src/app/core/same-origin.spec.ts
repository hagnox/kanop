// SPDX-License-Identifier: AGPL-3.0-only
import { isSameOrigin } from './same-origin';

describe('isSameOrigin', () => {
  it('accepts relative paths and absolute urls on the current origin', () => {
    expect(isSameOrigin('/api/projects')).toBe(true);
    expect(isSameOrigin('projects/1')).toBe(true);
    expect(isSameOrigin(`${window.location.origin}/login`)).toBe(true);
  });

  it('rejects other origins and protocol-relative urls', () => {
    expect(isSameOrigin('https://evil.example.test/login')).toBe(false);
    expect(isSameOrigin('//evil.example.test/login')).toBe(false);
  });

  it('rejects urls that cannot be parsed', () => {
    expect(isSameOrigin('http://')).toBe(false);
  });
});
