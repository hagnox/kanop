// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.util.Set;
import org.tbounsiar.kanop.api.model.ProjectRole;

public record UpdateMemberRolesRequest(@NotEmpty Set<@NotNull ProjectRole> roles) {
}
