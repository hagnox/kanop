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
import org.tbounsiar.kanop.api.dto.DocPageDiffDto;
import org.tbounsiar.kanop.api.dto.DocPageDto;
import org.tbounsiar.kanop.api.dto.DocPageVersionDto;
import org.tbounsiar.kanop.api.dto.DocPageVersionSummaryDto;
import org.tbounsiar.kanop.api.dto.RestoreDocPageVersionRequest;
import org.tbounsiar.kanop.api.model.DocContainer;
import org.tbounsiar.kanop.api.service.DocPageHistoryService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/docs/pages/{pageId}")
@RequiredArgsConstructor
public class DocPageHistoryController {

    private final DocPageHistoryService historyService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/versions")
    public List<DocPageVersionSummaryDto> list(@PathVariable Long projectId, @PathVariable Long pageId) {
        return historyService.list(DocContainer.project(projectId), pageId);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/versions/{number}")
    public DocPageVersionDto get(@PathVariable Long projectId, @PathVariable Long pageId,
                                 @PathVariable int number) {
        return historyService.get(DocContainer.project(projectId), pageId, number);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/diff")
    public DocPageDiffDto compare(@PathVariable Long projectId, @PathVariable Long pageId,
                                  @RequestParam int from, @RequestParam int to) {
        return historyService.compare(DocContainer.project(projectId), pageId, from, to);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/versions/{number}/restore")
    public DocPageDto restore(@PathVariable Long projectId, @PathVariable Long pageId, @PathVariable int number,
                              @Valid @RequestBody RestoreDocPageVersionRequest request) {
        return historyService.restore(DocContainer.project(projectId), pageId, number, request);
    }
}
