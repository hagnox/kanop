// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto.validation;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import java.nio.charset.StandardCharsets;

public class MaxUtf8BytesValidator implements ConstraintValidator<MaxUtf8Bytes, CharSequence> {

    private int max;

    @Override
    public void initialize(MaxUtf8Bytes annotation) {
        max = annotation.value();
    }

    @Override
    public boolean isValid(CharSequence value, ConstraintValidatorContext context) {
        // A character takes at most 3 bytes in UTF-8 (a surrogate pair, two chars, takes 4).
        if (value == null) {
            return true;
        }
        // PostgreSQL text columns refuse U+0000: refused here rather than as a database error.
        if (value.chars().anyMatch(character -> character == 0)) {
            return false;
        }
        if (value.length() * 3L <= max) {
            return true;
        }
        return value.length() <= max && value.toString().getBytes(StandardCharsets.UTF_8).length <= max;
    }
}
