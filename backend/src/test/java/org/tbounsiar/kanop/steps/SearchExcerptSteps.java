// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import io.cucumber.java.en.Given;
import io.cucumber.java.en.When;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;

import static org.assertj.core.api.Assertions.assertThat;

@RequiredArgsConstructor
public class SearchExcerptSteps {

    private final DocSteps docs;
    private final ApiSteps api;
    private final JdbcTemplate jdbc;

    @Given("{int} doc pages titled {string} in project {string} hold {string} repeated to {int} KiB then {string}")
    public void hostilePages(int count, String title, String key, String mark, int kib, String tail) {
        String body = mark.repeat(kib * 1024 / mark.length()) + tail;
        for (int i = 1; i <= count; i++) {
            String name = title + " " + i;
            docs.rootPageExists(name, key);
            assertThat(jdbc.update("update doc_page set body = ? where title = ?", body, name)).isEqualTo(1);
        }
    }

    @When("the client calls GET {string} and the answer takes less than {int} ms")
    public void timedGet(String path, int millis) throws Exception {
        long start = System.nanoTime();
        api.call("GET", path);
        long elapsed = (System.nanoTime() - start) / 1_000_000;
        assertThat(elapsed).as("answer time in ms").isLessThan(millis);
    }
}
