// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.mcp;

import lombok.RequiredArgsConstructor;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.BoardColumnDto;
import org.tbounsiar.kanop.api.dto.BoardColumnRequest;
import org.tbounsiar.kanop.api.dto.KanbanMoveRequest;
import org.tbounsiar.kanop.api.dto.RankRequest;
import org.tbounsiar.kanop.api.model.BoardType;
import org.tbounsiar.kanop.api.model.ColumnCategory;
import org.tbounsiar.kanop.api.service.BoardColumnService;
import org.tbounsiar.kanop.api.service.KanbanService;

@Component
@RequiredArgsConstructor
public class KanbanTools {

    private final ToolSupport support;
    private final BoardColumnService columns;
    private final KanbanService kanban;

    @McpTool(name = "list_board_columns",
            description = "List the columns of the Scrum task board or of the Kanban board of a project, in display order, with their category (TODO, IN_PROGRESS, DONE) and WIP limit.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listBoardColumns(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "SCRUM or KANBAN") BoardType board) {
        return support.call(() -> columns.list(projectId, board));
    }

    @McpTool(name = "create_board_column",
            description = "Add a column to the Scrum task board or to the Kanban board of a project (Scrum Master), at the end of its category. Column names are unique per board (case-insensitive).",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object createBoardColumn(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "SCRUM or KANBAN") BoardType board,
            @McpToolParam(description = "Column name") String name,
            @McpToolParam(description = "TODO, IN_PROGRESS or DONE: the state of the items in the column") ColumnCategory category,
            @McpToolParam(description = "WIP limit, at least 1; omit for none", required = false) Integer wipLimit) {
        return support.call(() -> columns.create(projectId, board,
                support.validated(new BoardColumnRequest(name, category, wipLimit))));
    }

    @McpTool(name = "update_board_column",
            description = "Partially update a board column (Scrum Master): only the given fields change; wipLimit 0 removes the limit. A new category moves the column to the end of that category; the last column of a category cannot change category.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object updateBoardColumn(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the column") Long columnId,
            @McpToolParam(description = "Column name; omit to keep", required = false) String name,
            @McpToolParam(description = "TODO, IN_PROGRESS or DONE; omit to keep", required = false) ColumnCategory category,
            @McpToolParam(description = "WIP limit, at least 1; omit to keep, 0 to remove", required = false) Integer wipLimit) {
        return support.call(() -> {
            BoardColumnDto current = columns.get(projectId, columnId);
            return columns.update(projectId, columnId, support.validated(new BoardColumnRequest(
                    ToolSupport.keep(name, current.name()), ToolSupport.keep(category, current.category()),
                    ToolSupport.zeroClears(wipLimit, current.wipLimit()))));
        });
    }

    @McpTool(name = "move_board_column",
            description = "Move a board column to a 1-based position among the columns of its category (Scrum Master); returns the columns of the board in display order.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object moveBoardColumn(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the column") Long columnId,
            @McpToolParam(description = "Target position in the category, at least 1") Integer position) {
        return support.call(() -> columns.move(projectId, columnId, support.validated(new RankRequest(position)).rank()));
    }

    @McpTool(name = "delete_board_column",
            description = "Destructive: delete a board column (Scrum Master); its items fall back to the first column of the same category. The last column of a category cannot be deleted.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = false, openWorldHint = false))
    public Object deleteBoardColumn(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the column") Long columnId) {
        return support.run(() -> columns.delete(projectId, columnId));
    }

    @McpTool(name = "list_kanban_stories",
            description = "List the stories of the Kanban board (accepted stories outside any sprint) with their Kanban column.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listKanbanStories(@McpToolParam(description = "Numeric id of the project") Long projectId) {
        return support.call(() -> kanban.stories(projectId));
    }

    @McpTool(name = "move_kanban_story",
            description = "Move a story to a Kanban column; the column category sets the story state. Fails when the column WIP limit is reached.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object moveKanbanStory(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the story") Long storyId,
            @McpToolParam(description = "Numeric id of the Kanban column") Long columnId,
            @McpToolParam(description = "1-based position in the column", required = false) Integer rank) {
        return support.call(() -> kanban.move(projectId, storyId,
                support.validated(new KanbanMoveRequest(columnId, rank))));
    }
}
