// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.AuditEventDto;
import org.tbounsiar.kanop.api.dto.AuditQuery;
import org.tbounsiar.kanop.api.dto.PageDto;
import org.tbounsiar.kanop.api.model.AuditAction;
import org.tbounsiar.kanop.api.model.AuditOutcome;
import org.tbounsiar.kanop.api.service.AdminAuditService;
import org.tbounsiar.kanop.api.service.AuditExport;
import org.tbounsiar.kanop.api.service.AuditExportFormat;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/admin/audit-events")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class AdminAuditController {

    private final AdminAuditService service;
    private final AuditExport export;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public PageDto<AuditEventDto> list(@RequestParam(required = false) LocalDate from,
                                       @RequestParam(required = false) LocalDate to,
                                       @RequestParam(required = false) String actor,
                                       @RequestParam(required = false) AuditAction action,
                                       @RequestParam(required = false) AuditOutcome outcome,
                                       @RequestParam(defaultValue = "0") int page,
                                       @RequestParam(defaultValue = "20") int size) {
        return service.list(new AuditQuery(from, to, actor, action, outcome), page, size);
    }

    // Written straight to the response, batch by batch, in the request thread: the security context stays
    // that of the request, and a refusal is still a JSON error before anything is sent.
    @AccessLevel(TokenLevel.READ)
    @GetMapping("/export")
    public void export(@RequestParam(required = false) LocalDate from,
                       @RequestParam(required = false) LocalDate to,
                       @RequestParam(required = false) String actor,
                       @RequestParam(required = false) AuditAction action,
                       @RequestParam(required = false) AuditOutcome outcome,
                       @RequestParam AuditExportFormat format,
                       HttpServletResponse response) throws IOException {
        response.setContentType(format.mediaType().toString());
        response.setHeader(HttpHeaders.CONTENT_DISPOSITION,
                ContentDisposition.attachment().filename(export.fileName(format)).build().toString());
        try {
            export.write(new AuditQuery(from, to, actor, action, outcome), format, response.getOutputStream());
        } catch (RuntimeException exception) {
            // Before the first byte is sent the error can still go out as a plain error, not as the attachment.
            if (!response.isCommitted()) {
                response.reset();
            }
            throw exception;
        }
    }
}
