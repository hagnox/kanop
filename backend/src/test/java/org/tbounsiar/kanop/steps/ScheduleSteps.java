// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import io.cucumber.java.After;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import lombok.RequiredArgsConstructor;
import org.tbounsiar.kanop.api.model.ScriptKind;
import org.tbounsiar.kanop.api.model.ScriptRun;
import org.tbounsiar.kanop.api.repository.ScriptRunRepository;
import org.tbounsiar.kanop.scripting.schedule.ScriptScheduler;
import org.tbounsiar.kanop.scripting.schedule.ScriptScheduler.Outcome;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

@RequiredArgsConstructor
public class ScheduleSteps {

    private final ScriptScheduler scheduler;
    private final ScriptRunRepository runs;

    private Outcome outcome;
    private CompletableFuture<Outcome> background;

    @After
    public void awaitBackground() throws Exception {
        if (background != null) {
            background.get(30, TimeUnit.SECONDS);
            background = null;
        }
    }

    @When("the schedule {string} is run")
    public void run(String name) {
        outcome = scheduler.runSchedule(name);
    }

    @When("the schedule {string} is started in the background")
    public void runInBackground(String name) {
        background = CompletableFuture.supplyAsync(() -> scheduler.runSchedule(name));
        ScriptingSteps.await(() -> scheduler.isRunning(name) ? Boolean.TRUE : null, name + " running");
    }

    @When("the background run of the schedule ends")
    public void backgroundEnds() throws Exception {
        assertEquals(Outcome.RAN, background.get(30, TimeUnit.SECONDS));
        background = null;
    }

    @Then("the schedule run outcome is {word}")
    public void outcome(String expected) {
        assertEquals(Outcome.valueOf(expected), outcome);
    }

    @Then("the schedule {string} runs on its own")
    public void runsOnItsOwn(String name) {
        ScriptingSteps.await(() -> runs.findByKindAndNameOrderById(ScriptKind.SCHEDULE, name).stream()
                .filter(run -> "cron".equals(run.getTriggerEvent())).findFirst().orElse(null), name + " fired");
    }

    @Then("the schedule {string} does not run on its own for {int} seconds")
    public void quiet(String name, int seconds) throws InterruptedException {
        // A firing that started before the reload may still finish.
        Thread.sleep(1500);
        int before = runs.findByKindAndNameOrderById(ScriptKind.SCHEDULE, name).size();
        Thread.sleep(seconds * 1000L);
        assertEquals(before, runs.findByKindAndNameOrderById(ScriptKind.SCHEDULE, name).size());
    }

    @Then("the last run of the schedule {string} ran as {string} with the trigger {string}")
    public void lastRun(String name, String runAs, String trigger) {
        var found = runs.findByKindAndNameOrderById(ScriptKind.SCHEDULE, name);
        assertTrue(!found.isEmpty(), "no run of " + name);
        ScriptRun run = found.getLast();
        assertEquals(runAs, run.getRunAs());
        assertEquals(trigger, run.getTriggerEvent());
    }
}
