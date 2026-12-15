// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Set;

// Rebuilds a PNG from the chunks needed to draw it before the JDK reader sees it: compressed text and
// colour profile chunks (zTXt, iTXt, iCCP) may be inflated by the reader, so a small file could expand
// into gigabytes; every ancillary chunk is dropped unread.
final class PngChunks {

    private static final Set<String> KEPT = Set.of("IHDR", "PLTE", "tRNS", "IDAT", "IEND");
    private static final int SIGNATURE = 8;
    private static final int IHDR_LENGTH = 13;

    private PngChunks() {
    }

    // null when the chunk structure is broken: IHDR not first, a length past the end, no IEND.
    static byte[] keepImageChunks(byte[] png) {
        ByteArrayOutputStream kept = new ByteArrayOutputStream(png.length);
        kept.write(png, 0, SIGNATURE);
        int offset = SIGNATURE;
        boolean first = true;
        while (offset + 12 <= png.length) {
            long length = u32(png, offset);
            String type = new String(png, offset + 4, 4, StandardCharsets.ISO_8859_1);
            long end = offset + 12 + length;
            if (end > png.length || (first && (!"IHDR".equals(type) || length != IHDR_LENGTH))) {
                return null;
            }
            first = false;
            if (KEPT.contains(type)) {
                kept.write(png, offset, (int) (end - offset));
            }
            if ("IEND".equals(type)) {
                return kept.toByteArray();
            }
            offset = (int) end;
        }
        return null;
    }

    // From the IHDR of a PNG that keepImageChunks returned (IHDR first, 13 bytes).
    static long width(byte[] png) {
        return u32(png, SIGNATURE + 8);
    }

    static long height(byte[] png) {
        return u32(png, SIGNATURE + 12);
    }

    private static long u32(byte[] data, int offset) {
        return ((long) (data[offset] & 0xFF) << 24) | (data[offset + 1] & 0xFF) << 16
                | (data[offset + 2] & 0xFF) << 8 | (data[offset + 3] & 0xFF);
    }
}
