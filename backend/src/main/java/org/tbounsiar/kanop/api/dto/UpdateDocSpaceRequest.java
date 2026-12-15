// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.tbounsiar.kanop.api.model.DocSpace;

public record UpdateDocSpaceRequest(@NotBlank @Size(max = DocSpace.MAX_NAME_LENGTH) String name) {
}
