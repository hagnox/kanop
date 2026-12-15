// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.ProjectAppDto;
import org.tbounsiar.kanop.api.service.ProjectAppService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/apps")
@RequiredArgsConstructor
public class ProjectAppController {

    private final ProjectAppService apps;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public List<ProjectAppDto> list(@PathVariable Long projectId) {
        return apps.list(projectId);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/{appId}")
    public ProjectAppDto get(@PathVariable Long projectId, @PathVariable String appId) {
        return apps.get(projectId, appId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{appId}/enable")
    public ProjectAppDto enable(@PathVariable Long projectId, @PathVariable String appId) {
        return apps.enable(projectId, appId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{appId}/disable")
    public ProjectAppDto disable(@PathVariable Long projectId, @PathVariable String appId) {
        return apps.disable(projectId, appId);
    }
}
