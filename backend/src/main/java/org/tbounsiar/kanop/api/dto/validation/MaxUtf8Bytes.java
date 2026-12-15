// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.Documented;
import java.lang.annotation.Retention;
import java.lang.annotation.Target;

import static java.lang.annotation.ElementType.FIELD;
import static java.lang.annotation.ElementType.METHOD;
import static java.lang.annotation.ElementType.PARAMETER;
import static java.lang.annotation.ElementType.RECORD_COMPONENT;
import static java.lang.annotation.RetentionPolicy.RUNTIME;

/** A text of at most {@code value} bytes once encoded in UTF-8, without U+0000; null is valid. */
@Constraint(validatedBy = MaxUtf8BytesValidator.class)
@Target({METHOD, FIELD, PARAMETER, RECORD_COMPONENT})
@Retention(RUNTIME)
@Documented
public @interface MaxUtf8Bytes {

    int value();

    String message() default "must be at most {value} bytes in UTF-8, without NUL characters";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}
