// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.AcceptanceTestDto;
import org.tbounsiar.kanop.api.dto.AcceptanceTestRequest;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.AcceptanceTest;
import org.tbounsiar.kanop.api.model.AcceptanceTestState;
import org.tbounsiar.kanop.api.model.Story;
import org.tbounsiar.kanop.api.model.StoryState;
import org.tbounsiar.kanop.api.repository.AcceptanceTestRepository;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.CurrentUser;

@Service
@RequiredArgsConstructor
public class AcceptanceTestService {

    private final AcceptanceTestRepository acceptanceTestRepository;
    private final StoryRepository storyRepository;
    private final ProjectRepository projectRepository;
    private final UserRepository userRepository;
    private final RankingService rankingService;

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public List<AcceptanceTestDto> list(Long projectId, Long storyId) {
        Story story = findStory(projectId, storyId);
        return acceptanceTestRepository.findByStoryIdOrderByRank(story.getId()).stream().map(AcceptanceTestDto::of).toList();
    }

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public AcceptanceTestDto get(Long projectId, Long storyId, Long id) {
        findStory(projectId, storyId);
        return AcceptanceTestDto.of(findTest(storyId, id));
    }

    @PreAuthorize("@security.visible(#projectId) and @security.projectWritable(#projectId)")
    @Transactional
    public AcceptanceTestDto create(Long projectId, Long storyId, AcceptanceTestRequest request) {
        lockProject(projectId);
        Story story = findOpenStory(projectId, storyId);
        AcceptanceTest test = new AcceptanceTest();
        test.setProject(story.getProject());
        test.setStory(story);
        test.setUid(acceptanceTestRepository.findMaxUid(projectId).orElse(0) + 1);
        test.setRank(acceptanceTestRepository.findMaxRank(storyId).orElse(0) + 1);
        test.setCreator(userRepository.getReferenceById(CurrentUser.id()));
        test.setName(request.name());
        test.setDescription(request.description());
        acceptanceTestRepository.save(test);
        return AcceptanceTestDto.of(test);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.projectWritable(#projectId)")
    @Transactional
    public AcceptanceTestDto update(Long projectId, Long storyId, Long id, AcceptanceTestRequest request) {
        findOpenStory(projectId, storyId);
        AcceptanceTest test = findTest(storyId, id);
        test.setName(request.name());
        test.setDescription(request.description());
        return AcceptanceTestDto.of(test);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.projectWritable(#projectId)")
    @Transactional
    public void delete(Long projectId, Long storyId, Long id) {
        lockProject(projectId);
        findOpenStory(projectId, storyId);
        AcceptanceTest test = findTest(storyId, id);
        List<AcceptanceTest> remaining = rankingService.without(
                acceptanceTestRepository.findByStoryIdOrderByRank(storyId), test);
        acceptanceTestRepository.delete(test);
        rankingService.assign(remaining, AcceptanceTest::setRank);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.projectWritable(#projectId)")
    @Transactional
    public AcceptanceTestDto setState(Long projectId, Long storyId, Long id, AcceptanceTestState state) {
        Story story = findStory(projectId, storyId);
        AcceptanceTest test = findTest(storyId, id);
        if (state != AcceptanceTestState.TO_CHECK && story.getState() != StoryState.IN_PROGRESS) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.STORY_NOT_IN_PROGRESS);
        }
        test.setState(state);
        return AcceptanceTestDto.of(test);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.projectWritable(#projectId)")
    @Transactional
    public List<AcceptanceTestDto> rank(Long projectId, Long storyId, Long id, int rank) {
        lockProject(projectId);
        findStory(projectId, storyId);
        AcceptanceTest test = findTest(storyId, id);
        List<AcceptanceTest> ordered = rankingService.moved(
                acceptanceTestRepository.findByStoryIdOrderByRank(storyId), test, rank);
        rankingService.assign(ordered, AcceptanceTest::setRank);
        return ordered.stream().map(AcceptanceTestDto::of).toList();
    }

    private Story findStory(Long projectId, Long storyId) {
        return storyRepository.findByIdAndProjectId(storyId, projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.STORY_NOT_FOUND));
    }

    private Story findOpenStory(Long projectId, Long storyId) {
        Story story = findStory(projectId, storyId);
        if (story.getState() == StoryState.DONE) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.STORY_DONE);
        }
        return story;
    }

    private AcceptanceTest findTest(Long storyId, Long id) {
        return acceptanceTestRepository.findByIdAndStoryId(id, storyId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.ACCEPTANCE_TEST_NOT_FOUND));
    }

    private void lockProject(Long projectId) {
        projectRepository.findByIdForUpdate(projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.PROJECT_NOT_FOUND));
    }
}
