// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import io.cucumber.java.After;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationInfo;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.flyway.autoconfigure.FlywayAutoConfiguration;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DelegatingDataSource;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;
import org.tbounsiar.kanop.config.KanopProperties;
import org.tbounsiar.kanop.config.MigrationConfig;
import org.tbounsiar.kanop.config.NewerSchemaCheck;

import static org.assertj.core.api.Assertions.assertThat;

// Runs the Flyway migrations on a private in-memory database, separate from the application's, so data
// can be inserted in an older schema before a migration runs.
public class MigrationSteps {

    private SingleConnectionDataSource dataSource;
    private JdbcTemplate jdbc;
    private String historyRows;
    private Throwable startupFailure;
    private boolean started;
    private final ListAppender<ILoggingEvent> log = new ListAppender<>();

    @After
    public void dropDatabase() {
        checkLogger().detachAppender(log);
        if (dataSource != null) {
            jdbc.execute("SHUTDOWN");
            dataSource.destroy();
            dataSource = null;
        }
    }

    @Given("a separate database migrated to version {int}")
    public void migratedTo(int version) {
        migratedTo(String.valueOf(version));
    }

    @Given("a separate database migrated to the latest version")
    public void migratedToLatest() {
        migratedTo("latest");
    }

    @Given("an empty separate database")
    public void emptyDatabase() {
        open();
    }

    @Given("the separate database contains")
    public void contains(String sql) {
        for (String statement : sql.split(";")) {
            if (!statement.isBlank()) {
                jdbc.execute(statement);
            }
        }
    }

    @Given("the separate database records the migration {string} {string} applied by a newer Kanop")
    public void newerMigration(String version, String description) {
        jdbc.update("""
                insert into flyway_schema_history (installed_rank, version, description, type, script, checksum,
                    installed_by, installed_on, execution_time, success)
                select max(installed_rank) + 1, ?, ?, 'SQL', ?, 0, 'kanop', current_timestamp, 1, true
                from flyway_schema_history""", version, description, "V" + version + "__newer.sql");
    }

    @When("the separate database is migrated to the latest version")
    public void migrateLatest() {
        flyway("latest").migrate();
    }

    // The application's own migration step: the shipped configuration, Spring Boot's Flyway set-up and the
    // strategy of MigrationConfig, on the separate database.
    @When("Kanop starts on the separate database")
    public void start() {
        historyRows = historyRows();
        log.start();
        checkLogger().addAppender(log);
        // The context closes the beans it destroys: a delegate keeps the separate database open for the checks.
        DataSource database = new DelegatingDataSource(dataSource);
        new ApplicationContextRunner()
                .withInitializer(context -> context.getEnvironment().getPropertySources()
                        .remove(StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME))
                .withInitializer(new ConfigDataApplicationContextInitializer())
                .withBean(DataSource.class, () -> database)
                .withConfiguration(AutoConfigurations.of(FlywayAutoConfiguration.class))
                .withUserConfiguration(SettingsOnly.class, MigrationConfig.class)
                .run(context -> {
                    startupFailure = context.getStartupFailure();
                    started = startupFailure == null;
                });
    }

    @Then("Kanop refuses to start, saying {string} and {string}")
    public void refused(String first, String second) {
        assertThat(started).as("Kanop started").isFalse();
        Throwable root = startupFailure;
        while (root.getCause() != null) {
            root = root.getCause();
        }
        assertThat(root.getMessage()).contains(first, second);
    }

    @Then("the start log says {string}")
    public void startLogSays(String text) {
        assertThat(log.list).anyMatch(event -> event.getLevel() == Level.ERROR
                && event.getFormattedMessage().contains(text));
    }

    @Then("Kanop starts")
    public void kanopStarts() {
        assertThat(startupFailure).as("startup failure").isNull();
        assertThat(started).isTrue();
    }

    @Then("the separate database is at the latest version")
    public void atLatestVersion() {
        Flyway flyway = flyway("latest");
        MigrationInfo[] all = flyway.info().all();
        assertThat(flyway.info().pending()).isEmpty();
        assertThat(flyway.info().current().getVersion()).isEqualTo(all[all.length - 1].getVersion());
    }

    @Then("the separate database query {string} returns {string}")
    public void query(String sql, String expected) {
        assertThat(result(sql)).isEqualTo(expected);
    }

    @Then("the separate database query {string} is unchanged")
    public void historyUnchanged(String sql) {
        assertThat(result(sql)).isEqualTo(historyRows);
    }

    private void migratedTo(String target) {
        open();
        flyway(target).migrate();
    }

    private void open() {
        // One connection for Flyway and the queries: the in-memory database lives as long as it does.
        dataSource = new SingleConnectionDataSource("jdbc:h2:mem:migration-" + UUID.randomUUID()
                + ";MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH", "sa", "", true);
        jdbc = new JdbcTemplate(dataSource);
    }

    private String historyRows() {
        List<String> tables = jdbc.queryForList("select table_name from information_schema.tables"
                + " where lower(table_name) = 'flyway_schema_history'", String.class);
        return tables.isEmpty() ? null : result("select count(*) from flyway_schema_history");
    }

    private String result(String sql) {
        return jdbc.queryForList(sql).stream()
                .map(row -> row.values().stream().map(String::valueOf).collect(Collectors.joining("|")))
                .collect(Collectors.joining(", "));
    }

    private Flyway flyway(String target) {
        return Flyway.configure().dataSource(dataSource).locations("classpath:db/migration", "classpath:db/vendor/h2")
                .target(target).load();
    }

    private static Logger checkLogger() {
        return (Logger) LoggerFactory.getLogger(NewerSchemaCheck.class);
    }

    @EnableConfigurationProperties(KanopProperties.class)
    static class SettingsOnly {
    }
}
