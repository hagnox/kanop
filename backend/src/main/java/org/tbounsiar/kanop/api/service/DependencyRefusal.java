// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.Map;
import org.springframework.http.HttpStatus;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.Story;

/** A refusal of the story dependency rules that names the story in the way (its dependency or a dependent). */
final class DependencyRefusal {

    private DependencyRefusal() {
    }

    static ApiRuntimeException of(Code code, Story blocking) {
        String message = "Blocked by story " + blocking.getUid() + " \"" + blocking.getName() + "\"";
        return new ApiRuntimeException(HttpStatus.CONFLICT, code, message,
                Map.of("story", blocking.getName(), "storyUid", String.valueOf(blocking.getUid())));
    }
}
