// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.exception;

import java.util.Locale;
import org.springframework.dao.DataIntegrityViolationException;

/** Names the unique constraint behind an integrity violation (H2 and PostgreSQL both quote it in the message). */
public final class UniqueConstraints {

    private UniqueConstraints() {
    }

    public static boolean violates(DataIntegrityViolationException exception, String constraint) {
        String detail = String.valueOf(exception.getMostSpecificCause().getMessage()).toLowerCase(Locale.ROOT);
        return detail.contains(constraint);
    }
}
