// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import com.jayway.jsonpath.JsonPath;
import io.cucumber.datatable.DataTable;
import io.cucumber.java.After;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.http.MediaType;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.util.AopTestUtils;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.util.unit.DataSize;
import org.springframework.web.context.WebApplicationContext;
import org.tbounsiar.kanop.api.controller.EventStreamController;
import org.tbounsiar.kanop.api.event.EntityChangedEvent;
import org.tbounsiar.kanop.api.event.EntityChangedEvent.Change;
import org.tbounsiar.kanop.api.event.EntityChangedEvent.Entity;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.api.service.AuthService;
import org.tbounsiar.kanop.api.service.EntityChangePublisher;
import org.tbounsiar.kanop.auth.internal.LoginAccounts;
import org.tbounsiar.kanop.common.BackgroundQueue;
import org.tbounsiar.kanop.config.KanopProperties;
import org.tbounsiar.kanop.context.Context;
import org.tbounsiar.kanop.push.EventBus;
import org.tbounsiar.kanop.push.EventStreams;
import org.tbounsiar.kanop.support.Anonymity;
import org.tbounsiar.kanop.support.EventStreamRecorder;
import org.tbounsiar.kanop.support.EventStreamRecorder.Message;
import org.tbounsiar.kanop.support.PokerCards;
import org.tbounsiar.kanop.support.TestClock;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.fail;
import static org.mockito.AdditionalAnswers.delegatesTo;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.mockingDetails;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

/**
 * Event streams opened by named users. Each stream is a MockMvc request whose output is parsed as it is written;
 * "receives no event" waits for the change events being built, sends a marker event to the user through the bus
 * and checks that nothing came before it: the dispatcher queues in order and each stream writes its messages in
 * order, so no sleep is needed.
 */
public class PushSteps {

    private static final Duration WAIT = Duration.ofSeconds(10);
    private static final long MARKER_ID = -1L;

    private record Stream(String user, EventStreamRecorder recorder, MvcResult result, List<Message> received) {
    }

    private final Context context;
    private final ApiSteps api;
    private final UserSteps userSteps;
    private final ProjectSteps projectSteps;
    private final WebApplicationContext webApplicationContext;
    private final LoginAccounts loginAccounts;
    private final UserRepository userRepository;
    private final ProjectRepository projectRepository;
    private final EventBus bus;
    private final EntityChangePublisher publisher;
    private final EventStreams eventStreams;
    private final TestClock clock;
    private final Map<String, Stream> streams = new HashMap<>();
    private final Map<String, List<Stream>> previous = new HashMap<>();
    private final Map<String, UserDetails> principals = new HashMap<>();
    private final List<String> crowd = new ArrayList<>();
    private final List<Integer> openStatuses = new ArrayList<>();
    private Message last;
    private KanopProperties saved;
    private KanopProperties.Push savedPush;
    private BackgroundQueue savedQueue;
    private BackgroundQueue blockedQueue;
    private CountDownLatch release;
    private CountDownLatch dispatcherRelease;
    private Object readerCache;
    private ProjectRepository readerProjects;
    private ProjectRepository countedProjects;

    public PushSteps(Context context, ApiSteps api, UserSteps userSteps, ProjectSteps projectSteps,
                     WebApplicationContext webApplicationContext, LoginAccounts loginAccounts,
                     UserRepository userRepository, ProjectRepository projectRepository, EventBus bus,
                     EntityChangePublisher publisher, EventStreams eventStreams, TestClock clock) {
        this.context = context;
        this.api = api;
        this.userSteps = userSteps;
        this.projectSteps = projectSteps;
        this.webApplicationContext = webApplicationContext;
        this.loginAccounts = loginAccounts;
        this.userRepository = userRepository;
        this.projectRepository = projectRepository;
        this.bus = bus;
        this.publisher = publisher;
        this.eventStreams = eventStreams;
        this.clock = clock;
    }

    @Given("{string} opens an event stream")
    public void open(String user) throws Exception {
        open(user, stream(user));
    }

    @Given("{string} opens an event stream watching {string}")
    public void openWatching(String user, String keys) throws Exception {
        List<String> ids = new ArrayList<>();
        for (String key : keys.split(",")) {
            ids.add(String.valueOf(projectRepository.findByPkey(key.strip()).orElseThrow().getId()));
        }
        open(user, stream(user).param("watch", String.join(",", ids)));
    }

    @Given("{string} opens an event stream with the last event id {string}")
    public void openWithLastEventId(String user, String id) throws Exception {
        open(user, stream(user).header("Last-Event-ID", id));
    }

    // The session or the bearer token of the client (headers are copied by open).
    @Given("{string} opens an event stream with the client credentials")
    public void openWithClientCredentials(String user) throws Exception {
        MockHttpServletRequestBuilder builder = get("/api/v1/events").accept(MediaType.TEXT_EVENT_STREAM);
        if (context.getSession() != null) {
            builder.session(context.getSession());
        }
        open(user, builder);
    }

    // A session keeps the principal of its login: its flags may be older than the user row.
    @Given("{string} opens an event stream with the same principal as before")
    public void openWithPreviousPrincipal(String user) throws Exception {
        UserDetails principal = Objects.requireNonNull(principals.get(user), "no earlier stream for " + user);
        open(user, get("/api/v1/events").accept(MediaType.TEXT_EVENT_STREAM).with(user(principal)));
    }

    @When("{string} reconnects the event stream with the header Last-Event-ID after the last received event")
    public void reconnectWithHeader(String user) throws Exception {
        awaitBuilt();
        open(user, stream(user).header("Last-Event-ID", lastReceivedId(user)));
    }

    @When("{string} reconnects the event stream with the query lastEventId after the last received event")
    public void reconnectWithQuery(String user) throws Exception {
        awaitBuilt();
        open(user, stream(user).param("lastEventId", lastReceivedId(user)));
    }

    @When("an anonymous client opens an event stream")
    public void openAnonymous() throws Exception {
        context.setResult(context.getMockMvc().perform(get("/api/v1/events").accept(MediaType.TEXT_EVENT_STREAM)));
    }

    @When("{string} opens an event stream watching the ids {string}")
    public void openWatchingIds(String user, String ids) throws Exception {
        MockHttpServletRequestBuilder builder = stream(user).param("watch", ids);
        context.setResult(context.getMockMvc().perform(builder));
    }

    @Given("{string} opens {int} event streams")
    public void openMany(String user, int count) throws Exception {
        for (int index = 0; index < count; index++) {
            open(user);
        }
    }

    // Each one resumes from an id inside the replay buffer, so every accepted open replays what followed it.
    @When("{string} opens {int} event streams with the last event id received by {string}")
    public void openManyResuming(String user, int count, String other) throws Exception {
        String id = lastReceivedId(other);
        openStatuses.clear();
        for (int index = 0; index < count; index++) {
            Stream stream = perform(user, stream(user).header("Last-Event-ID", id));
            int status = stream.result().getResponse().getStatus();
            openStatuses.add(status);
            if (status == 200) {
                register(user, stream);
            }
        }
    }

    @Then("{int} of these event streams were refused with status {int}")
    public void openRefused(int count, int status) {
        assertThat(openStatuses.stream().filter(each -> each == status).count()).as("statuses %s", openStatuses)
                .isEqualTo(count);
        assertThat(openStatuses.stream().filter(each -> each != status && each != 200).toList())
                .as("other statuses").isEmpty();
    }

    // Readers of another project: what happens in the project of the scenario concerns none of them. All are
    // members before the first stream opens, so none is told of the others joining.
    @Given("{int} members of project {string} have an event stream open")
    public void crowdOpens(int count, String key) throws Exception {
        for (int index = 1; index <= count; index++) {
            String user = "reader" + index;
            userSteps.userExists(user);
            projectSteps.isRoleOf(user, "STAKEHOLDER", key);
            crowd.add(user);
        }
        for (String user : crowd) {
            open(user);
        }
    }

    // A delegating mock in place of the repository of the reader cache: each load of a user's access reads
    // the projects of that user once.
    @Given("the access loads of the event stream readers are counted")
    public void countAccessLoads() {
        readerCache = webApplicationContext.getBean("readerCache");
        readerProjects = (ProjectRepository) ReflectionTestUtils.getField(readerCache, "projectRepository");
        countedProjects = mock(ProjectRepository.class, delegatesTo(readerProjects));
        ReflectionTestUtils.setField(readerCache, "projectRepository", countedProjects);
    }

    @Given("the clock is stopped")
    public void stopClock() {
        clock.stop();
    }

    @When("the clock moves forward by {int} seconds")
    public void advanceClock(int seconds) {
        clock.advance(Duration.ofSeconds(seconds));
    }

    @When("the client renames the private project {string} {int} times")
    public void renameMany(String key, int count) throws Exception {
        for (int index = 1; index <= count; index++) {
            api.callWithBody("PUT", "/api/v1/projects/{project:" + key + "}", """
                    {"name": "Renamed %d", "startDate": "2026-02-01", "privateProject": true, \
                    "planningPoker": "INTEGER"}""".formatted(index));
            api.responseStatus(200);
        }
    }

    @Then("the access of each of these members was loaded at most once")
    public void crowdLoadedOnce() {
        Map<Object, Long> loads = mockingDetails(countedProjects).getInvocations().stream()
                .filter(invocation -> invocation.getMethod().getName().equals("findMine"))
                .collect(Collectors.groupingBy(invocation -> invocation.getArgument(0), Collectors.counting()));
        Map<String, Long> byUser = crowd.stream().collect(Collectors.toMap(Function.identity(),
                user -> loads.getOrDefault(userRepository.findByUsername(user).orElseThrow().getId(), 0L)));
        assertThat(byUser.values()).as("access loads per member %s, all loads %s", byUser, loads)
                .allMatch(count -> count <= 1);
    }

    @Then("none of these members receives an event")
    public void crowdReceivesNothing() throws Exception {
        for (String user : crowd) {
            receivesNothing(user);
        }
    }

    // For the endpoint (204) and for the public configuration that tells the browser.
    @Given("push is disabled")
    public void disablePush() {
        saved = (KanopProperties) ReflectionTestUtils.getField(controller(), "properties");
        KanopProperties disabled = new KanopProperties(saved.auth(), saved.admin(), saved.publicUrl(),
                saved.requireHttps(), saved.basePath(), saved.reports(), saved.mail(), saved.scripting(), saved.scm(),
                push(saved.push(), false, saved.push().maxStreams()), saved.images());
        ReflectionTestUtils.setField(controller(), "properties", disabled);
        ReflectionTestUtils.setField(authServiceTarget(), "properties", disabled);
    }

    @Given("the node accepts at most {int} event streams")
    public void capStreams(int max) {
        savedPush = (KanopProperties.Push) ReflectionTestUtils.getField(eventStreams, "properties");
        ReflectionTestUtils.setField(eventStreams, "properties", push(savedPush, savedPush.enabled(), max));
    }

    @Given("the outbox of a new event stream holds at most {int} bytes")
    public void capOutboxBytes(int bytes) {
        savedPush = (KanopProperties.Push) ReflectionTestUtils.getField(eventStreams, "properties");
        ReflectionTestUtils.setField(eventStreams, "properties",
                push(savedPush, savedPush.enabled(), savedPush.maxStreams(), DataSize.ofBytes(bytes)));
    }

    // The builder thread is held by one job and the queue's only place by another, so the next commit is dropped.
    @Given("the change event queue is full")
    public void fillChangeQueue() {
        release = new CountDownLatch(1);
        blockedQueue = new BackgroundQueue("kanop-change-events-test", 1);
        assertThat(blockedQueue.submit(() -> awaitQuietly(release))).isTrue();
        assertThat(blockedQueue.submit(() -> {
        })).isTrue();
        savedQueue = (BackgroundQueue) ReflectionTestUtils.getField(publisher, "queue");
        ReflectionTestUtils.setField(publisher, "queue", blockedQueue);
    }

    @Given("the change event queue is released")
    public void releaseChangeQueue() {
        release.countDown();
        assertThat(blockedQueue.awaitIdle(WAIT)).as("blocked queue drained").isTrue();
        restoreChangeQueue();
    }

    // A job holding the dispatcher thread: the events committed meanwhile are decided after it, in order, as when
    // the dispatcher falls behind the commits.
    @Given("the event dispatcher is held")
    public void holdDispatcher() {
        dispatcherRelease = new CountDownLatch(1);
        BackgroundQueue dispatcher = (BackgroundQueue) ReflectionTestUtils.getField(eventStreams, "dispatcher");
        assertThat(dispatcher.submit(() -> awaitQuietly(dispatcherRelease))).isTrue();
    }

    @Given("the change events are built")
    public void changeEventsBuilt() {
        awaitBuilt();
    }

    @Given("the event dispatcher is released")
    public void releaseDispatcher() {
        awaitBuilt();
        dispatcherRelease.countDown();
    }

    @After
    public void restore() {
        if (saved != null) {
            ReflectionTestUtils.setField(controller(), "properties", saved);
            ReflectionTestUtils.setField(authServiceTarget(), "properties", saved);
        }
        if (savedPush != null) {
            ReflectionTestUtils.setField(eventStreams, "properties", savedPush);
        }
        if (blockedQueue != null) {
            release.countDown();
            restoreChangeQueue();
        }
        if (dispatcherRelease != null) {
            dispatcherRelease.countDown();
        }
        if (countedProjects != null) {
            ReflectionTestUtils.setField(readerCache, "projectRepository", readerProjects);
        }
    }

    @Then("the event stream of {string} starts with a reconnection delay of {int} ms")
    public void startsWithRetry(String user, int millis) throws Exception {
        Message first = next(user);
        assertThat(first).as("first message").isNotNull();
        assertThat(first.retry()).isEqualTo(String.valueOf(millis));
    }

    @Then("the event stream of {string} receives {string}")
    public void receives(String user, String event) throws Exception {
        last = await(user, event);
    }

    @Then("the event stream of {string} receives {string} with")
    public void receivesWith(String user, String event, DataTable fields) throws Exception {
        last = await(user, event);
        checkFields(fields);
    }

    // One event of that name per project, in any order: the projects of a team come in database order.
    @Then("the event stream of {string} receives {string} for the projects {string}")
    public void receivesForProjects(String user, String event, String keys) throws Exception {
        Set<String> expected = new HashSet<>();
        for (String key : keys.split(",")) {
            expected.add(api.resolve("{project:" + key.strip() + "}"));
        }
        Set<String> seen = new HashSet<>();
        while (!seen.containsAll(expected)) {
            last = await(user, event);
            seen.add(String.valueOf(JsonPath.<Object>read(last.data(), "$.projectId")));
        }
    }

    // Other events may come in between; a reset may not.
    @Then("the event stream of {string} receives {int} {string}")
    public void receivesMany(String user, int count, String event) throws Exception {
        for (int index = 1; index <= count; index++) {
            Message message = nextEvent(user);
            while (message != null && !event.equals(message.event())) {
                assertThat(message.event()).as("event before %s %d on the stream of %s", event, index, user)
                        .isNotEqualTo("reset");
                message = nextEvent(user);
            }
            assertThat(message).as("%s %d of %d on the stream of %s", event, index, count, user).isNotNull();
        }
    }

    @Then("the event stream of {string} receives {string} as the next event")
    public void receivesNext(String user, String event) throws Exception {
        Message message = nextEvent(user);
        assertThat(message).as("next event of " + user).isNotNull();
        assertThat(message.event()).isEqualTo(event);
        last = message;
    }

    @Then("the event has")
    public void lastHas(DataTable fields) {
        checkFields(fields);
    }

    @Then("the event does not mention the user {string}")
    public void lastDoesNotMention(String username) {
        assertThat(last).as("last event").isNotNull();
        Anonymity.assertNotMentioned(last.data(), userRepository.findByUsername(username).orElseThrow());
    }

    // A poker event tells where the vote stands, never a card, a voter or who acted.
    @Then("the event is a poker vote notice")
    public void pokerNotice() {
        assertThat(last).as("last event").isNotNull();
        Map<String, Object> item = JsonPath.read(last.data(), "$.item");
        assertThat(item.keySet()).containsExactlyInAnyOrder("voteId", "storyId", "state", "roundNumber",
                "roundState");
        assertThat((Object) JsonPath.read(last.data(), "$.actorId")).isNull();
        assertThat((Object) JsonPath.read(last.data(), "$.originClientId")).isNull();
    }

    @Then("the event stream of {string} receives no event")
    public void receivesNothing(String user) throws Exception {
        sendMarker(user);
        while (true) {
            Message message = nextEvent(user);
            if (message == null) {
                fail("The marker event never reached the stream of " + user);
            }
            if (isMarker(message)) {
                return;
            }
            fail("Unexpected event on the stream of " + user + ": " + message.event() + " " + message.data());
        }
    }

    @Then("the event stream of {string} is closed")
    public void closed(String user) {
        Stream stream = streams.get(user);
        stream.result().getAsyncResult(WAIT.toMillis());
    }

    @Then("the first event stream of {string} is closed")
    public void firstClosed(String user) {
        previous.get(user).getFirst().result().getAsyncResult(WAIT.toMillis());
    }

    @Then("the event stream of {string} is open")
    public void stillOpen(String user) throws Exception {
        receivesNothingOrMore(user);
    }

    private void receivesNothingOrMore(String user) throws Exception {
        sendMarker(user);
        while (true) {
            Message message = nextEvent(user);
            assertThat(message).as("marker on the stream of " + user).isNotNull();
            if (isMarker(message)) {
                return;
            }
        }
    }

    // After the events of the changes already committed are built, so the marker never overtakes one of them.
    private void sendMarker(String user) {
        awaitBuilt();
        Long userId = userRepository.findByUsername(user).orElseThrow().getId();
        bus.publish(new EntityChangedEvent(Entity.MEMBERSHIP, Change.CHANGED, null, MARKER_ID, null, null, null,
                userId, null, false));
    }

    // The events of the changes committed so far are in the replay buffer.
    private void awaitBuilt() {
        assertThat(publisher.awaitIdle(WAIT)).as("change events built").isTrue();
    }

    private static void awaitQuietly(CountDownLatch latch) {
        try {
            latch.await();
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
        }
    }

    private void restoreChangeQueue() {
        ReflectionTestUtils.setField(publisher, "queue", savedQueue);
        blockedQueue.shutdown(Duration.ZERO);
        blockedQueue = null;
    }

    private EventStreamController controller() {
        return webApplicationContext.getBean(EventStreamController.class);
    }

    private Object authServiceTarget() {
        return AopTestUtils.getUltimateTargetObject(webApplicationContext.getBean(AuthService.class));
    }

    private static KanopProperties.Push push(KanopProperties.Push push, boolean enabled, int maxStreams) {
        return push(push, enabled, maxStreams, push.outboxMaxBytes());
    }

    private static KanopProperties.Push push(KanopProperties.Push push, boolean enabled, int maxStreams,
                                             DataSize outboxMaxBytes) {
        return new KanopProperties.Push(enabled, push.heartbeat(), push.timeout(), push.retry(), push.replaySize(),
                push.replayMaxBytes(), push.replayAge(), push.maxStreamsPerUser(), maxStreams, push.maxWatched(),
                push.membershipTtl(), push.queueCapacity(), push.outboxCapacity(), outboxMaxBytes,
                push.maxOpensPerUser(), push.opensPeriod());
    }

    private MockHttpServletRequestBuilder stream(String user) {
        UserDetails principal = loginAccounts.loadUserByUsername(user);
        principals.put(user, principal);
        return get("/api/v1/events").accept(MediaType.TEXT_EVENT_STREAM).with(user(principal));
    }

    private void open(String user, MockHttpServletRequestBuilder builder) throws Exception {
        register(user, perform(user, builder));
    }

    private Stream perform(String user, MockHttpServletRequestBuilder builder) throws Exception {
        context.getHeaders().forEach(builder::header);
        EventStreamRecorder recorder = new EventStreamRecorder();
        MockMvc mockMvc = MockMvcBuilders.webAppContextSetup(webApplicationContext)
                .addFilters(recorder)
                .apply(SecurityMockMvcConfigurers.springSecurity())
                .build();
        ResultActions actions = mockMvc.perform(builder);
        context.setResult(actions);
        return new Stream(user, recorder, actions.andReturn(), new ArrayList<>());
    }

    private void register(String user, Stream stream) {
        Stream replaced = streams.put(user, stream);
        if (replaced != null) {
            previous.computeIfAbsent(user, key -> new ArrayList<>()).add(replaced);
            stream.received().addAll(replaced.received());
        }
    }

    private Message await(String user, String event) throws Exception {
        while (true) {
            Message message = nextEvent(user);
            if (message == null) {
                fail("No event " + event + " on the stream of " + user);
            }
            if (event.equals(message.event())) {
                return message;
            }
        }
    }

    // The next named event (the reconnection delay comes alone, without event or data).
    private Message nextEvent(String user) throws Exception {
        while (true) {
            Message message = next(user);
            if (message == null || message.event() != null) {
                return message;
            }
        }
    }

    private Message next(String user) throws Exception {
        Stream stream = Objects.requireNonNull(streams.get(user), "no stream for " + user);
        Message message = stream.recorder().next(WAIT);
        if (message != null && message.id() != null && !isMarker(message)) {
            stream.received().add(message);
        }
        return message;
    }

    private String lastReceivedId(String user) {
        List<Message> received = streams.get(user).received();
        assertThat(received).as("events received by " + user).isNotEmpty();
        return received.getLast().id();
    }

    private void checkFields(DataTable fields) {
        assertThat(last).as("last event").isNotNull();
        for (Map.Entry<String, String> field : fields.asMap().entrySet()) {
            Object value = JsonPath.read(last.data(), field.getKey());
            String expected = api.resolve(field.getValue());
            if ("null".equals(expected)) {
                assertThat(value).as(field.getKey()).isNull();
            } else {
                assertThat(String.valueOf(value)).as(field.getKey()).isEqualTo(expected);
            }
        }
    }

    private static boolean isMarker(Message message) {
        return message.data() != null && message.data().contains("\"id\":" + MARKER_ID);
    }
}
