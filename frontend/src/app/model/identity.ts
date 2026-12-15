// SPDX-License-Identifier: AGPL-3.0-only
export interface LinkedIdentity {
  id: number;
  provider: string;
  issuer: string;
  subjectHint: string;
  linkedAt: string;
}

export interface LinkResponse {
  loginUrl: string;
}
