// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import java.nio.charset.StandardCharsets;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

// Files of any type uploaded by users: always a download (Content-Disposition attachment), never sniffed, and inert
// if a browser opens one anyway (sandbox, nothing may load). Kept private and revalidated, so a deleted file does
// not linger in a cache.
final class DownloadResponses {

    static final String POLICY = "default-src 'none'; sandbox";

    private DownloadResponses() {
    }

    static ResponseEntity<byte[]> of(byte[] content, String mediaType, String hash, String fileName) {
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(mediaType))
                .eTag(hash)
                .cacheControl(CacheControl.noCache().cachePrivate())
                .header("X-Content-Type-Options", "nosniff")
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename(fileName, StandardCharsets.UTF_8).build().toString())
                .header("Content-Security-Policy", POLICY)
                .body(content);
    }
}
