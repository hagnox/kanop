// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import io.cucumber.java.After;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import java.util.Arrays;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.util.AopTestUtils;
import org.springframework.test.util.ReflectionTestUtils;
import org.tbounsiar.kanop.api.service.PortfolioService;
import org.tbounsiar.kanop.config.PortfoliosProperties;

import static org.assertj.core.api.Assertions.assertThat;

@RequiredArgsConstructor
public class PortfolioSteps {

    private final PortfolioService portfolioService;
    private final JdbcTemplate jdbc;

    private PortfoliosProperties savedProperties;

    @After
    public void restorePortfolioCreation() {
        if (savedProperties != null) {
            ReflectionTestUtils.setField(target(), "properties", savedProperties);
            savedProperties = null;
        }
    }

    @Given("portfolio creation is disabled")
    public void portfolioCreationDisabled() {
        savedProperties = (PortfoliosProperties) ReflectionTestUtils.getField(target(), "properties");
        ReflectionTestUtils.setField(target(), "properties", new PortfoliosProperties(false));
    }

    // projects: comma-separated project keys, or empty.
    @Given("the portfolio {string} exists with business owner {string} and projects {string}")
    public void portfolioExists(String fkey, String owner, String projects) {
        jdbc.update("insert into portfolio (version, created_at, updated_at, fkey, name, framework)"
                + " values (0, current_timestamp, current_timestamp, ?, ?, 'DEFAULT')", fkey, "Portfolio " + fkey);
        Long id = jdbc.queryForObject("select id from portfolio where fkey = ?", Long.class, fkey);
        jdbc.update("insert into portfolio_member (version, created_at, updated_at, portfolio_id, user_id, role)"
                + " select 0, current_timestamp, current_timestamp, ?, id, 'BUSINESS_OWNER' from app_user"
                + " where username = ?", id, owner);
        Arrays.stream(projects.split(",")).map(String::trim).filter(key -> !key.isEmpty())
                .forEach(key -> jdbc.update("update project set portfolio_id = ? where pkey = ?", id, key));
    }

    @Given("{string} is a portfolio stakeholder of {string}")
    public void stakeholder(String username, String fkey) {
        jdbc.update("insert into portfolio_member (version, created_at, updated_at, portfolio_id, user_id, role)"
                + " select 0, current_timestamp, current_timestamp, p.id, u.id, 'STAKEHOLDER' from portfolio p,"
                + " app_user u where p.fkey = ? and u.username = ?", fkey, username);
    }

    @Then("the project {string} is in the portfolio {string}")
    public void projectInPortfolio(String pkey, String fkey) {
        assertThat(jdbc.queryForList("select f.fkey from project p left join portfolio f on f.id = p.portfolio_id"
                + " where p.pkey = ?", String.class, pkey)).containsExactly(fkey);
    }

    @Then("the project {string} is in no portfolio")
    public void projectInNoPortfolio(String pkey) {
        assertThat(jdbc.queryForObject("select portfolio_id from project where pkey = ?", Long.class, pkey)).isNull();
    }

    @Then("{string} holds the portfolio role {word} in {string}")
    public void holdsPortfolioRole(String username, String role, String fkey) {
        assertThat(portfolioRoles(username, fkey)).containsExactly(role);
    }

    @Then("{string} holds no portfolio role in {string}")
    public void holdsNoPortfolioRole(String username, String fkey) {
        assertThat(portfolioRoles(username, fkey)).isEmpty();
    }

    @Then("no portfolio member rows are left")
    public void noMemberRows() {
        assertThat(jdbc.queryForObject("select count(*) from portfolio_member", Long.class)).isZero();
    }

    private List<String> portfolioRoles(String username, String fkey) {
        return jdbc.queryForList("select m.role from portfolio_member m join portfolio p on p.id = m.portfolio_id"
                + " join app_user u on u.id = m.user_id where p.fkey = ? and u.username = ?", String.class, fkey,
                username);
    }

    private Object target() {
        return AopTestUtils.getUltimateTargetObject(portfolioService);
    }
}
