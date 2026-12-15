// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import static org.assertj.core.api.Assertions.assertThat;

import io.cucumber.java.After;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import lombok.RequiredArgsConstructor;
import org.springframework.test.util.AopTestUtils;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.context.WebApplicationContext;
import org.tbounsiar.kanop.api.service.AuthService;
import org.tbounsiar.kanop.config.DocsProperties;
import org.tbounsiar.kanop.config.KanopProperties;
import org.tbounsiar.kanop.config.security.ContentSecurityPolicy;
import org.tbounsiar.kanop.config.security.DrawioOrigin;

/**
 * The draw.io setting, checked on the shipped configuration started by {@link SsoRegistrationSteps} (startup
 * refusal, content security policy) and, for the public configuration, on the running application.
 */
@RequiredArgsConstructor
public class DrawioConfigSteps {

    private final SsoRegistrationSteps startup;
    private final WebApplicationContext webApplicationContext;

    private DrawioOrigin saved;

    @After
    public void restore() {
        if (saved != null) {
            ReflectionTestUtils.setField(authService(), "drawio", saved);
            saved = null;
        }
    }

    @Given("the draw.io editor of the running application is at {string}")
    public void configure(String url) {
        Object authService = authService();
        if (saved == null) {
            saved = (DrawioOrigin) ReflectionTestUtils.getField(authService, "drawio");
        }
        DrawioOrigin drawio = new DrawioOrigin(new DocsProperties(null, new DocsProperties.Drawio(url)),
                webApplicationContext.getBean(KanopProperties.class));
        ReflectionTestUtils.setField(authService, "drawio", drawio);
    }

    @Then("the content security policy of Kanop is {string}")
    public void policy(String expected) {
        startup.started(context -> assertThat(context.getBean(ContentSecurityPolicy.class).application())
                .isEqualTo(expected));
    }

    @Then("the draw.io origin of Kanop is {string}")
    public void origin(String expected) {
        startup.started(context -> assertThat(context.getBean(DrawioOrigin.class).origin()).isEqualTo(expected));
    }

    private Object authService() {
        return AopTestUtils.getUltimateTargetObject(webApplicationContext.getBean(AuthService.class));
    }
}
