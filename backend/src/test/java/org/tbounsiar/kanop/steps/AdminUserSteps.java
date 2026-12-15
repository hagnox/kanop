// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import io.cucumber.java.After;
import io.cucumber.java.en.Given;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.test.util.AopTestUtils;
import org.springframework.test.util.ReflectionTestUtils;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.api.service.AuthService;
import org.tbounsiar.kanop.auth.internal.LoginAccounts;
import org.tbounsiar.kanop.config.KanopProperties;
import org.tbounsiar.kanop.context.Context;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@RequiredArgsConstructor
public class AdminUserSteps {

    private final Context context;
    private final AuthService authService;
    private final UserRepository userRepository;
    private final LoginAccounts loginAccounts;

    private KanopProperties savedProperties;

    @After
    public void restoreRegistration() {
        if (savedProperties != null) {
            ReflectionTestUtils.setField((Object) AopTestUtils.getUltimateTargetObject(authService), "properties",
                    savedProperties);
            savedProperties = null;
        }
    }

    @Given("self-registration is disabled")
    public void registrationDisabled() {
        Object target = AopTestUtils.getUltimateTargetObject(authService);
        savedProperties = (KanopProperties) ReflectionTestUtils.getField(target, "properties");
        KanopProperties.Auth auth = savedProperties.auth();
        KanopProperties.Auth closed = new KanopProperties.Auth(false, auth.lockout(), auth.passwordReset(),
                auth.emailVerification(), auth.sso(), auth.token(), auth.pat(), auth.clients());
        ReflectionTestUtils.setField(target, "properties", new KanopProperties(closed, savedProperties.admin(),
                savedProperties.publicUrl(), savedProperties.requireHttps(), savedProperties.basePath(), savedProperties.reports(),
                savedProperties.mail(), savedProperties.scripting(), savedProperties.scm(), savedProperties.push(),
                savedProperties.images()));
    }

    // Sent outside the scenario's client state, so the session or token under test is left untouched.
    @Given("the administrator {string} sets the user {string} enabled to {word}")
    public void setEnabled(String administrator, String username, String enabled) throws Exception {
        Long id = userRepository.findByUsername(username).orElseThrow().getId();
        context.getMockMvc().perform(put("/api/v1/admin/users/" + id + "/enabled")
                        .with(user(loginAccounts.loadUserByUsername(administrator)))
                        .with(csrf().asHeader())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"enabled\": " + Boolean.parseBoolean(enabled) + "}"))
                .andExpect(status().isOk());
    }

    @Given("the administrator {string} sets the administrator right of {string} to {word}")
    public void setAdmin(String administrator, String username, String admin) throws Exception {
        Long id = userRepository.findByUsername(username).orElseThrow().getId();
        context.getMockMvc().perform(put("/api/v1/admin/users/" + id + "/admin")
                        .with(user(loginAccounts.loadUserByUsername(administrator)))
                        .with(csrf().asHeader())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"admin\": " + Boolean.parseBoolean(admin) + "}"))
                .andExpect(status().isOk());
    }

    @Given("the administrator {string} sets the password of {string} to {string}")
    public void setPassword(String administrator, String username, String password) throws Exception {
        Long id = userRepository.findByUsername(username).orElseThrow().getId();
        context.getMockMvc().perform(put("/api/v1/admin/users/" + id + "/password")
                        .with(user(loginAccounts.loadUserByUsername(administrator)))
                        .with(csrf().asHeader())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"password\": \"" + password + "\"}"))
                .andExpect(status().isNoContent());
    }
}
