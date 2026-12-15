// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.service.PlanningPokerService;
import org.tbounsiar.kanop.auth.KanopPrincipal;
import org.tbounsiar.kanop.auth.internal.LoginAccounts;

/** Planning poker rules that the HTTP steps cannot reach: races and the database rule. */
@RequiredArgsConstructor
public class PokerSteps {

    private final ApiSteps api;
    private final JdbcTemplate jdbc;
    private final LoginAccounts loginAccounts;
    private final PlanningPokerService poker;
    private final List<String> outcomes = new ArrayList<>();

    @When("{string} opens a vote on the story {string} of project {string} twice at the same time")
    public void openTwice(String username, String story, String pkey) throws Exception {
        KanopPrincipal principal = loginAccounts.loadUserByUsername(username);
        Long projectId = Long.valueOf(api.resolve("{project:" + pkey + "}"));
        Long storyId = Long.valueOf(api.resolve("{story:" + story + "}"));
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            List<Future<String>> results = new ArrayList<>();
            for (int index = 0; index < 2; index++) {
                results.add(pool.submit(() -> {
                    SecurityContextHolder.getContext().setAuthentication(UsernamePasswordAuthenticationToken
                            .authenticated(principal, null, principal.getAuthorities()));
                    try {
                        start.await();
                        poker.open(projectId, storyId);
                        return "opened";
                    } catch (ApiRuntimeException exception) {
                        return exception.getCode().name();
                    } finally {
                        SecurityContextHolder.clearContext();
                    }
                }));
            }
            start.countDown();
            outcomes.clear();
            for (Future<String> result : results) {
                outcomes.add(result.get(30, TimeUnit.SECONDS));
            }
        } finally {
            pool.shutdownNow();
        }
    }

    @Then("one opening succeeded and the other got {string}")
    public void oneOpened(String code) {
        assertThat(outcomes).containsExactlyInAnyOrder("opened", code);
    }

    @Then("the database refuses a second open vote on the story {string}")
    public void databaseRefuses(String story) {
        Long storyId = Long.valueOf(api.resolve("{story:" + story + "}"));
        Long projectId = jdbc.queryForObject("select project_id from story where id = ?", Long.class, storyId);
        assertThatThrownBy(() -> jdbc.update("insert into poker_vote (version, created_at, updated_at, project_id,"
                + " story_id, state, open_story_id) values (0, current_timestamp, current_timestamp, ?, ?, 'OPEN', ?)",
                projectId, storyId, storyId)).isInstanceOf(DataIntegrityViolationException.class);
    }

    @Then("the story {string} has {int} poker votes")
    public void votesOfStory(String story, int count) {
        Long storyId = Long.valueOf(api.resolve("{story:" + story + "}"));
        assertThat(jdbc.queryForObject("select count(*) from poker_vote where story_id = ?", Integer.class, storyId))
                .isEqualTo(count);
    }

    @When("{int} closed votes already exist on the story {string}")
    public void closedVotes(int count, String story) {
        Long storyId = Long.valueOf(api.resolve("{story:" + story + "}"));
        Long projectId = jdbc.queryForObject("select project_id from story where id = ?", Long.class, storyId);
        for (int index = 0; index < count; index++) {
            jdbc.update("insert into poker_vote (version, created_at, updated_at, project_id, story_id, state)"
                    + " values (0, current_timestamp, current_timestamp, ?, ?, 'CLOSED')", projectId, storyId);
            Long voteId = jdbc.queryForObject("select max(id) from poker_vote", Long.class);
            jdbc.update("insert into poker_round (version, created_at, updated_at, vote_id, number, state)"
                    + " values (0, current_timestamp, current_timestamp, ?, 1, 'REVEALED')", voteId);
        }
    }

    @When("the open vote on the story {string} has already played {int} rounds")
    public void rounds(String story, int count) {
        Long voteId = Long.valueOf(api.resolve("{poker:" + story + "}"));
        jdbc.update("update poker_round set state = 'REVEALED' where vote_id = ?", voteId);
        for (int number = 2; number <= count; number++) {
            jdbc.update("insert into poker_round (version, created_at, updated_at, vote_id, number, state)"
                    + " values (0, current_timestamp, current_timestamp, ?, ?, 'REVEALED')", voteId, number);
        }
    }
}
