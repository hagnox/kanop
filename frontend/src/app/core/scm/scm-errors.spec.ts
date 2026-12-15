// SPDX-License-Identifier: AGPL-3.0-only
import { scmErrorTarget, scmFieldTarget } from './scm-errors';

describe('scm error targets', () => {
  it('maps codes to the field they belong to', () => {
    expect(scmErrorTarget('SCM_CONNECTION_NAME_TAKEN')).toBe('name');
    expect(scmErrorTarget('SCM_BASE_URL_NOT_ALLOWED')).toBe('baseUrl');
    expect(scmErrorTarget('SCM_FORGE_REPOSITORY_NOT_FOUND')).toBe('path');
    expect(scmErrorTarget('SCM_REPOSITORY_ALREADY_LINKED')).toBe('path');
    expect(scmErrorTarget('SCM_FORGE_ACCESS_DENIED')).toBe('path');
    expect(scmErrorTarget('SCM_FORGE_UNAVAILABLE')).toBe('path');
    expect(scmErrorTarget('INVALID_REFERENCE_PATTERN')).toBe('pattern');
    expect(scmErrorTarget('INVALID_BRANCH_TEMPLATE')).toBe('branchTemplate');
  });

  it('shows server configuration problems at the section level', () => {
    expect(scmErrorTarget('SCM_ENCRYPTION_KEY_MISSING')).toBe('section');
    expect(scmErrorTarget('SCM_SECRET_UNREADABLE')).toBe('section');
  });

  it('leaves other codes to a toast', () => {
    expect(scmErrorTarget('SCM_CONNECTION_NOT_FOUND')).toBeNull();
    expect(scmErrorTarget('FORBIDDEN')).toBeNull();
  });

  it('maps validation fields', () => {
    expect(scmFieldTarget({ fullPath: 'bad' })).toBe('path');
    expect(scmFieldTarget({ webhookSecret: 'too short' })).toBe('webhookSecret');
    expect(scmFieldTarget({ taskPattern: 'bad' })).toBe('pattern');
    expect(scmFieldTarget({ unknown: 'x' })).toBeNull();
    expect(scmFieldTarget(undefined)).toBeNull();
  });
});
