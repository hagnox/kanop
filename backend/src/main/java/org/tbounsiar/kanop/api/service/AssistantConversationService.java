// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import lombok.extern.slf4j.Slf4j;
import org.springframework.ai.chat.messages.AssistantMessage.ToolCall;
import org.springframework.ai.chat.messages.Message;
import org.springframework.ai.chat.messages.SystemMessage;
import org.springframework.ai.chat.messages.ToolResponseMessage;
import org.springframework.ai.chat.messages.ToolResponseMessage.ToolResponse;
import org.springframework.ai.chat.messages.UserMessage;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.ai.model.tool.ToolCallingChatOptions;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.tbounsiar.kanop.api.dto.AssistantConversationDto;
import org.tbounsiar.kanop.api.dto.AssistantConversationSummaryDto;
import org.tbounsiar.kanop.api.dto.AssistantMessageDto;
import org.tbounsiar.kanop.api.dto.AssistantMessageRequest;
import org.tbounsiar.kanop.api.dto.AssistantSettingsDto;
import org.tbounsiar.kanop.api.dto.AssistantStatusDto;
import org.tbounsiar.kanop.api.event.ChangeSource;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.AssistantConversation;
import org.tbounsiar.kanop.api.model.AssistantMessage;
import org.tbounsiar.kanop.api.model.AssistantMessage.Confirmation;
import org.tbounsiar.kanop.api.model.AssistantMessage.Role;
import org.tbounsiar.kanop.api.model.AssistantProvider;
import org.tbounsiar.kanop.api.model.AssistantUsageUnit;
import org.tbounsiar.kanop.api.repository.AssistantConversationRepository;
import org.tbounsiar.kanop.api.repository.AssistantMessageRepository;
import org.tbounsiar.kanop.api.repository.AssistantSettingsRepository;
import org.tbounsiar.kanop.assistant.AssistantKeyCipher;
import org.tbounsiar.kanop.assistant.AssistantProviderClient;
import org.tbounsiar.kanop.assistant.AssistantProviderException;
import org.tbounsiar.kanop.assistant.AssistantToolbox;
import org.tbounsiar.kanop.assistant.AssistantToolbox.Result;
import org.tbounsiar.kanop.assistant.AssistantToolbox.Tool;
import org.tbounsiar.kanop.config.security.ProjectSecurity;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * Conversations of the signed-in user with the built-in assistant. The assistant never does more than the user could
 * do: tools run in the user's request, in their security context, on the project of the page only; reads run at once,
 * every write waits for the user to confirm it, one by one. The assistant must be enabled, the project allowed and
 * the usage cap not reached, checked again before every provider call and every confirmation, so a change of the
 * settings applies in the middle of a conversation too. Nothing a user writes or a tool answers is logged.
 */
@Slf4j
@Service
@PreAuthorize("isAuthenticated()")
public class AssistantConversationService {

    static final int MAX_STEPS = 8;
    static final int MAX_MESSAGES = 200;
    static final int MAX_CALLS_PER_ANSWER = 8;
    // Tool results sent back to the model, newest first; older ones are replaced by a short note past it.
    static final int MAX_HISTORY_RESULT_CHARACTERS = 120_000;
    // A confirmed change still RUNNING after this was cut short (a restart): it no longer blocks the conversation.
    static final Duration RUNNING_STALE_AFTER = Duration.ofMinutes(10);
    static final String CANCELLED = "CANCELLED: the user cancelled this change, nothing was changed";
    static final String INTERRUPTED = "INTERRUPTED: this change was cut short and may not have been made";
    static final String OMITTED = "OMITTED: an older result, call the tool again if it is needed";
    private static final String BROWSER_ONLY = "The assistant is used from the web application";
    private static final TypeReference<List<ToolCall>> CALLS = new TypeReference<>() {
    };

    private record Settings(AssistantProvider provider, String baseUrl, String model, String apiKeyEnc,
                            boolean enabled, Set<Long> allowedProjects, Long cap, AssistantUsageUnit unit,
                            AssistantSettingsDto.Usage usage) {
    }

    private final AssistantConversationRepository conversations;
    private final AssistantMessageRepository messages;
    private final AssistantSettingsRepository settingsRepository;
    private final AssistantUsage usage;
    private final AssistantKeyCipher cipher;
    private final AssistantProviderClient client;
    private final AssistantToolbox toolbox;
    private final ProjectSecurity projectSecurity;
    private final JsonMapper json;
    private final TransactionTemplate readOnly;
    private final Clock clock;
    // One turn at a time per user (on this instance): a turn holds a request thread while the provider answers.
    private final Set<Long> busy = ConcurrentHashMap.newKeySet();

    public AssistantConversationService(AssistantConversationRepository conversations,
                                        AssistantMessageRepository messages,
                                        AssistantSettingsRepository settingsRepository, AssistantUsage usage,
                                        AssistantKeyCipher cipher, AssistantProviderClient client,
                                        AssistantToolbox toolbox, ProjectSecurity projectSecurity, JsonMapper json,
                                        PlatformTransactionManager transactionManager, Clock clock) {
        this.conversations = conversations;
        this.messages = messages;
        this.settingsRepository = settingsRepository;
        this.usage = usage;
        this.cipher = cipher;
        this.client = client;
        this.toolbox = toolbox;
        this.projectSecurity = projectSecurity;
        this.json = json;
        this.readOnly = new TransactionTemplate(transactionManager);
        this.readOnly.setReadOnly(true);
        this.clock = clock;
    }

    /** Whether the panel can be used, on the page's project when there is one (404 for a project not visible). */
    public AssistantStatusDto status(Long projectId) {
        BrowserSession.userId(BROWSER_ONLY);
        Settings settings = settings();
        if (settings == null || !settings.enabled()) {
            return AssistantStatusDto.off();
        }
        Boolean allowed = null;
        if (projectId != null) {
            projectSecurity.visible(projectId);
            allowed = settings.allowedProjects().isEmpty() || settings.allowedProjects().contains(projectId);
        }
        boolean capReached = settings.cap() != null && settings.usage().used() >= settings.cap();
        return new AssistantStatusDto(true, allowed, capReached, capReached ? settings.usage().resetsAt() : null);
    }

    public List<AssistantConversationSummaryDto> list() {
        Long userId = BrowserSession.userId(BROWSER_ONLY);
        return conversations.findByUserIdOrderByUpdatedAtDescIdDesc(userId).stream()
                .map(AssistantConversationSummaryDto::of).toList();
    }

    public AssistantConversationDto get(Long conversationId) {
        AssistantConversation conversation = owned(conversationId);
        // Tool results hold project data: a user who can no longer read the project keeps only the dialogue.
        boolean readable = conversation.getProjectId() == null
                ? !messages.existsByConversationIdAndArgumentsIsNotNull(conversationId)
                : projectSecurity.canRead(conversation.getProjectId());
        List<AssistantMessageDto> list = messages.findByConversationIdOrderByIdAsc(conversationId).stream()
                .map(message -> toDto(message, readable)).toList();
        return new AssistantConversationDto(conversation.getId(), conversation.getTitle(),
                conversation.getProjectId(), conversation.getSprintId(), conversation.getCreatedAt(),
                conversation.getUpdatedAt(), list);
    }

    public void delete(Long conversationId) {
        AssistantConversation conversation = owned(conversationId);
        exclusive(conversation.getUserId(), () -> {
            requireNothingRunning(conversationId);
            messages.deleteByConversation(conversation.getId());
            conversations.delete(conversation);
        });
    }

    /** Starts a conversation with its first message; the first event names it. */
    public void start(AssistantMessageRequest request, AssistantStream stream) {
        Long userId = BrowserSession.userId(BROWSER_ONLY);
        exclusive(userId, () -> {
            admit(request);
            AssistantConversation conversation = new AssistantConversation();
            conversation.setUserId(userId);
            conversation.setTitle(title(request.content()));
            conversation.setProjectId(request.projectId());
            conversation = conversations.save(conversation);
            stream.send("conversation", Map.of("id", conversation.getId(), "title", conversation.getTitle()));
            converse(conversation, request, stream);
        });
    }

    public void send(Long conversationId, AssistantMessageRequest request, AssistantStream stream) {
        AssistantConversation conversation = owned(conversationId);
        exclusive(conversation.getUserId(), () -> {
            if (!Objects.equals(request.projectId(), conversation.getProjectId())
                    || projectGone(conversation)) {
                throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.ASSISTANT_PROJECT_CHANGED,
                        "This conversation belongs to another page: start a new one here");
            }
            admit(request);
            if (messages.countByConversationId(conversationId) >= MAX_MESSAGES) {
                throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.ASSISTANT_CONVERSATION_FULL,
                        "This conversation is full: start a new one");
            }
            requireNothingRunning(conversationId);
            for (Confirmation open : List.of(Confirmation.PENDING, Confirmation.RUNNING)) {
                for (AssistantMessage waiting : messages.findByConversationIdAndConfirmation(conversationId, open)) {
                    if (messages.moveConfirmation(waiting.getId(), open, Confirmation.CANCELLED,
                            clock.instant()) == 1) {
                        resolve(waiting.getId(), open == Confirmation.PENDING ? CANCELLED : INTERRUPTED, false);
                    }
                }
            }
            converse(conversation, request, stream);
        });
    }

    /** Runs a write the user confirmed, as the user, then lets the model go on once no write is waiting. */
    public void confirm(Long conversationId, Long messageId, AssistantStream stream) {
        AssistantConversation conversation = owned(conversationId);
        exclusive(conversation.getUserId(), () -> {
            AssistantMessage message = waiting(conversationId, messageId);
            Map<String, Object> arguments = toolbox.read(message.getArguments());
            Settings settings = settings();
            requireEnabled(settings);
            requireAllowed(settings, ((Number) arguments.get(AssistantToolbox.PROJECT)).longValue());
            Tool tool = toolbox.tools().get(message.getToolName());
            if (messages.moveConfirmation(messageId, Confirmation.PENDING, Confirmation.RUNNING,
                    clock.instant()) == 0) {
                throw resolved();
            }
            Result result = tool == null ? new Result("UNKNOWN_TOOL: this tool is not offered any more", true)
                    : ChangeSource.during(ChangeSource.ASSISTANT, () -> tool.run(arguments));
            finish(conversation, messageId, result.text(), result.error(), stream);
        });
    }

    public void cancel(Long conversationId, Long messageId, AssistantStream stream) {
        AssistantConversation conversation = owned(conversationId);
        exclusive(conversation.getUserId(), () -> {
            waiting(conversationId, messageId);
            if (messages.moveConfirmation(messageId, Confirmation.PENDING, Confirmation.CANCELLED,
                    clock.instant()) == 0) {
                throw resolved();
            }
            finish(conversation, messageId, CANCELLED, false, stream);
        });
    }

    private void finish(AssistantConversation conversation, Long messageId, String text, boolean error,
                        AssistantStream stream) {
        Optional<AssistantMessage> done = resolve(messageId, text, error);
        if (done.isEmpty()) {
            stream.send("error", Map.of("code", Code.ASSISTANT_CONVERSATION_NOT_FOUND.name(),
                    "message", "The conversation was deleted"));
            return;
        }
        stream.send("tool", toolEvent(done.get()));
        goOn(conversation, stream);
    }

    private void exclusive(Long userId, Runnable turn) {
        if (!busy.add(userId)) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.ASSISTANT_BUSY,
                    "The assistant is still answering your previous request");
        }
        try {
            turn.run();
        } finally {
            busy.remove(userId);
        }
    }

    private void requireNothingRunning(Long conversationId) {
        Instant stale = clock.instant().minus(RUNNING_STALE_AFTER);
        if (messages.findByConversationIdAndConfirmation(conversationId, Confirmation.RUNNING).stream()
                .anyMatch(message -> message.getUpdatedAt() == null || message.getUpdatedAt().isAfter(stale))) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.ASSISTANT_CHANGE_RUNNING,
                    "A confirmed change is still running in this conversation");
        }
    }

    // The project of a conversation that used project tools was deleted (the column was set to null).
    private boolean projectGone(AssistantConversation conversation) {
        return conversation.getProjectId() == null
                && messages.existsByConversationIdAndArgumentsIsNotNull(conversation.getId());
    }

    // Checks that refuse a message before anything is stored or sent to the provider.
    private void admit(AssistantMessageRequest request) {
        Settings settings = settings();
        requireEnabled(settings);
        if (request.projectId() != null) {
            // 404 PROJECT_NOT_FOUND for a project the user cannot see, as everywhere else.
            projectSecurity.visible(request.projectId());
            requireAllowed(settings, request.projectId());
        }
        requireBelowCap(settings);
    }

    private void converse(AssistantConversation conversation, AssistantMessageRequest request, AssistantStream stream) {
        // Sending again a message the provider failed to answer (Retry) goes on from the stored one, so the
        // history keeps it once.
        boolean unanswered = conversation.getId() != null && messages
                .findFirstByConversationIdOrderByIdDesc(conversation.getId())
                .filter(last -> last.getRole() == Role.USER && last.getContent().equals(request.content()))
                .isPresent();
        if (!unanswered) {
            AssistantMessage message = new AssistantMessage();
            message.setConversationId(conversation.getId());
            message.setRole(Role.USER);
            message.setContent(request.content());
            messages.save(message);
        }
        conversation.setSprintId(request.projectId() == null ? null : request.sprintId());
        run(conversations.save(conversation), stream);
    }

    private void goOn(AssistantConversation conversation, AssistantStream stream) {
        if (messages.existsByConversationIdAndConfirmationIn(conversation.getId(),
                List.of(Confirmation.PENDING, Confirmation.RUNNING))) {
            stream.send("done", Map.of("conversationId", conversation.getId(), "waiting", true));
            return;
        }
        run(conversation, stream);
    }

    // One turn: the model answers, reads run at once, writes become confirmations; it goes on until the model
    // answers without tools, a write waits, or something refuses.
    private void run(AssistantConversation conversation, AssistantStream stream) {
        Long projectId = conversation.getProjectId();
        Map<String, Tool> tools = projectId == null ? Map.of() : toolbox.tools();
        for (int step = 0; step < MAX_STEPS; step++) {
            Settings settings;
            List<Message> history;
            ChatResponse response;
            try {
                settings = settings();
                requireEnabled(settings);
                // The whole history goes to the provider: the project it came from must still be readable by the
                // user and allowed, whatever page the user is on now.
                if (projectId != null) {
                    if (!projectSecurity.canRead(projectId)) {
                        throw new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.PROJECT_NOT_FOUND,
                                "Project not found");
                    }
                    requireAllowed(settings, projectId);
                } else if (projectGone(conversation)) {
                    throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.ASSISTANT_PROJECT_CHANGED,
                            "The project of this conversation was deleted");
                }
                requireBelowCap(settings);
                history = history(conversation);
                Prompt prompt = new Prompt(history, ToolCallingChatOptions.builder()
                        .model(settings.model()).toolCallbacks(List.copyOf(tools.values())).build());
                response = client.chatModel(settings.provider(), settings.baseUrl(), settings.model(),
                        cipher.decrypt(settings.apiKeyEnc())).call(prompt);
            } catch (AssistantProviderException exception) {
                stream.send("error", providerError(exception));
                return;
            } catch (ApiRuntimeException exception) {
                stream.send("error", error(exception));
                return;
            }
            org.springframework.ai.chat.messages.AssistantMessage output = response.getResult().getOutput();
            usage.add(units(settings.unit(), response, history, output));
            List<ToolCall> calls = withSafeIds(output.getToolCalls());
            AssistantMessage answer = new AssistantMessage();
            answer.setConversationId(conversation.getId());
            answer.setRole(Role.ASSISTANT);
            answer.setContent(output.getText());
            if (!calls.isEmpty()) {
                answer.setToolCalls(json.writeValueAsString(calls));
            }
            answer = messages.save(answer);
            conversations.save(conversation);
            if (output.getText() != null && !output.getText().isBlank()) {
                stream.send("message", Map.of("id", answer.getId(), "content", output.getText()));
            }
            if (calls.isEmpty()) {
                stream.send("done", Map.of("conversationId", conversation.getId(), "waiting", false));
                return;
            }
            boolean waiting = false;
            for (int index = 0; index < calls.size(); index++) {
                waiting |= index < MAX_CALLS_PER_ANSWER
                        ? call(conversation.getId(), projectId, tools, calls.get(index), stream)
                        : notRun(conversation.getId(), calls.get(index), stream);
            }
            if (waiting) {
                stream.send("done", Map.of("conversationId", conversation.getId(), "waiting", true));
                return;
            }
        }
        stream.send("error", Map.of("code", Code.ASSISTANT_TOO_MANY_STEPS.name(),
                "message", "The assistant stopped after " + MAX_STEPS + " steps: ask again to go on"));
    }

    // Returns true when the call is a write left waiting for the user.
    private boolean call(Long conversationId, Long projectId, Map<String, Tool> tools, ToolCall call,
                         AssistantStream stream) {
        AssistantMessage message = new AssistantMessage();
        message.setConversationId(conversationId);
        message.setRole(Role.TOOL);
        message.setToolCallId(call.id());
        message.setToolName(cut(call.name(), 100));
        Tool tool = tools.get(call.name());
        Map<String, Object> arguments = tool == null ? null : bound(call, projectId);
        if (tool == null) {
            message.setContent("UNKNOWN_TOOL: no tool " + call.name() + " here"
                    + (projectId == null ? "; open a project to use the tools" : ""));
            message.setToolError(true);
        } else if (arguments == null) {
            message.setContent("VALIDATION_ERROR: the arguments are not a JSON object");
            message.setToolError(true);
        } else if (tool.readOnly()) {
            // Reads may take a while (a large backlog): the panel names the one under way.
            stream.send("running", Map.of("toolName", tool.name(), "arguments", arguments));
            Result result = tool.run(arguments);
            message.setArguments(toolbox.write(arguments));
            message.setContent(result.text());
            message.setToolError(result.error());
        } else {
            message.setArguments(toolbox.write(arguments));
            message.setBeforeState(toolbox.before(tool.name(), arguments));
            message.setConfirmation(Confirmation.PENDING);
        }
        message = messages.save(message);
        if (message.getConfirmation() == Confirmation.PENDING) {
            stream.send("confirmation", confirmationEvent(message));
            return true;
        }
        stream.send("tool", toolEvent(message));
        return false;
    }

    private Map<String, Object> bound(ToolCall call, Long projectId) {
        try {
            return toolbox.bind(call.arguments(), projectId);
        } catch (IllegalArgumentException exception) {
            return null;
        }
    }

    private boolean notRun(Long conversationId, ToolCall call, AssistantStream stream) {
        AssistantMessage message = new AssistantMessage();
        message.setConversationId(conversationId);
        message.setRole(Role.TOOL);
        message.setToolCallId(call.id());
        message.setToolName(cut(call.name(), 100));
        message.setContent("NOT_RUN: at most " + MAX_CALLS_PER_ANSWER + " tool calls are run per answer");
        message.setToolError(true);
        stream.send("tool", toolEvent(messages.save(message)));
        return false;
    }

    // Ids come from the provider: kept when short and unique in the answer, replaced otherwise (they key results).
    private static List<ToolCall> withSafeIds(List<ToolCall> calls) {
        Set<String> seen = new HashSet<>();
        List<ToolCall> safe = new ArrayList<>();
        for (ToolCall call : calls) {
            String id = call.id();
            if (id == null || id.isBlank() || id.length() > 100 || !seen.add(id)) {
                id = "call_" + UUID.randomUUID();
                seen.add(id);
            }
            safe.add(new ToolCall(id, call.type(), call.name() == null ? "" : call.name(), call.arguments()));
        }
        return safe;
    }

    private List<Message> history(AssistantConversation conversation) {
        List<AssistantMessage> stored = messages.findByConversationIdOrderByIdAsc(conversation.getId());
        // The TOOL rows of an answer are stored right after it, before the next answer.
        Map<Long, Map<String, AssistantMessage>> results = new LinkedHashMap<>();
        Long answerId = null;
        for (AssistantMessage message : stored) {
            if (message.getRole() == Role.ASSISTANT) {
                answerId = message.getId();
            } else if (message.getRole() == Role.TOOL && answerId != null) {
                results.computeIfAbsent(answerId, id -> new LinkedHashMap<>()).put(message.getToolCallId(), message);
            }
        }
        Set<Long> omitted = omittedResults(stored);
        List<Message> history = new ArrayList<>();
        history.add(new SystemMessage(systemPrompt(conversation)));
        for (AssistantMessage message : stored) {
            switch (message.getRole()) {
                case USER -> history.add(new UserMessage(message.getContent()));
                case ASSISTANT -> {
                    List<ToolCall> calls = message.getToolCalls() == null ? List.of()
                            : json.readValue(message.getToolCalls(), CALLS);
                    history.add(org.springframework.ai.chat.messages.AssistantMessage.builder()
                            .content(message.getContent() == null ? "" : message.getContent()).toolCalls(calls)
                            .build());
                    if (!calls.isEmpty()) {
                        // Every call gets its answer right after it, whatever order they were stored in.
                        Map<String, AssistantMessage> answered = results.getOrDefault(message.getId(), Map.of());
                        List<ToolResponse> responses = calls.stream().map(call -> {
                            AssistantMessage result = answered.get(call.id());
                            String text = result == null || result.getContent() == null
                                    ? "NOT_RUN: this call got no result"
                                    : omitted.contains(result.getId()) ? OMITTED : result.getContent();
                            return new ToolResponse(call.id(), call.name(), text);
                        }).toList();
                        history.add(ToolResponseMessage.builder().responses(responses).build());
                    }
                }
                case TOOL -> {
                }
            }
        }
        return history;
    }

    private static Set<Long> omittedResults(List<AssistantMessage> stored) {
        Set<Long> omitted = new HashSet<>();
        long kept = 0;
        for (AssistantMessage message : stored.reversed()) {
            if (message.getRole() == Role.TOOL && message.getContent() != null) {
                kept += message.getContent().length();
                if (kept > MAX_HISTORY_RESULT_CHARACTERS) {
                    omitted.add(message.getId());
                }
            }
        }
        return omitted;
    }

    private static String systemPrompt(AssistantConversation conversation) {
        String page = conversation.getProjectId() == null
                ? "The user is not on a project page: you have no tools. To look at or change project items, ask "
                        + "them to open the project and ask again."
                : "The user is on the page of project " + conversation.getProjectId()
                        + (conversation.getSprintId() == null ? "" : ", sprint " + conversation.getSprintId())
                        + ". Every tool acts on that project only.";
        return """
                You are the assistant built into Kanop, an agile project management tool. You act for the signed-in \
                user, with their rights and nothing more. %s
                Use the read tools to look things up before answering. A tool that changes something does not run \
                at once: the user sees the change and confirms or cancels it, so say what you asked for and wait. \
                When a tool answers with an error code such as FORBIDDEN or NOT_FOUND, tell the user plainly; never \
                try to get around a refusal. Answer in the user's language, briefly.""".formatted(page);
    }

    private Settings settings() {
        return readOnly.execute(status -> settingsRepository.findFirstByOrderByIdAsc().map(settings -> new Settings(
                settings.getProvider(), settings.getBaseUrl(), settings.getModel(), settings.getApiKeyEnc(),
                settings.isEnabled(), Set.copyOf(settings.getAllowedProjectIds()), settings.getUsageCap(),
                settings.getUsageUnit(), usage.view(settings))).orElse(null));
    }

    private static void requireEnabled(Settings settings) {
        if (settings == null || !settings.enabled()) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.ASSISTANT_NOT_ENABLED,
                    "The assistant is not enabled on this instance");
        }
    }

    private static void requireAllowed(Settings settings, Long projectId) {
        if (!settings.allowedProjects().isEmpty() && !settings.allowedProjects().contains(projectId)) {
            throw new ApiRuntimeException(HttpStatus.FORBIDDEN, Code.ASSISTANT_PROJECT_NOT_ALLOWED,
                    "The assistant is not allowed to work on this project");
        }
    }

    private static void requireBelowCap(Settings settings) {
        if (settings.cap() != null && settings.usage().used() >= settings.cap()) {
            throw new CapReached(settings.usage().resetsAt());
        }
    }

    /** The usage cap is reached; resetsAt is when the count starts again. */
    public static final class CapReached extends ApiRuntimeException {

        private final Instant resetsAt;

        CapReached(Instant resetsAt) {
            super(HttpStatus.TOO_MANY_REQUESTS, Code.ASSISTANT_USAGE_CAP_REACHED,
                    "The assistant usage cap of this instance is reached until " + resetsAt);
            this.resetsAt = resetsAt;
        }

        public Instant resetsAt() {
            return resetsAt;
        }
    }

    // A provider that reports no tokens is counted by an estimate (4 characters a token), never as free.
    private static long units(AssistantUsageUnit unit, ChatResponse response, List<Message> history,
                              org.springframework.ai.chat.messages.AssistantMessage output) {
        if (unit == AssistantUsageUnit.REQUESTS) {
            return 1;
        }
        Integer total = response.getMetadata().getUsage() == null ? null
                : response.getMetadata().getUsage().getTotalTokens();
        if (total != null && total > 0) {
            return total;
        }
        long characters = history.stream().mapToLong(message -> message.getText() == null ? 0
                : message.getText().length()).sum() + (output.getText() == null ? 0 : output.getText().length());
        return Math.max(1, characters / 4);
    }

    private AssistantConversation owned(Long conversationId) {
        Long userId = BrowserSession.userId(BROWSER_ONLY);
        return conversations.findByIdAndUserId(conversationId, userId).orElseThrow(() -> new ApiRuntimeException(
                HttpStatus.NOT_FOUND, Code.ASSISTANT_CONVERSATION_NOT_FOUND, "Conversation not found"));
    }

    private AssistantMessage waiting(Long conversationId, Long messageId) {
        AssistantMessage message = messages.findByIdAndConversationId(messageId, conversationId)
                .filter(found -> found.getConfirmation() != null)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND,
                        Code.ASSISTANT_CONFIRMATION_NOT_FOUND, "Confirmation not found"));
        if (message.getConfirmation() != Confirmation.PENDING) {
            throw resolved();
        }
        return message;
    }

    private static ApiRuntimeException resolved() {
        return new ApiRuntimeException(HttpStatus.CONFLICT, Code.ASSISTANT_CONFIRMATION_RESOLVED,
                "This change was already confirmed or cancelled");
    }

    // Moved out of PENDING or RUNNING by moveConfirmation already; this stores the outcome.
    private Optional<AssistantMessage> resolve(Long messageId, String content, boolean error) {
        return messages.findById(messageId).map(message -> {
            message.setContent(content);
            message.setToolError(error);
            if (message.getConfirmation() == Confirmation.RUNNING) {
                message.setConfirmation(Confirmation.CONFIRMED);
            }
            return messages.save(message);
        });
    }

    private Map<String, Object> toolEvent(AssistantMessage message) {
        Map<String, Object> event = new LinkedHashMap<>();
        event.put("id", message.getId());
        event.put("toolName", message.getToolName());
        event.put("error", message.isToolError());
        event.put("confirmation", message.getConfirmation());
        event.put("content", message.getContent());
        return event;
    }

    private Map<String, Object> confirmationEvent(AssistantMessage message) {
        Map<String, Object> event = new LinkedHashMap<>();
        event.put("id", message.getId());
        event.put("toolName", message.getToolName());
        event.put("arguments", toolbox.read(message.getArguments()));
        event.put("before", message.getBeforeState());
        return event;
    }

    private static Map<String, Object> error(ApiRuntimeException exception) {
        Map<String, Object> event = new LinkedHashMap<>();
        event.put("code", exception.getCode().name());
        event.put("message", exception.getMessage());
        if (exception instanceof CapReached cap) {
            event.put("resetsAt", cap.resetsAt());
        }
        return event;
    }

    private static Map<String, Object> providerError(AssistantProviderException exception) {
        Map<String, Object> event = new LinkedHashMap<>();
        event.put("code", Code.ASSISTANT_PROVIDER_FAILED.name());
        event.put("message", "The model provider did not answer: " + exception.outcome());
        event.put("outcome", exception.outcome());
        event.put("providerStatus", exception.providerStatus());
        event.put("providerCode", exception.providerCode());
        return event;
    }

    private AssistantMessageDto toDto(AssistantMessage message, boolean readable) {
        boolean shown = readable || message.getRole() != Role.TOOL;
        return new AssistantMessageDto(message.getId(), message.getRole(), shown ? message.getContent() : null,
                message.getToolName(), message.isToolError(),
                shown && message.getArguments() != null ? toolbox.read(message.getArguments()) : null,
                shown ? message.getBeforeState() : null, message.getConfirmation(), message.getCreatedAt());
    }

    private static String title(String content) {
        String line = content.strip().lines().findFirst().orElse("").strip();
        return cut(line.isEmpty() ? "Conversation" : line, AssistantConversation.MAX_TITLE_LENGTH);
    }

    private static String cut(String text, int max) {
        return text.length() <= max ? text : text.substring(0, max - 1) + "…";
    }
}
