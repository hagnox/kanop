// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

/** CI result of a commit. A link shows the worst result of its commit's sources, in this order of severity. */
public enum CiStatus {
    FAILED, RUNNING, PENDING, CANCELLED, SUCCESS
}
