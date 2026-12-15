// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.Comparator;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeMap;
import java.util.function.Predicate;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.MemberDto;
import org.tbounsiar.kanop.api.dto.UserSummaryDto;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.ProjectMember;
import org.tbounsiar.kanop.api.model.ProjectRole;
import org.tbounsiar.kanop.api.model.TeamMember;
import org.tbounsiar.kanop.api.model.TeamRole;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.ProjectMemberRepository;
import org.tbounsiar.kanop.api.repository.TeamMemberRepository;

import static org.tbounsiar.kanop.api.model.ProjectRole.PRODUCT_OWNER;
import static org.tbounsiar.kanop.api.model.ProjectRole.SCRUM_MASTER;

/** Members of a project in the merged view (owner, team rows, project rows). No authorization: callers check it. */
@Component
@RequiredArgsConstructor
public class ProjectMembersView {

    private final ProjectMemberRepository projectMemberRepository;
    private final TeamMemberRepository teamMemberRepository;
    private final MappedRows mappedRows;

    public List<MemberDto> list(Project project) {
        User owner = project.getOwner();
        Map<Long, User> users = new TreeMap<>();
        Map<Long, Set<ProjectRole>> roles = new TreeMap<>();
        Map<Long, String> sources = new TreeMap<>();
        Map<Long, TeamRole> teamRoles = new TreeMap<>();
        Predicate<String> managed = mappedRows.snapshot();
        users.put(owner.getId(), owner);
        roles.put(owner.getId(), EnumSet.of(PRODUCT_OWNER, SCRUM_MASTER));
        for (TeamMember row : teamMemberRepository.findWithUserByTeamIdIn(List.of(project.getTeam().getId()))) {
            add(users, roles, sources, managed, row.getUser(), row.getRole().projectRole(), row.getSource());
            teamRoles.put(row.getUser().getId(), row.getRole());
        }
        for (ProjectMember row : projectMemberRepository.findWithUserByProjectId(project.getId())) {
            add(users, roles, sources, managed, row.getUser(), row.getRole(), row.getSource());
        }
        return users.values().stream()
                .sorted(Comparator.comparing(User::getUsername))
                .map(user -> new MemberDto(UserSummaryDto.of(user), roles.get(user.getId()), sources.get(user.getId()),
                        teamRoles.get(user.getId()), user.getId().equals(owner.getId())))
                .toList();
    }

    public Optional<MemberDto> member(Project project, Long userId) {
        return list(project).stream().filter(member -> member.user().id().equals(userId)).findFirst();
    }

    private static void add(Map<Long, User> users, Map<Long, Set<ProjectRole>> roles, Map<Long, String> sources,
                            Predicate<String> managed, User user, ProjectRole role, String source) {
        users.putIfAbsent(user.getId(), user);
        roles.computeIfAbsent(user.getId(), id -> EnumSet.noneOf(ProjectRole.class)).add(role);
        if (managed.test(source)) {
            sources.putIfAbsent(user.getId(), source);
        }
    }
}
