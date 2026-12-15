// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.net.URI;
import java.util.List;
import java.util.Objects;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.tbounsiar.kanop.api.dto.IssueImportResultDto;
import org.tbounsiar.kanop.api.dto.StoryDto;
import org.tbounsiar.kanop.api.dto.StoryRequest;
import org.tbounsiar.kanop.api.event.StateChangeCause;
import org.tbounsiar.kanop.api.event.StateChangeCause.Kind;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.model.ColumnCategory;
import org.tbounsiar.kanop.api.model.DevLinkKind;
import org.tbounsiar.kanop.api.model.ScmImportedIssue;
import org.tbounsiar.kanop.api.model.ScmRepository;
import org.tbounsiar.kanop.api.model.Story;
import org.tbounsiar.kanop.api.model.StoryState;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.DevLinkRepository;
import org.tbounsiar.kanop.api.repository.ScmImportedIssueRepository;
import org.tbounsiar.kanop.api.repository.ScmRepositoryRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;
import org.tbounsiar.kanop.auth.KanopPrincipal;
import org.tbounsiar.kanop.auth.RunAs;
import org.tbounsiar.kanop.scm.ForgeIssue;
import org.tbounsiar.kanop.scm.ScmEvent.IssueAction;
import org.tbounsiar.kanop.scm.ScmEvent.IssueEvent;

/**
 * Applies the issue events of a repository whose sync is on, while the issue-sync app is active: an opened
 * issue is imported, an edited one renames its story and rewrites its description, a closed one completes
 * it and a reopened one takes it back from done. Everything goes through the regular services as the user
 * who turned the sync on (issues come from people who are often not members), so the board rules and that
 * user's rights apply; a change they refuse is skipped, never forced.
 */
@Slf4j
@Service
public class IssueSync {

    private final ScmRepositoryRepository repositoryRepository;
    private final ScmImportedIssueRepository importedRepository;
    private final DevLinkRepository linkRepository;
    private final StoryRepository storyRepository;
    private final StoryService stories;
    private final StoryPlanningService storyPlanning;
    private final IssueImporter importer;
    private final KanbanMoves kanbanMoves;
    private final ProjectTypeGuard projectType;
    private final ProjectApps projectApps;
    private final TransactionTemplate transaction;
    private final TransactionTemplate readOnly;

    public IssueSync(ScmRepositoryRepository repositoryRepository, ScmImportedIssueRepository importedRepository,
                     DevLinkRepository linkRepository, StoryRepository storyRepository, StoryService stories,
                     StoryPlanningService storyPlanning, IssueImporter importer, KanbanMoves kanbanMoves,
                     ProjectTypeGuard projectType, ProjectApps projectApps, PlatformTransactionManager transactions) {
        this.repositoryRepository = repositoryRepository;
        this.importedRepository = importedRepository;
        this.linkRepository = linkRepository;
        this.storyRepository = storyRepository;
        this.stories = stories;
        this.storyPlanning = storyPlanning;
        this.importer = importer;
        this.kanbanMoves = kanbanMoves;
        this.projectType = projectType;
        this.projectApps = projectApps;
        this.transaction = new TransactionTemplate(transactions);
        this.readOnly = new TransactionTemplate(transactions);
        this.readOnly.setReadOnly(true);
    }

    /** Never throws: a refused or failed change is logged by its code and skipped. */
    public void apply(Long repositoryId, IssueEvent event) {
        try {
            Target target = readOnly.execute(status -> target(repositoryId, event));
            if (target == null) {
                return;
            }
            RunAs.call(KanopPrincipal.external(target.user()), () -> {
                act(target, event);
                return null;
            });
        } catch (ApiRuntimeException exception) {
            skipped(repositoryId, event, exception.getCode().name());
        } catch (AccessDeniedException exception) {
            skipped(repositoryId, event, "FORBIDDEN");
        } catch (RuntimeException exception) {
            log.warn("Issue sync {} of issue {} in repository {} failed: {}", event.action(), event.issue().number(),
                    repositoryId, exception.getClass().getSimpleName());
        }
    }

    private record Target(Long projectId, Long repositoryId, User user, ForgeIssue issue, Long storyId,
                          String label) {
    }

    private Target target(Long repositoryId, IssueEvent event) {
        ScmRepository repository = repositoryRepository.findById(repositoryId).orElse(null);
        User user = repository == null ? null : repository.getIssueSyncBy();
        if (user == null || !user.isEnabled()) {
            return null;
        }
        Long projectId = repository.getConnection().getProject().getId();
        if (!projectApps.isActive(projectId, IssueSyncApp.ID)) {
            return null;
        }
        long number = event.issue().number();
        Long storyId = importedRepository.findByRepositoryAndNumbers(repositoryId, List.of(number)).stream()
                .findFirst().map(ScmImportedIssue::getStory).map(Story::getId).orElse(null);
        return new Target(projectId, repositoryId, user, event.issue().onHost(host(repository.getWebUrl())), storyId,
                repository.getFullPath() + " #" + number);
    }

    private void act(Target target, IssueEvent event) {
        if (event.action() == IssueAction.OPENED) {
            if (target.storyId() == null) {
                IssueImportResultDto result = importer.importIssue(target.projectId(), target.repositoryId(),
                        target.issue());
                if (result.code() != null) {
                    skipped(target.repositoryId(), event, result.code());
                }
            }
            return;
        }
        if (target.storyId() == null) {
            return;
        }
        switch (event.action()) {
            case EDITED -> transaction.executeWithoutResult(status -> edit(target));
            case CLOSED -> {
                if (!event.notPlanned()) {
                    move(target, new StateChangeCause(Kind.FORGE_ISSUE_CLOSED, target.label()), true);
                }
            }
            case REOPENED -> move(target, new StateChangeCause(Kind.FORGE_ISSUE_REOPENED, target.label()), false);
            default -> {
            }
        }
    }

    // A done story keeps its texts: the update rule refuses it, and its name tells what was delivered.
    private void edit(Target target) {
        StoryDto story = stories.get(target.projectId(), target.storyId());
        if (story.state() == StoryState.DONE) {
            return;
        }
        ForgeIssue issue = target.issue();
        String name = IssueStoryDraft.name(issue);
        if (!name.equals(story.name()) && taken(target, name)) {
            name = IssueStoryDraft.numberedName(issue);
            if (taken(target, name)) {
                name = story.name();
            }
        }
        String description = IssueStoryDraft.description(issue);
        if (!name.equals(story.name()) || !Objects.equals(description, story.description())) {
            stories.update(target.projectId(), target.storyId(), new StoryRequest(name, description, story.notes(),
                    story.type(), story.featureId(), story.dependsOnId(), story.businessValue(), story.origin(),
                    story.affectVersion(), story.tags(), null, null, null));
        }
        String title = IssueView.of(issue).title();
        linkRepository.findByRepositoryIdAndKindAndExternalKey(target.repositoryId(), DevLinkKind.ISSUE,
                Long.toString(issue.number())).forEach(link -> link.setTitle(title));
    }

    private boolean taken(Target target, String name) {
        return storyRepository.existsByProjectIdAndNameAndIdNot(target.projectId(), name, target.storyId());
    }

    // Scrum: only a story of the running sprint is completed or reopened; Kanban: the first column of the category.
    private void move(Target target, StateChangeCause cause, boolean complete) {
        StateChangeCause.during(cause, () -> transaction.execute(status -> {
            Long projectId = target.projectId();
            Story story = storyRepository.findByIdAndProjectId(target.storyId(), projectId).orElse(null);
            if (story == null || (story.getState() == StoryState.DONE) == complete) {
                return null;
            }
            if (projectType.isKanban(projectId)) {
                kanbanMoves.toFirstColumn(projectId, story.getId(),
                        complete ? ColumnCategory.DONE : ColumnCategory.IN_PROGRESS);
            } else if (!complete) {
                storyPlanning.undone(projectId, story.getId());
            } else if (story.getState() == StoryState.IN_PROGRESS) {
                storyPlanning.done(projectId, story.getId());
            }
            return null;
        }));
    }

    private static String host(String webUrl) {
        try {
            return webUrl == null ? null : URI.create(webUrl).getHost();
        } catch (IllegalArgumentException exception) {
            return null;
        }
    }

    private static void skipped(Long repositoryId, IssueEvent event, String reason) {
        log.info("Issue sync {} of issue {} in repository {} skipped: {}", event.action(), event.issue().number(),
                repositoryId, reason);
    }
}
