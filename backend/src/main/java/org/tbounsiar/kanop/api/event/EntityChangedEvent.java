// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.event;

import java.util.Locale;
import java.util.Set;

/**
 * A committed change of one entity, with its REST DTO in the state after the commit (null for a deletion).
 * Published after the commit only, so a rolled-back change never produces one. {@code recipientId} is set
 * for the events meant for one user (membership change, unread activity); the others go to the readers of
 * the project, or of the documentation space when {@code spaceId} is set (then {@code projectId} is null).
 * {@code item} may be a {@link ViewerSpecific} when its REST form depends on the reader.
 * {@code formerReaders} is set for {@code project.deleted} only, null otherwise. {@code readersChanged}: who may
 * read the project changed with this event without a membership row of their own changing (project created or
 * moved to another team, owner of its team changed); never sent.
 */
public record EntityChangedEvent(Entity entity, Change change, Long projectId, Long id, Object item, Long actorId,
                                 String originClientId, Long recipientId, FormerReaders formerReaders,
                                 boolean readersChanged, Long spaceId) {

    public EntityChangedEvent(Entity entity, Change change, Long projectId, Long id, Object item, Long actorId,
                              String originClientId, Long recipientId, FormerReaders formerReaders,
                              boolean readersChanged) {
        this(entity, change, projectId, id, item, actorId, originClientId, recipientId, formerReaders,
                readersChanged, null);
    }

    /**
     * Who could read a deleted project just before its deletion: its members (owner, team rows, project rows)
     * and, when it was public, whoever watched it. Captured in the deleting transaction: once it commits, the
     * project no longer lists anybody. Never sent.
     */
    public record FormerReaders(Set<Long> members, boolean publicProject) {

        public FormerReaders {
            members = Set.copyOf(members);
        }
    }

    /** Who receives the events of an entity, besides administrators. */
    public enum Audience {
        /** Whoever reads the project: members, and watchers of a public project. */
        READERS,
        /** Members of the project only, not the watchers of a public project. */
        MEMBERS,
        /** Product Owner, Scrum Master and developers only: not stakeholders, not watchers. */
        SCRUM_TEAM
    }

    public enum Entity {
        PROJECT("project"), STORY("story"), TASK("task"), FEATURE("feature"), ACCEPTANCE_TEST("acceptanceTest"),
        SPRINT("sprint"), RELEASE("release"), COMMENT("comment"), BOARD_COLUMN("boardColumn"), MEMBER("member"),
        TEAM("team"), ACTIVITY("activity"), MEMBERSHIP("membership"),
        RETROSPECTIVE("retrospective", Audience.MEMBERS), POKER_VOTE("pokerVote", Audience.SCRUM_TEAM),
        DOC_PAGE("docPage"), DOC_ATTACHMENT("docAttachment"), DOC_SPACE("docSpace"),
        DOC_SPACE_MEMBERSHIP("docSpaceMembership"), ATTACHMENT("attachment");

        private final String wireName;
        private final Audience audience;

        Entity(String wireName) {
            this(wireName, Audience.READERS);
        }

        Entity(String wireName, Audience audience) {
            this.wireName = wireName;
            this.audience = audience;
        }

        public String wireName() {
            return wireName;
        }

        public Audience audience() {
            return audience;
        }
    }

    public enum Change {
        CREATED, UPDATED, DELETED, MOVED, RANKED, ACTIVATED, CLOSED, CHANGED, UNREAD;

        public String wireName() {
            return name().toLowerCase(Locale.ROOT);
        }
    }

    public String eventName() {
        return entity.wireName() + "." + change.wireName();
    }
}
