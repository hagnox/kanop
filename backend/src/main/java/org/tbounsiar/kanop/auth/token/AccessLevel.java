// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth.token;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Whether a REST handler only reads or also writes, for read-only personal access tokens. On a controller it applies
 * to every handler without its own. A handler with neither counts as a write; a test fails on it.
 */
@Documented
@Retention(RetentionPolicy.RUNTIME)
@Target({ElementType.TYPE, ElementType.METHOD})
public @interface AccessLevel {

    TokenLevel value();
}
