// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import static org.assertj.core.api.Assertions.assertThat;

import com.jayway.jsonpath.JsonPath;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.tbounsiar.kanop.api.dto.AssistantSettingsRequest;
import org.tbounsiar.kanop.api.model.AssistantProvider;
import org.tbounsiar.kanop.api.model.AssistantUsagePeriod;
import org.tbounsiar.kanop.api.model.AssistantUsageUnit;
import org.tbounsiar.kanop.api.service.AssistantSettingsService;
import org.tbounsiar.kanop.context.Context;
import org.tbounsiar.kanop.support.ForgeStub;
import tools.jackson.databind.json.JsonMapper;

/**
 * Conversations with the assistant against an OpenAI-compatible stub ({forge}/v1): each model turn is queued, then
 * the server-sent events of the last answer are read back.
 */
@RequiredArgsConstructor
public class AssistantConversationSteps {

    static final String CHAT = "/v1/chat/completions";
    static final String API_KEY = "sk-test-only-conv-0001";

    private record Event(String name, String data) {
    }

    private final ForgeStub providerStub;
    private final AssistantSettingsService settings;
    private final ApiSteps api;
    private final Context context;
    private final JdbcTemplate jdbc;
    private final JsonMapper json = JsonMapper.builder().build();
    private Long conversationId;
    private Long confirmationId;
    private int calls;

    @Given("the assistant is enabled on the model provider stub")
    public void enabled() {
        SecurityContextHolder.getContext().setAuthentication(
                new TestingAuthenticationToken("root", null, "ROLE_ADMIN"));
        try {
            settings.update(new AssistantSettingsRequest(AssistantProvider.OPENAI_COMPATIBLE,
                    providerStub.baseUrl() + "/v1", "gpt-test", API_KEY, true, true, List.of(), null,
                    AssistantUsageUnit.REQUESTS, AssistantUsagePeriod.DAY));
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    @Given("the assistant is turned off")
    public void turnedOff() {
        jdbc.update("update assistant_settings set enabled = false");
    }

    @Given("the assistant is allowed only on the project {string}")
    public void allowedOnly(String key) {
        jdbc.update("delete from assistant_allowed_project");
        jdbc.update("insert into assistant_allowed_project (settings_id, project_id) "
                + "select s.id, p.id from assistant_settings s, project p where p.pkey = ?", key);
    }

    @Given("the assistant usage cap is {long} request(s) a day")
    public void cap(long cap) {
        jdbc.update("update assistant_settings set usage_cap = ?", cap);
    }

    @Given("the model answers {string}")
    public void modelAnswers(String text) {
        Map<String, Object> message = new java.util.LinkedHashMap<>();
        message.put("role", "assistant");
        message.put("content", text);
        queue(message);
    }

    @Given("the model calls the tool {string} with")
    public void modelCalls(String tool, String arguments) {
        Map<String, Object> function = Map.of("name", tool, "arguments", api.resolve(arguments));
        Map<String, Object> message = new java.util.LinkedHashMap<>();
        message.put("role", "assistant");
        message.put("content", null);
        message.put("tool_calls", List.of(Map.of("id", "call_" + ++calls, "type", "function", "function", function)));
        queue(message);
    }

    @When("the client asks the assistant {string} on the project {string}")
    public void ask(String text, String key) throws Exception {
        api.callWithBody("POST", "/api/v1/assistant/conversations", body(text, key));
        remember();
    }

    @When("the client asks the assistant {string} outside any project")
    public void askOutside(String text) throws Exception {
        api.callWithBody("POST", "/api/v1/assistant/conversations", json.writeValueAsString(Map.of("content", text)));
        remember();
    }

    @When("the client asks the assistant again {string} on the project {string}")
    public void askAgain(String text, String key) throws Exception {
        api.callWithBody("POST", "/api/v1/assistant/conversations/" + conversationId + "/messages", body(text, key));
        remember();
    }

    @When("the client asks the assistant again {string} outside any project")
    public void askAgainOutside(String text) throws Exception {
        api.callWithBody("POST", "/api/v1/assistant/conversations/" + conversationId + "/messages",
                json.writeValueAsString(Map.of("content", text)));
        remember();
    }

    @When("the client confirms the change")
    public void confirm() throws Exception {
        api.call("POST", "/api/v1/assistant/conversations/" + conversationId + "/confirmations/" + confirmationId
                + "/confirm");
        remember();
    }

    @When("the client cancels the change")
    public void cancel() throws Exception {
        api.call("POST", "/api/v1/assistant/conversations/" + conversationId + "/confirmations/" + confirmationId
                + "/cancel");
        remember();
    }

    @When("the client calls {word} on the conversation")
    public void onConversation(String method) throws Exception {
        api.call(method, "/api/v1/assistant/conversations/" + conversationId);
    }

    @Then("the assistant events are {string}")
    public void events(String names) throws Exception {
        assertThat(events().stream().map(Event::name).toList())
                .containsExactlyElementsOf(Arrays.stream(names.split(",")).map(String::strip).toList());
    }

    @Then("the assistant event {string} field {string} is {string}")
    public void eventField(String name, String path, String expected) throws Exception {
        assertThat(String.valueOf((Object) JsonPath.read(last(name), path))).isEqualTo(api.resolve(expected));
    }

    @Then("the assistant event {string} field {string} contains {string}")
    public void eventFieldContains(String name, String path, String expected) throws Exception {
        assertThat(String.valueOf((Object) JsonPath.read(last(name), path))).contains(api.resolve(expected));
    }

    @Then("the assistant event {string} field {string} is not null")
    public void eventFieldSet(String name, String path) throws Exception {
        assertThat((Object) JsonPath.read(last(name), path)).isNotNull();
    }

    @Then("the model provider request {int} contains {string}")
    public void requestContains(int index, String text) {
        assertThat(chatRequests().get(index - 1)).contains(api.resolve(text));
    }

    @Then("the model provider request {int} does not contain {string}")
    public void requestLacks(int index, String text) {
        assertThat(chatRequests().get(index - 1)).doesNotContain(api.resolve(text));
    }

    @Then("the story {string} has a history entry from the assistant by {string}")
    public void historyFromAssistant(String story, String username) {
        assertThat(assistantEntries(story, username)).isPositive();
    }

    @Then("the story {string} has no history entry from the assistant")
    public void noHistoryFromAssistant(String story) {
        assertThat(jdbc.queryForObject("select count(*) from activity a join story s on s.id = a.target_id "
                + "where a.target_type = 'STORY' and s.name = ? and a.source is not null", Long.class, story))
                .isZero();
    }

    @Then("the audit event {word} by {string} has the source {string}")
    public void auditSource(String action, String username, String source) {
        assertThat(jdbc.queryForList("select source from audit_event where action = ? and actor_name = ? "
                + "order by id desc", String.class, action, username)).first().isEqualTo(source);
    }

    private long assistantEntries(String story, String username) {
        return jdbc.queryForObject("select count(*) from activity a join story s on s.id = a.target_id "
                + "join app_user u on u.id = a.user_id where a.target_type = 'STORY' and s.name = ? "
                + "and u.username = ? and a.source = 'ASSISTANT'", Long.class, story, username);
    }

    private void queue(Map<String, Object> message) {
        Map<String, Object> answer = Map.of("id", "chatcmpl-test", "object", "chat.completion",
                "choices", List.of(Map.of("index", 0, "message", message, "finish_reason", "stop")),
                "usage", Map.of("prompt_tokens", 10, "completion_tokens", 5, "total_tokens", 15));
        providerStub.queue("POST", CHAT, 200, json.writeValueAsString(answer));
    }

    private String body(String text, String key) {
        return json.writeValueAsString(Map.of("content", text, "projectId", Long.valueOf(api.resolve(
                "{project:" + key + "}"))));
    }

    private List<String> chatRequests() {
        return providerStub.received("POST", CHAT).stream().map(ForgeStub.Received::body).toList();
    }

    // Keeps the conversation and the waiting confirmation named by the last answer, for the next steps.
    private void remember() throws Exception {
        for (Event event : events()) {
            if (event.name().equals("conversation")) {
                conversationId = ((Number) JsonPath.read(event.data(), "$.id")).longValue();
            }
            if (event.name().equals("confirmation")) {
                confirmationId = ((Number) JsonPath.read(event.data(), "$.id")).longValue();
            }
        }
    }

    private String last(String name) throws Exception {
        List<Event> found = events().stream().filter(event -> event.name().equals(name)).toList();
        assertThat(found).as("events named " + name).isNotEmpty();
        return found.getLast().data();
    }

    private List<Event> events() throws Exception {
        var response = context.getResult().andReturn().getResponse();
        if (response.getContentType() == null || !response.getContentType().startsWith("text/event-stream")) {
            return List.of();
        }
        List<Event> events = new ArrayList<>();
        for (String block : response.getContentAsString(StandardCharsets.UTF_8).split("\n\n")) {
            String name = null;
            String data = null;
            for (String line : block.split("\n")) {
                if (line.startsWith("event: ")) {
                    name = line.substring(7);
                } else if (line.startsWith("data: ")) {
                    data = line.substring(6);
                }
            }
            if (name != null) {
                events.add(new Event(name, data));
            }
        }
        return events;
    }
}
