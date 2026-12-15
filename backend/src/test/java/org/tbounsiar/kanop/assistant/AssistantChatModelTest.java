// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.assistant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.messages.SystemMessage;
import org.springframework.ai.chat.messages.ToolResponseMessage;
import org.springframework.ai.chat.messages.UserMessage;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.ai.model.tool.ToolCallingChatOptions;
import org.springframework.ai.tool.ToolCallback;
import org.springframework.ai.tool.definition.DefaultToolDefinition;
import org.springframework.ai.tool.definition.ToolDefinition;
import org.tbounsiar.kanop.api.dto.AssistantConnectionResultDto.Outcome;
import org.tbounsiar.kanop.api.model.AssistantProvider;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

class AssistantChatModelTest {

    private final JsonMapper json = JsonMapper.builder().build();
    private final AssistantProviderClient client = mock(AssistantProviderClient.class);

    // system, user, a tool call with its result, then the user again: the shape every turn after a tool has.
    private Prompt prompt() {
        ToolCallback tool = new ToolCallback() {
            @Override
            public ToolDefinition getToolDefinition() {
                return DefaultToolDefinition.builder().name("get_story").description("Get one story")
                        .inputSchema("{\"type\":\"object\",\"properties\":{\"storyId\":{\"type\":\"integer\"}}}")
                        .build();
            }

            @Override
            public String call(String toolInput) {
                throw new UnsupportedOperationException();
            }
        };
        return new Prompt(List.of(new SystemMessage("rules"), new UserMessage("show 7"),
                AssistantMessage.builder().content("").toolCalls(List.of(
                        new AssistantMessage.ToolCall("call_1", "function", "get_story", "{\"storyId\":7}"))).build(),
                ToolResponseMessage.builder().responses(List.of(
                        new ToolResponseMessage.ToolResponse("call_1", "get_story", "{\"name\":\"Login\"}"))).build(),
                new UserMessage("thanks")),
                ToolCallingChatOptions.builder().toolCallbacks(List.of(tool)).build());
    }

    private JsonNode sent(String url) {
        ArgumentCaptor<byte[]> body = ArgumentCaptor.forClass(byte[].class);
        verify(client).chat(eq(url), anyMap(), body.capture());
        return json.readTree(body.getValue());
    }

    @Test
    void anthropicGetsTheSystemApartToolBlocksAndAlternatingTurns() {
        when(client.chat(any(), anyMap(), any())).thenReturn(json.readTree("""
                {"content": [{"type": "text", "text": "Planning it."},
                             {"type": "tool_use", "id": "toolu_1", "name": "plan_story", "input": {"storyId": 7}}],
                 "usage": {"input_tokens": 30, "output_tokens": 12}}"""));
        ChatResponse response = new AssistantChatModel(client, json, AssistantProvider.ANTHROPIC, "https://a.test",
                "claude-test", "key").call(prompt());

        JsonNode request = sent("https://a.test/v1/messages");
        assertThat(request.path("system").asString()).isEqualTo("rules");
        assertThat(request.path("max_tokens").asInt()).isEqualTo(AssistantChatModel.ANTHROPIC_MAX_TOKENS);
        JsonNode messages = request.path("messages");
        assertThat(messages.size()).isEqualTo(3);
        assertThat(messages.get(1).path("content").get(0).path("type").asString()).isEqualTo("tool_use");
        assertThat(messages.get(1).path("content").get(0).path("input").path("storyId").asInt()).isEqualTo(7);
        assertThat(messages.get(2).path("role").asString()).isEqualTo("user");
        assertThat(messages.get(2).path("content").get(0).path("type").asString()).isEqualTo("tool_result");
        assertThat(messages.get(2).path("content").get(1).path("text").asString()).isEqualTo("thanks");
        assertThat(request.path("tools").get(0).path("input_schema").path("type").asString()).isEqualTo("object");

        AssistantMessage output = response.getResult().getOutput();
        assertThat(output.getText()).isEqualTo("Planning it.");
        assertThat(output.getToolCalls()).extracting(AssistantMessage.ToolCall::name).containsExactly("plan_story");
        assertThat(json.readTree(output.getToolCalls().getFirst().arguments()).path("storyId").asInt()).isEqualTo(7);
        assertThat(response.getMetadata().getUsage().getTotalTokens()).isEqualTo(42);
    }

    @Test
    void ollamaGetsArgumentObjectsAndToolNamesAndItsCallsGetAnId() {
        when(client.chat(any(), anyMap(), any())).thenReturn(json.readTree("""
                {"message": {"role": "assistant", "content": "",
                             "tool_calls": [{"function": {"name": "get_story", "arguments": {"storyId": 8}}}]},
                 "prompt_eval_count": 20, "eval_count": 3}"""));
        ChatResponse response = new AssistantChatModel(client, json, AssistantProvider.OLLAMA, "http://o.test",
                "llama", null).call(prompt());

        JsonNode request = sent("http://o.test/api/chat");
        assertThat(request.path("stream").asBoolean()).isFalse();
        JsonNode messages = request.path("messages");
        assertThat(messages.get(2).path("tool_calls").get(0).path("function").path("arguments").path("storyId")
                .asInt()).isEqualTo(7);
        assertThat(messages.get(3).path("role").asString()).isEqualTo("tool");
        assertThat(messages.get(3).path("tool_name").asString()).isEqualTo("get_story");

        AssistantMessage.ToolCall call = response.getResult().getOutput().getToolCalls().getFirst();
        assertThat(call.id()).startsWith("call_");
        assertThat(json.readTree(call.arguments()).path("storyId").asInt()).isEqualTo(8);
        assertThat(response.getMetadata().getUsage().getTotalTokens()).isEqualTo(23);
    }

    @Test
    void openAiGetsToolCallsAndToolMessagesWithTheirIds() {
        when(client.chat(any(), anyMap(), any())).thenReturn(json.readTree("""
                {"choices": [{"message": {"role": "assistant", "content": "Done."}}],
                 "usage": {"prompt_tokens": 5, "completion_tokens": 2, "total_tokens": 7}}"""));
        ChatResponse response = new AssistantChatModel(client, json, AssistantProvider.OPENAI_COMPATIBLE,
                "http://l.test/v1", "gpt", null).call(prompt());

        JsonNode messages = sent("http://l.test/v1/chat/completions").path("messages");
        assertThat(messages.get(2).path("tool_calls").get(0).path("function").path("arguments").asString())
                .isEqualTo("{\"storyId\":7}");
        assertThat(messages.get(3).path("tool_call_id").asString()).isEqualTo("call_1");
        assertThat(response.getResult().getOutput().getText()).isEqualTo("Done.");
        assertThat(response.getResult().getOutput().hasToolCalls()).isFalse();
    }

    @Test
    void anAnswerOfTheWrongShapeIsAnInvalidAnswer() {
        when(client.chat(any(), anyMap(), any())).thenReturn(json.readTree("{\"unexpected\": true}"));
        AssistantChatModel model = new AssistantChatModel(client, json, AssistantProvider.OPENAI_COMPATIBLE,
                "http://l.test/v1", "gpt", null);

        assertThatThrownBy(() -> model.call(prompt())).isInstanceOfSatisfying(AssistantProviderException.class,
                exception -> assertThat(exception.outcome()).isEqualTo(Outcome.INVALID_ANSWER));
    }

    @Test
    void theAnthropicKeyGoesInItsOwnHeader() {
        when(client.chat(any(), anyMap(), any())).thenReturn(json.readTree("{\"content\": []}"));
        new AssistantChatModel(client, json, AssistantProvider.ANTHROPIC, "https://a.test", "m", "secret")
                .call(prompt());
        @SuppressWarnings("unchecked")
        ArgumentCaptor<Map<String, String>> headers = ArgumentCaptor.forClass(Map.class);
        verify(client).chat(any(), headers.capture(), any());
        assertThat(headers.getValue()).containsEntry("x-api-key", "secret").doesNotContainKey("Authorization");
    }
}
