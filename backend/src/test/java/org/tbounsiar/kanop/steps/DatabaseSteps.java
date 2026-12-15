// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import com.zaxxer.hikari.HikariDataSource;
import io.cucumber.java.en.Given;
import java.sql.SQLException;
import java.util.Collections;
import java.util.List;
import javax.sql.DataSource;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;

import static org.assertj.core.api.Assertions.assertThat;

@RequiredArgsConstructor
public class DatabaseSteps {

    private final DataSource dataSource;
    private final JdbcTemplate jdbc;

    // Same path as a connection reaching its maximum lifetime; the pool closes it on its own thread, hence the wait.
    @Given("the connection pool has replaced all its connections")
    public void replaceAllConnections() throws SQLException, InterruptedException {
        List<Integer> retired = sessionIds();
        dataSource.unwrap(HikariDataSource.class).getHikariPoolMXBean().softEvictConnections();
        long deadline = System.currentTimeMillis() + 10_000;
        List<Integer> open = sessionIds();
        while (!Collections.disjoint(open, retired) && System.currentTimeMillis() < deadline) {
            Thread.sleep(50);
            open = sessionIds();
        }
        assertThat(open).as("database sessions still open after the pool replaced them")
                .doesNotContainAnyElementsOf(retired);
    }

    private List<Integer> sessionIds() {
        return jdbc.queryForList("select session_id from information_schema.sessions", Integer.class);
    }
}
