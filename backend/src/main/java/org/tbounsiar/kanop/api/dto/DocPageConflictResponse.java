// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

/** The 409 DOC_PAGE_CONFLICT body: the version the page has now, to reload or overwrite. */
public record DocPageConflictResponse(String code, String message, int currentVersion) {
}
