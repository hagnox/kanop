// SPDX-License-Identifier: AGPL-3.0-only
import { appAddress, appUrl } from './app-url';

describe('appUrl', () => {
  it('makes an application path relative to the document base', () => {
    expect(appUrl('/api/v1/me')).toBe('./api/v1/me');
    expect(appUrl('/oauth2/authorization/corp?link=1')).toBe('./oauth2/authorization/corp?link=1');
    expect(appUrl('/')).toBe('./');
  });

  it('never turns a path into an absolute URL or a scheme', () => {
    const base = 'https://host.example.test/kanop/';
    for (const path of [
      '/x:y',
      '/javascript:alert(1)',
      '/https://evil.example.test/x',
      '/\t/evil.example.test',
    ]) {
      const resolved = new URL(appUrl(path), base);
      expect(resolved.origin).toBe('https://host.example.test');
      expect(resolved.pathname.startsWith('/kanop/')).toBe(true);
    }
  });

  it('keeps absolute, protocol-relative, data, blob and relative URLs', () => {
    for (const url of [
      'https://forge.example.test/a',
      '//evil.example.test/a',
      '/\\evil.example.test/a',
      'data:image/png;base64,AA==',
      'blob:http://localhost/1',
      'api/v1/me',
    ]) {
      expect(appUrl(url)).toBe(url);
    }
  });
});

describe('appAddress', () => {
  function documentWithBase(href: string): Document {
    const document = window.document.implementation.createHTMLDocument('');
    const base = document.createElement('base');
    base.href = href;
    document.head.append(base);
    return document;
  }

  it('resolves an application path under the base path', () => {
    const document = documentWithBase('https://host.example.test/kanop/');

    expect(appAddress(document, '/mcp')).toBe('https://host.example.test/kanop/mcp');
    expect(appAddress(document, '/projects/3/backlog?story=7')).toBe(
      'https://host.example.test/kanop/projects/3/backlog?story=7',
    );
  });

  it('resolves it at the root without a base path', () => {
    expect(appAddress(documentWithBase('https://host.example.test/'), '/mcp')).toBe(
      'https://host.example.test/mcp',
    );
  });
});
