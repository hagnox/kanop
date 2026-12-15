// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.push;

import java.io.IOException;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.Supplier;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.servlet.mvc.method.annotation.ResponseBodyEmitter.DataWithMediaType;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;
import org.tbounsiar.kanop.auth.token.TokenLimits;

/**
 * One open stream. Messages wait in an outbox bounded in messages and in bytes, written by the stream's own
 * virtual thread, so a slow or stalled client holds only that thread; a full outbox means the client fell
 * behind. The writer also builds what is queued with {@link #offerLater} (the replay) when its turn comes. The
 * writer is the only thread that completes the emitter: completing takes the emitter's write lock, which a
 * stalled write holds. {@code sessionId} is set only for a session known to the session registry, {@code token}
 * for a bearer call; both are checked at each heartbeat. {@code lastSent} is set at open, before the stream is
 * registered, then only read and written by the dispatcher thread.
 */
@Slf4j
final class StreamConnection {

    // bytes: what the message weighs in the outbox until it is written; 0 for messages built by the writer.
    private record Queued(Set<DataWithMediaType> message, Supplier<List<Set<DataWithMediaType>>> later,
                          long bytes) {
    }

    private static final Queued END = new Queued(Set.of(), null, 0);

    final SseEmitter emitter;
    final Long userId;
    final Set<Long> watched;
    final String sessionId;
    final Jwt token;
    final TokenLimits limits;
    final Instant openedAt = Instant.now();
    final int capacity;
    final long maxBytes;
    volatile long lastSent;
    private final BlockingQueue<Queued> outbox = new LinkedBlockingQueue<>();
    private final AtomicLong queuedBytes = new AtomicLong();
    private volatile boolean closed;
    private volatile boolean responseEnded;

    StreamConnection(SseEmitter emitter, Long userId, Set<Long> watched, String sessionId, Jwt token,
                     TokenLimits limits, int capacity, long maxBytes) {
        this.emitter = emitter;
        this.userId = userId;
        this.watched = Set.copyOf(watched);
        this.sessionId = sessionId;
        this.token = token;
        this.limits = limits;
        this.capacity = capacity;
        this.maxBytes = maxBytes;
    }

    boolean closed() {
        return closed;
    }

    // false when the stream is closed or its outbox is full, in messages or in bytes (approximate: the
    // dispatcher and the heartbeat both offer).
    boolean offer(Set<DataWithMediaType> message) {
        return enqueue(new Queued(message, null, bytes(message)));
    }

    // Built by the writer when its turn comes, and written before anything offered after it.
    boolean offerLater(Supplier<List<Set<DataWithMediaType>>> messages) {
        return enqueue(new Queued(null, messages, 0));
    }

    // The container completed the response (timeout, error, client gone): it must not be completed again, the
    // container may already have recycled it.
    void responseEnded() {
        responseEnded = true;
    }

    // Wakes the writer, which drops what is left and completes the response.
    void end() {
        synchronized (this) {
            if (closed) {
                return;
            }
            closed = true;
        }
        outbox.clear();
        outbox.add(END);
    }

    void startWriter(Runnable onFailure) {
        Thread.ofVirtual().name("kanop-event-stream").start(() -> write(onFailure));
    }

    // The JSON of an event is ASCII but for the text it carries: its length stands for its size.
    static long bytes(Set<DataWithMediaType> message) {
        long bytes = 0;
        for (DataWithMediaType part : message) {
            bytes += part.getData() instanceof String text ? text.length() : 0;
        }
        return bytes;
    }

    private boolean enqueue(Queued queued) {
        if (closed || outbox.size() >= capacity || queuedBytes.get() + queued.bytes() > maxBytes) {
            return false;
        }
        queuedBytes.addAndGet(queued.bytes());
        outbox.add(queued);
        return true;
    }

    private void write(Runnable onFailure) {
        try {
            while (true) {
                Queued queued = outbox.take();
                if (queued == END || closed) {
                    return;
                }
                if (queued.later() != null) {
                    for (Set<DataWithMediaType> message : queued.later().get()) {
                        emitter.send(message);
                    }
                } else {
                    emitter.send(queued.message());
                    queuedBytes.addAndGet(-queued.bytes());
                }
            }
        } catch (IOException | IllegalStateException exception) {
            onFailure.run();
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
        } finally {
            if (!responseEnded) {
                try {
                    emitter.complete();
                } catch (RuntimeException exception) {
                    log.debug("Event stream already closed: {}", exception.getClass().getName());
                }
            }
        }
    }
}
