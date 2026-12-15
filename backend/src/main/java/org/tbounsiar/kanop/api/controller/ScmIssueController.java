// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.ForgeIssuePageDto;
import org.tbounsiar.kanop.api.dto.ImportIssuesRequest;
import org.tbounsiar.kanop.api.dto.IssueImportResultDto;
import org.tbounsiar.kanop.api.service.IssueImportService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;
import org.tbounsiar.kanop.scm.IssueQuery.IssueFilter;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/scm/repositories/{repositoryId}/issues")
@RequiredArgsConstructor
public class ScmIssueController {

    private final IssueImportService importService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public ForgeIssuePageDto issues(@PathVariable Long projectId, @PathVariable Long repositoryId,
                                    @RequestParam(required = false) IssueFilter state,
                                    @RequestParam(required = false) String label,
                                    @RequestParam(required = false) Integer page,
                                    @RequestParam(required = false) Integer perPage) {
        return importService.list(projectId, repositoryId, state, label, page, perPage);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/import")
    public List<IssueImportResultDto> importIssues(@PathVariable Long projectId, @PathVariable Long repositoryId,
                                                   @Valid @RequestBody ImportIssuesRequest request) {
        return importService.importIssues(projectId, repositoryId, request);
    }
}
