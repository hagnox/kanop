// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import io.cucumber.java.After;
import io.cucumber.java.en.Given;
import java.time.Instant;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.support.StaticListableBeanFactory;
import org.springframework.test.util.AopTestUtils;
import org.springframework.test.util.ReflectionTestUtils;
import org.tbounsiar.kanop.api.model.ScriptJob;
import org.tbounsiar.kanop.api.model.ScriptJobStatus;
import org.tbounsiar.kanop.api.repository.ScriptJobRepository;
import org.tbounsiar.kanop.scripting.admin.ScriptAdminAccess;
import org.tbounsiar.kanop.scripting.admin.ScriptAdminService;

@RequiredArgsConstructor
public class ScriptAdminSteps {

    private static final String PROVIDER_FIELD = "service";

    private final ScriptAdminAccess access;
    private final ScriptJobRepository jobs;
    private Object enabledProvider;

    @Given("the hook job {string} exists with the status {word}")
    public void jobExists(String hook, String status) {
        ScriptJob job = new ScriptJob();
        job.setHookName(hook);
        job.setEvent("story.stateChanged");
        job.setPayload("{}");
        job.setStatus(ScriptJobStatus.valueOf(status));
        job.setAttempts(1);
        job.setNextAttemptAt(Instant.now());
        jobs.save(job);
    }

    // The suite runs with scripting enabled: the access bean behind the REST controller and the MCP tools
    // is given an empty provider, as it is wired when the scripting beans are absent, and restored after
    // the scenario. Its proxy keeps the method security.
    @Given("scripting is disabled")
    public void scriptingDisabled() {
        ScriptAdminAccess target = AopTestUtils.getUltimateTargetObject(access);
        enabledProvider = ReflectionTestUtils.getField(target, PROVIDER_FIELD);
        ReflectionTestUtils.setField(target, PROVIDER_FIELD,
                new StaticListableBeanFactory().getBeanProvider(ScriptAdminService.class));
    }

    @After
    public void restoreScripting() {
        if (enabledProvider != null) {
            ScriptAdminAccess target = AopTestUtils.getUltimateTargetObject(access);
            ReflectionTestUtils.setField(target, PROVIDER_FIELD, enabledProvider);
        }
    }
}
