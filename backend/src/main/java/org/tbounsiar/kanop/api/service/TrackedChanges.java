// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.tbounsiar.kanop.api.event.EntityChangedEvent.FormerReaders;

/**
 * The entities written by one transaction, coalesced per entity, in the order of their first write, and the
 * readers of the projects it deletes.
 */
final class TrackedChanges {

    enum Kind {
        INSERT, UPDATE, DELETE
    }

    record Key(Class<?> type, Long id) {
    }

    /** refs: ids of the associations after the write (before, for a deletion); oldRefs: before an update. */
    static final class Tracked {

        final Class<?> type;
        final Long id;
        Kind kind;
        final boolean derived;
        final Set<String> dirty = new HashSet<>();
        final Map<String, Long> refs = new HashMap<>();
        final Map<String, Long> oldRefs = new HashMap<>();

        Tracked(Class<?> type, Long id, Kind kind, boolean derived) {
            this.type = type;
            this.id = id;
            this.kind = kind;
            this.derived = derived;
        }
    }

    private final Map<Key, Tracked> changes = new LinkedHashMap<>();
    private final Map<Long, FormerReaders> formerReaders = new HashMap<>();
    final Long actorId;
    final String originClientId;

    TrackedChanges(Long actorId, String originClientId) {
        this.actorId = actorId;
        this.originClientId = originClientId;
    }

    void record(Class<?> type, Long id, Kind kind, Set<String> dirty, Map<String, Long> refs,
                Map<String, Long> oldRefs) {
        Key key = new Key(type, id);
        Tracked tracked = changes.get(key);
        if (tracked == null) {
            tracked = new Tracked(type, id, kind, false);
            changes.put(key, tracked);
        } else if (kind == Kind.DELETE && tracked.kind == Kind.INSERT) {
            changes.remove(key);
            return;
        } else if (kind == Kind.DELETE) {
            tracked.kind = Kind.DELETE;
        }
        tracked.dirty.addAll(dirty);
        tracked.refs.putAll(refs);
        oldRefs.forEach(tracked.oldRefs::putIfAbsent);
    }

    // The first capture of a project wins: it was taken before any of its rows went.
    void formerReaders(Long projectId, FormerReaders readers) {
        formerReaders.putIfAbsent(projectId, readers);
    }

    FormerReaders formerReaders(Long projectId) {
        return formerReaders.get(projectId);
    }

    // A parent whose counters depend on a changed child; never overrides a change of the parent itself.
    void derive(Class<?> type, Long id) {
        changes.putIfAbsent(new Key(type, id), new Tracked(type, id, Kind.UPDATE, true));
    }

    boolean isEmpty() {
        return changes.isEmpty();
    }

    List<Tracked> all() {
        return new ArrayList<>(changes.values());
    }

    Tracked find(Class<?> type, Long id) {
        return changes.get(new Key(type, id));
    }
}
