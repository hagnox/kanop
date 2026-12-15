// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import io.cucumber.java.Before;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Proxy;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.client.oidc.userinfo.OidcUserRequest;
import org.springframework.security.oauth2.client.registration.ClientRegistration;
import org.springframework.security.oauth2.core.AuthorizationGrantType;
import org.springframework.security.oauth2.core.OAuth2AccessToken;
import org.springframework.security.oauth2.core.oidc.OidcIdToken;
import org.springframework.security.oauth2.core.oidc.user.DefaultOidcUser;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.security.saml2.provider.service.authentication.DefaultSaml2AuthenticatedPrincipal;
import org.springframework.security.saml2.provider.service.authentication.Saml2Authentication;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.model.UserIdentity;
import org.tbounsiar.kanop.api.repository.UserIdentityRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.KanopPrincipal;
import org.tbounsiar.kanop.auth.external.ExternalIdentity;
import org.tbounsiar.kanop.auth.external.ExternalIdentityService;
import org.tbounsiar.kanop.auth.external.LinkIntent;
import org.tbounsiar.kanop.auth.external.SsoAuthenticationException;
import org.tbounsiar.kanop.auth.external.SsoAuthenticator;
import org.tbounsiar.kanop.auth.external.SsoLoginEvent;
import org.tbounsiar.kanop.auth.oidc.KanopOidcUserService;
import org.tbounsiar.kanop.auth.saml2.KanopSaml2ResponseConverter;
import org.tbounsiar.kanop.config.KanopProperties;
import org.tbounsiar.kanop.context.Context;
import org.tbounsiar.kanop.support.SsoLoginEvents;

import static org.assertj.core.api.Assertions.assertThat;

@RequiredArgsConstructor
public class SsoSteps {

    private static final String ISSUER = "https://idp.example.test/realms/test";
    private static final int RACE_TIMEOUT_SECONDS = 20;

    private final Context context;
    private final UserRepository userRepository;
    private final UserIdentityRepository identityRepository;
    private final ExternalIdentityService identityService;
    private final KanopProperties properties;
    private final PlatformTransactionManager transactionManager;
    private final ApplicationEventPublisher events;
    private final SsoLoginEvents loginEvents;

    private SsoAuthenticator authenticator;
    private long loginMillis;
    private KanopPrincipal principal;
    private AuthenticationException refusal;
    private ApiRuntimeException apiFailure;
    private final List<String> simultaneousOutcomes = new ArrayList<>();

    @Before
    public void clearLoginEvents() {
        loginEvents.clear();
    }

    @Then("an SSO login event was published for the user {string}")
    public void loginEventPublished(String username) {
        Long userId = userRepository.findByUsername(username).orElseThrow().getId();
        assertThat(loginEvents.received()).extracting(SsoLoginEvent::userId).contains(userId);
    }

    @Given("auto-provisioning of SSO accounts is disabled")
    public void autoProvisionOff() {
        KanopProperties.Auth auth = properties.auth();
        KanopProperties.Auth changed = new KanopProperties.Auth(auth.registrationEnabled(), auth.lockout(), auth.passwordReset(),
                auth.emailVerification(),
                new KanopProperties.Sso(false, auth.sso().names(), auth.sso().oidcPictureClaim(),
                        auth.sso().samlPictureAttribute()), auth.token(), auth.pat(), auth.clients());
        KanopProperties custom = new KanopProperties(changed, properties.admin(), properties.publicUrl(),
                properties.requireHttps(), properties.basePath(), properties.reports(), properties.mail(), properties.scripting(),
                properties.scm(), properties.push(), properties.images());
        authenticator = new SsoAuthenticator(
                new ExternalIdentityService(userRepository, identityRepository, custom, transactionManager), events);
    }

    @Given("the user {string} has the SSO identity {string} from the provider {string}")
    public void linkedIdentity(String username, String subject, String registrationId) {
        User user = userRepository.findByUsername(username).orElseThrow();
        UserIdentity link = new UserIdentity();
        link.setUser(user);
        link.setIssuer(ISSUER);
        link.setSubject(subject);
        link.setRegistrationId(registrationId);
        identityRepository.save(link);
    }

    @Given("the user {string} has no password")
    public void noPassword(String username) {
        User user = userRepository.findByUsername(username).orElseThrow();
        user.setPasswordHash(null);
        userRepository.save(user);
    }

    @Given("the client session holds a link intent of the user {string} for the provider {string} and no signed-in user")
    public void linkIntentWithoutUser(String username, String registrationId) {
        MockHttpSession session = new MockHttpSession();
        session.setAttribute(LinkIntent.ATTRIBUTE, new LinkIntent(
                userRepository.findByUsername(username).orElseThrow().getId(), registrationId,
                Instant.now().plusSeconds(300)));
        context.setAuth(null);
        context.setSession(session);
    }

    @When("an OIDC login completes for subject {string} with username {string} and email {string}")
    public void oidcLogin(String subject, String username, String email) {
        run(() -> oidcService().loadUser(oidcRequest(subject, username, email)), false);
    }

    @When("an OIDC login completes in the client session for subject {string} with username {string} and email {string}")
    public void oidcLoginInSession(String subject, String username, String email) {
        run(() -> oidcService().loadUser(oidcRequest(subject, username, email)), true);
    }

    @When("a SAML login completes for name id {string} with username {string} and email {string}")
    public void samlLogin(String nameId, String username, String email) {
        run(() -> samlConverter().authenticate(samlPrincipal(nameId, username, email), "saml-test",
                ISSUER, "response"), false);
    }

    @When("an OIDC login completes for subject {string} with username {string} and groups {string}")
    public void oidcLoginWithGroups(String subject, String username, String groups) {
        run(() -> oidcService().loadUser(oidcRequest(subject, username, username + "@example.test",
                Map.of("groups", groups(groups)))), false);
    }

    @When("an OIDC login completes for subject {string} with username {string} and picture {string}")
    public void oidcLoginWithPicture(String subject, String username, String picture) {
        run(() -> oidcService().loadUser(oidcRequest(subject, username, username + "@example.test",
                Map.of("picture", picture))), false);
    }

    @When("a SAML login completes for name id {string} with username {string} and picture {string}")
    public void samlLoginWithPicture(String nameId, String username, String picture) {
        Map<String, List<Object>> attributes = new java.util.HashMap<>(samlPrincipal(nameId, username,
                username + "@example.test").getAttributes());
        attributes.put("avatarUrl", List.of(picture));
        run(() -> samlConverter().authenticate(new DefaultSaml2AuthenticatedPrincipal(nameId, attributes),
                "saml-test", ISSUER, "response"), false);
    }

    @When("an OIDC login completes for subject {string} with username {string} and the unverified email {string}")
    public void oidcLoginUnverified(String subject, String username, String email) {
        run(() -> oidcService().loadUser(oidcRequest(subject, username, email, Map.of("email_verified", false))),
                false);
    }

    @When("a SAML login completes for name id {string} with username {string} and groups {string}")
    public void samlLoginWithGroups(String nameId, String username, String groups) {
        run(() -> samlConverter().authenticate(samlPrincipal(nameId, username, username + "@example.test",
                List.<Object>copyOf(groups(groups))), "saml-test", ISSUER, "response"), false);
    }

    @When("the user {string} links the OIDC subject {string} directly")
    public void directLink(String username, String subject) {
        Long userId = userRepository.findByUsername(username).orElseThrow().getId();
        try {
            identityService.link(userId, new ExternalIdentity(
                    "oidc-test", ISSUER, subject, username, null, null, null));
        } catch (ApiRuntimeException exception) {
            apiFailure = exception;
        }
    }

    @When("two OIDC logins complete at the same moment for the subjects {string} with username {string} and email {string}")
    public void simultaneousOidcLogins(String subjects, String username, String email) throws Exception {
        List<String> keys = List.of(subjects.split(","));
        SsoAuthenticator racing = new SsoAuthenticator(racingIdentityService(keys.size()), events);
        runSimultaneously(keys.stream().<Callable<KanopPrincipal>>map(subject -> () -> (KanopPrincipal)
                new KanopOidcUserService(this::stubOidcUser, racing).loadUser(oidcRequest(subject, username, email)))
                .toList());
    }

    @When("the user {string} links the OIDC subject {string} twice at the same moment")
    public void simultaneousLinks(String username, String subject) throws Exception {
        Long userId = userRepository.findByUsername(username).orElseThrow().getId();
        ExternalIdentityService racing = racingIdentityService(2);
        ExternalIdentity identity = new ExternalIdentity("oidc-test", ISSUER, subject, username, null, null, null);
        runSimultaneously(List.of(() -> racing.link(userId, identity), () -> racing.link(userId, identity)));
    }

    @Then("the simultaneous logins resolve to the users {string}")
    public void simultaneousOutcomes(String usernames) {
        assertThat(simultaneousOutcomes).containsExactlyInAnyOrderElementsOf(List.of(usernames.split(",")));
    }

    @Then("{int} account(s) has/have a username starting with {string}")
    public void accountsStartingWith(int count, String prefix) {
        assertThat(userRepository.findAll().stream().filter(user -> user.getUsername().startsWith(prefix)))
                .hasSize(count);
    }

    @Then("the login took less than {int} second(s)")
    public void loginDuration(int seconds) {
        assertThat(loginMillis).isLessThan(seconds * 1000L);
    }

    @Then("the login resolves to the user {string}")
    public void resolvesTo(String username) {
        assertThat(refusal).isNull();
        assertThat(principal).isNotNull();
        assertThat(principal.getUsername()).isEqualTo(username);
    }

    @Then("the principal is a regular Kanop principal without password")
    public void principalShape() {
        assertThat(principal.getPassword()).isNull();
        assertThat(principal.getAuthorities()).extracting("authority").contains("ROLE_USER");
    }

    @Then("the login is refused with the reason {string}")
    public void refused(String reason) {
        assertThat(refusal).isInstanceOf(SsoAuthenticationException.class);
        assertThat(((SsoAuthenticationException) refusal).getReason().name()).isEqualTo(reason);
    }

    @Then("the link fails with status {int} and code {string}")
    public void linkFails(int status, String code) {
        assertThat(apiFailure).isNotNull();
        assertThat(apiFailure.getStatus().value()).isEqualTo(status);
        assertThat(apiFailure.getCode().name()).isEqualTo(code);
    }

    @Then("the user {string} has {int} linked identities")
    public void linkedCount(String username, int count) {
        Long userId = userRepository.findByUsername(username).orElseThrow().getId();
        assertThat(identityRepository.countByUserId(userId)).isEqualTo(count);
    }

    @Then("the user {string} has the email {string}")
    public void userEmail(String username, String email) {
        assertThat(userRepository.findByUsername(username).orElseThrow().getEmail()).isEqualTo(email);
    }

    @Then("the user {string} has no password and is not an administrator")
    public void externalOnly(String username) {
        User user = userRepository.findByUsername(username).orElseThrow();
        assertThat(user.getPasswordHash()).isNull();
        assertThat(user.isAdmin()).isFalse();
    }

    private void run(java.util.function.Supplier<Object> action, boolean inClientSession) {
        principal = null;
        refusal = null;
        apiFailure = null;
        RequestContextHolder.setRequestAttributes(null);
        SecurityContext previous = SecurityContextHolder.getContext();
        try {
            if (inClientSession) {
                MockHttpServletRequest request = new MockHttpServletRequest();
                request.setSession(context.getSession());
                RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
                // As on the SSO callback, where the security context is still the one loaded from the session.
                SecurityContextHolder.setContext(
                        new HttpSessionSecurityContextRepository().loadDeferredContext(request).get());
            }
            long start = System.nanoTime();
            Object result;
            try {
                result = new TransactionTemplate(transactionManager).execute(status -> action.get());
            } finally {
                loginMillis = (System.nanoTime() - start) / 1_000_000;
            }
            if (result instanceof KanopPrincipal kanop) {
                principal = kanop;
            } else if (result instanceof Saml2Authentication saml) {
                principal = (KanopPrincipal) saml.getPrincipal();
            }
        } catch (AuthenticationException exception) {
            refusal = exception;
        } finally {
            RequestContextHolder.resetRequestAttributes();
            SecurityContextHolder.setContext(previous);
        }
    }

    // Each login reads the identity, then waits until every login has read it: they all find it missing and
    // provision or link it together, as two callbacks of one identity arriving at the same moment.
    private ExternalIdentityService racingIdentityService(int logins) {
        CyclicBarrier allRead = new CyclicBarrier(logins);
        AtomicInteger reads = new AtomicInteger();
        UserIdentityRepository racing = (UserIdentityRepository) Proxy.newProxyInstance(
                UserIdentityRepository.class.getClassLoader(), new Class<?>[] {UserIdentityRepository.class},
                (proxy, method, args) -> {
                    Object result;
                    try {
                        result = method.invoke(identityRepository, args);
                    } catch (InvocationTargetException exception) {
                        throw exception.getCause();
                    }
                    if (method.getName().equals("findByIssuerAndSubject") && reads.incrementAndGet() <= logins) {
                        allRead.await(RACE_TIMEOUT_SECONDS, TimeUnit.SECONDS);
                    }
                    return result;
                });
        return new ExternalIdentityService(userRepository, racing, properties, transactionManager);
    }

    // No surrounding transaction: each login commits on its own, as on the SSO callback.
    private void runSimultaneously(List<Callable<KanopPrincipal>> logins) throws Exception {
        simultaneousOutcomes.clear();
        try (ExecutorService executor = Executors.newFixedThreadPool(logins.size())) {
            List<Future<KanopPrincipal>> answers = logins.stream().map(executor::submit).toList();
            for (Future<KanopPrincipal> answer : answers) {
                try {
                    simultaneousOutcomes.add(answer.get(RACE_TIMEOUT_SECONDS, TimeUnit.SECONDS).getUsername());
                } catch (ExecutionException exception) {
                    simultaneousOutcomes.add("failed: " + exception.getCause().getClass().getSimpleName());
                }
            }
        }
    }

    private KanopOidcUserService oidcService() {
        return new KanopOidcUserService(request -> stubOidcUser(request), authenticator());
    }

    private KanopSaml2ResponseConverter samlConverter() {
        return new KanopSaml2ResponseConverter(authenticator());
    }

    private SsoAuthenticator authenticator() {
        return authenticator != null ? authenticator : new SsoAuthenticator(identityService, events);
    }

    private OidcUser stubOidcUser(OidcUserRequest request) {
        return new DefaultOidcUser(List.of(), request.getIdToken());
    }

    private static List<String> groups(String groups) {
        return groups.isEmpty() ? List.of() : List.of(groups.split(";"));
    }

    private OidcUserRequest oidcRequest(String subject, String username, String email) {
        return oidcRequest(subject, username, email, Map.of());
    }

    private OidcUserRequest oidcRequest(String subject, String username, String email, Map<String, Object> extra) {
        ClientRegistration registration = ClientRegistration.withRegistrationId("oidc-test")
                .clientId("kanop-test")
                .authorizationGrantType(AuthorizationGrantType.AUTHORIZATION_CODE)
                .redirectUri("http://localhost/login/oauth2/code/oidc-test")
                .authorizationUri("https://idp.example.test/authorize")
                .tokenUri("https://idp.example.test/token")
                .build();
        Instant now = Instant.now();
        Map<String, Object> claims = new java.util.LinkedHashMap<>();
        claims.put("iss", ISSUER);
        claims.put("sub", subject);
        claims.put("preferred_username", username);
        claims.put("email", email);
        claims.put("email_verified", true);
        claims.put("given_name", "Sso");
        claims.put("family_name", "Person");
        claims.putAll(extra);
        OidcIdToken idToken = new OidcIdToken("id-token", now, now.plusSeconds(300), claims);
        OAuth2AccessToken accessToken = new OAuth2AccessToken(OAuth2AccessToken.TokenType.BEARER, "access-token",
                now, now.plusSeconds(300));
        return new OidcUserRequest(registration, accessToken, idToken);
    }

    private DefaultSaml2AuthenticatedPrincipal samlPrincipal(String nameId, String username, String email) {
        return samlPrincipal(nameId, username, email, List.of());
    }

    private DefaultSaml2AuthenticatedPrincipal samlPrincipal(String nameId, String username, String email,
                                                             List<Object> groups) {
        return new DefaultSaml2AuthenticatedPrincipal(nameId, Map.of(
                "username", List.<Object>of(username),
                "email", List.<Object>of(email),
                "firstName", List.<Object>of("Sam"),
                "lastName", List.<Object>of("Lee"),
                "groups", groups));
    }
}
