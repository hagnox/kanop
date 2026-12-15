// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.admin;

import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.tbounsiar.kanop.api.dto.ScriptingStatusDto;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;

// ScriptAdminService exists only when scripting is enabled. This bean always exists and carries the
// administrator rule itself, so a non-administrator never learns whether scripting is on.
@Service
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class ScriptAdminAccess {

    private final ObjectProvider<ScriptAdminService> service;

    public ScriptingStatusDto status() {
        ScriptAdminService admin = service.getIfAvailable();
        return admin == null ? ScriptingStatusDto.disabled() : admin.status();
    }

    public ScriptAdminService require() {
        ScriptAdminService admin = service.getIfAvailable();
        if (admin == null) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.SCRIPTING_DISABLED, "Scripting is disabled");
        }
        return admin;
    }
}
