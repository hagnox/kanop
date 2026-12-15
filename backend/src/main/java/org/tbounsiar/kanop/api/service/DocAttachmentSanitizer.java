// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.DocAttachmentKind;

// Turns an uploaded page attachment into a file safe to store and serve, its type read from the bytes only (the
// declared type and file name are never trusted). Images: PNG or JPEG, decoded and re-encoded like photos (no
// metadata survives), scaled down to OUTPUT_SIDE. Diagrams: a .drawio.svg rebuilt from the SVG allow-list with
// the logo budgets, keeping its draw.io source. The cleaned file is checked against MAX_BYTES again: a re-encoded
// PNG or a rebuilt SVG can be larger than the original.
@Component
@RequiredArgsConstructor
public class DocAttachmentSanitizer {

    public static final int MAX_BYTES = 4 * 1024 * 1024;
    static final int MAX_SOURCE_SIDE = 4096;
    // Wide enough for a full-screen screenshot; a 4096-pixel source is decoded whole (up to 64 MB of pixels).
    static final int OUTPUT_SIDE = 2048;

    private final RasterImages images;

    public SanitizedImage sanitize(DocAttachmentKind kind, byte[] bytes) {
        if (bytes == null || bytes.length == 0) {
            throw invalid("The file is empty");
        }
        if (bytes.length > MAX_BYTES) {
            throw tooLarge("The file must not exceed " + MAX_BYTES / (1024 * 1024) + " MB");
        }
        SanitizedImage clean = clean(kind, bytes);
        if (clean.content().length > MAX_BYTES) {
            throw tooLarge("The cleaned file must not exceed " + MAX_BYTES / (1024 * 1024) + " MB");
        }
        return clean;
    }

    public static ApiRuntimeException tooLarge(String message) {
        return new ApiRuntimeException(HttpStatus.CONTENT_TOO_LARGE, Code.DOC_ATTACHMENT_TOO_LARGE, message);
    }

    private SanitizedImage clean(DocAttachmentKind kind, byte[] bytes) {
        RasterType raster = RasterType.sniff(bytes).orElse(null);
        try {
            if (kind == DocAttachmentKind.IMAGE && raster != null) {
                return images.reencode(bytes, raster, MAX_SOURCE_SIDE, OUTPUT_SIDE);
            }
            if (kind == DocAttachmentKind.DRAWIO && raster == null && SvgSanitizer.looksLikeSvg(bytes)) {
                return new SanitizedImage(SvgSanitizer.sanitizeDiagram(bytes), SvgSanitizer.MEDIA_TYPE);
            }
        } catch (SvgSanitizer.NotDiagramException exception) {
            throw unsupported(exception.getMessage());
        } catch (RefusedImageException exception) {
            throw invalid(exception.getMessage());
        }
        throw unsupported(kind == DocAttachmentKind.IMAGE ? "Use a PNG or JPEG image"
                : "Use a draw.io diagram saved as an editable SVG (.drawio.svg)");
    }

    private static ApiRuntimeException unsupported(String message) {
        return new ApiRuntimeException(HttpStatus.UNSUPPORTED_MEDIA_TYPE, Code.DOC_ATTACHMENT_TYPE, message);
    }

    private static ApiRuntimeException invalid(String message) {
        return new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.DOC_ATTACHMENT_INVALID, message);
    }
}
