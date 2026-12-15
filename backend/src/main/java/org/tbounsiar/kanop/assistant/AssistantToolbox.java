// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.assistant;

import io.modelcontextprotocol.common.McpTransportContext;
import io.modelcontextprotocol.server.McpStatelessServerFeatures.SyncToolSpecification;
import io.modelcontextprotocol.spec.McpSchema.CallToolRequest;
import io.modelcontextprotocol.spec.McpSchema.CallToolResult;
import io.modelcontextprotocol.spec.McpSchema.TextContent;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.extern.slf4j.Slf4j;
import org.springframework.ai.tool.ToolCallback;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.ai.tool.definition.DefaultToolDefinition;
import org.springframework.ai.tool.definition.ToolDefinition;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * The tools of the MCP server, for the assistant. They are the same beans and run through the same handlers, on the
 * caller's thread, so in the signed-in user's SecurityContext: the services decide what the user may do, exactly as
 * for an MCP client. Only tools that need a project are offered, and the project is not the model's choice: the
 * parameter is removed from the schema the model sees and set to the project of the page.
 */
@Slf4j
@Component
public class AssistantToolbox {

    public static final String PROJECT = "projectId";
    static final int MAX_RESULT_CHARACTERS = 20_000;
    // They take a project but answer with items of the other projects the user can read too: those may be outside
    // the allowed projects, whose content the administrator did not agree to send to the provider.
    static final Set<String> CROSS_PROJECT = Set.of("resolve_doc_references", "list_item_doc_pages");
    // Project lifecycle and forge settings: rare, heavy changes that belong in the settings pages, not in a
    // conversation whose model may have read text written by anyone in the project.
    static final Set<String> NOT_OFFERED = Set.of("delete_project", "archive_project", "update_project",
            "change_project_team", "link_repository", "unlink_repository", "update_scm_settings", "update_scm_rules");
    private static final TypeReference<Map<String, Object>> OBJECT = new TypeReference<>() {
    };
    // The item a write changes, read before the confirmation: the first id the call names, most precise first.
    private static final Map<String, String> READERS = linked("taskId", "get_task",
            "acceptanceTestId", "get_acceptance_test", "storyId", "get_story", "featureId", "get_feature",
            "releaseId", "get_release", "sprintId", "get_sprint");

    public record Result(String text, boolean error) {
    }

    // Resolved at first use: asking for the list while the context starts would build it before the tool beans
    // are scanned, leaving it empty for the MCP server too.
    private final ObjectProvider<List<SyncToolSpecification>> specifications;
    private final JsonMapper json;
    private volatile Map<String, Tool> tools;

    public AssistantToolbox(ObjectProvider<List<SyncToolSpecification>> toolSpecs, JsonMapper json) {
        this.specifications = toolSpecs;
        this.json = json;
    }

    /** The tools the assistant may call in a project, by name. */
    public Map<String, Tool> tools() {
        if (tools == null) {
            Map<String, Tool> found = new LinkedHashMap<>();
            for (SyncToolSpecification specification : specifications.getObject()) {
                Map<String, Object> schema = specification.tool().inputSchema();
                if (schema != null && schema.get("required") instanceof Collection<?> required
                        && required.contains(PROJECT) && !CROSS_PROJECT.contains(specification.tool().name())
                        && !NOT_OFFERED.contains(specification.tool().name())) {
                    found.put(specification.tool().name(), new Tool(specification, withoutProject(schema)));
                }
            }
            tools = Map.copyOf(found);
        }
        return tools;
    }

    /**
     * The arguments a call runs with: the model's, with the project of the page in place of any it gave. Throws
     * IllegalArgumentException when they are not a JSON object.
     */
    public Map<String, Object> bind(String arguments, Long projectId) {
        Map<String, Object> bound;
        try {
            bound = arguments == null || arguments.isBlank() ? new LinkedHashMap<>()
                    : new LinkedHashMap<>(json.readValue(arguments, OBJECT));
        } catch (JacksonException | IllegalArgumentException exception) {
            throw new IllegalArgumentException("The arguments are not a JSON object");
        }
        bound.put(PROJECT, projectId);
        return bound;
    }

    public String write(Map<String, Object> arguments) {
        return json.writeValueAsString(arguments);
    }

    public Map<String, Object> read(String arguments) {
        return json.readValue(arguments, OBJECT);
    }

    /**
     * The item a write is about to change, as the user may read it now, or null (a creation, no id, or no right to
     * read it).
     */
    public String before(String toolName, Map<String, Object> arguments) {
        if (toolName.startsWith("create_") || toolName.startsWith("add_")) {
            return null;
        }
        for (Map.Entry<String, String> reader : READERS.entrySet()) {
            Tool tool = tools().get(reader.getValue());
            if (arguments.get(reader.getKey()) != null && tool != null && tool.readOnly()) {
                Map<String, Object> wanted = new LinkedHashMap<>();
                arguments.forEach((name, value) -> {
                    if (tool.parameters().contains(name)) {
                        wanted.put(name, value);
                    }
                });
                Result result = tool.run(wanted);
                return result.error() ? null : result.text();
            }
        }
        return null;
    }

    private Map<String, Object> withoutProject(Map<String, Object> schema) {
        Map<String, Object> copy = json.convertValue(schema, OBJECT);
        if (copy.get("properties") instanceof Map<?, ?> properties) {
            properties.remove(PROJECT);
            // Some model providers refuse a list of types: the parameters that also take a reference (see
            // ToolReferences) are offered as their first type, the id.
            properties.values().forEach(property -> {
                if (property instanceof Map<?, ?> map && map.get("type") instanceof List<?> types && !types.isEmpty()) {
                    @SuppressWarnings("unchecked")
                    Map<String, Object> typed = (Map<String, Object>) map;
                    typed.put("type", types.getFirst());
                }
            });
        }
        if (copy.get("required") instanceof List<?> required) {
            copy.put("required", required.stream().filter(name -> !PROJECT.equals(name)).toList());
        }
        return copy;
    }

    private static Map<String, String> linked(String... pairs) {
        Map<String, String> map = new LinkedHashMap<>();
        for (int index = 0; index < pairs.length; index += 2) {
            map.put(pairs[index], pairs[index + 1]);
        }
        return map;
    }

    /** One MCP tool as a Spring AI tool callback; read only when the tool says so, anything else is a write. */
    public final class Tool implements ToolCallback {

        private final SyncToolSpecification specification;
        private final ToolDefinition definition;
        private final List<String> parameters;

        private Tool(SyncToolSpecification specification, Map<String, Object> schema) {
            this.specification = specification;
            this.definition = DefaultToolDefinition.builder().name(specification.tool().name())
                    .description(specification.tool().description() == null ? "" : specification.tool().description())
                    .inputSchema(json.writeValueAsString(schema)).build();
            List<String> names = new ArrayList<>(List.of(PROJECT));
            if (schema.get("properties") instanceof Map<?, ?> properties) {
                properties.keySet().forEach(name -> names.add(String.valueOf(name)));
            }
            this.parameters = List.copyOf(names);
        }

        public String name() {
            return definition.name();
        }

        public boolean readOnly() {
            return specification.tool().annotations() != null
                    && Boolean.TRUE.equals(specification.tool().annotations().readOnlyHint());
        }

        List<String> parameters() {
            return parameters;
        }

        @Override
        public ToolDefinition getToolDefinition() {
            return definition;
        }

        /** Runs the tool in the caller's security context; arguments must hold the project (see bind). */
        public Result run(Map<String, Object> arguments) {
            CallToolResult result;
            try {
                result = specification.callHandler().apply(McpTransportContext.EMPTY,
                        new CallToolRequest(name(), arguments));
            } catch (RuntimeException exception) {
                log.warn("Assistant tool {} failed: {}", name(), exception.getClass().getSimpleName());
                return new Result("INTERNAL_ERROR: the tool failed", true);
            }
            boolean error = Boolean.TRUE.equals(result.isError());
            String text = !error && result.structuredContent() != null
                    ? json.writeValueAsString(result.structuredContent())
                    : result.content() == null ? "" : result.content().stream()
                            .filter(TextContent.class::isInstance).map(content -> ((TextContent) content).text())
                            .collect(Collectors.joining("\n"));
            return new Result(cut(text), error);
        }

        @Override
        public String call(String toolInput) {
            throw new UnsupportedOperationException("The conversation service runs the tools with the page's project");
        }

        private static String cut(String text) {
            return text.length() <= MAX_RESULT_CHARACTERS ? text
                    : text.substring(0, MAX_RESULT_CHARACTERS) + "… (cut: the answer was too long)";
        }
    }
}
