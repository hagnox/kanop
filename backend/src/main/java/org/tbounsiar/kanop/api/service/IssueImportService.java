// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.tbounsiar.kanop.api.dto.ForgeIssuePageDto;
import org.tbounsiar.kanop.api.dto.ImportIssuesRequest;
import org.tbounsiar.kanop.api.dto.ImportedStoryDto;
import org.tbounsiar.kanop.api.dto.IssueImportResultDto;
import org.tbounsiar.kanop.api.dto.IssueImportResultDto.Status;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.ScmRepository;
import org.tbounsiar.kanop.api.model.ScmType;
import org.tbounsiar.kanop.api.repository.ScmRepositoryRepository;
import org.tbounsiar.kanop.config.IssueImportProperties;
import org.tbounsiar.kanop.scm.ForgeIssue;
import org.tbounsiar.kanop.scm.IssuePage;
import org.tbounsiar.kanop.scm.IssueQuery;
import org.tbounsiar.kanop.scm.IssueQuery.IssueFilter;
import org.tbounsiar.kanop.scm.ScmProvider;
import org.tbounsiar.kanop.scm.ScmProviders;
import org.tbounsiar.kanop.scm.ScmSecretCipher;

/**
 * Issues of a linked repository listed from the forge and imported as sandbox stories (IssueImporter, one
 * transaction per issue). Forge calls run outside any transaction. An import is bounded: one at a time per
 * project (on this node), a deadline, and it stops at the first answer saying the forge refuses or cannot
 * be reached, since the next calls would fail the same way. Nothing is written to the forge.
 */
@Service
public class IssueImportService {

    public static final int MAX_ISSUES_PER_IMPORT = 100;
    public static final int MAX_PER_PAGE = 50;
    public static final int DEFAULT_PER_PAGE = 20;
    static final int MAX_PAGE = 10_000;
    // Smaller pages asked when the forge answer is over the cap (bodies come with the list).
    private static final int[] SMALLER_PAGES = {5, 1};
    private static final Set<Code> STOP_CODES = Set.of(Code.SCM_FORGE_ACCESS_DENIED, Code.SCM_FORGE_UNAVAILABLE,
            Code.SCM_BASE_URL_NOT_ALLOWED);

    private final ScmRepositoryRepository repositoryRepository;
    private final IssueImporter importer;
    private final ScmProviders providers;
    private final ScmSecretCipher cipher;
    private final IssueImportProperties properties;
    private final TransactionTemplate readOnly;
    private final Set<Long> running = ConcurrentHashMap.newKeySet();

    public IssueImportService(ScmRepositoryRepository repositoryRepository, IssueImporter importer,
                              ScmProviders providers, ScmSecretCipher cipher, IssueImportProperties properties,
                              PlatformTransactionManager transactions) {
        this.repositoryRepository = repositoryRepository;
        this.importer = importer;
        this.providers = providers;
        this.cipher = cipher;
        this.properties = properties;
        this.readOnly = new TransactionTemplate(transactions);
        this.readOnly.setReadOnly(true);
    }

    private record Target(Long repositoryId, String fullPath, ScmType type, String baseUrl, String credential) {

        @Override
        public String toString() {
            return "Target[" + repositoryId + ", " + fullPath + "]";
        }
    }

    /**
     * state null = open, label null = any, page from 1, perPage null = 20 (at most 50). An answer too large
     * for the cap is asked again with smaller pages; the result says which page and size it holds.
     */
    @PreAuthorize("@security.visible(#projectId) and @security.isPoOrSm(#projectId)")
    public ForgeIssuePageDto list(Long projectId, Long repositoryId, IssueFilter state, String label, Integer page,
                                  Integer perPage) {
        IssueQuery query = query(state, label, page, perPage);
        Target target = readOnly.execute(status -> target(projectId, repositoryId));
        ScmProvider provider = providers.get(target.type());
        IssuePage found = null;
        while (found == null) {
            try {
                found = provider.issues(target.baseUrl(), target.credential(), target.fullPath(), query);
            } catch (ApiRuntimeException exception) {
                query = smaller(query, exception);
            }
        }
        IssuePage result = found;
        Map<Long, ImportedStoryDto> imported = readOnly.execute(status -> importer.imported(repositoryId,
                result.issues().stream().map(ForgeIssue::number).toList()));
        return new ForgeIssuePageDto(result.issues().stream()
                .map(issue -> IssueView.of(issue).toDto(imported.get(issue.number()))).toList(),
                query.page(), query.perPage(), result.hasMore());
    }

    /** One result per distinct number, in the order given; 409 ISSUE_IMPORT_RUNNING while another runs. */
    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    public List<IssueImportResultDto> importIssues(Long projectId, Long repositoryId, ImportIssuesRequest request) {
        List<Long> numbers = numbers(request);
        Target target = readOnly.execute(status -> target(projectId, repositoryId));
        if (!running.add(projectId)) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.ISSUE_IMPORT_RUNNING,
                    "An issue import is already running in this project");
        }
        try {
            return importAll(projectId, target, numbers);
        } finally {
            running.remove(projectId);
        }
    }

    private List<IssueImportResultDto> importAll(Long projectId, Target target, List<Long> numbers) {
        long deadline = System.nanoTime() + properties.deadline().toNanos();
        Map<Long, ImportedStoryDto> already = readOnly.execute(status -> importer.imported(target.repositoryId(), numbers));
        ScmProvider provider = providers.get(target.type());
        List<IssueImportResultDto> results = new ArrayList<>();
        Code stopped = null;
        for (Long number : numbers) {
            ImportedStoryDto story = already.get(number);
            if (story != null) {
                results.add(new IssueImportResultDto(number, Status.SKIPPED, story, null));
            } else if (stopped != null) {
                results.add(failed(number, stopped));
            } else if (System.nanoTime() > deadline) {
                stopped = Code.ISSUE_IMPORT_DEADLINE;
                results.add(failed(number, stopped));
            } else {
                IssueImportResultDto result = importOne(projectId, target, provider, number);
                results.add(result);
                if (result.status() == Status.FAILED && STOP_CODES.contains(Code.valueOf(result.code()))) {
                    stopped = Code.valueOf(result.code());
                }
            }
        }
        return results;
    }

    private IssueImportResultDto importOne(Long projectId, Target target, ScmProvider provider, long number) {
        Optional<ForgeIssue> issue;
        try {
            issue = provider.issue(target.baseUrl(), target.credential(), target.fullPath(), number,
                    properties.issueMaxBytes());
        } catch (ApiRuntimeException exception) {
            if (exception.getCode() == Code.ISSUE_IMPORT_UNSUPPORTED) {
                throw exception;
            }
            return failed(number, exception.getCode());
        }
        return issue.isEmpty() ? failed(number, Code.SCM_FORGE_ISSUE_NOT_FOUND)
                : importer.importIssue(projectId, target.repositoryId(), issue.get());
    }

    private Target target(Long projectId, Long repositoryId) {
        ScmRepository repository = repositoryRepository.findByIdAndProjectId(repositoryId, projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.SCM_REPOSITORY_NOT_FOUND));
        return new Target(repository.getId(), repository.getFullPath(), repository.getConnection().getType(),
                repository.getConnection().getBaseUrl(), cipher.decrypt(repository.getConnection().getApiCredentialEnc()));
    }

    // The same items from a smaller page size: the page that holds the first item asked for.
    private static IssueQuery smaller(IssueQuery query, ApiRuntimeException exception) {
        if (exception.getCode() == Code.SCM_FORGE_RESPONSE_TOO_LARGE) {
            for (int size : SMALLER_PAGES) {
                if (size < query.perPage()) {
                    int first = (query.page() - 1) * query.perPage();
                    return new IssueQuery(query.state(), query.label(), first / size + 1, size, query.maxBytes());
                }
            }
        }
        throw exception;
    }

    private IssueQuery query(IssueFilter state, String label, Integer page, Integer perPage) {
        int pageNumber = page == null ? 1 : page;
        int size = perPage == null ? DEFAULT_PER_PAGE : perPage;
        if (pageNumber < 1 || pageNumber > MAX_PAGE || size < 1 || size > MAX_PER_PAGE) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    "page must be between 1 and " + MAX_PAGE + " and perPage between 1 and " + MAX_PER_PAGE);
        }
        String labelFilter = label == null || label.isBlank() ? null : label.strip();
        if (labelFilter != null && labelFilter.length() > IssueView.MAX_LABEL) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    "label must be at most " + IssueView.MAX_LABEL + " characters");
        }
        return new IssueQuery(state == null ? IssueFilter.OPEN : state, labelFilter, pageNumber, size,
                properties.listMaxBytes());
    }

    private static List<Long> numbers(ImportIssuesRequest request) {
        List<Long> numbers = request == null || request.numbers() == null ? List.of()
                : new ArrayList<>(new LinkedHashSet<>(request.numbers()));
        if (numbers.isEmpty() || numbers.size() > MAX_ISSUES_PER_IMPORT
                || numbers.stream().anyMatch(number -> number == null || number < 1)) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    "numbers must hold 1 to " + MAX_ISSUES_PER_IMPORT + " positive issue numbers");
        }
        return numbers;
    }

    private static IssueImportResultDto failed(long number, Code code) {
        return new IssueImportResultDto(number, Status.FAILED, null, code.name());
    }
}
