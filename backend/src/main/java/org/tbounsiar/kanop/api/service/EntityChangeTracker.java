// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import jakarta.annotation.PostConstruct;
import jakarta.persistence.EntityManagerFactory;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.hibernate.engine.spi.SessionFactoryImplementor;
import org.hibernate.event.service.spi.EventListenerRegistry;
import org.hibernate.event.spi.DeleteContext;
import org.hibernate.event.spi.DeleteEvent;
import org.hibernate.event.spi.DeleteEventListener;
import org.hibernate.event.spi.EventType;
import org.hibernate.event.spi.PostCollectionUpdateEvent;
import org.hibernate.event.spi.PostCollectionUpdateEventListener;
import org.hibernate.event.spi.PostDeleteEvent;
import org.hibernate.event.spi.PostDeleteEventListener;
import org.hibernate.event.spi.PostInsertEvent;
import org.hibernate.event.spi.PostInsertEventListener;
import org.hibernate.event.spi.PostUpdateEvent;
import org.hibernate.event.spi.PostUpdateEventListener;
import org.hibernate.persister.entity.EntityPersister;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.tbounsiar.kanop.api.event.ChangeAudience;
import org.tbounsiar.kanop.api.event.EntityChangedEvent.FormerReaders;
import org.tbounsiar.kanop.api.model.AcceptanceTest;
import org.tbounsiar.kanop.api.model.Activity;
import org.tbounsiar.kanop.api.model.BaseEntity;
import org.tbounsiar.kanop.api.model.BoardColumn;
import org.tbounsiar.kanop.api.model.Comment;
import org.tbounsiar.kanop.api.model.DocAttachment;
import org.tbounsiar.kanop.api.model.DocPage;
import org.tbounsiar.kanop.api.model.DocSpace;
import org.tbounsiar.kanop.api.model.DocSpaceMember;
import org.tbounsiar.kanop.api.model.Feature;
import org.tbounsiar.kanop.api.model.ItemAttachment;
import org.tbounsiar.kanop.api.model.PokerCard;
import org.tbounsiar.kanop.api.model.PokerRound;
import org.tbounsiar.kanop.api.model.PokerVote;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.ProjectApp;
import org.tbounsiar.kanop.api.model.ProjectMember;
import org.tbounsiar.kanop.api.model.Release;
import org.tbounsiar.kanop.api.model.RetrospectiveBoard;
import org.tbounsiar.kanop.api.model.RetrospectiveCard;
import org.tbounsiar.kanop.api.model.RetrospectiveVote;
import org.tbounsiar.kanop.api.model.Sprint;
import org.tbounsiar.kanop.api.model.Story;
import org.tbounsiar.kanop.api.model.Task;
import org.tbounsiar.kanop.api.model.Team;
import org.tbounsiar.kanop.api.model.TeamMember;
import org.tbounsiar.kanop.api.repository.ProjectMemberRepository;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.common.ClientOrigin;
import org.tbounsiar.kanop.config.KanopProperties;

/**
 * Records every insert, update and delete of the entities the event streams carry, per transaction, and hands
 * them to {@link EntityChangePublisher} after the commit. Listening to Hibernate rather than to the services
 * catches the indirect writes too (renumbered ranks, stories sent back to the backlog, tasks reset by a sprint
 * close, membership reconciliation). Nothing is recorded while push is off or no stream is open; a write skipped
 * because no stream was open is reported at the commit ({@link ChangeAudience#missed()}), so a stream opened
 * between the write and the commit is reset rather than left without the change. The readers of a deleted
 * project are captured when it is removed (see {@link #onDelete(DeleteEvent)}).
 */
@Component
@RequiredArgsConstructor
public class EntityChangeTracker implements PostInsertEventListener, PostUpdateEventListener,
        PostDeleteEventListener, PostCollectionUpdateEventListener, DeleteEventListener {

    static final Set<Class<?>> TRACKED = Set.of(Project.class, ProjectApp.class, Team.class, TeamMember.class,
            ProjectMember.class, Story.class, Task.class, Feature.class, AcceptanceTest.class, Sprint.class,
            Release.class, BoardColumn.class, Comment.class, Activity.class, RetrospectiveBoard.class,
            RetrospectiveCard.class, RetrospectiveVote.class, PokerVote.class,
            PokerRound.class, PokerCard.class, DocPage.class, DocAttachment.class, DocSpace.class,
            DocSpaceMember.class, ItemAttachment.class);

    private final EntityManagerFactory entityManagerFactory;
    private final ObjectProvider<ChangeAudience> audience;
    private final EntityChangePublisher publisher;
    private final KanopProperties properties;
    private final ProjectMemberRepository projectMemberRepository;

    @PostConstruct
    void register() {
        EventListenerRegistry registry = entityManagerFactory.unwrap(SessionFactoryImplementor.class)
                .getServiceRegistry().getService(EventListenerRegistry.class);
        registry.prependListeners(EventType.DELETE, this);
        registry.appendListeners(EventType.POST_INSERT, this);
        registry.appendListeners(EventType.POST_UPDATE, this);
        registry.appendListeners(EventType.POST_DELETE, this);
        registry.appendListeners(EventType.POST_COLLECTION_UPDATE, this);
    }

    // Called by remove(), before Hibernate schedules the deletion, outside any flush: the project's rows are all
    // there (the database deletes its member rows with it), so the query sees who reads it. After the commit the
    // project lists nobody, and project.deleted would reach only the streams whose access happened to be cached.
    // Taken even while no stream is open: one may open before the commit.
    @Override
    public void onDelete(DeleteEvent event) {
        if (!properties.push().enabled() || event.isOrphanRemovalBeforeUpdates()
                || !(event.getObject() instanceof Project project) || project.getId() == null
                || audience.getIfAvailable() == null) {
            return;
        }
        Collector collector = current();
        if (collector != null) {
            collector.changes.formerReaders(project.getId(), new FormerReaders(
                    Set.copyOf(projectMemberRepository.findMemberUserIds(project.getId())),
                    !project.isPrivateProject()));
        }
    }

    // A removal cascaded from another entity: a query there would flush in the middle of the cascade. No entity
    // cascades to Project; such a deletion would be decided from the reader cache.
    @Override
    public void onDelete(DeleteEvent event, DeleteContext transientEntities) {
    }

    @Override
    public void onPostInsert(PostInsertEvent event) {
        record(event.getEntity(), event.getId(), TrackedChanges.Kind.INSERT, Set.of(),
                refs(event.getPersister(), event.getState()), Map.of());
    }

    @Override
    public void onPostUpdate(PostUpdateEvent event) {
        EntityPersister persister = event.getPersister();
        Set<String> dirty = new HashSet<>();
        if (event.getDirtyProperties() != null) {
            for (int index : event.getDirtyProperties()) {
                dirty.add(persister.getPropertyNames()[index]);
            }
        }
        record(event.getEntity(), event.getId(), TrackedChanges.Kind.UPDATE, dirty,
                refs(persister, event.getState()), refs(persister, event.getOldState()));
    }

    @Override
    public void onPostDelete(PostDeleteEvent event) {
        record(event.getEntity(), event.getId(), TrackedChanges.Kind.DELETE, Set.of(),
                refs(event.getPersister(), event.getDeletedState()), Map.of());
    }

    // Tags are element collections: changing only them updates no column of the owner.
    @Override
    public void onPostUpdateCollection(PostCollectionUpdateEvent event) {
        Object owner = event.getAffectedOwnerOrNull();
        if (owner instanceof BaseEntity entity) {
            String role = event.getCollectionPersister().getRole();
            record(owner, entity.getId(), TrackedChanges.Kind.UPDATE,
                    Set.of(role.substring(role.lastIndexOf('.') + 1)), Map.of(), Map.of());
        }
    }

    @Override
    public boolean requiresPostCommitHandling(EntityPersister persister) {
        return false;
    }

    // A write outside any transaction synchronization can never be published after a commit: it counts as missed.
    private void record(Object entity, Object id, TrackedChanges.Kind kind, Set<String> dirty,
                        Map<String, Long> refs, Map<String, Long> oldRefs) {
        if (!properties.push().enabled() || !TRACKED.contains(entity.getClass()) || !(id instanceof Long entityId)) {
            return;
        }
        ChangeAudience listener = audience.getIfAvailable();
        if (listener == null) {
            return;
        }
        Collector collector = current();
        if (collector == null) {
            listener.missed();
        } else if (listener.listening()) {
            collector.changes.record(entity.getClass(), entityId, kind, dirty, refs, oldRefs);
        } else {
            collector.skipped = true;
        }
    }

    // Kept in a synchronization rather than a bound resource: synchronizations are suspended with their
    // transaction, so the writes of an inner REQUIRES_NEW transaction are published with that one.
    private Collector current() {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            return null;
        }
        for (TransactionSynchronization synchronization : TransactionSynchronizationManager.getSynchronizations()) {
            if (synchronization instanceof Collector collector && collector.owner == this) {
                return collector;
            }
        }
        Collector collector = new Collector(this, new TrackedChanges(CurrentUser.idOrNull(), ClientOrigin.current()));
        TransactionSynchronizationManager.registerSynchronization(collector);
        return collector;
    }

    private static Map<String, Long> refs(EntityPersister persister, Object[] state) {
        Map<String, Long> refs = new HashMap<>();
        if (state == null) {
            return refs;
        }
        String[] names = persister.getPropertyNames();
        for (int index = 0; index < state.length && index < names.length; index++) {
            if (state[index] instanceof BaseEntity entity && entity.getId() != null) {
                refs.put(names[index], entity.getId());
            }
        }
        return refs;
    }

    // skipped: some writes were not recorded because no stream was open at the time.
    private static final class Collector implements TransactionSynchronization {

        private final EntityChangeTracker owner;
        private final TrackedChanges changes;
        private boolean skipped;

        Collector(EntityChangeTracker owner, TrackedChanges changes) {
            this.owner = owner;
            this.changes = changes;
        }

        @Override
        public void afterCommit() {
            if (skipped) {
                owner.audience.ifAvailable(ChangeAudience::missed);
            }
            if (!changes.isEmpty()) {
                owner.publisher.publish(changes);
            }
        }
    }
}
