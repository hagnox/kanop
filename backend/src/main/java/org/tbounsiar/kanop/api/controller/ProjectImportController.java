// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import jakarta.validation.Valid;
import java.io.InputStream;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.ProjectDto;
import org.tbounsiar.kanop.api.dto.ProjectImportPreview;
import org.tbounsiar.kanop.api.dto.ProjectImportRequest;
import org.tbounsiar.kanop.api.service.ProjectImportService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/project-imports")
@RequiredArgsConstructor
public class ProjectImportController {

    private final ProjectImportService imports;

    // The file is the raw request body, not a multipart part, so the multipart size limit does not apply: the
    // service counts the bytes while copying them and stops at kanop.import.max-size.
    @AccessLevel(TokenLevel.WRITE)
    @PostMapping
    public ProjectImportPreview upload(InputStream body) {
        return imports.upload(body);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{importId}")
    @ResponseStatus(HttpStatus.CREATED)
    public ProjectDto create(@PathVariable UUID importId, @Valid @RequestBody ProjectImportRequest request) {
        return imports.create(importId, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/{importId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancel(@PathVariable UUID importId) {
        imports.cancel(importId);
    }
}
