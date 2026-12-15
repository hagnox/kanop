// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config;

import org.springframework.boot.flyway.autoconfigure.FlywayMigrationStrategy;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.tbounsiar.kanop.config.management.ManagementServer;

@Configuration
public class MigrationConfig {

    // Asking for the settings binds and validates them before the schema is migrated, so a deployment that
    // refuses to start (no public URL, for instance) leaves its database as it was. A database migrated by a
    // newer version is refused before anything is migrated too.
    @Bean
    public FlywayMigrationStrategy migrateWithValidSettings(KanopProperties validSettings, Environment environment) {
        ManagementServer.requireSeparatePort(environment);
        return flyway -> {
            NewerSchemaCheck.refuseNewerSchema(flyway.info());
            flyway.migrate();
        };
    }
}
