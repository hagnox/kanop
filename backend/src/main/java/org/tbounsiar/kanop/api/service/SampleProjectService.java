// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import static org.tbounsiar.kanop.api.model.StoryState.ACCEPTED;
import static org.tbounsiar.kanop.api.model.StoryState.DONE;
import static org.tbounsiar.kanop.api.model.StoryState.ESTIMATED;
import static org.tbounsiar.kanop.api.model.StoryState.IN_PROGRESS;
import static org.tbounsiar.kanop.api.model.StoryState.SUGGESTED;
import static org.tbounsiar.kanop.api.model.StoryType.DEFECT;
import static org.tbounsiar.kanop.api.model.StoryType.TECHNICAL;
import static org.tbounsiar.kanop.api.model.StoryType.USER_STORY;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.ResourceBundle;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.AcceptanceTestRequest;
import org.tbounsiar.kanop.api.dto.ActorRequest;
import org.tbounsiar.kanop.api.dto.CreateProjectRequest;
import org.tbounsiar.kanop.api.dto.FeatureRequest;
import org.tbounsiar.kanop.api.dto.PlanRequest;
import org.tbounsiar.kanop.api.dto.ProjectDto;
import org.tbounsiar.kanop.api.dto.ReleaseRequest;
import org.tbounsiar.kanop.api.dto.SprintRequest;
import org.tbounsiar.kanop.api.dto.StoryRequest;
import org.tbounsiar.kanop.api.dto.TaskRequest;
import org.tbounsiar.kanop.api.model.AcceptanceTestState;
import org.tbounsiar.kanop.api.model.PlanningPokerType;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.ProjectType;
import org.tbounsiar.kanop.api.model.StoryState;
import org.tbounsiar.kanop.api.model.StoryType;
import org.tbounsiar.kanop.api.model.TaskState;
import org.tbounsiar.kanop.api.model.TaskType;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.CurrentUser;

/**
 * The legacy "Peetic" sample project: a dating site for pets, built through the same services as a user would,
 * so it obeys every rule of the application. Its texts follow the caller's language (English or French); the
 * content is always the same, only the dates follow today: sprint 1 is closed and sprint 2 is in progress.
 */
@Service
@RequiredArgsConstructor
public class SampleProjectService {

    private static final String NAME = "Peetic";
    private static final String KEY_PREFIX = "PET";
    private static final int SPRINTS = 4;
    private static final int SPRINT_DAYS = 14;
    /** Days between the project start and today: sprint 2 runs today. */
    private static final int STARTED_DAYS_AGO = 16;

    private final ProjectService projects;
    private final ReleaseService releases;
    private final SprintService sprints;
    private final FeatureService features;
    private final ActorService actors;
    private final StoryService stories;
    private final StoryPlanningService planning;
    private final TaskService tasks;
    private final AcceptanceTestService acceptanceTests;
    private final ProjectRepository projectRepository;
    private final UserRepository userRepository;
    private final Clock clock;

    @PreAuthorize("isAuthenticated()")
    @Transactional
    public ProjectDto create() {
        User user = userRepository.findById(CurrentUser.id()).orElseThrow();
        Texts texts = Texts.of(user.getLanguage());
        LocalDate start = LocalDate.now(clock).minusDays(STARTED_DAYS_AGO);
        ProjectDto project = projects.create(new CreateProjectRequest(uniqueKey(user.getUsername()),
                uniqueName(NAME + " " + user.getUsername(), user.getId()), texts.get("project.description"), start,
                true, PlanningPokerType.FIBONACCI, ProjectType.SCRUM, null));
        new Builder(project.id(), texts, start).build();
        return projects.get(project.id());
    }

    // "Peetic alice", then "Peetic alice 2", among the caller's own projects.
    private String uniqueName(String base, Long userId) {
        List<String> taken = projectRepository.findMine(userId).stream().map(Project::getName).toList();
        String candidate = base;
        for (int n = 2; taken.contains(candidate); n++) {
            candidate = base + " " + n;
        }
        return candidate;
    }

    // PET and the letters and digits of the username, cut to the key length; a counter replaces the end when taken.
    private String uniqueKey(String username) {
        String base = (KEY_PREFIX + username.toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]", ""));
        String candidate = cut(base, "");
        for (int n = 2; projects.keyTaken(candidate); n++) {
            candidate = cut(base, Integer.toString(n));
        }
        return candidate;
    }

    private static String cut(String base, String suffix) {
        int room = Project.MAX_KEY_LENGTH - suffix.length();
        return (base.length() > room ? base.substring(0, room) : base) + suffix;
    }

    private enum Bucket {
        SANDBOX, ACCEPTED, BACKLOG, SPRINT_1, SPRINT_2, SPRINT_3
    }

    private record TaskSpec(String key, TaskState state, int hours) {
    }

    private record TestSpec(String key, AcceptanceTestState state) {
    }

    private record StorySpec(String key, String feature, StoryType type, int value, Integer effort, Bucket bucket,
                             String actor, String affectVersion, List<TaskSpec> tasks, List<TestSpec> tests) {

        StoryState target() {
            return switch (bucket) {
                case SANDBOX -> SUGGESTED;
                case ACCEPTED -> ACCEPTED;
                case BACKLOG -> ESTIMATED;
                case SPRINT_1 -> DONE;
                case SPRINT_2, SPRINT_3 -> StoryState.PLANNED;
            };
        }
    }

    private static StorySpec story(String key, String feature, StoryType type, int value, Integer effort,
                                   Bucket bucket, String actor) {
        return new StorySpec(key, feature, type, value, effort, bucket, actor, null, List.of(), List.of());
    }

    private static StorySpec story(String key, String feature, int value, int effort, Bucket bucket, String actor,
                                   List<TaskSpec> tasks, List<TestSpec> tests) {
        return new StorySpec(key, feature, USER_STORY, value, effort, bucket, actor, null, tasks, tests);
    }

    private static TaskSpec task(String key, TaskState state, int hours) {
        return new TaskSpec(key, state, hours);
    }

    private static TestSpec test(String key, AcceptanceTestState state) {
        return new TestSpec(key, state);
    }

    private static final List<String> FEATURES = List.of("administration", "profile", "advertising", "search");
    private static final Map<String, String> FEATURE_COLORS = Map.of("administration", "#4a90e2",
            "profile", "#d0021b", "advertising", "#bd10e0", "search", "#50e3c2");
    private static final Map<String, Integer> FEATURE_VALUES = Map.of("administration", 2, "profile", 4,
            "advertising", 3, "search", 4);
    private static final List<String> ACTORS = List.of("owner", "administrator");

    private static final TaskState TODO = TaskState.TODO;
    private static final TaskState BUSY = TaskState.IN_PROGRESS;
    private static final TaskState FINISHED = TaskState.DONE;
    private static final AcceptanceTestState SUCCESS = AcceptanceTestState.SUCCESS;
    private static final AcceptanceTestState FAILED = AcceptanceTestState.FAILED;
    private static final AcceptanceTestState TO_CHECK = AcceptanceTestState.TO_CHECK;

    // Sprint stories first, then the backlog, then the sandbox, so the uids follow the legacy order.
    private static final List<StorySpec> STORIES = List.of(
            new StorySpec("ci", null, TECHNICAL, 5, 5, Bucket.SPRINT_1, null, null,
                    List.of(task("ci.1", FINISHED, 4), task("ci.2", FINISHED, 3)), List.of()),
            story("create-profile", "profile", 6, 3, Bucket.SPRINT_1, "owner",
                    List.of(task("create-profile.1", FINISHED, 5), task("create-profile.2", FINISHED, 3)),
                    List.of(test("create-profile.1", SUCCESS))),
            story("display-profile", "profile", 6, 3, Bucket.SPRINT_1, "owner",
                    List.of(task("display-profile.1", FINISHED, 4), task("display-profile.2", FINISHED, 2)),
                    List.of(test("display-profile.1", SUCCESS))),
            new StorySpec("ad-spike", "advertising", TECHNICAL, 5, 2, Bucket.SPRINT_1, null, null,
                    List.of(task("ad-spike.1", FINISHED, 3)), List.of()),
            story("contact-owner", "profile", 5, 2, Bucket.SPRINT_2, "owner",
                    List.of(task("contact-owner.1", FINISHED, 3), task("contact-owner.2", FINISHED, 2)),
                    List.of(test("contact-owner.1", SUCCESS))),
            story("authenticate", "profile", 5, 8, Bucket.SPRINT_2, "owner",
                    List.of(task("authenticate.1", FINISHED, 5), task("authenticate.2", BUSY, 6),
                            task("authenticate.3", TODO, 4)),
                    List.of(test("authenticate.1", SUCCESS), test("authenticate.2", FAILED))),
            story("breed-search", "search", 5, 3, Bucket.SPRINT_2, "owner",
                    List.of(task("breed-search.1", BUSY, 4), task("breed-search.2", TODO, 3)),
                    List.of(test("breed-search.1", TO_CHECK))),
            story("basic-ads", "advertising", 4, 5, Bucket.SPRINT_2, "administrator",
                    List.of(task("basic-ads.1", TODO, 5), task("basic-ads.2", TODO, 3)), List.of()),
            story("photos", "profile", 5, 3, Bucket.SPRINT_3, "owner", List.of(), List.of()),
            story("delete-mine", "profile", 5, 2, Bucket.SPRINT_3, "owner", List.of(), List.of()),
            story("breed-ads", "advertising", 4, 5, Bucket.SPRINT_3, "administrator", List.of(), List.of()),
            story("update-profile", "profile", 4, 8, Bucket.SPRINT_3, "owner", List.of(), List.of()),
            story("visited-ads", "advertising", 3, 2, Bucket.SPRINT_3, "administrator", List.of(), List.of()),
            story("videos", "profile", 3, 3, Bucket.BACKLOG, "owner", List.of(),
                    List.of(test("videos.1", TO_CHECK))),
            new StorySpec("styling", "profile", DEFECT, 3, 5, Bucket.BACKLOG, null, "0.1", List.of(), List.of()),
            story("delete-profiles", "administration", 2, 1, Bucket.BACKLOG, "administrator", List.of(), List.of()),
            story("geo-search", "search", USER_STORY, 2, null, Bucket.ACCEPTED, "owner"),
            story("metrics", "administration", USER_STORY, 3, null, Bucket.ACCEPTED, "administrator"),
            story("physical-search", "search", USER_STORY, 0, null, Bucket.ACCEPTED, "owner"),
            story("digest", "advertising", USER_STORY, 2, null, Bucket.SANDBOX, null),
            story("location", "search", USER_STORY, 3, null, Bucket.SANDBOX, null),
            story("batch-delete", "administration", USER_STORY, 1, null, Bucket.SANDBOX, "administrator"),
            story("behavior-search", "search", USER_STORY, 0, null, Bucket.SANDBOX, null));

    private record SprintTaskSpec(String key, int sprint, TaskType type, TaskState state, int hours) {
    }

    private static final List<SprintTaskSpec> SPRINT_TASKS = List.of(
            new SprintTaskSpec("sprint.1.recurrent", 1, TaskType.RECURRENT, FINISHED, 2),
            new SprintTaskSpec("sprint.1.urgent", 1, TaskType.URGENT, FINISHED, 3),
            new SprintTaskSpec("sprint.2.recurrent", 2, TaskType.RECURRENT, TODO, 2),
            new SprintTaskSpec("sprint.2.urgent", 2, TaskType.URGENT, BUSY, 4));

    /** One sample project being built: the ids of what it creates, by key. */
    private final class Builder {

        private final Long projectId;
        private final Texts texts;
        private final LocalDate start;
        private final Map<String, Long> featureIds = new HashMap<>();
        private final Map<String, Long> actorIds = new HashMap<>();
        private final Map<String, Long> storyIds = new HashMap<>();
        private final Long[] sprintIds = new Long[SPRINTS];
        private final Map<Long, TaskState> taskStates = new LinkedHashMap<>();
        private final Map<Long, Bucket> taskSprints = new HashMap<>();

        Builder(Long projectId, Texts texts, LocalDate start) {
            this.projectId = projectId;
            this.texts = texts;
            this.start = start;
        }

        void build() {
            Long core = releases.create(projectId, new ReleaseRequest(texts.get("release.1.name"),
                    texts.get("release.1.vision"), start, start.plusDays(SPRINTS * SPRINT_DAYS + 8))).id();
            releases.create(projectId, new ReleaseRequest(texts.get("release.2.name"),
                    texts.get("release.2.vision"), start.plusDays(SPRINTS * SPRINT_DAYS + 9),
                    start.plusDays(SPRINTS * SPRINT_DAYS + 59)));
            for (int index = 0; index < SPRINTS; index++) {
                LocalDate from = start.plusDays((long) index * SPRINT_DAYS);
                int number = index + 1;
                sprintIds[index] = sprints.create(projectId, core, new SprintRequest(texts.optional("sprint." + number + ".goal"),
                        from, from.plusDays(SPRINT_DAYS - 1), number == SPRINTS ? "1.0" : "0." + number,
                        texts.optional("sprint." + number + ".retrospective"), texts.get("sprint.done-definition"))).id();
            }
            for (String key : FEATURES) {
                featureIds.put(key, features.create(projectId, new FeatureRequest(texts.get("feature." + key + ".name"),
                        texts.get("feature." + key + ".description"), null, FEATURE_COLORS.get(key),
                        FEATURE_VALUES.get(key), null, null, null)).id());
            }
            for (String key : ACTORS) {
                actorIds.put(key, actors.create(projectId, new ActorRequest(texts.get("actor." + key))).id());
            }
            STORIES.forEach(this::createStory);
            planSprint(Bucket.SPRINT_1, 0);
            planSprint(Bucket.SPRINT_2, 1);
            planSprint(Bucket.SPRINT_3, 2);
            STORIES.forEach(spec -> spec.tasks().forEach(task -> createTask(spec, task)));
            SPRINT_TASKS.forEach(this::createSprintTask);
            STORIES.forEach(spec -> spec.tests().forEach(test -> acceptanceTests.create(projectId,
                    storyIds.get(spec.key()), new AcceptanceTestRequest(texts.get("test." + test.key()), null))));

            runSprint(0, Bucket.SPRINT_1);
            sprints.close(projectId, sprintIds[0]);
            runSprint(1, Bucket.SPRINT_2);
        }

        private void createStory(StorySpec spec) {
            Long featureId = spec.feature() == null ? null : featureIds.get(spec.feature());
            List<Long> actorsOfStory = spec.actor() == null ? List.of() : List.of(actorIds.get(spec.actor()));
            Long id = stories.create(projectId, new StoryRequest(texts.get("story." + spec.key() + ".name"),
                    texts.optional("story." + spec.key() + ".description"), null, spec.type(), featureId, null,
                    spec.value(), null, spec.affectVersion(), null, null, null, actorsOfStory)).id();
            storyIds.put(spec.key(), id);
            if (spec.target().compareTo(ACCEPTED) >= 0) {
                stories.accept(projectId, id);
            }
            if (spec.effort() != null) {
                stories.estimate(projectId, id, BigDecimal.valueOf(spec.effort()));
            }
        }

        private void planSprint(Bucket bucket, int index) {
            STORIES.stream().filter(spec -> spec.bucket() == bucket).forEach(spec ->
                    planning.plan(projectId, storyIds.get(spec.key()), new PlanRequest(sprintIds[index], null)));
        }

        private void createTask(StorySpec spec, TaskSpec task) {
            Long id = tasks.createForStory(projectId, storyIds.get(spec.key()), new TaskRequest(
                    texts.get("task." + task.key()), null, null, BigDecimal.valueOf(task.hours()), null, null, null)).id();
            taskStates.put(id, task.state());
            taskSprints.put(id, spec.bucket());
        }

        private void createSprintTask(SprintTaskSpec spec) {
            Long id = tasks.createForSprint(projectId, sprintIds[spec.sprint() - 1], new TaskRequest(
                    texts.get("task." + spec.key()), null, null, BigDecimal.valueOf(spec.hours()), null, spec.type(),
                    null)).id();
            taskStates.put(id, spec.state());
            taskSprints.put(id, spec.sprint() == 1 ? Bucket.SPRINT_1 : Bucket.SPRINT_2);
        }

        // Starts the sprint, then checks its acceptance tests, moves its tasks and finishes the stories whose
        // tasks are all done, as the team would have during the sprint. The tests come first: a story whose last
        // task is done may finish on its own (project preference), and the tests of a done story are frozen.
        private void runSprint(int index, Bucket bucket) {
            sprints.activate(projectId, sprintIds[index]);
            List<StorySpec> inSprint = STORIES.stream().filter(spec -> spec.bucket() == bucket).toList();
            inSprint.forEach(this::checkTests);
            taskStates.forEach((id, state) -> {
                if (taskSprints.get(id) == bucket && state != TODO) {
                    tasks.take(projectId, id);
                    tasks.setState(projectId, id, BUSY, null);
                    if (state == FINISHED) {
                        tasks.setState(projectId, id, FINISHED, null);
                    }
                }
            });
            inSprint.forEach(spec -> {
                Long storyId = storyIds.get(spec.key());
                boolean finished = spec.tasks().stream().allMatch(task -> task.state() == FINISHED);
                if (finished && stories.get(projectId, storyId).state() == IN_PROGRESS) {
                    planning.done(projectId, storyId);
                }
            });
        }

        private void checkTests(StorySpec spec) {
            Long storyId = storyIds.get(spec.key());
            List<Long> testIds = acceptanceTests.list(projectId, storyId).stream().map(test -> test.id()).toList();
            for (int i = 0; i < testIds.size(); i++) {
                AcceptanceTestState state = spec.tests().get(i).state();
                if (state != TO_CHECK) {
                    acceptanceTests.setState(projectId, storyId, testIds.get(i), state);
                }
            }
        }
    }

    /** The sample's texts in the caller's language, English unless it is French. */
    private record Texts(ResourceBundle bundle) {

        static Texts of(String language) {
            Locale locale = "fr".equals(language) ? Locale.FRENCH : Locale.ROOT;
            return new Texts(ResourceBundle.getBundle("sample-project/texts", locale,
                    ResourceBundle.Control.getNoFallbackControl(ResourceBundle.Control.FORMAT_PROPERTIES)));
        }

        String get(String key) {
            return bundle.getString(key);
        }

        String optional(String key) {
            return bundle.containsKey(key) ? bundle.getString(key) : null;
        }
    }
}
