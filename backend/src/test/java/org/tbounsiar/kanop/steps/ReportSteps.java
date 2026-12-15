// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import io.cucumber.java.Before;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.tbounsiar.kanop.support.TestClock;

import static org.assertj.core.api.Assertions.assertThat;

@RequiredArgsConstructor
public class ReportSteps {

    private final TestClock clock;
    private final JdbcTemplate jdbc;
    private final ApiSteps api;

    @Before
    public void resetClock() {
        clock.reset();
    }

    @Given("today is {string}")
    public void today(String date) {
        clock.setToday(LocalDate.parse(date));
    }

    /** Moves the story through the API, then dates the state change it recorded (local time of the clock zone). */
    @Given("the story {string} moved to the Kanban column {string} at {string}")
    public void kanbanMove(String story, String column, String at) throws Exception {
        Long projectId = jdbc.queryForObject("select min(project_id) from story where name = ?", Long.class, story);
        api.callWithBody("PUT", "/api/v1/projects/" + projectId + "/kanban/stories/{story:" + story + "}",
                "{\"columnId\": {kanban:" + column + "}}");
        api.responseStatus(200);
        Timestamp when = Timestamp.from(LocalDateTime.parse(at).atZone(clock.getZone()).toInstant());
        int updated = jdbc.update("update activity set created_at = ? where id = (select max(id) from activity "
                + "where target_type = 'STORY' and code = 'STATE' and target_id = (select min(id) from story "
                + "where name = ?))", when, story);
        assertThat(updated).as("state change of %s", story).isEqualTo(1);
    }

    @Given("the task {string} has spent {double} hours")
    public void taskSpent(String name, double spent) {
        jdbc.update("update task set spent = ? where name = ?", BigDecimal.valueOf(spent), name);
    }

    @Given("the feature {string} belongs to the release {string}")
    public void featureRelease(String feature, String release) {
        jdbc.update("update feature set release_id = (select min(id) from project_release where name = ?) "
                + "where name = ?", release, feature);
    }

    @Then("the sprint {string} has {int} snapshots")
    public void snapshotCount(String goal, int expected) {
        assertThat(jdbc.queryForObject("select count(*) from sprint_snapshot n join sprint s on s.id = n.sprint_id "
                + "where s.goal = ?", Integer.class, goal)).isEqualTo(expected);
    }

    @Then("the sprint {string} has the snapshot")
    public void snapshot(String goal, io.cucumber.datatable.DataTable table) {
        for (Map<String, String> expected : table.asMaps()) {
            List<Map<String, Object>> rows = jdbc.queryForList("select n.* from sprint_snapshot n join sprint s "
                    + "on s.id = n.sprint_id where s.goal = ? and n.snapshot_date = ?", goal,
                    java.sql.Date.valueOf(LocalDate.parse(expected.get("date"))));
            assertThat(rows).as("snapshot of %s on %s", goal, expected.get("date")).hasSize(1);
            Map<String, Object> row = rows.getFirst();
            expected.forEach((column, value) -> {
                if (!column.equals("date")) {
                    assertThat(new BigDecimal(row.get(column).toString()).compareTo(new BigDecimal(value)))
                            .as("%s on %s: %s", column, expected.get("date"), row.get(column)).isZero();
                }
            });
        }
    }
}
