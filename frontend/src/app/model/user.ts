// SPDX-License-Identifier: AGPL-3.0-only
import { Language } from '../core/i18n/language';

export interface User {
  id: number;
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  admin: boolean;
  /** False for an account that only signs in through SSO: it has no password to change. */
  passwordSet?: boolean;
  /** Versioned URL of the photo, null without photo. */
  photoUrl?: string | null;
  /** The address asked for, in use only once the link mailed to it is followed; null without pending change. */
  pendingEmail?: string | null;
}

/** "First Last", empty when both are. */
export function fullName(user: Pick<User, 'firstName' | 'lastName'>): string {
  return `${user.firstName} ${user.lastName}`.trim();
}

/** Display name: first and last name, the username when both are empty. */
export function userName(user: Pick<User, 'username' | 'firstName' | 'lastName'>): string {
  return fullName(user) || user.username;
}

/** "First Last (username)", the label of a user in pickers and member lists. */
export function userLabel(user: Pick<User, 'username' | 'firstName' | 'lastName'>): string {
  return fullName(user) + ` (${user.username})`;
}

/** `currentPassword` is required by the backend when the e-mail changes, and only read then. */
export type ProfileUpdate = Pick<User, 'email' | 'firstName' | 'lastName'> & {
  currentPassword?: string;
};

export interface SsoProvider {
  id: string;
  name: string;
  loginUrl: string;
}

export interface AuthConfig {
  registrationEnabled: boolean;
  /** Registration is open but the server sends no mail: a new account waits for an administrator. */
  registrationNeedsApproval?: boolean;
  /** `kanop.push.enabled`: off, the event stream answers 204 and the browser stops reconnecting. */
  pushEnabled: boolean;
  /** `kanop.docs.url`: base of the documentation links; null (or absent) = no links. */
  docsUrl?: string | null;
  /** `kanop.docs.drawio.url`: origin of the draw.io editor; null (or absent) = draw.io off. */
  drawioUrl?: string | null;
  /** `kanop.source-code.url`: source code of the running version, linked from the user menu. */
  sourceUrl?: string | null;
  oidcProviders: SsoProvider[];
  saml2Providers: SsoProvider[];
}

export interface LoginResponse {
  redirectUrl: string | null;
}

export interface RegisterRequest {
  username: string;
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  /** Language of the account and of its activation mail: the one of the registration page. */
  language?: Language;
  /** Secret of an invitation link: registers the invited address even when registration is closed. */
  invitationToken?: string;
}

export interface ApiError {
  code: string;
  message?: string;
  fields?: Record<string, string>;
  params?: Record<string, string>;
}

/** PENDING: self-registered, still waiting for the activation link. */
export type UserState = 'ENABLED' | 'DISABLED' | 'PENDING' | 'ALL';

export const USER_STATES: readonly UserState[] = ['ENABLED', 'DISABLED', 'PENDING', 'ALL'];

/** Backend `AdminUserDto`. */
export interface AdminUser {
  id: number;
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  admin: boolean;
  enabled: boolean;
  /** Self-registered and its activation link not followed yet: it cannot sign in. */
  registrationPending: boolean;
  passwordSet: boolean;
  lastLoginAt: string | null;
  photoUrl?: string | null;
  /** The only active administrator: the backend refuses to revoke its right (LAST_ADMINISTRATOR). */
  lastAdministrator: boolean;
}

export interface AdminUserFilter {
  query: string | null;
  state: UserState;
}

export type UpdateUserRequest = Pick<AdminUser, 'username' | 'email' | 'firstName' | 'lastName'>;

/** Without a password the account signs in only after a reset, an SSO link or an administrator's action. */
export interface CreateUserRequest extends UpdateUserRequest {
  password?: string;
}
