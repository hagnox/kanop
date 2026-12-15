// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth.external;

import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.security.oauth2.client.registration.ClientRegistration;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.stereotype.Component;

/**
 * Refuses to start when an OIDC client id or secret still holds a {@code ${VARIABLE}} placeholder. Spring Boot
 * keeps an unresolvable placeholder as literal text, so a variable missing from the environment would only
 * show up as a failed sign-in at the identity provider.
 */
@Component
public class SsoRegistrationCheck implements InitializingBean {

    private static final Pattern PLACEHOLDER = Pattern.compile("\\$\\{([^}:]+)");

    private final ObjectProvider<ClientRegistrationRepository> oidcRegistrations;

    public SsoRegistrationCheck(ObjectProvider<ClientRegistrationRepository> oidcRegistrations) {
        this.oidcRegistrations = oidcRegistrations;
    }

    @Override
    public void afterPropertiesSet() {
        if (!(oidcRegistrations.getIfAvailable() instanceof Iterable<?> registrations)) {
            return;
        }
        for (Object item : registrations) {
            ClientRegistration registration = (ClientRegistration) item;
            check(registration, "client-id", registration.getClientId());
            check(registration, "client-secret", registration.getClientSecret());
        }
    }

    // The message names the variable only, never the value.
    private static void check(ClientRegistration registration, String property, String value) {
        Matcher matcher = PLACEHOLDER.matcher(value == null ? "" : value);
        if (matcher.find()) {
            throw new IllegalStateException("Single sign-on registration '" + registration.getRegistrationId()
                    + "': " + property + " refers to the variable " + matcher.group(1) + ", which is not set");
        }
    }
}
