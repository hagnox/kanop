// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.tbounsiar.kanop.api.dto.DocAttachmentDto;
import org.tbounsiar.kanop.api.dto.StoredImage;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.DocAttachment;
import org.tbounsiar.kanop.api.model.DocAttachmentContent;
import org.tbounsiar.kanop.api.model.DocAttachmentKind;
import org.tbounsiar.kanop.api.model.DocContainer;
import org.tbounsiar.kanop.api.model.DocPage;
import org.tbounsiar.kanop.api.model.DocSpace;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.DocAttachmentContentRepository;
import org.tbounsiar.kanop.api.repository.DocAttachmentRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.common.Hashes;
import org.tbounsiar.kanop.common.ReadOnlyTransaction;
import org.tbounsiar.kanop.config.security.DrawioOrigin;

/**
 * Files attached to the documentation pages of a project or a space: PNG and JPEG images, draw.io diagrams. Read by
 * whoever reads the container, written by those who write its pages. Files are cleaned before the write transaction
 * opens (waiting for a decode permit must not hold a database connection); the quotas are then checked under the
 * container lock, so two uploads cannot both take the last place. A space has the quota of a project. draw.io needs
 * the doc-diagrams app in a project; a space has no apps, so diagrams are always allowed there.
 */
@Service
public class DocAttachmentService {

    public static final int MAX_PER_PAGE = 200;

    private final DocPages pages;
    private final DocAttachmentRepository attachmentRepository;
    private final DocAttachmentContentRepository contentRepository;
    private final AttachmentQuota quota;
    private final UserRepository userRepository;
    private final DocAttachmentSanitizer sanitizer;
    private final DrawioOrigin drawio;
    private final ProjectApps apps;
    private final TransactionTemplate transaction;
    private final ReadOnlyTransaction readOnly;

    public DocAttachmentService(DocPages pages, DocAttachmentRepository attachmentRepository,
                                DocAttachmentContentRepository contentRepository, AttachmentQuota quota,
                                UserRepository userRepository,
                                DocAttachmentSanitizer sanitizer, DrawioOrigin drawio, ProjectApps apps,
                                PlatformTransactionManager transactions, ReadOnlyTransaction readOnly) {
        this.pages = pages;
        this.attachmentRepository = attachmentRepository;
        this.contentRepository = contentRepository;
        this.quota = quota;
        this.userRepository = userRepository;
        this.sanitizer = sanitizer;
        this.drawio = drawio;
        this.apps = apps;
        this.transaction = new TransactionTemplate(transactions);
        this.readOnly = readOnly;
    }

    /** A stored file with its metadata. */
    public record File(DocAttachmentDto attachment, StoredImage content) {
    }

    @PreAuthorize("@docAccess.visible(#container)")
    @Transactional(readOnly = true)
    public List<DocAttachmentDto> list(DocContainer container, Long pageId) {
        DocPage page = pages.find(container, pageId);
        return attachmentRepository.findByPage(page.getId()).stream().map(DocAttachmentDto::of).toList();
    }

    @PreAuthorize("@docAccess.visible(#container)")
    @Transactional(readOnly = true)
    public File get(DocContainer container, Long attachmentId) {
        DocAttachment attachment = find(container, attachmentId);
        DocAttachmentContent content = contentRepository.findById(attachment.getId())
                .orElseThrow(DocAttachmentService::notFound);
        return new File(DocAttachmentDto.of(attachment),
                new StoredImage(content.getContent(), attachment.getContentType(), attachment.getSha256()));
    }

    @PreAuthorize("@docAccess.visible(#container) and @docAccess.writable(#container)")
    public DocAttachmentDto add(DocContainer container, Long pageId, DocAttachmentKind kind, String name, byte[] bytes) {
        if (kind == null) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    "The kind must be IMAGE or DRAWIO");
        }
        Target target = new Target(container, pageId, null, AttachmentNames.clean(name, kind));
        readOnly.execute(() -> pages.find(container, pageId));
        return kind == DocAttachmentKind.DRAWIO ? writeDiagram(target, bytes) : write(target, kind, bytes);
    }

    /** Replaces the content of an attachment, keeping its kind and name. */
    @PreAuthorize("@docAccess.visible(#container) and @docAccess.writable(#container)")
    public DocAttachmentDto replace(DocContainer container, Long attachmentId, byte[] bytes) {
        DocAttachmentKind kind = readOnly.execute(() -> find(container, attachmentId).getKind());
        Target target = new Target(container, null, attachmentId, null);
        return kind == DocAttachmentKind.DRAWIO ? writeDiagram(target, bytes) : write(target, kind, bytes);
    }

    @PreAuthorize("@docAccess.visible(#container) and @docAccess.writable(#container)")
    @Transactional
    public void delete(DocContainer container, Long attachmentId) {
        attachmentRepository.delete(find(container, attachmentId));
    }

    public static ApiRuntimeException notFound() {
        return new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.DOC_ATTACHMENT_NOT_FOUND);
    }

    // pageId for a new attachment, attachmentId for a replacement.
    private record Target(DocContainer container, Long pageId, Long attachmentId, String name) {
    }

    // Every write of a draw.io diagram, new or replaced, goes through here: the place for the rules that apply to
    // diagrams only.
    private DocAttachmentDto writeDiagram(Target target, byte[] bytes) {
        if (drawio.origin() == null) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.DOC_DRAWIO_DISABLED,
                    "draw.io is not enabled on this server");
        }
        if (!target.container().isSpace()) {
            apps.requireActive(target.container().projectId(), DocDiagramsApp.ID);
        }
        return write(target, DocAttachmentKind.DRAWIO, bytes);
    }

    private DocAttachmentDto write(Target target, DocAttachmentKind kind, byte[] bytes) {
        SanitizedImage clean = sanitizer.sanitize(kind, bytes);
        return transaction.execute(status -> {
            DocContainer container = target.container();
            Project project = container.isSpace() ? null : pages.lockProject(container.projectId());
            DocSpace space = container.isSpace() ? pages.lockSpace(container.spaceId()) : null;
            DocAttachment attachment;
            DocAttachmentContent content;
            long others;
            Long ownerId;
            long ownerOthers;
            if (target.attachmentId() == null) {
                DocPage page = pages.find(container, target.pageId());
                if (attachmentRepository.countByPageId(page.getId()) >= MAX_PER_PAGE) {
                    throw quotaExceeded("A page holds at most " + MAX_PER_PAGE + " attachments");
                }
                attachment = new DocAttachment();
                attachment.setProject(project);
                attachment.setSpace(space);
                attachment.setPage(page);
                attachment.setKind(kind);
                attachment.setName(target.name());
                attachment.setCreatedBy(userRepository.getReferenceById(CurrentUser.id()));
                attachment.setChargedTo(attachment.getCreatedBy());
                content = new DocAttachmentContent();
                others = quota.used(container);
                ownerId = CurrentUser.id();
                ownerOthers = quota.chargedTo(ownerId);
            } else {
                attachment = find(container, target.attachmentId());
                content = contentRepository.findById(attachment.getId()).orElseGet(DocAttachmentContent::new);
                others = quota.used(container) - attachment.getSize();
                // A replacement keeps counting against the storage the file was charged to.
                ownerId = attachment.getChargedTo() == null ? null : attachment.getChargedTo().getId();
                ownerOthers = ownerId == null ? 0 : quota.chargedTo(ownerId) - attachment.getSize();
            }
            if (AttachmentQuota.exceeds(others, clean.content().length)) {
                throw quotaExceeded("The attachments of a project (documentation and work items) or of a space must"
                        + " not exceed " + AttachmentQuota.limitText());
            }
            if (ownerId != null) {
                quota.requireUserRoom(ownerOthers, clean.content().length, Code.DOC_QUOTA_EXCEEDED);
            }
            User author = userRepository.getReferenceById(CurrentUser.id());
            attachment.setContentType(clean.mediaType());
            attachment.setSize(clean.content().length);
            attachment.setSha256(Hashes.sha256Hex(clean.content()));
            attachment.setUpdatedBy(author);
            attachmentRepository.saveAndFlush(attachment);
            content.setAttachmentId(attachment.getId());
            content.setContent(clean.content());
            contentRepository.save(content);
            return DocAttachmentDto.of(attachment);
        });
    }

    private DocAttachment find(DocContainer container, Long attachmentId) {
        return attachmentRepository.find(container, attachmentId)
                .orElseThrow(DocAttachmentService::notFound);
    }

    private static ApiRuntimeException quotaExceeded(String message) {
        return new ApiRuntimeException(HttpStatus.CONFLICT, Code.DOC_QUOTA_EXCEEDED, message);
    }
}
