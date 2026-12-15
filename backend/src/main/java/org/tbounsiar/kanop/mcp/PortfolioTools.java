// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.mcp;

import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.PortfolioDto;
import org.tbounsiar.kanop.api.dto.PortfolioRequest;
import org.tbounsiar.kanop.api.model.PortfolioFramework;
import org.tbounsiar.kanop.api.model.PortfolioRole;
import org.tbounsiar.kanop.api.service.PortfolioReportService;
import org.tbounsiar.kanop.api.service.PortfolioService;

@Component
@RequiredArgsConstructor
public class PortfolioTools {

    private static final String PROJECTS_HELP = "Ids of the projects, at most 20; each one added must be a project the"
            + " current user is Product Owner of and not in another portfolio";

    private final ToolSupport support;
    private final PortfolioService portfolios;
    private final PortfolioReportService reports;

    @McpTool(name = "list_my_portfolios", description = "List the portfolios the current user is a member of (business owner or stakeholder), sorted by name, with their projects and the user's role.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listMyPortfolios(
            @McpToolParam(description = "Text contained in the name (2 characters or more, case-insensitive)", required = false) String query) {
        return support.call(() -> portfolios.mine(query));
    }

    @McpTool(name = "list_portfolios", description = "Administrators only. List every portfolio sorted by name, with paging (total in the result). The query (2 characters or more) matches the name or the key.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listPortfolios(
            @McpToolParam(description = "Text contained in the name or key (case-insensitive)", required = false) String query,
            @McpToolParam(description = "Page number, from 0 (default 0)", required = false) Integer page,
            @McpToolParam(description = "Page size, 1 to 100 (default 20)", required = false) Integer size) {
        return support.call(() -> portfolios.list(query, ToolSupport.keep(page, 0), ToolSupport.keep(size, 20)));
    }

    @McpTool(name = "get_portfolio", description = "Get a portfolio by id (members and administrators): key, name, description, framework (DEFAULT or SAFE), projects and the current user's role.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getPortfolio(
            @McpToolParam(description = "Numeric id of the portfolio") Long portfolioId) {
        return support.call(() -> portfolios.get(portfolioId));
    }

    @McpTool(name = "get_portfolio_alignment", description = "Tell whether the releases and sprints of the projects of a portfolio are in step (members): status NOT_ENOUGH_DATES (fewer than two projects with a release or sprint still to end), ALIGNED with alignedUntil, the last shared date, or MISALIGNED with the projects outside the largest group sharing the same dates.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getPortfolioAlignment(
            @McpToolParam(description = "Numeric id of the portfolio") Long portfolioId) {
        return support.call(() -> reports.alignment(portfolioId));
    }

    @McpTool(name = "get_portfolio_progress", description = "Progress of each project of a portfolio (members): for every closed sprint and the current one, by start date, the points done (the velocity of a closed sprint, the points of the stories done so far in the current one).",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getPortfolioProgress(
            @McpToolParam(description = "Numeric id of the portfolio") Long portfolioId) {
        return support.call(() -> reports.progress(portfolioId));
    }

    @McpTool(name = "check_portfolio_key", description = "Tell whether a portfolio key is valid (1 to 10 uppercase letters or digits, at least one letter) and available (no other portfolio uses it).",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object checkPortfolioKey(
            @McpToolParam(description = "Key to check") String key,
            @McpToolParam(description = "Id of the portfolio being edited, whose own key counts as available", required = false) Long portfolioId) {
        return support.call(() -> portfolios.keyAvailability(key, portfolioId));
    }

    @McpTool(name = "create_portfolio", description = "Create a portfolio grouping projects; the current user becomes its business owner. Refused when portfolio creation is kept to administrators. Keys are unique among portfolios.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object createPortfolio(
            @McpToolParam(description = "Key, 1 to 10 uppercase letters or digits with at least one letter") String key,
            @McpToolParam(description = "Name, up to 200 characters") String name,
            @McpToolParam(description = "Description, up to 5000 characters", required = false) String description,
            @McpToolParam(description = "DEFAULT (default) or SAFE", required = false) PortfolioFramework framework,
            @McpToolParam(description = PROJECTS_HELP, required = false) List<Long> projectIds) {
        return support.call(() -> portfolios.create(support.validated(
                new PortfolioRequest(key, name, description, framework, projectIds))));
    }

    @McpTool(name = "update_portfolio", description = "Change a portfolio (business owner): key, name, description, framework or projects; omitted fields are kept, an empty description clears it. The project list replaces the current one: projects left out leave the portfolio and are kept.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object updatePortfolio(
            @McpToolParam(description = "Numeric id of the portfolio") Long portfolioId,
            @McpToolParam(description = "New key", required = false) String key,
            @McpToolParam(description = "New name", required = false) String name,
            @McpToolParam(description = "New description; empty string clears it", required = false) String description,
            @McpToolParam(description = "DEFAULT or SAFE", required = false) PortfolioFramework framework,
            @McpToolParam(description = PROJECTS_HELP + "; omit to keep the projects", required = false) List<Long> projectIds) {
        return support.call(() -> {
            PortfolioDto current = portfolios.get(portfolioId);
            return portfolios.update(portfolioId, support.validated(new PortfolioRequest(
                    ToolSupport.keep(key, current.fkey()), ToolSupport.keep(name, current.name()),
                    ToolSupport.text(description, current.description()), framework, projectIds)));
        });
    }

    @McpTool(name = "delete_portfolio", description = "Destructive: delete a portfolio (business owner). Its projects are kept and leave the portfolio.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = false, openWorldHint = false))
    public Object deletePortfolio(
            @McpToolParam(description = "Numeric id of the portfolio") Long portfolioId) {
        return support.run(() -> portfolios.delete(portfolioId));
    }

    @McpTool(name = "list_portfolio_members", description = "List the members of a portfolio (members and administrators): business owners, who manage it and act as Product Owner of its projects, and stakeholders, who read its projects.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listPortfolioMembers(
            @McpToolParam(description = "Numeric id of the portfolio") Long portfolioId) {
        return support.call(() -> portfolios.members(portfolioId));
    }

    @McpTool(name = "set_portfolio_member", description = "Add an active user to a portfolio or change their role (business owner): BUSINESS_OWNER or STAKEHOLDER, one role per user. The last business owner cannot become a stakeholder. Returns the members.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object setPortfolioMember(
            @McpToolParam(description = "Numeric id of the portfolio") Long portfolioId,
            @McpToolParam(description = "Numeric id of the user") Long userId,
            @McpToolParam(description = "BUSINESS_OWNER or STAKEHOLDER") PortfolioRole role) {
        return support.call(() -> portfolios.setMember(portfolioId, userId, role));
    }

    @McpTool(name = "remove_portfolio_member", description = "Destructive: remove a member from a portfolio (business owner, or the member themselves to leave). The last business owner cannot be removed.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = false, openWorldHint = false))
    public Object removePortfolioMember(
            @McpToolParam(description = "Numeric id of the portfolio") Long portfolioId,
            @McpToolParam(description = "Numeric id of the user") Long userId) {
        return support.run(() -> portfolios.removeMember(portfolioId, userId));
    }
}
