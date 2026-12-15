// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.TeamDto;
import org.tbounsiar.kanop.api.dto.TeamMemberRoleRequest;
import org.tbounsiar.kanop.api.dto.TeamOwnerRequest;
import org.tbounsiar.kanop.api.dto.TeamRequest;
import org.tbounsiar.kanop.api.service.TeamService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/teams")
@RequiredArgsConstructor
public class TeamController {

    private final TeamService teamService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public List<TeamDto> list() {
        return teamService.list();
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public TeamDto create(@Valid @RequestBody TeamRequest request) {
        return teamService.create(request);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/{id}")
    public TeamDto get(@PathVariable Long id) {
        return teamService.get(id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/{id}")
    public TeamDto update(@PathVariable Long id, @Valid @RequestBody TeamRequest request) {
        return teamService.update(id, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        teamService.delete(id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/{id}/members/{userId}")
    public TeamDto setMemberRole(@PathVariable Long id, @PathVariable Long userId,
                                 @Valid @RequestBody TeamMemberRoleRequest request) {
        return teamService.setMemberRole(id, userId, request.role());
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/{id}/members/{userId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeMember(@PathVariable Long id, @PathVariable Long userId) {
        teamService.removeMember(id, userId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/{id}/owner")
    public TeamDto changeOwner(@PathVariable Long id, @Valid @RequestBody TeamOwnerRequest request) {
        return teamService.changeOwner(id, request.userId());
    }
}
