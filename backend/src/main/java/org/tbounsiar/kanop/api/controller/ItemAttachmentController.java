// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import java.io.IOException;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.tbounsiar.kanop.api.dto.ItemAttachmentDto;
import org.tbounsiar.kanop.api.model.AttachmentTargetType;
import org.tbounsiar.kanop.api.service.ItemAttachmentService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/projects/{projectId}")
@RequiredArgsConstructor
public class ItemAttachmentController {

    private static final String TARGET_ATTACHMENTS = "/{targets:" + AttachmentTargetType.PATH_SEGMENTS
            + "}/{targetId}/attachments";

    private final ItemAttachmentService attachmentService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping(TARGET_ATTACHMENTS)
    public List<ItemAttachmentDto> list(@PathVariable Long projectId, @PathVariable String targets,
                                        @PathVariable Long targetId) {
        return attachmentService.list(projectId, AttachmentTargetType.ofPath(targets), targetId);
    }

    // The part's content type is ignored: the type is read from the bytes. Its file name becomes the shown name.
    @AccessLevel(TokenLevel.WRITE)
    @PostMapping(path = TARGET_ATTACHMENTS, consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public ItemAttachmentDto add(@PathVariable Long projectId, @PathVariable String targets,
                                 @PathVariable Long targetId, @RequestPart("file") MultipartFile file)
            throws IOException {
        return attachmentService.add(projectId, AttachmentTargetType.ofPath(targets), targetId,
                file.getOriginalFilename(), file.getBytes());
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/attachments/{attachmentId}/content")
    public ResponseEntity<byte[]> content(@PathVariable Long projectId, @PathVariable Long attachmentId) {
        ItemAttachmentService.File file = attachmentService.get(projectId, attachmentId);
        return DownloadResponses.of(file.content(), file.attachment().contentType(), file.sha256(),
                file.attachment().name());
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/attachments/{attachmentId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long projectId, @PathVariable Long attachmentId) {
        attachmentService.delete(projectId, attachmentId);
    }
}
