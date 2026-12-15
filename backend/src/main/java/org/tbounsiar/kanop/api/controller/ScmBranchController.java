// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.CreateBranchesRequest;
import org.tbounsiar.kanop.api.dto.StoryBranchDto;
import org.tbounsiar.kanop.api.service.ScmBranchService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/stories/{storyId}/scm")
@RequiredArgsConstructor
public class ScmBranchController {

    private final ScmBranchService branchService;

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/branches")
    public List<StoryBranchDto> createBranches(@PathVariable Long projectId, @PathVariable Long storyId,
                                               @Valid @RequestBody(required = false) CreateBranchesRequest request) {
        return branchService.createStoryBranches(projectId, storyId, request);
    }
}
