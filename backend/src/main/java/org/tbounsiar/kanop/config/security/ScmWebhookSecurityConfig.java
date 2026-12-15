// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config.security;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;
import org.tbounsiar.kanop.api.service.ScmConnectionService;

// Forge webhooks carry no Kanop identity: the chain lets them through and ScmWebhookService
// verifies the forge signature before anything else.
@Configuration
public class ScmWebhookSecurityConfig {

    @Bean
    @Order(3)
    SecurityFilterChain scmWebhookFilterChain(HttpSecurity http, ContentSecurityPolicy contentSecurityPolicy)
            throws Exception {
        return SignedRequestChains.build(http, request -> request.getRequestURI()
                .substring(request.getContextPath().length()).startsWith(ScmConnectionService.WEBHOOK_PATH), contentSecurityPolicy);
    }
}
