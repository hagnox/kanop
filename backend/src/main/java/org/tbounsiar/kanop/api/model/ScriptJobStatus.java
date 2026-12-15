// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

// FAILED = last attempt failed, waiting for its retry; DEAD = given up.
public enum ScriptJobStatus {
    PENDING, RUNNING, DONE, FAILED, DEAD
}
