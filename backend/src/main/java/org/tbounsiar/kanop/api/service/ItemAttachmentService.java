// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.tbounsiar.kanop.api.dto.ItemAttachmentDto;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.AttachmentTargetType;
import org.tbounsiar.kanop.api.model.ItemAttachment;
import org.tbounsiar.kanop.api.model.ItemAttachmentContent;
import org.tbounsiar.kanop.api.repository.ItemAttachmentContentRepository;
import org.tbounsiar.kanop.api.repository.ItemAttachmentRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.common.Hashes;

/**
 * Files attached to the work items of a project (stories, tasks, features, releases, sprints): any type, kept as
 * sent and only ever served as a download. Read by whoever reads the project, written (added, deleted) by its
 * product owner, scrum master and team members; an archived project is read only. Their size counts in the quota
 * the project shares with its documentation attachments, checked under the project lock.
 */
@Service
public class ItemAttachmentService {

    public static final int MAX_PER_ITEM = 200;

    private final ItemAttachmentRepository attachmentRepository;
    private final ItemAttachmentContentRepository contentRepository;
    private final UserRepository userRepository;
    private final WorkItems items;
    private final DocPages docPages;
    private final AttachmentQuota quota;
    private final TransactionTemplate transaction;

    public ItemAttachmentService(ItemAttachmentRepository attachmentRepository,
                                 ItemAttachmentContentRepository contentRepository, UserRepository userRepository,
                                 WorkItems items, DocPages docPages, AttachmentQuota quota,
                                 PlatformTransactionManager transactions) {
        this.attachmentRepository = attachmentRepository;
        this.contentRepository = contentRepository;
        this.userRepository = userRepository;
        this.items = items;
        this.docPages = docPages;
        this.quota = quota;
        this.transaction = new TransactionTemplate(transactions);
    }

    /** A stored file with its metadata. */
    public record File(ItemAttachmentDto attachment, byte[] content, String sha256) {
    }

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public List<ItemAttachmentDto> list(Long projectId, AttachmentTargetType targetType, Long targetId) {
        requireTargetType(targetType);
        Long itemId = target(new ItemAttachment(), projectId, targetType, targetId);
        return attachmentRepository.findByTarget(targetType, itemId).stream().map(ItemAttachmentDto::of).toList();
    }

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public File get(Long projectId, Long attachmentId) {
        ItemAttachment attachment = find(projectId, attachmentId);
        ItemAttachmentContent content = contentRepository.findById(attachment.getId())
                .orElseThrow(ItemAttachmentService::notFound);
        return new File(ItemAttachmentDto.of(attachment), content.getContent(), attachment.getSha256());
    }

    @PreAuthorize("@security.visible(#projectId) and @security.projectWritable(#projectId)")
    public ItemAttachmentDto add(Long projectId, AttachmentTargetType targetType, Long targetId, String name,
                                 byte[] bytes) {
        requireTargetType(targetType);
        if (bytes == null || bytes.length == 0) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.ATTACHMENT_EMPTY, "The file is empty");
        }
        if (bytes.length > ItemAttachmentLimits.MAX_BYTES) {
            throw ItemAttachmentLimits.tooLarge();
        }
        String shownName = AttachmentNames.clean(name, "file");
        String contentType = FileTypes.detect(bytes);
        return transaction.execute(status -> {
            ItemAttachment attachment = new ItemAttachment();
            attachment.setProject(docPages.lockProject(projectId));
            Long itemId = target(attachment, projectId, targetType, targetId);
            if (attachmentRepository.countByTarget(targetType, itemId) >= MAX_PER_ITEM) {
                throw quotaExceeded("An item holds at most " + MAX_PER_ITEM + " attachments");
            }
            if (AttachmentQuota.exceeds(quota.used(projectId), bytes.length)) {
                throw quotaExceeded("The attachments of a project (documentation and work items) must not exceed "
                        + AttachmentQuota.limitText());
            }
            quota.requireUserRoom(quota.chargedTo(CurrentUser.id()), bytes.length, Code.ATTACHMENT_QUOTA_EXCEEDED);
            attachment.setName(shownName);
            attachment.setContentType(contentType);
            attachment.setSize(bytes.length);
            attachment.setSha256(Hashes.sha256Hex(bytes));
            attachment.setCreatedBy(userRepository.getReferenceById(CurrentUser.id()));
            attachment.setChargedTo(attachment.getCreatedBy());
            attachmentRepository.saveAndFlush(attachment);
            ItemAttachmentContent content = new ItemAttachmentContent();
            content.setAttachmentId(attachment.getId());
            content.setContent(bytes);
            contentRepository.save(content);
            return ItemAttachmentDto.of(attachment);
        });
    }

    @PreAuthorize("@security.visible(#projectId) and @security.projectWritable(#projectId)")
    @Transactional
    public void delete(Long projectId, Long attachmentId) {
        attachmentRepository.delete(find(projectId, attachmentId));
    }

    private static void requireTargetType(AttachmentTargetType targetType) {
        if (targetType == null) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    "The target type must be STORY, TASK, FEATURE, RELEASE or SPRINT");
        }
    }

    // Sets the item on the attachment (404 when it is not in the project) and returns its id.
    private Long target(ItemAttachment attachment, Long projectId, AttachmentTargetType targetType, Long targetId) {
        switch (targetType) {
            case STORY -> attachment.setStory(items.story(projectId, targetId));
            case TASK -> attachment.setTask(items.task(projectId, targetId));
            case FEATURE -> attachment.setFeature(items.feature(projectId, targetId));
            case RELEASE -> attachment.setRelease(items.release(projectId, targetId));
            case SPRINT -> attachment.setSprint(items.sprint(projectId, targetId));
        }
        return attachment.getTargetId();
    }

    private ItemAttachment find(Long projectId, Long attachmentId) {
        return attachmentRepository.findByIdAndProjectId(attachmentId, projectId)
                .orElseThrow(ItemAttachmentService::notFound);
    }

    private static ApiRuntimeException notFound() {
        return new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.ATTACHMENT_NOT_FOUND);
    }

    private static ApiRuntimeException quotaExceeded(String message) {
        return new ApiRuntimeException(HttpStatus.CONFLICT, Code.ATTACHMENT_QUOTA_EXCEEDED, message);
    }
}
