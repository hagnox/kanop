// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

public enum CommentTargetType {
    STORY,
    TASK,
    FEATURE,
    DOC_PAGE;

    /** URL segments of the items that carry comments and a history. */
    public static final String PATH_SEGMENTS = "stories|tasks|features";

    /** URL segments of every commented item: documentation pages have comments but their own version history. */
    public static final String COMMENT_PATH_SEGMENTS = PATH_SEGMENTS + "|doc-pages";

    public static CommentTargetType ofPath(String segment) {
        return switch (segment) {
            case "stories" -> STORY;
            case "tasks" -> TASK;
            case "doc-pages" -> DOC_PAGE;
            default -> FEATURE;
        };
    }
}
