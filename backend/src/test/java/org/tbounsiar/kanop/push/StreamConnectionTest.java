// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.push;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.web.servlet.mvc.method.annotation.ResponseBodyEmitter.DataWithMediaType;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;
import org.tbounsiar.kanop.auth.token.TokenLimits;

class StreamConnectionTest {

    private static Set<DataWithMediaType> message(int length) {
        return SseEmitter.event().data("x".repeat(length), MediaType.TEXT_PLAIN).build();
    }

    private static StreamConnection connection(int capacity, long maxBytes) {
        return new StreamConnection(new SseEmitter(), 1L, Set.of(), null, null, TokenLimits.NONE, capacity, maxBytes);
    }

    @Test
    void weighsAMessageByTheLengthOfItsText() {
        Set<DataWithMediaType> message = message(100);
        assertTrue(StreamConnection.bytes(message) >= 100);
        assertTrue(StreamConnection.bytes(message) < 120);
    }

    @Test
    void refusesWhatWouldGoBeyondTheBytesWaiting() {
        Set<DataWithMediaType> large = message(600);
        StreamConnection connection = connection(100, 1000);
        assertTrue(connection.offer(large));
        assertFalse(connection.offer(large));
        assertTrue(connection.offer(message(100)));
    }

    @Test
    void refusesBeyondTheMessagesWaiting() {
        StreamConnection connection = connection(2, 1000);
        assertTrue(connection.offer(message(1)));
        assertTrue(connection.offerLater(List::of));
        assertFalse(connection.offer(message(1)));
    }

    @Test
    void refusesEverythingOnceEnded() {
        StreamConnection connection = connection(10, 1000);
        connection.end();
        assertTrue(connection.closed());
        assertFalse(connection.offer(message(1)));
        assertFalse(connection.offerLater(List::of));
        assertEquals(1L, connection.userId);
    }
}
