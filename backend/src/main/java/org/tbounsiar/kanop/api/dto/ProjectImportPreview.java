// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.util.List;
import java.util.UUID;
import org.tbounsiar.kanop.api.model.ProjectRole;
import org.tbounsiar.kanop.api.model.ProjectType;
import org.tbounsiar.kanop.api.model.TeamRole;

/**
 * What an uploaded file would create. {@code importId} is null for a dry run, which keeps no file. {@code errors}
 * lists the values that do not fit (the project cannot be created until the file is fixed); {@code warnings} what
 * will not be imported as it is.
 */
public record ProjectImportPreview(UUID importId, Source source, String sourceVersion, ProjectProposal project,
                                   boolean keyTaken, Counts counts, List<FileUser> users,
                                   List<ImportMessage> warnings, List<ImportMessage> errors) {

    public enum Source {
        KANOP, ICESCRUM
    }

    public record ProjectProposal(String pkey, String name, ProjectType type, boolean privateProject,
                                  String teamName) {
    }

    public record Counts(int releases, int sprints, int features, int actors, int stories, int tasks,
                         int acceptanceTests, int docPages, int comments, int attachments) {
    }

    /**
     * A person of the file. {@code proposedUser}: the Kanop user with the same email, when the importer may see them;
     * nobody is mapped until the importer confirms it.
     */
    public record FileUser(Long fileUserId, String username, String firstName, String lastName, String email,
                           TeamRole teamRole, List<ProjectRole> projectRoles, UserSummaryDto proposedUser) {
    }
}
