// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.mcp;

import java.math.BigDecimal;
import java.util.List;
import org.tbounsiar.kanop.api.dto.RankRequest;
import org.tbounsiar.kanop.api.dto.TaskBlockedRequest;
import org.tbounsiar.kanop.api.dto.TaskDto;
import org.tbounsiar.kanop.api.dto.TaskEstimationRequest;
import org.tbounsiar.kanop.api.dto.TaskRequest;
import org.tbounsiar.kanop.api.dto.TaskStateRequest;
import org.tbounsiar.kanop.api.dto.TaskStoryRequest;
import org.tbounsiar.kanop.api.model.TaskState;
import org.tbounsiar.kanop.api.model.TaskType;
import org.tbounsiar.kanop.api.service.MyTaskService;
import org.tbounsiar.kanop.api.service.TaskConversionService;
import org.tbounsiar.kanop.api.service.TaskService;
import lombok.RequiredArgsConstructor;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class TaskTools {

    private final ToolSupport support;
    private final TaskService tasks;
    private final TaskConversionService conversions;
    private final MyTaskService myTasks;

    @McpTool(name = "list_sprint_tasks", description = "List the tasks of a sprint, including its urgent and recurrent tasks.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listSprintTasks(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the sprint") Long sprintId) {
        return support.call(() -> tasks.listBySprint(projectId, sprintId));
    }

    @McpTool(name = "list_story_tasks", description = "List the tasks of a story.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listStoryTasks(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the story") Long storyId) {
        return support.call(() -> tasks.listByStory(projectId, storyId));
    }

    @McpTool(name = "get_task", description = "Get one task by id.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getTask(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the task") Long taskId) {
        return support.call(() -> tasks.get(projectId, taskId));
    }

    @McpTool(name = "create_task", description = "Create a task on a story, or a sprint task when only a sprint is given. Provide exactly one of storyId and sprintId.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object createTask(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Story that owns the task", required = false) Long storyId,
            @McpToolParam(description = "Sprint that owns the task (urgent or recurrent task)", required = false) Long sprintId,
            @McpToolParam(description = "Task name, up to 100 characters") String name,
            @McpToolParam(description = "Description", required = false) String description,
            @McpToolParam(description = "Notes", required = false) String notes,
            @McpToolParam(description = "Remaining time, 0 or more", required = false) BigDecimal estimation,
            @McpToolParam(description = "Color as #rrggbb", required = false) String color,
            @McpToolParam(description = "Task type", required = false) TaskType type,
            @McpToolParam(description = "Tag names from the catalogue (list_tags), up to 20; omit to keep the current tags", required = false) List<String> tags) {
        return support.call(() -> support.requireExactlyOne(storyId, sprintId) ? tasks.createForStory(projectId, storyId, support.validated(new TaskRequest(name, description, notes, estimation, color, type, tags))) : tasks.createForSprint(projectId, sprintId, support.validated(new TaskRequest(name, description, notes, estimation, color, type, tags))));
    }

    @McpTool(name = "copy_recurrent_tasks",
            description = "Copy the recurrent tasks of the previous sprint into a sprint as new to-do tasks.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object copyRecurrentTasks(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the sprint receiving the copies") Long sprintId) {
        return support.call(() -> tasks.copyRecurrent(projectId, sprintId));
    }

    @McpTool(name = "copy_task", description = "Copy a task as a new to-do task at the end of the same story or sprint lane, with its name, description, notes, colour, tags and responsible (the creator instead when the project gives new tasks to their creator); no estimation. Refused once the sprint is done (SPRINT_DONE) or the story is done (STORY_DONE).",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object copyTask(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the task to copy") Long taskId) {
        return support.call(() -> tasks.copy(projectId, taskId));
    }

    @McpTool(name = "turn_task_into_story", description = "Destructive: turn a task into a sandbox story and delete the task. The story takes its name (suffixed _2, _3... when taken), description, notes and tags, and its comments and attachments. Only who may delete the task (Product Owner, Scrum Master, its responsible or creator); refused for a done task (INVALID_TASK_STATE) or once the sprint is done (SPRINT_DONE). Returns the story.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = false, openWorldHint = false))
    public Object turnTaskIntoStory(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the task") Long taskId) {
        return support.call(() -> conversions.turnIntoStory(projectId, taskId));
    }

    @McpTool(name = "list_my_tasks", description = "List the to-do and in-progress tasks of the current user across projects, grouped by project: those in a sprint not done yet, and those of Kanban projects. In-progress tasks come first.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listMyTasks() {
        return support.call(myTasks::listMine);
    }

    @McpTool(name = "get_my_daily_tasks", description = "For a daily meeting: the current user's tasks of the sprint in progress of a Scrum project, as in progress (not blocked), blocked, done in the last days, and to do (not blocked). Without a sprint in progress the lists are empty.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getMyDailyTasks(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "How many days back the done tasks go, 1 to 30; 1 when omitted", required = false) Integer days) {
        return support.call(() -> myTasks.daily(projectId, days == null ? 1 : days));
    }

    @McpTool(name = "update_task", description = "Partially update a task (name, description, notes, color, type, estimation): only the given fields change. An empty string clears a text field or the color; an estimation of 0 clears the remaining time.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object updateTask(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the task") Long taskId,
            @McpToolParam(description = "Task name, up to 100 characters; omit to keep", required = false) String name,
            @McpToolParam(description = "Description; omit to keep, empty string to clear", required = false) String description,
            @McpToolParam(description = "Notes; omit to keep, empty string to clear", required = false) String notes,
            @McpToolParam(description = "Remaining time, 0 or more; omit to keep, 0 to clear", required = false) BigDecimal estimation,
            @McpToolParam(description = "Color as #rrggbb; omit to keep, empty string to clear", required = false) String color,
            @McpToolParam(description = "Task type; omit to keep", required = false) TaskType type,
            @McpToolParam(description = "Tag names from the catalogue (list_tags), up to 20; omit to keep the current tags", required = false) List<String> tags) {
        return support.call(() -> {
            TaskDto current = tasks.get(projectId, taskId);
            return tasks.update(projectId, taskId, support.validated(new TaskRequest(
                    ToolSupport.keep(name, current.name()), ToolSupport.text(description, current.description()),
                    ToolSupport.text(notes, current.notes()), ToolSupport.keep(estimation, current.estimation()),
                    ToolSupport.text(color, current.color()), ToolSupport.keep(type, current.type()), tags)));
        });
    }

    @McpTool(name = "update_task_state", description = "Move a task on the task board of a Scrum sprint: to a state (TODO, IN_PROGRESS, DONE), optionally at a rank in the column, optionally into a custom column of the board (columnId, see list_board_columns with board SCRUM; its category must match the state), and optionally into another row. Give storyId to move it into that story's row (the story must be an open story of the same sprint) or targetType URGENT or RECURRENT to move it into that lane (the task leaves its story); give at most one of them. The rank applies in the target row.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object updateTaskState(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the task") Long taskId,
            @McpToolParam(description = "Target state") TaskState state,
            @McpToolParam(description = "Position in the column, at least 1", required = false) Integer rank,
            @McpToolParam(description = "Numeric id of the story whose row receives the task; omit to keep the current row", required = false) Long storyId,
            @McpToolParam(description = "URGENT or RECURRENT to move the task into that lane of the sprint; omit to keep the current row", required = false) TaskType targetType,
            @McpToolParam(description = "Numeric id of a Scrum board column; omit for the first column of the state's category", required = false) Long columnId) {
        return support.call(() -> {
            TaskStateRequest request = support.validated(new TaskStateRequest(state, rank, columnId, storyId, targetType));
            return tasks.setState(projectId, taskId, request.state(), request.rank(), request.columnId(), request.storyId(), request.type());
        });
    }

    @McpTool(name = "move_task", description = "Move an unfinished task under another open story of the same project, in any sprint or not planned yet. The task keeps its notes, remaining time and history, follows the story's sprint and goes to the end of the story's tasks; it keeps its state only under a story of the sprint in progress, or of the Kanban board in a Kanban project, and is back to TODO otherwise. To move a task between rows of the running sprint's task board, use update_task_state.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object moveTask(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the task") Long taskId,
            @McpToolParam(description = "Numeric id of the story that receives the task") Long storyId) {
        return support.call(() -> tasks.moveToStory(projectId, taskId, support.validated(new TaskStoryRequest(storyId)).storyId()));
    }

    @McpTool(name = "update_task_estimation", description = "Set the remaining time of a task.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object updateTaskEstimation(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the task") Long taskId,
            @McpToolParam(description = "Remaining time, 0 or more") BigDecimal estimation) {
        return support.call(() -> tasks.setEstimation(projectId, taskId, support.validated(new TaskEstimationRequest(estimation)).estimation()));
    }

    @McpTool(name = "rank_task", description = "Move a task to a rank (1 is the top) among the tasks of its row and state; returns the tasks of that cell in their new order. Refused once the sprint is done.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object rankTask(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the task") Long taskId,
            @McpToolParam(description = "Target rank, at least 1") Integer rank) {
        return support.call(() -> tasks.rank(projectId, taskId, support.validated(new RankRequest(rank)).rank()));
    }

    @McpTool(name = "set_task_blocked", description = "Flag a task as blocked, or clear the flag. Refused once the sprint is done.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object setTaskBlocked(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the task") Long taskId,
            @McpToolParam(description = "true to flag the task as blocked, false to clear the flag") Boolean blocked) {
        return support.call(() -> tasks.setBlocked(projectId, taskId, support.validated(new TaskBlockedRequest(blocked)).blocked()));
    }

    @McpTool(name = "take_task", description = "Assign a free task to the current user. A task held by another member is refused (TASK_HELD): it must be released first.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object takeTask(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the task") Long taskId) {
        return support.call(() -> tasks.take(projectId, taskId));
    }

    @McpTool(name = "release_task", description = "Unassign a task from its current responsible: the responsible, a Product Owner, a Scrum Master or an administrator.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object releaseTask(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the task") Long taskId) {
        return support.call(() -> tasks.release(projectId, taskId));
    }

    @McpTool(name = "delete_task", description = "Destructive: delete a task.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = false, openWorldHint = false))
    public Object deleteTask(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the task") Long taskId) {
        return support.run(() -> tasks.delete(projectId, taskId));
    }
}
