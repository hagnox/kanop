// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.config;

import java.nio.file.Path;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;
import org.springframework.http.server.PathContainer;
import org.springframework.web.util.pattern.PathPattern;
import org.tbounsiar.kanop.scripting.engine.ScriptSandbox;

// Immutable result of one load of the config folder.
public record RegistrySnapshot(GlobalSettings settings, Map<String, HookDefinition> hooks,
                               List<BlockedHook> blockedHooks, List<EndpointDefinition> endpoints,
                               Map<String, ScheduleDefinition> schedules, Map<String, MappingDefinition> mappings,
                               List<ConfigFileStatus> files, ScriptSandbox sandbox, Instant loadedAt) {

    static RegistrySnapshot empty(GlobalSettings settings, List<ConfigFileStatus> files, Instant now) {
        return new RegistrySnapshot(settings, Map.of(), List.of(), List.of(), Map.of(), Map.of(), files,
                new ScriptSandbox(Path.of("").toAbsolutePath().resolve("kanop-no-scripts"), Map.of(), now), now);
    }

    private static final Pattern CANONICAL = Pattern.compile("(/[A-Za-z0-9._~-]+)+");

    public record EndpointMatch(EndpointDefinition endpoint, Map<String, String> variables) {
    }

    public Optional<HookDefinition> hook(String name) {
        return Optional.ofNullable(hooks.get(name));
    }

    public List<HookDefinition> hooksOn(String event) {
        return hooks.values().stream().filter(hook -> hook.on().equals(event)).toList();
    }

    public List<BlockedHook> blockedOn(String event) {
        return blockedHooks.stream().filter(hook -> hook.on().equals(event)).toList();
    }

    // path is the full request path, starting with /api/v1/ext/. Endpoints are sorted most specific first.
    // Only canonical paths match (no empty, dot or encoded segment, no matrix parameter, no trailing
    // slash), so a proxy normalizing differently can never route a call to another endpoint.
    public Optional<EndpointMatch> endpoint(String path) {
        if (!CANONICAL.matcher(path).matches() || path.contains("/./") || path.contains("/../")) {
            return Optional.empty();
        }
        PathContainer container = PathContainer.parsePath(path);
        for (EndpointDefinition endpoint : endpoints) {
            PathPattern.PathMatchInfo info = endpoint.pattern().matchAndExtract(container);
            if (info != null) {
                return Optional.of(new EndpointMatch(endpoint, Map.copyOf(info.getUriVariables())));
            }
        }
        return Optional.empty();
    }

    public Optional<ScheduleDefinition> schedule(String name) {
        return Optional.ofNullable(schedules.get(name));
    }

    public Optional<MappingDefinition> mapping(String name) {
        return Optional.ofNullable(mappings.get(name));
    }

    public List<MappingDefinition> loginMappings() {
        return mappings.values().stream().filter(MappingDefinition::onLogin).toList();
    }

    public Optional<ConfigFileStatus> file(String file) {
        return files.stream().filter(status -> status.file().equals(file)).findFirst();
    }
}
