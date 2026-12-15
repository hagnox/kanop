// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.BrandingAssetKind;

// Turns a logo or favicon file of the branding folder into one safe to serve, its type read from the bytes only.
// Logos: PNG (re-encoded, scaled down to LOGO_SIDE) or SVG (rebuilt from an allow-list); WebP is refused like for
// photos (see RasterType). Favicon: PNG only (scaled down to FAVICON_SIDE), so ICO files are refused. The cleaned
// file is checked against MAX_BYTES again: a re-encoded PNG or a rebuilt SVG can be larger than the original.
@Component
@RequiredArgsConstructor
public class BrandingAssetSanitizer {

    public static final int MAX_BYTES = 512 * 1024;
    static final int MAX_SIDE = 2048;
    static final int LOGO_SIDE = 1024;
    static final int FAVICON_SIDE = 256;
    // BrandedMail shows the logo within 240 x 48 CSS pixels: twice that for high-density screens.
    static final int MAIL_LOGO_WIDTH = 480;
    static final int MAIL_LOGO_HEIGHT = 96;
    static final int MAX_MAIL_LOGO_BYTES = 100 * 1024;

    private final RasterImages images;

    public SanitizedImage sanitize(BrandingAssetKind kind, byte[] bytes) {
        if (bytes == null || bytes.length == 0) {
            throw invalid("The file is empty");
        }
        if (bytes.length > MAX_BYTES) {
            throw tooLarge("The file must not exceed " + MAX_BYTES / 1024 + " KB");
        }
        SanitizedImage image = clean(kind, bytes);
        if (image.content().length > MAX_BYTES) {
            throw tooLarge("The cleaned image must not exceed " + MAX_BYTES / 1024 + " KB");
        }
        return image;
    }

    // The copy of a PNG logo sent in mails, from the already cleaned logo.
    public byte[] mailLogo(byte[] png) {
        SanitizedImage copy;
        try {
            copy = images.reencode(png, RasterType.PNG, MAX_SIDE, MAIL_LOGO_WIDTH, MAIL_LOGO_HEIGHT);
        } catch (RefusedImageException exception) {
            throw invalid(exception.getMessage());
        }
        if (copy.content().length > MAX_MAIL_LOGO_BYTES) {
            throw tooLarge("The logo must not exceed " + MAX_MAIL_LOGO_BYTES / 1024 + " KB at mail size");
        }
        return copy.content();
    }

    private SanitizedImage clean(BrandingAssetKind kind, byte[] bytes) {
        RasterType raster = RasterType.sniff(bytes).orElse(null);
        try {
            if (raster == RasterType.PNG) {
                return images.reencode(bytes, raster, MAX_SIDE, kind.isLogo() ? LOGO_SIDE : FAVICON_SIDE);
            }
            if (kind.isLogo() && raster == null && SvgSanitizer.looksLikeSvg(bytes)) {
                return new SanitizedImage(SvgSanitizer.sanitize(bytes), SvgSanitizer.MEDIA_TYPE);
            }
        } catch (RefusedImageException exception) {
            throw invalid(exception.getMessage());
        }
        throw new ApiRuntimeException(HttpStatus.UNSUPPORTED_MEDIA_TYPE, Code.UNSUPPORTED_BRANDING_ASSET_TYPE,
                kind.isLogo() ? "Use a PNG or SVG image" : "Use a PNG image");
    }

    private static ApiRuntimeException tooLarge(String message) {
        return new ApiRuntimeException(HttpStatus.CONTENT_TOO_LARGE, Code.BRANDING_ASSET_TOO_LARGE, message);
    }

    private static ApiRuntimeException invalid(String message) {
        return new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.INVALID_BRANDING_ASSET, message);
    }
}
