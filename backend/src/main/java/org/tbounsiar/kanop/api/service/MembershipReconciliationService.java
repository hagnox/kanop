// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.TreeSet;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.DesiredMembership;
import org.tbounsiar.kanop.api.dto.DesiredMembership.UserRef;
import org.tbounsiar.kanop.api.dto.ReconciliationReport;
import org.tbounsiar.kanop.api.dto.ReconciliationReport.Action;
import org.tbounsiar.kanop.api.dto.ReconciliationReport.Change;
import org.tbounsiar.kanop.api.dto.ReconciliationReport.Guard;
import org.tbounsiar.kanop.api.dto.RemovalLimit;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.ProjectMember;
import org.tbounsiar.kanop.api.model.ProjectRole;
import org.tbounsiar.kanop.api.model.TeamMember;
import org.tbounsiar.kanop.api.model.TeamRole;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.model.UserIdentity;
import org.tbounsiar.kanop.api.repository.ProjectMemberRepository;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.TeamMemberRepository;
import org.tbounsiar.kanop.api.repository.UserIdentityRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;

import static org.tbounsiar.kanop.api.model.ProjectRole.PRODUCT_OWNER;
import static org.tbounsiar.kanop.api.model.ProjectRole.STAKEHOLDER;

// Brings the membership rows owned by one mapping (project_member.source or team_member.source = mapping
// name) to the state the mapping wants. Rows edited by hand and rows of other mappings are never touched.
// The mapping speaks in project roles: Product Owner and Stakeholder are written on the project, Scrum
// Master and Team Member on the project's team (so they apply to every project of that team).
// System-level: no @PreAuthorize, called only by the mapping engine from trusted config files
// (scripting decision S2); never expose it to a REST controller or an MCP tool.
@Service
@RequiredArgsConstructor
public class MembershipReconciliationService {

    // An {email} entry matches only the address an identity provider asserted for a linked identity, never the
    // address of the account: self-registration takes any address, so it would hand a colleague's roles to
    // whoever registered with the colleague's address. Several accounts with the same asserted address match none.
    static final String EMAIL_NOT_ASSERTED = "no single account has this e-mail asserted by an identity provider";

    private final ProjectRepository projectRepository;
    private final ProjectMemberRepository memberRepository;
    private final TeamMemberRepository teamMemberRepository;
    private final UserRepository userRepository;
    private final UserIdentityRepository identityRepository;
    private final ObjectProvider<ActiveMappings> activeMappings;

    // onlyUserId: limit the run to one user (login trigger), entries for anyone else are ignored.
    // limit: removal guard, null = none. A transaction of its own: login runs happen after the login
    // transaction has committed.
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public ReconciliationReport reconcile(String source, Long onlyUserId, List<DesiredMembership> desired,
                                          RemovalLimit limit, boolean apply) {
        List<Change> changes = new ArrayList<>();
        Map<Key, Set<ProjectRole>> wanted = new LinkedHashMap<>();
        Map<Long, Project> projects = new HashMap<>();
        Map<Long, User> users = new HashMap<>();
        Lookup lookup = new Lookup();
        for (DesiredMembership entry : desired) {
            Optional<User> user = lookup.user(entry.user());
            if (user.isEmpty()) {
                changes.add(new Change(Action.IGNORE, null, entry.projectKey(), null, entry.roles(),
                        entry.user().email() != null ? EMAIL_NOT_ASSERTED : "unknown user"));
                continue;
            }
            if (onlyUserId != null && !onlyUserId.equals(user.get().getId())) {
                changes.add(new Change(Action.IGNORE, user.get().getId(), entry.projectKey(), null, entry.roles(),
                        "not the logged-in user"));
                continue;
            }
            Optional<Project> project = lookup.project(entry.projectKey());
            if (project.isEmpty()) {
                changes.add(new Change(Action.IGNORE, user.get().getId(), entry.projectKey(), null, entry.roles(),
                        "unknown project"));
                continue;
            }
            projects.put(project.get().getId(), project.get());
            users.put(user.get().getId(), user.get());
            wanted.computeIfAbsent(new Key(project.get().getId(), user.get().getId()),
                    key -> EnumSet.noneOf(ProjectRole.class)).addAll(entry.roles());
        }
        // A team role asked for one project of a team holds for every project of that team.
        Map<TeamKey, Set<ProjectRole>> teamWanted = new HashMap<>();
        wanted.forEach((key, roles) -> roles.stream().filter(role -> TeamRole.of(role) != null).forEach(role ->
                teamWanted.computeIfAbsent(teamKey(projects.get(key.projectId()), key.userId()),
                        teamKey -> EnumSet.noneOf(ProjectRole.class)).add(role)));

        Map<Key, List<ProjectMember>> managed = new LinkedHashMap<>();
        List<ProjectMember> owned = onlyUserId == null ? memberRepository.findManagedBy(source)
                : memberRepository.findManagedBy(source, onlyUserId);
        for (ProjectMember row : owned) {
            projects.putIfAbsent(row.getProject().getId(), row.getProject());
            users.putIfAbsent(row.getUser().getId(), row.getUser());
            managed.computeIfAbsent(new Key(row.getProject().getId(), row.getUser().getId()),
                    key -> new ArrayList<>()).add(row);
        }
        Map<TeamKey, TeamMember> managedTeam = new HashMap<>();
        List<TeamMember> ownedTeam = onlyUserId == null ? teamMemberRepository.findManagedBy(source)
                : teamMemberRepository.findManagedBy(source, onlyUserId);
        Set<Key> teamKeys = new HashSet<>();
        if (!ownedTeam.isEmpty()) {
            ownedTeam.forEach(row -> {
                managedTeam.put(new TeamKey(row.getTeam().getId(), row.getUser().getId()), row);
                users.putIfAbsent(row.getUser().getId(), row.getUser());
            });
            for (Project project : projectRepository.findByTeamIdIn(
                    ownedTeam.stream().map(row -> row.getTeam().getId()).distinct().toList())) {
                projects.putIfAbsent(project.getId(), project);
                ownedTeam.stream().filter(row -> row.getTeam().getId().equals(project.getTeam().getId()))
                        .forEach(row -> teamKeys.add(new Key(project.getId(), row.getUser().getId())));
            }
        }

        Map<Long, List<ProjectMember>> rowsByProject = new HashMap<>();
        Map<TeamKey, TeamMember> teamRows = new HashMap<>();
        if (!projects.isEmpty()) {
            for (ProjectMember row : memberRepository.findWithUserByProjectIdIn(projects.keySet())) {
                rowsByProject.computeIfAbsent(row.getProject().getId(), id -> new ArrayList<>()).add(row);
            }
            for (TeamMember row : teamMemberRepository.findWithUserByTeamIdIn(projects.values().stream()
                    .map(project -> project.getTeam().getId()).distinct().toList())) {
                teamRows.put(new TeamKey(row.getTeam().getId(), row.getUser().getId()), row);
            }
        }

        Set<Key> keys = new TreeSet<>(Comparator
                .comparing((Key key) -> projects.get(key.projectId()).getPkey())
                .thenComparing(Key::userId));
        keys.addAll(wanted.keySet());
        keys.addAll(managed.keySet());
        keys.addAll(teamKeys);
        Writes writes = new Writes();
        for (Key key : keys) {
            Project project = projects.get(key.projectId());
            User user = users.get(key.userId());
            TeamKey teamKey = teamKey(project, key.userId());
            List<ProjectMember> mine = managed.getOrDefault(key, List.of());
            TeamMember myTeamRow = managedTeam.get(teamKey);
            Set<ProjectRole> current = roles(mine);
            if (myTeamRow != null) {
                current.add(myTeamRow.getRole().projectRole());
            }
            Set<ProjectRole> target = EnumSet.noneOf(ProjectRole.class);
            wanted.getOrDefault(key, Set.of()).stream().filter(role -> TeamRole.of(role) == null).forEach(target::add);
            target.addAll(teamWanted.getOrDefault(teamKey, Set.of()));
            List<ProjectMember> projectRows = rowsByProject.computeIfAbsent(key.projectId(), id -> new ArrayList<>());
            Change change = plan(source, project, user, current, target, projectRows, teamRows.get(teamKey));
            if (change == null) {
                continue;
            }
            changes.add(change);
            if (change.action() == Action.ADD || change.action() == Action.UPDATE
                    || change.action() == Action.REMOVE) {
                stage(source, project, user, mine, change.to(), projectRows, writes);
                if (writes.stagedTeams.add(teamKey)) {
                    stageTeam(source, project, user, myTeamRow, change.to(), writes);
                }
            }
        }
        int managedRows = owned.size() + ownedTeam.size();
        int removedRows = writes.deleted.size() + writes.deletedTeam.size() + writes.teamRoleChanges.size();
        boolean blocked = limit != null && limit.exceeded(removedRows, managedRows);
        boolean applied = apply && !blocked;
        if (applied) {
            memberRepository.deleteAll(writes.deleted);
            memberRepository.saveAll(writes.added);
            teamMemberRepository.deleteAll(writes.deletedTeam);
            writes.teamRoleChanges.forEach(TeamRoleChange::apply);
            teamMemberRepository.saveAll(writes.addedTeam);
        }
        return ReconciliationReport.of(source, applied,
                new Guard(managedRows, removedRows, limit, blocked), changes);
    }

    // null when the rows already match.
    private Change plan(String source, Project project, User user, Set<ProjectRole> current, Set<ProjectRole> target,
                        List<ProjectMember> projectRows, TeamMember teamRow) {
        if (current.equals(target)) {
            return null;
        }
        Set<ProjectRole> from = current.isEmpty() ? null : current;
        Set<ProjectRole> to = target.isEmpty() ? null : target;
        String key = project.getPkey();
        if (project.isArchived()) {
            return new Change(Action.SKIP, user.getId(), key, from, to, "archived project");
        }
        if (project.getOwner().getId().equals(user.getId())) {
            return new Change(Action.SKIP, user.getId(), key, from, to, "project owner");
        }
        if (to != null) {
            if (!ProjectMemberService.isAllowedRoleSet(target)) {
                return new Change(Action.SKIP, user.getId(), key, from, to, "invalid role set");
            }
            if (target.contains(STAKEHOLDER) && !project.isPrivateProject()) {
                return new Change(Action.SKIP, user.getId(), key, from, to, "stakeholders are not stored on public projects");
            }
            if (!user.isEnabled()) {
                return new Change(Action.SKIP, user.getId(), key, from, to, "disabled user");
            }
            Optional<String> other = otherRow(source, user, projectRows, teamRow);
            if (other.isPresent()) {
                return new Change(Action.CONFLICT, user.getId(), key, from, to, other.get());
            }
        }
        if (current.contains(PRODUCT_OWNER) && !target.contains(PRODUCT_OWNER)
                && !otherProductOwner(project, user, projectRows)) {
            return new Change(Action.SKIP, user.getId(), key, from, to, "last product owner");
        }
        Action action = from == null ? Action.ADD : to == null ? Action.REMOVE : Action.UPDATE;
        return new Change(action, user.getId(), key, from, to, null);
    }

    // A row of the user in the project or its team that this mapping does not own.
    private Optional<String> otherRow(String source, User user, List<ProjectMember> projectRows, TeamMember teamRow) {
        List<String> sources = new ArrayList<>();
        projectRows.stream().filter(row -> row.getUser().getId().equals(user.getId()))
                .forEach(row -> sources.add(row.getSource()));
        if (teamRow != null) {
            sources.add(teamRow.getSource());
        }
        for (String rowSource : sources) {
            if (!source.equals(rowSource)) {
                return Optional.of(isActive(rowSource) ? "managed by another mapping" : "manual membership");
            }
        }
        return Optional.empty();
    }

    private boolean isActive(String source) {
        ActiveMappings mappings = activeMappings.getIfAvailable();
        return source != null && mappings != null && mappings.isActive(source);
    }

    // The owner acts as product owner, so only a project whose owner is disabled can lose its last one.
    private static boolean otherProductOwner(Project project, User user, List<ProjectMember> projectRows) {
        if (project.getOwner().isEnabled() && !project.getOwner().getId().equals(user.getId())) {
            return true;
        }
        return projectRows.stream().anyMatch(row -> row.getRole() == PRODUCT_OWNER
                && !row.getUser().getId().equals(user.getId()) && row.getUser().isEnabled());
    }

    // projectRows follows the planned changes so later checks of the same run (last product owner) see
    // them; the database is written once the whole run passed the removal guard.
    private static void stage(String source, Project project, User user, List<ProjectMember> mine,
                              Set<ProjectRole> target, List<ProjectMember> projectRows, Writes writes) {
        Set<ProjectRole> keep = target == null ? Set.of()
                : target.stream().filter(role -> TeamRole.of(role) == null).collect(Collectors.toSet());
        List<ProjectMember> removed = mine.stream().filter(row -> !keep.contains(row.getRole())).toList();
        projectRows.removeAll(removed);
        writes.deleted.addAll(removed);
        Set<ProjectRole> present = roles(mine);
        for (ProjectRole role : keep) {
            if (!present.contains(role)) {
                ProjectMember row = new ProjectMember();
                row.setProject(project);
                row.setUser(user);
                row.setRole(role);
                row.setSource(source);
                projectRows.add(row);
                writes.added.add(row);
            }
        }
    }

    // One row per user and team: a role change updates it in place and counts as a removal for the guard.
    private static void stageTeam(String source, Project project, User user, TeamMember mine, Set<ProjectRole> target,
                                  Writes writes) {
        TeamRole role = target == null ? null
                : target.stream().map(TeamRole::of).filter(Objects::nonNull).findFirst().orElse(null);
        if (mine == null && role != null) {
            TeamMember row = new TeamMember();
            row.setTeam(project.getTeam());
            row.setUser(user);
            row.setRole(role);
            row.setSource(source);
            writes.addedTeam.add(row);
        } else if (mine != null && role == null) {
            writes.deletedTeam.add(mine);
        } else if (mine != null && mine.getRole() != role) {
            writes.teamRoleChanges.add(new TeamRoleChange(mine, role));
        }
    }

    private static TeamKey teamKey(Project project, Long userId) {
        return new TeamKey(project.getTeam().getId(), userId);
    }

    // Team role changes are applied only after the guard: a dry run must not dirty the managed rows.
    private static final class Writes {

        private final List<ProjectMember> deleted = new ArrayList<>();
        private final List<ProjectMember> added = new ArrayList<>();
        private final List<TeamMember> deletedTeam = new ArrayList<>();
        private final List<TeamMember> addedTeam = new ArrayList<>();
        private final List<TeamRoleChange> teamRoleChanges = new ArrayList<>();
        private final Set<TeamKey> stagedTeams = new HashSet<>();
    }

    private record TeamRoleChange(TeamMember row, TeamRole role) {

        void apply() {
            row.setRole(role);
        }
    }

    private static Set<ProjectRole> roles(List<ProjectMember> rows) {
        Set<ProjectRole> roles = EnumSet.noneOf(ProjectRole.class);
        rows.forEach(row -> roles.add(row.getRole()));
        return roles;
    }

    private record Key(Long projectId, Long userId) {
    }

    private record TeamKey(Long teamId, Long userId) {
    }

    // Per-run caches: a mapping usually repeats the same users and projects many times.
    private final class Lookup {

        private final Map<UserRef, Optional<User>> users = new HashMap<>();
        private final Map<String, Optional<Project>> projects = new HashMap<>();

        Optional<User> user(UserRef ref) {
            return users.computeIfAbsent(ref, this::find);
        }

        Optional<Project> project(String key) {
            return projects.computeIfAbsent(key, projectRepository::findByPkey);
        }

        private Optional<User> find(UserRef ref) {
            if (ref.username() != null) {
                return userRepository.findByUsername(ref.username().toLowerCase(Locale.ROOT));
            }
            if (ref.issuer() != null && ref.subject() != null) {
                return identityRepository.findByIssuerAndSubject(ref.issuer(), ref.subject())
                        .map(UserIdentity::getUser).filter(Objects::nonNull);
            }
            if (ref.email() != null) {
                List<User> users = identityRepository.findByAssertedEmail(ref.email().trim().toLowerCase(Locale.ROOT))
                        .stream().map(UserIdentity::getUser).filter(Objects::nonNull).distinct().toList();
                return users.size() == 1 ? Optional.of(users.getFirst()) : Optional.empty();
            }
            return Optional.empty();
        }
    }
}
