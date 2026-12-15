// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;

// Turns untrusted bytes (upload or SSO picture) into a photo safe to store and serve. The type comes from
// the leading bytes only; PNG and JPEG are decoded and re-encoded (no metadata survives), anything else,
// WebP included, is refused (see RasterType).
@Component
@RequiredArgsConstructor
public class PhotoSanitizer {

    public static final int MAX_BYTES = 2 * 1024 * 1024;
    static final int MAX_SOURCE_SIDE = 4096;
    static final int OUTPUT_SIDE = 256;

    private final RasterImages images;

    public SanitizedImage sanitize(byte[] bytes) {
        if (bytes == null || bytes.length == 0) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.INVALID_PHOTO, "The photo is empty");
        }
        if (bytes.length > MAX_BYTES) {
            throw tooLarge();
        }
        RasterType type = RasterType.sniff(bytes).orElseThrow(() -> new ApiRuntimeException(
                HttpStatus.UNSUPPORTED_MEDIA_TYPE, Code.UNSUPPORTED_PHOTO_TYPE, "Use a PNG or JPEG image"));
        try {
            return images.reencode(bytes, type, MAX_SOURCE_SIDE, OUTPUT_SIDE);
        } catch (RefusedImageException exception) {
            throw invalid(exception.getMessage());
        }
    }

    public static ApiRuntimeException tooLarge() {
        return new ApiRuntimeException(HttpStatus.CONTENT_TOO_LARGE, Code.PHOTO_TOO_LARGE,
                "The photo must not exceed " + MAX_BYTES / (1024 * 1024) + " MB");
    }

    private static ApiRuntimeException invalid(String message) {
        return new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.INVALID_PHOTO, message);
    }
}
