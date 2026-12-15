// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config.security;

import org.tbounsiar.kanop.api.model.Comment;

// Edition is reserved to the author, even for administrators: nobody rewrites someone else's words.
public record CommentRights(Long userId, boolean writable, boolean moderator) {

    public boolean canEdit(Comment comment) {
        return writable && isAuthor(comment);
    }

    public boolean canDelete(Comment comment) {
        return moderator || canEdit(comment);
    }

    private boolean isAuthor(Comment comment) {
        return userId != null && comment.getAuthor().getId().equals(userId);
    }
}
