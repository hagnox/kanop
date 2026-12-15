// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.context;

import io.cucumber.spring.ScenarioScope;
import jakarta.servlet.http.Cookie;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import lombok.Getter;
import lombok.Setter;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers;
import org.springframework.stereotype.Component;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

@Component
@ScenarioScope
@Getter
@Setter
public class Context {

    // Replaced by scenarios that call a controller outside the application context.
    private MockMvc mockMvc;
    private final Map<String, String> headers = new LinkedHashMap<>();
    private final List<Cookie> cookies = new ArrayList<>();
    private final Map<String, String> parameters = new LinkedHashMap<>();
    private RequestPostProcessor auth;
    private MockHttpSession session;
    private boolean csrfEnabled = true;
    // The address the server sees, as resolved from trusted proxies behind a reverse proxy; null = MockMvc's default.
    private String remoteAddress;
    private ResultActions result;

    public Context(WebApplicationContext webApplicationContext) {
        this.mockMvc = MockMvcBuilders
                .webAppContextSetup(webApplicationContext)
                .apply(SecurityMockMvcConfigurers.springSecurity())
                .build();
    }
}
