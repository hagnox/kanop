// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import static org.assertj.core.api.Assertions.assertThat;

import io.cucumber.java.After;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import java.util.Arrays;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.tbounsiar.kanop.api.model.ProjectApp;
import org.tbounsiar.kanop.api.repository.ProjectAppRepository;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.service.ProjectApps;
import org.tbounsiar.kanop.support.TestApp;

/** Apps switched on in a project without the API (and without their hooks), and checks on the shared answer. */
@RequiredArgsConstructor
public class AppSteps {

    private final ProjectRepository projectRepository;
    private final ProjectAppRepository projectAppRepository;
    private final ProjectApps projectApps;
    private final TestApp testApp;

    @After
    public void resetTestApp() {
        testApp.reset();
    }

    @Given("the app {string} is enabled in the project {string}")
    public void enabled(String appId, String pkey) {
        Long projectId = projectId(pkey);
        ProjectApp row = projectAppRepository.findByProjectIdAndAppId(projectId, appId).orElseGet(() -> {
            ProjectApp created = new ProjectApp();
            created.setProject(projectRepository.getReferenceById(projectId));
            created.setAppId(appId);
            return created;
        });
        row.setEnabled(true);
        projectAppRepository.save(row);
    }

    @Given("the app {string} is disabled in the project {string}")
    public void disabled(String appId, String pkey) {
        projectAppRepository.findByProjectIdAndAppId(projectId(pkey), appId).ifPresent(row -> {
            row.setEnabled(false);
            projectAppRepository.save(row);
        });
    }

    @Then("the app {string} is active in the project {string}")
    public void active(String appId, String pkey) {
        assertThat(projectApps.isActive(projectId(pkey), appId)).isTrue();
    }

    @Then("the app {string} is not active in the project {string}")
    public void notActive(String appId, String pkey) {
        assertThat(projectApps.isActive(projectId(pkey), appId)).isFalse();
    }

    @Then("the hooks of the test app in the project {string} ran {string}")
    public void hooksRan(String pkey, String calls) {
        List<String> expected = calls.isEmpty() ? List.of() : Arrays.stream(calls.split(",")).map(String::strip).toList();
        assertThat(testApp.calls(projectId(pkey))).isEqualTo(expected);
    }

    private Long projectId(String pkey) {
        return projectRepository.findByPkey(pkey).orElseThrow().getId();
    }
}
