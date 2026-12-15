// SPDX-License-Identifier: AGPL-3.0-only
import { UserSummary } from './project';

export interface Followers {
  count: number;
  following: boolean;
  followers: UserSummary[];
}
