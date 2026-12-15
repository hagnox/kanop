// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config;

import java.util.Arrays;
import java.util.Comparator;
import java.util.Objects;
import lombok.extern.slf4j.Slf4j;
import org.flywaydb.core.api.MigrationInfo;
import org.flywaydb.core.api.MigrationInfoService;
import org.flywaydb.core.api.MigrationState;
import org.flywaydb.core.api.MigrationVersion;

/**
 * Stops the start on a database that holds migrations this version does not know: it was migrated by a newer
 * Kanop. Flyway only warns about it (Spring Boot ignores future migrations by default), and this version could
 * then fail on tables it does not know or damage data. Runs before anything is migrated.
 */
@Slf4j
public final class NewerSchemaCheck {

    private NewerSchemaCheck() {
    }

    public static void refuseNewerSchema(MigrationInfoService migrations) {
        MigrationInfo[] all = migrations.all();
        MigrationVersion newest = newest(all, true);
        if (newest == null) {
            return;
        }
        MigrationVersion known = newest(all, false);
        String message = "The database schema is at version " + newest + ", newer than version " + known
                + ", the latest this version of Kanop knows: a newer Kanop migrated it. Start that newer version,"
                + " or restore the backup taken before the upgrade, see the Roll back section of the Operations page"
                + " (administration/operations/#roll-back).";
        log.error(message);
        throw new IllegalStateException(message);
    }

    private static MigrationVersion newest(MigrationInfo[] migrations, boolean future) {
        return Arrays.stream(migrations)
                .filter(migration -> isFuture(migration.getState()) == future)
                .map(MigrationInfo::getVersion)
                .filter(Objects::nonNull)
                .max(Comparator.naturalOrder())
                .orElse(null);
    }

    private static boolean isFuture(MigrationState state) {
        return state == MigrationState.FUTURE_SUCCESS || state == MigrationState.FUTURE_FAILED;
    }
}
