// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.List;
import org.tbounsiar.kanop.api.model.Tags;
import org.tbounsiar.kanop.api.model.TaskType;

public record TaskRequest(
        @NotBlank @Size(max = 100) String name,
        @Size(max = 3000) String description,
        @Size(max = 5000) String notes,
        @DecimalMin("0") @Digits(integer = 6, fraction = 2) BigDecimal estimation,
        @Pattern(regexp = Colors.REQUIRED) String color,
        TaskType type,
        @Size(max = Tags.MAX_COUNT) List<@Size(max = Tags.MAX_LENGTH) String> tags) {
}
