// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.tbounsiar.kanop.api.dto.ReconciliationReport;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.ProjectRole;
import org.tbounsiar.kanop.api.model.ScriptKind;
import org.tbounsiar.kanop.api.model.ScriptRun;
import org.tbounsiar.kanop.api.repository.ProjectMemberRepository;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.TeamMemberRepository;
import org.tbounsiar.kanop.api.repository.ScriptRunRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.KanopPrincipal;
import org.tbounsiar.kanop.scripting.mapping.MappingRunner;
import org.tbounsiar.kanop.scripting.schedule.ScriptScheduler;
import org.tbounsiar.kanop.support.StubScriptHttpTransport;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@RequiredArgsConstructor
public class MappingSteps {

    private final MappingRunner mappings;
    private final ScriptScheduler scheduler;
    private final StubScriptHttpTransport http;
    private final ProjectRepository projectRepository;
    private final ProjectMemberRepository memberRepository;
    private final TeamMemberRepository teamMemberRepository;
    private final UserRepository userRepository;
    private final ScriptRunRepository runs;
    private final JsonMapper jsonMapper;

    private ReconciliationReport preview;
    private ReconciliationReport applied;

    @Given("the IdM returns the memberships")
    public void idmReturns(String json) {
        http.respond("idm.example.test/memberships", json);
    }

    @Given("the IdM returns {string} as {word} in {int} projects {string}")
    public void idmReturnsMany(String username, String role, int count, String prefix) {
        StringBuilder json = new StringBuilder("{\"memberships\": [");
        for (int i = 1; i <= count; i++) {
            json.append(i == 1 ? "" : ",").append("{\"user\": {\"username\": \"").append(username)
                    .append("\"}, \"projectKey\": \"").append(prefix).append(i).append("\", \"roles\": [\"")
                    .append(role).append("\"]}");
        }
        http.respond("idm.example.test/memberships", json.append("]}").toString());
    }

    @Then("{string} has {int} memberships from the mapping {string}")
    public void mappedCount(String username, int count, String mapping) {
        Long userId = userRepository.findByUsername(username).orElseThrow().getId();
        assertEquals(count, memberRepository.findManagedBy(mapping, userId).size()
                + teamMemberRepository.findManagedBy(mapping, userId).size());
    }

    @Then("the preview is blocked by the removal guard")
    public void previewBlocked() {
        assertTrue(preview.guard().blocked() && !preview.applied(), preview.guard()::toString);
    }

    @When("the scheduled mapping {string} runs")
    public void scheduledRun(String name) {
        assertEquals(ScriptScheduler.Outcome.RAN, scheduler.runMapping(name));
    }

    @When("the scheduled mapping {string} runs and reports its diff")
    public void scheduledRunReport(String name) {
        applied = mappings.runScheduled(name);
        assertNotNull(applied, "the mapping failed");
    }

    @When("an administrator previews the mapping {string}")
    public void adminPreview(String name) {
        KanopPrincipal admin = new KanopPrincipal(-1L, "root", true, null, true);
        SecurityContextHolder.getContext().setAuthentication(UsernamePasswordAuthenticationToken.authenticated(admin,
                null, admin.getAuthorities()));
        try {
            preview = mappings.dryRun(name);
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    @Then("a non-administrator cannot preview the mapping {string}")
    public void userPreview(String name) {
        KanopPrincipal user = KanopPrincipal.external(userRepository.findByUsername("alice").orElseThrow());
        SecurityContextHolder.getContext().setAuthentication(UsernamePasswordAuthenticationToken.authenticated(user,
                null, user.getAuthorities()));
        try {
            assertThrows(AccessDeniedException.class, () -> mappings.dryRun(name));
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    @Then("the preview has the same changes as the applied run")
    public void previewMatchesApplied() {
        assertNotNull(preview);
        assertNotNull(applied);
        assertTrue(!preview.applied() && applied.applied());
        assertEquals(preview.changes(), applied.changes());
        assertEquals(preview.counts(), applied.counts());
    }

    @Then("the preview lists {int} change(s)")
    public void previewSize(int count) {
        assertEquals(count, preview.changes().size(), preview.changes()::toString);
    }

    @Then("the preview reports {word} for {string} in the project {string}")
    public void previewAction(String action, String username, String key) {
        Long userId = userRepository.findByUsername(username).orElseThrow().getId();
        assertTrue(preview.changes().stream().anyMatch(change -> change.action().name().equals(action)
                && userId.equals(change.userId()) && key.equals(change.projectKey())), preview.changes()::toString);
    }

    @Then("{string} has the roles {string} in the project {string} from the mapping {string}")
    public void mappedRoles(String username, String roles, String key, String mapping) {
        assertRows(username, key, roles, mapping);
    }

    @Then("{string} has the roles {string} in the project {string} set by hand")
    public void manualRoles(String username, String roles, String key) {
        assertRows(username, key, roles, null);
    }

    @Then("{string} has no membership in the project {string}")
    public void noMembership(String username, String key) {
        assertTrue(rows(username, key).isEmpty(), () -> rows(username, key).toString());
    }

    @Then("the last run of the mapping {string} reports {int} added, {int} updated, {int} removed, {int} skipped, "
            + "{int} conflict(s) and {int} ignored")
    public void lastRunCounts(String mapping, int added, int updated, int removed, int skipped, int conflicts,
                              int ignored) {
        ScriptRun run = lastRun(mapping);
        assertNotNull(run.getSummary(), () -> "no summary, error: " + run.getError());
        JsonNode summary = jsonMapper.readTree(run.getSummary());
        assertEquals(List.of(added, updated, removed, skipped, conflicts, ignored),
                List.of(summary.get("added").asInt(), summary.get("updated").asInt(), summary.get("removed").asInt(),
                        summary.get("skipped").asInt(), summary.get("conflicts").asInt(),
                        summary.get("ignored").asInt()), run.getSummary());
    }

    @Then("the last run of the mapping {string} was not applied")
    public void lastRunNotApplied(String mapping) {
        assertTrue(!jsonMapper.readTree(lastRun(mapping).getSummary()).get("applied").asBoolean());
    }

    @Then("the last run of the mapping {string} failed with an error containing {string}")
    public void lastRunFailed(String mapping, String text) {
        ScriptRun run = lastRun(mapping);
        assertEquals("FAILED", run.getStatus().name());
        assertTrue(run.getError() != null && run.getError().contains(text), run.getError());
    }

    @Then("the last run of the mapping {string} was called by the user {string}")
    public void lastRunCaller(String mapping, String username) {
        assertEquals(String.valueOf(userRepository.findByUsername(username).orElseThrow().getId()),
                lastRun(mapping).getCaller());
    }

    private ScriptRun lastRun(String mapping) {
        List<ScriptRun> found = runs.findByKindAndNameOrderById(ScriptKind.MAPPING, mapping);
        assertTrue(!found.isEmpty(), "no run of " + mapping);
        return found.getLast();
    }

    // Project rows (PO, SH) and the row of the project's team (SM, TM) of the user, with their sources.
    private void assertRows(String username, String key, String roles, String source) {
        Map<ProjectRole, String> rows = rows(username, key);
        Set<ProjectRole> expected = EnumSet.noneOf(ProjectRole.class);
        for (String role : roles.split(",")) {
            expected.add(ProjectRole.valueOf(role.strip()));
        }
        assertEquals(expected, rows.isEmpty() ? EnumSet.noneOf(ProjectRole.class) : EnumSet.copyOf(rows.keySet()));
        assertTrue(rows.values().stream().allMatch(rowSource -> Objects.equals(source, rowSource)),
                rows::toString);
    }

    private Map<ProjectRole, String> rows(String username, String key) {
        Project project = projectRepository.findByPkey(key).orElseThrow();
        Long userId = userRepository.findByUsername(username).orElseThrow().getId();
        Map<ProjectRole, String> rows = new HashMap<>();
        memberRepository.findByProjectIdAndUserId(project.getId(), userId)
                .forEach(row -> rows.put(row.getRole(), row.getSource()));
        teamMemberRepository.findByTeamIdAndUserId(project.getTeam().getId(), userId)
                .ifPresent(row -> rows.put(row.getRole().projectRole(), row.getSource()));
        return rows;
    }
}
