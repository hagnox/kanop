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
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.tbounsiar.kanop.api.dto.DocAttachmentDto;
import org.tbounsiar.kanop.api.model.DocAttachmentKind;
import org.tbounsiar.kanop.api.model.DocContainer;
import org.tbounsiar.kanop.api.service.DocAttachmentService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

/** Files attached to the pages of a documentation space, served under the space like those of a project. */
@RestController
@RequestMapping("/api/v1/doc-spaces/{spaceId}")
@RequiredArgsConstructor
public class DocSpaceAttachmentController {

    private final DocAttachmentService attachmentService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/pages/{pageId}/attachments")
    public List<DocAttachmentDto> list(@PathVariable Long spaceId, @PathVariable Long pageId) {
        return attachmentService.list(DocContainer.space(spaceId), pageId);
    }

    // The part's content type is ignored: the type is read from the bytes. Its file name becomes the shown name.
    @AccessLevel(TokenLevel.WRITE)
    @PostMapping(path = "/pages/{pageId}/attachments", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public DocAttachmentDto add(@PathVariable Long spaceId, @PathVariable Long pageId,
                                @RequestPart("file") MultipartFile file, @RequestParam DocAttachmentKind kind)
            throws IOException {
        return attachmentService.add(DocContainer.space(spaceId), pageId, kind, file.getOriginalFilename(), file.getBytes());
    }

    // The current version is the one in the contentUrl of the attachment DTOs.
    @AccessLevel(TokenLevel.READ)
    @GetMapping("/attachments/{attachmentId}/content")
    public ResponseEntity<byte[]> content(@PathVariable Long spaceId, @PathVariable Long attachmentId,
                                          @RequestParam(required = false) String v) {
        return ImageResponses.of(attachmentService.get(DocContainer.space(spaceId), attachmentId).content(), v,
                ImageResponses.Visibility.PRIVATE, ImageResponses.IMAGE_POLICY);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping(path = "/attachments/{attachmentId}/content", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public DocAttachmentDto replace(@PathVariable Long spaceId, @PathVariable Long attachmentId,
                                    @RequestPart("file") MultipartFile file) throws IOException {
        return attachmentService.replace(DocContainer.space(spaceId), attachmentId, file.getBytes());
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/attachments/{attachmentId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long spaceId, @PathVariable Long attachmentId) {
        attachmentService.delete(DocContainer.space(spaceId), attachmentId);
    }
}
