// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth.external;

import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.security.oauth2.client.registration.ClientRegistration;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.saml2.provider.service.registration.RelyingPartyRegistration;
import org.springframework.security.saml2.provider.service.registration.RelyingPartyRegistrationRepository;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.SsoProviderDto;
import org.tbounsiar.kanop.config.KanopProperties;

@Component
@RequiredArgsConstructor
public class SsoProviders {

    private final ObjectProvider<ClientRegistrationRepository> oidcRegistrations;
    private final ObjectProvider<RelyingPartyRegistrationRepository> saml2Registrations;
    private final KanopProperties properties;

    public List<SsoProviderDto> oidc() {
        List<SsoProviderDto> providers = new ArrayList<>();
        if (oidcRegistrations.getIfAvailable() instanceof Iterable<?> registrations) {
            for (Object registration : registrations) {
                String id = ((ClientRegistration) registration).getRegistrationId();
                providers.add(new SsoProviderDto(id, displayName(id), "/oauth2/authorization/" + id));
            }
        }
        return providers;
    }

    public List<SsoProviderDto> saml2() {
        List<SsoProviderDto> providers = new ArrayList<>();
        if (saml2Registrations.getIfAvailable() instanceof Iterable<?> registrations) {
            for (Object registration : registrations) {
                String id = ((RelyingPartyRegistration) registration).getRegistrationId();
                providers.add(new SsoProviderDto(id, displayName(id), "/saml2/authenticate/" + id));
            }
        }
        return providers;
    }

    public SsoProviderDto find(String registrationId) {
        return Stream.concat(oidc().stream(), saml2().stream())
                .filter(provider -> provider.id().equals(registrationId))
                .findFirst()
                .orElse(null);
    }

    private String displayName(String id) {
        String name = properties.auth().sso().names().get(id);
        return name == null || name.isBlank() ? id : name;
    }
}
