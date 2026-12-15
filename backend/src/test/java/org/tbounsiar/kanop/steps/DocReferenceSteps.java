// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.support.TransactionTemplate;
import org.tbounsiar.kanop.api.model.DocPage;
import org.tbounsiar.kanop.api.service.DocPages;
import org.tbounsiar.kanop.auth.KanopPrincipal;
import org.tbounsiar.kanop.auth.internal.LoginAccounts;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

@RequiredArgsConstructor
public class DocReferenceSteps {

    private final ApiSteps api;
    private final JdbcTemplate jdbc;
    private final LoginAccounts loginAccounts;
    private final DocPages pages;
    private final TransactionTemplate transactions;

    // Through the saving code (new version, saved event, links) but without the write rule, so that a project
    // owner who holds no project role can seed a page.
    @Given("the doc page {string} of project {string} is saved by {string} with the body {string}")
    public void savedWithBody(String title, String key, String username, String body) {
        KanopPrincipal principal = loginAccounts.loadUserByUsername(username);
        Long projectId = Long.valueOf(api.resolve("{project:" + key + "}"));
        Long pageId = jdbc.queryForObject("select id from doc_page where title = ? and project_id = ?", Long.class,
                title, projectId);
        // A context of its own: the current one may be shared with the next requests of the scenario.
        SecurityContext previous = SecurityContextHolder.getContext();
        SecurityContext saving = SecurityContextHolder.createEmptyContext();
        saving.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(principal, null,
                principal.getAuthorities()));
        SecurityContextHolder.setContext(saving);
        try {
            transactions.executeWithoutResult(status -> {
                pages.lockProject(projectId);
                DocPage page = pages.find(projectId, pageId);
                pages.save(page, page.getCurrentVersion(), title, body);
            });
        } finally {
            SecurityContextHolder.setContext(previous);
        }
    }

    @Given("the doc page {string} of project {string} is saved by {string} with the body")
    public void savedWithMultilineBody(String title, String key, String username, String body) {
        savedWithBody(title, key, username, body);
    }

    @When("the client resolves {int} references in project {string}")
    public void resolveMany(int count, String key) throws Exception {
        String references = IntStream.rangeClosed(1, count).mapToObj(uid -> "\"" + key + "-" + uid + "\"")
                .collect(Collectors.joining(","));
        api.send(post("/api/v1/projects/" + api.resolve("{project:" + key + "}") + "/docs/references/resolve")
                .contentType(MediaType.APPLICATION_JSON).content("{\"references\": [" + references + "]}"));
    }

    @Then("the doc page {string} has {int} links")
    public void linkCount(String title, int count) {
        assertThat(jdbc.queryForObject("select count(*) from doc_page_link l join doc_page p on p.id = l.page_id"
                + " where p.title = ?", Integer.class, title)).isEqualTo(count);
    }

    @Then("there are {int} doc page links")
    public void totalLinkCount(int count) {
        assertThat(jdbc.queryForObject("select count(*) from doc_page_link", Integer.class)).isEqualTo(count);
    }
}
