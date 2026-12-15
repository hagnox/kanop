// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.awt.geom.AffineTransform;
import java.awt.image.AffineTransformOp;
import java.awt.image.BufferedImage;

// Reads the EXIF orientation of a JPEG and applies it to the decoded pixels: re-encoding drops the EXIF
// block, and a phone photo would otherwise lie on its side.
final class JpegOrientation {

    private static final int TAG_ORIENTATION = 0x0112;
    private static final int MARKER_SOS = 0xDA;
    private static final int MARKER_EOI = 0xD9;
    private static final int MARKER_APP1 = 0xE1;

    private JpegOrientation() {
    }

    // 1 (as stored) when absent or unreadable.
    static int read(byte[] jpeg) {
        int offset = 2;
        while (offset + 4 <= jpeg.length) {
            if ((jpeg[offset] & 0xFF) != 0xFF) {
                return 1;
            }
            int marker = jpeg[offset + 1] & 0xFF;
            if (marker == MARKER_SOS || marker == MARKER_EOI) {
                return 1;
            }
            int length = u16(jpeg, offset + 2, false);
            if (length < 2 || offset + 2 + length > jpeg.length) {
                return 1;
            }
            if (marker == MARKER_APP1 && RasterType.ascii(jpeg, offset + 4, "Exif\0\0")) {
                return fromTiff(jpeg, offset + 10, offset + 2 + length);
            }
            offset += 2 + length;
        }
        return 1;
    }

    private static int fromTiff(byte[] data, int start, int end) {
        if (start + 8 > end) {
            return 1;
        }
        boolean little;
        if (RasterType.ascii(data, start, "II")) {
            little = true;
        } else if (RasterType.ascii(data, start, "MM")) {
            little = false;
        } else {
            return 1;
        }
        long ifd = u32(data, start + 4, little);
        if (ifd < 8 || start + ifd + 2 > end) {
            return 1;
        }
        int entries = start + (int) ifd;
        int count = u16(data, entries, little);
        for (int i = 0; i < count; i++) {
            int entry = entries + 2 + i * 12;
            if (entry + 12 > end) {
                return 1;
            }
            if (u16(data, entry, little) == TAG_ORIENTATION) {
                int value = u16(data, entry + 8, little);
                return value >= 1 && value <= 8 ? value : 1;
            }
        }
        return 1;
    }

    static BufferedImage apply(BufferedImage image, int orientation) {
        if (orientation <= 1 || orientation > 8) {
            return image;
        }
        int width = image.getWidth();
        int height = image.getHeight();
        AffineTransform transform = new AffineTransform();
        switch (orientation) {
            case 2 -> {
                transform.translate(width, 0);
                transform.scale(-1, 1);
            }
            case 3 -> {
                transform.translate(width, height);
                transform.rotate(Math.PI);
            }
            case 4 -> {
                transform.translate(0, height);
                transform.scale(1, -1);
            }
            case 5 -> {
                transform.rotate(Math.PI / 2);
                transform.scale(1, -1);
            }
            case 6 -> {
                transform.translate(height, 0);
                transform.rotate(Math.PI / 2);
            }
            case 7 -> {
                transform.scale(-1, 1);
                transform.translate(-height, 0);
                transform.translate(0, width);
                transform.rotate(3 * Math.PI / 2);
            }
            default -> {
                transform.translate(0, width);
                transform.rotate(3 * Math.PI / 2);
            }
        }
        boolean swapped = orientation >= 5;
        BufferedImage target = new BufferedImage(swapped ? height : width, swapped ? width : height, image.getType());
        return new AffineTransformOp(transform, AffineTransformOp.TYPE_NEAREST_NEIGHBOR).filter(image, target);
    }

    private static int u16(byte[] data, int offset, boolean little) {
        int a = data[offset] & 0xFF;
        int b = data[offset + 1] & 0xFF;
        return little ? (b << 8) | a : (a << 8) | b;
    }

    private static long u32(byte[] data, int offset, boolean little) {
        long value = 0;
        for (int i = 0; i < 4; i++) {
            int index = little ? offset + 3 - i : offset + i;
            value = (value << 8) | (data[index] & 0xFF);
        }
        return value;
    }
}
