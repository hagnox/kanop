// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.push;

import com.fasterxml.jackson.annotation.JsonRawValue;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.function.Supplier;
import java.util.stream.Collectors;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.session.SessionDestroyedEvent;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.mvc.method.annotation.ResponseBodyEmitter.DataWithMediaType;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;
import org.tbounsiar.kanop.api.event.ChangeAudience;
import org.tbounsiar.kanop.api.event.EntityChangedEvent;
import org.tbounsiar.kanop.api.event.EntityChangedEvent.Entity;
import org.tbounsiar.kanop.api.event.EntityChangedEvent.FormerReaders;
import org.tbounsiar.kanop.api.event.Viewer;
import org.tbounsiar.kanop.api.event.ViewerSpecific;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.ProjectRole;
import org.tbounsiar.kanop.auth.token.TokenLimits;
import org.tbounsiar.kanop.common.BackgroundPoller;
import org.tbounsiar.kanop.common.BackgroundQueue;
import org.tbounsiar.kanop.config.KanopProperties;
import tools.jackson.databind.json.JsonMapper;

/**
 * The event streams of this node: numbers the committed change events, keeps the replay buffer, and sends each
 * event to the streams whose user may read it, checked per event against {@link ReaderCache}. One dispatcher
 * thread decides and renders in sequence order, and only queues the messages: each stream writes its own outbox
 * ({@link StreamConnection}), so a slow client never delays the others. Opening a stream costs the dispatcher
 * nothing: the reader's access is loaded by the opening request and the replay is built by the stream's own
 * thread. The heartbeat thread runs the credential and admin checks, off the dispatcher.
 */
@Slf4j
@Component
public class EventStreams implements ChangeAudience {

    private static final String RESET = "reset";
    private static final Set<DataWithMediaType> KEEP_ALIVE = build(SseEmitter.event().comment("keep-alive"));
    // Weight of an entry's metadata in the replay buffer, added to the JSON length of its item.
    private static final int ENTRY_OVERHEAD = 200;
    private static final Set<ProjectRole> SCRUM_TEAM = Set.of(ProjectRole.PRODUCT_OWNER, ProjectRole.SCRUM_MASTER,
            ProjectRole.TEAM_MEMBER);
    // A reader without any right: a per-reader item is rendered for it once, only to weigh the entry.
    private static final Viewer NOBODY = new Viewer() {
        @Override
        public Long userId() {
            return 0L;
        }

        @Override
        public boolean admin() {
            return false;
        }

        @Override
        public Set<ProjectRole> roles(Long projectId) {
            return Set.of();
        }

        @Override
        public boolean owner(Long projectId) {
            return false;
        }
    };

    private record Payload(Long projectId, Long spaceId, String entity, Long id, String change, Long actorId,
                           String originClientId, @JsonRawValue String item) {
    }

    private record Rendered(EntityChangedEvent event, String itemJson, long bytes) {
    }

    private final EventBus bus;
    private final ReaderCache readers;
    private final StreamLiveness liveness;
    private final JsonMapper jsonMapper;
    private final KanopProperties.Push properties;
    private final BackgroundQueue dispatcher;
    private final BackgroundPoller heartbeat;
    private final List<StreamConnection> connections = new CopyOnWriteArrayList<>();
    private final ReplayBuffer buffer;
    private final Set<DataWithMediaType> connected;
    // Sequence at which a user's admin flag was seen to change: no event carries it, the replay check needs it.
    private final Map<Long, Long> adminChangedAt = new ConcurrentHashMap<>();
    private final Object sequenceLock = new Object();

    EventStreams(EventBus bus, ReaderCache readers, StreamLiveness liveness, JsonMapper jsonMapper,
                 KanopProperties properties) {
        this.bus = bus;
        this.readers = readers;
        this.liveness = liveness;
        this.jsonMapper = jsonMapper;
        this.properties = properties.push();
        this.dispatcher = new BackgroundQueue("kanop-events", this.properties.queueCapacity());
        this.heartbeat = new BackgroundPoller("kanop-events-heartbeat", this::heartbeat);
        // Above any id of a previous run, so those always get a reset.
        this.buffer = new ReplayBuffer(this.properties.replaySize(), this.properties.replayMaxBytes().toBytes(),
                System.currentTimeMillis() * 1000);
        this.connected = build(SseEmitter.event().reconnectTime(this.properties.retry().toMillis())
                .comment("connected"));
    }

    @PostConstruct
    void start() {
        readers.onAdminChange(this::adminChanged);
        bus.subscribe(this::accept);
        heartbeat.start(properties.heartbeat());
    }

    @PreDestroy
    void stop() throws InterruptedException {
        closeAll();
        heartbeat.stop();
        dispatcher.shutdown(Duration.ofSeconds(2));
    }

    /** Streams open on this node. */
    public int openCount() {
        return connections.size();
    }

    @Override
    public boolean listening() {
        return properties.enabled() && !connections.isEmpty();
    }

    // The reset goes through the dispatcher, after the events already queued; when it cannot take more, the
    // streams are closed instead and reconnect into a reset (their last id is below the new floor). The missed
    // changes may include membership and privacy changes that no event will report: the reader cache is dropped.
    @Override
    public void missed() {
        readers.invalidateAll();
        boolean told = true;
        synchronized (sequenceLock) {
            buffer.gap();
            long seq = buffer.last();
            if (!connections.isEmpty()) {
                told = dispatcher.submit(() -> resetAll(seq));
            }
        }
        if (!told) {
            log.warn("Event stream queue full: streams closed");
            closeAll();
        }
    }

    /**
     * Registers the stream at once, positioned on the last event: what is appended from then on is delivered
     * live, and what follows {@code lastEventId} up to that position is replayed first, built by the stream's own
     * thread. Nothing of it runs on the dispatcher. {@code lastEventId} null: live events only.
     */
    SseEmitter open(Long userId, Set<Long> watched, String sessionId, Jwt token, TokenLimits limits,
                    String lastEventId) {
        // Loaded here, on the request thread, rather than by the dispatcher when it first decides for the stream.
        ReaderCache.Access access = readers.access(userId);
        SseEmitter emitter = new SseEmitter(properties.timeout().toMillis());
        StreamConnection connection = new StreamConnection(emitter, userId, watched, sessionId, token, limits,
                properties.outboxCapacity(), properties.outboxMaxBytes().toBytes());
        emitter.onTimeout(emitter::complete);
        emitter.onCompletion(() -> ended(connection));
        emitter.onError(error -> ended(connection));
        Optional<Long> resumeFrom = lastEventId == null ? Optional.empty() : parse(lastEventId);
        connection.offer(connected);
        synchronized (sequenceLock) {
            long last = buffer.last();
            Optional<List<ReplayBuffer.Entry>> range = resumeFrom.flatMap(buffer::after);
            if (range.isPresent()) {
                connection.offerLater(() -> replay(connection, access, resumeFrom.get(), range.get(), last));
            } else if (lastEventId != null) {
                connection.offer(reset(last));
            }
            connection.lastSent = last;
            register(connection);
        }
        connection.startWriter(() -> close(connection));
        return emitter;
    }

    public void closeAll() {
        new ArrayList<>(connections).forEach(this::close);
    }

    @EventListener
    public void onSessionDestroyed(SessionDestroyedEvent event) {
        connections.stream().filter(connection -> event.getId().equals(connection.sessionId)).toList()
                .forEach(this::close);
    }

    // Beyond the per-user cap the user's oldest streams are closed; beyond the node cap the new one is refused.
    private synchronized void register(StreamConnection connection) {
        List<StreamConnection> mine = connections.stream()
                .filter(other -> other.userId.equals(connection.userId))
                .sorted(Comparator.comparing(other -> other.openedAt))
                .toList();
        int replaced = Math.max(0, mine.size() + 1 - properties.maxStreamsPerUser());
        if (connections.size() - replaced >= properties.maxStreams()) {
            log.warn("Event stream refused for user {}: {} streams open", connection.userId, connections.size());
            throw new ApiRuntimeException(HttpStatus.SERVICE_UNAVAILABLE, Code.TEMPORARILY_UNAVAILABLE,
                    "Too many event streams");
        }
        connections.add(connection);
        for (int index = 0; index < replaced; index++) {
            close(mine.get(index));
        }
        log.info("Event stream opened for user {} ({} open)", connection.userId, connections.size());
    }

    private void accept(EntityChangedEvent event) {
        Rendered rendered;
        try {
            rendered = render(event);
        } catch (RuntimeException exception) {
            log.warn("Change event could not be rendered: {}", exception.getClass().getName());
            missed();
            return;
        }
        boolean queued;
        synchronized (sequenceLock) {
            ReplayBuffer.Entry entry = buffer.append(Instant.now(), rendered.event(), rendered.itemJson(),
                    rendered.bytes());
            queued = dispatcher.submit(() -> deliver(entry));
            if (!queued) {
                buffer.gap();
            }
        }
        if (!queued) {
            log.warn("Event stream queue full: event dropped, streams closed");
            closeAll();
        }
    }

    // A shared item is rendered once, here; a per-reader item for each reader, and here only to weigh the entry.
    // The stored event keeps the JSON of a shared item instead of the item.
    private Rendered render(EntityChangedEvent event) {
        if (event.item() instanceof ViewerSpecific view) {
            String weighed = jsonMapper.writeValueAsString(view.forViewer(NOBODY));
            return new Rendered(event, null, ENTRY_OVERHEAD + weighed.length());
        }
        String item = jsonMapper.writeValueAsString(event.item());
        EntityChangedEvent stored = new EntityChangedEvent(event.entity(), event.change(), event.projectId(),
                event.id(), null, event.actorId(), event.originClientId(), event.recipientId(),
                event.formerReaders(), event.readersChanged(), event.spaceId());
        return new Rendered(stored, item, ENTRY_OVERHEAD + item.length());
    }

    // Built by the stream's own thread, with the reader's access of the open. A replay crossing a change of that
    // access, too long for the outbox (checked on the stored sizes, before anything is rendered) or with an item
    // that cannot be rendered is replaced by a reset.
    private List<Set<DataWithMediaType>> replay(StreamConnection connection, ReaderCache.Access access,
                                                long resumeFrom, List<ReplayBuffer.Entry> range, long last) {
        if (accessChanged(connection, resumeFrom, range)) {
            return List.of(reset(last));
        }
        Supplier<ReaderCache.Access> opened = () -> access;
        try {
            List<ReplayBuffer.Entry> readable = range.stream()
                    .filter(entry -> reader(connection, opened, entry.event()))
                    .toList();
            long bytes = readable.stream().mapToLong(ReplayBuffer.Entry::bytes).sum();
            if (readable.size() >= connection.capacity || bytes > connection.maxBytes) {
                return List.of(reset(last));
            }
            List<Set<DataWithMediaType>> messages = new ArrayList<>(readable.size());
            for (ReplayBuffer.Entry entry : readable) {
                messages.add(new Outgoing(entry).to(connection, opened));
            }
            return messages;
        } catch (RuntimeException exception) {
            log.warn("Replay failed for a stream of user {}: {}", connection.userId, exception.getClass().getName());
            return List.of(reset(last));
        }
    }

    // The reader's membership, the privacy of a project they watch, or their admin flag changed after
    // resumeFrom: the current rights would then replay what they could not read at the time.
    private boolean accessChanged(StreamConnection connection, long resumeFrom, List<ReplayBuffer.Entry> replay) {
        if (adminChangedAt.getOrDefault(connection.userId, Long.MIN_VALUE) > resumeFrom) {
            return true;
        }
        for (ReplayBuffer.Entry entry : replay) {
            EntityChangedEvent event = entry.event();
            boolean membership = (event.entity() == Entity.MEMBER || event.entity() == Entity.MEMBERSHIP
                    || event.entity() == Entity.DOC_SPACE_MEMBERSHIP) && connection.userId.equals(event.id());
            boolean watched = event.entity() == Entity.PROJECT && connection.watched.contains(event.projectId());
            if (membership || watched) {
                return true;
            }
        }
        return false;
    }

    private void deliver(ReplayBuffer.Entry entry) {
        EntityChangedEvent event = entry.event();
        invalidate(event);
        Outgoing outgoing = new Outgoing(entry);
        for (StreamConnection connection : connections) {
            if (connection.lastSent >= entry.seq()) {
                continue;
            }
            Supplier<ReaderCache.Access> access = () -> readers.access(connection.userId);
            try {
                if (reader(connection, access, event)) {
                    offer(connection, outgoing.to(connection, access));
                }
            } catch (RuntimeException exception) {
                log.warn("Event not sent to a stream of user {}, stream reset: {}", connection.userId,
                        exception.getClass().getName());
                offer(connection, reset(entry.seq()));
            }
            connection.lastSent = entry.seq();
        }
    }

    // A stream opened after the gap is positioned above it; resuming from an id below the new floor, it got its
    // reset at open.
    private void resetAll(long seq) {
        Set<DataWithMediaType> reset = reset(seq);
        for (StreamConnection connection : connections) {
            if (connection.lastSent < seq) {
                offer(connection, reset);
            }
        }
    }

    // Before deciding, and only for what the event concerns: a membership event reloads that user's access, a
    // project event the project's privacy, a change of the project's readers the access of its readers. The other
    // streams keep their cached access, so a change costs one load per affected reader, not one per stream.
    private void invalidate(EntityChangedEvent event) {
        switch (event.entity()) {
            case MEMBER, MEMBERSHIP, DOC_SPACE_MEMBERSHIP -> readers.invalidate(event.id());
            case PROJECT -> readers.forgetPrivacy(event.projectId());
            default -> {
            }
        }
        if (event.readersChanged()) {
            readers.readersChanged(event.projectId());
        }
    }

    // The reader's access is asked for only when the event is not meant for one user.
    private boolean reader(StreamConnection connection, Supplier<ReaderCache.Access> readerAccess,
                           EntityChangedEvent event) {
        Long projectId = event.projectId();
        // A token limited to some projects hears nothing of the others, not even what is addressed to its owner;
        // a documentation space is never one of them.
        if ((projectId != null && !connection.limits.allows(projectId))
                || (event.spaceId() != null && connection.limits.projectLimited())) {
            return false;
        }
        if (event.recipientId() != null) {
            return event.recipientId().equals(connection.userId);
        }
        if (event.spaceId() != null) {
            ReaderCache.Access access = readerAccess.get();
            return access.admin() || access.spaces().contains(event.spaceId());
        }
        if (projectId == null) {
            return false;
        }
        ReaderCache.Access access = readerAccess.get();
        if (access.admin() && !connection.limits.projectLimited()) {
            return true;
        }
        // Some entities are kept from the watchers of a public project (and, for the Scrum Team ones, stakeholders).
        switch (event.entity().audience()) {
            case MEMBERS -> {
                return access.member(projectId);
            }
            case SCRUM_TEAM -> {
                return access.rolesIn(projectId).stream().anyMatch(SCRUM_TEAM::contains);
            }
            case READERS -> {
            }
        }
        // A deleted project: the cache, loaded after the commit, would no longer know its readers.
        FormerReaders former = event.formerReaders();
        if (former != null) {
            return former.members().contains(connection.userId)
                    || (former.publicProject() && connection.watched.contains(projectId));
        }
        return access.member(projectId)
                || (connection.watched.contains(projectId) && !readers.isPrivate(projectId));
    }

    private static Viewer viewer(StreamConnection connection, ReaderCache.Access access) {
        return new Viewer() {
            @Override
            public Long userId() {
                return connection.userId;
            }

            @Override
            public boolean admin() {
                return access.admin() && !connection.limits.projectLimited();
            }

            @Override
            public Set<ProjectRole> roles(Long projectId) {
                return access.rolesIn(projectId);
            }

            @Override
            public boolean owner(Long projectId) {
                return access.owned().contains(projectId);
            }

            @Override
            public boolean managesSpace(Long spaceId) {
                return !connection.limits.projectLimited() && access.managed().contains(spaceId);
            }
        };
    }

    // The streams of a user were decided with their former admin flag: closed, they reconnect into a reset.
    private void adminChanged(Long userId) {
        synchronized (sequenceLock) {
            adminChangedAt.put(userId, buffer.last());
        }
        log.info("Event streams of user {} closed: administrator flag changed", userId);
        connections.stream().filter(connection -> connection.userId.equals(userId)).toList()
                .forEach(this::close);
    }

    private void heartbeat() {
        long floor;
        synchronized (sequenceLock) {
            buffer.evictBefore(Instant.now().minus(properties.replayAge()));
            floor = buffer.floor();
        }
        adminChangedAt.values().removeIf(seq -> seq <= floor);
        Set<Long> users = connections.stream().map(connection -> connection.userId).collect(Collectors.toSet());
        try {
            if (!users.isEmpty()) {
                readers.recheckAdmins(users);
            }
        } catch (RuntimeException exception) {
            log.warn("Event stream admin check failed: {}", exception.getClass().getName());
        }
        for (StreamConnection connection : connections) {
            boolean alive;
            try {
                alive = liveness.alive(connection);
            } catch (RuntimeException exception) {
                log.warn("Event stream check failed: {}", exception.getClass().getName());
                continue;
            }
            if (!alive) {
                log.info("Event stream of user {} closed: credentials no longer valid", connection.userId);
                close(connection);
            } else {
                offer(connection, KEEP_ALIVE);
            }
        }
    }

    // A stream whose outbox is full has fallen behind: closed, it reconnects with its last event id.
    private boolean offer(StreamConnection connection, Set<DataWithMediaType> message) {
        if (connection.offer(message)) {
            return true;
        }
        if (!connection.closed()) {
            log.info("Event stream of user {} closed: too far behind", connection.userId);
            close(connection);
        }
        return false;
    }

    private void ended(StreamConnection connection) {
        connection.responseEnded();
        close(connection);
    }

    // Idempotent; the stream's writer completes the response. Without any stream left, nothing invalidates the
    // reader cache any more (no change is turned into an event), so it is dropped.
    private synchronized void close(StreamConnection connection) {
        connection.end();
        if (!connections.remove(connection)) {
            return;
        }
        if (connections.isEmpty()) {
            readers.clear();
        } else if (connections.stream().noneMatch(other -> other.userId.equals(connection.userId))) {
            readers.evict(connection.userId);
        }
        log.info("Event stream closed for user {} ({} open)", connection.userId, connections.size());
    }

    private Set<DataWithMediaType> message(ReplayBuffer.Entry entry, boolean author, String itemJson) {
        EntityChangedEvent event = entry.event();
        String data = jsonMapper.writeValueAsString(new Payload(event.projectId(), event.spaceId(),
                event.entity().wireName(),
                event.id(), event.change().wireName(), event.actorId(), author ? event.originClientId() : null,
                itemJson));
        return build(SseEmitter.event().id(String.valueOf(entry.seq())).name(event.eventName())
                .data(data, MediaType.TEXT_PLAIN));
    }

    private static Set<DataWithMediaType> reset(long seq) {
        return build(SseEmitter.event().id(String.valueOf(seq)).name(RESET).data("{}", MediaType.TEXT_PLAIN));
    }

    // Built once, then shared by every stream it is sent to: a builder appends to itself at each build.
    private static Set<DataWithMediaType> build(SseEmitter.SseEventBuilder builder) {
        return Collections.unmodifiableSet(builder.build());
    }

    private static Optional<Long> parse(String lastEventId) {
        try {
            return Optional.of(Long.parseLong(lastEventId.strip()));
        } catch (NumberFormatException exception) {
            return Optional.empty();
        }
    }

    // The messages of one entry: a shared item is rendered once per variant (with and without the client id of
    // the change), a per-reader item for each reader.
    private final class Outgoing {

        private final ReplayBuffer.Entry entry;
        private Set<DataWithMediaType> shared;
        private Set<DataWithMediaType> own;

        Outgoing(ReplayBuffer.Entry entry) {
            this.entry = entry;
        }

        // The client id goes to the author's streams only: a reader who learnt the id of another user's tab
        // could send it with their own changes and make that tab skip them.
        Set<DataWithMediaType> to(StreamConnection connection, Supplier<ReaderCache.Access> access) {
            EntityChangedEvent event = entry.event();
            boolean author = event.originClientId() != null && connection.userId.equals(event.actorId());
            if (event.item() instanceof ViewerSpecific view) {
                Viewer viewer = viewer(connection, access.get());
                return message(entry, author, jsonMapper.writeValueAsString(view.forViewer(viewer)));
            }
            if (author) {
                if (own == null) {
                    own = message(entry, true, entry.itemJson());
                }
                return own;
            }
            if (shared == null) {
                shared = message(entry, false, entry.itemJson());
            }
            return shared;
        }
    }
}
