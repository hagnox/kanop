// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.stream.IntStream;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.tbounsiar.kanop.api.model.AcceptanceTest;
import org.tbounsiar.kanop.api.model.AcceptanceTestState;
import org.tbounsiar.kanop.api.model.Actor;
import org.tbounsiar.kanop.api.model.Feature;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.Story;
import org.tbounsiar.kanop.api.model.StoryState;
import org.tbounsiar.kanop.api.repository.AcceptanceTestRepository;
import org.tbounsiar.kanop.api.repository.ActorRepository;
import org.tbounsiar.kanop.api.repository.FeatureRepository;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;

import static org.assertj.core.api.Assertions.assertThat;

@RequiredArgsConstructor
public class BacklogSteps {

    private final ProjectRepository projectRepository;
    private final UserRepository userRepository;
    private final StoryRepository storyRepository;
    private final FeatureRepository featureRepository;
    private final ActorRepository actorRepository;
    private final AcceptanceTestRepository acceptanceTestRepository;
    private final JdbcTemplate jdbc;

    @Given("the story {string} exists in project {string} created by {string}")
    public void storyExists(String name, String key, String creator) {
        createStory(name, key, creator, StoryState.SUGGESTED);
    }

    @Given("the story {string} exists in project {string} created by {string} with state {word}")
    public void storyExistsWithState(String name, String key, String creator, String state) {
        createStory(name, key, creator, StoryState.valueOf(state));
    }

    @Given("{int} stories named {string} exist in project {string} created by {string}")
    public void storiesExist(int count, String prefix, String key, String creator) {
        IntStream.rangeClosed(1, count).forEach(index -> createStory(prefix + " " + index, key, creator,
                StoryState.SUGGESTED));
    }

    @Given("the {word} {string} has the description {string}")
    public void hasDescription(String type, String name, String description) {
        String table = switch (type) {
            case "story", "task", "feature" -> type;
            default -> throw new IllegalArgumentException("No description on " + type);
        };
        assertThat(jdbc.update("update " + table + " set description = ? where name = ?", description, name))
                .isEqualTo(1);
    }

    @Given("the story {string} depends on the story {string}")
    public void dependsOn(String name, String dependency) {
        Story story = story(name);
        story.setDependsOn(story(dependency));
        storyRepository.save(story);
    }

    @Given("the story {string} belongs to the feature {string}")
    public void belongsTo(String name, String featureName) {
        Story story = story(name);
        story.setFeature(feature(featureName));
        storyRepository.save(story);
    }

    @Given("the feature {string} exists in project {string}")
    public void featureExists(String name, String key) {
        Project project = projectRepository.findByPkey(key).orElseThrow();
        Feature feature = new Feature();
        feature.setProject(project);
        feature.setName(name);
        feature.setUid(featureRepository.findMaxUid(project.getId()).orElse(0) + 1);
        feature.setRank(featureRepository.findMaxRank(project.getId()).orElse(0) + 1);
        featureRepository.save(feature);
    }

    @Given("the actor {string} exists in project {string}")
    public void actorExists(String name, String key) {
        Project project = projectRepository.findByPkey(key).orElseThrow();
        Actor actor = new Actor();
        actor.setProject(project);
        actor.setName(name);
        actor.setUid(actorRepository.findMaxUid(project.getId()).orElse(0) + 1);
        actorRepository.save(actor);
    }

    @Given("the story {string} names the actor {string}")
    public void storyNamesActor(String storyName, String actorName) {
        jdbc.update("insert into story_actor (story_id, actor_id)"
                + " values (?, (select min(id) from actor where name = ?))", story(storyName).getId(), actorName);
    }

    @Given("the feature {string} is done")
    public void featureDone(String name) {
        Feature feature = feature(name);
        feature.setDoneAt(Instant.now());
        featureRepository.save(feature);
    }

    @Given("the acceptance test {string} exists for the story {string}")
    public void acceptanceTestExists(String name, String storyName) {
        createTest(name, storyName, AcceptanceTestState.TO_CHECK);
    }

    @Given("the acceptance test {string} exists for the story {string} with state {word}")
    public void acceptanceTestExistsWithState(String name, String storyName, String state) {
        createTest(name, storyName, AcceptanceTestState.valueOf(state));
    }

    @Then("the story {string} has the state {word}")
    public void storyHasState(String name, String state) {
        assertThat(story(name).getState()).isEqualTo(StoryState.valueOf(state));
    }

    @Then("the story {string} has the rank {int}")
    public void storyHasRank(String name, int rank) {
        assertThat(story(name).getRank()).isEqualTo(rank);
    }

    @Then("the backlog of project {string} is ranked {string}")
    public void backlogRanked(String key, String names) {
        List<String> ranked = jdbc.queryForList("""
                select s.name || '=' || s.rank from story s join project p on p.id = s.project_id
                where p.pkey = ? and s.state in ('ACCEPTED', 'ESTIMATED') order by s.rank, s.id
                """, String.class, key);
        List<String> ordered = List.of(names.split(",\\s*"));
        List<String> expected = IntStream.range(0, ordered.size())
                .mapToObj(index -> ordered.get(index) + "=" + (index + 1)).toList();
        assertThat(ranked).containsExactlyElementsOf(expected);
    }

    @Then("the story {string} has no effort")
    public void storyHasNoEffort(String name) {
        assertThat(story(name).getEffort()).isNull();
    }

    @Then("the story {string} does not exist")
    public void storyMissing(String name) {
        assertThat(jdbc.queryForObject("select count(*) from story where name = ?", Long.class, name)).isZero();
    }

    @Then("the story {string} depends on nothing")
    public void dependsOnNothing(String name) {
        assertThat(jdbc.queryForObject("select depends_on_id from story where name = ?", Long.class, name)).isNull();
    }

    @Then("the story {string} has no feature")
    public void storyHasNoFeature(String name) {
        assertThat(jdbc.queryForObject("select feature_id from story where name = ?", Long.class, name)).isNull();
    }

    @Then("the feature {string} has the rank {int}")
    public void featureHasRank(String name, int rank) {
        assertThat(feature(name).getRank()).isEqualTo(rank);
    }

    @Then("the acceptance test {string} has the rank {int}")
    public void testHasRank(String name, int rank) {
        assertThat(acceptanceTestRepository.findAll().stream().filter(test -> test.getName().equals(name))
                .findFirst().orElseThrow().getRank()).isEqualTo(rank);
    }

    private void createStory(String name, String key, String creator, StoryState state) {
        Project project = projectRepository.findByPkey(key).orElseThrow();
        Story story = new Story();
        story.setProject(project);
        story.setName(name);
        story.setState(state);
        story.setCreator(userRepository.findByUsername(creator).orElseThrow());
        story.setUid(storyRepository.findMaxUid(project.getId()).orElse(0) + 1);
        List<StoryState> bucket = state == StoryState.ACCEPTED || state == StoryState.ESTIMATED
                ? List.of(StoryState.ACCEPTED, StoryState.ESTIMATED) : List.of(state);
        story.setRank(bucket.stream()
                .map(candidate -> storyRepository.findMaxRankByState(project.getId(), candidate).orElse(0))
                .max(Integer::compare).orElse(0) + 1);
        story.setSuggestedAt(Instant.now());
        if (state == StoryState.ESTIMATED) {
            story.setEffort(new BigDecimal("3"));
        }
        storyRepository.save(story);
    }

    private void createTest(String name, String storyName, AcceptanceTestState state) {
        Story story = story(storyName);
        AcceptanceTest test = new AcceptanceTest();
        test.setProject(story.getProject());
        test.setStory(story);
        test.setName(name);
        test.setState(state);
        test.setCreator(story.getCreator());
        test.setUid(acceptanceTestRepository.findMaxUid(story.getProject().getId()).orElse(0) + 1);
        test.setRank(acceptanceTestRepository.findMaxRank(story.getId()).orElse(0) + 1);
        acceptanceTestRepository.save(test);
    }

    private Story story(String name) {
        Long id = jdbc.queryForObject("select min(id) from story where name = ?", Long.class, name);
        return storyRepository.findById(id).orElseThrow();
    }

    private Feature feature(String name) {
        Long id = jdbc.queryForObject("select min(id) from feature where name = ?", Long.class, name);
        return featureRepository.findById(id).orElseThrow();
    }
}
