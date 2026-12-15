// SPDX-License-Identifier: AGPL-3.0-only
import {
  ConnectionFormValue,
  baseUrlChanged,
  baseUrlField,
  baseUrlRequest,
  createConnectionRequest,
  secretsLostByAddress,
  updateConnectionRequest,
} from './connection-request';
import { connection } from './testing';

const value = (overrides: Partial<ConnectionFormValue> = {}): ConnectionFormValue => ({
  type: 'GITHUB',
  name: '  Company  ',
  baseUrl: '',
  apiCredential: '',
  webhookSecret: '',
  removeCredential: false,
  ...overrides,
});

describe('connection requests', () => {
  it('sends the public forge as a null base URL', () => {
    expect(baseUrlRequest('GITHUB', '')).toBeNull();
    expect(baseUrlRequest('GITHUB', ' https://github.com/ ')).toBeNull();
    expect(baseUrlRequest('GITLAB', 'https://gitlab.com')).toBeNull();
    expect(baseUrlRequest('GITLAB', 'https://git.acme.org/')).toBe('https://git.acme.org');
  });

  it('sends bitbucket.org as a null base URL for Bitbucket Cloud', () => {
    expect(baseUrlRequest('BITBUCKET_CLOUD', '')).toBeNull();
    expect(baseUrlRequest('BITBUCKET_CLOUD', 'https://bitbucket.org/')).toBeNull();
    expect(
      baseUrlField(connection({ type: 'BITBUCKET_CLOUD', baseUrl: 'https://bitbucket.org' })),
    ).toBe('');
  });

  it('has no public instance for Gitea and Forgejo: the address is always the typed one', () => {
    expect(baseUrlRequest('FORGEJO', '')).toBeNull();
    expect(baseUrlRequest('GITEA', 'https://gitea.acme.org/')).toBe('https://gitea.acme.org');
    const forgejo = connection({ type: 'FORGEJO', baseUrl: 'https://git.acme.org' });
    expect(baseUrlField(forgejo)).toBe('https://git.acme.org');
    expect(baseUrlChanged(forgejo, 'https://git.acme.org/')).toBe(false);
    expect(baseUrlChanged(forgejo, '')).toBe(true);
  });

  it('shows the public forge of a connection as an empty field', () => {
    expect(baseUrlField(connection())).toBe('');
    expect(baseUrlField(connection({ type: 'GITLAB', baseUrl: 'https://git.acme.org' }))).toBe(
      'https://git.acme.org',
    );
  });

  it('creates with a trimmed name, an optional token and the required secret', () => {
    expect(
      createConnectionRequest(
        value({ webhookSecret: ' 0123456789abcdef ', apiCredential: ' github_pat_x ' }),
      ),
    ).toEqual({
      type: 'GITHUB',
      name: 'Company',
      baseUrl: null,
      apiCredential: 'github_pat_x',
      webhookSecret: '0123456789abcdef',
    });
    expect(
      createConnectionRequest(value({ webhookSecret: '0123456789abcdef' })).apiCredential,
    ).toBeNull();
  });

  it('keeps both stored secrets when their fields are blank', () => {
    expect(updateConnectionRequest(value())).toEqual({
      name: 'Company',
      baseUrl: null,
      apiCredential: null,
      webhookSecret: null,
    });
  });

  it('replaces a secret only when a new value is typed', () => {
    const request = updateConnectionRequest(
      value({ apiCredential: 'new-token', webhookSecret: 'fedcba9876543210' }),
    );
    expect(request.apiCredential).toBe('new-token');
    expect(request.webhookSecret).toBe('fedcba9876543210');
  });

  it('compares base URLs by scheme, host, port and path', () => {
    const github = connection();
    expect(baseUrlChanged(github, '')).toBe(false);
    expect(baseUrlChanged(github, ' HTTPS://GitHub.com:443/ ')).toBe(false);
    expect(baseUrlChanged(github, 'http://github.com')).toBe(true);
    expect(baseUrlChanged(github, 'https://github.com:8443')).toBe(true);
    expect(baseUrlChanged(github, 'https://github.com/enterprise')).toBe(true);
    expect(baseUrlChanged(github, 'https://ghe.acme.org')).toBe(true);
    expect(baseUrlChanged(github, 'not an address')).toBe(true);
    const gitlab = connection({ type: 'GITLAB', baseUrl: 'https://git.acme.org/gitlab' });
    expect(baseUrlChanged(gitlab, 'https://git.acme.org/gitlab/')).toBe(false);
    expect(baseUrlChanged(gitlab, '')).toBe(true);
  });

  it('tells when a new address would delete a stored secret that is not typed again', () => {
    const stored = connection();
    const moved = { baseUrl: 'https://ghe.acme.org' };
    expect(secretsLostByAddress(stored, value())).toBe(false);
    expect(secretsLostByAddress(stored, value(moved))).toBe(true);
    expect(secretsLostByAddress(stored, value({ ...moved, apiCredential: 'new-token' }))).toBe(
      true,
    );
    expect(
      secretsLostByAddress(
        stored,
        value({ ...moved, apiCredential: 'new-token', webhookSecret: 'fedcba9876543210' }),
      ),
    ).toBe(false);
    expect(
      secretsLostByAddress(
        stored,
        value({ ...moved, removeCredential: true, webhookSecret: 'fedcba9876543210' }),
      ),
    ).toBe(false);
    expect(
      secretsLostByAddress(
        connection({ hasApiCredential: false, hasWebhookSecret: false }),
        value(moved),
      ),
    ).toBe(false);
  });

  it('removes the token with an empty string, whatever is typed', () => {
    expect(updateConnectionRequest(value({ removeCredential: true })).apiCredential).toBe('');
    expect(
      updateConnectionRequest(value({ removeCredential: true, apiCredential: 'x' })).apiCredential,
    ).toBe('');
  });
});
