// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.service.ProjectExportService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/export")
@RequiredArgsConstructor
public class ProjectExportController {

    private final ProjectExportService exports;

    // Written straight to the response: a project with its files can weigh hundreds of MiB. Access and the project
    // document are checked before the first byte, so a refusal is still a JSON error; a file that fails to read
    // later can only cut the download short.
    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public void export(@PathVariable Long projectId, HttpServletResponse response) throws IOException {
        String fileName = exports.fileName(projectId);
        response.setContentType("application/zip");
        response.setHeader(HttpHeaders.CONTENT_DISPOSITION,
                ContentDisposition.attachment().filename(fileName, StandardCharsets.UTF_8).build().toString());
        response.setHeader(HttpHeaders.CACHE_CONTROL, CacheControl.noStore().getHeaderValue());
        response.setHeader("X-Content-Type-Options", "nosniff");
        try {
            exports.write(projectId, response.getOutputStream());
        } catch (RuntimeException exception) {
            if (!response.isCommitted()) {
                response.reset();
            }
            throw exception;
        }
    }
}
