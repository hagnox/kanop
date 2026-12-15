// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth.saml2;

import java.util.List;
import org.springframework.core.convert.converter.Converter;
import org.springframework.security.saml2.provider.service.authentication.OpenSaml5AuthenticationProvider;
import org.springframework.security.saml2.provider.service.authentication.OpenSaml5AuthenticationProvider.ResponseToken;
import org.springframework.security.saml2.provider.service.authentication.Saml2AuthenticatedPrincipal;
import org.springframework.security.saml2.provider.service.authentication.Saml2Authentication;
import org.springframework.security.saml2.provider.service.registration.RelyingPartyRegistration;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.auth.KanopPrincipal;
import org.tbounsiar.kanop.auth.external.ExternalIdentity;
import org.tbounsiar.kanop.auth.external.SsoAuthenticator;

@Component
public class KanopSaml2ResponseConverter implements Converter<ResponseToken, Saml2Authentication> {

    private static final List<String> USERNAME = List.of("username", "uid", "preferred_username");
    private static final List<String> EMAIL = List.of("email", "mail", "urn:oid:0.9.2342.19200300.100.1.3");
    private static final List<String> FIRST_NAME = List.of("firstName", "givenName", "urn:oid:2.5.4.42");
    private static final List<String> LAST_NAME = List.of("lastName", "sn", "surname", "urn:oid:2.5.4.4");

    private final Converter<ResponseToken, Saml2Authentication> defaultConverter =
            OpenSaml5AuthenticationProvider.createDefaultResponseAuthenticationConverter();
    private final SsoAuthenticator authenticator;

    public KanopSaml2ResponseConverter(SsoAuthenticator authenticator) {
        this.authenticator = authenticator;
    }

    @Override
    public Saml2Authentication convert(ResponseToken responseToken) {
        Saml2Authentication authentication = defaultConverter.convert(responseToken);
        RelyingPartyRegistration registration = responseToken.getToken().getRelyingPartyRegistration();
        return authenticate((Saml2AuthenticatedPrincipal) authentication.getPrincipal(),
                registration.getRegistrationId(), registration.getAssertingPartyMetadata().getEntityId(),
                authentication.getSaml2Response());
    }

    public Saml2Authentication authenticate(Saml2AuthenticatedPrincipal assertion, String registrationId,
                                            String issuer, String saml2Response) {
        ExternalIdentity identity = new ExternalIdentity(registrationId, issuer, assertion.getName(),
                attribute(assertion, USERNAME), attribute(assertion, EMAIL), attribute(assertion, FIRST_NAME),
                attribute(assertion, LAST_NAME));
        KanopPrincipal principal = authenticator.authenticate(identity, assertion.getAttributes());
        return new Saml2Authentication(principal, saml2Response, principal.getAuthorities());
    }

    private static String attribute(Saml2AuthenticatedPrincipal assertion, List<String> names) {
        for (String name : names) {
            Object value = assertion.getFirstAttribute(name);
            if (value != null && !value.toString().isBlank()) {
                return value.toString();
            }
        }
        return null;
    }
}
