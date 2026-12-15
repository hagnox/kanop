// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import io.cucumber.java.After;
import io.cucumber.java.Before;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.tbounsiar.kanop.api.model.ScriptJob;
import org.tbounsiar.kanop.api.model.ScriptKind;
import org.tbounsiar.kanop.api.model.ScriptRun;
import org.tbounsiar.kanop.api.repository.ScriptJobRepository;
import org.tbounsiar.kanop.api.repository.ScriptRunRepository;
import org.tbounsiar.kanop.config.KanopProperties;
import org.tbounsiar.kanop.context.Context;
import org.tbounsiar.kanop.scripting.config.ConfigFileStatus;
import org.tbounsiar.kanop.scripting.config.ScriptRegistry;
import org.tbounsiar.kanop.scripting.engine.ScriptEngine;
import org.tbounsiar.kanop.scripting.engine.ScriptLimits;
import org.tbounsiar.kanop.support.StubScriptHttpTransport;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;

@RequiredArgsConstructor
public class ScriptingSteps {

    private static final Duration WAIT = Duration.ofSeconds(30);
    private static final Path ROOT = Path.of("target/test-classes/scripting");
    private static final Path VARIANTS = Path.of("target/test-classes/scripting-variants");
    private static final Pattern CONTROL = Pattern.compile("[\\p{Cc}\\p{Cf}\\u2028\\u2029]");
    private static final List<String> SCRIPT_LOGGERS = List.of("kanop.script", "org.tbounsiar.kanop.scripting");

    private final ScriptRegistry registry;
    private final ScriptJobRepository jobs;
    private final ScriptRunRepository runs;
    private final StubScriptHttpTransport http;
    private final JdbcTemplate jdbc;
    private final Context context;
    private final ScriptEngine engine;
    private final KanopProperties properties;
    private final Map<Path, Optional<String>> replaced = new LinkedHashMap<>();
    private ListAppender<ILoggingEvent> logs;
    private ExecutorService slotHolders;
    private CountDownLatch slotsReleased;

    @Before
    public void clearHttpStub() {
        http.clear();
    }

    @After
    public void releaseResources() throws InterruptedException {
        http.release();
        freeSlots();
        if (logs != null) {
            SCRIPT_LOGGERS.forEach(name -> logger(name).detachAppender(logs));
            logs = null;
        }
    }

    // Restores (or removes, when it did not exist) every file changed by the scenario.
    @After
    public void restoreFiles() throws IOException {
        if (replaced.isEmpty()) {
            return;
        }
        for (Map.Entry<Path, Optional<String>> entry : replaced.entrySet()) {
            if (entry.getValue().isPresent()) {
                Files.writeString(entry.getKey(), entry.getValue().get());
            } else {
                Files.deleteIfExists(entry.getKey());
            }
        }
        replaced.clear();
        registry.reload();
    }

    @When("the scripting file {string} is replaced by the variant {string}")
    public void replaceFile(String file, String variant) throws IOException {
        replaceWithoutReload(file, variant);
        registry.reload();
    }

    @When("the scripting file {string} is replaced by the variant {string} without reloading")
    public void replaceWithoutReload(String file, String variant) throws IOException {
        Path target = ROOT.resolve(file);
        if (!replaced.containsKey(target)) {
            replaced.put(target, Files.exists(target) ? Optional.of(Files.readString(target)) : Optional.empty());
        }
        Files.copy(VARIANTS.resolve(variant), target, StandardCopyOption.REPLACE_EXISTING);
    }

    @When("the scripting file {string} is removed")
    public void removeFile(String file) throws IOException {
        Path target = ROOT.resolve(file);
        if (!replaced.containsKey(target)) {
            replaced.put(target, Optional.of(Files.readString(target)));
        }
        Files.delete(target);
        registry.reload();
    }

    @When("the scripting file {string} is restored")
    public void restoreFile(String file) throws IOException {
        Path target = ROOT.resolve(file);
        Optional<String> original = replaced.remove(target);
        if (original == null) {
            throw new AssertionError(file + " was not replaced");
        }
        if (original.isPresent()) {
            Files.writeString(target, original.get());
        } else {
            Files.deleteIfExists(target);
        }
        registry.reload();
    }

    @Given("the scripting configuration is reloaded")
    public void reload() {
        registry.reload();
    }

    @Then("the scripting file {string} is OK")
    public void fileOk(String file) {
        assertEquals(ConfigFileStatus.Status.OK, status(file).status(), () -> status(file).message());
    }

    @Then("the scripting file {string} is rejected with a message containing {string}")
    public void fileRejected(String file, String message) {
        ConfigFileStatus status = status(file);
        assertEquals(ConfigFileStatus.Status.ERROR, status.status());
        assertTrue(status.message().contains(message), status.message());
    }

    @Then("the hook {string} is active")
    public void hookActive(String name) {
        assertTrue(registry.snapshot().hook(name).isPresent(), name + " is not loaded");
    }

    @Then("the hook {string} is not active")
    public void hookInactive(String name) {
        assertFalse(registry.snapshot().hook(name).isPresent(), name + " is loaded");
    }

    @Then("the job of the hook {string} ends with the status {word}")
    public void jobStatus(String hook, String status) {
        ScriptJob job = await(() -> {
            List<ScriptJob> found = jobs.findByHookNameOrderById(hook);
            return found.isEmpty() || !found.getLast().getStatus().name().equals(status) ? null : found.getLast();
        }, "job of " + hook + " in status " + status);
        assertEquals(status, job.getStatus().name());
    }

    @Then("the job of the hook {string} was attempted {int} time(s)")
    public void jobAttempts(String hook, int attempts) {
        assertEquals(attempts, jobs.findByHookNameOrderById(hook).getLast().getAttempts());
    }

    @Then("the job of the hook {string} failed with an error containing {string}")
    public void jobError(String hook, String text) {
        String error = jobs.findByHookNameOrderById(hook).getLast().getLastError();
        assertTrue(error != null && error.contains(text), String.valueOf(error));
    }

    @Then("the job of the hook {string} error does not contain {string}")
    public void jobErrorWithout(String hook, String text) {
        String error = jobs.findByHookNameOrderById(hook).getLast().getLastError();
        assertFalse(error != null && error.contains(text), String.valueOf(error));
    }

    @Then("{int} job(s) of the hook {string} is/are {word}")
    public void jobsInStatus(int count, String hook, String status) {
        assertEquals(count, jobs.findByHookNameOrderById(hook).stream()
                .filter(job -> job.getStatus().name().equals(status)).count());
    }

    @Then("{int} job(s) of the hook {string} end(s) with the status {word}")
    public void jobsEndInStatus(int count, String hook, String status) {
        await(() -> jobs.findByHookNameOrderById(hook).stream()
                .filter(job -> job.getStatus().name().equals(status)).count() == count ? Boolean.TRUE : null,
                count + " job(s) of " + hook + " in status " + status);
    }

    @Then("the job of the hook {string} error has no control character")
    public void jobErrorClean(String hook) {
        String error = jobs.findByHookNameOrderById(hook).getLast().getLastError();
        assertFalse(CONTROL.matcher(String.valueOf(error)).find(), error);
    }

    @Then("the last run of the hook {string} failed with an error containing {string}")
    public void lastHookRunError(String hook, String text) {
        ScriptRun run = runs.findByKindAndNameOrderById(ScriptKind.HOOK, hook).getLast();
        assertTrue(run.getError() != null && run.getError().contains(text), String.valueOf(run.getError()));
    }

    @Given("the scripting logs are captured")
    public void captureLogs() {
        logs = new ListAppender<>();
        logs.start();
        SCRIPT_LOGGERS.forEach(name -> logger(name).addAppender(logs));
    }

    @Then("the scripting logs contain {string}")
    public void logsContain(String text) {
        assertTrue(logs.list.stream().anyMatch(event -> event.getFormattedMessage().contains(text)),
                () -> logs.list.stream().map(ILoggingEvent::getFormattedMessage).toList().toString());
    }

    @Then("no scripting log line contains a control character")
    public void logsClean() {
        for (ILoggingEvent event : logs.list) {
            assertFalse(CONTROL.matcher(event.getFormattedMessage()).find(), event.getFormattedMessage());
        }
    }

    @Given("the remote system holds the requests to {string}")
    public void holdRequests(String prefix) {
        http.hold(prefix);
    }

    @When("the remote system releases the held requests")
    public void releaseRequests() {
        http.release();
    }

    // Every run slot taken through the public API by an execution that waits for the release.
    @Given("every script run slot is taken")
    public void takeSlots() throws InterruptedException {
        int slots = properties.scripting().limits().maxConcurrentRuns();
        CountDownLatch held = new CountDownLatch(slots);
        slotsReleased = new CountDownLatch(1);
        slotHolders = Executors.newFixedThreadPool(slots);
        ScriptLimits limits = new ScriptLimits(1, Duration.ofMinutes(1));
        for (int i = 0; i < slots; i++) {
            slotHolders.submit(() -> engine.execute("slot-holder", registry.snapshot().sandbox(), limits,
                    text -> text, scriptContext -> {
                        held.countDown();
                        try {
                            return slotsReleased.await(30, TimeUnit.SECONDS);
                        } catch (InterruptedException exception) {
                            Thread.currentThread().interrupt();
                            return false;
                        }
                    }));
        }
        assertTrue(held.await(10, TimeUnit.SECONDS));
    }

    @When("the script run slots are free again")
    public void freeSlots() throws InterruptedException {
        if (slotHolders == null) {
            return;
        }
        slotsReleased.countDown();
        slotHolders.shutdown();
        assertTrue(slotHolders.awaitTermination(10, TimeUnit.SECONDS));
        slotHolders = null;
    }

    @Then("the current thread holds no script identity")
    public void noScriptIdentity() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        assertTrue(authentication == null || !"hookbot".equals(authentication.getName()),
                () -> "leaked identity " + authentication.getName());
    }

    @When("the client drops its credentials")
    public void dropCredentials() {
        context.setAuth(null);
        context.setSession(null);
        context.getHeaders().clear();
    }

    @Then("the remote system received no request for {string}")
    public void noRequestFor(String host) {
        assertTrue(http.receivedFor(host).isEmpty());
    }

    @Then("no job exists for the hook {string}")
    public void noJob(String hook) {
        assertTrue(jobs.findByHookNameOrderById(hook).isEmpty());
    }

    @Then("the {word} {string} has {int} run(s) with the status {word}")
    public void runs(String kind, String name, int count, String status) {
        List<ScriptRun> found = runs.findByKindAndNameOrderById(ScriptKind.valueOf(kind.toUpperCase(Locale.ROOT)), name)
                .stream()
                .filter(run -> run.getStatus().name().equals(status)).toList();
        assertEquals(count, found.size());
    }

    @Then("the story {string} gets a comment containing {string}")
    public void commentAppears(String story, String text) {
        await(() -> comments(story).stream().filter(body -> body.contains(text)).findFirst().orElse(null),
                "comment containing " + text);
    }

    @Then("no comment of the story {string} contains {string}")
    public void noComment(String story, String text) {
        assertTrue(comments(story).stream().noneMatch(body -> body.contains(text)), comments(story).toString());
    }

    @Then("the story {string} has no comment")
    public void storyWithoutComment(String story) {
        assertTrue(comments(story).isEmpty(), comments(story).toString());
    }

    @Then("the remote system received {int} request(s)")
    public void remoteRequests(int count) {
        assertEquals(count, http.received().size());
    }

    @Then("the remote system received the header {string} with the value {string}")
    public void remoteHeader(String name, String value) {
        assertTrue(http.received().stream().anyMatch(request -> value.equals(request.headers().get(name))),
                () -> "headers seen: " + http.received().stream().map(request -> request.headers().keySet()).toList());
    }

    private List<String> comments(String story) {
        return jdbc.queryForList("select c.body from comment c join story s on s.id = c.story_id where s.name = ? "
                + "order by c.id", String.class, story);
    }

    private static Logger logger(String name) {
        return (Logger) LoggerFactory.getLogger(name);
    }

    private ConfigFileStatus status(String file) {
        return registry.snapshot().file(file).orElseThrow(() -> new AssertionError("no status for " + file));
    }

    static <T> T await(Supplier<T> probe, String what) {
        Instant deadline = Instant.now().plus(WAIT);
        while (Instant.now().isBefore(deadline)) {
            T value = probe.get();
            if (value != null) {
                return value;
            }
            try {
                Thread.sleep(100);
            } catch (InterruptedException exception) {
                Thread.currentThread().interrupt();
                break;
            }
        }
        return fail("timed out waiting for " + what);
    }
}
