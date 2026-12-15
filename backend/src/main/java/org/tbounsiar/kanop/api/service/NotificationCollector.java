// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.ArrayList;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.tbounsiar.kanop.api.event.CommentAddedEvent;
import org.tbounsiar.kanop.api.event.CommentEditedEvent;
import org.tbounsiar.kanop.api.event.StoryStateChangedEvent;
import org.tbounsiar.kanop.api.model.CommentTargetType;
import org.tbounsiar.kanop.api.service.StoryNotice.Kind;

// Buffers the notices of the current transaction so that one commit gives at most one mail per recipient
// and a rollback gives none.
@Component
@RequiredArgsConstructor
public class NotificationCollector {

    private final NotificationMailer mailer;

    @EventListener
    public void onCommentAdded(CommentAddedEvent event) {
        if (event.targetType() == CommentTargetType.STORY) {
            collect(StoryNotice.comment(Kind.COMMENT_ADDED, event.targetId(), event.actorId(), event.commentId()));
        }
    }

    @EventListener
    public void onCommentEdited(CommentEditedEvent event) {
        if (event.targetType() == CommentTargetType.STORY) {
            collect(StoryNotice.comment(Kind.COMMENT_EDITED, event.targetId(), event.actorId(), event.commentId()));
        }
    }

    @EventListener
    public void onStateChanged(StoryStateChangedEvent event) {
        collect(StoryNotice.stateChanged(event.storyId(), event.actorId(), event.from(), event.to(), event.cause()));
    }

    private void collect(StoryNotice notice) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            mailer.dispatch(List.of(notice));
            return;
        }
        batch().notices.add(notice);
    }

    // Kept among the registered synchronizations rather than as a bound resource, so a suspended
    // transaction keeps its own batch.
    private Batch batch() {
        for (TransactionSynchronization synchronization : TransactionSynchronizationManager.getSynchronizations()) {
            if (synchronization instanceof Batch batch) {
                return batch;
            }
        }
        Batch batch = new Batch(mailer);
        TransactionSynchronizationManager.registerSynchronization(batch);
        return batch;
    }

    private static final class Batch implements TransactionSynchronization {

        private final NotificationMailer mailer;
        private final List<StoryNotice> notices = new ArrayList<>();

        private Batch(NotificationMailer mailer) {
            this.mailer = mailer;
        }

        @Override
        public void afterCommit() {
            mailer.dispatch(List.copyOf(notices));
        }
    }
}
