// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import org.tbounsiar.kanop.api.model.CiStatus;

/** The worst CI result among the sources of a commit, with the link to that result (null when not http(s)). */
public record CiDto(CiStatus status, String url) {
}
