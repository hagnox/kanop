// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.config;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.time.Clock;
import java.time.DateTimeException;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.graalvm.polyglot.PolyglotException;
import org.graalvm.polyglot.Source;
import org.springframework.http.HttpMethod;
import org.springframework.scheduling.support.CronExpression;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.util.pattern.PathPattern;
import org.tbounsiar.kanop.api.dto.RemovalLimit;
import org.tbounsiar.kanop.api.model.TeamMember;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.config.KanopProperties;
import org.tbounsiar.kanop.scripting.ConditionalOnScripting;
import org.tbounsiar.kanop.scripting.bridge.SecretValues;
import org.tbounsiar.kanop.scripting.engine.ScriptDefinition;
import org.tbounsiar.kanop.scripting.engine.ScriptEngine;
import org.tbounsiar.kanop.scripting.engine.ScriptLimits;
import org.tbounsiar.kanop.scripting.engine.ScriptSandbox;
import org.tbounsiar.kanop.scripting.engine.TypeScriptTranspiler;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

// Reads and validates the scripting config folder into a snapshot. Each file is checked on its own:
// an invalid file is reported as ERROR and left out, the others keep working. A validation (sync) hook
// that does not load is not left out silently: it becomes a BlockedHook that refuses the changes it
// would have checked (fail closed) until the file is fixed or removed.
@Slf4j
@Component
@ConditionalOnScripting
@RequiredArgsConstructor
public class ConfigLoader {

    static final String GLOBAL_FILE = "kanop-scripting.json";
    private static final String CALLER = "caller";
    private static final String INLINE_SUFFIX = "-inline.mjs";
    private static final Pattern NAME = Pattern.compile("[A-Za-z0-9][A-Za-z0-9._-]{0,63}");
    private static final Pattern SECRET_NAME = Pattern.compile("[A-Z][A-Z0-9_]{0,63}");
    private static final long MAX_SCRIPT_BYTES = 1024 * 1024;
    private static final Set<String> SCRIPT_EXTENSIONS = Set.of(".js", ".mjs", ".ts");
    private static final Set<String> SCRIPT_TYPES = Set.of("text/javascript", "module", "text/typescript");
    private static final Set<String> HOOK_KEYS = Set.of("name", "description", "on", "mode", "runAs", "filter",
            "script", "retry", "limits");
    private static final Set<String> SCHEDULE_KEYS = Set.of("name", "description", "cron", "zone", "runAs", "script",
            "limits");
    private static final Set<String> MAPPING_KEYS = Set.of("name", "description", "triggers", "zone", "script",
            "createProjects", "dryRun", "maxRemovals", "limits");
    private static final String LOGIN_TRIGGER = "login";
    private static final String SCHEDULE_TRIGGER = "schedule:";
    private static final String HOOKS_FOLDER = "hooks/";
    private static final String BLOCKING = " (validation hook: the changes it checks are refused until the file is fixed)";

    private final KanopProperties properties;
    private final JsonMapper jsonMapper;
    private final UserRepository userRepository;
    private final ScriptEngine engine;
    private final TypeScriptTranspiler transpiler;
    private final Clock clock;

    // previous: the snapshot in use, so a sync hook file that became unreadable keeps blocking the
    // event it was on; null at startup.
    @Transactional(readOnly = true)
    public RegistrySnapshot load(RegistrySnapshot previous) {
        Instant now = Instant.now(clock);
        ScriptLimits ceiling = ceiling();
        Path root;
        try {
            root = Path.of(properties.scripting().dir()).toRealPath();
        } catch (IOException | RuntimeException exception) {
            log.warn("Scripting config folder not found");
            return RegistrySnapshot.empty(GlobalSettings.empty(ceiling),
                    List.of(ConfigFileStatus.error(".", null, "config folder not found")), now);
        }
        Load load = new Load(root, root.resolve("scripts"));
        GlobalSettings settings = loadSettings(load, ceiling);
        readScripts(load);
        List<PendingHook> pending = readFolder(load, "hooks", HOOK_KEYS, this::parseHook);
        List<PendingEndpoint> pendingEndpoints = readFolder(load, "endpoints", EndpointParser.KEYS,
                this::parseEndpoint);
        List<PendingSchedule> pendingSchedules = readFolder(load, "schedules", SCHEDULE_KEYS, this::parseSchedule);
        List<PendingMapping> pendingMappings = readFolder(load, "mappings", MAPPING_KEYS, this::parseMapping);
        transpile(load);

        Map<String, HookDefinition> hooks = new LinkedHashMap<>();
        for (PendingHook hook : pending) {
            try {
                if (hooks.containsKey(hook.name())) {
                    throw new ConfigException("duplicate hook name " + hook.name());
                }
                hooks.put(hook.name(), build(hook, load, settings.limits(), ceiling));
                load.statuses.add(ConfigFileStatus.ok(hook.file(), hook.name()));
            } catch (ConfigException exception) {
                load.statuses.add(ConfigFileStatus.error(hook.file(), hook.name(), exception.getMessage()));
            }
        }
        List<BlockedHook> blocked = blockHooks(load, previous);
        List<EndpointDefinition> endpoints = buildEndpoints(load, pendingEndpoints, settings.limits(), ceiling);
        Map<String, ScheduleDefinition> schedules = buildAll(load, "schedule", pendingSchedules,
                PendingSchedule::file, PendingSchedule::name, schedule -> new ScheduleDefinition(schedule.name(),
                        schedule.cron(), schedule.expression(), schedule.zone(), schedule.runAs(),
                        script(load, schedule.entry()), optionalLimits(schedule.node(), settings.limits(), ceiling)));
        Map<String, MappingDefinition> mappings = buildAll(load, "mapping", pendingMappings, PendingMapping::file,
                PendingMapping::name, mapping -> new MappingDefinition(mapping.name(), mapping.onLogin(),
                        mapping.crons(), mapping.zone(), mapping.dryRun(), mapping.maxRemovals(),
                        script(load, mapping.entry()), optionalLimits(mapping.node(), settings.limits(), ceiling)));
        load.statuses.stream().filter(status -> status.status() == ConfigFileStatus.Status.ERROR)
                .forEach(status -> log.warn("Scripting config {} rejected: {}", status.file(), status.message()));
        return new RegistrySnapshot(settings, Map.copyOf(hooks), List.copyOf(blocked), List.copyOf(endpoints),
                schedules, mappings,
                List.copyOf(load.statuses),
                new ScriptSandbox(load.scriptsRoot, load.files, now), now);
    }

    // Each hook file in ERROR that declares mode sync on an event allowing it blocks that event, with its
    // filter when it reads. A file whose JSON does not read takes the event and filter of the sync hook
    // (or block) it was in the previous snapshot. A removed file blocks nothing: removing a hook is a
    // decision, a broken file is not.
    private List<BlockedHook> blockHooks(Load load, RegistrySnapshot previous) {
        List<BlockedHook> blocked = new ArrayList<>();
        for (int index = 0; index < load.statuses.size(); index++) {
            ConfigFileStatus status = load.statuses.get(index);
            if (status.status() != ConfigFileStatus.Status.ERROR || !status.file().startsWith(HOOKS_FOLDER)) {
                continue;
            }
            BlockedHook block = declaredSync(load, status);
            if (block == null && previous != null) {
                block = previousSync(previous, status);
            }
            if (block != null) {
                blocked.add(block);
                load.statuses.set(index, ConfigFileStatus.error(status.file(), status.name(),
                        status.message() + BLOCKING));
            }
        }
        return blocked;
    }

    private BlockedHook declaredSync(Load load, ConfigFileStatus status) {
        Path file = load.root.resolve(status.file());
        if (!Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS)) {
            return null;
        }
        JsonNode node;
        try {
            node = jsonMapper.readTree(Files.readString(file, StandardCharsets.UTF_8));
        } catch (IOException | JacksonException exception) {
            return null;
        }
        String on = node.path("on").asString("");
        if (!node.path("mode").asString("").equals("sync") || !HookEvents.SYNC_ALLOWED.contains(on)) {
            return null;
        }
        String name = status.name() != null ? status.name() : status.file();
        return new BlockedHook(name, status.file(), on, lenientFilter(node.path("filter")), status.message());
    }

    private static BlockedHook previousSync(RegistrySnapshot previous, ConfigFileStatus status) {
        Optional<BlockedHook> block = previous.blockedHooks().stream()
                .filter(hook -> hook.file().equals(status.file())).findFirst();
        if (block.isPresent()) {
            return new BlockedHook(block.get().name(), status.file(), block.get().on(), block.get().filter(),
                    status.message());
        }
        return previous.file(status.file())
                .filter(file -> file.status() == ConfigFileStatus.Status.OK)
                .flatMap(file -> previous.hook(file.name()))
                .filter(hook -> hook.mode() == HookMode.SYNC)
                .map(hook -> new BlockedHook(hook.name(), status.file(), hook.on(), hook.filter(), status.message()))
                .orElse(null);
    }

    // The filter of a broken file, as far as it reads: an unreadable part matches everything.
    private static HookFilter lenientFilter(JsonNode filter) {
        return new HookFilter(lenientSet(filter.path("state")), lenientSet(filter.path("from")),
                lenientSet(filter.path("to")), lenientSet(filter.path("projectKeys")));
    }

    private static Set<String> lenientSet(JsonNode values) {
        Set<String> set = new HashSet<>();
        if (!values.isArray()) {
            return Set.of();
        }
        for (JsonNode value : values) {
            if (!value.isString()) {
                return Set.of();
            }
            set.add(value.stringValue());
        }
        return Set.copyOf(set);
    }

    @FunctionalInterface
    private interface Builder<P, D> {
        D build(P pending) throws ConfigException;
    }

    private <P, D> Map<String, D> buildAll(Load load, String kind, List<P> pending, Function<P, String> file,
                                           Function<P, String> name, Builder<P, D> builder) {
        Map<String, D> built = new LinkedHashMap<>();
        for (P item : pending) {
            try {
                if (built.containsKey(name.apply(item))) {
                    throw new ConfigException("duplicate " + kind + " name " + name.apply(item));
                }
                built.put(name.apply(item), builder.build(item));
                load.statuses.add(ConfigFileStatus.ok(file.apply(item), name.apply(item)));
            } catch (ConfigException exception) {
                load.statuses.add(ConfigFileStatus.error(file.apply(item), name.apply(item), exception.getMessage()));
            }
        }
        return Map.copyOf(built);
    }

    private PendingSchedule parseSchedule(Load load, String file, String name, ConfigNode node)
            throws ConfigException {
        String cron = node.string("cron");
        CronExpression expression = cron(cron);
        ZoneId zone = zone(node);
        String runAs = runAs(node.string("runAs"));
        return new PendingSchedule(file, name, cron, expression, zone, runAs, scriptEntry(load, name, node, "schedule"),
                node);
    }

    private PendingMapping parseMapping(Load load, String file, String name, ConfigNode node) throws ConfigException {
        if (name.equalsIgnoreCase(TeamMember.SCIM_SOURCE)) {
            throw new ConfigException("the name " + TeamMember.SCIM_SOURCE + " is kept for directory provisioning");
        }
        boolean onLogin = false;
        List<String> crons = new ArrayList<>();
        List<String> triggers = node.strings("triggers").stream().toList();
        if (triggers.isEmpty()) {
            throw new ConfigException("triggers must list login and/or schedule:<cron>");
        }
        for (String trigger : triggers) {
            if (trigger.equals(LOGIN_TRIGGER)) {
                onLogin = true;
            } else if (trigger.startsWith(SCHEDULE_TRIGGER)) {
                String cron = trigger.substring(SCHEDULE_TRIGGER.length()).strip();
                cron(cron);
                crons.add(cron);
            } else {
                throw new ConfigException("unknown trigger " + trigger + ": use login or schedule:<cron>");
            }
        }
        // Creating projects needs an owner, a key and a name the IdM rarely knows: not supported yet.
        if (node.bool("createProjects", false)) {
            throw new ConfigException("createProjects is not supported: create the projects in Kanop first");
        }
        return new PendingMapping(file, name, onLogin, List.copyOf(crons), zone(node), node.bool("dryRun", false),
                maxRemovals(node), scriptEntry(load, name, node, "mapping"), node);
    }

    // Absent: the default guard; -1: no guard; {percent, count}: a custom one.
    private static RemovalLimit maxRemovals(ConfigNode node) throws ConfigException {
        if (!node.has("maxRemovals")) {
            return RemovalLimit.DEFAULT;
        }
        if (!node.isObject("maxRemovals")) {
            node.number("maxRemovals", -1, -1, -1);
            return null;
        }
        ConfigNode limit = node.object("maxRemovals", Set.of("percent", "count"));
        return new RemovalLimit((int) limit.number("percent", 0, 100, RemovalLimit.DEFAULT.percent()),
                (int) limit.number("count", 0, 1_000_000, RemovalLimit.DEFAULT.count()));
    }

    private static CronExpression cron(String cron) throws ConfigException {
        try {
            return CronExpression.parse(cron);
        } catch (IllegalArgumentException exception) {
            throw new ConfigException("invalid cron " + cron + ": use 6 fields (second minute hour day month weekday)");
        }
    }

    private ZoneId zone(ConfigNode node) throws ConfigException {
        String zone = node.optionalString("zone");
        if (zone == null) {
            return clock.getZone();
        }
        try {
            return ZoneId.of(zone);
        } catch (DateTimeException exception) {
            throw new ConfigException("unknown zone " + zone);
        }
    }

    private ScriptLimits ceiling() {
        KanopProperties.Scripting.Limits limits = properties.scripting().limits();
        return new ScriptLimits(limits.statements(), limits.timeout());
    }

    private GlobalSettings loadSettings(Load load, ScriptLimits ceiling) {
        Path file = load.root.resolve(GLOBAL_FILE);
        GlobalSettings defaults = GlobalSettings.empty(ceiling);
        if (!Files.exists(file, LinkOption.NOFOLLOW_LINKS)) {
            return defaults;
        }
        try {
            ConfigNode node = ConfigNode.root(read(file), Set.of("http", "secrets", "limits"));
            List<AllowedHost> hosts = new ArrayList<>();
            List<AllowedHost> internal = new ArrayList<>();
            if (node.has("http")) {
                ConfigNode http = node.object("http", Set.of("allowedHosts", "internalHosts"));
                for (String entry : http.strings("allowedHosts")) {
                    hosts.add(AllowedHost.parse(entry));
                }
                for (String entry : http.strings("internalHosts")) {
                    internal.add(AllowedHost.parse(entry));
                }
            }
            Map<String, Set<String>> secrets = secrets(node, hosts, internal);
            ScriptLimits limits = node.has("limits") ? limits(node, ceiling, ceiling) : ceiling;
            load.statuses.add(ConfigFileStatus.ok(GLOBAL_FILE, null));
            return new GlobalSettings(List.copyOf(hosts), List.copyOf(internal), Map.copyOf(secrets), limits);
        } catch (ConfigException exception) {
            load.statuses.add(ConfigFileStatus.error(GLOBAL_FILE, null, exception.getMessage()));
            return defaults;
        }
    }

    // {"NAME": ["host", ...]} binds each secret to the hosts it may be sent to. The older list of names
    // is still read, as secrets bound to no host: kanop.http then refuses to send them anywhere.
    private static Map<String, Set<String>> secrets(ConfigNode node, List<AllowedHost> hosts,
                                                    List<AllowedHost> internal) throws ConfigException {
        Map<String, Set<String>> secrets = new LinkedHashMap<>();
        if (!node.isObject("secrets")) {
            node.strings("secrets").forEach(name -> secrets.put(name, Set.of()));
        } else {
            ConfigNode bindings = new ConfigNode("secrets", node.node().get("secrets"));
            Set<String> known = new HashSet<>();
            hosts.forEach(host -> known.add(host.host()));
            internal.forEach(host -> known.add(host.host()));
            for (String name : node.node().get("secrets").propertyNames()) {
                Set<String> bound = new LinkedHashSet<>();
                for (String host : bindings.strings(name)) {
                    String normalized = host.strip().toLowerCase(Locale.ROOT);
                    if (!known.contains(normalized)) {
                        throw new ConfigException("secret " + name + " is bound to " + normalized
                                + ", which is not an allowed host");
                    }
                    bound.add(normalized);
                }
                secrets.put(name, Set.copyOf(bound));
            }
        }
        for (String secret : secrets.keySet()) {
            if (!SECRET_NAME.matcher(secret).matches()) {
                throw new ConfigException("invalid secret name " + secret
                        + ": use upper-case letters, digits and _ (read from " + SecretValues.ENV_PREFIX
                        + "<NAME>)");
            }
        }
        return secrets;
    }

    private static ScriptLimits optionalLimits(ConfigNode node, ScriptLimits defaults, ScriptLimits ceiling)
            throws ConfigException {
        return node.has("limits") ? limits(node, defaults, ceiling) : defaults;
    }

    private static ScriptLimits limits(ConfigNode parent, ScriptLimits fallback, ScriptLimits ceiling)
            throws ConfigException {
        ConfigNode node = parent.object("limits", Set.of("statements", "timeoutMs"));
        long statements = node.number("statements", 1, ceiling.statements(), fallback.statements());
        long timeout = node.number("timeoutMs", 1, ceiling.timeout().toMillis(), fallback.timeout().toMillis());
        return new ScriptLimits(statements, Duration.ofMillis(timeout));
    }

    private void readScripts(Load load) {
        if (!Files.isDirectory(load.scriptsRoot, LinkOption.NOFOLLOW_LINKS)) {
            return;
        }
        try (Stream<Path> walk = Files.walk(load.scriptsRoot)) {
            for (Path path : walk.sorted().toList()) {
                String label = load.relative(path);
                if (Files.isSymbolicLink(path)) {
                    load.statuses.add(ConfigFileStatus.error(label, null, "symbolic links are not allowed"));
                    continue;
                }
                if (!Files.isRegularFile(path, LinkOption.NOFOLLOW_LINKS)
                        || !SCRIPT_EXTENSIONS.contains(extension(path))) {
                    continue;
                }
                // Windows junctions are not symbolic links: compare real paths as well.
                if (!path.toRealPath().startsWith(load.scriptsRoot)) {
                    load.statuses.add(ConfigFileStatus.error(label, null, "file outside the scripts folder"));
                    continue;
                }
                if (Files.size(path) > MAX_SCRIPT_BYTES) {
                    load.statuses.add(ConfigFileStatus.error(label, null, "script larger than 1 MB"));
                    continue;
                }
                String content = Files.readString(path, StandardCharsets.UTF_8);
                Path key = path.toAbsolutePath().normalize();
                (extension(path).equals(".ts") ? load.typescript : load.files).put(key, content);
            }
        } catch (IOException | RuntimeException exception) {
            load.statuses.add(ConfigFileStatus.error("scripts", null, "scripts folder unreadable"));
        }
    }

    private void transpile(Load load) {
        Map<String, String> byName = new LinkedHashMap<>();
        Map<String, Path> paths = new LinkedHashMap<>();
        load.typescript.forEach((path, content) -> {
            String name = load.relative(path);
            byName.put(name, content);
            paths.put(name, path);
        });
        transpiler.transpile(byName).forEach((name, result) -> {
            switch (result) {
                case TypeScriptTranspiler.Ok ok -> load.files.put(paths.get(name), ok.code());
                case TypeScriptTranspiler.Failed failed -> load.failedScripts.put(paths.get(name), failed.message());
            }
        });
        load.failedScripts.forEach((path, message) -> {
            if (!load.relative(path).endsWith(INLINE_SUFFIX)) {
                load.statuses.add(ConfigFileStatus.error(load.relative(path), null, message));
            }
        });
    }

    @FunctionalInterface
    private interface FileParser<T> {
        T parse(Load load, String file, String name, ConfigNode node) throws ConfigException;
    }

    private <T> List<T> readFolder(Load load, String folder, Set<String> keys, FileParser<T> parser) {
        List<T> parsed = new ArrayList<>();
        Path dir = load.root.resolve(folder);
        if (!Files.isDirectory(dir, LinkOption.NOFOLLOW_LINKS)) {
            return parsed;
        }
        try (Stream<Path> list = Files.list(dir)) {
            for (Path file : list.filter(path -> path.getFileName().toString().endsWith(".json")).sorted().toList()) {
                String label = load.relative(file);
                String name = null;
                try {
                    if (!Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS)) {
                        throw new ConfigException("symbolic links are not allowed");
                    }
                    ConfigNode node = ConfigNode.root(read(file), keys);
                    name = node.string("name");
                    if (!NAME.matcher(name).matches()) {
                        throw new ConfigException("name must match " + NAME.pattern());
                    }
                    parsed.add(parser.parse(load, label, name, node));
                } catch (ConfigException exception) {
                    load.statuses.add(ConfigFileStatus.error(label, name, exception.getMessage()));
                }
            }
        } catch (IOException exception) {
            load.statuses.add(ConfigFileStatus.error(folder, null, folder + " folder unreadable"));
        }
        return parsed;
    }

    private PendingEndpoint parseEndpoint(Load load, String file, String name, ConfigNode node)
            throws ConfigException {
        String path = EndpointParser.path(node);
        EndpointDefinition.Auth auth = EndpointParser.auth(node, path);
        Set<HttpMethod> methods = EndpointParser.methods(node);
        if (auth instanceof EndpointDefinition.HmacAuth hmac && hmac.github()) {
            EndpointParser.checkGithub(path, methods);
        }
        String runAs = node.string("runAs");
        if (runAs.equals(CALLER)) {
            if (!(auth instanceof EndpointDefinition.KanopAuth)) {
                throw new ConfigException("runAs caller needs auth.type kanop");
            }
            runAs = null;
        } else {
            runAs = runAs(runAs);
        }
        JsonSchemaCheck schema = node.has("schema") ? schema(load, node.string("schema")) : null;
        return new PendingEndpoint(file, name, path, methods, auth, runAs,
                EndpointParser.maxBody(node), schema, EndpointParser.rateLimit(node),
                scriptEntry(load, name, node, "endpoint"), node);
    }

    private JsonSchemaCheck schema(Load load, String file) throws ConfigException {
        Path schemas = load.root.resolve("schemas");
        Path path = schemas.resolve(file).normalize();
        if (Path.of(file).isAbsolute() || !path.startsWith(schemas) || !file.endsWith(".json")) {
            throw new ConfigException("schema must be a .json file inside the schemas folder");
        }
        if (!Files.isRegularFile(path, LinkOption.NOFOLLOW_LINKS)) {
            throw new ConfigException("schema file not found: schemas/" + file);
        }
        return JsonSchemaCheck.of(read(path));
    }

    private List<EndpointDefinition> buildEndpoints(Load load, List<PendingEndpoint> pending, ScriptLimits defaults,
                                                    ScriptLimits ceiling) {
        List<EndpointDefinition> endpoints = new ArrayList<>();
        Set<String> names = new HashSet<>();
        Set<String> shapes = new HashSet<>();
        Set<String> hmacSecrets = new HashSet<>();
        for (PendingEndpoint endpoint : pending) {
            try {
                // One secret per hmac endpoint: a leaked secret opens one endpoint only.
                if (endpoint.auth() instanceof EndpointDefinition.HmacAuth hmac && !hmacSecrets.add(hmac.secret())) {
                    throw new ConfigException("secret " + hmac.secret() + " is already used by another hmac endpoint");
                }
                if (!names.add(endpoint.name())) {
                    throw new ConfigException("duplicate endpoint name " + endpoint.name());
                }
                if (!shapes.add(EndpointParser.shape(endpoint.path()))) {
                    throw new ConfigException("another endpoint already uses the path " + endpoint.path());
                }
                ScriptLimits limits = optionalLimits(endpoint.node(), defaults, ceiling);
                endpoints.add(new EndpointDefinition(endpoint.name(), endpoint.path(),
                        EndpointParser.pattern(endpoint.path()), endpoint.methods(), endpoint.auth(), endpoint.runAs(),
                        endpoint.maxBodyBytes(), endpoint.schema(), endpoint.rateLimit(),
                        script(load, endpoint.entry()), limits));
                load.statuses.add(ConfigFileStatus.ok(endpoint.file(), endpoint.name()));
            } catch (ConfigException exception) {
                load.statuses.add(ConfigFileStatus.error(endpoint.file(), endpoint.name(), exception.getMessage()));
            }
        }
        endpoints.sort(Comparator.comparing(EndpointDefinition::pattern, PathPattern.SPECIFICITY_COMPARATOR));
        return endpoints;
    }

    private PendingHook parseHook(Load load, String file, String name, ConfigNode node) throws ConfigException {
        String on = node.string("on");
        if (!HookEvents.ALL.contains(on)) {
            throw new ConfigException("unknown event " + on);
        }
        HookMode mode = switch (node.string("mode")) {
            case "sync" -> HookMode.SYNC;
            case "async" -> HookMode.ASYNC;
            default -> throw new ConfigException("mode must be sync or async");
        };
        if (mode == HookMode.SYNC && !HookEvents.SYNC_ALLOWED.contains(on)) {
            throw new ConfigException("sync hooks are only allowed on "
                    + String.join(", ", HookEvents.SYNC_ALLOWED.stream().sorted().toList()));
        }
        String runAs = runAs(node.string("runAs"));
        HookFilter filter = new HookFilter(Set.of(), Set.of(), Set.of(), Set.of());
        if (node.has("filter")) {
            ConfigNode filterNode = node.object("filter", Set.of("state", "from", "to", "projectKeys"));
            filter = new HookFilter(Set.copyOf(filterNode.strings("state")), Set.copyOf(filterNode.strings("from")),
                    Set.copyOf(filterNode.strings("to")), Set.copyOf(filterNode.strings("projectKeys")));
        }
        int retryMax = 5;
        long backoff = 30;
        if (node.has("retry")) {
            ConfigNode retry = node.object("retry", Set.of("max", "backoffSeconds"));
            retryMax = (int) retry.number("max", 0, 20, retryMax);
            backoff = retry.number("backoffSeconds", 0, 86_400, backoff);
        }
        Path entry = scriptEntry(load, name, node, "hook");
        return new PendingHook(file, name, on, mode, runAs, filter, retryMax, backoff, entry, node);
    }

    private HookDefinition build(PendingHook hook, Load load, ScriptLimits defaults, ScriptLimits ceiling)
            throws ConfigException {
        ScriptLimits limits = optionalLimits(hook.node(), defaults, ceiling);
        return new HookDefinition(hook.name(), hook.on(), hook.mode(), hook.runAs(), hook.filter(), hook.retryMax(),
                hook.backoffSeconds(), script(load, hook.entry()), limits);
    }

    private ScriptDefinition script(Load load, Path entry) throws ConfigException {
        String failure = load.failedScripts.get(entry);
        if (failure != null) {
            throw new ConfigException(failure);
        }
        String content = load.files.get(entry);
        if (content == null) {
            throw new ConfigException("script file not found: " + load.relative(entry));
        }
        Source source = Source.newBuilder("js", entry.toFile())
                .content(content)
                .mimeType(ScriptEngine.MODULE_MIME)
                .cached(true)
                .buildLiteral();
        try {
            engine.checkSyntax(source);
        } catch (PolyglotException exception) {
            throw new ConfigException("script error: " + exception.getMessage());
        }
        return new ScriptDefinition(load.relative(entry), entry, source);
    }

    private String runAs(String username) throws ConfigException {
        if (username.equals(CALLER)) {
            throw new ConfigException("runAs caller is only allowed for endpoints");
        }
        User user = userRepository.findByUsername(username).filter(User::isEnabled)
                .orElseThrow(() -> new ConfigException("runAs user " + username + " does not exist or is disabled"));
        // Scripts must run with project roles that can be reviewed, not with the admin bypass.
        if (user.isAdmin()) {
            throw new ConfigException("runAs user " + username + " is an administrator");
        }
        return username;
    }

    // An inline source becomes a virtual file next to the scripts, so its relative imports resolve.
    private Path scriptEntry(Load load, String name, ConfigNode node, String kind) throws ConfigException {
        if (!node.has("script")) {
            throw new ConfigException("missing script");
        }
        ConfigNode script = node.object("script", Set.of("type", "source", "file"));
        String type = script.optionalString("type");
        String source = script.optionalString("source");
        String file = script.optionalString("file");
        if ((source == null) == (file == null)) {
            throw new ConfigException("script needs exactly one of source or file");
        }
        if (type != null && !SCRIPT_TYPES.contains(type)) {
            throw new ConfigException("script.type must be one of " + String.join(", ", SCRIPT_TYPES));
        }
        if (file != null) {
            Path path = load.scriptsRoot.resolve(file).normalize();
            if (Path.of(file).isAbsolute() || !path.startsWith(load.scriptsRoot)) {
                throw new ConfigException("script.file must stay inside the scripts folder");
            }
            if (type != null && extension(path).equals(".ts") != type.equals("text/typescript")) {
                throw new ConfigException("script.type does not match the file extension");
            }
            return path;
        }
        Path virtual = load.scriptsRoot.resolve(name + "." + kind + INLINE_SUFFIX);
        ("text/typescript".equals(type) ? load.typescript : load.files).put(virtual, source);
        return virtual;
    }

    private JsonNode read(Path file) throws ConfigException {
        try {
            return jsonMapper.readTree(Files.readString(file, StandardCharsets.UTF_8));
        } catch (JacksonException exception) {
            throw new ConfigException("invalid JSON at line " + exception.getLocation().getLineNr());
        } catch (IOException exception) {
            throw new ConfigException("file unreadable");
        }
    }

    private static String extension(Path path) {
        String name = path.getFileName().toString().toLowerCase(Locale.ROOT);
        int dot = name.lastIndexOf('.');
        return dot < 0 ? "" : name.substring(dot);
    }

    private static final class Load {

        private final Path root;
        private final Path scriptsRoot;
        private final List<ConfigFileStatus> statuses = new ArrayList<>();
        private final Map<Path, String> files = new LinkedHashMap<>();
        private final Map<Path, String> typescript = new LinkedHashMap<>();
        private final Map<Path, String> failedScripts = new LinkedHashMap<>();

        private Load(Path root, Path scriptsRoot) {
            this.root = root;
            this.scriptsRoot = scriptsRoot;
        }

        private String relative(Path path) {
            return root.relativize(path.toAbsolutePath().normalize()).toString().replace('\\', '/');
        }
    }

    private record PendingEndpoint(String file, String name, String path, Set<HttpMethod> methods,
                                   EndpointDefinition.Auth auth, String runAs, int maxBodyBytes,
                                   JsonSchemaCheck schema, EndpointDefinition.RateLimit rateLimit, Path entry,
                                   ConfigNode node) {
    }

    private record PendingSchedule(String file, String name, String cron, CronExpression expression, ZoneId zone,
                                   String runAs, Path entry, ConfigNode node) {
    }

    private record PendingMapping(String file, String name, boolean onLogin, List<String> crons, ZoneId zone,
                                  boolean dryRun, RemovalLimit maxRemovals, Path entry, ConfigNode node) {
    }

    private record PendingHook(String file, String name, String on, HookMode mode, String runAs, HookFilter filter,
                               int retryMax, long backoffSeconds, Path entry, ConfigNode node) {
    }
}
