// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.tbounsiar.kanop.api.service.DocReferenceExtractor;

/** References as written in a page ("KAN-12"); the ones that name no readable item are left out of the answer. */
public record ResolveDocReferencesRequest(
        @NotNull @Size(max = DocReferenceExtractor.MAX_REFERENCES) List<@NotNull @Size(max = 32) String> references) {
}
