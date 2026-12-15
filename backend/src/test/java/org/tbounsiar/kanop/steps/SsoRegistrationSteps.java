// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import static org.assertj.core.api.Assertions.assertThat;

import io.cucumber.datatable.DataTable;
import io.cucumber.java.After;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.cert.CertificateEncodingException;
import java.security.cert.CertificateException;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.util.Base64;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.security.oauth2.client.autoconfigure.OAuth2ClientAutoConfiguration;
import org.springframework.boot.security.saml2.autoconfigure.Saml2RelyingPartyAutoConfiguration;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.assertj.AssertableWebApplicationContext;
import org.springframework.boot.test.context.runner.ContextConsumer;
import org.springframework.boot.test.context.runner.WebApplicationContextRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.core.env.MutablePropertySources;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.core.env.SystemEnvironmentPropertySource;
import org.springframework.core.io.ClassPathResource;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.oauth2.client.registration.ClientRegistration;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.client.web.DefaultOAuth2AuthorizationRequestResolver;
import org.springframework.security.oauth2.core.endpoint.OAuth2AuthorizationRequest;
import org.springframework.security.saml2.core.Saml2X509Credential;
import org.springframework.security.web.DefaultSecurityFilterChain;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.util.matcher.AnyRequestMatcher;
import org.springframework.security.saml2.provider.service.registration.AssertingPartyMetadata;
import org.springframework.security.saml2.provider.service.registration.RelyingPartyRegistration;
import org.springframework.security.saml2.provider.service.registration.RelyingPartyRegistrationRepository;
import org.springframework.security.saml2.provider.service.web.DefaultRelyingPartyRegistrationResolver;
import org.tbounsiar.kanop.api.dto.SsoProviderDto;
import org.tbounsiar.kanop.auth.external.SsoProviders;
import org.tbounsiar.kanop.auth.external.SsoRegistrationCheck;
import org.tbounsiar.kanop.config.DocsProperties;
import org.tbounsiar.kanop.config.KanopProperties;
import org.tbounsiar.kanop.config.security.ContentSecurityPolicy;
import org.tbounsiar.kanop.config.security.DrawioOrigin;
import org.tbounsiar.kanop.support.ForgeStub;

/**
 * Starts the shipped configuration (application.yml and its profile files) with the Spring Boot OIDC and SAML2
 * registration auto-configurations and Kanop's provider list, nothing else: the registrations Kanop gets from
 * an external file or from environment variables, as an administrator supplies them. The draw.io origin check
 * and the content security policy start with it ({@link DrawioConfigSteps}).
 */
@RequiredArgsConstructor
public class SsoRegistrationSteps {

    private static final String TEST_CERTIFICATE = "sso/idp-test.crt";

    private final ForgeStub identityProvider;

    private final Map<String, Object> environment = new LinkedHashMap<>();
    private Path configDir;
    // Each check starts the configuration again: the runner closes its context after every run.
    private WebApplicationContextRunner kanop;

    @After
    public void removeConfiguration() throws IOException {
        if (configDir != null) {
            try (Stream<Path> paths = Files.walk(configDir)) {
                for (Path path : paths.sorted(Comparator.reverseOrder()).toList()) {
                    Files.delete(path);
                }
            }
            configDir = null;
        }
    }

    @Given("the identity provider publishes the OpenID configuration of the issuer {string} with the authorization endpoint {string}")
    public void publishesOpenIdConfiguration(String issuerTemplate, String authorizationTemplate) {
        String issuer = resolve(issuerTemplate);
        String discovery = """
                {"issuer": "%1$s", "authorization_endpoint": "%2$s", "token_endpoint": "%1$s/token",
                 "jwks_uri": "%1$s/keys", "userinfo_endpoint": "%1$s/userinfo",
                 "response_types_supported": ["code"], "subject_types_supported": ["public"],
                 "id_token_signing_alg_values_supported": ["RS256"],
                 "scopes_supported": ["openid", "profile", "email"],
                 "token_endpoint_auth_methods_supported": ["client_secret_basic", "client_secret_post"]}
                """.formatted(issuer, resolve(authorizationTemplate));
        identityProvider.answer("GET", URI.create(issuer).getRawPath() + "/.well-known/openid-configuration", 200,
                discovery);
    }

    @Given("the external configuration file {string} holds")
    public void externalFile(String name, String content) throws IOException {
        Files.writeString(configDir().resolve(name), resolve(content), StandardCharsets.UTF_8);
    }

    @Given("the external configuration file {string} holds the SAML2 metadata of the identity provider {string}")
    public void externalMetadata(String name, String entityId) throws IOException {
        String metadata = """
                <md:EntityDescriptor xmlns:md="urn:oasis:names:tc:SAML:2.0:metadata"
                    xmlns:ds="http://www.w3.org/2000/09/xmldsig#" entityID="%1$s">
                  <md:IDPSSODescriptor protocolSupportEnumeration="urn:oasis:names:tc:SAML:2.0:protocol">
                    <md:KeyDescriptor use="signing">
                      <ds:KeyInfo><ds:X509Data><ds:X509Certificate>%2$s</ds:X509Certificate></ds:X509Data></ds:KeyInfo>
                    </md:KeyDescriptor>
                    <md:SingleSignOnService Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect"
                        Location="%1$s/sso"/>
                  </md:IDPSSODescriptor>
                </md:EntityDescriptor>
                """.formatted(entityId, Base64.getEncoder().encodeToString(encoded(testCertificate())));
        Files.writeString(configDir().resolve(name), metadata, StandardCharsets.UTF_8);
    }

    @Given("the environment variables")
    public void environmentVariables(DataTable variables) {
        variables.asMap().forEach((name, value) -> environment.put(name, resolve(value)));
    }

    @When("Kanop starts with this configuration")
    public void start() {
        Map<String, Object> variables = Map.copyOf(environment);
        kanop = new WebApplicationContextRunner()
                // Only the variables of the scenario: the machine's own KANOP_* or SPRING_* settings stay out.
                .withInitializer(context -> {
                    MutablePropertySources sources = context.getEnvironment().getPropertySources();
                    sources.remove(StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME);
                    sources.addLast(new SystemEnvironmentPropertySource(
                            StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME, variables));
                })
                .withInitializer(new ConfigDataApplicationContextInitializer())
                .withConfiguration(AutoConfigurations.of(OAuth2ClientAutoConfiguration.class,
                        Saml2RelyingPartyAutoConfiguration.class))
                .withUserConfiguration(SsoOnly.class);
    }

    @Then("the login page offers no single sign-on provider")
    public void noProvider() {
        started(context -> {
            assertThat(context).doesNotHaveBean(ClientRegistrationRepository.class);
            assertThat(context).doesNotHaveBean(RelyingPartyRegistrationRepository.class);
            SsoProviders providers = context.getBean(SsoProviders.class);
            assertThat(providers.oidc()).isEmpty();
            assertThat(providers.saml2()).isEmpty();
        });
    }

    @Then("the login page offers the providers")
    public void offersProviders(DataTable expected) {
        List<List<String>> rows = expected.asMaps().stream()
                .map(row -> List.of(row.get("protocol"), row.get("id"), row.get("name"), row.get("loginUrl")))
                .toList();
        started(context -> {
            SsoProviders providers = context.getBean(SsoProviders.class);
            List<List<String>> offered = Stream.concat(
                            providers.oidc().stream().map(provider -> row("OIDC", provider)),
                            providers.saml2().stream().map(provider -> row("SAML2", provider)))
                    .toList();
            assertThat(offered).containsExactlyInAnyOrderElementsOf(rows);
        });
    }

    @Then("the OIDC provider {string} uses the client id {string} and the client secret {string}")
    public void oidcClient(String registrationId, String clientId, String clientSecret) {
        started(context -> {
            ClientRegistration registration = context.getBean(ClientRegistrationRepository.class)
                    .findByRegistrationId(registrationId);
            assertThat(registration.getClientId()).isEqualTo(clientId);
            assertThat(registration.getClientSecret()).isEqualTo(clientSecret);
        });
    }

    @Then("signing in with {string} on {string} goes to {string} with the redirect URI {string}")
    public void oidcRedirect(String registrationId, String publicUrl, String authorizationEndpoint,
                             String redirectUri) {
        String endpoint = resolve(authorizationEndpoint);
        started(context -> {
            DefaultOAuth2AuthorizationRequestResolver resolver = new DefaultOAuth2AuthorizationRequestResolver(
                    context.getBean(ClientRegistrationRepository.class), "/oauth2/authorization");
            OAuth2AuthorizationRequest request = resolver.resolve(
                    requestOn(publicUrl, "/oauth2/authorization/" + registrationId));
            assertThat(request).as("authorization request of " + registrationId).isNotNull();
            assertThat(request.getAuthorizationUri()).isEqualTo(endpoint);
            assertThat(request.getRedirectUri()).isEqualTo(redirectUri);
        });
    }

    @Then("the SAML2 provider {string} seen on {string} has the entity id {string} and the assertion consumer service {string}")
    public void saml2Endpoints(String registrationId, String publicUrl, String entityId, String consumerService) {
        started(context -> {
            RelyingPartyRegistration registration = new DefaultRelyingPartyRegistrationResolver(
                    context.getBean(RelyingPartyRegistrationRepository.class))
                    .resolve(requestOn(publicUrl, "/saml2/authenticate/" + registrationId), registrationId);
            assertThat(registration.getEntityId()).isEqualTo(entityId);
            assertThat(registration.getAssertionConsumerServiceLocation()).isEqualTo(consumerService);
        });
    }

    @Then("the SAML2 provider {string} trusts the identity provider {string} signing with the test certificate")
    public void saml2Trust(String registrationId, String entityId) throws IOException {
        X509Certificate expected = testCertificate();
        started(context -> {
            AssertingPartyMetadata party = context
                    .getBean(RelyingPartyRegistrationRepository.class)
                    .findByRegistrationId(registrationId).getAssertingPartyMetadata();
            assertThat(party.getEntityId()).isEqualTo(entityId);
            assertThat(party.getVerificationX509Credentials())
                    .extracting(Saml2X509Credential::getCertificate)
                    .containsExactly(expected);
        });
    }

    @Then("Kanop refuses to start, naming {string}")
    public void refusesToStart(String variable) {
        assertThat(kanop).as("Kanop started").isNotNull();
        kanop.run(context -> {
            assertThat(context).hasFailed();
            StringBuilder messages = new StringBuilder();
            for (Throwable cause = context.getStartupFailure(); cause != null; cause = cause.getCause()) {
                messages.append(cause.getMessage()).append('\n');
            }
            assertThat(messages.toString()).contains(variable);
        });
    }

    void started(ContextConsumer<AssertableWebApplicationContext> check) {
        assertThat(kanop).as("Kanop started").isNotNull();
        kanop.run(context -> {
            assertThat(context).hasNotFailed();
            check.accept(context);
        });
    }

    private static MockHttpServletRequest requestOn(String publicUrl, String path) {
        URI base = URI.create(publicUrl);
        boolean https = "https".equals(base.getScheme());
        MockHttpServletRequest request = new MockHttpServletRequest("GET", path);
        request.setScheme(base.getScheme());
        request.setSecure(https);
        request.setServerName(base.getHost());
        request.setServerPort(base.getPort() != -1 ? base.getPort() : https ? 443 : 80);
        request.setServletPath(path);
        return request;
    }

    private static List<String> row(String protocol, SsoProviderDto provider) {
        return List.of(protocol, provider.id(), provider.name(), provider.loginUrl());
    }

    private String resolve(String template) {
        String resolved = template.replace("{idp}", identityProvider.baseUrl());
        return resolved.contains("{config}") ? resolved.replace("{config}", configDirPath()) : resolved;
    }

    // Forward slashes: file:C:/... on Windows, file:/tmp/... elsewhere.
    private String configDirPath() {
        try {
            return configDir().toAbsolutePath().toString().replace('\\', '/');
        } catch (IOException exception) {
            throw new IllegalStateException(exception);
        }
    }

    private Path configDir() throws IOException {
        if (configDir == null) {
            configDir = Files.createTempDirectory("kanop-sso-config");
        }
        return configDir;
    }

    private static X509Certificate testCertificate() throws IOException {
        try (InputStream input = new ClassPathResource(TEST_CERTIFICATE).getInputStream()) {
            return (X509Certificate) CertificateFactory.getInstance("X.509").generateCertificate(input);
        } catch (CertificateException exception) {
            throw new IOException(exception);
        }
    }

    private static byte[] encoded(X509Certificate certificate) throws IOException {
        try {
            return certificate.getEncoded();
        } catch (CertificateEncodingException exception) {
            throw new IOException(exception);
        }
    }

    @EnableConfigurationProperties({KanopProperties.class, DocsProperties.class})
    @Import({SsoProviders.class, SsoRegistrationCheck.class, DrawioOrigin.class, ContentSecurityPolicy.class})
    static class SsoOnly {

        // Kanop declares its own filter chains, so Spring Boot's default SAML2 login chain stays off, as in the app.
        @Bean
        SecurityFilterChain applicationChains() {
            return new DefaultSecurityFilterChain(AnyRequestMatcher.INSTANCE);
        }
    }
}
