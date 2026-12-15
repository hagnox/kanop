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
import org.tbounsiar.kanop.api.dto.PortfolioAlignmentDto;
import org.tbounsiar.kanop.api.dto.PortfolioDto;
import org.tbounsiar.kanop.api.dto.PortfolioKeyAvailabilityDto;
import org.tbounsiar.kanop.api.dto.PortfolioMemberDto;
import org.tbounsiar.kanop.api.dto.PortfolioMemberRoleRequest;
import org.tbounsiar.kanop.api.dto.PortfolioProgressDto;
import org.tbounsiar.kanop.api.dto.PortfolioRequest;
import org.tbounsiar.kanop.api.service.PortfolioReportService;
import org.tbounsiar.kanop.api.service.PortfolioService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/portfolios")
@RequiredArgsConstructor
public class PortfolioController {

    private final PortfolioService portfolioService;
    private final PortfolioReportService reportService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public List<PortfolioDto> mine(@RequestParam(required = false) String query) {
        return portfolioService.mine(query);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public PortfolioDto create(@Valid @RequestBody PortfolioRequest request) {
        return portfolioService.create(request);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/key-availability")
    public PortfolioKeyAvailabilityDto keyAvailability(@RequestParam String key,
                                                       @RequestParam(required = false) Long portfolioId) {
        return portfolioService.keyAvailability(key, portfolioId);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/{id}")
    public PortfolioDto get(@PathVariable Long id) {
        return portfolioService.get(id);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/{id}/alignment")
    public PortfolioAlignmentDto alignment(@PathVariable Long id) {
        return reportService.alignment(id);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/{id}/progress")
    public PortfolioProgressDto progress(@PathVariable Long id) {
        return reportService.progress(id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/{id}")
    public PortfolioDto update(@PathVariable Long id, @Valid @RequestBody PortfolioRequest request) {
        return portfolioService.update(id, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        portfolioService.delete(id);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/{id}/members")
    public List<PortfolioMemberDto> members(@PathVariable Long id) {
        return portfolioService.members(id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/{id}/members/{userId}")
    public List<PortfolioMemberDto> setMember(@PathVariable Long id, @PathVariable Long userId,
                                              @Valid @RequestBody PortfolioMemberRoleRequest request) {
        return portfolioService.setMember(id, userId, request.role());
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/{id}/members/{userId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeMember(@PathVariable Long id, @PathVariable Long userId) {
        portfolioService.removeMember(id, userId);
    }
}
