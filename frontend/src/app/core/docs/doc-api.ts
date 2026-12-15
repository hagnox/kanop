// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  DocAttachment,
  DocAttachmentKind,
  DocBacklink,
  DocBacklinkSource,
  DocBodyFragmentRequest,
  DocSectionAddRequest,
  DocPage,
  DocPageCodeLink,
  DocPageCodeLinkRequest,
  DocPageCreateRequest,
  DocPageDiff,
  DocPageMoveRequest,
  DocPageNode,
  DocPageToReview,
  DocPageUpdateRequest,
  DocPageVersion,
  DocPageVersionSummary,
  DocReference,
  DocSection,
} from '../../model/doc';
import { DocTarget, targetApi } from './doc-target';

/**
 * Documentation pages of a project or of a documentation space: tree, content, history,
 * references and attachments. Backlinks, code links and reviews exist in projects only.
 */
@Service()
export class DocApi {
  private readonly http = inject(HttpClient);

  private base(target: DocTarget): string {
    return typeof target === 'number' ? `${targetApi(target)}/docs` : targetApi(target);
  }

  private page(target: DocTarget, pageId: number): string {
    return `${this.base(target)}/pages/${pageId}`;
  }

  private attachment(target: DocTarget, attachmentId: number): string {
    return `${this.base(target)}/attachments/${attachmentId}`;
  }

  listPages(target: DocTarget): Observable<DocPageNode[]> {
    return this.http.get<DocPageNode[]>(`${this.base(target)}/pages`);
  }

  createPage(target: DocTarget, request: DocPageCreateRequest): Observable<DocPage> {
    return this.http.post<DocPage>(`${this.base(target)}/pages`, request);
  }

  getPage(target: DocTarget, pageId: number): Observable<DocPage> {
    return this.http.get<DocPage>(this.page(target, pageId));
  }

  updatePage(
    target: DocTarget,
    pageId: number,
    request: DocPageUpdateRequest,
  ): Observable<DocPage> {
    return this.http.put<DocPage>(this.page(target, pageId), request);
  }

  listSections(target: DocTarget, pageId: number): Observable<DocSection[]> {
    return this.http.get<DocSection[]>(`${this.page(target, pageId)}/sections`);
  }

  addSection(
    target: DocTarget,
    pageId: number,
    request: DocSectionAddRequest,
  ): Observable<DocPage> {
    return this.http.post<DocPage>(`${this.page(target, pageId)}/sections`, request);
  }

  replaceFragment(
    target: DocTarget,
    pageId: number,
    request: DocBodyFragmentRequest,
  ): Observable<DocPage> {
    return this.http.patch<DocPage>(`${this.page(target, pageId)}/body`, request);
  }

  movePage(
    target: DocTarget,
    pageId: number,
    request: DocPageMoveRequest,
  ): Observable<DocPageNode> {
    return this.http.post<DocPageNode>(`${this.page(target, pageId)}/move`, request);
  }

  /** Deletes the page and its whole subtree. */
  deletePage(target: DocTarget, pageId: number): Observable<void> {
    return this.http.delete<void>(this.page(target, pageId));
  }

  /** Newest first. */
  listVersions(target: DocTarget, pageId: number): Observable<DocPageVersionSummary[]> {
    return this.http.get<DocPageVersionSummary[]>(`${this.page(target, pageId)}/versions`);
  }

  getVersion(target: DocTarget, pageId: number, number: number): Observable<DocPageVersion> {
    return this.http.get<DocPageVersion>(`${this.page(target, pageId)}/versions/${number}`);
  }

  compareVersions(
    target: DocTarget,
    pageId: number,
    from: number,
    to: number,
  ): Observable<DocPageDiff> {
    return this.http.get<DocPageDiff>(`${this.page(target, pageId)}/diff`, {
      params: { from, to },
    });
  }

  /** Writes the old content as a new version. */
  restoreVersion(
    target: DocTarget,
    pageId: number,
    number: number,
    baseVersion: number,
  ): Observable<DocPage> {
    return this.http.post<DocPage>(`${this.page(target, pageId)}/versions/${number}/restore`, {
      baseVersion,
    });
  }

  resolveReferences(target: DocTarget, references: readonly string[]): Observable<DocReference[]> {
    return this.http.post<DocReference[]>(`${this.base(target)}/references/resolve`, {
      references,
    });
  }

  /** Pages citing a story, task or feature that the caller can read. */
  listBacklinks(
    projectId: number,
    source: DocBacklinkSource,
    itemId: number,
  ): Observable<DocBacklink[]> {
    return this.http.get<DocBacklink[]>(
      `/api/v1/projects/${projectId}/${source}/${itemId}/doc-pages`,
    );
  }

  listAttachments(target: DocTarget, pageId: number): Observable<DocAttachment[]> {
    return this.http.get<DocAttachment[]>(`${this.page(target, pageId)}/attachments`);
  }

  /** The server detects the type from the bytes, not from the file's declared type. */
  addAttachment(
    target: DocTarget,
    pageId: number,
    file: Blob,
    kind: DocAttachmentKind,
    name?: string,
  ): Observable<DocAttachment> {
    const body = fileBody(file, name);
    body.append('kind', kind);
    return this.http.post<DocAttachment>(`${this.page(target, pageId)}/attachments`, body);
  }

  /** Keeps the attachment's kind; used when a draw.io diagram is saved again. */
  replaceAttachment(
    target: DocTarget,
    attachmentId: number,
    file: Blob,
    name?: string,
  ): Observable<DocAttachment> {
    return this.http.put<DocAttachment>(
      `${this.attachment(target, attachmentId)}/content`,
      fileBody(file, name),
    );
  }

  deleteAttachment(target: DocTarget, attachmentId: number): Observable<void> {
    return this.http.delete<void>(this.attachment(target, attachmentId));
  }

  /** Answers a link with `repositoryId` null for a page that documents no code. */
  getCodeLink(projectId: number, pageId: number): Observable<DocPageCodeLink> {
    return this.http.get<DocPageCodeLink>(`${this.page(projectId, pageId)}/code-link`);
  }

  /** Moving the link to another repository drops the pending reviews. */
  setCodeLink(
    projectId: number,
    pageId: number,
    request: DocPageCodeLinkRequest,
  ): Observable<DocPageCodeLink> {
    return this.http.put<DocPageCodeLink>(`${this.page(projectId, pageId)}/code-link`, request);
  }

  deleteCodeLink(projectId: number, pageId: number): Observable<void> {
    return this.http.delete<void>(`${this.page(projectId, pageId)}/code-link`);
  }

  markReviewed(projectId: number, pageId: number): Observable<DocPageCodeLink> {
    return this.http.post<DocPageCodeLink>(`${this.page(projectId, pageId)}/reviewed`, {});
  }

  listReviews(projectId: number): Observable<DocPageToReview[]> {
    return this.http.get<DocPageToReview[]>(`${this.base(projectId)}/reviews`);
  }
}

function fileBody(file: Blob, name?: string): FormData {
  const body = new FormData();
  if (name === undefined) {
    body.append('file', file);
  } else {
    body.append('file', file, name);
  }
  return body;
}
