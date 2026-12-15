// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;

import io.cucumber.datatable.DataTable;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.tbounsiar.kanop.api.model.RetrospectiveBoard;
import org.tbounsiar.kanop.api.model.RetrospectiveCard;
import org.tbounsiar.kanop.api.model.RetrospectiveTemplate;
import org.tbounsiar.kanop.api.model.RetrospectiveVote;
import org.tbounsiar.kanop.api.model.Sprint;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.RetrospectiveBoardRepository;
import org.tbounsiar.kanop.api.repository.RetrospectiveCardRepository;
import org.tbounsiar.kanop.api.repository.RetrospectiveVoteRepository;
import org.tbounsiar.kanop.api.repository.SprintRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.internal.LoginAccounts;
import org.tbounsiar.kanop.context.Context;
import org.tbounsiar.kanop.support.Anonymity;

/** Retrospective boards, cards and votes written without the API, and the anonymity checks on answers. */
@RequiredArgsConstructor
public class RetrospectiveSteps {

    private final Context context;
    private final JdbcTemplate jdbc;
    private final SprintRepository sprintRepository;
    private final ProjectRepository projectRepository;
    private final UserRepository userRepository;
    private final RetrospectiveBoardRepository boardRepository;
    private final RetrospectiveCardRepository cardRepository;
    private final RetrospectiveVoteRepository voteRepository;
    private final LoginAccounts loginAccounts;
    private final ApiSteps api;
    private final List<MvcResult> simultaneous = new ArrayList<>();

    @Given("the sprint {string} has an open retrospective board")
    public void openBoard(String goal) {
        Sprint sprint = sprint(goal);
        RetrospectiveBoard board = new RetrospectiveBoard();
        board.setProject(projectRepository.getReferenceById(jdbc.queryForObject(
                "select r.project_id from project_release r where r.id = ?", Long.class, sprint.getRelease().getId())));
        board.setSprint(sprint);
        board.setTemplate(RetrospectiveTemplate.KEEP_IMPROVE_IDEAS);
        boardRepository.save(board);
    }

    @Given("{string} wrote the card {string} in the column {string} of the retrospective of {string}")
    public void card(String username, String text, String column, String goal) {
        RetrospectiveBoard board = board(goal);
        RetrospectiveCard card = new RetrospectiveCard();
        card.setBoard(board);
        card.setProject(board.getProject());
        card.setAuthor(userRepository.findByUsername(username).orElseThrow());
        card.setColumn(column);
        card.setText(text);
        cardRepository.save(card);
    }

    @Given("{string} voted for the card {string}")
    public void vote(String username, String text) {
        RetrospectiveCard card = cardRepository.findById(cardId(text)).orElseThrow();
        RetrospectiveVote vote = new RetrospectiveVote();
        vote.setBoard(card.getBoard());
        vote.setCard(card);
        vote.setUser(userRepository.findByUsername(username).orElseThrow());
        voteRepository.save(vote);
    }

    @Given("the app {string} is switched off in the project {string}")
    public void switchedOff(String appId, String pkey) {
        jdbc.update("update project_app set enabled = false where app_id = ? and project_id = (select id from project"
                + " where pkey = ?)", appId, pkey);
    }

    @Given("the sprint {string} has the retrospective text {string}")
    public void retrospectiveText(String goal, String text) {
        jdbc.update("update sprint set retrospective = ? where goal = ?", text, goal);
    }

    @Given("the user {string} uses the language {string}")
    public void language(String username, String language) {
        jdbc.update("update app_user set language = ? where username = ?", language, username);
    }

    @Then("the sprint {string} has the retrospective text")
    public void retrospectiveTextIs(String goal, String expected) {
        assertThat(jdbc.queryForObject("select retrospective from sprint where goal = ?", String.class, goal))
                .isEqualTo(expected.replace("\r\n", "\n"));
    }

    @Given("{string} wrote {int} cards in the column {string} of the retrospective of {string}")
    public void cards(String username, int count, String column, String goal) {
        for (int index = 1; index <= count; index++) {
            card(username, username + " card " + index, column, goal);
        }
    }

    @Given("the sprint {string} has a retrospective text of {int} characters")
    public void longRetrospectiveText(String goal, int length) {
        jdbc.update("update sprint set retrospective = ? where goal = ?", "x".repeat(length), goal);
    }

    @Then("the retrospective text of the sprint {string} starts with {int} characters {string}, contains {string} and"
            + " has at most {int} characters")
    public void retrospectiveTextBounds(String goal, int count, String character, String part, int max) {
        String text = jdbc.queryForObject("select retrospective from sprint where goal = ?", String.class, goal);
        assertThat(text).startsWith(character.repeat(count)).contains(part);
        assertThat(text.length()).isLessThanOrEqualTo(max);
    }

    // Each row is sent from its own thread, all released together, as the same user's or several users' clicks.
    @When("these requests are sent at the same time")
    public void simultaneous(DataTable table) throws Exception {
        List<Map<String, String>> rows = table.asMaps();
        CyclicBarrier start = new CyclicBarrier(rows.size());
        MockMvc mockMvc = context.getMockMvc();
        simultaneous.clear();
        try (ExecutorService executor = Executors.newFixedThreadPool(rows.size())) {
            List<Future<MvcResult>> answers = new ArrayList<>();
            for (Map<String, String> row : rows) {
                RequestPostProcessor user = user(loginAccounts.loadUserByUsername(row.get("user")));
                String body = row.get("body");
                MockHttpServletRequestBuilder request = request(HttpMethod.valueOf(row.get("method")),
                        api.resolve(row.get("path"))).with(user).with(csrf().asHeader())
                        .contentType(MediaType.APPLICATION_JSON).content(body == null ? "" : api.resolve(body));
                answers.add(executor.submit(() -> {
                    start.await(30, TimeUnit.SECONDS);
                    return mockMvc.perform(request).andReturn();
                }));
            }
            for (Future<MvcResult> answer : answers) {
                simultaneous.add(answer.get(60, TimeUnit.SECONDS));
            }
        }
    }

    @Then("{int} of these requests answered {int}")
    public void simultaneousStatus(int count, int status) {
        assertThat(simultaneous.stream().filter(result -> result.getResponse().getStatus() == status).count())
                .isEqualTo(count);
    }

    @Then("{int} of these requests answered {int} with the code {string}")
    public void simultaneousCode(int count, int status, String code) throws Exception {
        int matching = 0;
        for (MvcResult result : simultaneous) {
            if (result.getResponse().getStatus() == status
                    && result.getResponse().getContentAsString().contains("\"code\":\"" + code + "\"")) {
                matching++;
            }
        }
        assertThat(matching).isEqualTo(count);
    }

    @Then("the response does not mention the user {string}")
    public void responseDoesNotMention(String username) throws Exception {
        Anonymity.assertNotMentioned(context.getResult().andReturn().getResponse().getContentAsString(),
                userRepository.findByUsername(username).orElseThrow());
    }

    @Then("the retrospective of {string} has {int} cards and {int} votes")
    public void counts(String goal, int cards, int votes) {
        Long boardId = board(goal).getId();
        assertThat(cardRepository.findByBoard(boardId)).hasSize(cards);
        assertThat(voteRepository.findByBoard(boardId)).hasSize(votes);
    }

    private RetrospectiveBoard board(String goal) {
        return boardRepository.findAll().stream().filter(board -> board.getSprint().getId().equals(sprint(goal).getId()))
                .findFirst().orElseThrow();
    }

    private Long cardId(String text) {
        List<Long> ids = jdbc.queryForList("select id from retrospective_card where text = ? order by id", Long.class,
                text);
        return ids.getFirst();
    }

    private Sprint sprint(String goal) {
        Long id = jdbc.queryForObject("select id from sprint where goal = ? order by id limit 1", Long.class, goal);
        return sprintRepository.findById(id).orElseThrow();
    }
}
