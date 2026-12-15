// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import static org.assertj.core.api.Assertions.assertThat;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.classic.spi.IThrowableProxy;
import ch.qos.logback.core.read.ListAppender;
import com.jayway.jsonpath.JsonPath;
import io.cucumber.java.After;
import io.cucumber.java.Before;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import lombok.RequiredArgsConstructor;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.tbounsiar.kanop.api.dto.AssistantSettingsDto;
import org.tbounsiar.kanop.api.dto.AssistantSettingsRequest;
import org.tbounsiar.kanop.api.model.AssistantProvider;
import org.tbounsiar.kanop.api.model.AssistantUsagePeriod;
import org.tbounsiar.kanop.api.model.AssistantUsageUnit;
import org.tbounsiar.kanop.api.service.AssistantSettingsService;
import org.tbounsiar.kanop.context.Context;
import org.tbounsiar.kanop.support.ForgeStub;

/**
 * The model provider is the local ForgeStub server; every log event of an @assistant scenario is kept, with the
 * Kanop loggers at DEBUG.
 */
@RequiredArgsConstructor
public class AssistantSteps {

    private final ForgeStub providerStub;
    private final JdbcTemplate jdbc;
    private final AssistantSettingsService settings;
    private final Clock clock;
    private final Context context;
    private ListAppender<ILoggingEvent> log;
    private Level kanopLevel;

    @Before("@assistant")
    public void captureLogs() {
        providerStub.reset();
        log = new ListAppender<>();
        log.start();
        root().addAppender(log);
        kanopLevel = kanop().getLevel();
        kanop().setLevel(Level.DEBUG);
    }

    @After("@assistant")
    public void releaseLogs() {
        if (log != null) {
            root().detachAppender(log);
            kanop().setLevel(kanopLevel);
            log.stop();
            log = null;
        }
    }

    @Given("the model provider answers {int} to {word} {string} with")
    public void answer(int status, String method, String path, String body) {
        providerStub.answer(method, path, status, body);
    }

    @Given("the assistant has used {long} units")
    public void used(long amount) {
        jdbc.update("update assistant_settings set usage_count = usage_count + ?", amount);
    }

    @When("two administrators save the first assistant settings at the same time")
    public void concurrentFirstSave() throws Exception {
        CountDownLatch start = new CountDownLatch(1);
        List<Callable<AssistantSettingsDto>> saves = List.of("llama-a", "llama-b").stream()
                .map(model -> (Callable<AssistantSettingsDto>) () -> {
                    SecurityContextHolder.getContext().setAuthentication(
                            new TestingAuthenticationToken("root", null, "ROLE_ADMIN"));
                    try {
                        start.await();
                        return settings.update(new AssistantSettingsRequest(AssistantProvider.OLLAMA,
                                "http://127.0.0.1:11434", model, null, false, null, List.of(), null,
                                AssistantUsageUnit.REQUESTS, AssistantUsagePeriod.MONTH));
                    } finally {
                        SecurityContextHolder.clearContext();
                    }
                }).toList();
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            List<Future<AssistantSettingsDto>> results = saves.stream().map(pool::submit).toList();
            start.countDown();
            for (Future<AssistantSettingsDto> result : results) {
                result.get(30, TimeUnit.SECONDS);
            }
        } finally {
            pool.shutdownNow();
        }
    }

    @Then("there is one assistant settings row")
    public void oneRow() {
        assertThat(jdbc.queryForObject("select count(*) from assistant_settings", Long.class)).isEqualTo(1L);
    }

    @Then("the model provider received {int} request(s)")
    public void received(int count) {
        assertThat(providerStub.received()).hasSize(count);
    }

    @Then("the model provider received the header {string} with value {string}")
    public void header(String name, String value) {
        assertThat(providerStub.lastHeader(name)).isEqualTo(value);
    }

    @Then("the stored assistant API key is encrypted and differs from {string}")
    public void storedEncrypted(String key) {
        String stored = jdbc.queryForObject("select api_key_enc from assistant_settings", String.class);
        assertThat(stored).startsWith("v1:").doesNotContain(key);
    }

    @Then("the usage period of the response runs from {string} to {string} in the server zone")
    public void usagePeriod(String from, String to) throws Exception {
        String body = context.getResult().andReturn().getResponse().getContentAsString();
        assertThat(Instant.parse(JsonPath.read(body, "$.usage.periodStart")))
                .isEqualTo(LocalDate.parse(from).atStartOfDay(clock.getZone()).toInstant());
        assertThat(Instant.parse(JsonPath.read(body, "$.usage.resetsAt")))
                .isEqualTo(LocalDate.parse(to).atStartOfDay(clock.getZone()).toInstant());
    }

    @Then("no log event contains {string}")
    public void noLog(String text) {
        for (ILoggingEvent event : List.copyOf(log.list)) {
            assertThat(event.getFormattedMessage()).doesNotContain(text);
            for (IThrowableProxy cause = event.getThrowableProxy(); cause != null; cause = cause.getCause()) {
                assertThat(String.valueOf(cause.getMessage())).doesNotContain(text);
            }
        }
    }

    // Debug lines too, so a key logged at any level is caught.
    private static Logger kanop() {
        return (Logger) LoggerFactory.getLogger("org.tbounsiar.kanop");
    }

    private static Logger root() {
        return (Logger) LoggerFactory.getLogger(org.slf4j.Logger.ROOT_LOGGER_NAME);
    }
}
