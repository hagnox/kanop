// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

// hash: the sha-256 hex of content, served as the ETag; its start is the version in the image URL.
public record StoredImage(byte[] content, String mediaType, String hash) {
}
