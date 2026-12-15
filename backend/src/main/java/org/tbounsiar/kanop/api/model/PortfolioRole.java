// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

/** Legacy portfolio ACL: a business owner writes, a portfolio stakeholder reads. */
public enum PortfolioRole {
    BUSINESS_OWNER(ProjectRole.PRODUCT_OWNER),
    STAKEHOLDER(ProjectRole.STAKEHOLDER);

    private final ProjectRole projectRole;

    PortfolioRole(ProjectRole projectRole) {
        this.projectRole = projectRole;
    }

    /** The role it gives in every project of the portfolio (legacy SecurityService: business owner = PO). */
    public ProjectRole projectRole() {
        return projectRole;
    }
}
