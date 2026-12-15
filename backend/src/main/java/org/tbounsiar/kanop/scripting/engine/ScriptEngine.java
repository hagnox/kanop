// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.engine;

import java.time.Duration;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.function.Function;
import java.util.function.UnaryOperator;
import lombok.extern.slf4j.Slf4j;
import org.graalvm.polyglot.Context;
import org.graalvm.polyglot.Engine;
import org.graalvm.polyglot.EnvironmentAccess;
import org.graalvm.polyglot.HostAccess;
import org.graalvm.polyglot.PolyglotAccess;
import org.graalvm.polyglot.PolyglotException;
import org.graalvm.polyglot.ResourceLimits;
import org.graalvm.polyglot.Source;
import org.graalvm.polyglot.io.IOAccess;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.common.Permits;
import org.tbounsiar.kanop.config.KanopProperties;
import org.tbounsiar.kanop.scripting.ConditionalOnScripting;
import org.tbounsiar.kanop.scripting.engine.ScriptFailure.Reason;

// One shared GraalJS engine (thread-safe, keeps parsed sources) and one sandboxed context per
// execution, closed afterwards. Contexts are closed by default to the host: only methods annotated
// with HostAccess.Export are reachable, no class lookup, threads, processes, native code,
// environment or other languages. Experimental options are enabled for the size caps only; guest
// code cannot set options.
@Slf4j
@Component
@ConditionalOnScripting
public class ScriptEngine implements DisposableBean {

    public static final String MODULE_MIME = "application/javascript+module";
    private static final String ECMASCRIPT_VERSION = "2025";
    private static final String INTERPRETED = "Interpreted";
    private static final Duration INTERRUPT_GRACE = Duration.ofSeconds(1);
    private static final ThreadLocal<Boolean> HOLDS_SLOT = new ThreadLocal<>();

    private final Engine engine = Engine.newBuilder("js")
            .option("engine.WarnInterpreterOnly", "false")
            .build();
    // Caps on what one allocation can request (kanop.scripting.limits). Experimental GraalJS options,
    // set by the host only: CE has no heap limit per context (that needs isolates), so plain arrays and
    // objects are bounded only by the statement and time limits, and the number of runs at once.
    // max-typed-array-length also caps the byte length of an ArrayBuffer.
    private final String maxStringLength;
    private final String maxTypedArrayLength;
    // One slot per run on this node, whatever started it. A run started from inside a run (a sync
    // hook fired by a script's write) uses the slot of its thread, so nesting never waits on itself.
    private final Permits runPermits;

    private final ScheduledExecutorService watchdog = Executors.newSingleThreadScheduledExecutor(runnable -> {
        Thread thread = new Thread(runnable, "kanop-script-watchdog");
        thread.setDaemon(true);
        return thread;
    });
    // Stopping a context may block up to INTERRUPT_GRACE: each stop gets its own virtual thread so
    // runaway scripts never delay the timeout of another.
    private final ExecutorService stoppers = Executors.newVirtualThreadPerTaskExecutor();

    public ScriptEngine(KanopProperties properties) {
        KanopProperties.Scripting.Limits limits = properties.scripting().limits();
        this.maxStringLength = String.valueOf(limits.maxStringLength());
        this.maxTypedArrayLength = String.valueOf(limits.maxTypedArrayLength());
        this.runPermits = new Permits(limits.maxConcurrentRuns(), limits.runWait());
    }

    public String version() {
        return engine.getVersion() + " (" + engine.getImplementationName() + ")";
    }

    // False on the fallback runtime of a stock JDK (no JIT compilation of guest code).
    public boolean optimized() {
        return !INTERPRETED.equals(engine.getImplementationName());
    }

    // Runs body in a fresh context limited by statements and wall-clock time, holding a run slot.
    // ScriptFailure BUSY when no slot frees up within kanop.scripting.limits.run-wait.
    public <T> T execute(String name, ScriptSandbox sandbox, ScriptLimits limits, UnaryOperator<String> mask,
                         Function<Context, T> body) {
        if (Boolean.TRUE.equals(HOLDS_SLOT.get())) {
            return executeInSlot(name, sandbox, limits, mask, body);
        }
        return runPermits.run(() -> {
            HOLDS_SLOT.set(true);
            try {
                return executeInSlot(name, sandbox, limits, mask, body);
            } finally {
                HOLDS_SLOT.remove();
            }
        }, () -> new ScriptFailure(Reason.BUSY, "Too many scripts are running"));
    }

    private <T> T executeInSlot(String name, ScriptSandbox sandbox, ScriptLimits limits, UnaryOperator<String> mask,
                                Function<Context, T> body) {
        Context context = builder(name, sandbox.io(), mask)
                .resourceLimits(ResourceLimits.newBuilder().statementLimit(limits.statements(), null).build())
                .allowExperimentalOptions(true)
                .option("js.string-length-limit", maxStringLength)
                .option("js.max-typed-array-length", maxTypedArrayLength)
                .build();
        ScheduledFuture<?> timer = watchdog.schedule(() -> stoppers.execute(() -> stop(context)),
                limits.timeout().toMillis(), TimeUnit.MILLISECONDS);
        sandbox.clearDenied();
        try {
            return body.apply(context);
        } catch (PolyglotException exception) {
            if (sandbox.clearDenied()) {
                throw new ScriptFailure(Reason.SANDBOX_DENIED, "File access outside the scripts folder denied");
            }
            throw translate(exception);
        } finally {
            sandbox.clearDenied();
            timer.cancel(false);
            closeQuietly(context);
        }
    }

    // Unlimited context without file access, for trusted embedded code (the transpiler) and parse checks.
    public <T> T withTrustedContext(Function<Context, T> body) {
        try (Context context = builder("kanop", IOAccess.NONE, UnaryOperator.identity()).build()) {
            return body.apply(context);
        }
    }

    public void checkSyntax(Source source) {
        withTrustedContext(context -> context.parse(source));
    }

    private Context.Builder builder(String name, IOAccess io, UnaryOperator<String> mask) {
        ScriptLogStream log = new ScriptLogStream(name, mask);
        return Context.newBuilder("js")
                .engine(engine)
                .allowHostAccess(HostAccess.EXPLICIT)
                .allowHostClassLookup(className -> false)
                .allowHostClassLoading(false)
                .allowIO(io)
                .allowCreateThread(false)
                .allowCreateProcess(false)
                .allowNativeAccess(false)
                .allowEnvironmentAccess(EnvironmentAccess.NONE)
                .allowPolyglotAccess(PolyglotAccess.NONE)
                .out(log)
                .err(log)
                .option("js.ecmascript-version", ECMASCRIPT_VERSION)
                .option("js.esm-eval-returns-exports", "true")
                .option("js.load", "false")
                .option("js.print", "false")
                .option("js.graal-builtin", "false");
    }

    private void stop(Context context) {
        try {
            context.interrupt(INTERRUPT_GRACE);
        } catch (TimeoutException exception) {
            context.close(true);
        } catch (RuntimeException exception) {
            log.debug("Script context already closed");
        }
    }

    private static void closeQuietly(Context context) {
        try {
            context.close(true);
        } catch (RuntimeException exception) {
            log.debug("Script context close failed: {}", exception.getClass().getSimpleName());
        }
    }

    static ScriptFailure translate(PolyglotException exception) {
        if (exception.isResourceExhausted()) {
            return new ScriptFailure(Reason.STATEMENT_LIMIT, "Statement limit exceeded");
        }
        if (exception.isInterrupted() || exception.isCancelled()) {
            return new ScriptFailure(Reason.TIMEOUT, "Time limit exceeded");
        }
        if (exception.isHostException()) {
            Throwable host = exception.asHostException();
            if (host instanceof ScriptFailure failure) {
                return failure;
            }
            return new ScriptFailure(Reason.HOST_ERROR, HostErrors.describe(host));
        }
        return new ScriptFailure(Reason.SCRIPT_ERROR, String.valueOf(exception.getMessage()));
    }

    @Override
    public void destroy() {
        watchdog.shutdownNow();
        stoppers.shutdownNow();
        engine.close(true);
    }
}
