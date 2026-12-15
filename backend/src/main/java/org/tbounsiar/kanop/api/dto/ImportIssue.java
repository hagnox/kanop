// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

/**
 * The errors and warnings of an import preview. Each has an English text built from its template, where
 * {@code {name}} is a parameter of the message; the web client shows its own translation of the code with the same
 * parameters.
 */
public enum ImportIssue {

    INVALID_VALUE("{path}: {rule}"),
    DUPLICATE("{path}: the same {field} appears twice"),
    PROJECT_ROLE("{path}: must be PRODUCT_OWNER or STAKEHOLDER"),
    TAG_COLOR("{path}: must be one of {colors}"),
    RELEASES_IN_PROGRESS("releases: at most one release may be in progress"),
    SPRINTS_IN_PROGRESS("sprints: at most one sprint may be in progress"),
    YEAR_RANGE("{path}: must be between the years {first} and {last}"),
    TIME_ZONE("{path}: unknown time zone {zone}"),
    END_BEFORE_START("{path}: must not be before the start date"),
    ITEM_ATTACHMENT_COUNT("attachments: the {target} {targetId} has {count} attachments, at most {max}"),
    PAGE_ATTACHMENT_COUNT("docAttachments: the page {pageId} has {count} files, at most {max}"),
    ATTACHMENT_SIZE("{path}: must be between 1 byte and {max}"),
    ATTACHMENTS_TOO_HEAVY("attachments: the files weigh more than the {max} a project may hold"),
    SUGGESTED_IN_SPRINT("{path}: a suggested story cannot be planned in a sprint"),
    TASK_SPRINT("{path}: an unfinished task of a story must be in the sprint of its story"),
    STORY_COLUMN("{path}: a story can only be in a column of the Kanban board"),
    TASK_COLUMN("{path}: a task can only be in a column of the task board"),
    DOC_PAGE_COUNT("docPages: the project has {count} pages, at most {max}"),
    MORE_ERRORS("... and {count} more"),

    UNEXPECTED_FILES("{count} files of the archive are not part of a Kanop export and are ignored"),
    ARCHIVED("The project was archived: it is imported as an open project"),
    TAGS_DEFAULT_COLOR("Tags not described in the file are created with the default colour: {tags}"),
    NO_HISTORY("The activity history and the burndown history of past sprints are not part of the export"),
    ICESCRUM_HOOKS("Not imported: the webhooks"),
    ICESCRUM_APPS("Not imported: the project apps"),
    ICESCRUM_NOTES_TEMPLATES("Not imported: the release notes templates"),
    ICESCRUM_TEAMS("{count} other team(s) of the file are not imported: the project gets the first one"),
    ICESCRUM_LINK_ATTACHMENTS("Not imported or changed: {count} link attachments"),
    ICESCRUM_PROJECT_ATTACHMENTS("Not imported or changed: {count} project attachments"),
    ICESCRUM_DUPLICATE_IDS("Not imported or changed: {count} {list} sharing an id with another one (given their own)"),
    ICESCRUM_VALUES_CUT("Not imported or changed: {count} values cut to Kanop's limits ({label})"),
    ICESCRUM_POKER_SCALE("Not imported or changed: {count} custom planning poker scale"),
    ICESCRUM_TIME_ZONE("Not imported or changed: {count} unknown time zone {zone} (dates read in UTC)"),
    ICESCRUM_DEPENDENCIES("Not imported or changed: {count} dependencies on stories not in the file"),
    ICESCRUM_ACTOR_LINKS("Not imported or changed: {count} links to unknown actors"),
    ICESCRUM_OUTSIDE_SPRINT("Not imported or changed: {count} stories planned, in progress or done outside a"
            + " sprint (imported as estimated)"),
    ICESCRUM_FROZEN("Not imported or changed: {count} frozen stories (imported as suggested)"),
    ICESCRUM_IN_REVIEW("Not imported or changed: {count} stories in review (imported as in progress)"),
    ICESCRUM_TASK_SPRINT("Not imported or changed: {count} unfinished tasks moved to the sprint of their story"),
    ICESCRUM_ORPHAN_TASKS("Not imported or changed: {count} tasks with neither story nor sprint"),
    ICESCRUM_COMMENTS("Not imported or changed: {count} comments"),
    ICESCRUM_FILES_NOT_IN_XML("Not imported or changed: {count} files (only the zip export holds them)"),
    ICESCRUM_FILES_MISSING("Not imported or changed: {count} files missing from the archive"),
    ICESCRUM_FILES_TOO_LARGE("Not imported or changed: {count} files larger than {max}"),
    ICESCRUM_FILES_EMPTY("Not imported or changed: {count} empty files"),
    ICESCRUM_NUMBERS("Not imported or changed: {count} unreadable numbers"),
    ICESCRUM_DATES("Not imported or changed: {count} unreadable dates"),
    ICESCRUM_TEXTILE("Texts written in Textile are kept as they are: they are not converted to Markdown"),
    ICESCRUM_HISTORY("The activity history and the burndown snapshots of iceScrum are not imported"),
    ICESCRUM_PRIVATE_DATA("Passwords, account settings, user preferences and widgets of the file are never imported");

    private final String template;

    ImportIssue(String template) {
        this.template = template;
    }

    public String template() {
        return template;
    }
}
