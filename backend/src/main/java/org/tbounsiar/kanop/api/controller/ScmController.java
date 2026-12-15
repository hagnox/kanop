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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.ConnectionAccountDto;
import org.tbounsiar.kanop.api.dto.CreateScmConnectionRequest;
import org.tbounsiar.kanop.api.dto.DevLinkDto;
import org.tbounsiar.kanop.api.dto.LinkRepositoryRequest;
import org.tbounsiar.kanop.api.dto.ScmConnectionDto;
import org.tbounsiar.kanop.api.dto.ScmRepositoryDto;
import org.tbounsiar.kanop.api.dto.ReleaseTagDto;
import org.tbounsiar.kanop.api.dto.ScmRulesDto;
import org.tbounsiar.kanop.api.dto.ScmRulesRequest;
import org.tbounsiar.kanop.api.dto.ScmSettingsDto;
import org.tbounsiar.kanop.api.dto.ScmSettingsRequest;
import org.tbounsiar.kanop.api.dto.UpdateScmConnectionRequest;
import org.tbounsiar.kanop.api.service.DevLinkService;
import org.tbounsiar.kanop.api.service.ScmAccountService;
import org.tbounsiar.kanop.api.service.ScmConnectionService;
import org.tbounsiar.kanop.api.service.ScmRepositoryService;
import org.tbounsiar.kanop.api.service.ReleaseTagService;
import org.tbounsiar.kanop.api.service.ScmSettingsService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/scm")
@RequiredArgsConstructor
public class ScmController {

    private final ScmConnectionService connectionService;
    private final ScmRepositoryService repositoryService;
    private final ScmSettingsService settingsService;
    private final ReleaseTagService releaseTagService;
    private final DevLinkService devLinkService;
    private final ScmAccountService accountService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/connections")
    public List<ScmConnectionDto> connections(@PathVariable Long projectId) {
        return connectionService.list(projectId);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/connections/{id}")
    public ScmConnectionDto connection(@PathVariable Long projectId, @PathVariable Long id) {
        return connectionService.get(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/connections")
    @ResponseStatus(HttpStatus.CREATED)
    public ScmConnectionDto createConnection(@PathVariable Long projectId,
                                             @Valid @RequestBody CreateScmConnectionRequest request) {
        return connectionService.create(projectId, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/connections/{id}")
    public ScmConnectionDto updateConnection(@PathVariable Long projectId, @PathVariable Long id,
                                             @Valid @RequestBody UpdateScmConnectionRequest request) {
        return connectionService.update(projectId, id, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/connections/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteConnection(@PathVariable Long projectId, @PathVariable Long id) {
        connectionService.delete(projectId, id);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/connections/{connectionId}/accounts")
    public List<ConnectionAccountDto> accounts(@PathVariable Long projectId, @PathVariable Long connectionId) {
        return accountService.list(projectId, connectionId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/connections/{connectionId}/accounts/{accountId}/confirm")
    public ConnectionAccountDto confirmAccount(@PathVariable Long projectId, @PathVariable Long connectionId,
                                               @PathVariable Long accountId) {
        return accountService.confirm(projectId, connectionId, accountId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/connections/{connectionId}/accounts/{accountId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeAccount(@PathVariable Long projectId, @PathVariable Long connectionId,
                              @PathVariable Long accountId) {
        accountService.remove(projectId, connectionId, accountId);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/repositories")
    public List<ScmRepositoryDto> repositories(@PathVariable Long projectId) {
        return repositoryService.list(projectId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/repositories")
    @ResponseStatus(HttpStatus.CREATED)
    public ScmRepositoryDto linkRepository(@PathVariable Long projectId,
                                           @Valid @RequestBody LinkRepositoryRequest request) {
        return repositoryService.link(projectId, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/repositories/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unlinkRepository(@PathVariable Long projectId, @PathVariable Long id) {
        repositoryService.unlink(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/repositories/{id}/issue-sync")
    public ScmRepositoryDto startIssueSync(@PathVariable Long projectId, @PathVariable Long id) {
        return repositoryService.startIssueSync(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/repositories/{id}/issue-sync")
    public ScmRepositoryDto stopIssueSync(@PathVariable Long projectId, @PathVariable Long id) {
        return repositoryService.stopIssueSync(projectId, id);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/settings")
    public ScmSettingsDto settings(@PathVariable Long projectId) {
        return settingsService.get(projectId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/settings")
    public ScmSettingsDto updateSettings(@PathVariable Long projectId, @Valid @RequestBody ScmSettingsRequest request) {
        return settingsService.update(projectId, request);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/release-tags")
    public List<ReleaseTagDto> releaseTags(@PathVariable Long projectId,
                                           @RequestParam(required = false) Long releaseId) {
        return releaseTagService.list(projectId, releaseId);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/rules")
    public ScmRulesDto rules(@PathVariable Long projectId) {
        return settingsService.rules(projectId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/rules")
    public ScmRulesDto updateRules(@PathVariable Long projectId, @RequestBody ScmRulesRequest request) {
        return settingsService.updateRules(projectId, request);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/stories/{storyId}/dev-links")
    public List<DevLinkDto> storyLinks(@PathVariable Long projectId, @PathVariable Long storyId) {
        return devLinkService.forStory(projectId, storyId);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/tasks/{taskId}/dev-links")
    public List<DevLinkDto> taskLinks(@PathVariable Long projectId, @PathVariable Long taskId) {
        return devLinkService.forTask(projectId, taskId);
    }
}
