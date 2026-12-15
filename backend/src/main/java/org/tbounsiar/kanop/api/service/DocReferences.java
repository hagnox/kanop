// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Predicate;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.DocReferenceDto;
import org.tbounsiar.kanop.api.event.DocPageSavedEvent;
import org.tbounsiar.kanop.api.model.DocPage;
import org.tbounsiar.kanop.api.model.DocPageLink;
import org.tbounsiar.kanop.api.model.DocReferenceType;
import org.tbounsiar.kanop.api.model.DocSpace;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.Story;
import org.tbounsiar.kanop.api.model.Task;
import org.tbounsiar.kanop.api.repository.DocPageLinkRepository;
import org.tbounsiar.kanop.api.repository.DocPageRepository;
import org.tbounsiar.kanop.api.repository.DocReferenceRepository;
import org.tbounsiar.kanop.api.service.DocReferenceExtractor.Reference;
import org.tbounsiar.kanop.config.security.DocSpaceSecurity;
import org.tbounsiar.kanop.config.security.ProjectSecurity;

/**
 * Resolves page references to items and keeps the link table of each page. No authorization here: the callers
 * are secured services; {@link #resolveForReader} applies the project and space read rules itself, so an item of a
 * project or a page of a space the caller cannot read is left out as if it did not exist (same rule as the search).
 * A key that is no project's may be a space's: a space holds pages only, so only its page references resolve.
 */
@Component
@RequiredArgsConstructor
public class DocReferences {

    private final DocReferenceRepository referenceRepository;
    private final DocPageLinkRepository linkRepository;
    private final DocPageRepository pageRepository;
    private final ProjectSecurity security;
    private final DocSpaceSecurity spaceSecurity;

    /** The references of a body that name an item the caller can read, in their order of appearance. */
    public List<DocReferenceDto> resolveBody(String body) {
        return resolveForReader(DocReferenceExtractor.extract(body));
    }

    public List<DocReferenceDto> resolveForReader(Collection<Reference> references) {
        Map<Reference, DocReferenceDto> resolved = resolve(references, project -> security.canRead(project.getId()),
                space -> spaceSecurity.canRead(space.getId()));
        return references.stream().distinct().map(resolved::get).filter(Objects::nonNull).toList();
    }

    // Written in the saving transaction, whoever saves: a link only says that the body names the item, and every
    // read of the links checks that the reader can read both the page and the item.
    @EventListener
    public void onPageSaved(DocPageSavedEvent event) {
        Set<Target> targets = resolve(DocReferenceExtractor.extract(event.body()), project -> true, space -> true)
                .values()
                .stream().map(dto -> new Target(dto.type(), dto.id())).collect(Collectors.toCollection(LinkedHashSet::new));
        List<DocPageLink> stale = new ArrayList<>();
        for (DocPageLink link : linkRepository.findByPageId(event.pageId())) {
            if (!targets.remove(new Target(link.getTargetType(), link.getTargetId()))) {
                stale.add(link);
            }
        }
        linkRepository.deleteAll(stale);
        DocPage page = pageRepository.getReferenceById(event.pageId());
        linkRepository.saveAll(targets.stream().map(target -> new DocPageLink(page, target.type(), target.id()))
                .toList());
    }

    private record Target(DocReferenceType type, Long id) {
    }

    private Map<Reference, DocReferenceDto> resolve(Collection<Reference> references, Predicate<Project> readable,
                                                    Predicate<DocSpace> spaceReadable) {
        Map<Reference, DocReferenceDto> resolved = new HashMap<>();
        if (references.isEmpty()) {
            return resolved;
        }
        Map<String, List<Reference>> byKey = references.stream()
                .collect(Collectors.groupingBy(Reference::projectKey, LinkedHashMap::new, Collectors.toList()));
        for (Project project : referenceRepository.projects(byKey.keySet())) {
            List<Reference> inProject = byKey.remove(project.getPkey());
            if (readable.test(project)) {
                resolveIn(project, inProject, resolved);
            }
        }
        if (!byKey.isEmpty()) {
            for (DocSpace space : referenceRepository.spaces(byKey.keySet())) {
                if (spaceReadable.test(space)) {
                    resolveInSpace(space, byKey.get(space.getPkey()), resolved);
                }
            }
        }
        return resolved;
    }

    private void resolveIn(Project project, List<Reference> references, Map<Reference, DocReferenceDto> resolved) {
        Map<DocReferenceType, Set<Integer>> uids = references.stream().collect(Collectors.groupingBy(
                Reference::type, Collectors.mapping(Reference::uid, Collectors.toSet())));
        uids.forEach((type, set) -> {
            switch (type) {
                case STORY -> referenceRepository.stories(project.getId(), set)
                        .forEach(story -> put(resolved, project, type, story.getUid(), story(project, story)));
                case TASK -> referenceRepository.tasks(project.getId(), set)
                        .forEach(task -> put(resolved, project, type, task.getUid(), task(project, task)));
                case FEATURE -> referenceRepository.features(project.getId(), set)
                        .forEach(feature -> put(resolved, project, type, feature.getUid(), new DocReferenceDto(
                                reference(project, type, feature.getUid()), type, feature.getId(), project.getId(),
                                feature.getName(), null, project.getType(), null, null, null)));
                case DOC_PAGE -> referenceRepository.pages(project.getId(), set)
                        .forEach(page -> put(resolved, project, type, page.getUid(), new DocReferenceDto(
                                reference(project, type, page.getUid()), type, page.getId(), project.getId(),
                                page.getTitle(), null, project.getType(), null, null, null)));
            }
        });
    }

    private void resolveInSpace(DocSpace space, List<Reference> references, Map<Reference, DocReferenceDto> resolved) {
        Set<Integer> uids = references.stream().filter(ref -> ref.type() == DocReferenceType.DOC_PAGE)
                .map(Reference::uid).collect(Collectors.toSet());
        if (uids.isEmpty()) {
            return;
        }
        for (DocPage page : referenceRepository.spacePages(space.getId(), uids)) {
            Reference reference = new Reference(space.getPkey(), DocReferenceType.DOC_PAGE, page.getUid());
            resolved.put(reference, new DocReferenceDto(reference.text(), DocReferenceType.DOC_PAGE, page.getId(),
                    null, page.getTitle(), null, null, null, null, null, space.getId()));
        }
    }

    private static void put(Map<Reference, DocReferenceDto> resolved, Project project, DocReferenceType type, int uid,
                            DocReferenceDto dto) {
        resolved.put(new Reference(project.getPkey(), type, uid), dto);
    }

    private static DocReferenceDto story(Project project, Story story) {
        return new DocReferenceDto(reference(project, DocReferenceType.STORY, story.getUid()), DocReferenceType.STORY,
                story.getId(), project.getId(), story.getName(), story.getState().name(), project.getType(), null,
                null, null);
    }

    private static DocReferenceDto task(Project project, Task task) {
        Story story = task.getStory();
        return new DocReferenceDto(reference(project, DocReferenceType.TASK, task.getUid()), DocReferenceType.TASK,
                task.getId(), project.getId(), task.getName(), task.getState().name(), project.getType(),
                story == null ? null : story.getId(), story == null ? null : story.getState().name(),
                task.getSprint() == null ? null : task.getSprint().getId());
    }

    private static String reference(Project project, DocReferenceType type, int uid) {
        return new Reference(project.getPkey(), type, uid).text();
    }
}
