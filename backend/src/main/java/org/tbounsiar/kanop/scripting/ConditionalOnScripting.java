// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;

// Scripting beans exist only when kanop.scripting.dir is set: no engine is started otherwise.
@Target({ElementType.TYPE, ElementType.METHOD})
@Retention(RetentionPolicy.RUNTIME)
@Documented
@ConditionalOnExpression("!'${kanop.scripting.dir:}'.isBlank()")
public @interface ConditionalOnScripting {
}
