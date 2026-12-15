// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import org.tbounsiar.kanop.api.dto.validation.MaxUtf8Bytes;
import org.tbounsiar.kanop.api.model.AcceptanceTestState;
import org.tbounsiar.kanop.api.model.Actor;
import org.tbounsiar.kanop.api.model.AttachmentTargetType;
import org.tbounsiar.kanop.api.model.BoardColumn;
import org.tbounsiar.kanop.api.model.BoardType;
import org.tbounsiar.kanop.api.model.ColumnCategory;
import org.tbounsiar.kanop.api.model.CommentTargetType;
import org.tbounsiar.kanop.api.model.DocAttachment;
import org.tbounsiar.kanop.api.model.DocAttachmentKind;
import org.tbounsiar.kanop.api.model.DocPage;
import org.tbounsiar.kanop.api.model.FeatureType;
import org.tbounsiar.kanop.api.model.ItemAttachment;
import org.tbounsiar.kanop.api.model.NotesFormat;
import org.tbounsiar.kanop.api.model.NotesTemplate;
import org.tbounsiar.kanop.api.model.NotesTemplateSection;
import org.tbounsiar.kanop.api.model.PlanningPokerType;
import org.tbounsiar.kanop.api.model.ProjectRole;
import org.tbounsiar.kanop.api.model.ProjectType;
import org.tbounsiar.kanop.api.model.StoryState;
import org.tbounsiar.kanop.api.model.StoryTemplate;
import org.tbounsiar.kanop.api.model.StoryType;
import org.tbounsiar.kanop.api.model.TaskState;
import org.tbounsiar.kanop.api.model.TaskType;
import org.tbounsiar.kanop.api.model.Tags;
import org.tbounsiar.kanop.api.model.TeamRole;
import org.tbounsiar.kanop.api.model.TimeboxState;

/**
 * The {@code project.json} of a project export. Every {@code id} is the item's id in the exporting instance and is
 * only a key inside the file: references between items ({@code storyId}, {@code creatorId}...) point at these ids.
 * Users are listed once in {@link #users} and referenced by id; tags are referenced by name. The constraints are those
 * of the REST requests, checked when a document is imported; {@code notesTemplates} and {@code actors} came after
 * the first exports and may be missing.
 */
public record ProjectExportDocument(
        String format,
        int formatVersion,
        String kanopVersion,
        Instant exportedAt,
        String exportedBy,
        @NotNull @Valid ProjectData project,
        @Valid PreferencesData preferences,
        @NotNull @Size(max = MAX_USERS) List<@NotNull @Valid UserData> users,
        @NotNull @Size(max = MAX_ITEMS) List<@NotNull @Valid MemberData> members,
        @NotNull @Size(max = MAX_ITEMS) List<@NotNull @Valid TagData> tags,
        @NotNull @Size(max = MAX_ITEMS) List<@NotNull @Valid BoardColumnData> boardColumns,
        @NotNull @Size(max = MAX_ITEMS) List<@NotNull @Valid StoryTemplateData> storyTemplates,
        @Size(max = MAX_ITEMS) List<@NotNull @Valid NotesTemplateData> notesTemplates,
        @NotNull @Size(max = MAX_ITEMS) List<@NotNull @Valid ReleaseData> releases,
        @NotNull @Size(max = MAX_ITEMS) List<@NotNull @Valid SprintData> sprints,
        @NotNull @Size(max = MAX_ITEMS) List<@NotNull @Valid FeatureData> features,
        @Size(max = MAX_ITEMS) List<@NotNull @Valid ActorData> actors,
        @NotNull @Size(max = MAX_ITEMS) List<@NotNull @Valid StoryData> stories,
        @NotNull @Size(max = MAX_ITEMS) List<@NotNull @Valid TaskData> tasks,
        @NotNull @Size(max = MAX_ITEMS) List<@NotNull @Valid AcceptanceTestData> acceptanceTests,
        @NotNull @Size(max = MAX_ITEMS) List<@NotNull @Valid DocPageData> docPages,
        @NotNull @Size(max = MAX_ITEMS) List<@NotNull @Valid CommentData> comments,
        @NotNull @Size(max = MAX_ITEMS) List<@NotNull @Valid AttachmentData> attachments,
        @NotNull @Size(max = MAX_ITEMS) List<@NotNull @Valid DocAttachmentData> docAttachments) {

    public static final String FORMAT = "kanop-project-export";
    public static final int FORMAT_VERSION = 1;
    /** Most people a document may list; an import maps each one, so the cap bounds the work of a preview. */
    public static final int MAX_USERS = 10_000;
    /** Most rows any other list may hold: an import writes them all in one transaction. */
    public static final int MAX_ITEMS = 100_000;
    private static final String SHA256 = "^[0-9a-f]{64}$";

    public record ProjectData(Long id, String pkey, @NotBlank @Size(max = 200) String name,
                              @Size(max = 5000) String description, @NotNull LocalDate startDate, LocalDate endDate,
                              boolean privateProject, boolean archived,
                              PlanningPokerType planningPoker, ProjectType type, @Size(max = 255) String teamName,
                              @Size(max = 1000) String teamDescription, Long teamOwnerId, Instant createdAt) {
    }

    public record PreferencesData(boolean noEstimation, boolean autoDoneStory, boolean assignOnCreateTask,
                                  boolean assignOnBeginTask, @Min(0) @Max(100) int urgentTaskLimit,
                                  @Min(1) @Max(60) int sprintDurationDays, @Size(max = 64) String timeZone,
                                  boolean displayUrgentTasks, boolean displayRecurrentTasks) {
    }

    /** No password, identity or token. */
    public record UserData(@NotNull Long id, String username, String email, String firstName, String lastName) {
    }

    /** {@code teamRole} for a member of the project's team, {@code projectRole} for a role held on the project. */
    public record MemberData(@NotNull Long userId, TeamRole teamRole, ProjectRole projectRole) {
    }

    /** Tags of the project; items may also carry global tags, which are not listed here. */
    public record TagData(@NotNull Long id, @NotBlank @Size(max = Tags.MAX_LENGTH) String name, @NotNull String color,
                          @Size(max = 500) String description, boolean archived) {
    }

    public record BoardColumnData(@NotNull Long id, @NotNull BoardType board,
                                  @NotBlank @Size(max = BoardColumn.MAX_NAME_LENGTH) String name,
                                  @NotNull ColumnCategory category, int position, @Min(1) Integer wipLimit) {
    }

    public record StoryTemplateData(@NotNull Long id, @NotBlank @Size(max = StoryTemplate.MAX_NAME_LENGTH) String name,
                                    @Size(max = 3000) String description, StoryType storyType,
                                    @Pattern(regexp = Colors.OPTIONAL) String color, int position,
                                    @NotNull @Size(max = StoryTemplate.MAX_TASKS)
                                    List<@NotNull @Valid StoryTemplateTaskData> tasks) {
    }

    public record StoryTemplateTaskData(int position, @NotBlank @Size(max = 100) String name,
                                        @Size(max = 3000) String description,
                                        @DecimalMin("0") @Digits(integer = 6, fraction = 2) BigDecimal estimation,
                                        @Pattern(regexp = Colors.OPTIONAL) String color) {
    }

    /** Sections are nested in their template (no own id); tags are names. */
    public record NotesTemplateData(@NotNull Long id,
                                    @NotBlank @Size(max = NotesTemplate.MAX_NAME_LENGTH) String name,
                                    @NotNull NotesFormat format,
                                    @Size(max = NotesTemplate.MAX_TEXT_LENGTH) String header,
                                    @Size(max = NotesTemplate.MAX_TEXT_LENGTH) String footer, int position,
                                    @NotNull @Size(max = NotesTemplate.MAX_SECTIONS)
                                    List<@NotNull @Valid NotesTemplateSectionData> sections) {
    }

    public record NotesTemplateSectionData(int position,
                                           @Size(max = NotesTemplateSection.MAX_TEXT_LENGTH) String header,
                                           @Size(max = NotesTemplateSection.MAX_TEXT_LENGTH) String footer,
                                           StoryType storyType,
                                           @NotNull @Size(max = NotesTemplateSection.MAX_TAGS)
                                           List<@NotBlank @Size(max = Tags.MAX_LENGTH) String> tags,
                                           @NotNull @Size(max = NotesTemplateSection.MAX_TEXT_LENGTH)
                                           String lineTemplate) {
    }

    public record ReleaseData(@NotNull Long id, @NotBlank @Size(max = 100) String name,
                              @Size(max = 5000) String vision, @NotNull LocalDate startDate,
                              @NotNull LocalDate endDate, @NotNull TimeboxState state, int orderNumber,
                              Instant inProgressAt, Instant doneAt,
                              Instant createdAt) {
    }

    public record SprintData(@NotNull Long id, @NotNull Long releaseId, int orderNumber, @Min(1) int number,
                             @Size(max = 3000) String goal, @NotNull LocalDate startDate, @NotNull LocalDate endDate,
                             @NotNull TimeboxState state, @DecimalMin("0") @Digits(integer = 6, fraction = 2)
                             BigDecimal velocity, @DecimalMin("0") @Digits(integer = 6, fraction = 2)
                             BigDecimal capacity, @DecimalMin("0") @Digits(integer = 6, fraction = 2)
                             BigDecimal initialRemainingTime, @Size(max = 100) String deliveredVersion,
                             @Size(max = 10000) String retrospective, @Size(max = 5000) String doneDefinition,
                             Instant inProgressAt, Instant doneAt, Instant createdAt) {
    }

    public record FeatureData(@NotNull Long id, @Min(1) int uid, @NotBlank @Size(max = 100) String name,
                              @Size(max = 3000) String description, @Size(max = 5000) String notes,
                              @NotNull @Pattern(regexp = Colors.REQUIRED) String color,
                              @Min(0) Integer businessValue, FeatureType type, int rank, Long releaseId,
                              Instant doneAt,
                              @NotNull @Size(max = Tags.MAX_COUNT)
                              List<@NotBlank @Size(max = Tags.MAX_LENGTH) String> tags,
                              Instant createdAt) {
    }

    public record ActorData(@NotNull Long id, @Min(1) int uid, @NotBlank @Size(max = 100) String name,
                            Instant createdAt) {
    }

    public record StoryData(@NotNull Long id, @Min(1) int uid, @NotBlank @Size(max = 100) String name,
                            @Size(max = 3000) String description, @Size(max = 5000) String notes,
                            @NotNull StoryType type, @NotNull StoryState state, int rank,
                            @DecimalMin("0") @Digits(integer = 3, fraction = 2) BigDecimal effort, int businessValue,
                            @Size(max = 255) String origin, @Size(max = 100) String affectVersion,
                            @Pattern(regexp = Colors.OPTIONAL) String color, Long creatorId, Long featureId,
                            Long sprintId, Long dependsOnId, Long kanbanColumnId, int kanbanRank, Long templateId,
                            @NotNull @Size(max = Tags.MAX_COUNT)
                            List<@NotBlank @Size(max = Tags.MAX_LENGTH) String> tags,
                            @NotNull List<@NotNull Long> followerIds,
                            @Size(max = Actor.MAX_PER_STORY) List<@NotNull Long> actorIds,
                            Instant suggestedAt, Instant acceptedAt, Instant estimatedAt, Instant plannedAt,
                            Instant inProgressAt, Instant doneAt, Instant createdAt) {
    }

    public record TaskData(@NotNull Long id, @Min(1) int uid, Long storyId, Long sprintId, @NotNull TaskType type,
                           @NotNull TaskState state, int rank, @NotBlank @Size(max = 100) String name,
                           @Size(max = 3000) String description, @Size(max = 5000) String notes,
                           @DecimalMin("0") @Digits(integer = 6, fraction = 2) BigDecimal estimation,
                           @DecimalMin("0") @Digits(integer = 6, fraction = 2) BigDecimal initialEstimation,
                           @DecimalMin("0") @Digits(integer = 6, fraction = 2) BigDecimal spent, boolean blocked,
                           @Pattern(regexp = Colors.OPTIONAL) String color, Long responsibleId, Long creatorId,
                           Long boardColumnId,
                           @NotNull @Size(max = Tags.MAX_COUNT)
                           List<@NotBlank @Size(max = Tags.MAX_LENGTH) String> tags,
                           Instant inProgressAt, Instant doneAt, Instant createdAt) {
    }

    public record AcceptanceTestData(@NotNull Long id, @Min(1) int uid, @NotNull Long storyId,
                                     @NotBlank @Size(max = 255) String name, @Size(max = 1000) String description,
                                     @NotNull AcceptanceTestState state, int rank, Long creatorId, Instant createdAt) {
    }

    public record DocPageData(@NotNull Long id, @Min(1) int uid, Long parentId, int rank,
                              @NotBlank @Size(max = DocPage.MAX_TITLE_LENGTH)
                              @MaxUtf8Bytes(4 * DocPage.MAX_TITLE_LENGTH) String title,
                              @NotNull @MaxUtf8Bytes(DocPage.MAX_BODY_BYTES) String body,
                              Long createdById, Long updatedById, Instant createdAt, Instant updatedAt) {
    }

    /** {@code targetType} STORY, TASK, FEATURE or DOC_PAGE. */
    public record CommentData(@NotNull Long id, @NotNull CommentTargetType targetType, @NotNull Long targetId,
                              Long authorId, @NotBlank @Size(max = 5000) String body,
                              Instant createdAt, Instant editedAt) {
    }

    /** {@code file} is the path of the bytes inside the zip. */
    public record AttachmentData(@NotNull Long id, @NotNull AttachmentTargetType targetType, @NotNull Long targetId,
                                 @NotBlank @Size(max = ItemAttachment.MAX_NAME_LENGTH) String name,
                                 String contentType, int size, @NotNull @Pattern(regexp = SHA256) String sha256,
                                 Long createdById, Instant createdAt, @NotNull String file) {
    }

    public record DocAttachmentData(@NotNull Long id, @NotNull Long pageId, @NotNull DocAttachmentKind kind,
                                    @NotBlank @Size(max = DocAttachment.MAX_NAME_LENGTH) String name,
                                    String contentType, int size, @NotNull @Pattern(regexp = SHA256) String sha256,
                                    Long createdById, Instant createdAt, @NotNull String file) {
    }
}
