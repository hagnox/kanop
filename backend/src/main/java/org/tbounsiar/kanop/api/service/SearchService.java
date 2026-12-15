// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.function.Function;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.QueryTimeoutException;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionTimedOutException;
import org.springframework.transaction.support.TransactionTemplate;
import org.tbounsiar.kanop.api.dto.FeatureDto;
import org.tbounsiar.kanop.api.dto.SearchGroupDto;
import org.tbounsiar.kanop.api.dto.SearchHitDto;
import org.tbounsiar.kanop.api.dto.SearchItemType;
import org.tbounsiar.kanop.api.dto.SearchResultsDto;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.DocPage;
import org.tbounsiar.kanop.api.model.DocSpace;
import org.tbounsiar.kanop.api.model.DocReferenceType;
import org.tbounsiar.kanop.api.model.Feature;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.ProjectScmSettings;
import org.tbounsiar.kanop.api.model.Story;
import org.tbounsiar.kanop.api.model.Tags;
import org.tbounsiar.kanop.api.model.Task;
import org.tbounsiar.kanop.api.repository.SearchRepository;
import org.tbounsiar.kanop.api.repository.SearchRepository.Criteria;
import org.tbounsiar.kanop.api.service.DocReferenceExtractor.Reference;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.auth.KanopPrincipal;
import org.tbounsiar.kanop.auth.token.TokenLimits;
import org.tbounsiar.kanop.config.LimitsProperties;

/**
 * Global search: stories, tasks, features and documentation pages of every project the caller can read (SearchQuery),
 * by name and description (a page: title and body), narrowed by a SearchScope, each hit with its excerpt (SearchExcerpt).
 */
@Service
@RequiredArgsConstructor
public class SearchService {

    public static final int DEFAULT_LIMIT = 5;
    public static final int MAX_LIMIT = 20;
    /** Deepest page served: paging is for reading on, not for dumping every item. */
    public static final int MAX_PAGE = 500;

    private static final SearchGroupDto NONE = new SearchGroupDto(List.of(), false);

    private final SearchRepository searchRepository;
    private final FeatureAssembler featureAssembler;
    private final PlatformTransactionManager transactionManager;
    private final LimitsProperties limits;

    // The readable projects are a condition of the same statement as the match, so a private project
    // adds no row, no count, no excerpt and no extra query, whether or not it holds a match.
    // A search scans the bodies of every readable page: the transaction timeout bounds each statement and the
    // whole run (KANOP_LIMIT_SEARCH_TIMEOUT), so one request cannot hold a database connection for minutes.
    @PreAuthorize("isAuthenticated()")
    public SearchResultsDto search(String query, SearchScope scope) {
        TransactionTemplate transaction = new TransactionTemplate(transactionManager);
        transaction.setReadOnly(true);
        transaction.setTimeout(limits.searchTimeoutSeconds());
        try {
            return transaction.execute(status -> run(query, scope));
        } catch (QueryTimeoutException | TransactionTimedOutException exception) {
            throw new ApiRuntimeException(HttpStatus.SERVICE_UNAVAILABLE, Code.SEARCH_TIMEOUT,
                    "The search took longer than " + limits.searchTimeoutSeconds()
                            + " s: add words or search in one project");
        }
    }

    private SearchResultsDto run(String query, SearchScope scope) {
        SearchQuery parsed = SearchQuery.parse(query);
        int max = checked(scope.limit(), DEFAULT_LIMIT, 1, MAX_LIMIT, "limit");
        int offset = checked(scope.page(), 0, 0, MAX_PAGE, "page") * max;
        KanopPrincipal principal = CurrentUser.require();
        Long readerId = principal.admin() ? null : principal.id();
        Set<Long> allowed = TokenLimits.current().projectIds();
        if (allowed != null && allowed.isEmpty()) {
            return new SearchResultsDto(NONE, NONE, NONE, NONE);
        }
        String projectKey = scope.projectKey() == null || scope.projectKey().isBlank() ? null
                : scope.projectKey().strip().toUpperCase(Locale.ROOT);
        Function<SearchItemType, Criteria> criteria =
                type -> criteria(parsed, type, scope.projectId(), projectKey, allowed);
        List<String> words = parsed.words();
        SearchGroupDto stories = scope.includes(SearchItemType.STORY) ? group(searchRepository.stories(
                criteria.apply(SearchItemType.STORY), readerId, offset, max + 1), max, story -> storyHit(story, words))
                : NONE;
        SearchGroupDto tasks = scope.includes(SearchItemType.TASK) ? group(searchRepository.tasks(
                criteria.apply(SearchItemType.TASK), readerId, offset, max + 1), max, task -> taskHit(task, words))
                : NONE;
        SearchGroupDto features = scope.includes(SearchItemType.FEATURE) ? featureGroup(searchRepository.features(
                criteria.apply(SearchItemType.FEATURE), readerId, offset, max + 1), max, words) : NONE;
        SearchGroupDto pages = scope.includes(SearchItemType.DOC_PAGE) ? group(searchRepository.pages(
                criteria.apply(SearchItemType.DOC_PAGE), readerId, offset, max + 1), max, page -> pageHit(page, words))
                : NONE;
        return new SearchResultsDto(stories, tasks, features, pages);
    }

    private static int checked(Integer value, int fallback, int min, int max, String name) {
        if (value == null) {
            return fallback;
        }
        if (value < min || value > max) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    "The " + name + " must be between " + min + " and " + max);
        }
        return value;
    }

    private static Criteria criteria(SearchQuery query, SearchItemType type, Long projectId, String projectKey,
                                     Set<Long> allowed) {
        Integer uid = query.uidFor(type);
        return new Criteria(query.words().stream().map(SearchPatterns::anywhere).toList(),
                SearchPatterns.prefix(query.folded()), uid, uid == null ? null : query.projectKey(), projectId,
                projectKey, allowed);
    }

    private static <T> SearchGroupDto group(List<T> found, int max, Function<T, SearchHitDto> hit) {
        return new SearchGroupDto(found.stream().limit(max).map(hit).toList(), found.size() > max);
    }

    private SearchGroupDto featureGroup(List<Feature> found, int max, List<String> words) {
        List<Feature> shown = found.stream().limit(max).toList();
        List<FeatureDto> dtos = featureAssembler.toDtos(shown);
        List<SearchHitDto> hits = new ArrayList<>(shown.size());
        for (int index = 0; index < shown.size(); index++) {
            Feature feature = shown.get(index);
            hits.add(hit(SearchItemType.FEATURE, feature.getId(), feature.getUid(), featureReference(feature),
                    feature.getName(), dtos.get(index).state().name(),
                    SearchExcerpt.of(feature.getDescription(), words), feature.getProject(), null, null, null,
                    Tags.names(feature.getTags())));
        }
        return new SearchGroupDto(hits, found.size() > max);
    }

    private static SearchHitDto storyHit(Story story, List<String> words) {
        Project project = story.getProject();
        return hit(SearchItemType.STORY, story.getId(), story.getUid(),
                ReferenceParser.format(ProjectScmSettings.DEFAULT_STORY_PATTERN, project.getPkey(), story.getUid()),
                story.getName(), story.getState().name(), SearchExcerpt.of(story.getDescription(), words), project,
                null, null, null, Tags.names(story.getTags()));
    }

    private static SearchHitDto taskHit(Task task, List<String> words) {
        Project project = task.getProject();
        Story story = task.getStory();
        return hit(SearchItemType.TASK, task.getId(), task.getUid(),
                ReferenceParser.format(ProjectScmSettings.DEFAULT_TASK_PATTERN, project.getPkey(), task.getUid()),
                task.getName(), task.getState().name(), SearchExcerpt.of(task.getDescription(), words), project,
                story == null ? null : story.getId(), story == null ? null : story.getState().name(),
                task.getSprint() == null ? null : task.getSprint().getId(), Tags.names(task.getTags()));
    }

    private static String featureReference(Feature feature) {
        return new Reference(feature.getProject().getPkey(), DocReferenceType.FEATURE, feature.getUid()).text();
    }

    private static SearchHitDto pageHit(DocPage page, List<String> words) {
        DocSpace space = page.getSpace();
        if (space != null) {
            return new SearchHitDto(SearchItemType.DOC_PAGE, page.getId(), page.getUid(), DocPages.reference(page),
                    page.getTitle(), null, SearchExcerpt.of(page.getBody(), words), null, null, null, null, null,
                    null, null, List.of(), space.getId(), space.getPkey(), space.getName());
        }
        return hit(SearchItemType.DOC_PAGE, page.getId(), page.getUid(), DocPages.reference(page),
                page.getTitle(), null, SearchExcerpt.of(page.getBody(), words), page.getProject(), null, null, null,
                List.of());
    }

    private static SearchHitDto hit(SearchItemType type, Long id, int uid, String reference, String name, String state,
                                    String excerpt, Project project, Long storyId, String storyState, Long sprintId,
                                    List<String> tags) {
        return new SearchHitDto(type, id, uid, reference, name, state, excerpt, project.getId(), project.getPkey(),
                project.getName(), project.getType(), storyId, storyState, sprintId, tags, null, null, null);
    }
}
