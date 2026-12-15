// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.mcp;

import io.modelcontextprotocol.server.McpStatelessServerFeatures.SyncToolSpecification;
import io.modelcontextprotocol.spec.McpSchema.CallToolRequest;
import io.modelcontextprotocol.spec.McpSchema.CallToolResult;
import io.modelcontextprotocol.spec.McpSchema.Tool;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.config.BeanPostProcessor;
import org.tbounsiar.kanop.api.service.ReferenceResolver;
import org.tbounsiar.kanop.api.service.ReferenceResolver.Kind;

/**
 * Lets every MCP tool take references where it takes ids: the {@code projectId}, {@code releaseId},
 * {@code sprintId}, {@code storyId} and {@code taskId} parameters also accept a text ({@code KAN}, {@code R2},
 * {@code S7}, {@code current}, {@code KAN-12}, {@code KAN-T34}), resolved to the id before the tool runs. Applied to
 * the tool list the MCP server and the assistant share, so both get it. Unknown references fail the call with the
 * item's not-found code, like an unknown id.
 */
public class ToolReferences implements BeanPostProcessor {

    static final String TOOL_SPECIFICATIONS = "toolSpecs";

    private static final String REFERENCE_HINT = " Also accepts a reference: ";
    private static final Map<Kind, String> HINTS = Map.of(Kind.PROJECT, "the project key, e.g. KAN.",
            Kind.RELEASE, "R2 (release number).",
            Kind.SPRINT, "S7 (sprint number), current, next or last.",
            Kind.STORY, "KAN-12.",
            Kind.TASK, "KAN-T34.");

    // Providers: a post-processor is created before the other beans, which must not be built that early.
    private final ObjectProvider<ReferenceResolver> resolver;
    private final ObjectProvider<ToolSupport> support;

    public ToolReferences(ObjectProvider<ReferenceResolver> resolver, ObjectProvider<ToolSupport> support) {
        this.resolver = resolver;
        this.support = support;
    }

    @Override
    public Object postProcessAfterInitialization(Object bean, String beanName) {
        if (!TOOL_SPECIFICATIONS.equals(beanName) || !(bean instanceof List<?> list)) {
            return bean;
        }
        return list.stream().map(item -> item instanceof SyncToolSpecification specification
                && takesReferences(specification.tool()) ? wrap(specification) : item).toList();
    }

    private static boolean takesReferences(Tool tool) {
        return properties(tool.inputSchema()).keySet().stream().anyMatch(name -> Kind.ofParameter(name).isPresent());
    }

    private SyncToolSpecification wrap(SyncToolSpecification specification) {
        Tool tool = specification.tool();
        Tool widened = new Tool(tool.name(), tool.title(), tool.description(), widened(tool.inputSchema()),
                tool.outputSchema(), tool.annotations(), tool.meta(), tool.icons());
        return new SyncToolSpecification(widened, (context, request) -> {
            Object arguments = support.getObject().call(() -> resolved(request.arguments()));
            if (arguments instanceof CallToolResult error) {
                return error;
            }
            @SuppressWarnings("unchecked")
            Map<String, Object> resolved = (Map<String, Object>) arguments;
            return specification.callHandler().apply(context,
                    new CallToolRequest(request.name(), resolved, request.meta()));
        });
    }

    private Map<String, Object> resolved(Map<String, Object> arguments) {
        if (arguments == null) {
            return null;
        }
        Map<String, Object> resolved = new LinkedHashMap<>(arguments);
        Long projectId = null;
        for (Kind kind : Kind.values()) {
            Object value = arguments.get(kind.parameter());
            Long id = value instanceof String text ? resolver.getObject().resolve(kind, text, projectId)
                    : value instanceof Number number ? Long.valueOf(number.longValue()) : null;
            if (value instanceof String) {
                resolved.put(kind.parameter(), id);
            }
            if (kind == Kind.PROJECT) {
                projectId = id;
            }
        }
        return resolved;
    }

    // An integer parameter that takes references is declared as integer or string, with the accepted forms.
    private static Map<String, Object> widened(Map<String, Object> schema) {
        Map<String, Object> properties = new LinkedHashMap<>(properties(schema));
        for (Kind kind : Kind.values()) {
            String name = kind.parameter();
            if (properties.get(name) instanceof Map<?, ?> property && "integer".equals(property.get("type"))) {
                Map<String, Object> copy = new LinkedHashMap<>();
                property.forEach((key, value) -> copy.put(String.valueOf(key), value));
                copy.put("type", List.of("integer", "string"));
                copy.remove("format");
                Object description = copy.get("description");
                copy.put("description", (description == null ? "Numeric id." : description) + REFERENCE_HINT
                        + HINTS.get(kind));
                properties.put(name, copy);
            }
        }
        Map<String, Object> copy = new LinkedHashMap<>(schema);
        copy.put("properties", properties);
        return copy;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> properties(Map<String, Object> schema) {
        return schema != null && schema.get("properties") instanceof Map<?, ?> properties
                ? (Map<String, Object>) properties : Map.of();
    }
}
