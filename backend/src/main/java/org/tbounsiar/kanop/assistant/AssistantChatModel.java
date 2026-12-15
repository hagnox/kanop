// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.assistant;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.messages.Message;
import org.springframework.ai.chat.messages.ToolResponseMessage;
import org.springframework.ai.chat.metadata.ChatResponseMetadata;
import org.springframework.ai.chat.metadata.DefaultUsage;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.model.Generation;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.ai.model.tool.ToolCallingChatOptions;
import org.springframework.ai.tool.ToolCallback;
import org.springframework.ai.tool.definition.ToolDefinition;
import org.tbounsiar.kanop.api.dto.AssistantConnectionResultDto.Outcome;
import org.tbounsiar.kanop.api.model.AssistantProvider;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * The model of the configured provider, behind Spring AI's {@link ChatModel}: one non-streamed call per step, through
 * {@link AssistantProviderClient} (address checked and pinned, no redirect, one deadline, bounded answer). Tools are
 * only described to the model, never run here: the conversation service runs them, after a confirmation for a write.
 */
public final class AssistantChatModel implements ChatModel {

    static final int ANTHROPIC_MAX_TOKENS = 4096;

    private final AssistantProviderClient client;
    private final JsonMapper json;
    private final AssistantProvider provider;
    private final String baseUrl;
    private final String model;
    private final String apiKey;

    AssistantChatModel(AssistantProviderClient client, JsonMapper json, AssistantProvider provider, String baseUrl,
                       String model, String apiKey) {
        this.client = client;
        this.json = json;
        this.provider = provider;
        this.baseUrl = baseUrl;
        this.model = model;
        this.apiKey = apiKey;
    }

    @Override
    public ChatResponse call(Prompt prompt) {
        List<ToolDefinition> tools = prompt.getOptions() instanceof ToolCallingChatOptions options
                ? options.getToolCallbacks().stream().map(ToolCallback::getToolDefinition).toList()
                : List.of();
        Map<String, String> headers = new LinkedHashMap<>();
        try {
            return switch (provider) {
                case OPENAI_COMPATIBLE -> {
                    AssistantProviderClient.bearer(headers, apiKey);
                    yield openAiAnswer(client.chat(baseUrl + "/chat/completions", headers,
                            json.writeValueAsBytes(openAiRequest(prompt, tools))));
                }
                case ANTHROPIC -> {
                    AssistantProviderClient.anthropic(headers, apiKey);
                    yield anthropicAnswer(client.chat(baseUrl + "/v1/messages", headers,
                            json.writeValueAsBytes(anthropicRequest(prompt, tools))));
                }
                case OLLAMA -> {
                    AssistantProviderClient.bearer(headers, apiKey);
                    yield ollamaAnswer(client.chat(baseUrl + "/api/chat", headers,
                            json.writeValueAsBytes(ollamaRequest(prompt, tools))));
                }
            };
        } catch (JacksonException | IllegalStateException | NullPointerException exception) {
            throw new AssistantProviderException(Outcome.INVALID_ANSWER, null, null);
        }
    }

    // OpenAI chat completions, also served by most local servers (base URL ending with /v1).
    private ObjectNode openAiRequest(Prompt prompt, List<ToolDefinition> tools) {
        ObjectNode request = json.createObjectNode().put("model", model);
        ArrayNode messages = request.putArray("messages");
        for (Message message : prompt.getInstructions()) {
            switch (message.getMessageType()) {
                case SYSTEM -> messages.addObject().put("role", "system").put("content", message.getText());
                case USER -> messages.addObject().put("role", "user").put("content", message.getText());
                case ASSISTANT -> {
                    AssistantMessage assistant = (AssistantMessage) message;
                    if (empty(assistant)) {
                        continue;
                    }
                    ObjectNode node = messages.addObject().put("role", "assistant")
                            .put("content", emptyToNull(assistant.getText()));
                    if (assistant.hasToolCalls()) {
                        ArrayNode calls = node.putArray("tool_calls");
                        for (AssistantMessage.ToolCall call : assistant.getToolCalls()) {
                            ObjectNode entry = calls.addObject().put("id", call.id()).put("type", "function");
                            entry.putObject("function").put("name", call.name()).put("arguments", call.arguments());
                        }
                    }
                }
                case TOOL -> {
                    for (ToolResponseMessage.ToolResponse response : ((ToolResponseMessage) message).getResponses()) {
                        messages.addObject().put("role", "tool").put("tool_call_id", response.id())
                                .put("content", response.responseData());
                    }
                }
            }
        }
        if (!tools.isEmpty()) {
            ArrayNode list = request.putArray("tools");
            for (ToolDefinition tool : tools) {
                ObjectNode function = list.addObject().put("type", "function").putObject("function");
                function.put("name", tool.name()).put("description", tool.description());
                function.set("parameters", json.readTree(tool.inputSchema()));
            }
        }
        return request;
    }

    private ChatResponse openAiAnswer(JsonNode answer) {
        JsonNode message = answer.required("choices").required(0).required("message");
        List<AssistantMessage.ToolCall> calls = new ArrayList<>();
        for (JsonNode call : message.path("tool_calls")) {
            JsonNode function = call.required("function");
            calls.add(new AssistantMessage.ToolCall(call.required("id").asString(), "function",
                    function.required("name").asString(), arguments(function.path("arguments"))));
        }
        JsonNode usage = answer.path("usage");
        return response(message.path("content").asString(""), calls, number(usage, "prompt_tokens"),
                number(usage, "completion_tokens"));
    }

    // Anthropic messages: the system prompt apart, content blocks, tool results sent back as a user turn.
    private ObjectNode anthropicRequest(Prompt prompt, List<ToolDefinition> tools) {
        ObjectNode request = json.createObjectNode().put("model", model).put("max_tokens", ANTHROPIC_MAX_TOKENS);
        StringBuilder system = new StringBuilder();
        ArrayNode messages = request.putArray("messages");
        for (Message message : prompt.getInstructions()) {
            switch (message.getMessageType()) {
                case SYSTEM -> system.append(system.isEmpty() ? "" : "\n\n").append(message.getText());
                case USER -> turn(messages, "user").addObject().put("type", "text").put("text", message.getText());
                case ASSISTANT -> {
                    AssistantMessage assistant = (AssistantMessage) message;
                    if (empty(assistant)) {
                        continue;
                    }
                    ArrayNode content = turn(messages, "assistant");
                    if (assistant.getText() != null && !assistant.getText().isBlank()) {
                        content.addObject().put("type", "text").put("text", assistant.getText());
                    }
                    for (AssistantMessage.ToolCall call : assistant.getToolCalls()) {
                        content.addObject().put("type", "tool_use").put("id", call.id()).put("name", call.name())
                                .set("input", arguments(call.arguments()));
                    }
                }
                case TOOL -> {
                    ArrayNode content = turn(messages, "user");
                    for (ToolResponseMessage.ToolResponse response : ((ToolResponseMessage) message).getResponses()) {
                        content.addObject().put("type", "tool_result").put("tool_use_id", response.id())
                                .put("content", response.responseData());
                    }
                }
            }
        }
        if (!system.isEmpty()) {
            request.put("system", system.toString());
        }
        if (!tools.isEmpty()) {
            ArrayNode list = request.putArray("tools");
            for (ToolDefinition tool : tools) {
                list.addObject().put("name", tool.name()).put("description", tool.description())
                        .set("input_schema", json.readTree(tool.inputSchema()));
            }
        }
        return request;
    }

    // Consecutive turns of one role are merged: the API expects user and assistant turns to alternate.
    private static ArrayNode turn(ArrayNode messages, String role) {
        if (!messages.isEmpty() && role.equals(messages.get(messages.size() - 1).path("role").asString())) {
            return (ArrayNode) messages.get(messages.size() - 1).get("content");
        }
        return messages.addObject().put("role", role).putArray("content");
    }

    private ChatResponse anthropicAnswer(JsonNode answer) {
        StringBuilder text = new StringBuilder();
        List<AssistantMessage.ToolCall> calls = new ArrayList<>();
        for (JsonNode block : answer.required("content")) {
            switch (block.path("type").asString()) {
                case "text" -> text.append(block.path("text").asString(""));
                case "tool_use" -> calls.add(new AssistantMessage.ToolCall(block.required("id").asString(),
                        "function", block.required("name").asString(), json.writeValueAsString(block.path("input"))));
                default -> {
                }
            }
        }
        JsonNode usage = answer.path("usage");
        return response(text.toString(), calls, number(usage, "input_tokens"), number(usage, "output_tokens"));
    }

    // Ollama chat: arguments are objects, tool results name the tool, calls carry no id (one is made up).
    private ObjectNode ollamaRequest(Prompt prompt, List<ToolDefinition> tools) {
        ObjectNode request = json.createObjectNode().put("model", model).put("stream", false);
        ArrayNode messages = request.putArray("messages");
        for (Message message : prompt.getInstructions()) {
            switch (message.getMessageType()) {
                case SYSTEM -> messages.addObject().put("role", "system").put("content", message.getText());
                case USER -> messages.addObject().put("role", "user").put("content", message.getText());
                case ASSISTANT -> {
                    AssistantMessage assistant = (AssistantMessage) message;
                    if (empty(assistant)) {
                        continue;
                    }
                    ObjectNode node = messages.addObject().put("role", "assistant")
                            .put("content", assistant.getText() == null ? "" : assistant.getText());
                    if (assistant.hasToolCalls()) {
                        ArrayNode calls = node.putArray("tool_calls");
                        for (AssistantMessage.ToolCall call : assistant.getToolCalls()) {
                            calls.addObject().putObject("function").put("name", call.name())
                                    .set("arguments", arguments(call.arguments()));
                        }
                    }
                }
                case TOOL -> {
                    for (ToolResponseMessage.ToolResponse response : ((ToolResponseMessage) message).getResponses()) {
                        messages.addObject().put("role", "tool").put("tool_name", response.name())
                                .put("content", response.responseData());
                    }
                }
            }
        }
        if (!tools.isEmpty()) {
            ArrayNode list = request.putArray("tools");
            for (ToolDefinition tool : tools) {
                ObjectNode function = list.addObject().put("type", "function").putObject("function");
                function.put("name", tool.name()).put("description", tool.description());
                function.set("parameters", json.readTree(tool.inputSchema()));
            }
        }
        return request;
    }

    private ChatResponse ollamaAnswer(JsonNode answer) {
        JsonNode message = answer.required("message");
        List<AssistantMessage.ToolCall> calls = new ArrayList<>();
        for (JsonNode call : message.path("tool_calls")) {
            JsonNode function = call.required("function");
            calls.add(new AssistantMessage.ToolCall("call_" + UUID.randomUUID(), "function",
                    function.required("name").asString(), json.writeValueAsString(function.path("arguments"))));
        }
        return response(message.path("content").asString(""), calls, number(answer, "prompt_eval_count"),
                number(answer, "eval_count"));
    }

    // Most servers send the arguments as a JSON string, some local ones as an object.
    private String arguments(JsonNode arguments) {
        if (arguments.isObject()) {
            return json.writeValueAsString(arguments);
        }
        return arguments.isString() ? arguments.asString() : "{}";
    }

    // A malformed argument string reaches the tool as given (it refuses it); the provider gets an empty object.
    private JsonNode arguments(String arguments) {
        try {
            JsonNode node = json.readTree(arguments == null ? "{}" : arguments);
            return node.isObject() ? node : json.createObjectNode();
        } catch (JacksonException exception) {
            return json.createObjectNode();
        }
    }

    private static ChatResponse response(String text, List<AssistantMessage.ToolCall> calls, Integer promptTokens,
                                         Integer completionTokens) {
        AssistantMessage message = AssistantMessage.builder().content(text).toolCalls(calls).build();
        int prompt = promptTokens == null ? 0 : promptTokens;
        int completion = completionTokens == null ? 0 : completionTokens;
        return new ChatResponse(List.of(new Generation(message)), ChatResponseMetadata.builder()
                .usage(new DefaultUsage(prompt, completion, prompt + completion)).build());
    }

    private static Integer number(JsonNode node, String field) {
        JsonNode value = node.path(field);
        return value.isNumber() ? value.asInt() : null;
    }

    private static String emptyToNull(String text) {
        return text == null || text.isEmpty() ? null : text;
    }

    @Override
    public String toString() {
        return "AssistantChatModel[" + provider + ", " + model + "]";
    }

    // An answer with no text and no tool call is refused by strict servers when sent back.
    private static boolean empty(AssistantMessage assistant) {
        return (assistant.getText() == null || assistant.getText().isBlank()) && !assistant.hasToolCalls();
    }
}
