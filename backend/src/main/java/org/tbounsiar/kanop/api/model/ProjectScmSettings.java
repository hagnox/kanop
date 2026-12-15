// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.util.List;
import lombok.Getter;
import lombok.Setter;

/**
 * Reference format, branch options and automatic transition rules of a project; a project without a
 * row uses the defaults (every rule off).
 */
@Entity
@Table(name = "project_scm_settings")
@Getter
@Setter
public class ProjectScmSettings extends BaseEntity {

    public static final String DEFAULT_STORY_PATTERN = "{prefix}-{uid}";
    public static final String DEFAULT_TASK_PATTERN = "{prefix}-T{uid}";
    public static final String DEFAULT_BRANCH_TEMPLATE = "feature/{ref}-{slug}";
    public static final String DEFAULT_RELEASE_TAG_PATTERN = "v{version}";
    public static final List<String> DEFAULT_CLOSING_KEYWORDS = List.of("fixes", "fixed", "closes", "closed",
            "resolves", "corrige", "ferme", "résout");

    @Column(name = "project_id", nullable = false, unique = true)
    private Long projectId;

    @Column(name = "reference_prefix", length = 20)
    private String referencePrefix;

    @Column(name = "story_pattern", nullable = false, length = 50)
    private String storyPattern = DEFAULT_STORY_PATTERN;

    @Column(name = "task_pattern", nullable = false, length = 50)
    private String taskPattern = DEFAULT_TASK_PATTERN;

    // Comma separated, lower case.
    @Column(name = "closing_keywords", nullable = false, length = 1000)
    private String closingKeywords = String.join(",", DEFAULT_CLOSING_KEYWORDS);

    @Column(name = "branch_template", nullable = false, length = 100)
    private String branchTemplate = DEFAULT_BRANCH_TEMPLATE;

    @Column(name = "comment_on_reviews", nullable = false)
    private boolean commentOnReviews;

    @Column(name = "release_tag_pattern", nullable = false, length = 100)
    private String releaseTagPattern = DEFAULT_RELEASE_TAG_PATTERN;

    @Column(name = "start_story_on_branch", nullable = false)
    private boolean startStoryOnBranch;

    @Column(name = "close_tasks_on_merge", nullable = false)
    private boolean closeTasksOnMerge;

    @Column(name = "close_task_on_closing_commit", nullable = false)
    private boolean closeTaskOnClosingCommit;

    @Column(name = "close_story_on_merge", nullable = false)
    private boolean closeStoryOnMerge;
}
