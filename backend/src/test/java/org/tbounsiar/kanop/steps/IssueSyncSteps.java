// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import static org.assertj.core.api.Assertions.assertThat;

import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import java.time.Instant;
import lombok.RequiredArgsConstructor;
import org.tbounsiar.kanop.api.model.ScmImportedIssue;
import org.tbounsiar.kanop.api.model.ScmRepository;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.ScmImportedIssueRepository;
import org.tbounsiar.kanop.api.repository.ScmRepositoryRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;

@RequiredArgsConstructor
public class IssueSyncSteps {

    private final ScmRepositoryRepository repositoryRepository;
    private final ScmImportedIssueRepository importedRepository;
    private final StoryRepository storyRepository;
    private final UserRepository userRepository;
    private final ProjectRepository projectRepository;

    @Given("the issue sync of the repository {string} is on for {string}")
    public void syncOn(String fullPath, String username) {
        ScmRepository repository = repository(fullPath);
        repository.setIssueSyncBy(userRepository.findByUsername(username).orElseThrow());
        repository.setIssueSyncSince(Instant.now());
        repositoryRepository.save(repository);
    }

    @Given("the issue {long} of the repository {string} is the story {string}")
    public void imported(long number, String fullPath, String storyName) {
        ScmImportedIssue imported = new ScmImportedIssue();
        imported.setRepository(repository(fullPath));
        imported.setIssueNumber(number);
        imported.setStory(storyRepository.findAll().stream().filter(story -> story.getName().equals(storyName))
                .findFirst().orElseThrow());
        importedRepository.save(imported);
    }

    @Then("the story {string} does not exist in project {string}")
    public void noStory(String name, String pkey) {
        Long projectId = projectRepository.findByPkey(pkey).orElseThrow().getId();
        assertThat(storyRepository.existsByProjectIdAndName(projectId, name)).isFalse();
    }

    private ScmRepository repository(String fullPath) {
        return repositoryRepository.findAll().stream().filter(repository -> repository.getFullPath().equals(fullPath))
                .findFirst().orElseThrow();
    }
}
