// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.context.MessageSource;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.model.Comment;
import org.tbounsiar.kanop.api.model.Story;
import org.tbounsiar.kanop.api.model.StoryFollower;
import org.tbounsiar.kanop.api.model.StoryState;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.CommentRepository;
import org.tbounsiar.kanop.api.repository.StoryFollowerRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.api.service.StoryNotice.Kind;
import org.tbounsiar.kanop.config.security.ProjectSecurity;

// Recipients are resolved when the mail is built, not when the event happened: a follower who left a
// private project, disabled the account or opted out in the meantime gets nothing.
@Component
@RequiredArgsConstructor
public class NotificationComposer {

    private static final int MAX_BODY = 1000;
    private static final int MAX_SUBJECT_NAME = 60;

    private final StoryRepository storyRepository;
    private final CommentRepository commentRepository;
    private final StoryFollowerRepository followerRepository;
    private final UserRepository userRepository;
    private final ProjectSecurity security;
    private final MessageSource messages;
    private final PublicLinks links;

    @Transactional(readOnly = true)
    public List<NotificationMail> compose(List<StoryNotice> notices) {
        List<StoryNotice> merged = merge(notices);
        Map<Long, Story> stories = PlanningSupport.index(
                storyRepository.findAllById(ids(merged, StoryNotice::storyId)), Story::getId);
        if (stories.isEmpty()) {
            return List.of();
        }
        Map<Long, Comment> comments = PlanningSupport.index(
                commentRepository.findAllById(ids(merged, StoryNotice::commentId)), Comment::getId);
        Map<Long, User> actors = PlanningSupport.index(
                userRepository.findAllById(ids(merged, StoryNotice::actorId)), User::getId);
        Map<Long, List<User>> followers = followerRepository.findWithUserByStoryIdIn(stories.keySet()).stream()
                .collect(Collectors.groupingBy(follower -> follower.getStory().getId(),
                        Collectors.mapping(StoryFollower::getUser, Collectors.toList())));

        Map<String, Boolean> readable = new HashMap<>();
        Map<Long, User> recipients = new LinkedHashMap<>();
        Map<Long, List<StoryNotice>> received = new LinkedHashMap<>();
        for (StoryNotice notice : merged) {
            Story story = stories.get(notice.storyId());
            if (story == null || (notice.commentId() != null && !comments.containsKey(notice.commentId()))) {
                continue;
            }
            Long projectId = story.getProject().getId();
            for (User user : followers.getOrDefault(story.getId(), List.of())) {
                if (user.getId().equals(notice.actorId()) || !user.isEmailNotifications()
                        || user.getEmail() == null || user.getEmail().isBlank()
                        || !readable.computeIfAbsent(user.getId() + ":" + projectId,
                                key -> security.canRead(user, projectId))) {
                    continue;
                }
                recipients.putIfAbsent(user.getId(), user);
                received.computeIfAbsent(user.getId(), key -> new ArrayList<>()).add(notice);
            }
        }
        List<NotificationMail> mails = new ArrayList<>();
        received.forEach((userId, items) -> mails.add(
                render(recipients.get(userId), items, stories, comments, actors)));
        return mails;
    }

    // Several state changes of one story in one transaction collapse into first state -> last state.
    private static List<StoryNotice> merge(List<StoryNotice> notices) {
        List<StoryNotice> merged = new ArrayList<>();
        Map<Long, Integer> statePositions = new HashMap<>();
        for (StoryNotice notice : notices) {
            if (notice.kind() != Kind.STATE_CHANGED) {
                merged.add(notice);
                continue;
            }
            Integer position = statePositions.get(notice.storyId());
            if (position == null) {
                statePositions.put(notice.storyId(), merged.size());
                merged.add(notice);
            } else {
                StoryNotice first = merged.get(position);
                merged.set(position, StoryNotice.stateChanged(notice.storyId(), notice.actorId(), first.from(),
                        notice.to(), notice.cause() != null ? notice.cause() : first.cause()));
            }
        }
        return merged.stream().filter(notice -> notice.kind() != Kind.STATE_CHANGED || notice.from() != notice.to())
                .toList();
    }

    private NotificationMail render(User user, List<StoryNotice> items, Map<Long, Story> stories,
                                    Map<Long, Comment> comments, Map<Long, User> actors) {
        Locale locale = Locale.forLanguageTag(user.getLanguage());
        String project = stories.get(items.getFirst().storyId()).getProject().getName();
        List<String> entries = new ArrayList<>();
        for (StoryNotice item : items) {
            Story story = stories.get(item.storyId());
            String actor = actorName(actors.get(item.actorId()), locale);
            String link = message("notification.link", locale,
                    links.story(story.getProject().getId(), story.getId()));
            String entry = switch (item.kind()) {
                case COMMENT_ADDED -> message("notification.commented", locale, actor, key(story), story.getName())
                        + "\n\n" + indent(truncate(comments.get(item.commentId()).getBody())) + "\n";
                case COMMENT_EDITED -> message("notification.commentEdited", locale, actor, key(story),
                        story.getName());
                case STATE_CHANGED -> item.cause() == null
                        ? message("notification.stateChanged", locale, key(story), story.getName(),
                        state(item.from(), locale), state(item.to(), locale), actor)
                        : message("notification.stateChangedBy", locale, key(story), story.getName(),
                        state(item.from(), locale), state(item.to(), locale), actor, cause(item, locale));
            };
            entries.add(entry + "\n" + link);
        }
        int storyCount = (int) items.stream().map(StoryNotice::storyId).distinct().count();
        String subject = items.size() == 1 ? subject(project, items.getFirst(), stories, actors, locale)
                : message("notification.subject.several", locale, project, storyCount);
        String text = message("notification.greeting", locale, user.getFirstName(), project) + "\n\n"
                + String.join("\n\n", entries) + "\n\n"
                + message("notification.footer", locale, storyCount, links.page("/settings/notifications"));
        return new NotificationMail(user.getId(), user.getEmail(), singleLine(subject), text);
    }

    private String subject(String project, StoryNotice item, Map<Long, Story> stories, Map<Long, User> actors,
                           Locale locale) {
        Story story = stories.get(item.storyId());
        String name = shorten(story.getName());
        String actor = actorName(actors.get(item.actorId()), locale);
        return switch (item.kind()) {
            case COMMENT_ADDED -> message("notification.subject.commented", locale, project, key(story), name,
                    actor);
            case COMMENT_EDITED -> message("notification.subject.commentEdited", locale, project, key(story), name,
                    actor);
            case STATE_CHANGED -> message("notification.subject.stateChanged", locale, project, key(story), name,
                    state(item.from(), locale), state(item.to(), locale));
        };
    }

    private String cause(StoryNotice item, Locale locale) {
        return message("notification.cause." + item.cause().kind().name(), locale, item.cause().label());
    }

    private static String key(Story story) {
        return story.getProject().getPkey() + "-" + story.getUid();
    }

    private String actorName(User actor, Locale locale) {
        return actor == null ? message("notification.someone", locale)
                : actor.getFirstName() + " " + actor.getLastName();
    }

    private String state(StoryState state, Locale locale) {
        return message("story.state." + state.name(), locale);
    }

    private String message(String code, Locale locale, Object... args) {
        return messages.getMessage(code, args, locale);
    }

    private static String shorten(String name) {
        return name.length() <= MAX_SUBJECT_NAME ? name : name.substring(0, MAX_SUBJECT_NAME).strip() + "…";
    }

    private static String truncate(String body) {
        return body.length() <= MAX_BODY ? body : body.substring(0, MAX_BODY) + "…";
    }

    private static String indent(String body) {
        return body.lines().map(line -> "    " + line).collect(Collectors.joining("\n"));
    }

    // Story names and user names end up in a mail header.
    private static String singleLine(String value) {
        return value.replaceAll("[\\r\\n]+", " ");
    }

    private static Set<Long> ids(List<StoryNotice> notices, Function<StoryNotice, Long> id) {
        return notices.stream().map(id).filter(Objects::nonNull).collect(Collectors.toSet());
    }
}
