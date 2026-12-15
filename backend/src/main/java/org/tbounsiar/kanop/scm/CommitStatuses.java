// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scm;

import java.util.List;
import org.tbounsiar.kanop.scm.ScmEvent.CiEvent;

/**
 * The latest status of each context of a commit, read from the forge API, and whether they are all final:
 * at least one status, none pending, and the forge listed every context.
 */
public record CommitStatuses(List<CiEvent> statuses, boolean finished) {
}
