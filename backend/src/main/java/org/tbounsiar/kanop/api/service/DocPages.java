// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.DocPageDto;
import org.tbounsiar.kanop.api.dto.DocPageNodeDto;
import org.tbounsiar.kanop.api.dto.DocPageVersionSummaryDto;
import org.tbounsiar.kanop.api.dto.UserSummaryDto;
import org.tbounsiar.kanop.api.event.DocPageSavedEvent;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.exception.DocPageConflictException;
import org.tbounsiar.kanop.api.model.DocContainer;
import org.tbounsiar.kanop.api.model.DocPage;
import org.tbounsiar.kanop.api.model.DocPageVersion;
import org.tbounsiar.kanop.api.model.DocSpace;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.DocPageNode;
import org.tbounsiar.kanop.api.repository.DocPageRepository;
import org.tbounsiar.kanop.api.repository.DocPageVersionRepository;
import org.tbounsiar.kanop.api.repository.DocSpaceRepository;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.config.LimitsProperties;

/**
 * Page lookup, content saving and DTOs shared by the page services of projects and spaces. No authorization
 * here: the callers are secured services. Writers lock the container first, so uids, ranks and version numbers
 * are allocated one at a time per project or space.
 */
@Component
@RequiredArgsConstructor
public class DocPages {

    private final DocPageRepository pageRepository;
    private final DocPageVersionRepository versionRepository;
    private final ProjectRepository projectRepository;
    private final DocSpaceRepository spaceRepository;
    private final UserRepository userRepository;
    private final ApplicationEventPublisher events;
    private final DocReferences references;
    private final LimitsProperties limits;

    public static String reference(String containerKey, int uid) {
        return containerKey + "-D" + uid;
    }

    public static String reference(DocPage page) {
        return reference(page.containerKey(), page.getUid());
    }

    public Project lockProject(Long projectId) {
        return projectRepository.findByIdForUpdate(projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.PROJECT_NOT_FOUND));
    }

    public DocSpace lockSpace(Long spaceId) {
        return spaceRepository.findByIdForUpdate(spaceId).orElseThrow(DocSpaceService::notFound);
    }

    public void lock(DocContainer container) {
        if (container.isSpace()) {
            lockSpace(container.spaceId());
        } else {
            lockProject(container.projectId());
        }
    }

    public DocPage find(Long projectId, Long pageId) {
        return find(DocContainer.project(projectId), pageId);
    }

    public DocPage find(DocContainer container, Long pageId) {
        return pageRepository.find(container, pageId).orElseThrow(DocPages::notFound);
    }

    public static ApiRuntimeException notFound() {
        return new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.DOC_PAGE_NOT_FOUND);
    }

    /**
     * Saves a new title and body as the next version when either changed and the client edited the current
     * version. Returns false, writing nothing, when both are unchanged.
     */
    public boolean save(DocPage page, int baseVersion, String title, String body) {
        if (baseVersion != page.getCurrentVersion()) {
            throw new DocPageConflictException(baseVersion, page.getCurrentVersion());
        }
        if (page.getTitle().equals(title) && page.getBody().equals(body)) {
            return false;
        }
        page.setTitle(title);
        page.setBody(body);
        writeVersion(page, page.getCurrentVersion() + 1);
        return true;
    }

    /**
     * Writes version {@code number} of a page from its current title and body, then deletes the versions that fall
     * out of the kept history (KANOP_LIMIT_DOC_VERSIONS): each holds a full copy of the body.
     */
    public void writeVersion(DocPage page, int number) {
        User author = userRepository.getReferenceById(CurrentUser.id());
        page.setCurrentVersion(number);
        page.setUpdatedBy(author);
        DocPageVersion version = new DocPageVersion();
        version.setPage(page);
        version.setNumber(number);
        version.setTitle(page.getTitle());
        version.setBody(page.getBody());
        version.setAuthor(author);
        pageRepository.saveAndFlush(page);
        versionRepository.save(version);
        if (number > limits.docVersions()) {
            versionRepository.deleteUpTo(page.getId(), number - limits.docVersions());
        }
        events.publishEvent(new DocPageSavedEvent(page.getId(), number, page.getTitle(), page.getBody()));
    }

    public DocPageDto toDto(DocPage page) {
        return new DocPageDto(page.getId(), page.getUid(), reference(page),
                page.parentId(), page.getRank(), page.getTitle(), page.getBody(), page.getCurrentVersion(),
                page.getCreatedAt(), summary(page.getCreatedBy()), page.getUpdatedAt(), summary(page.getUpdatedBy()),
                references.resolveBody(page.getBody()));
    }

    public List<DocPageVersionSummaryDto> versions(DocPage page) {
        return versionRepository.findRows(page.getId()).stream()
                .map(row -> new DocPageVersionSummaryDto(row.number(), row.title(), summary(row.author()),
                        row.createdAt()))
                .toList();
    }

    public DocPageNodeDto toNode(DocPage page) {
        return new DocPageNodeDto(page.getId(), page.getUid(), reference(page),
                page.parentId(), page.getRank(), page.getTitle(), page.getUpdatedAt(), summary(page.getUpdatedBy()));
    }

    public List<DocPageNodeDto> nodes(DocContainer container, String containerKey) {
        List<DocPageNode> nodes = pageRepository.findNodes(container);
        List<Long> userIds = nodes.stream().map(DocPageNode::updatedById).filter(Objects::nonNull).distinct()
                .toList();
        Map<Long, User> users = userIds.isEmpty() ? Map.of() : userRepository.findAllById(userIds).stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));
        return nodes.stream().map(node -> new DocPageNodeDto(node.id(), node.uid(),
                reference(containerKey, node.uid()),
                node.parentId(), node.rank(), node.title(), node.updatedAt(),
                node.updatedById() == null ? null : summary(users.get(node.updatedById())))).toList();
    }

    private static UserSummaryDto summary(User user) {
        return user == null ? null : UserSummaryDto.of(user);
    }
}
