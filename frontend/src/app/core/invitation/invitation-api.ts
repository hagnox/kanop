// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  Invitation,
  InvitationPreview,
  InvitationScope,
  InvitationSent,
} from '../../model/invitation';

/** E-mail invitations of a project, a team or a portfolio, and the public read of an invitation link. */
@Service()
export class InvitationApi {
  private readonly http = inject(HttpClient);

  list(scope: InvitationScope, id: number): Observable<Invitation[]> {
    return this.http.get<Invitation[]>(base(scope, id));
  }

  invite(
    scope: InvitationScope,
    id: number,
    email: string,
    role: string,
  ): Observable<InvitationSent> {
    return this.http.post<InvitationSent>(base(scope, id), { email, role });
  }

  revoke(scope: InvitationScope, id: number, invitationId: number): Observable<void> {
    return this.http.delete<void>(`${base(scope, id)}/${invitationId}`);
  }

  preview(token: string): Observable<InvitationPreview> {
    return this.http.post<InvitationPreview>('/api/v1/auth/invitation', { token });
  }
}

const PATHS: Record<InvitationScope, string> = {
  project: 'projects',
  team: 'teams',
  portfolio: 'portfolios',
};

function base(scope: InvitationScope, id: number): string {
  return `/api/v1/${PATHS[scope]}/${id}/invitations`;
}
