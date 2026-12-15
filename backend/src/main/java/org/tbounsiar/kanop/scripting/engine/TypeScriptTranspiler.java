// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.engine;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import lombok.extern.slf4j.Slf4j;
import org.graalvm.polyglot.PolyglotException;
import org.graalvm.polyglot.Source;
import org.graalvm.polyglot.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.scripting.ConditionalOnScripting;

// TypeScript type stripping (sucrase, bundled at build time into scripting/transpiler.js) run inside
// the shared engine. No type check. Outputs are cached by content hash across reloads.
@Slf4j
@Component
@ConditionalOnScripting
public class TypeScriptTranspiler {

    static final String BUNDLE = "scripting/transpiler.js";

    private final ScriptEngine engine;
    private final Source bundle;
    private volatile Map<String, String> cache = new ConcurrentHashMap<>();

    public TypeScriptTranspiler(ScriptEngine engine) {
        this.engine = engine;
        this.bundle = loadBundle();
    }

    public boolean available() {
        return bundle != null;
    }

    public sealed interface Result permits Ok, Failed {
    }

    public record Ok(String code) implements Result {
    }

    public record Failed(String message) implements Result {
    }

    // Transpiles a whole batch in one context; entries not in the batch are evicted from the cache.
    public synchronized Map<String, Result> transpile(Map<String, String> sources) {
        Map<String, Result> results = new LinkedHashMap<>();
        if (sources.isEmpty()) {
            cache = new ConcurrentHashMap<>();
            return results;
        }
        if (bundle == null) {
            sources.keySet().forEach(name -> results.put(name, new Failed("TypeScript support is unavailable")));
            return results;
        }
        Map<String, String> next = new ConcurrentHashMap<>();
        engine.withTrustedContext(context -> {
            Value strip = null;
            for (Map.Entry<String, String> entry : sources.entrySet()) {
                String hash = hash(entry.getValue());
                String cached = cache.get(hash);
                if (cached == null) {
                    if (strip == null) {
                        context.eval(bundle);
                        strip = context.getBindings("js").getMember("KanopTranspiler").getMember("strip");
                    }
                    try {
                        cached = strip.execute(entry.getValue(), entry.getKey()).asString();
                    } catch (PolyglotException exception) {
                        results.put(entry.getKey(), new Failed("TypeScript error: " + exception.getMessage()));
                        continue;
                    }
                }
                next.put(hash, cached);
                results.put(entry.getKey(), new Ok(cached));
            }
            return null;
        });
        cache = next;
        return results;
    }

    static String hash(String content) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(content.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException(exception);
        }
    }

    private static Source loadBundle() {
        ClassPathResource resource = new ClassPathResource(BUNDLE);
        if (!resource.exists()) {
            log.warn("TypeScript transpiler bundle missing: .ts scripts are rejected");
            return null;
        }
        try (InputStream input = resource.getInputStream()) {
            return Source.newBuilder("js", new String(input.readAllBytes(), StandardCharsets.UTF_8), "transpiler.js")
                    .cached(true)
                    .build();
        } catch (IOException exception) {
            log.warn("TypeScript transpiler bundle unreadable: .ts scripts are rejected");
            return null;
        }
    }
}
