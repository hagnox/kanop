// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.HandlerMapping;
import org.tbounsiar.kanop.api.service.ReferenceResolver;
import org.tbounsiar.kanop.api.service.ReferenceResolver.Kind;

/**
 * Lets every REST path take references where it takes ids ({@code /projects/KAN/sprints/S7}): after the handler is
 * chosen and before its arguments are bound, the path variables that name a project, release, sprint, story or task
 * are replaced by the ids they resolve to. A variable is recognised by its name ({@code sprintId}), for
 * {@code {id}} by the path segment before it ({@code /sprints/{id}}), and for {@code {targetId}} by the value of
 * {@code {targets}} ({@code /stories/KAN-12/comments}).
 */
@Component
@RequiredArgsConstructor
public class ReferencePathInterceptor implements HandlerInterceptor {

    private final ReferenceResolver resolver;

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        @SuppressWarnings("unchecked")
        Map<String, String> variables =
                (Map<String, String>) request.getAttribute(HandlerMapping.URI_TEMPLATE_VARIABLES_ATTRIBUTE);
        Object pattern = request.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE);
        if (variables == null || pattern == null
                || variables.values().stream().allMatch(ReferenceResolver::isId)) {
            return true;
        }
        Map<String, Kind> kinds = kinds(pattern.toString(), variables);
        Map<String, String> resolved = new LinkedHashMap<>(variables);
        Long projectId = null;
        for (Kind kind : Kind.values()) {
            for (Map.Entry<String, Kind> variable : kinds.entrySet()) {
                if (variable.getValue() != kind) {
                    continue;
                }
                Long id = resolver.resolve(kind, variables.get(variable.getKey()), projectId);
                resolved.put(variable.getKey(), String.valueOf(id));
                if (kind == Kind.PROJECT) {
                    projectId = id;
                }
            }
        }
        request.setAttribute(HandlerMapping.URI_TEMPLATE_VARIABLES_ATTRIBUTE, resolved);
        return true;
    }

    private static Map<String, Kind> kinds(String pattern, Map<String, String> variables) {
        Map<String, Kind> kinds = new LinkedHashMap<>();
        String previous = null;
        for (String segment : pattern.split("/")) {
            if (segment.startsWith("{") && segment.endsWith("}")) {
                String name = segment.substring(1, segment.length() - 1).split(":", 2)[0];
                Optional<Kind> kind = switch (name) {
                    case "id" -> Kind.ofSegment(previous);
                    case "targetId" -> Kind.ofSegment(variables.get("targets"));
                    default -> Kind.ofParameter(name);
                };
                if (kind.isPresent() && variables.containsKey(name)) {
                    kinds.put(name, kind.get());
                }
            }
            previous = segment;
        }
        return kinds;
    }
}
