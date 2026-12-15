// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import static org.junit.jupiter.api.Assertions.assertEquals;

import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;

@RequiredArgsConstructor
public class DocCodeLinkSteps {

    private final JdbcTemplate jdbc;

    @Given("the page {string} of project {string} is linked by {string} to {string} and the paths {string}")
    public void linked(String title, String key, String username, String repository, String paths) {
        Long pageId = pageId(title, key);
        Long repositoryId = jdbc.queryForObject("select id from scm_repository where full_path = ? order by id limit 1",
                Long.class, repository);
        Long userId = jdbc.queryForObject("select id from app_user where username = ?", Long.class, username);
        Timestamp now = Timestamp.from(Instant.now());
        jdbc.update("""
                insert into doc_page_code_link (version, created_at, updated_at, page_id, repository_id, updated_by_id)
                values (0, ?, ?, ?, ?, ?)""", now, now, pageId, repositoryId, userId);
        Long linkId = jdbc.queryForObject("select id from doc_page_code_link where page_id = ?", Long.class, pageId);
        List<String> list = Arrays.stream(paths.split(",")).map(String::strip).toList();
        for (int position = 0; position < list.size(); position++) {
            jdbc.update("insert into doc_page_code_path (link_id, position, path) values (?, ?, ?)", linkId, position,
                    list.get(position));
        }
    }

    @Then("the page {string} of project {string} has {int} review(s) to do, the review {long}")
    public void reviewsToDo(String title, String key, int count, long number) {
        List<Long> numbers = pending(title, key);
        assertEquals(count, numbers.size(), () -> "pending reviews " + numbers);
        assertEquals(number, numbers.getFirst());
    }

    @Then("the page {string} of project {string} has no review to do")
    public void noReviewToDo(String title, String key) {
        assertEquals(List.of(), pending(title, key));
    }

    private List<Long> pending(String title, String key) {
        return jdbc.queryForList("""
                select r.review_number from doc_page_review r join doc_page_code_link l on l.id = r.link_id
                where l.page_id = ? and r.reviewed_at is null order by r.id""", Long.class, pageId(title, key));
    }

    private Long pageId(String title, String key) {
        return jdbc.queryForObject("""
                select d.id from doc_page d join project p on p.id = d.project_id
                where d.title = ? and p.pkey = ? order by d.id limit 1""", Long.class, title, key);
    }
}
