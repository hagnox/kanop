// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.PageDto;
import org.tbounsiar.kanop.api.dto.PortfolioDto;
import org.tbounsiar.kanop.api.dto.PortfolioKeyAvailabilityDto;
import org.tbounsiar.kanop.api.dto.PortfolioMemberDto;
import org.tbounsiar.kanop.api.dto.PortfolioRequest;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.exception.UniqueConstraints;
import org.tbounsiar.kanop.api.model.AuditAction;
import org.tbounsiar.kanop.api.model.Portfolio;
import org.tbounsiar.kanop.api.model.PortfolioFramework;
import org.tbounsiar.kanop.api.model.PortfolioMember;
import org.tbounsiar.kanop.api.model.PortfolioRole;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.PortfolioMemberRepository;
import org.tbounsiar.kanop.api.repository.PortfolioRepository;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.auth.token.TokenLimits;
import org.tbounsiar.kanop.config.PortfoliosProperties;
import org.tbounsiar.kanop.config.security.ProjectSecurity;

// Legacy PortfolioController and PortfolioService. A project joins a portfolio only through one of its Product
// Owners (or an administrator) and belongs to at most one; deleting a portfolio leaves its projects in place.
@Service
@RequiredArgsConstructor
public class PortfolioService {

    private final PortfolioRepository portfolioRepository;
    private final PortfolioMemberRepository memberRepository;
    private final ProjectRepository projectRepository;
    private final UserRepository userRepository;
    private final PortfolioAssembler assembler;
    private final ProjectSecurity projectSecurity;
    private final PortfoliosProperties properties;
    private final AuditTrail auditTrail;

    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public List<PortfolioDto> mine(String query) {
        TokenLimits.current().requireAllProjects();
        String pattern = query == null || query.isBlank() ? null : SearchPatterns.contains(query);
        return assembler.toDtos(portfolioRepository.findOfMember(CurrentUser.id(), pattern));
    }

    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(readOnly = true)
    public PageDto<PortfolioDto> list(String query, int page, int size) {
        TokenLimits.current().requireAllProjects();
        String pattern = query == null || query.isBlank() ? null : SearchPatterns.contains(query);
        var found = portfolioRepository.search(pattern, PageRequests.of(page, size, Sort.by("name", "id")));
        return new PageDto<>(assembler.toDtos(found.getContent()), found.getTotalElements());
    }

    @PreAuthorize("@portfolioSecurity.visible(#id)")
    @Transactional(readOnly = true)
    public PortfolioDto get(Long id) {
        return assembler.toDto(find(id));
    }

    // The creator becomes business owner (the legacy wizard listed them; without it nobody could open it).
    @PreAuthorize("isAuthenticated()")
    @Transactional
    public PortfolioDto create(PortfolioRequest request) {
        TokenLimits.current().requireAllProjects();
        if (!properties.creationEnabled() && !CurrentUser.require().admin()) {
            throw new ApiRuntimeException(HttpStatus.FORBIDDEN, Code.PORTFOLIO_CREATION_DISABLED);
        }
        if (portfolioRepository.existsByFkey(request.fkey())) {
            throw keyTaken();
        }
        Portfolio portfolio = new Portfolio();
        apply(portfolio, request);
        save(portfolio);
        PortfolioMember owner = new PortfolioMember();
        owner.setPortfolio(portfolio);
        owner.setUser(userRepository.getReferenceById(CurrentUser.id()));
        owner.setRole(PortfolioRole.BUSINESS_OWNER);
        memberRepository.save(owner);
        setProjects(portfolio, request.projectIds() == null ? List.of() : request.projectIds());
        return assembler.toDto(portfolio);
    }

    @PreAuthorize("@portfolioSecurity.visible(#id) and @portfolioSecurity.isBusinessOwner(#id)")
    @Transactional
    public PortfolioDto update(Long id, PortfolioRequest request) {
        Portfolio portfolio = find(id);
        if (portfolioRepository.existsByFkeyAndIdNot(request.fkey(), id)) {
            throw keyTaken();
        }
        apply(portfolio, request);
        save(portfolio);
        if (request.projectIds() != null) {
            setProjects(portfolio, request.projectIds());
        }
        return assembler.toDto(portfolio);
    }

    // The foreign keys detach the projects and remove the members.
    @PreAuthorize("@portfolioSecurity.visible(#id) and @portfolioSecurity.isBusinessOwner(#id)")
    @Transactional
    public void delete(Long id) {
        Portfolio portfolio = find(id);
        projectRepository.findByPortfolioIdIn(List.of(id)).forEach(project -> project.setPortfolio(null));
        portfolioRepository.delete(portfolio);
    }

    @PreAuthorize("@portfolioSecurity.visible(#id)")
    @Transactional(readOnly = true)
    public List<PortfolioMemberDto> members(Long id) {
        return memberRepository.findWithUserByPortfolioId(id).stream().map(PortfolioMemberDto::of).toList();
    }

    // Adds an active account or changes its role. One role per user: the same person cannot be business owner and
    // stakeholder (legacy only checked it for invitations).
    @PreAuthorize("@portfolioSecurity.visible(#id) and @portfolioSecurity.isBusinessOwner(#id)")
    @Transactional
    public List<PortfolioMemberDto> setMember(Long id, Long userId, PortfolioRole role) {
        Portfolio portfolio = findForUpdate(id);
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.USER_NOT_FOUND));
        if (!user.isActive()) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.ACCOUNT_NOT_ACTIVE,
                    "Only an active account can join a portfolio");
        }
        PortfolioMember member = memberRepository.findByPortfolioIdAndUserId(id, userId).orElse(null);
        if (member == null) {
            member = new PortfolioMember();
            member.setPortfolio(portfolio);
            member.setUser(user);
        } else if (member.getRole() == role) {
            return members(id);
        } else {
            keepABusinessOwner(member);
        }
        member.setRole(role);
        memberRepository.saveAndFlush(member);
        auditTrail.record(AuditAction.PORTFOLIO_MEMBER_SET, AuditTarget.portfolio(portfolio),
                user.getUsername() + ": " + role);
        return members(id);
    }

    // A member may leave; removing someone else takes a business owner.
    @PreAuthorize("@portfolioSecurity.visible(#id) and (@portfolioSecurity.isBusinessOwner(#id) or @security.isSelf(#userId))")
    @Transactional
    public void removeMember(Long id, Long userId) {
        Portfolio portfolio = findForUpdate(id);
        PortfolioMember member = memberRepository.findByPortfolioIdAndUserId(id, userId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.MEMBER_NOT_FOUND));
        keepABusinessOwner(member);
        String username = member.getUser().getUsername();
        memberRepository.delete(member);
        auditTrail.record(AuditAction.PORTFOLIO_MEMBER_REMOVED, AuditTarget.portfolio(portfolio), username);
    }

    // portfolioId names the portfolio being edited, whose own key stays available to it.
    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public PortfolioKeyAvailabilityDto keyAvailability(String key, Long portfolioId) {
        TokenLimits.current().requireAllProjects();
        String value = key == null ? "" : key;
        boolean valid = value.length() <= Project.MAX_KEY_LENGTH && value.matches(Project.KEY_PATTERN);
        boolean taken = portfolioId == null ? portfolioRepository.existsByFkey(value)
                : portfolioRepository.existsByFkeyAndIdNot(value, portfolioId);
        return new PortfolioKeyAvailabilityDto(value, valid, valid && !taken);
    }

    private void apply(Portfolio portfolio, PortfolioRequest request) {
        portfolio.setFkey(request.fkey());
        portfolio.setName(request.name().trim());
        portfolio.setDescription(request.description());
        if (request.framework() != null) {
            portfolio.setFramework(request.framework());
        } else if (portfolio.getId() == null) {
            portfolio.setFramework(PortfolioFramework.DEFAULT);
        }
    }

    private void save(Portfolio portfolio) {
        try {
            portfolioRepository.saveAndFlush(portfolio);
        } catch (DataIntegrityViolationException exception) {
            if (UniqueConstraints.violates(exception, "uk_portfolio_fkey")) {
                throw keyTaken();
            }
            throw exception;
        }
    }

    // Projects left out are detached; a project added must be one the caller is Product Owner of and must not be
    // in another portfolio.
    private void setProjects(Portfolio portfolio, List<Long> projectIds) {
        Set<Long> wanted = new LinkedHashSet<>(projectIds);
        if (wanted.size() > Portfolio.MAX_PROJECTS) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.PORTFOLIO_PROJECT_LIMIT,
                    "A portfolio holds at most " + Portfolio.MAX_PROJECTS + " projects",
                    Map.of("max", String.valueOf(Portfolio.MAX_PROJECTS)));
        }
        List<Project> current = projectRepository.findByPortfolioIdIn(List.of(portfolio.getId()));
        current.stream().filter(project -> !wanted.contains(project.getId()))
                .forEach(project -> project.setPortfolio(null));
        Set<Long> kept = new LinkedHashSet<>(current.stream().map(Project::getId).toList());
        for (Long projectId : wanted) {
            if (!kept.contains(projectId)) {
                attach(portfolio, projectId);
            }
        }
        projectRepository.flush();
    }

    private void attach(Portfolio portfolio, Long projectId) {
        if (!projectSecurity.canRead(projectId)) {
            throw new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.PROJECT_NOT_FOUND);
        }
        Project project = projectRepository.findById(projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.PROJECT_NOT_FOUND));
        if (!projectSecurity.isProductOwner(projectId)) {
            throw new ApiRuntimeException(HttpStatus.FORBIDDEN, Code.PORTFOLIO_PROJECT_NOT_PRODUCT_OWNER,
                    "Only a Product Owner of " + project.getPkey() + " can add it to a portfolio",
                    Map.of("project", project.getPkey()));
        }
        if (project.getPortfolio() != null) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.PORTFOLIO_PROJECT_TAKEN,
                    project.getPkey() + " is already in another portfolio",
                    Map.of("project", project.getPkey()));
        }
        project.setPortfolio(portfolio);
    }

    // Without a business owner only an administrator could manage the portfolio again.
    private void keepABusinessOwner(PortfolioMember member) {
        if (member.getRole() == PortfolioRole.BUSINESS_OWNER
                && memberRepository.countByPortfolioIdAndRole(member.getPortfolio().getId(),
                PortfolioRole.BUSINESS_OWNER) <= 1) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.PORTFOLIO_LAST_BUSINESS_OWNER,
                    "A portfolio keeps at least one business owner");
        }
    }

    private Portfolio findForUpdate(Long id) {
        return portfolioRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.PORTFOLIO_NOT_FOUND));
    }

    private Portfolio find(Long id) {
        return portfolioRepository.findById(id)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.PORTFOLIO_NOT_FOUND));
    }

    private static ApiRuntimeException keyTaken() {
        return new ApiRuntimeException(HttpStatus.CONFLICT, Code.PORTFOLIO_KEY_TAKEN);
    }
}
