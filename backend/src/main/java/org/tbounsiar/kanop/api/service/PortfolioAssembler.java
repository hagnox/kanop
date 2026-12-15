// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.PortfolioDto;
import org.tbounsiar.kanop.api.dto.PortfolioProjectDto;
import org.tbounsiar.kanop.api.model.Portfolio;
import org.tbounsiar.kanop.api.model.PortfolioMember;
import org.tbounsiar.kanop.api.model.PortfolioRole;
import org.tbounsiar.kanop.api.repository.PortfolioMemberRepository;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.auth.CurrentUser;

/** Portfolio DTOs with their projects and the caller's role, in two queries for a whole list. */
@Component
@RequiredArgsConstructor
public class PortfolioAssembler {

    private final ProjectRepository projectRepository;
    private final PortfolioMemberRepository memberRepository;

    public PortfolioDto toDto(Portfolio portfolio) {
        return toDtos(List.of(portfolio)).getFirst();
    }

    public List<PortfolioDto> toDtos(List<Portfolio> portfolios) {
        if (portfolios.isEmpty()) {
            return List.of();
        }
        List<Long> ids = portfolios.stream().map(Portfolio::getId).toList();
        Map<Long, List<PortfolioProjectDto>> projects = projectRepository.findByPortfolioIdIn(ids).stream()
                .collect(Collectors.groupingBy(project -> project.getPortfolio().getId(),
                        Collectors.mapping(PortfolioProjectDto::of, Collectors.toList())));
        Map<Long, PortfolioRole> roles = memberRepository.findByUserIdAndPortfolioIdIn(CurrentUser.id(), ids).stream()
                .collect(Collectors.toMap(member -> member.getPortfolio().getId(), PortfolioMember::getRole));
        return portfolios.stream()
                .map(portfolio -> PortfolioDto.of(portfolio, roles.get(portfolio.getId()),
                        projects.getOrDefault(portfolio.getId(), List.of())))
                .toList();
    }
}
