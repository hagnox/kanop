// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.util.List;

/** Tasks created from the template, and the names of template tasks skipped because the story already had one. */
public record ApplyTemplateResult(List<TaskDto> created, List<String> skipped) {
}
