// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.engine;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.graalvm.polyglot.Value;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.auth.KanopPrincipal;
import org.tbounsiar.kanop.auth.RunAs;
import org.tbounsiar.kanop.scripting.ConditionalOnScripting;
import org.tbounsiar.kanop.scripting.ScriptHistory;
import org.tbounsiar.kanop.scripting.ScriptText;
import org.tbounsiar.kanop.scripting.bridge.BridgeServices;
import org.tbounsiar.kanop.scripting.bridge.JsonCodec;
import org.tbounsiar.kanop.scripting.bridge.KanopBridge;
import org.tbounsiar.kanop.scripting.bridge.SecretValues;
import org.tbounsiar.kanop.scripting.engine.ScriptFailure.Reason;
import tools.jackson.databind.json.JsonMapper;

// Runs one script as its runAs user: the Spring SecurityContext holds that user for the duration
// of the run, so every kanop.* call is authorized exactly like a request of that user.
@Slf4j
@Component
@ConditionalOnScripting
@RequiredArgsConstructor
public class ScriptRunner {

    private final ScriptEngine engine;
    private final BridgeServices bridges;
    private final UserRepository userRepository;
    private final JsonMapper jsonMapper;
    private final Clock clock;

    public ScriptResult run(ScriptInvocation invocation) {
        Instant started = Instant.now(clock);
        long start = System.nanoTime();
        SecurityContext previous = SecurityContextHolder.getContext();
        int previousDepth = ScriptScope.enter(invocation.depth());
        SecretValues secrets = new SecretValues(invocation.settings());
        Instant deadline = started.plus(invocation.limits().timeout());
        try {
            SecurityContextHolder.setContext(contextOf(invocation.runAs()));
            var output = engine.execute(invocation.name(), invocation.sandbox(), invocation.limits(), secrets::mask,
                    context -> {
                JsonCodec codec = new JsonCodec(context, jsonMapper);
                KanopBridge bridge = bridges.create(codec, invocation.name(), invocation.readOnly(),
                        invocation.settings(), secrets, deadline);
                Value exports = context.eval(invocation.script().source());
                Value function = exports.getMember("default");
                if (function == null || !function.canExecute()) {
                    throw new ScriptFailure(Reason.SCRIPT_ERROR, "The module has no default export function");
                }
                Value result = function.execute(codec.toScript(invocation.input()), bridge);
                if (result.canInvokeMember("then")) {
                    throw new ScriptFailure(Reason.SCRIPT_ERROR, "Asynchronous scripts are not supported");
                }
                return codec.fromScript(result);
            });
            return new ScriptResult(output, null, started, elapsed(start));
        } catch (ScriptFailure failure) {
            ScriptFailure masked = new ScriptFailure(failure.reason(),
                    ScriptText.clean(secrets.mask(failure.getMessage()), ScriptHistory.MAX_ERROR));
            return new ScriptResult(null, masked, started, elapsed(start));
        } catch (RuntimeException exception) {
            log.error("Script {} failed with {}", invocation.name(), exception.getClass().getName());
            return new ScriptResult(null, new ScriptFailure(Reason.HOST_ERROR, "INTERNAL_ERROR"), started,
                    elapsed(start));
        } finally {
            if (previous.getAuthentication() == null) {
                SecurityContextHolder.clearContext();
            } else {
                SecurityContextHolder.setContext(previous);
            }
            ScriptScope.restore(previousDepth);
        }
    }

    // username null = keep the caller's identity (endpoints with runAs caller). A script never holds
    // administrator rights: administrators are refused as runAs accounts and as callers.
    private SecurityContext contextOf(String username) {
        if (ScriptInvocation.NO_IDENTITY.equals(username)) {
            return SecurityContextHolder.createEmptyContext();
        }
        if (username == null) {
            Authentication caller = SecurityContextHolder.getContext().getAuthentication();
            KanopPrincipal principal = CurrentUser.get().orElseThrow(() ->
                    new ScriptFailure(Reason.RUN_AS_UNAVAILABLE, "No authenticated caller"));
            if (principal.admin()) {
                throw new ScriptFailure(Reason.RUN_AS_UNAVAILABLE, "The caller is an administrator");
            }
            SecurityContext context = SecurityContextHolder.createEmptyContext();
            context.setAuthentication(caller);
            return context;
        }
        User user = userRepository.findByUsername(username).filter(User::isEnabled).filter(found -> !found.isAdmin())
                .orElseThrow(() -> new ScriptFailure(Reason.RUN_AS_UNAVAILABLE,
                        "runAs user " + username + " does not exist, is disabled or is an administrator"));
        return RunAs.contextOf(KanopPrincipal.external(user));
    }

    private static long elapsed(long start) {
        return Duration.ofNanos(System.nanoTime() - start).toMillis();
    }
}
