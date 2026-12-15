// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import io.cucumber.java.After;
import io.cucumber.java.en.Given;
import lombok.RequiredArgsConstructor;
import org.springframework.test.util.AopTestUtils;
import org.springframework.test.util.ReflectionTestUtils;
import org.tbounsiar.kanop.api.service.ProjectService;
import org.tbounsiar.kanop.config.ProjectsProperties;

@RequiredArgsConstructor
public class ProjectCreationSteps {

    private final ProjectService projectService;

    private ProjectsProperties savedProperties;

    @After
    public void restoreProjectCreation() {
        if (savedProperties != null) {
            ReflectionTestUtils.setField(target(), "properties", savedProperties);
            savedProperties = null;
        }
    }

    @Given("project creation is disabled")
    public void projectCreationDisabled() {
        savedProperties = (ProjectsProperties) ReflectionTestUtils.getField(target(), "properties");
        ReflectionTestUtils.setField(target(), "properties", new ProjectsProperties(false));
    }

    private Object target() {
        return AopTestUtils.getUltimateTargetObject(projectService);
    }
}
