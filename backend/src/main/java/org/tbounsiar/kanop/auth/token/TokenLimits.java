// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth.token;

import java.io.Serial;
import java.io.Serializable;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;

/**
 * The limits of the credential behind the current request, on top of its owner's rights. Only personal access
 * tokens carry limits; browser sessions and OAuth tokens act with the full rights of their user.
 *
 * @param projectIds the projects the token may reach, or null for every project its owner can reach
 */
public record TokenLimits(TokenLevel level, Set<Long> projectIds) implements Serializable {

    @Serial
    private static final long serialVersionUID = 1L;

    public static final TokenLimits NONE = new TokenLimits(TokenLevel.WRITE, null);

    public TokenLimits {
        projectIds = projectIds == null ? null : Set.copyOf(projectIds);
    }

    public static TokenLimits current() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        return authentication instanceof KanopBearerAuthenticationToken bearer ? bearer.getLimits() : NONE;
    }

    public boolean canWrite() {
        return level == TokenLevel.WRITE;
    }

    public boolean projectLimited() {
        return projectIds != null;
    }

    public boolean allows(Long projectId) {
        return projectIds == null || (projectId != null && projectIds.contains(projectId));
    }

    /** Refuses a write to a read-only token. */
    public void requireWrite() {
        if (!canWrite()) {
            throw new ApiRuntimeException(HttpStatus.FORBIDDEN, Code.TOKEN_READ_ONLY,
                    "This access token is read-only");
        }
    }

    /** Refuses a token limited to some projects what would reach beyond them: new projects, whole teams. */
    public void requireAllProjects() {
        if (projectLimited()) {
            throw new ApiRuntimeException(HttpStatus.FORBIDDEN, Code.FORBIDDEN,
                    "This access token is limited to some projects");
        }
    }

    // Answered like a project the owner cannot see, so a limited token cannot probe the others.
    public void requireProject(Long projectId) {
        if (!allows(projectId)) {
            throw new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.PROJECT_NOT_FOUND);
        }
    }
}
