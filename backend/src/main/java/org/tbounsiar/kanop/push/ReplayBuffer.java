// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.push;

import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.List;
import java.util.Optional;
import org.tbounsiar.kanop.api.event.EntityChangedEvent;

/**
 * The last events of the node, by sequence, for the streams reconnecting with a last event id. Not thread-safe:
 * the caller serializes access. {@code floor} is the newest sequence no longer replayable: an id below it was
 * evicted, dropped or comes from a previous run. Bounded by count and by the summed {@code bytes} of the entries.
 */
final class ReplayBuffer {

    /** itemJson: the item rendered once for every reader, null when it is rendered per reader. */
    record Entry(long seq, Instant at, EntityChangedEvent event, String itemJson, long bytes) {
    }

    private final int capacity;
    private final long maxBytes;
    private final Deque<Entry> entries = new ArrayDeque<>();
    private long bytes;
    private long floor;
    private long last;

    ReplayBuffer(int capacity, long maxBytes, long start) {
        this.capacity = capacity;
        this.maxBytes = maxBytes;
        this.floor = start - 1;
        this.last = start - 1;
    }

    Entry append(Instant at, EntityChangedEvent event, String itemJson, long size) {
        Entry entry = new Entry(++last, at, event, itemJson, size);
        entries.addLast(entry);
        bytes += size;
        while (!entries.isEmpty() && (entries.size() > capacity || bytes > maxBytes)) {
            evictFirst();
        }
        return entry;
    }

    // Events were not kept or not delivered: nothing before now can be replayed.
    void gap() {
        last++;
        floor = last;
        entries.clear();
        bytes = 0;
    }

    void evictBefore(Instant limit) {
        while (!entries.isEmpty() && entries.peekFirst().at().isBefore(limit)) {
            evictFirst();
        }
    }

    long last() {
        return last;
    }

    long floor() {
        return floor;
    }

    // Empty when the id cannot be resumed from (too old, unknown, from another run).
    Optional<List<Entry>> after(long lastId) {
        if (lastId < floor || lastId > last) {
            return Optional.empty();
        }
        return Optional.of(entries.stream().filter(entry -> entry.seq() > lastId).toList());
    }

    private void evictFirst() {
        Entry evicted = entries.removeFirst();
        bytes -= evicted.bytes();
        floor = evicted.seq();
    }
}
