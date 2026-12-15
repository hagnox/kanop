// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.bridge;

import java.lang.reflect.RecordComponent;
import java.time.Instant;
import java.util.Arrays;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;
import org.graalvm.polyglot.HostAccess.Export;
import org.graalvm.polyglot.Value;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.tbounsiar.kanop.api.dto.CommentRequest;
import org.tbounsiar.kanop.api.dto.FeatureRequest;
import org.tbounsiar.kanop.api.dto.StoryDto;
import org.tbounsiar.kanop.api.dto.StoryRequest;
import org.tbounsiar.kanop.api.dto.TaskRequest;
import org.tbounsiar.kanop.api.model.CommentTargetType;
import org.tbounsiar.kanop.api.model.StoryState;
import org.tbounsiar.kanop.api.model.TaskState;
import org.tbounsiar.kanop.scripting.ScriptText;
import org.tbounsiar.kanop.scripting.engine.ScriptFailure;
import org.tbounsiar.kanop.scripting.engine.ScriptFailure.Reason;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

// The `kanop` object given to scripts. Only @Export members are visible to them. Every call goes
// through the regular services, so the @PreAuthorize rules of the runAs user apply.
public final class KanopBridge {

    private static final Logger SCRIPT_LOG = LoggerFactory.getLogger("kanop.script");
    private static final int MAX_LOG_CHARS = 1000;

    @Export
    public final Projects projects = new Projects();
    @Export
    public final Stories stories = new Stories();
    @Export
    public final Tasks tasks = new Tasks();
    @Export
    public final Features features = new Features();
    @Export
    public final Comments comments = new Comments();
    @Export
    public final Log log = new Log();
    @Export
    public final ScriptHttp http;

    private final BridgeServices services;
    private final JsonCodec codec;
    private final String scriptName;
    private final boolean readOnly;
    private final SecretValues secrets;

    KanopBridge(BridgeServices services, JsonCodec codec, String scriptName, boolean readOnly, ScriptHttp http,
                SecretValues secrets) {
        this.services = services;
        this.codec = codec;
        this.scriptName = scriptName;
        this.readOnly = readOnly;
        this.http = http;
        this.secrets = secrets;
    }

    @Export
    public String now() {
        return Instant.now(services.clock()).toString();
    }

    private Long projectId(String projectKey) {
        return services.projectService().idOf(projectKey);
    }

    private void requireWritable(String operation) {
        if (readOnly) {
            throw new ScriptFailure(Reason.HOST_ERROR,
                    "READ_ONLY: " + operation + " is not allowed in a sync hook or a GET endpoint");
        }
    }

    // Current DTO values overlaid with the fields the script sends, limited to the request's fields.
    private <T extends Record> T merge(Object current, Value changes, Class<T> type) {
        JsonNode patch = codec.fromScript(changes);
        if (!patch.isObject()) {
            throw invalid("fields must be an object");
        }
        Set<String> names = Arrays.stream(type.getRecordComponents()).map(RecordComponent::getName)
                .collect(Collectors.toSet());
        for (String key : patch.propertyNames()) {
            if (!names.contains(key)) {
                throw invalid("unknown field " + key);
            }
        }
        JsonNode base = codec.mapper().valueToTree(current);
        ObjectNode request = codec.mapper().createObjectNode();
        for (String name : names) {
            JsonNode value = patch.has(name) ? patch.get(name) : base.get(name);
            if (value != null) {
                request.set(name, value);
            }
        }
        try {
            return services.validator().validated(codec.mapper().treeToValue(request, type));
        } catch (JacksonException exception) {
            throw invalid("invalid field value");
        }
    }

    private static <E extends Enum<E>> E enumValue(Class<E> type, String value) {
        try {
            return Enum.valueOf(type, value.toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException | NullPointerException exception) {
            throw invalid("unknown " + type.getSimpleName() + " " + value);
        }
    }

    static ScriptFailure invalid(String message) {
        return new ScriptFailure(Reason.HOST_ERROR, "INVALID_ARGUMENT: " + message);
    }

    public final class Projects {

        @Export
        public Value get(String projectKey) {
            return codec.toScript(services.projectService().get(projectId(projectKey)));
        }
    }

    public final class Stories {

        @Export
        public Value get(String projectKey, long id) {
            return codec.toScript(services.storyService().get(projectId(projectKey), id));
        }

        @Export
        public Value update(String projectKey, long id, Value fields) {
            requireWritable("stories.update");
            Long projectId = projectId(projectKey);
            StoryDto current = services.storyService().get(projectId, id);
            StoryRequest request = merge(current, fields, StoryRequest.class);
            return codec.toScript(services.storyService().update(projectId, id, request));
        }

        // Moves along the workflow transitions a user can trigger without choosing a sprint.
        @Export
        public Value setState(String projectKey, long id, String state) {
            requireWritable("stories.setState");
            Long projectId = projectId(projectKey);
            StoryState target = enumValue(StoryState.class, state);
            StoryState current = services.storyService().get(projectId, id).state();
            Object result = switch (target) {
                case SUGGESTED -> services.storyService().returnToSandbox(projectId, id);
                case ACCEPTED -> current == StoryState.ESTIMATED
                        ? services.storyService().estimate(projectId, id, null)
                        : services.storyService().accept(projectId, id);
                case DONE -> services.storyPlanningService().done(projectId, id);
                case IN_PROGRESS -> services.storyPlanningService().undone(projectId, id);
                default -> throw invalid("stories.setState supports SUGGESTED, ACCEPTED, IN_PROGRESS and DONE");
            };
            return codec.toScript(result);
        }
    }

    public final class Tasks {

        @Export
        public Value get(String projectKey, long id) {
            return codec.toScript(services.taskService().get(projectId(projectKey), id));
        }

        @Export
        public Value update(String projectKey, long id, Value fields) {
            requireWritable("tasks.update");
            Long projectId = projectId(projectKey);
            TaskRequest request = merge(services.taskService().get(projectId, id), fields, TaskRequest.class);
            return codec.toScript(services.taskService().update(projectId, id, request));
        }

        @Export
        public Value setState(String projectKey, long id, String state) {
            requireWritable("tasks.setState");
            return codec.toScript(services.taskService().setState(projectId(projectKey), id,
                    enumValue(TaskState.class, state), null));
        }
    }

    public final class Features {

        @Export
        public Value get(String projectKey, long id) {
            return codec.toScript(services.featureService().get(projectId(projectKey), id));
        }

        @Export
        public Value list(String projectKey) {
            return codec.toScript(services.featureService().list(projectId(projectKey)));
        }

        @Export
        public Value update(String projectKey, long id, Value fields) {
            requireWritable("features.update");
            Long projectId = projectId(projectKey);
            FeatureRequest request = merge(services.featureService().get(projectId, id), fields, FeatureRequest.class);
            return codec.toScript(services.featureService().update(projectId, id, request));
        }
    }

    public final class Comments {

        @Export
        public Value add(String projectKey, String targetType, long targetId, String body) {
            requireWritable("comments.add");
            CommentRequest request = services.validator().validated(new CommentRequest(body == null ? null : body.trim()));
            return codec.toScript(services.commentService().add(projectId(projectKey),
                    enumValue(CommentTargetType.class, targetType), targetId, request));
        }
    }

    public final class Log {

        @Export
        public void info(String message) {
            SCRIPT_LOG.info("[{}] {}", scriptName, clean(message));
        }

        @Export
        public void warn(String message) {
            SCRIPT_LOG.warn("[{}] {}", scriptName, clean(message));
        }

        private String clean(String message) {
            return ScriptText.clean(secrets.mask(String.valueOf(message)), MAX_LOG_CHARS);
        }
    }
}
