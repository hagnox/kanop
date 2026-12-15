// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.function.Consumer;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.event.StateChangeCause;
import org.tbounsiar.kanop.api.event.StateChangeCause.Kind;
import org.tbounsiar.kanop.api.model.DevLink;
import org.tbounsiar.kanop.api.model.DevLinkKind;
import org.tbounsiar.kanop.api.model.DevLinkState;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.ScmAccount;
import org.tbounsiar.kanop.api.model.ScmRepository;
import org.tbounsiar.kanop.api.model.ScmReviewComment;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.DevLinkRepository;
import org.tbounsiar.kanop.api.repository.ScmAccountRepository;
import org.tbounsiar.kanop.api.repository.ScmRepositoryRepository;
import org.tbounsiar.kanop.api.repository.ScmReviewCommentRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;
import org.tbounsiar.kanop.api.repository.TaskRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.api.service.ReferenceParser.References;
import org.tbounsiar.kanop.scm.ScmEvent;
import org.tbounsiar.kanop.scm.ScmEvent.BranchEvent;
import org.tbounsiar.kanop.scm.ScmEvent.CiEvent;
import org.tbounsiar.kanop.scm.ScmEvent.IssueEvent;
import org.tbounsiar.kanop.scm.ScmEvent.PushEvent;
import org.tbounsiar.kanop.scm.ScmEvent.ReviewEvent;
import org.tbounsiar.kanop.scm.ScmEvent.ScmCommit;
import org.tbounsiar.kanop.scm.ScmEvent.ScmPusher;
import org.tbounsiar.kanop.scm.ScmEvent.TagEvent;

/**
 * Turns a verified forge event into development links (CI results go to {@link CiStatusRecorder}, release
 * tags to {@link ReleaseTagService}). Runs
 * without a caller identity, from the delivery worker only (the webhook signature authenticated the
 * forge). Every write is an upsert on
 * (repository, kind, key, target), so a redelivered or replayed event changes nothing; a review keeps
 * its newest state (by the forge's update time) and MERGED is final. Links with a verified author also
 * give the triggers of the automatic transitions (a branch created, a review merged, a closing commit on
 * the default branch), applied after the commit by {@link AutomaticTransitions}.
 */
@Service
@RequiredArgsConstructor
public class DevLinkRecorder {

    private static final int SHORT_SHA = 7;

    private final DevLinkRepository linkRepository;
    private final ScmRepositoryRepository repositoryRepository;
    private final StoryRepository storyRepository;
    private final TaskRepository taskRepository;
    private final UserRepository userRepository;
    private final ProjectMemberships memberships;
    private final ScmSettingsService settingsService;
    private final ScmReviewCommentRepository commentRepository;
    private final ScmAccountRepository accountRepository;
    private final CiStatusRecorder ciStatuses;
    private final ReleaseTagService releaseTags;
    private final Clock clock;

    private record Target(Long storyId, Long taskId, int uid) {

        boolean matches(DevLink link) {
            return storyId != null ? storyId.equals(link.getStoryId()) : taskId.equals(link.getTaskId());
        }
    }

    /** A review whose first story links were just recorded, to be commented once on the forge. */
    public record ReviewToComment(Long repositoryId, long reviewNumber, List<Long> storyIds) {
    }

    /** What recording an event gave: the review to comment (null when none) and the transition triggers. */
    public record Recorded(ReviewToComment comment, List<ForgeTrigger> triggers) {

        static final Recorded NOTHING = new Recorded(null, List.of());
    }

    /** Records the links of the event; also returns the review to comment when the project asks for it. */
    @Transactional
    public Recorded record(Long repositoryId, ScmEvent event) {
        ScmRepository repository = repositoryRepository.findById(repositoryId).orElse(null);
        if (repository == null) {
            return Recorded.NOTHING;
        }
        Project project = repository.getConnection().getProject();
        ReferenceParser parser = settingsService.parserFor(project.getId());
        List<ForgeTrigger> triggers = new ArrayList<>();
        switch (event) {
            case PushEvent push -> push(project, repository, parser, push, triggers);
            case BranchEvent branch -> branch(project, repository, parser, branch.name(), branch.url(),
                    branch.created(), branch.created(), pusher(project, repository, branch.sender()), triggers);
            case ReviewEvent review -> {
                return new Recorded(review(project, repository, parser, review, triggers).orElse(null), triggers);
            }
            case CiEvent ci -> ciStatuses.record(repository.getId(), ci);
            case TagEvent tag -> releaseTags.record(repository, tag);
            // Issues make no development link here: the issue sync applies them after the links.
            case IssueEvent issue -> {
            }
        }
        return new Recorded(null, triggers);
    }

    /** A branch Kanop created (or found already there) in a repository, with its web URL. */
    public record RecordedBranch(Long repositoryId, String url, boolean created) {
    }

    /**
     * Branches Kanop just created or found for a story. A created branch is attributed to the caller,
     * who asked for it, and triggers the start of the story; one found already there keeps whatever
     * author it had. Called by the branch service once the caller is authorized.
     */
    @Transactional
    public List<ForgeTrigger> recordBranches(Long storyId, String name, List<RecordedBranch> branches,
                                             Long callerId) {
        Instant now = Instant.now(clock);
        Author caller = userRepository.findById(callerId).map(user -> new Author(user.getUsername(), user))
                .orElse(Author.NONE);
        List<ForgeTrigger> triggers = new ArrayList<>();
        for (RecordedBranch branch : branches) {
            repositoryRepository.findById(branch.repositoryId()).ifPresent(repository -> {
                Project project = repository.getConnection().getProject();
                DevLink link = activateBranch(project, repository, new Target(storyId, null, 0), name, branch.url(),
                        now, branch.created() ? caller : Author.NONE);
                if (branch.created()) {
                    trigger(triggers, project, link, Kind.FORGE_BRANCH_CREATED, repository, name);
                }
            });
        }
        return triggers;
    }

    private void push(Project project, ScmRepository repository, ReferenceParser parser, PushEvent push,
                      List<ForgeTrigger> triggers) {
        Author pusher = pusher(project, repository, push.pusher());
        branch(project, repository, parser, push.branch(), push.branchUrl(), !push.deleted(), push.created(), pusher,
                triggers);
        if (push.deleted()) {
            return;
        }
        boolean defaultBranch = push.branch() != null && push.branch().equals(repository.getDefaultBranch());
        for (ScmCommit commit : push.commits()) {
            if (commit.sha() == null || commit.sha().length() > DevLink.MAX_KEY_LENGTH) {
                continue;
            }
            User author = author(project, repository, commit.authorEmail(), commit.emailVerified(), commit.accountId());
            Instant occurredAt = commit.timestamp() == null ? Instant.now(clock) : commit.timestamp();
            Set<Integer> closed = defaultBranch ? parser.closedTasks(commit.message()) : Set.of();
            for (Target target : targets(project, parser.parse(commit.message()))) {
                DevLink link = upsert(project, repository, target, DevLinkKind.COMMIT, commit.sha(), created -> {
                    created.setTitle(truncate(firstLine(commit.message()), DevLink.MAX_TITLE_LENGTH));
                    created.setUrl(fit(commit.url()));
                    created.setAuthorName(truncate(commit.authorName(), DevLink.MAX_AUTHOR_LENGTH));
                    created.setAuthor(author);
                    created.setOccurredAt(occurredAt);
                }, null).link();
                // Every push of the commit to the default branch counts: it is often pushed to a feature branch first.
                if (target.taskId() != null && closed.contains(target.uid())) {
                    trigger(triggers, project, link, Kind.FORGE_CLOSING_COMMIT, repository, shortSha(commit.sha()));
                }
            }
        }
    }

    private void branch(Project project, ScmRepository repository, ReferenceParser parser, String name, String url,
                        boolean active, boolean created, Author author, List<ForgeTrigger> triggers) {
        if (name == null || name.length() > DevLink.MAX_KEY_LENGTH) {
            return;
        }
        if (!active) {
            linkRepository.updateState(repository.getId(), DevLinkKind.BRANCH, name, DevLinkState.DELETED);
            return;
        }
        Instant now = Instant.now(clock);
        for (Target target : targets(project, parser.parse(name))) {
            DevLink link = activateBranch(project, repository, target, name, url, now, author);
            if (created && target.storyId() != null) {
                trigger(triggers, project, link, Kind.FORGE_BRANCH_CREATED, repository, name);
            }
        }
    }

    /** Who a branch link is attributed to: user is set only for a matched member (or the Kanop caller). */
    private record Author(String name, User user) {

        static final Author NONE = new Author(null, null);
    }

    // A branch first seen from an unmatched account is attributed to the first matched member who pushes to it.
    private DevLink activateBranch(Project project, ScmRepository repository, Target target, String name, String url,
                                   Instant now, Author author) {
        return upsert(project, repository, target, DevLinkKind.BRANCH, name, link -> {
            link.setTitle(truncate(name, DevLink.MAX_TITLE_LENGTH));
            link.setUrl(fit(url));
            link.setState(DevLinkState.ACTIVE);
            link.setOccurredAt(now);
            link.setAuthorName(truncate(author.name(), DevLink.MAX_AUTHOR_LENGTH));
            link.setAuthor(author.user());
        }, link -> {
            if (link.getUrl() == null) {
                link.setUrl(fit(url));
            }
            if (link.getAuthor() == null && author.user() != null) {
                link.setAuthorName(truncate(author.name(), DevLink.MAX_AUTHOR_LENGTH));
                link.setAuthor(author.user());
            }
            if (link.getState() != DevLinkState.ACTIVE) {
                link.setState(DevLinkState.ACTIVE);
                link.setOccurredAt(now);
            }
        }).link();
    }

    private Optional<ReviewToComment> review(Project project, ScmRepository repository, ReferenceParser parser,
                                             ReviewEvent review, List<ForgeTrigger> triggers) {
        if (review.number() <= 0) {
            return Optional.empty();
        }
        Instant occurredAt = review.updatedAt() == null ? Instant.now(clock) : review.updatedAt();
        DevLinkState state = DevLinkState.valueOf(review.state().name());
        User author = author(project, repository, review.authorEmail(), review.emailVerified(),
                review.authorAccountId());
        Consumer<DevLink> fill = link -> {
            link.setTitle(truncate(review.title(), DevLink.MAX_TITLE_LENGTH));
            link.setUrl(fit(review.url()));
            link.setState(state);
            link.setOccurredAt(occurredAt);
            if (review.headSha() != null) {
                link.setHeadSha(review.headSha());
            }
            if (review.authorName() != null) {
                link.setAuthorName(truncate(review.authorName(), DevLink.MAX_AUTHOR_LENGTH));
                link.setAuthor(author);
            }
        };
        List<Long> newStories = new ArrayList<>();
        for (Target target : targets(project, parser.parse(review.title(), review.sourceBranch()))) {
            Upserted upserted = upsert(project, repository, target, DevLinkKind.REVIEW,
                    String.valueOf(review.number()), fill, link -> {
                        boolean stale = link.getOccurredAt() != null && link.getOccurredAt().isAfter(occurredAt);
                        if (link.getState() != DevLinkState.MERGED && !stale) {
                            fill.accept(link);
                        }
                    });
            if (upserted.created() && target.storyId() != null) {
                newStories.add(target.storyId());
            }
            // Only the event that merges the review triggers: a later event on a merged review moves nothing.
            if (state == DevLinkState.MERGED && upserted.previousState() != DevLinkState.MERGED
                    && upserted.link().getState() == DevLinkState.MERGED) {
                trigger(triggers, project, upserted.link(), Kind.FORGE_REVIEW_MERGED, repository,
                        "#" + review.number());
            }
        }
        return newStories.isEmpty() ? Optional.empty() : claimComment(project, repository, review.number(), newStories);
    }

    // The marker is written in this transaction: a concurrent claim fails on its unique key, and its retry finds it.
    private Optional<ReviewToComment> claimComment(Project project, ScmRepository repository, long number,
                                                   List<Long> storyIds) {
        if (!settingsService.commentsOnReviews(project.getId())
                || commentRepository.existsByRepositoryIdAndReviewNumber(repository.getId(), number)) {
            return Optional.empty();
        }
        ScmReviewComment marker = new ScmReviewComment();
        marker.setRepositoryId(repository.getId());
        marker.setReviewNumber(number);
        commentRepository.save(marker);
        return Optional.of(new ReviewToComment(repository.getId(), number, List.copyOf(storyIds)));
    }

    /** The link after the upsert; previousState is null for a created link. */
    private record Upserted(DevLink link, boolean created, DevLinkState previousState) {
    }

    private Upserted upsert(Project project, ScmRepository repository, Target target, DevLinkKind kind, String key,
                            Consumer<DevLink> create, Consumer<DevLink> update) {
        DevLink existing = linkRepository.findByRepositoryIdAndKindAndExternalKey(repository.getId(), kind, key)
                .stream().filter(target::matches).findFirst().orElse(null);
        if (existing != null) {
            DevLinkState previous = existing.getState();
            if (update != null) {
                update.accept(existing);
            }
            return new Upserted(existing, false, previous);
        }
        DevLink link = new DevLink();
        link.setProjectId(project.getId());
        link.setRepository(repository);
        link.setStoryId(target.storyId());
        link.setTaskId(target.taskId());
        link.setKind(kind);
        link.setExternalKey(key);
        create.accept(link);
        linkRepository.save(link);
        return new Upserted(link, true, null);
    }

    // Only a verified link (its author an enabled member when it was recorded) may move its item.
    private static void trigger(List<ForgeTrigger> triggers, Project project, DevLink link, Kind kind,
                                ScmRepository repository, String key) {
        if (link.getAuthor() != null) {
            triggers.add(new ForgeTrigger(project.getId(), link.getStoryId(), link.getTaskId(),
                    link.getAuthor().getId(), new StateChangeCause(kind, repository.getFullPath() + " " + key)));
        }
    }

    private List<Target> targets(Project project, References references) {
        List<Target> targets = new ArrayList<>();
        references.stories().forEach(uid -> storyRepository.findByProjectIdAndUid(project.getId(), uid)
                .ifPresent(story -> targets.add(new Target(story.getId(), null, uid))));
        references.tasks().forEach(uid -> taskRepository.findByProjectIdAndUid(project.getId(), uid)
                .ifPresent(task -> targets.add(new Target(null, task.getId(), uid))));
        return targets;
    }

    private Author pusher(Project project, ScmRepository repository, ScmPusher pusher) {
        return pusher == null ? Author.NONE : new Author(pusher.name(),
                author(project, repository, pusher.email(), pusher.email() != null, pusher.accountId()));
    }

    // An address the forge vouches for, else the forge account the event comes from once a Product Owner or Scrum
    // Master confirmed it; either way only an enabled member (team, project role or team owner) at recording time.
    private User author(Project project, ScmRepository repository, String email, boolean verified, String accountId) {
        Optional<User> byEmail = verified && email != null
                ? userRepository.findByEmail(email.toLowerCase(Locale.ROOT)).filter(user -> member(project, user))
                : Optional.empty();
        return byEmail.or(() -> confirmedAccountUser(repository, accountId)
                .filter(user -> member(project, user))).orElse(null);
    }

    /** The enabled member behind a confirmed forge account of the repository's connection, else null. */
    User confirmedMember(Project project, ScmRepository repository, String accountId) {
        return confirmedAccountUser(repository, accountId).filter(user -> member(project, user)).orElse(null);
    }

    // Only an account a Product Owner or Scrum Master confirmed (ScmAccountService) attributes links.
    private Optional<User> confirmedAccountUser(ScmRepository repository, String accountId) {
        return accountId == null ? Optional.empty() : accountRepository
                .findByConnectionIdAndExternalIdAndConfirmedAtIsNotNull(repository.getConnection().getId(), accountId)
                .map(ScmAccount::getUser);
    }

    private boolean member(Project project, User user) {
        return user.isEnabled() && memberships.of(project.getId(), user.getId()).member();
    }

    private static String shortSha(String sha) {
        return sha.length() > SHORT_SHA ? sha.substring(0, SHORT_SHA) : sha;
    }

    private static String firstLine(String message) {
        if (message == null) {
            return null;
        }
        int end = message.indexOf('\n');
        return (end < 0 ? message : message.substring(0, end)).strip();
    }

    // A cut URL would point elsewhere: too long means no URL.
    private static String fit(String url) {
        return url == null || url.length() <= DevLink.MAX_URL_LENGTH ? url : null;
    }

    private static String truncate(String value, int max) {
        return value == null || value.length() <= max ? value : value.substring(0, max);
    }
}
