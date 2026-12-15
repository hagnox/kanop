// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.tbounsiar.kanop.api.dto.ImportIssue;
import org.tbounsiar.kanop.api.dto.ImportMessage;
import org.tbounsiar.kanop.api.dto.ProjectDto;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.AttachmentData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.DocAttachmentData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.MemberData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.UserData;
import org.tbounsiar.kanop.api.dto.ProjectImportPreview;
import org.tbounsiar.kanop.api.dto.ProjectImportPreview.Counts;
import org.tbounsiar.kanop.api.dto.ProjectImportPreview.FileUser;
import org.tbounsiar.kanop.api.dto.ProjectImportPreview.ProjectProposal;
import org.tbounsiar.kanop.api.dto.ProjectImportPreview.Source;
import org.tbounsiar.kanop.api.dto.ProjectImportRequest;
import org.tbounsiar.kanop.api.dto.ProjectImportRequest.UserMapping;
import org.tbounsiar.kanop.api.dto.UserSummaryDto;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.AuditAction;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.ProjectRole;
import org.tbounsiar.kanop.api.model.Tag;
import org.tbounsiar.kanop.api.model.Team;
import org.tbounsiar.kanop.api.model.TeamRole;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.TagRepository;
import org.tbounsiar.kanop.api.repository.TeamRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.api.service.ImportFileStore.StoredImport;
import org.tbounsiar.kanop.api.service.ProjectImportReader.ImportedFile;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.auth.KanopPrincipal;
import org.tbounsiar.kanop.auth.token.TokenLimits;

/**
 * Import of a project from a Kanop export, in two steps with nothing parsed kept in between: the upload answers a
 * preview (what would be created, the people of the file, errors and warnings) and keeps the file for its owner;
 * the creation reads the file again with the importer's answers and creates the project in one transaction. The
 * importer owns the new project whatever the file says.
 */
@Service
@RequiredArgsConstructor
public class ProjectImportService {

    private static final int ERRORS_IN_MESSAGE = 10;

    private final ImportFileStore store;
    private final ProjectImportReader reader;
    private final ProjectImportValidator validator;
    private final ProjectImportWriter writer;
    private final UserRepository userRepository;
    private final TeamRepository teamRepository;
    private final TagRepository tagRepository;
    private final TeamMemberships teamMemberships;
    private final ProjectService projectService;
    private final AuditTrail auditTrail;
    private final AttachmentQuota attachmentQuota;

    /** Keeps the file for {@link #create} and answers its preview; a file that cannot be read is not kept. */
    @PreAuthorize("isAuthenticated()")
    public ProjectImportPreview upload(InputStream content) {
        TokenLimits.current().requireAllProjects();
        StoredImport stored = store.save(content, CurrentUser.id());
        try {
            return preview(stored.id(), read(stored));
        } catch (RuntimeException exception) {
            store.delete(stored.id(), stored.ownerId());
            throw exception;
        }
    }

    /** The preview of a file that is not kept. */
    @PreAuthorize("isAuthenticated()")
    public ProjectImportPreview dryRun(InputStream content) {
        TokenLimits.current().requireAllProjects();
        StoredImport stored = store.save(content, CurrentUser.id());
        try {
            return preview(null, read(stored));
        } finally {
            store.delete(stored.id(), stored.ownerId());
        }
    }

    /**
     * Creates the project. Same rights as creating a project: with {@code teamId}, the caller owns that team.
     * The file is dropped once the project is committed; after a refusal it stays, so the importer can answer again.
     */
    @PreAuthorize("isAuthenticated() and (#request.teamId() == null"
            + " or (@teamSecurity.visible(#request.teamId()) and @teamSecurity.isOwner(#request.teamId())))")
    @Transactional
    public ProjectDto create(UUID importId, ProjectImportRequest request) {
        TokenLimits.current().requireAllProjects();
        projectService.requireCreationAllowed();
        Long me = CurrentUser.id();
        StoredImport stored = store.get(importId, me);
        ImportedFile file = read(stored);
        ProjectExportDocument document = file.document();
        List<ImportMessage> errors = validator.errors(document);
        if (!errors.isEmpty()) {
            throw ProjectImportWriter.invalid(summary(errors));
        }
        if (projectService.keyTaken(request.pkey())) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.PROJECT_KEY_TAKEN);
        }
        Map<Long, User> users = users(document, request.users());
        User importer = userRepository.getReferenceById(me);
        requireUserRoom(document, importer);
        Team team = request.teamId() == null
                ? teamMemberships.create(teamMemberships.uniqueName(teamName(document, request), request.pkey()),
                document.project().teamDescription(), importer)
                : teamRepository.findById(request.teamId()).orElseThrow();
        Project project;
        try (ImportFiles files = reader.files(stored.file())) {
            project = writer.write(new ProjectImportWriter.Plan(document, files, request.pkey(), request.name(),
                    team, importer, users));
        }
        auditTrail.record(AuditAction.PROJECT_IMPORTED, AuditTarget.project(project),
                source(file) + ": " + document.stories().size() + " stories, "
                        + document.attachments().size() + " attachments, " + document.docAttachments().size()
                        + " documentation files");
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                discard(stored);
            }
        });
        return projectService.get(project.getId());
    }

    @PreAuthorize("isAuthenticated()")
    public void cancel(UUID importId) {
        store.delete(importId, CurrentUser.id());
    }

    private static String source(ImportedFile file) {
        return file.source() == Source.KANOP
                ? "Kanop export format " + file.document().formatVersion()
                : "iceScrum export " + file.sourceVersion();
    }

    private ImportedFile read(StoredImport stored) {
        return reader.read(stored.file());
    }

    private void discard(StoredImport stored) {
        try {
            store.delete(stored.id(), stored.ownerId());
        } catch (ApiRuntimeException expired) {
            // Already gone: expired while the project was created.
        }
    }

    private ProjectImportPreview preview(UUID importId, ImportedFile file) {
        ProjectExportDocument document = file.document();
        List<ImportMessage> errors = validator.errors(document);
        ProjectExportDocument.ProjectData project = document.project();
        String pkey = project == null ? null : project.pkey();
        return new ProjectImportPreview(importId, file.source(), file.sourceVersion(),
                project == null ? null : new ProjectProposal(pkey, project.name(), project.type(),
                        project.privateProject(), project.teamName()),
                pkey != null && projectService.keyTaken(pkey),
                counts(document),
                errors.isEmpty() ? fileUsers(document) : List.of(),
                errors.isEmpty() ? warnings(file) : List.of(),
                errors);
    }

    private static Counts counts(ProjectExportDocument document) {
        return new Counts(size(document.releases()), size(document.sprints()), size(document.features()),
                size(document.actors()), size(document.stories()), size(document.tasks()),
                size(document.acceptanceTests()), size(document.docPages()), size(document.comments()),
                size(document.attachments()) + size(document.docAttachments()));
    }

    private static int size(List<?> items) {
        return items == null ? 0 : items.size();
    }

    private List<FileUser> fileUsers(ProjectExportDocument document) {
        KanopPrincipal principal = CurrentUser.get().orElseThrow();
        Map<Long, List<MemberData>> roles = document.members().stream()
                .collect(Collectors.groupingBy(MemberData::userId));
        List<FileUser> users = new ArrayList<>();
        for (UserData user : document.users()) {
            List<MemberData> rows = roles.getOrDefault(user.id(), List.of());
            TeamRole teamRole = rows.stream().map(MemberData::teamRole).filter(role -> role != null).findFirst()
                    .orElse(null);
            List<ProjectRole> projectRoles = rows.stream().map(MemberData::projectRole).filter(role -> role != null)
                    .distinct().toList();
            users.add(new FileUser(user.id(), user.username(), user.firstName(), user.lastName(), user.email(),
                    teamRole, projectRoles, proposal(user.email(), principal)));
        }
        return users;
    }

    // Only someone the importer could already find among the people they work with is proposed: the preview
    // must not tell whether an email has an account elsewhere on this instance.
    private UserSummaryDto proposal(String email, KanopPrincipal principal) {
        if (email == null || email.isBlank()) {
            return null;
        }
        return userRepository.findByEmail(email.trim().toLowerCase(Locale.ROOT))
                .filter(User::isActive)
                .filter(user -> principal.admin() || user.getId().equals(principal.id())
                        || userRepository.sharesWork(user.getId(), principal.id()))
                .map(UserSummaryDto::of)
                .orElse(null);
    }

    private List<ImportMessage> warnings(ImportedFile file) {
        ProjectExportDocument document = file.document();
        List<ImportMessage> warnings = new ArrayList<>(file.warnings());
        if (document.project().archived()) {
            warnings.add(ImportMessage.of(ImportIssue.ARCHIVED));
        }
        Set<String> unlisted = unlistedTags(document);
        if (!unlisted.isEmpty()) {
            warnings.add(ImportMessage.of(ImportIssue.TAGS_DEFAULT_COLOR, "tags", String.join(", ", unlisted)));
        }
        if (file.source() == Source.KANOP) {
            warnings.add(ImportMessage.of(ImportIssue.NO_HISTORY));
        }
        return warnings;
    }

    private Set<String> unlistedTags(ProjectExportDocument document) {
        Set<String> listed = document.tags().stream().map(tag -> Tag.key(tag.name())).collect(Collectors.toSet());
        Map<String, String> names = new HashMap<>();
        document.features().forEach(feature -> feature.tags().forEach(name -> names.putIfAbsent(Tag.key(name), name)));
        document.stories().forEach(story -> story.tags().forEach(name -> names.putIfAbsent(Tag.key(name), name)));
        document.tasks().forEach(task -> task.tags().forEach(name -> names.putIfAbsent(Tag.key(name), name)));
        names.keySet().removeAll(listed);
        if (names.isEmpty()) {
            return Set.of();
        }
        tagRepository.findGlobalByKeys(names.keySet()).forEach(tag -> names.remove(tag.getNameKey()));
        return new LinkedHashSet<>(names.values().stream().sorted().toList());
    }

    // Every imported file counts against the importer (ProjectImportWriter), never against the people it is
    // mapped to: otherwise anyone could fill someone else's storage by importing an archive in their name.
    private void requireUserRoom(ProjectExportDocument document, User importer) {
        long bytes = document.attachments().stream().mapToLong(AttachmentData::size).sum()
                + document.docAttachments().stream().mapToLong(DocAttachmentData::size).sum();
        attachmentQuota.requireUserRoom(attachmentQuota.chargedTo(importer.getId()), bytes,
                Code.ATTACHMENT_QUOTA_EXCEEDED);
    }

    private Map<Long, User> users(ProjectExportDocument document, List<UserMapping> mappings) {
        Set<Long> fileUsers = document.users().stream().map(UserData::id).collect(Collectors.toSet());
        Map<Long, User> users = new HashMap<>();
        Set<Long> answered = new HashSet<>();
        for (UserMapping mapping : mappings == null ? List.<UserMapping>of() : mappings) {
            if (!fileUsers.contains(mapping.fileUserId())) {
                throw ProjectImportWriter.invalid("users: " + mapping.fileUserId() + " is not a person of the file");
            }
            if (!answered.add(mapping.fileUserId())) {
                throw ProjectImportWriter.invalid("users: " + mapping.fileUserId() + " is answered twice");
            }
            if (mapping.userId() != null) {
                users.put(mapping.fileUserId(), userRepository.findById(mapping.userId())
                        .filter(User::isActive)
                        .orElseThrow(() -> ProjectImportWriter.invalid("users: no active user with the id "
                                + mapping.userId())));
            }
        }
        return users;
    }

    private static String teamName(ProjectExportDocument document, ProjectImportRequest request) {
        String name = document.project().teamName();
        return name == null || name.isBlank() ? request.name() : name;
    }

    private static String summary(List<ImportMessage> errors) {
        String shown = errors.subList(0, Math.min(ERRORS_IN_MESSAGE, errors.size())).stream()
                .map(ImportMessage::text).collect(Collectors.joining("; "));
        return errors.size() > ERRORS_IN_MESSAGE
                ? shown + "; and " + (errors.size() - ERRORS_IN_MESSAGE) + " more"
                : shown;
    }
}
