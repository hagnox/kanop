// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

// Bytes rebuilt by a sanitizer from an untrusted file, safe to store and serve with mediaType.
public record SanitizedImage(byte[] content, String mediaType) {
}
