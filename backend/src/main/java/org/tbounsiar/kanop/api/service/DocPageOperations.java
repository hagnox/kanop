// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.CreateDocPageRequest;
import org.tbounsiar.kanop.api.dto.DocPageDto;
import org.tbounsiar.kanop.api.dto.DocPageNodeDto;
import org.tbounsiar.kanop.api.dto.MoveDocPageRequest;
import org.tbounsiar.kanop.api.dto.UpdateDocPageRequest;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.DocContainer;
import org.tbounsiar.kanop.api.model.DocPage;
import org.tbounsiar.kanop.api.repository.DocPageRepository;
import org.tbounsiar.kanop.api.repository.DocSpaceRepository;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.config.LimitsProperties;

/**
 * The page tree operations of a container, project or space. No authorization and no transaction here: the
 * callers are the secured, transactional services of each container kind.
 */
@Component
@RequiredArgsConstructor
public class DocPageOperations {

    private final DocPages pages;
    private final DocPageRepository pageRepository;
    private final ProjectRepository projectRepository;
    private final DocSpaceRepository spaceRepository;
    private final UserRepository userRepository;
    private final RankingService rankingService;
    private final LimitsProperties limits;

    public List<DocPageNodeDto> list(DocContainer container) {
        String key = container.isSpace()
                ? spaceRepository.findById(container.spaceId()).orElseThrow(DocSpaceService::notFound).getPkey()
                : projectRepository.findById(container.projectId())
                        .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.PROJECT_NOT_FOUND))
                        .getPkey();
        return pages.nodes(container, key);
    }

    public DocPageDto get(DocContainer container, Long pageId) {
        return pages.toDto(pages.find(container, pageId));
    }

    public DocPageDto create(DocContainer container, CreateDocPageRequest request) {
        pages.lock(container);
        if (pageRepository.count(container) >= limits.docPages()) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.DOC_QUOTA_EXCEEDED,
                    "A project or a space holds at most " + limits.docPages() + " pages");
        }
        DocPage parent = request.parentId() == null ? null : pages.find(container, request.parentId());
        DocPage page = new DocPage();
        if (container.isSpace()) {
            page.setSpace(spaceRepository.getReferenceById(container.spaceId()));
        } else {
            page.setProject(projectRepository.getReferenceById(container.projectId()));
        }
        page.setParent(parent);
        page.setUid(pageRepository.findMaxUid(container).orElse(0) + 1);
        page.setTitle(request.title());
        page.setBody(request.body() == null ? "" : request.body());
        page.setCreatedBy(userRepository.getReferenceById(CurrentUser.id()));
        List<DocPage> siblings = siblings(container, parent);
        int rank = request.rank() == null ? siblings.size() + 1 : request.rank();
        page.setRank(Math.max(1, Math.min(rank, siblings.size() + 1)));
        pages.writeVersion(page, 1);
        rankingService.assign(rankingService.moved(siblings, page, page.getRank()), DocPage::setRank);
        return pages.toDto(page);
    }

    public DocPageDto update(DocContainer container, Long pageId, UpdateDocPageRequest request) {
        pages.lock(container);
        DocPage page = pages.find(container, pageId);
        pages.save(page, request.baseVersion(), request.title(), request.body());
        return pages.toDto(page);
    }

    public DocPageNodeDto move(DocContainer container, Long pageId, MoveDocPageRequest request) {
        pages.lock(container);
        DocPage page = pages.find(container, pageId);
        DocPage parent = request.parentId() == null ? null : pages.find(container, request.parentId());
        for (DocPage ancestor = parent; ancestor != null; ancestor = ancestor.getParent()) {
            if (Objects.equals(ancestor.getId(), page.getId())) {
                throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.DOC_PAGE_CYCLE,
                        "A page cannot be moved under itself or one of its descendants");
            }
        }
        DocPage previousParent = page.getParent();
        if (!Objects.equals(page.parentId(), parent == null ? null : parent.getId())) {
            rankingService.assign(rankingService.without(siblings(container, previousParent), page),
                    DocPage::setRank);
            page.setParent(parent);
        }
        rankingService.assign(rankingService.moved(siblings(container, parent), page, request.rank()),
                DocPage::setRank);
        pageRepository.flush();
        return pages.toNode(page);
    }

    public void delete(DocContainer container, Long pageId) {
        pages.lock(container);
        DocPage page = pages.find(container, pageId);
        List<DocPage> remaining = rankingService.without(siblings(container, page.getParent()), page);
        List<DocPage> subtree = subtree(page);
        // Deepest pages first, one by one: each deletion is tracked for the event streams, and no child row is
        // left pointing to a deleted parent when the statements run.
        for (int index = subtree.size() - 1; index >= 0; index--) {
            pageRepository.delete(subtree.get(index));
        }
        pageRepository.flush();
        rankingService.assign(remaining, DocPage::setRank);
    }

    private List<DocPage> siblings(DocContainer container, DocPage parent) {
        return parent == null ? pageRepository.findRoots(container) : pageRepository.findChildren(parent.getId());
    }

    // Breadth first: a page comes after its parent.
    private List<DocPage> subtree(DocPage root) {
        List<DocPage> subtree = new ArrayList<>(List.of(root));
        for (int index = 0; index < subtree.size(); index++) {
            subtree.addAll(pageRepository.findChildren(subtree.get(index).getId()));
        }
        return subtree;
    }
}
