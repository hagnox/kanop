// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.tbounsiar.kanop.api.dto.ImportedStoryDto;
import org.tbounsiar.kanop.api.dto.IssueImportResultDto;
import org.tbounsiar.kanop.api.dto.IssueImportResultDto.Status;
import org.tbounsiar.kanop.api.dto.StoryDto;
import org.tbounsiar.kanop.api.dto.StoryRequest;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.DevLink;
import org.tbounsiar.kanop.api.model.DevLinkKind;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.ScmImportedIssue;
import org.tbounsiar.kanop.api.model.ScmRepository;
import org.tbounsiar.kanop.api.repository.DevLinkRepository;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.ScmImportedIssueRepository;
import org.tbounsiar.kanop.api.repository.ScmRepositoryRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;
import org.tbounsiar.kanop.scm.ForgeIssue;

/**
 * One issue already read from the forge becomes a sandbox story, in its own transaction under the project
 * lock: the "imported" check, StoryService.create (the rights, events, hooks and followers of a story
 * created by hand), the imported row and the ISSUE development link. The lock makes "once per project"
 * exact; the unique key backs it up.
 */
@Component
public class IssueImporter {

    private final ScmRepositoryRepository repositoryRepository;
    private final ScmImportedIssueRepository importedRepository;
    private final DevLinkRepository linkRepository;
    private final ProjectRepository projectRepository;
    private final StoryRepository storyRepository;
    private final StoryService storyService;
    private final TagCatalog tagCatalog;
    private final DevLinkRecorder recorder;
    private final TransactionTemplate writable;

    public IssueImporter(ScmRepositoryRepository repositoryRepository, ScmImportedIssueRepository importedRepository,
                         DevLinkRepository linkRepository, ProjectRepository projectRepository,
                         StoryRepository storyRepository, StoryService storyService, TagCatalog tagCatalog,
                         DevLinkRecorder recorder, PlatformTransactionManager transactions) {
        this.repositoryRepository = repositoryRepository;
        this.importedRepository = importedRepository;
        this.linkRepository = linkRepository;
        this.projectRepository = projectRepository;
        this.storyRepository = storyRepository;
        this.storyService = storyService;
        this.tagCatalog = tagCatalog;
        this.recorder = recorder;
        this.writable = new TransactionTemplate(transactions);
    }

    /** FAILED with the code of any refusal (the transaction rolled back), so one issue never stops the others. */
    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    public IssueImportResultDto importIssue(Long projectId, Long repositoryId, ForgeIssue issue) {
        try {
            return writable.execute(status -> create(projectId, repositoryId, issue));
        } catch (ApiRuntimeException exception) {
            return new IssueImportResultDto(issue.number(), Status.FAILED, null, exception.getCode().name());
        }
    }

    /** The stories the given issue numbers of a repository were imported as. */
    Map<Long, ImportedStoryDto> imported(Long repositoryId, Collection<Long> numbers) {
        if (numbers.isEmpty()) {
            return Map.of();
        }
        return importedRepository.findByRepositoryAndNumbers(repositoryId, numbers).stream()
                .collect(Collectors.toMap(ScmImportedIssue::getIssueNumber, issue -> ImportedStoryDto.of(issue.getStory()),
                        (first, second) -> first));
    }

    private IssueImportResultDto create(Long projectId, Long repositoryId, ForgeIssue issue) {
        Project project = projectRepository.findByIdForUpdate(projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.PROJECT_NOT_FOUND));
        // Checked again under the lock: the repository may have been unlinked while the forge was read.
        ScmRepository repository = repositoryRepository.findByIdAndProjectId(repositoryId, projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.SCM_REPOSITORY_NOT_FOUND));
        ImportedStoryDto existing = imported(repositoryId, List.of(issue.number())).get(issue.number());
        if (existing != null) {
            return new IssueImportResultDto(issue.number(), Status.SKIPPED, existing, null);
        }
        String name = IssueStoryDraft.name(issue);
        if (storyRepository.existsByProjectIdAndName(projectId, name)) {
            name = IssueStoryDraft.numberedName(issue);
        }
        List<String> tags = tagCatalog.usable(projectId, IssueStoryDraft.tags(issue));
        StoryDto story = storyService.create(projectId, new StoryRequest(name, IssueStoryDraft.description(issue),
                null, IssueStoryDraft.type(issue), null, null, null, null, null, tags, null, null, null));
        ScmImportedIssue imported = new ScmImportedIssue();
        imported.setRepository(repository);
        imported.setIssueNumber(issue.number());
        imported.setStory(storyRepository.getReferenceById(story.id()));
        importedRepository.save(imported);
        linkRepository.save(link(project, repository, story.id(), issue));
        return new IssueImportResultDto(issue.number(), Status.IMPORTED,
                new ImportedStoryDto(story.id(), story.uid(), story.name()), null);
    }

    // The issue author is attributed like a pull request author: only through a member's confirmed forge
    // account; otherwise the link shows the forge login, unverified (anyone can open an issue).
    private DevLink link(Project project, ScmRepository repository, Long storyId, ForgeIssue issue) {
        IssueView view = IssueView.of(issue);
        DevLink link = new DevLink();
        link.setProjectId(project.getId());
        link.setRepository(repository);
        link.setStoryId(storyId);
        link.setKind(DevLinkKind.ISSUE);
        link.setExternalKey(Long.toString(issue.number()));
        link.setTitle(view.title());
        link.setUrl(view.url());
        link.setAuthorName(view.authorName());
        link.setAuthor(recorder.confirmedMember(project, repository, issue.authorId()));
        link.setOccurredAt(issue.createdAt() == null ? Instant.now() : issue.createdAt());
        return link;
    }
}
