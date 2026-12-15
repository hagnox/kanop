// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

/** The work items that carry attachments. */
public enum AttachmentTargetType {
    STORY("stories"),
    TASK("tasks"),
    FEATURE("features"),
    RELEASE("releases"),
    SPRINT("sprints");

    /** URL segments of the items that carry attachments. */
    public static final String PATH_SEGMENTS = "stories|tasks|features|releases|sprints";

    private final String pathSegment;

    AttachmentTargetType(String pathSegment) {
        this.pathSegment = pathSegment;
    }

    public String pathSegment() {
        return pathSegment;
    }

    public static AttachmentTargetType ofPath(String segment) {
        for (AttachmentTargetType type : values()) {
            if (type.pathSegment.equals(segment)) {
                return type;
            }
        }
        throw new IllegalArgumentException(segment);
    }
}
