// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import java.time.Duration;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.tbounsiar.kanop.api.dto.ContentVersion;
import org.tbounsiar.kanop.api.dto.StoredImage;

// Uploaded images (user photos, branding assets): served with their sniffed type only, never sniffed again by
// the browser, and inert if opened on their own. Spring answers 304 to a matching If-None-Match. Only the URL
// carrying the current version may be kept without asking; any other is revalidated, so a replaced or removed
// image does not linger.
final class ImageResponses {

    // style-src for the inline styles a sanitised SVG may keep; sandbox makes an image opened on its own inert.
    static final String IMAGE_POLICY = "default-src 'none'; style-src 'unsafe-inline'; sandbox";

    enum Visibility {
        PRIVATE, PUBLIC
    }

    private ImageResponses() {
    }

    static ResponseEntity<byte[]> of(StoredImage image, String requestedVersion, Visibility visibility,
                                     String contentSecurityPolicy) {
        CacheControl cache = ContentVersion.of(image.hash()).equals(requestedVersion)
                ? CacheControl.maxAge(Duration.ofDays(365)).immutable()
                : CacheControl.noCache();
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(image.mediaType()))
                .eTag(image.hash())
                .cacheControl(visibility == Visibility.PUBLIC ? cache.cachePublic() : cache.cachePrivate())
                .header("X-Content-Type-Options", "nosniff")
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.inline().build().toString())
                .header("Content-Security-Policy", contentSecurityPolicy)
                .body(image.content());
    }
}
