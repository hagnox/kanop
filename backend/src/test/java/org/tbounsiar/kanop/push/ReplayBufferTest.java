// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.push;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.tbounsiar.kanop.api.event.EntityChangedEvent;
import org.tbounsiar.kanop.api.event.EntityChangedEvent.Change;
import org.tbounsiar.kanop.api.event.EntityChangedEvent.Entity;

class ReplayBufferTest {

    private static final EntityChangedEvent EVENT = new EntityChangedEvent(Entity.STORY, Change.UPDATED, 1L, 1L,
            null, null, null, null, null, false);
    private static final long UNBOUNDED = Long.MAX_VALUE;

    private static void append(ReplayBuffer buffer, Instant at, long bytes) {
        buffer.append(at, EVENT, "null", bytes);
    }

    @Test
    void replaysWhatFollowsAKnownId() {
        ReplayBuffer buffer = new ReplayBuffer(10, UNBOUNDED, 100);
        append(buffer, Instant.now(), 1);
        append(buffer, Instant.now(), 1);
        append(buffer, Instant.now(), 1);
        assertEquals(List.of(101L, 102L), buffer.after(100).orElseThrow().stream().map(ReplayBuffer.Entry::seq).toList());
        assertTrue(buffer.after(102).orElseThrow().isEmpty());
        assertTrue(buffer.after(99).isPresent());
    }

    @Test
    void anIdEvictedByTheCapacityIsTooOld() {
        ReplayBuffer buffer = new ReplayBuffer(2, UNBOUNDED, 100);
        append(buffer, Instant.now(), 1);
        append(buffer, Instant.now(), 1);
        append(buffer, Instant.now(), 1);
        assertTrue(buffer.after(99).isEmpty());
        assertTrue(buffer.after(100).isPresent());
    }

    @Test
    void anIdEvictedByTheByteBoundIsTooOld() {
        ReplayBuffer buffer = new ReplayBuffer(10, 1000, 100);
        append(buffer, Instant.now(), 600);
        append(buffer, Instant.now(), 300);
        assertTrue(buffer.after(99).isPresent());
        append(buffer, Instant.now(), 300);
        assertEquals(100, buffer.floor());
        assertTrue(buffer.after(99).isEmpty());
        assertEquals(List.of(101L, 102L), buffer.after(100).orElseThrow().stream().map(ReplayBuffer.Entry::seq).toList());
    }

    @Test
    void anEntryLargerThanTheByteBoundIsNotKept() {
        ReplayBuffer buffer = new ReplayBuffer(10, 1000, 100);
        append(buffer, Instant.now(), 1);
        append(buffer, Instant.now(), 5000);
        assertEquals(101, buffer.floor());
        assertTrue(buffer.after(101).orElseThrow().isEmpty());
        append(buffer, Instant.now(), 1);
        assertEquals(List.of(102L), buffer.after(101).orElseThrow().stream().map(ReplayBuffer.Entry::seq).toList());
    }

    @Test
    void anIdEvictedByAgeIsTooOld() {
        ReplayBuffer buffer = new ReplayBuffer(10, UNBOUNDED, 100);
        append(buffer, Instant.now().minusSeconds(700), 1);
        append(buffer, Instant.now(), 1);
        buffer.evictBefore(Instant.now().minusSeconds(600));
        assertTrue(buffer.after(99).isEmpty());
        assertEquals(1, buffer.after(100).orElseThrow().size());
    }

    @Test
    void afterAGapNothingOlderCanBeReplayed() {
        ReplayBuffer buffer = new ReplayBuffer(10, 1000, 100);
        append(buffer, Instant.now(), 900);
        buffer.gap();
        assertTrue(buffer.after(100).isEmpty());
        assertTrue(buffer.after(buffer.last()).orElseThrow().isEmpty());
        append(buffer, Instant.now(), 900);
        assertEquals(1, buffer.after(buffer.floor()).orElseThrow().size());
    }

    @Test
    void anIdAheadOfTheSequenceIsUnknown() {
        ReplayBuffer buffer = new ReplayBuffer(10, UNBOUNDED, 100);
        append(buffer, Instant.now(), 1);
        assertTrue(buffer.after(500).isEmpty());
    }
}
