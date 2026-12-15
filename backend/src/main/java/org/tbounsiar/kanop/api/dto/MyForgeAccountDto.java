// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import org.tbounsiar.kanop.api.model.ScmAccount;
import org.tbounsiar.kanop.api.model.ScmConnection;
import org.tbounsiar.kanop.api.model.ScmType;

/** A forge connection of one of the caller's projects, with the caller's account on it (null when none). */
public record MyForgeAccountDto(Long connectionId, String connectionName, ScmType forge, Long projectId,
                                String projectKey, String projectName, ForgeAccountDto account) {

    public static MyForgeAccountDto of(ScmConnection connection, ScmAccount account) {
        return new MyForgeAccountDto(connection.getId(), connection.getName(), connection.getType(),
                connection.getProject().getId(), connection.getProject().getPkey(), connection.getProject().getName(),
                account == null ? null : ForgeAccountDto.of(account));
    }
}
