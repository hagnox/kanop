// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.endpoint;

import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;
import org.tbounsiar.kanop.scripting.ConditionalOnScripting;

// Authentication is per endpoint file: kanop calls arrive through the application chain,
// hmac and bearer-secret calls through EndpointSecurityConfig; the service checks the rest.
@RestController
@ConditionalOnScripting
@RequiredArgsConstructor
public class ScriptEndpointController {

    private final ScriptEndpointService service;

    @AccessLevel(TokenLevel.WRITE)
    @RequestMapping("/api/v1/ext/**")
    public ResponseEntity<?> call(HttpServletRequest request) {
        return service.handle(request);
    }
}
