// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import com.jayway.jsonpath.JsonPath;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import jakarta.servlet.http.HttpSession;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.web.csrf.HttpSessionCsrfTokenRepository;
import org.springframework.test.web.servlet.request.AbstractMockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.context.Context;
import org.tbounsiar.kanop.support.ForgeStub;
import org.tbounsiar.kanop.support.PokerCards;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.endsWith;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.forwardedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@RequiredArgsConstructor
public class ApiSteps {

    private static final String TEST_CSRF_TOKEN_ATTRIBUTE = HttpSessionCsrfTokenRepository.class.getName() + ".CSRF_TOKEN";
    private static final Pattern PLACEHOLDER =Pattern.compile("\\{(project|user|story|feature|actor|test|release|sprint|task|comment|job|scrum|kanban|template|notes|filter|tag|connection|repository|team|forgeAccount|retro|card|poker|token|page|attachment|itemAttachment|space|invitation|portfolio):([^}]+)}");

    private final Context context;
    private final ProjectRepository projectRepository;
    private final UserRepository userRepository;
    private final JdbcTemplate jdbc;
    private final ForgeStub forgeStub;

    @Given("the client sends the header {string} with value {string}")
    public void sendHeader(String name, String value) {
        context.getHeaders().put(name, value);
    }

    @Given("the client does not send the CSRF token")
    public void withoutCsrf() {
        context.setCsrfEnabled(false);
    }

    @When("the client calls {word} {string}")
    public void call(String method, String path) throws Exception {
        send(request(HttpMethod.valueOf(method), resolve(path)));
    }

    @When("the client calls {word} {string} with body")
    public void callWithBody(String method, String path, String body) throws Exception {
        send(request(HttpMethod.valueOf(method), resolve(path))
                .contentType(MediaType.APPLICATION_JSON)
                .content(resolve(body)));
    }

    @When("the client calls {word} {string} with a {string} body {string}")
    public void callWithTypedBody(String method, String path, String contentType, String body) throws Exception {
        send(request(HttpMethod.valueOf(method), resolve(path))
                .contentType(MediaType.parseMediaType(contentType))
                .content(resolve(body)));
    }

    // The path includes the context path, as a client of a server deployed under KANOP_BASE_PATH sends it.
    @When("the client calls {word} {string} under the context path {string}")
    public void callUnderContextPath(String method, String path, String contextPath) throws Exception {
        send(request(HttpMethod.valueOf(method), resolve(path)).contextPath(contextPath));
    }

    @When("the client submits the form {word} {string} with")
    public void submitForm(String method, String path, io.cucumber.datatable.DataTable fields) throws Exception {
        MockHttpServletRequestBuilder builder = request(HttpMethod.valueOf(method), path)
                .contentType(MediaType.APPLICATION_FORM_URLENCODED);
        for (Map.Entry<String, String> field : fields.asMap().entrySet()) {
            builder.param(field.getKey(), field.getValue());
        }
        send(builder);
    }

    public byte[] lastResponseBytes() {
        return context.getResult().andReturn().getResponse().getContentAsByteArray();
    }

    @Then("the response status is {int}")
    public void responseStatus(int expected) throws Exception {
        context.getResult().andExpect(status().is(expected));
    }

    @Then("the response body matches")
    public void responseBodyMatches(String expectedJson) throws Exception {
        context.getResult().andExpect(content().json(resolve(expectedJson)));
    }

    @Then("the response field {string} is {string}")
    public void responseField(String path, String expected) throws Exception {
        context.getResult().andExpect(jsonPath(path).value(expected));
    }

    @Then("the response field {string} is the number {double}")
    public void responseFieldNumber(String path, double expected) throws Exception {
        context.getResult().andExpect(jsonPath(path).value(expected));
    }

    @Then("the response field {string} is the id {string}")
    public void responseFieldId(String path, String placeholder) throws Exception {
        context.getResult().andExpect(jsonPath(path).value(Long.valueOf(resolve(placeholder))));
    }

    @Then("the response field {string} is true")
    public void responseFieldTrue(String path) throws Exception {
        context.getResult().andExpect(jsonPath(path).value(true));
    }

    @Then("the response field {string} is false")
    public void responseFieldFalse(String path) throws Exception {
        context.getResult().andExpect(jsonPath(path).value(false));
    }

    @Then("the response field {string} is null")
    public void responseFieldNull(String path) throws Exception {
        context.getResult().andExpect(jsonPath(path).value((Object) null));
    }

    @Then("the response field {string} is not null")
    public void responseFieldNotNull(String path) throws Exception {
        context.getResult().andExpect(jsonPath(path).isNotEmpty());
    }

    @Then("the response field {string} is absent")
    public void responseFieldAbsent(String path) throws Exception {
        context.getResult().andExpect(jsonPath(path).doesNotExist());
    }

    @Then("the response field {string} has {int} items")
    public void responseFieldSize(String path, int size) throws Exception {
        context.getResult().andExpect(jsonPath(path).value(hasSize(size)));
    }

    // "\n" in the expected end stands for a line break.
    @Then("the response field {string} is a text of {int} characters ending with {string}")
    public void responseFieldText(String path, int length, String suffix) throws Exception {
        String text = JsonPath.read(context.getResult().andReturn().getResponse().getContentAsString(), path);
        assertThat(text).hasSize(length).endsWith(resolve(suffix).replace("\\n", "\n"));
    }

    @Then("the response field {string} has exactly the keys {string}")
    public void responseFieldKeys(String path, String keys) throws Exception {
        Map<String, Object> object = JsonPath.read(context.getResult().andReturn().getResponse().getContentAsString(),
                path);
        assertThat(object.keySet()).containsExactlyInAnyOrder(keys.split(","));
    }

    // MockMvc writes no Set-Cookie: a servlet container issues a JSESSIONID for any session the request created.
    // Once a scenario used csrf(), spring-security-test keeps a session repository in the CSRF filter (the
    // application keeps the token in the __Host-XSRF-TOKEN cookie): a session holding only that token is no session.
    @Then("no session was opened for the client")
    public void noSessionOpened() {
        HttpSession session = context.getResult().andReturn().getRequest().getSession(false);
        if (session != null) {
            assertThat(Collections.list(session.getAttributeNames())).as("attributes of the session")
                    .containsExactly(TEST_CSRF_TOKEN_ATTRIBUTE);
        }
    }

    @Then("the response redirects to a URL ending with {string}")
    public void redirectsTo(String suffix) throws Exception {
        context.getResult().andExpect(status().is3xxRedirection())
                .andExpect(header().string("Location", endsWith(suffix)));
    }

    private Object remembered;

    @Then("the client remembers the response field {string}")
    public void remember(String path) throws Exception {
        remembered = JsonPath.read(context.getResult().andReturn().getResponse().getContentAsString(), path);
    }

    @Then("the response field {string} is the remembered value")
    public void isRemembered(String path) throws Exception {
        assertThat((Object) JsonPath.read(context.getResult().andReturn().getResponse().getContentAsString(), path))
                .isEqualTo(remembered);
    }

    @Then("the poker vote of the response hides every card but the own card {string}")
    public void pokerResponseHidden(String ownCard) throws Exception {
        PokerCards.assertHidden(context.getResult().andReturn().getResponse().getContentAsString(), "$", ownCard);
    }

    @Then("the request is forwarded to {string}")
    public void forwardedTo(String url) throws Exception {
        context.getResult().andExpect(forwardedUrl(url));
    }

    public String resolve(String template) {
        Matcher matcher = PLACEHOLDER.matcher(template.replace("{forge}", forgeStub.baseUrl()));
        StringBuilder resolved = new StringBuilder();
        while (matcher.find()) {
            String key = matcher.group(2);
            Long id = switch (matcher.group(1)) {
                case "project" -> projectRepository.findByPkey(key).map(project -> project.getId()).orElse(999_999L);
                case "user" -> userRepository.findByUsername(key).map(user -> user.getId()).orElse(999_999L);
                case "story" -> scopedId("story", key);
                case "feature" -> scopedId("feature", key);
                case "actor" -> scopedId("actor", key);
                case "release" -> scopedId("project_release", key);
                case "sprint" -> sprintId(key);
                case "task" -> scopedId("task", key);
                case "comment" -> commentId(key);
                case "job" -> lastJobId(key);
                case "scrum" -> columnId("SCRUM", key);
                case "kanban" -> columnId("KANBAN", key);
                case "template" -> scopedId("story_template", key);
                case "notes" -> scopedId("notes_template", key);
                case "filter" -> scopedId("saved_filter", key);
                case "tag" -> scopedId("tag", key);
                case "connection" -> scopedId("scm_connection", key);
                case "repository" -> repositoryId(key);
                case "forgeAccount" -> forgeAccountId(key);
                case "team" -> scopedId("team", key);
                case "retro" -> retrospectiveId(key);
                case "card" -> firstId("select id from retrospective_card where text = ? order by id", key);
                case "poker" -> pokerVoteId(key);
                case "token" -> scopedId("personal_access_token", key);
                case "page" -> firstId("select id from doc_page where title = ? order by id", key);
                case "attachment" -> firstId("select id from doc_attachment where name = ? order by id", key);
                case "itemAttachment" -> firstId("select id from item_attachment where name = ? order by id", key);
                case "space" -> firstId("select id from doc_space where pkey = ? order by id", key);
                case "portfolio" -> firstId("select id from portfolio where fkey = ? order by id", key);
                case "invitation" -> firstId("select id from invitation where email = ? order by id", key);
                default -> scopedId("acceptance_test", key);
            };
            matcher.appendReplacement(resolved, String.valueOf(id));
        }
        matcher.appendTail(resolved);
        return resolved.toString();
    }

    private Long scopedId(String table, String key) {
        int slash = key.indexOf('/');
        List<Long> ids = slash < 0
                ? jdbc.queryForList("select id from " + table + " where name = ? order by id", Long.class, key)
                : jdbc.queryForList("select t.id from " + table + " t join project p on p.id = t.project_id "
                        + "where p.pkey = ? and t.name = ? order by t.id", Long.class,
                        key.substring(0, slash), key.substring(slash + 1));
        return ids.isEmpty() ? 999_999L : ids.getFirst();
    }

    // The latest vote of the story of that name.
    private Long pokerVoteId(String storyName) {
        List<Long> ids = jdbc.queryForList("select v.id from poker_vote v join story s on s.id = v.story_id "
                + "where s.name = ? order by v.id desc", Long.class, storyName);
        return ids.isEmpty() ? 999_999L : ids.getFirst();
    }

    private Long repositoryId(String fullPath) {
        List<Long> ids = jdbc.queryForList("select id from scm_repository where full_path = ? order by id", Long.class,
                fullPath);
        return ids.isEmpty() ? 999_999L : ids.getFirst();
    }

    private Long forgeAccountId(String login) {
        List<Long> ids = jdbc.queryForList("select id from scm_account where login = ? order by id", Long.class, login);
        return ids.isEmpty() ? 999_999L : ids.getFirst();
    }

    private Long lastJobId(String hook) {
        List<Long> ids = jdbc.queryForList("select id from script_job where hook_name = ? order by id desc",
                Long.class, hook);
        return ids.isEmpty() ? 999_999L : ids.getFirst();
    }

    private Long columnId(String board, String name) {
        List<Long> ids = jdbc.queryForList("select id from board_column where board = ? and name = ? order by id",
                Long.class, board, name);
        return ids.isEmpty() ? 999_999L : ids.getFirst();
    }

    private Long commentId(String body) {
        List<Long> ids = jdbc.queryForList("select id from comment where body = ? order by id", Long.class, body);
        return ids.isEmpty() ? 999_999L : ids.getFirst();
    }

    // By the goal of its sprint.
    private Long retrospectiveId(String sprintGoal) {
        return firstId("select b.id from retrospective_board b join sprint s on s.id = b.sprint_id where s.goal = ?"
                + " order by b.id", sprintGoal);
    }

    private Long firstId(String sql, String key) {
        List<Long> ids = jdbc.queryForList(sql, Long.class, key);
        return ids.isEmpty() ? 999_999L : ids.getFirst();
    }

    private Long sprintId(String key) {
        int slash = key.indexOf('/');
        List<Long> ids = slash < 0
                ? jdbc.queryForList("select id from sprint where goal = ? order by id", Long.class, key)
                : jdbc.queryForList("select s.id from sprint s join project_release r on r.id = s.release_id "
                        + "join project p on p.id = r.project_id where p.pkey = ? and s.goal = ? order by s.id",
                        Long.class, key.substring(0, slash), key.substring(slash + 1));
        return ids.isEmpty() ? 999_999L : ids.getFirst();
    }

    public void send(AbstractMockHttpServletRequestBuilder<?> builder) throws Exception {
        context.getHeaders().forEach(builder::header);
        context.getCookies().forEach(builder::cookie);
        context.getParameters().forEach(builder::param);
        if (context.getAuth() != null) {
            builder.with(context.getAuth());
        }
        if (context.getSession() != null) {
            builder.session(context.getSession());
        }
        if (context.isCsrfEnabled()) {
            builder.with(csrf().asHeader());
        }
        if (context.getRemoteAddress() != null) {
            builder.with(request -> {
                request.setRemoteAddr(context.getRemoteAddress());
                return request;
            });
        }
        context.setResult(context.getMockMvc().perform(builder));
        MockHttpSession session = (MockHttpSession) context.getResult().andReturn().getRequest().getSession(false);
        context.setSession(session == null || session.isInvalid() ? null : session);
    }
}
