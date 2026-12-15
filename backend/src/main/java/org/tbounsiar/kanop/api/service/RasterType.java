// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.Optional;

// Raster formats Kanop decodes and re-encodes, recognised by their leading bytes only. WebP is not one of them:
// the JDK has no codec, and the pure Java one (TwelveMonkeys) allocates its lossless Huffman tables from group
// counts read in the bitstream, so its memory use cannot be bounded from the header like PNG and JPEG.
enum RasterType {
    PNG("image/png", "png"),
    JPEG("image/jpeg", "jpeg");

    private static final byte[] PNG_SIGNATURE = {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n'};

    private final String mediaType;
    private final String imageIoFormat;

    RasterType(String mediaType, String imageIoFormat) {
        this.mediaType = mediaType;
        this.imageIoFormat = imageIoFormat;
    }

    String mediaType() {
        return mediaType;
    }

    // JDK ImageIO format name.
    String imageIoFormat() {
        return imageIoFormat;
    }

    static Optional<RasterType> sniff(byte[] bytes) {
        if (startsWith(bytes, PNG_SIGNATURE)) {
            return Optional.of(PNG);
        }
        if (bytes.length >= 3 && (bytes[0] & 0xFF) == 0xFF && (bytes[1] & 0xFF) == 0xD8 && (bytes[2] & 0xFF) == 0xFF) {
            return Optional.of(JPEG);
        }
        return Optional.empty();
    }

    private static boolean startsWith(byte[] bytes, byte[] prefix) {
        if (bytes.length < prefix.length) {
            return false;
        }
        for (int i = 0; i < prefix.length; i++) {
            if (bytes[i] != prefix[i]) {
                return false;
            }
        }
        return true;
    }

    static boolean ascii(byte[] bytes, int offset, String text) {
        if (offset < 0 || offset + text.length() > bytes.length) {
            return false;
        }
        for (int i = 0; i < text.length(); i++) {
            if (bytes[offset + i] != (byte) text.charAt(i)) {
                return false;
            }
        }
        return true;
    }
}
