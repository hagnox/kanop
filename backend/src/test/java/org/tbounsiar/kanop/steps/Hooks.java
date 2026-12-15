// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import io.cucumber.java.Before;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import java.time.Duration;
import org.tbounsiar.kanop.api.service.EntityChangePublisher;
import org.tbounsiar.kanop.auth.internal.LoginThrottle;
import org.tbounsiar.kanop.auth.external.SsoPictureListener;
import org.tbounsiar.kanop.push.EventStreams;
import org.tbounsiar.kanop.push.StreamOpenLimiter;
import org.tbounsiar.kanop.support.CapturingMailSender;
import org.tbounsiar.kanop.support.StubHostResolver;

@RequiredArgsConstructor
public class Hooks {

    private final JdbcTemplate jdbc;
    private final CapturingMailSender mail;
    private final SsoPictureListener pictures;
    private final StubHostResolver resolver;
    private final EventStreams streams;
    private final StreamOpenLimiter streamOpens;
    private final EntityChangePublisher changeEvents;
    private final LoginThrottle loginThrottle;

    @Before(order = 0)
    public void cleanDatabase() {
        streams.closeAll();
        // User ids restart with the tables: a user of this scenario must not inherit the opens of a previous one.
        streamOpens.clear();
        loginThrottle.clear();
        if (!changeEvents.awaitIdle(Duration.ofSeconds(10))) {
            throw new IllegalStateException("Change events still being built");
        }
        mail.release();
        mail.awaitDelivery();
        resolver.release();
        if (!pictures.awaitIdle(Duration.ofSeconds(10))) {
            throw new IllegalStateException("SSO pictures still pending");
        }
        List<String> tables = jdbc.queryForList(
                "select table_name from information_schema.tables "
                        + "where upper(table_schema) = 'PUBLIC' and table_type = 'BASE TABLE' "
                        + "and lower(table_name) <> 'flyway_schema_history'", String.class);
        jdbc.execute("SET REFERENTIAL_INTEGRITY FALSE");
        tables.forEach(table -> jdbc.execute("TRUNCATE TABLE \"" + table + "\" RESTART IDENTITY"));
        jdbc.execute("SET REFERENTIAL_INTEGRITY TRUE");
        // The scenarios run as on an upgraded instance, where API, command line and MCP access stay on.
        jdbc.update("insert into programmatic_access_settings (created_at, updated_at, personal_tokens_enabled,"
                + " mcp_enabled) values (current_timestamp, current_timestamp, true, true)");
    }
}
