// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.BoardColumnDto;
import org.tbounsiar.kanop.api.dto.BoardColumnRequest;
import org.tbounsiar.kanop.api.dto.RankRequest;
import org.tbounsiar.kanop.api.model.BoardType;
import org.tbounsiar.kanop.api.service.BoardColumnService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/board-columns")
@RequiredArgsConstructor
public class BoardColumnController {

    private final BoardColumnService columnService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public List<BoardColumnDto> list(@PathVariable Long projectId, @RequestParam BoardType board) {
        return columnService.list(projectId, board);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public BoardColumnDto create(@PathVariable Long projectId, @RequestParam BoardType board,
                                 @Valid @RequestBody BoardColumnRequest request) {
        return columnService.create(projectId, board, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/{columnId}")
    public BoardColumnDto update(@PathVariable Long projectId, @PathVariable Long columnId,
                                 @Valid @RequestBody BoardColumnRequest request) {
        return columnService.update(projectId, columnId, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/{columnId}/position")
    public List<BoardColumnDto> move(@PathVariable Long projectId, @PathVariable Long columnId,
                                     @Valid @RequestBody RankRequest request) {
        return columnService.move(projectId, columnId, request.rank());
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/{columnId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long projectId, @PathVariable Long columnId) {
        columnService.delete(projectId, columnId);
    }
}
