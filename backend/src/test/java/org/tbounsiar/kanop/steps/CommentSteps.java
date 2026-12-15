// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.tbounsiar.kanop.api.model.Comment;
import org.tbounsiar.kanop.api.repository.CommentRepository;
import org.tbounsiar.kanop.api.repository.DocPageRepository;
import org.tbounsiar.kanop.api.repository.FeatureRepository;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;
import org.tbounsiar.kanop.api.repository.TaskRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;

import static org.assertj.core.api.Assertions.assertThat;

@RequiredArgsConstructor
public class CommentSteps {

    private final CommentRepository commentRepository;
    private final ProjectRepository projectRepository;
    private final StoryRepository storyRepository;
    private final TaskRepository taskRepository;
    private final FeatureRepository featureRepository;
    private final DocPageRepository docPageRepository;
    private final UserRepository userRepository;
    private final JdbcTemplate jdbc;
    private final ApiSteps apiSteps;

    @When("the client calls {word} {string} with a comment of {int} characters")
    public void callWithLongBody(String method, String path, int length) throws Exception {
        apiSteps.callWithBody(method, path, "{\"body\": \"" + "x".repeat(length) + "\"}");
    }

    @Given("the comment {string} exists on the {word} {string} by {string}")
    public void commentExists(String body, String targetType, String targetName, String author) {
        Long targetId = jdbc.queryForObject("select min(id) from " + table(targetType) + " where "
                + ("page".equals(targetType) ? "title" : "name") + " = ?", Long.class, targetName);
        Long projectId = jdbc.queryForObject("select project_id from " + table(targetType) + " where id = ?",
                Long.class, targetId);
        Comment comment = new Comment();
        if (projectId != null) {
            comment.setProject(projectRepository.getReferenceById(projectId));
        } else {
            comment.setSpace(docPageRepository.findById(targetId).orElseThrow().getSpace());
        }
        switch (targetType) {
            case "story" -> comment.setStory(storyRepository.getReferenceById(targetId));
            case "task" -> comment.setTask(taskRepository.getReferenceById(targetId));
            case "page" -> comment.setDocPage(docPageRepository.getReferenceById(targetId));
            default -> comment.setFeature(featureRepository.getReferenceById(targetId));
        }
        comment.setAuthor(userRepository.findByUsername(author).orElseThrow());
        comment.setBody(body);
        commentRepository.save(comment);
    }

    @Then("the comment {string} does not exist")
    public void commentAbsent(String body) {
        assertThat(jdbc.queryForObject("select count(*) from comment where body = ?", Integer.class, body))
                .isZero();
    }

    @Then("the project {string} has no history entry for the page {string}")
    public void noPageHistory(String key, String title) {
        Long pageId = jdbc.queryForObject("select min(id) from doc_page where title = ?", Long.class, title);
        assertThat(jdbc.queryForObject("select count(*) from activity a join project p on p.id = a.project_id"
                + " where p.pkey = ? and a.target_id = ? and a.code = 'COMMENTED'", Integer.class, key, pageId))
                .isZero();
    }

    @Then("the comment {string} is not marked edited")
    public void notEdited(String body) {
        assertThat(jdbc.queryForObject("select count(*) from comment where body = ? and edited_at is null",
                Integer.class, body)).isEqualTo(1);
    }

    private static String table(String targetType) {
        return switch (targetType) {
            case "story", "task", "feature" -> targetType;
            case "page" -> "doc_page";
            default -> throw new IllegalArgumentException("Unknown comment target " + targetType);
        };
    }
}
