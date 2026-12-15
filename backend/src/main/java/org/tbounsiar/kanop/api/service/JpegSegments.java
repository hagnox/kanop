// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.io.ByteArrayOutputStream;
import java.util.Optional;

// One pass over the markers of a JPEG, without decoding anything: reads the frame header, counts the scans and
// copies the file without its APP2-APP15 and COM segments (colour profiles, editor data, comments), so the
// decoder never parses them. APP0 (JFIF) and APP1 (EXIF, read for the orientation) are kept; data after EOI
// is dropped. Linear in the file size.
final class JpegSegments {

    private static final int SOI = 0xD8;
    private static final int EOI = 0xD9;
    private static final int SOS = 0xDA;
    private static final int APP2 = 0xE2;
    private static final int APP15 = 0xEF;
    private static final int COM = 0xFE;

    // Huffman coded baseline (SOF0), extended sequential (SOF1) and progressive (SOF2) frames: what the JDK
    // decoder supports.
    record Frame(int width, int height, int components, boolean progressive, int scans) {

        // The decoder keeps the coefficients of the whole image when the data comes in several scans:
        // always for a progressive JPEG, and for a sequential one whose components are in separate scans.
        boolean holdsWholeImage() {
            return progressive || scans > 1;
        }
    }

    record Parsed(Frame frame, byte[] stripped) {
    }

    private JpegSegments() {
    }

    // Empty when the structure is broken (truncated, no frame before the first scan, no EOI), when the frame
    // is not one of the three above, or when it has no size or other than 1 or 3 components.
    static Optional<Parsed> parse(byte[] jpeg) {
        if (jpeg.length < 4 || (jpeg[0] & 0xFF) != 0xFF || (jpeg[1] & 0xFF) != SOI) {
            return Optional.empty();
        }
        ByteArrayOutputStream kept = new ByteArrayOutputStream(jpeg.length);
        kept.write(jpeg, 0, 2);
        Frame frame = null;
        int scans = 0;
        int offset = 2;
        while (true) {
            offset = skipFill(jpeg, offset);
            if (offset + 2 > jpeg.length || (jpeg[offset] & 0xFF) != 0xFF) {
                return Optional.empty();
            }
            int marker = jpeg[offset + 1] & 0xFF;
            if (marker == EOI) {
                kept.write(jpeg, offset, 2);
                break;
            }
            if (offset + 4 > jpeg.length) {
                return Optional.empty();
            }
            int end = offset + 2 + u16(jpeg, offset + 2);
            if (end < offset + 4 || end > jpeg.length) {
                return Optional.empty();
            }
            if (isFrame(marker)) {
                if (frame != null || !isSupportedFrame(marker)) {
                    return Optional.empty();
                }
                frame = frame(jpeg, offset, end, marker);
                if (frame == null) {
                    return Optional.empty();
                }
            }
            if (marker == SOS) {
                if (frame == null) {
                    return Optional.empty();
                }
                scans++;
                kept.write(jpeg, offset, end - offset);
                int dataEnd = entropyCodedEnd(jpeg, end);
                kept.write(jpeg, end, dataEnd - end);
                offset = dataEnd;
                continue;
            }
            if (!isStripped(marker)) {
                kept.write(jpeg, offset, end - offset);
            }
            offset = end;
        }
        if (frame == null || scans == 0) {
            return Optional.empty();
        }
        Frame counted = new Frame(frame.width(), frame.height(), frame.components(), frame.progressive(), scans);
        return Optional.of(new Parsed(counted, kept.toByteArray()));
    }

    // SOF0-SOF15 except DHT (C4), JPG (C8) and DAC (CC), which share the range.
    private static boolean isFrame(int marker) {
        return marker >= 0xC0 && marker <= 0xCF && marker != 0xC4 && marker != 0xC8 && marker != 0xCC;
    }

    private static boolean isSupportedFrame(int marker) {
        return marker == 0xC0 || marker == 0xC1 || marker == 0xC2;
    }

    private static boolean isStripped(int marker) {
        return (marker >= APP2 && marker <= APP15) || marker == COM;
    }

    // Frame header: precision (1), height (2), width (2), component count (1), 3 bytes per component.
    private static Frame frame(byte[] jpeg, int offset, int end, int marker) {
        int payload = offset + 4;
        if (end - payload < 6) {
            return null;
        }
        int height = u16(jpeg, payload + 1);
        int width = u16(jpeg, payload + 3);
        int components = jpeg[payload + 5] & 0xFF;
        if (width == 0 || height == 0 || (components != 1 && components != 3)
                || end - payload != 6 + 3 * components) {
            return null;
        }
        return new Frame(width, height, components, marker == 0xC2, 0);
    }

    // Scan data runs up to the next marker: 0xFF followed by anything but 0x00 (a stuffed 0xFF byte), a
    // restart marker (RST0-RST7) or another 0xFF (fill).
    private static int entropyCodedEnd(byte[] jpeg, int start) {
        int offset = start;
        while (offset + 1 < jpeg.length) {
            if ((jpeg[offset] & 0xFF) == 0xFF) {
                int next = jpeg[offset + 1] & 0xFF;
                if (next != 0x00 && next != 0xFF && (next < 0xD0 || next > 0xD7)) {
                    return offset;
                }
                if (next != 0xFF) {
                    offset++;
                }
            }
            offset++;
        }
        return jpeg.length;
    }

    // Any number of 0xFF fill bytes may precede a marker.
    private static int skipFill(byte[] jpeg, int offset) {
        int position = offset;
        while (position + 1 < jpeg.length && (jpeg[position] & 0xFF) == 0xFF && (jpeg[position + 1] & 0xFF) == 0xFF) {
            position++;
        }
        return position;
    }

    private static int u16(byte[] data, int offset) {
        return (data[offset] & 0xFF) << 8 | (data[offset + 1] & 0xFF);
    }
}
