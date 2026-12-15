// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.time.Instant;
import org.tbounsiar.kanop.api.model.User;

/** A page version without its body. */
public record DocPageVersionRow(int number, String title, Instant createdAt, User author) {
}
