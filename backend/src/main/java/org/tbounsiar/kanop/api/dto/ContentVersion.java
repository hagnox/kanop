// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

// The version in the URL of a stored image (user photo, branding asset): the start of the sha-256 of its bytes.
// The URL changes with the content, so a browser may keep the image for as long as the URL lasts.
public final class ContentVersion {

    private static final int LENGTH = 16;

    private ContentVersion() {
    }

    public static String of(String hash) {
        return hash.substring(0, Math.min(LENGTH, hash.length()));
    }
}
