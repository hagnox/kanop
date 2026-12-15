// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

// The limits RasterImages applies to what a header says, at their boundaries.
class RasterImagesTest {

    private static final int MAX_SIDE = 4096;

    @Test
    void acceptsEachSideUpToTheMaximum() {
        assertThatCode(() -> check(4096, 4096, false, 1)).doesNotThrowAnyException();
        assertThatThrownBy(() -> check(4097, 10, false, 1)).hasMessage("The image must not exceed 4096 x 4096 pixels");
        assertThatThrownBy(() -> check(10, 4097, false, 0)).isInstanceOf(RefusedImageException.class);
    }

    @Test
    void holdsTheWholeImageOnlyUpToFourMegapixels() {
        assertThatCode(() -> check(2048, 2048, true, 10)).doesNotThrowAnyException();
        assertThatCode(() -> check(4096, 1024, true, 10)).doesNotThrowAnyException();
        assertThatThrownBy(() -> check(2049, 2048, true, 10))
                .hasMessage("A progressive JPEG must not exceed 4 megapixels");
        assertThatCode(() -> check(2049, 2048, false, 1)).doesNotThrowAnyException();
    }

    @Test
    void capsTheScansOfAJpeg() {
        assertThatCode(() -> check(100, 100, true, RasterImages.MAX_JPEG_SCANS)).doesNotThrowAnyException();
        assertThatThrownBy(() -> check(100, 100, true, RasterImages.MAX_JPEG_SCANS + 1))
                .hasMessage("A JPEG must not hold more than 32 scans");
    }

    private static void check(int width, int height, boolean wholeImage, int scans) {
        RasterImages.checkLimits(new RasterImages.Source(new byte[0], width, height, wholeImage, scans), MAX_SIDE);
    }
}
