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
import org.tbounsiar.kanop.api.dto.CreateDocSpaceRequest;
import org.tbounsiar.kanop.api.dto.DocSpaceDto;
import org.tbounsiar.kanop.api.dto.DocSpaceMemberDto;
import org.tbounsiar.kanop.api.dto.SetDocSpaceMemberRequest;
import org.tbounsiar.kanop.api.dto.UpdateDocSpaceRequest;
import org.tbounsiar.kanop.api.service.DocSpaceService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/doc-spaces")
@RequiredArgsConstructor
public class DocSpaceController {

    private final DocSpaceService spaceService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public List<DocSpaceDto> list() {
        return spaceService.list();
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public DocSpaceDto create(@Valid @RequestBody CreateDocSpaceRequest request) {
        return spaceService.create(request);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/{spaceId}")
    public DocSpaceDto get(@PathVariable Long spaceId) {
        return spaceService.get(spaceId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/{spaceId}")
    public DocSpaceDto update(@PathVariable Long spaceId, @Valid @RequestBody UpdateDocSpaceRequest request) {
        return spaceService.update(spaceId, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/{spaceId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long spaceId) {
        spaceService.delete(spaceId);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/{spaceId}/members")
    public List<DocSpaceMemberDto> members(@PathVariable Long spaceId) {
        return spaceService.members(spaceId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/{spaceId}/members/{userId}")
    public DocSpaceMemberDto setMember(@PathVariable Long spaceId, @PathVariable Long userId,
                                       @Valid @RequestBody SetDocSpaceMemberRequest request) {
        return spaceService.setMember(spaceId, userId, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/{spaceId}/members/{userId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeMember(@PathVariable Long spaceId, @PathVariable Long userId) {
        spaceService.removeMember(spaceId, userId);
    }
}
