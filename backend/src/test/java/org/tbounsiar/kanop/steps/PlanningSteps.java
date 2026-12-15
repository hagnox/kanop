// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.Release;
import org.tbounsiar.kanop.api.model.Sprint;
import org.tbounsiar.kanop.api.model.Story;
import org.tbounsiar.kanop.api.model.StoryState;
import org.tbounsiar.kanop.api.model.Task;
import org.tbounsiar.kanop.api.model.TaskState;
import org.tbounsiar.kanop.api.model.TaskType;
import org.tbounsiar.kanop.api.model.TimeboxState;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.ReleaseRepository;
import org.tbounsiar.kanop.api.repository.SprintRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;
import org.tbounsiar.kanop.api.repository.TaskRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;

import static org.assertj.core.api.Assertions.assertThat;

@RequiredArgsConstructor
public class PlanningSteps {

    private final ProjectRepository projectRepository;
    private final UserRepository userRepository;
    private final ReleaseRepository releaseRepository;
    private final SprintRepository sprintRepository;
    private final StoryRepository storyRepository;
    private final TaskRepository taskRepository;
    private final JdbcTemplate jdbc;

    @Given("the release {string} exists in project {string} from {string} to {string} with state {word}")
    public void releaseExists(String name, String key, String start, String end, String state) {
        Project project = projectRepository.findByPkey(key).orElseThrow();
        Release release = new Release();
        release.setProject(project);
        release.setName(name);
        release.setStartDate(LocalDate.parse(start));
        release.setEndDate(LocalDate.parse(end));
        release.setState(TimeboxState.valueOf(state));
        release.setOrderNumber(releaseRepository.findByProjectIdOrderByOrderNumber(project.getId()).size() + 1);
        stamp(release.getState(), release::setInProgressAt, release::setDoneAt);
        releaseRepository.save(release);
    }

    @Given("the sprint {string} exists in the release {string} from {string} to {string} with state {word}")
    public void sprintExists(String goal, String releaseName, String start, String end, String state) {
        Release release = releaseRepository.findById(id("project_release", releaseName)).orElseThrow();
        Sprint sprint = new Sprint();
        sprint.setRelease(release);
        sprint.setGoal(goal);
        sprint.setStartDate(LocalDate.parse(start));
        sprint.setEndDate(LocalDate.parse(end));
        sprint.setState(TimeboxState.valueOf(state));
        sprint.setOrderNumber(sprintRepository.findByReleaseIdOrderByOrderNumber(release.getId()).size() + 1);
        Long projectId = release.getProject().getId();
        jdbc.update("update project set last_sprint_number = last_sprint_number + 1 where id = ?", projectId);
        sprint.setNumber(jdbc.queryForObject("select last_sprint_number from project where id = ?", Integer.class,
                projectId));
        sprint.setProjectId(projectId);
        stamp(sprint.getState(), sprint::setInProgressAt, sprint::setDoneAt);
        sprintRepository.save(sprint);
    }

    @Given("the sprint {string} was closed with the velocity {double}")
    public void closedSprint(String goal, double velocity) {
        Sprint sprint = sprintRepository.findById(id("sprint", goal, "goal")).orElseThrow();
        sprint.setState(TimeboxState.DONE);
        sprint.setVelocity(BigDecimal.valueOf(velocity));
        sprint.setDoneAt(Instant.now());
        sprintRepository.save(sprint);
    }

    @Given("the story {string} has the effort {double}")
    public void storyEffort(String name, double effort) {
        Story story = story(name);
        story.setEffort(BigDecimal.valueOf(effort));
        storyRepository.save(story);
    }

    @Given("the story {string} is planned in the sprint {string}")
    public void storyPlanned(String name, String goal) {
        placeInSprint(name, goal, false);
    }

    @Given("the story {string} is started in the sprint {string}")
    public void storyStarted(String name, String goal) {
        placeInSprint(name, goal, false);
        Story story = story(name);
        story.setState(StoryState.IN_PROGRESS);
        story.setInProgressAt(Instant.now());
        storyRepository.save(story);
    }

    @Given("the story {string} is done in the sprint {string}")
    public void storyDone(String name, String goal) {
        placeInSprint(name, goal, true);
    }

    @Given("the task {string} exists in the story {string} with state {word} and estimation {double}")
    public void storyTask(String name, String storyName, String state, double estimation) {
        Story story = story(storyName);
        Task task = newTask(name, story.getProject(), state, estimation);
        task.setStory(story);
        task.setSprint(story.getSprint());
        task.setRank((int) taskRepository.findByStoryIdOrderByRank(story.getId()).stream()
                .filter(sibling -> sibling.getState() == task.getState()).count() + 1);
        taskRepository.save(task);
    }

    @Given("the {word} task {string} exists in the sprint {string} with state {word} and estimation {double}")
    public void sprintTask(String type, String name, String goal, String state, double estimation) {
        Sprint sprint = sprintRepository.findById(id("sprint", goal, "goal")).orElseThrow();
        Long projectId = jdbc.queryForObject("select r.project_id from project_release r join sprint s "
                + "on s.release_id = r.id where s.id = ?", Long.class, sprint.getId());
        Task task = newTask(name, projectRepository.getReferenceById(projectId), state, estimation);
        task.setType(TaskType.valueOf(type.toUpperCase()));
        task.setSprint(sprint);
        task.setRank((int) taskRepository.findBySprintIdAndStoryIsNull(sprint.getId()).stream()
                .filter(sibling -> sibling.getType() == task.getType() && sibling.getState() == task.getState())
                .count() + 1);
        taskRepository.save(task);
    }

    @Given("the task {string} is created by {string}")
    public void taskCreator(String name, String username) {
        Task task = task(name);
        task.setCreator(userRepository.findByUsername(username).orElseThrow());
        taskRepository.save(task);
    }

    @Given("the task {string} is assigned to {string}")
    public void taskAssigned(String name, String username) {
        Task task = task(name);
        task.setResponsible(userRepository.findByUsername(username).orElseThrow());
        taskRepository.save(task);
    }

    @Given("the task {string} is flagged blocked")
    public void taskFlagged(String name) {
        Task task = task(name);
        task.setBlocked(true);
        taskRepository.save(task);
    }

    @Given("the task {string} was done {int} days ago")
    public void taskDoneDaysAgo(String name, int days) {
        Task task = task(name);
        task.setState(TaskState.DONE);
        task.setDoneAt(Instant.now().minus(Duration.ofDays(days)));
        taskRepository.save(task);
    }

    @Then("the task {string} has the responsible {string}")
    public void taskResponsible(String name, String username) {
        assertThat(jdbc.queryForObject("select u.username from task t join app_user u on u.id = t.responsible_id "
                + "where t.name = ?", String.class, name)).isEqualTo(username);
    }

    @Then("the task {string} is unassigned")
    public void taskUnassigned(String name) {
        assertThat(jdbc.queryForObject("select responsible_id from task where name = ?", Long.class, name)).isNull();
    }

    @Then("the task {string} is blocked")
    public void taskBlocked(String name) {
        assertThat(jdbc.queryForObject("select blocked from task where name = ?", Boolean.class, name)).isTrue();
    }

    @Then("the task {string} is not blocked")
    public void taskNotBlocked(String name) {
        assertThat(jdbc.queryForObject("select blocked from task where name = ?", Boolean.class, name)).isFalse();
    }

    @Then("the task {string} has no estimation")
    public void taskNoEstimation(String name) {
        assertThat(jdbc.queryForObject("select estimation from task where name = ?", BigDecimal.class, name)).isNull();
    }

    @Then("the task {string} has the initial estimation {double}")
    public void taskInitialEstimation(String name, double expected) {
        assertDecimal("select initial_estimation from task where name = ?", name, expected);
    }

    @Then("the task {string} has no initial estimation")
    public void taskNoInitialEstimation(String name) {
        assertThat(jdbc.queryForObject("select initial_estimation from task where name = ?", BigDecimal.class, name))
                .isNull();
    }

    @Then("the release {string} has the state {word}")
    public void releaseState(String name, String state) {
        assertThat(jdbc.queryForObject("select state from project_release where name = ?", String.class, name))
                .isEqualTo(state);
    }

    @Then("the release {string} has the order number {int}")
    public void releaseOrder(String name, int order) {
        assertThat(jdbc.queryForObject("select order_number from project_release where name = ?", Integer.class,
                name)).isEqualTo(order);
    }

    @Then("the release {string} does not exist")
    public void releaseMissing(String name) {
        assertThat(count("project_release", "name", name)).isZero();
    }

    @Then("the feature {string} has no release")
    public void featureNoRelease(String name) {
        assertThat(jdbc.queryForObject("select release_id from feature where name = ?", Long.class, name)).isNull();
    }

    @Then("the sprint {string} has the state {word}")
    public void sprintState(String goal, String state) {
        assertThat(jdbc.queryForObject("select state from sprint where goal = ?", String.class, goal))
                .isEqualTo(state);
    }

    @Then("the sprint {string} has the order number {int}")
    public void sprintOrder(String goal, int order) {
        assertThat(jdbc.queryForObject("select order_number from sprint where goal = ?", Integer.class, goal))
                .isEqualTo(order);
    }

    @Then("the sprint {string} has the velocity {double}")
    public void sprintVelocity(String goal, double expected) {
        assertDecimal("select velocity from sprint where goal = ?", goal, expected);
    }

    @Then("the sprint {string} has the capacity {double}")
    public void sprintCapacity(String goal, double expected) {
        assertDecimal("select capacity from sprint where goal = ?", goal, expected);
    }

    @Then("the sprint {string} has the initial remaining time {double}")
    public void sprintInitialRemaining(String goal, double expected) {
        assertDecimal("select initial_remaining_time from sprint where goal = ?", goal, expected);
    }

    @Then("the sprint {string} runs from {string} to {string}")
    public void sprintDates(String goal, String start, String end) {
        assertThat(jdbc.queryForObject("select start_date from sprint where goal = ?", LocalDate.class, goal))
                .isEqualTo(LocalDate.parse(start));
        assertThat(jdbc.queryForObject("select end_date from sprint where goal = ?", LocalDate.class, goal))
                .isEqualTo(LocalDate.parse(end));
    }

    @Then("the sprint {string} has the done definition {string}")
    public void sprintDoneDefinition(String goal, String expected) {
        assertThat(jdbc.queryForObject("select done_definition from sprint where goal = ?", String.class, goal))
                .isEqualTo(expected);
    }

    @Then("the sprint {string} does not exist")
    public void sprintMissing(String goal) {
        assertThat(count("sprint", "goal", goal)).isZero();
    }

    @Then("the story {string} is in the sprint {string}")
    public void storyInSprint(String name, String goal) {
        assertThat(jdbc.queryForObject("select sprint_id from story where name = ?", Long.class, name))
                .isEqualTo(id("sprint", goal, "goal"));
    }

    @Then("the story {string} is in no sprint")
    public void storyInNoSprint(String name) {
        assertThat(jdbc.queryForObject("select sprint_id from story where name = ?", Long.class, name)).isNull();
    }

    @Then("the acceptance test {string} has the state {word}")
    public void acceptanceTestState(String name, String state) {
        assertThat(jdbc.queryForObject("select state from acceptance_test where name = ?", String.class, name))
                .isEqualTo(state);
    }

    @Then("the task {string} has the state {word}")
    public void taskState(String name, String state) {
        assertThat(jdbc.queryForObject("select state from task where name = ?", String.class, name))
                .isEqualTo(state);
    }

    @Then("the task {string} has the estimation {double}")
    public void taskEstimation(String name, double expected) {
        assertDecimal("select estimation from task where name = ?", name, expected);
    }

    @Then("the task {string} does not exist")
    public void taskMissing(String name) {
        assertThat(count("task", "name", name)).isZero();
    }

    @Then("the task {string} has no sprint")
    public void taskNoSprint(String name) {
        assertThat(jdbc.queryForObject("select sprint_id from task where name = ?", Long.class, name)).isNull();
    }

    @Then("the task {string} is in the sprint {string}")
    public void taskInSprint(String name, String goal) {
        assertThat(jdbc.queryForObject("select sprint_id from task where name = ?", Long.class, name))
                .isEqualTo(id("sprint", goal, "goal"));
    }

    @Then("the task {string} has the rank {int}")
    public void taskRank(String name, int rank) {
        assertThat(jdbc.queryForObject("select rank from task where name = ?", Integer.class, name)).isEqualTo(rank);
    }

    private void placeInSprint(String name, String goal, boolean done) {
        Story story = story(name);
        Sprint sprint = sprintRepository.findById(id("sprint", goal, "goal")).orElseThrow();
        story.setSprint(sprint);
        story.setRank(storyRepository.findMaxRankInSprint(sprint.getId()).orElse(0) + 1);
        story.setPlannedAt(Instant.now());
        if (done) {
            story.setState(StoryState.DONE);
            story.setDoneAt(Instant.now());
            BigDecimal effort = story.getEffort() == null ? BigDecimal.ZERO : story.getEffort();
            sprint.setVelocity(sprint.getVelocity().add(effort));
            sprintRepository.save(sprint);
        } else {
            story.setState(sprint.getState() == TimeboxState.IN_PROGRESS ? StoryState.IN_PROGRESS : StoryState.PLANNED);
        }
        storyRepository.save(story);
    }

    private Task newTask(String name, Project project, String state, double estimation) {
        Task task = new Task();
        task.setProject(project);
        task.setName(name);
        task.setState(TaskState.valueOf(state));
        task.setEstimation(BigDecimal.valueOf(estimation));
        task.setCreator(userRepository.findAll().getFirst());
        task.setUid(taskRepository.findMaxUid(project.getId()).orElse(0) + 1);
        if (task.getState() != TaskState.TODO) {
            task.setInProgressAt(Instant.now());
            task.setInitialEstimation(task.getEstimation());
        }
        return task;
    }

    private void stamp(TimeboxState state, java.util.function.Consumer<Instant> inProgress,
                       java.util.function.Consumer<Instant> done) {
        if (state != TimeboxState.WAIT) {
            inProgress.accept(Instant.now());
        }
        if (state == TimeboxState.DONE) {
            done.accept(Instant.now());
        }
    }

    private void assertDecimal(String sql, String key, double expected) {
        BigDecimal actual = jdbc.queryForObject(sql, BigDecimal.class, key);
        assertThat(actual).isNotNull();
        assertThat(actual.compareTo(BigDecimal.valueOf(expected))).as("value %s", actual).isZero();
    }

    private long count(String table, String column, String value) {
        return jdbc.queryForObject("select count(*) from " + table + " where " + column + " = ?", Long.class, value);
    }

    private Long id(String table, String value) {
        return id(table, value, "name");
    }

    private Long id(String table, String value, String column) {
        return jdbc.queryForObject("select min(id) from " + table + " where " + column + " = ?", Long.class, value);
    }

    private Task task(String name) {
        return taskRepository.findById(id("task", name)).orElseThrow();
    }

    private Story story(String name) {
        return storyRepository.findById(id("story", name)).orElseThrow();
    }
}
