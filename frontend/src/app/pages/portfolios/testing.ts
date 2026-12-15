// SPDX-License-Identifier: AGPL-3.0-only
import { Portfolio } from '../../model/portfolio';

export function portfolio(patch: Partial<Portfolio> = {}): Portfolio {
  return {
    id: 7,
    fkey: 'PF',
    name: 'Hospitals',
    description: null,
    framework: 'DEFAULT',
    role: 'BUSINESS_OWNER',
    projects: [],
    createdAt: '2026-12-11T10:00:00Z',
    updatedAt: '2026-12-11T10:00:00Z',
    ...patch,
  };
}
