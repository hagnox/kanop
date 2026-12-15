// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.flyway.autoconfigure.FlywayAutoConfiguration;
import org.springframework.boot.flyway.autoconfigure.FlywayMigrationInitializer;
import org.springframework.boot.jdbc.autoconfigure.DataSourceAutoConfiguration;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.assertj.AssertableApplicationContext;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.core.env.StandardEnvironment;

/**
 * The settings a deployment gets from the shipped application.yml and application-prod.yml, with the
 * environment variables given by each test only.
 */
class DeploymentDefaultsTest {

    private static final String MISSING = "kanop.public-url (KANOP_PUBLIC_URL) must be set";
    private static final String NOT_HTTPS = "kanop.public-url (KANOP_PUBLIC_URL) must be an https:// URL";
    private static final String MALFORMED = "kanop.public-url (KANOP_PUBLIC_URL) must be an absolute http:// or https:// URL";
    private static final String BASE_PATH_MALFORMED = "kanop.base-path (KANOP_BASE_PATH) must be / or a path such as"
            + " /kanop";
    private static final String NOT_UNDER_BASE_PATH = "the path of kanop.public-url (KANOP_PUBLIC_URL) must be the base"
            + " path kanop.base-path (KANOP_BASE_PATH)";

    // The machine's own environment variables are dropped, so that a developer's KANOP_* settings cannot
    // change the outcome.
    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withInitializer(context -> context.getEnvironment().getPropertySources()
                    .remove(StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME))
            .withInitializer(new ConfigDataApplicationContextInitializer())
            .withUserConfiguration(PropertiesOnly.class);

    @EnableConfigurationProperties(KanopProperties.class)
    static class PropertiesOnly {
    }

    @Test
    void withoutAnySettingCookiesAreSecureAndNobodyCanCreateAnAccount() {
        runner.run(context -> {
            assertThat(context).hasNotFailed();
            assertThat(cookieSecure(context)).isTrue();
            assertThat(forwardHeaders(context)).isEqualTo("none");
            KanopProperties.Auth auth = properties(context).auth();
            assertThat(auth.registrationEnabled()).isFalse();
            assertThat(auth.sso().autoProvision()).isFalse();
            assertThat(auth.token().allowGeneratedKey()).isFalse();
            assertThat(properties(context).publicUrl()).isEqualTo("http://localhost:8080");
            assertThat(properties(context).contextPath()).isEmpty();
        });
    }

    @Test
    void localDevelopmentTurnsSecureCookiesOffAndRegistrationOnExplicitly() {
        runner.withPropertyValues("KANOP_COOKIE_SECURE=false", "KANOP_REGISTRATION_ENABLED=true",
                "KANOP_SSO_AUTO_PROVISION=true").run(context -> {
                    assertThat(context).hasNotFailed();
                    assertThat(cookieSecure(context)).isFalse();
                    assertThat(properties(context).auth().registrationEnabled()).isTrue();
                    assertThat(properties(context).auth().sso().autoProvision()).isTrue();
                });
    }

    @Test
    void prodKeepsSecureCookiesClosedRegistrationAndReadsTheProxyHeaders() {
        prod("KANOP_PUBLIC_URL=https://kanop.example.org", "KANOP_COOKIE_SECURE=false").run(context -> {
            assertThat(context).hasNotFailed();
            assertThat(cookieSecure(context)).isTrue();
            assertThat(forwardHeaders(context)).isEqualTo("native");
            assertThat(properties(context).auth().registrationEnabled()).isFalse();
            assertThat(properties(context).auth().token().allowGeneratedKey()).isFalse();
        });
    }

    @Test
    void prodIgnoresTheProxyHeadersWhenToldSo() {
        prod("KANOP_PUBLIC_URL=https://kanop.example.org", "KANOP_FORWARD_HEADERS=none")
                .run(context -> assertThat(forwardHeaders(context)).isEqualTo("none"));
    }

    @Test
    void prodDoesNotStartWithoutAPublicUrl() {
        prod().run(context -> assertThat(context).getFailure().rootCause().hasMessageContaining(MISSING));
    }

    // In the application, beans that need the migrated schema (repositories reached from the security filter
    // chain) are created before anything bound to the settings; SchemaUser stands for them.
    record SchemaUser(FlywayMigrationInitializer migration) {
    }

    @Test
    void prodRefusesToStartBeforeMigratingTheDatabase() throws Exception {
        String url = "jdbc:h2:mem:kanopunmigrated;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1";
        prod("spring.datasource.url=" + url, "spring.datasource.username=sa", "spring.datasource.password=")
                .withBean(SchemaUser.class)
                .withConfiguration(AutoConfigurations.of(DataSourceAutoConfiguration.class,
                        FlywayAutoConfiguration.class))
                .withUserConfiguration(MigrationConfig.class)
                .run(context -> assertThat(context).getFailure().rootCause().hasMessageContaining(MISSING));

        try (Connection connection = DriverManager.getConnection(url, "sa", "");
             Statement statement = connection.createStatement();
             ResultSet tables = statement.executeQuery("select count(*) from information_schema.tables"
                     + " where lower(table_name) = 'flyway_schema_history'")) {
            tables.next();
            assertThat(tables.getInt(1)).isZero();
        }
    }

    @ParameterizedTest
    @ValueSource(strings = {"http://kanop.example.org", "http://localhost.example.org", "http://192.168.1.10:8080",
            "http://127.0.0.1.example.org"})
    void prodDoesNotStartWithAPlainHttpPublicUrl(String url) {
        prod("KANOP_PUBLIC_URL=" + url)
                .run(context -> assertThat(context).getFailure().rootCause().hasMessageContaining(NOT_HTTPS));
    }

    @ParameterizedTest
    @ValueSource(strings = {"https://kanop.example.org", "https://kanop.example.org/", "http://localhost:8282",
            "http://127.0.0.1:8080", "http://[::1]:8080"})
    void prodStartsWithAnHttpsOrLoopbackPublicUrl(String url) {
        prod("KANOP_PUBLIC_URL=" + url).run(context -> {
            assertThat(context).hasNotFailed();
            assertThat(properties(context).publicUrl()).isEqualTo(url);
        });
    }

    @ParameterizedTest
    @ValueSource(strings = {"kanop.example.org", "ftp://kanop.example.org", "https:///kanop",
            "https://user@kanop.example.org", "https://kanop.example.org/?tenant=a"})
    void aPublicUrlThatIsNotABaseAddressIsRefused(String url) {
        runner.withPropertyValues("KANOP_PUBLIC_URL=" + url)
                .run(context -> assertThat(context).getFailure().rootCause().hasMessageContaining(MALFORMED));
    }

    @ParameterizedTest
    @CsvSource({"/, ''", "'', ''", "/kanop, /kanop", "/kanop/, /kanop", "/tools/kanop, /tools/kanop",
            "/a-b_c.d~e/, /a-b_c.d~e", "/..., /..."})
    void theBasePathIsNormalisedIntoTheContextPath(String basePath, String contextPath) {
        runner.withPropertyValues("KANOP_BASE_PATH=" + basePath).run(context -> {
            assertThat(context).hasNotFailed();
            assertThat(properties(context).contextPath()).isEqualTo(contextPath);
            // The local default address follows the base path.
            assertThat(properties(context).publicUrl()).isEqualTo("http://localhost:8080" + basePath);
        });
    }

    @ParameterizedTest
    @ValueSource(strings = {"kanop", "kanop/", "//kanop", "/kanop//", "/tools//kanop", "/../kanop", "/kanop/.",
            "/kanop/../x", "/kan op", "/%6Banop", "/kanop?tenant=a", "/kanop#top", "/kanop;v=1", "/kan\\op",
            "/k\"anop", "/kanop/é"})
    void aMalformedBasePathIsRefused(String basePath) {
        runner.withPropertyValues("KANOP_BASE_PATH=" + basePath, "KANOP_PUBLIC_URL=http://localhost:8080")
                .run(context -> assertThat(context).getFailure().rootCause()
                        .hasMessageContaining(BASE_PATH_MALFORMED)
                        .hasMessageNotContaining(NOT_UNDER_BASE_PATH));
    }

    @ParameterizedTest
    @CsvSource({"/kanop, https://kanop.example.org/kanop", "/kanop/, https://kanop.example.org/kanop/",
            "/kanop, https://kanop.example.org/kanop/", "/tools/kanop, https://example.org:8443/tools/kanop"})
    void prodStartsWithAPublicUrlEndingWithTheBasePath(String basePath, String url) {
        prod("KANOP_BASE_PATH=" + basePath, "KANOP_PUBLIC_URL=" + url).run(context -> {
            assertThat(context).hasNotFailed();
            assertThat(properties(context).publicUrl()).isEqualTo(url);
        });
    }

    @ParameterizedTest
    @CsvSource({"/, https://kanop.example.org/kanop", "'', https://kanop.example.org/kanop/",
            "/kanop, https://kanop.example.org", "/kanop, https://kanop.example.org/",
            "/kanop, https://kanop.example.org/Kanop",
            "/kanop, https://kanop.example.org/tools/kanop", "/tools/kanop, https://kanop.example.org/kanop"})
    void aPublicUrlWhosePathIsNotTheBasePathIsRefused(String basePath, String url) {
        prod("KANOP_BASE_PATH=" + basePath, "KANOP_PUBLIC_URL=" + url)
                .run(context -> assertThat(context).getFailure().rootCause()
                        .hasMessageContaining(NOT_UNDER_BASE_PATH));
    }

    @ParameterizedTest
    @CsvSource({"/kanop, https://kanop.example.org/kanop", "/kanop, https://id.example.org/kanop/",
            "/, https://id.example.org", "/, https://id.example.org/"})
    void anIssuerWithTheBasePathIsAccepted(String basePath, String issuer) {
        String url = "https://kanop.example.org" + ("/".equals(basePath) ? "" : basePath);
        prod("KANOP_BASE_PATH=" + basePath, "KANOP_PUBLIC_URL=" + url, "KANOP_ISSUER=" + issuer)
                .run(context -> assertThat(context).hasNotFailed());
    }

    @ParameterizedTest
    @CsvSource({"/kanop, https://kanop.example.org", "/kanop, https://kanop.example.org/other",
            "/, https://kanop.example.org/kanop"})
    void anIssuerWhosePathIsNotTheBasePathIsRefused(String basePath, String issuer) {
        String url = "https://kanop.example.org" + ("/".equals(basePath) ? "" : basePath);
        prod("KANOP_BASE_PATH=" + basePath, "KANOP_PUBLIC_URL=" + url, "KANOP_ISSUER=" + issuer)
                .run(context -> assertThat(context).getFailure().rootCause()
                        .hasMessageContaining("the path of kanop.auth.token.issuer (KANOP_ISSUER) must be the base"));
    }

    private ApplicationContextRunner prod(String... environment) {
        return runner.withPropertyValues("spring.profiles.active=prod").withPropertyValues(environment);
    }

    private static KanopProperties properties(AssertableApplicationContext context) {
        return context.getBean(KanopProperties.class);
    }

    private static Boolean cookieSecure(AssertableApplicationContext context) {
        return context.getEnvironment().getProperty("server.servlet.session.cookie.secure", Boolean.class);
    }

    private static String forwardHeaders(AssertableApplicationContext context) {
        return context.getEnvironment().getProperty("server.forward-headers-strategy");
    }
}
