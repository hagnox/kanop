// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.ScimGroup;
import org.tbounsiar.kanop.api.dto.ScimListResponse;
import org.tbounsiar.kanop.api.dto.ScimMeta;
import org.tbounsiar.kanop.api.dto.ScimSchemas;
import org.tbounsiar.kanop.api.exception.ScimException;
import org.tbounsiar.kanop.api.model.AuditAction;
import org.tbounsiar.kanop.api.model.Team;
import org.tbounsiar.kanop.api.model.TeamMember;
import org.tbounsiar.kanop.api.model.TeamRole;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.TeamMemberRepository;
import org.tbounsiar.kanop.api.repository.TeamRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.config.KanopProperties;
import tools.jackson.databind.JsonNode;

// SCIM Groups are the teams a directory created (Team.provisioned), owned by the token's administrator. Their
// members are team rows with the source scim: the directory adds and removes them, team managers cannot while a token
// with the SCIM scope is active (MappedRows). Rows added by hand are not listed as members and stay as they are,
// except the manual row of a user the directory adds, which the directory takes over with its role.
@Service
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class ScimGroupService {

    static final String RESOURCE_TYPE = "Group";
    static final String ENDPOINT = "/Groups";
    private static final Set<String> FILTERS = Set.of("displayName", "externalId");
    private static final int NAME_LENGTH = 255;

    private final TeamRepository teamRepository;
    private final TeamMemberRepository teamMemberRepository;
    private final ProjectRepository projectRepository;
    private final UserRepository userRepository;
    private final TeamMemberships memberships;
    private final AuditTrail auditTrail;
    private final KanopProperties properties;

    @Transactional(readOnly = true)
    public ScimListResponse<ScimGroup> list(String filter, Integer startIndex, Integer count,
                                            String excludedAttributes) {
        ScimFilter criterion = ScimFilter.parse(filter, ScimSchemas.GROUP, FILTERS);
        ScimPage page = ScimPage.of(startIndex, count, Sort.by("id"));
        Function<Team, ScimGroup> view = team -> view(resource(team), excludedAttributes);
        if (criterion == null) {
            Page<Team> teams = teamRepository.findByProvisionedTrue(page);
            List<ScimGroup> resources = page.count() == 0 ? List.of() : teams.map(view).getContent();
            return ScimListResponse.of(teams.getTotalElements(), page.startIndex(), resources);
        }
        Optional<Team> match = criterion.attribute().equals("displayName")
                ? teamRepository.findByProvisionedTrueAndNameIgnoreCase(criterion.value().strip())
                : teamRepository.findByProvisionedTrueAndExternalId(criterion.value());
        List<ScimGroup> resources = page.startIndex() > 1 || page.count() == 0
                ? List.of() : match.map(view).stream().toList();
        return ScimListResponse.of(match.isPresent() ? 1 : 0, page.startIndex(), resources);
    }

    @Transactional(readOnly = true)
    public ScimGroup get(String id, String excludedAttributes) {
        return view(resource(find(id)), excludedAttributes);
    }

    @Transactional
    public ScimGroup create(JsonNode body) {
        ScimGroupAttributes attributes = ScimGroupAttributes.fromResource(body, null);
        String name = requireName(attributes.displayName);
        requireFreeExternalId(attributes.externalId, null);
        Team team = memberships.create(name, null, userRepository.getReferenceById(CurrentUser.id()));
        team.setProvisioned(true);
        team.setExternalId(attributes.externalId);
        teamRepository.saveAndFlush(team);
        setMembers(team, attributes.members);
        return resource(team);
    }

    @Transactional
    public ScimGroup replace(String id, JsonNode body) {
        Team team = find(id);
        return update(team, ScimGroupAttributes.fromResource(body, attributes(team)));
    }

    @Transactional
    public ScimGroup patch(String id, JsonNode body) {
        Team team = find(id);
        ScimGroupAttributes attributes = attributes(team);
        ScimPatchOperation.parse(body).forEach(attributes::apply);
        return update(team, attributes);
    }

    // The projects of a team hold its work: the directory cannot take them away with the group.
    @Transactional
    public void delete(String id) {
        Team team = find(id);
        if (projectRepository.existsByTeamId(team.getId())) {
            throw new ScimException(HttpStatus.CONFLICT, null, "The team " + team.getName()
                    + " has projects: move them to another team or delete them in Kanop first");
        }
        teamRepository.delete(team);
    }

    private ScimGroup update(Team team, ScimGroupAttributes attributes) {
        String name = requireName(attributes.displayName);
        requireFreeExternalId(attributes.externalId, team.getId());
        if (!name.equals(team.getName())) {
            memberships.rename(team, name, team.getDescription());
        }
        team.setExternalId(attributes.externalId);
        teamRepository.saveAndFlush(team);
        setMembers(team, attributes.members);
        return resource(team);
    }

    private void setMembers(Team team, Set<String> values) {
        Set<Long> wanted = new LinkedHashSet<>();
        for (String value : values) {
            wanted.add(ScimPaths.id(value).orElseThrow(() -> unknownMember(value)));
        }
        Map<Long, TeamMember> current = teamMemberRepository
                .findWithUserByTeamIdAndSource(team.getId(), TeamMember.SCIM_SOURCE).stream()
                .collect(Collectors.toMap(row -> row.getUser().getId(), Function.identity()));
        for (TeamMember row : current.values()) {
            if (!wanted.contains(row.getUser().getId())) {
                String username = row.getUser().getUsername();
                memberships.removeManaged(team, row);
                auditTrail.record(AuditAction.TEAM_MEMBER_REMOVED, AuditTarget.team(team), username);
            }
        }
        Map<Long, TeamMember> others = new HashMap<>();
        teamMemberRepository.findByTeamId(team.getId()).forEach(row -> others.put(row.getUser().getId(), row));
        Set<Long> added = wanted.stream().filter(userId -> !current.containsKey(userId))
                .collect(Collectors.toCollection(LinkedHashSet::new));
        Map<Long, User> users = userRepository.findAllById(added).stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));
        for (Long userId : added) {
            User user = Optional.ofNullable(users.get(userId))
                    .orElseThrow(() -> unknownMember(String.valueOf(userId)));
            TeamMember existing = others.get(userId);
            // The owner stays the manual Scrum Master; a row of a scripting mapping stays that mapping's. A disabled
            // account gets no access: a directory pushes the whole member list, so it is skipped rather than refused.
            if (team.getOwner().getId().equals(userId) || (existing != null && existing.getSource() != null)
                    || !user.isActive()) {
                continue;
            }
            TeamRole role = existing == null ? TeamRole.TEAM_MEMBER : existing.getRole();
            memberships.assign(team, user, role, TeamMember.SCIM_SOURCE);
            auditTrail.record(AuditAction.TEAM_MEMBER_SET, AuditTarget.team(team), user.getUsername() + ": " + role);
        }
    }

    private static ScimException unknownMember(String value) {
        return ScimException.badRequest(ScimException.INVALID_VALUE,
                "Member " + value + " is not the id of a Kanop user: provision the user first");
    }

    private static String requireName(String displayName) {
        String name = displayName == null ? "" : displayName.strip();
        if (name.isEmpty() || name.length() > NAME_LENGTH) {
            throw ScimException.badRequest(ScimException.INVALID_VALUE,
                    "displayName is required, " + NAME_LENGTH + " characters at most");
        }
        return name;
    }

    private void requireFreeExternalId(String externalId, Long ownId) {
        if (externalId != null) {
            ScimException.requireUnused(teamRepository.findByExternalId(externalId).map(Team::getId), ownId,
                    "externalId " + externalId + " is already used by another group");
        }
    }

    private Team find(String id) {
        return ScimPaths.id(id).flatMap(teamRepository::findByProvisionedTrueAndId)
                .orElseThrow(() -> ScimException.notFound(RESOURCE_TYPE + " " + id + " not found"));
    }

    private ScimGroupAttributes attributes(Team team) {
        ScimGroupAttributes attributes = new ScimGroupAttributes();
        attributes.displayName = team.getName();
        attributes.externalId = team.getExternalId();
        teamMemberRepository.findWithUserByTeamIdAndSource(team.getId(), TeamMember.SCIM_SOURCE)
                .forEach(row -> attributes.members.add(String.valueOf(row.getUser().getId())));
        return attributes;
    }

    private ScimGroup resource(Team team) {
        String baseUrl = properties.publicBaseUrl();
        List<ScimMeta.Reference> members = teamMemberRepository
                .findWithUserByTeamIdAndSource(team.getId(), TeamMember.SCIM_SOURCE).stream()
                .map(row -> new ScimMeta.Reference(String.valueOf(row.getUser().getId()),
                        ScimPaths.location(baseUrl, ScimUserService.ENDPOINT, row.getUser().getId()),
                        row.getUser().getUsername()))
                .toList();
        return new ScimGroup(List.of(ScimSchemas.GROUP), String.valueOf(team.getId()), team.getExternalId(),
                team.getName(), members, new ScimMeta(RESOURCE_TYPE, team.getCreatedAt(), team.getUpdatedAt(),
                ScimPaths.location(baseUrl, ENDPOINT, team.getId())));
    }

    // Entra ID reads groups with excludedAttributes=members: a large team then costs no member list.
    private static ScimGroup view(ScimGroup group, String excludedAttributes) {
        if (excludedAttributes == null) {
            return group;
        }
        boolean withoutMembers = Set.of(excludedAttributes.strip().toLowerCase(Locale.ROOT).split("\\s*,\\s*"))
                .contains("members");
        return withoutMembers ? group.withoutMembers() : group;
    }
}
