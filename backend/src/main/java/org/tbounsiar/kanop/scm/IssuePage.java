// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scm;

import java.util.List;

/** hasMore comes from the forge's paging headers; a page may hold fewer issues than asked, even none. */
public record IssuePage(List<ForgeIssue> issues, boolean hasMore) {
}
