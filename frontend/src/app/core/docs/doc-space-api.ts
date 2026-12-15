// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  DocSpace,
  DocSpaceCreateRequest,
  DocSpaceMember,
  DocSpaceRole,
} from '../../model/doc-space';

const BASE = '/api/v1/doc-spaces';

/** Documentation spaces and their members; their pages go through `DocApi` with a space target. */
@Service()
export class DocSpaceApi {
  private readonly http = inject(HttpClient);

  /** The caller's spaces; every space for an administrator. */
  list(): Observable<DocSpace[]> {
    return this.http.get<DocSpace[]>(BASE);
  }

  /** Administrators only; the creator becomes its manager. */
  create(request: DocSpaceCreateRequest): Observable<DocSpace> {
    return this.http.post<DocSpace>(BASE, request);
  }

  get(spaceId: number): Observable<DocSpace> {
    return this.http.get<DocSpace>(`${BASE}/${spaceId}`);
  }

  rename(spaceId: number, name: string): Observable<DocSpace> {
    return this.http.put<DocSpace>(`${BASE}/${spaceId}`, { name });
  }

  /** Deletes the space with all its pages. */
  delete(spaceId: number): Observable<void> {
    return this.http.delete<void>(`${BASE}/${spaceId}`);
  }

  members(spaceId: number): Observable<DocSpaceMember[]> {
    return this.http.get<DocSpaceMember[]>(`${BASE}/${spaceId}/members`);
  }

  /** Adds the user or changes their role. */
  setMember(spaceId: number, userId: number, role: DocSpaceRole): Observable<DocSpaceMember> {
    return this.http.put<DocSpaceMember>(`${BASE}/${spaceId}/members/${userId}`, { role });
  }

  removeMember(spaceId: number, userId: number): Observable<void> {
    return this.http.delete<void>(`${BASE}/${spaceId}/members/${userId}`);
  }
}
