// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.function.Predicate;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.TeamDto;
import org.tbounsiar.kanop.api.dto.TeamMemberDto;
import org.tbounsiar.kanop.api.dto.TeamProjectDto;
import org.tbounsiar.kanop.api.dto.UserSummaryDto;
import org.tbounsiar.kanop.api.model.Team;
import org.tbounsiar.kanop.api.model.TeamMember;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.TeamMemberRepository;

@Component
@RequiredArgsConstructor
public class TeamAssembler {

    private final ProjectRepository projectRepository;
    private final TeamMemberRepository teamMemberRepository;
    private final MappedRows mappedRows;
    private final TeamVelocity velocity;

    public TeamDto toDto(Team team) {
        return toDtos(List.of(team)).getFirst();
    }

    // Projects and members of all listed teams load in two queries.
    public List<TeamDto> toDtos(List<Team> teams) {
        if (teams.isEmpty()) {
            return List.of();
        }
        List<Long> ids = teams.stream().map(Team::getId).toList();
        Map<Long, List<TeamProjectDto>> projects = projectRepository.findByTeamIdIn(ids).stream()
                .collect(Collectors.groupingBy(project -> project.getTeam().getId(),
                        Collectors.mapping(TeamProjectDto::of, Collectors.toList())));
        Predicate<String> managed = mappedRows.snapshot();
        Map<Long, List<TeamMemberDto>> members = teamMemberRepository.findWithUserByTeamIdIn(ids).stream()
                .sorted(Comparator.comparing((TeamMember row) -> row.getUser().getUsername()))
                .collect(Collectors.groupingBy(row -> row.getTeam().getId(),
                        Collectors.mapping(row -> toMemberDto(row, managed), Collectors.toList())));
        return teams.stream()
                .map(team -> new TeamDto(team.getId(), team.getName(), team.getDescription(),
                        UserSummaryDto.of(team.getOwner()), velocity.of(team.getId()),
                        projects.getOrDefault(team.getId(), List.of()), members.getOrDefault(team.getId(), List.of())))
                .toList();
    }

    private static TeamMemberDto toMemberDto(TeamMember row, Predicate<String> managed) {
        return new TeamMemberDto(UserSummaryDto.of(row.getUser()), row.getRole(),
                managed.test(row.getSource()) ? row.getSource() : null);
    }

    // The view of readers outside the team: no members, no velocity, only the given projects.
    public TeamDto reduced(Team team, List<TeamProjectDto> readable) {
        return new TeamDto(team.getId(), team.getName(), team.getDescription(), UserSummaryDto.of(team.getOwner()),
                null, readable, List.of());
    }
}
