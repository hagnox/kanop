// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import jakarta.validation.Valid;
import java.util.List;
import java.util.Locale;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.CreateProjectRequest;
import org.tbounsiar.kanop.api.dto.MemberDto;
import org.tbounsiar.kanop.api.dto.ProjectDto;
import org.tbounsiar.kanop.api.dto.ProjectSummaryDto;
import org.tbounsiar.kanop.api.dto.ProjectTeamRequest;
import org.tbounsiar.kanop.api.dto.TeamDto;
import org.tbounsiar.kanop.api.dto.UpdateMemberRolesRequest;
import org.tbounsiar.kanop.api.dto.UpdateProjectRequest;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.service.ProjectMemberService;
import org.tbounsiar.kanop.api.service.ProjectService;
import org.tbounsiar.kanop.api.service.SampleProjectService;
import org.tbounsiar.kanop.api.service.TeamService;
import org.tbounsiar.kanop.api.service.ProjectService.Scope;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/projects")
@RequiredArgsConstructor
public class ProjectController {

    private final ProjectService projectService;
    private final ProjectMemberService memberService;
    private final TeamService teamService;
    private final SampleProjectService sampleProjectService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public List<ProjectSummaryDto> list(@RequestParam(defaultValue = "mine") String scope) {
        return projectService.list(parseScope(scope));
    }

    private static Scope parseScope(String value) {
        return switch (value.toLowerCase(Locale.ROOT)) {
            case "mine" -> Scope.MINE;
            case "public" -> Scope.PUBLIC;
            default -> throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    "The scope must be mine or public");
        };
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ProjectDto create(@Valid @RequestBody CreateProjectRequest request) {
        return projectService.create(request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/sample")
    @ResponseStatus(HttpStatus.CREATED)
    public ProjectDto createSample() {
        return sampleProjectService.create();
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/{id}")
    public ProjectDto get(@PathVariable Long id) {
        return projectService.get(id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/{id}")
    public ProjectDto update(@PathVariable Long id, @Valid @RequestBody UpdateProjectRequest request) {
        return projectService.update(id, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        projectService.delete(id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{id}/archive")
    public ProjectDto archive(@PathVariable Long id) {
        return projectService.archive(id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{id}/unarchive")
    public ProjectDto unarchive(@PathVariable Long id) {
        return projectService.unarchive(id);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/{id}/members")
    public List<MemberDto> members(@PathVariable Long id) {
        return memberService.list(id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/{id}/members/{userId}")
    public MemberDto setRoles(@PathVariable Long id, @PathVariable Long userId,
                              @Valid @RequestBody UpdateMemberRolesRequest request) {
        return memberService.setRoles(id, userId, request.roles());
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/{id}/members/{userId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeMember(@PathVariable Long id, @PathVariable Long userId) {
        memberService.remove(id, userId);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/{id}/team")
    public TeamDto team(@PathVariable Long id) {
        return teamService.getOfProject(id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/{id}/team")
    public TeamDto changeTeam(@PathVariable Long id, @Valid @RequestBody ProjectTeamRequest request) {
        return teamService.changeProjectTeam(id, request.teamId());
    }
}
