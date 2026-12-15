// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import org.tbounsiar.kanop.support.PhotoFixtures;

class JpegSegmentsTest {

    @Test
    void readsTheFrameOfABaselineJpeg() {
        JpegSegments.Frame frame = JpegSegments.parse(PhotoFixtures.jpeg(300, 200)).orElseThrow().frame();

        assertThat(frame).isEqualTo(new JpegSegments.Frame(300, 200, 3, false, 1));
        assertThat(frame.holdsWholeImage()).isFalse();
    }

    @Test
    void countsTheScansOfAProgressiveJpeg() {
        JpegSegments.Frame frame = JpegSegments.parse(PhotoFixtures.progressiveJpeg(300, 200)).orElseThrow().frame();

        assertThat(frame.progressive()).isTrue();
        assertThat(frame.scans()).isEqualTo(10);
        assertThat(frame.holdsWholeImage()).isTrue();
    }

    @Test
    void readsAGreyJpeg() {
        assertThat(JpegSegments.parse(PhotoFixtures.greyJpeg(40, 30)).orElseThrow().frame())
                .isEqualTo(new JpegSegments.Frame(40, 30, 1, false, 1));
    }

    @Test
    void dropsColourProfilesApplicationDataAndCommentsButKeepsJfifAndExif() throws IOException {
        byte[] original = PhotoFixtures.insertJpegSegments(PhotoFixtures.progressiveJpeg(120, 80),
                PhotoFixtures.jpegSegment(0xE1, "Exif\0\0MM".getBytes(StandardCharsets.ISO_8859_1)),
                PhotoFixtures.jpegSegment(0xEF, PhotoFixtures.SECRET.getBytes(StandardCharsets.ISO_8859_1)));
        byte[] jpeg = PhotoFixtures.withProfileAndComments(original);

        byte[] stripped = JpegSegments.parse(jpeg).orElseThrow().stripped();

        assertThat(markers(jpeg)).contains(0xE2, 0xED, 0xEF, 0xFE);
        assertThat(markers(stripped)).doesNotContain(0xE2, 0xED, 0xEF, 0xFE).contains(0xE0, 0xE1, 0xC2, 0xDA);
        assertThat(PhotoFixtures.contains(stripped, PhotoFixtures.SECRET)).isFalse();
        assertThat(pixels(stripped)).isEqualTo(pixels(original));
    }

    @Test
    void stripsBetweenTheScansToo() {
        byte[] progressive = PhotoFixtures.progressiveJpeg(64, 64);
        int secondScan = indexOfMarker(progressive, 0xDA, 2);
        byte[] comment = PhotoFixtures.jpegSegment(0xFE, PhotoFixtures.SECRET.getBytes(StandardCharsets.ISO_8859_1));
        byte[] jpeg = concat(Arrays.copyOf(progressive, secondScan), comment,
                Arrays.copyOfRange(progressive, secondScan, progressive.length));

        JpegSegments.Parsed parsed = JpegSegments.parse(jpeg).orElseThrow();

        assertThat(parsed.stripped()).isEqualTo(progressive);
        assertThat(parsed.frame().scans()).isEqualTo(10);
    }

    @Test
    void dropsWhatFollowsTheEndOfImage() {
        byte[] jpeg = PhotoFixtures.jpeg(20, 20);

        byte[] stripped = JpegSegments.parse(concat(jpeg, PhotoFixtures.png(4, 4))).orElseThrow().stripped();

        assertThat(stripped).isEqualTo(jpeg);
    }

    @Test
    void refusesATruncatedJpeg() {
        byte[] jpeg = PhotoFixtures.jpeg(100, 100);

        assertThat(JpegSegments.parse(Arrays.copyOf(jpeg, jpeg.length - 2))).isEmpty();
        assertThat(JpegSegments.parse(Arrays.copyOf(jpeg, 30))).isEmpty();
        assertThat(JpegSegments.parse(Arrays.copyOf(jpeg, 3))).isEmpty();
    }

    @Test
    void refusesAFrameTheDecoderDoesNotSupport() {
        byte[] lossless = PhotoFixtures.jpeg(20, 20);
        lossless[indexOfMarker(lossless, 0xC0, 1) + 1] = (byte) 0xC3;

        assertThat(JpegSegments.parse(lossless)).isEmpty();
    }

    @Test
    void refusesAPngOrAnEmptyFile() {
        assertThat(JpegSegments.parse(PhotoFixtures.png(4, 4))).isEmpty();
        assertThat(JpegSegments.parse(new byte[0])).isEmpty();
    }

    // Marker codes of the segments before and between the scans (entropy-coded data skipped).
    private static List<Integer> markers(byte[] jpeg) {
        List<Integer> markers = new ArrayList<>();
        int offset = 2;
        while (offset + 4 <= jpeg.length) {
            int marker = jpeg[offset + 1] & 0xFF;
            if (marker == 0xD9) {
                break;
            }
            markers.add(marker);
            offset += 2 + ((jpeg[offset + 2] & 0xFF) << 8 | (jpeg[offset + 3] & 0xFF));
            if (marker == 0xDA) {
                offset = nextMarker(jpeg, offset);
            }
        }
        return markers;
    }

    private static int nextMarker(byte[] jpeg, int from) {
        for (int i = from; i + 1 < jpeg.length; i++) {
            int next = jpeg[i + 1] & 0xFF;
            if ((jpeg[i] & 0xFF) == 0xFF && next != 0 && (next < 0xD0 || next > 0xD7)) {
                return i;
            }
        }
        return jpeg.length;
    }

    // Offset of the nth segment with that marker.
    private static int indexOfMarker(byte[] jpeg, int marker, int nth) {
        int seen = 0;
        int offset = 2;
        while (offset + 4 <= jpeg.length) {
            int current = jpeg[offset + 1] & 0xFF;
            if (current == marker && ++seen == nth) {
                return offset;
            }
            offset += 2 + ((jpeg[offset + 2] & 0xFF) << 8 | (jpeg[offset + 3] & 0xFF));
            if (current == 0xDA) {
                offset = nextMarker(jpeg, offset);
            }
        }
        throw new IllegalArgumentException("No marker " + marker);
    }

    private static int[] pixels(byte[] jpeg) throws IOException {
        BufferedImage image = ImageIO.read(new ByteArrayInputStream(jpeg));
        return image.getRGB(0, 0, image.getWidth(), image.getHeight(), null, 0, image.getWidth());
    }

    private static byte[] concat(byte[]... parts) {
        java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
        for (byte[] part : parts) {
            out.writeBytes(part);
        }
        return out.toByteArray();
    }
}
