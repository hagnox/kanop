// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.BoardColumnDto;
import org.tbounsiar.kanop.api.dto.BoardColumnRequest;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.BoardColumn;
import org.tbounsiar.kanop.api.model.BoardType;
import org.tbounsiar.kanop.api.model.ColumnCategory;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.repository.BoardColumnRepository;
import org.tbounsiar.kanop.api.repository.ProjectRepository;

/**
 * Per-project columns of the Scrum task board and the Kanban board. Columns are always shown grouped
 * by category (to do, in progress, done) and every category keeps at least one column, so any item
 * can always be placed and the workflow still reads left to right.
 */
@Service
@RequiredArgsConstructor
public class BoardColumnService {

    private static final Map<ColumnCategory, String> DEFAULT_NAMES = Map.of(
            ColumnCategory.TODO, "To do",
            ColumnCategory.IN_PROGRESS, "In progress",
            ColumnCategory.DONE, "Done");

    private static final Comparator<BoardColumn> DISPLAY_ORDER = Comparator
            .comparing(BoardColumn::getCategory)
            .thenComparingInt(BoardColumn::getPosition)
            .thenComparing(BoardColumn::getId, Comparator.nullsLast(Comparator.naturalOrder()));

    private final BoardColumnRepository columnRepository;
    private final PlanningSupport planning;
    private final ProjectRepository projectRepository;

    // Writes on first read: projects created before columns existed get their default columns lazily.
    @PreAuthorize("@security.visible(#projectId)")
    @Transactional
    public List<BoardColumnDto> list(Long projectId, BoardType board) {
        return ordered(projectId, board).stream().map(BoardColumnDto::of).toList();
    }

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public BoardColumnDto get(Long projectId, Long id) {
        return BoardColumnDto.of(find(projectId, id));
    }

    @PreAuthorize("@security.visible(#projectId) and @security.smWritable(#projectId)")
    @Transactional
    public BoardColumnDto create(Long projectId, BoardType board, BoardColumnRequest request) {
        Project project = planning.lockProject(projectId);
        List<BoardColumn> columns = ordered(projectId, board);
        requireUniqueName(columns, request.name(), null);
        BoardColumn column = new BoardColumn();
        column.setProject(project);
        column.setBoard(board);
        column.setName(request.name().strip());
        column.setCategory(request.category());
        column.setWipLimit(request.wipLimit());
        column.setPosition(Integer.MAX_VALUE);
        columns.add(column);
        renumber(columns);
        columnRepository.save(column);
        return BoardColumnDto.of(column);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.smWritable(#projectId)")
    @Transactional
    public BoardColumnDto update(Long projectId, Long id, BoardColumnRequest request) {
        planning.lockProject(projectId);
        BoardColumn column = find(projectId, id);
        List<BoardColumn> columns = ordered(projectId, column.getBoard());
        requireUniqueName(columns, request.name(), id);
        if (column.getCategory() != request.category()) {
            requireNotLastOfCategory(columns, column);
            column.setCategory(request.category());
            column.setPosition(Integer.MAX_VALUE);
        }
        column.setName(request.name().strip());
        column.setWipLimit(request.wipLimit());
        renumber(columns);
        return BoardColumnDto.of(column);
    }

    /** Items in a deleted column fall back to the first column of their category (null column). */
    @PreAuthorize("@security.visible(#projectId) and @security.smWritable(#projectId)")
    @Transactional
    public void delete(Long projectId, Long id) {
        planning.lockProject(projectId);
        BoardColumn column = find(projectId, id);
        List<BoardColumn> columns = ordered(projectId, column.getBoard());
        requireNotLastOfCategory(columns, column);
        columns.remove(column);
        columnRepository.delete(column);
        renumber(columns);
    }

    /** Moves a column to a 1-based position among the columns of its category. */
    @PreAuthorize("@security.visible(#projectId) and @security.smWritable(#projectId)")
    @Transactional
    public List<BoardColumnDto> move(Long projectId, Long id, int position) {
        planning.lockProject(projectId);
        BoardColumn column = find(projectId, id);
        List<BoardColumn> columns = ordered(projectId, column.getBoard());
        List<BoardColumn> sameCategory = new ArrayList<>(columns.stream()
                .filter(other -> other.getCategory() == column.getCategory()).toList());
        sameCategory.remove(column);
        sameCategory.add(Math.clamp(position - 1, 0, sameCategory.size()), column);
        for (int index = 0; index < sameCategory.size(); index++) {
            sameCategory.get(index).setPosition(index);
        }
        renumber(columns);
        return columns.stream().sorted(DISPLAY_ORDER).map(BoardColumnDto::of).toList();
    }

    /** The column of a board an item is moved to; it must belong to the project and the board. */
    BoardColumn resolve(Long projectId, BoardType board, Long columnId) {
        BoardColumn column = find(projectId, columnId);
        if (column.getBoard() != board) {
            throw new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.COLUMN_NOT_FOUND);
        }
        return column;
    }

    /** The column shown for an item without one: the first column of its category. */
    BoardColumn firstOf(Long projectId, BoardType board, ColumnCategory category) {
        return ordered(projectId, board).stream()
                .filter(column -> column.getCategory() == category)
                .findFirst()
                .orElseThrow();
    }

    List<BoardColumn> ordered(Long projectId, BoardType board) {
        List<BoardColumn> columns = new ArrayList<>(
                columnRepository.findByProjectIdAndBoardOrderByPosition(projectId, board));
        boolean created = false;
        for (ColumnCategory category : ColumnCategory.values()) {
            if (columns.stream().noneMatch(column -> column.getCategory() == category)) {
                BoardColumn column = new BoardColumn();
                column.setProject(projectRepository.getReferenceById(projectId));
                column.setBoard(board);
                column.setName(DEFAULT_NAMES.get(category));
                column.setCategory(category);
                column.setPosition(Integer.MAX_VALUE);
                columns.add(column);
                created = true;
            }
        }
        if (created) {
            renumber(columns);
            columnRepository.saveAll(columns);
        }
        columns.sort(DISPLAY_ORDER);
        return columns;
    }

    private static void renumber(List<BoardColumn> columns) {
        columns.sort(DISPLAY_ORDER);
        for (int index = 0; index < columns.size(); index++) {
            columns.get(index).setPosition(index + 1);
        }
    }

    private static void requireUniqueName(List<BoardColumn> columns, String name, Long ownId) {
        boolean taken = columns.stream().anyMatch(column -> !column.getId().equals(ownId)
                && column.getName().equalsIgnoreCase(name.strip()));
        if (taken) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.COLUMN_NAME_TAKEN);
        }
    }

    private static void requireNotLastOfCategory(List<BoardColumn> columns, BoardColumn column) {
        long sameCategory = columns.stream().filter(other -> other.getCategory() == column.getCategory()).count();
        if (sameCategory <= 1) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.LAST_COLUMN_OF_CATEGORY);
        }
    }

    private BoardColumn find(Long projectId, Long id) {
        return columnRepository.findByIdAndProjectId(id, projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.COLUMN_NOT_FOUND));
    }
}
