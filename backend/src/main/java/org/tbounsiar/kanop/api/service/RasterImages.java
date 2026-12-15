// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Iterator;
import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageReadParam;
import javax.imageio.ImageReader;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.ImageInputStream;
import javax.imageio.stream.ImageOutputStream;
import javax.imageio.stream.MemoryCacheImageInputStream;
import javax.imageio.stream.MemoryCacheImageOutputStream;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

// Decodes a PNG or JPEG and encodes it again in the same format, so no metadata survives: user photos, SSO
// pictures and branding images. Every limit is checked on the header before any pixel is decoded; the PNG
// keeps only its image chunks (PngChunks), the JPEG loses its APP2-APP15 and COM segments (JpegSegments) and
// has its EXIF orientation applied. Decodes run under DecodePermits.
@Component
@RequiredArgsConstructor
class RasterImages {

    // A progressive (or multi-scan) JPEG makes the JDK decoder hold the coefficients of the whole image in
    // native memory: 2 bytes per coefficient, up to 6 bytes per pixel without chroma subsampling, so 24 MB at
    // 4 megapixels against 100 MB at 4096 x 4096. Ordinary progressive files (web exports) stay below it.
    static final int MAX_WHOLE_IMAGE_PIXELS = 2048 * 2048;
    // Each scan is one more pass over that buffer. libjpeg's standard progressive script has 10 scans for
    // colour and 6 for grey, optimising encoders a few more.
    static final int MAX_JPEG_SCANS = 32;
    private static final float JPEG_QUALITY = 0.9f;

    private final DecodePermits permits;

    // What the header says, read without decoding; bytes are the ones the decoder will see.
    record Source(byte[] bytes, int width, int height, boolean wholeImage, int scans) {
    }

    private record Box(int width, int height) {

        // At most 1: images are never enlarged.
        double ratio(int sourceWidth, int sourceHeight) {
            return Math.min(1.0, Math.min((double) width / sourceWidth, (double) height / sourceHeight));
        }

        // Read every step-th pixel: still at least twice the target size, for the smooth scaling below.
        int subsampling(int sourceWidth, int sourceHeight) {
            return Math.max(1, Math.max(sourceWidth / (2 * width), sourceHeight / (2 * height)));
        }
    }

    // Scaled down to fit outputSide. RefusedImageException when the image is damaged or over a limit,
    // RetryLaterException when every decoder stays busy.
    SanitizedImage reencode(byte[] bytes, RasterType type, int maxSourceSide, int outputSide) {
        return reencode(bytes, type, maxSourceSide, outputSide, outputSide);
    }

    // Scaled down to fit a box of outputWidth x outputHeight, keeping its proportions.
    SanitizedImage reencode(byte[] bytes, RasterType type, int maxSourceSide, int outputWidth, int outputHeight) {
        Source source = type == RasterType.PNG ? png(bytes) : jpeg(bytes);
        checkLimits(source, maxSourceSide);
        Box box = new Box(outputWidth, outputHeight);
        byte[] encoded = permits.run(() -> decodeAndEncode(source, type, box));
        if (encoded == null) {
            throw RefusedImageException.damaged();
        }
        return new SanitizedImage(encoded, type.mediaType());
    }

    static void checkLimits(Source source, int maxSide) {
        if (source.width() > maxSide || source.height() > maxSide) {
            throw new RefusedImageException("The image must not exceed " + maxSide + " x " + maxSide + " pixels");
        }
        if (source.scans() > MAX_JPEG_SCANS) {
            throw new RefusedImageException("A JPEG must not hold more than " + MAX_JPEG_SCANS + " scans");
        }
        if (source.wholeImage() && (long) source.width() * source.height() > MAX_WHOLE_IMAGE_PIXELS) {
            throw new RefusedImageException("A progressive JPEG must not exceed "
                    + MAX_WHOLE_IMAGE_PIXELS / (1024 * 1024) + " megapixels");
        }
    }

    private static Source png(byte[] bytes) {
        byte[] kept = PngChunks.keepImageChunks(bytes);
        if (kept == null) {
            throw RefusedImageException.damaged();
        }
        long width = PngChunks.width(kept);
        long height = PngChunks.height(kept);
        if (width <= 0 || height <= 0 || width > Integer.MAX_VALUE || height > Integer.MAX_VALUE) {
            throw RefusedImageException.damaged();
        }
        return new Source(kept, (int) width, (int) height, false, 0);
    }

    private static Source jpeg(byte[] bytes) {
        JpegSegments.Parsed parsed = JpegSegments.parse(bytes).orElseThrow(RefusedImageException::damaged);
        JpegSegments.Frame frame = parsed.frame();
        return new Source(parsed.stripped(), frame.width(), frame.height(), frame.holdsWholeImage(), frame.scans());
    }

    // null when the decoder fails or reads another size than the header.
    private static byte[] decodeAndEncode(Source source, RasterType type, Box box) {
        try {
            BufferedImage image = scale(decode(source, type, box), type == RasterType.PNG, box);
            if (type == RasterType.JPEG) {
                image = JpegOrientation.apply(image, JpegOrientation.read(source.bytes()));
            }
            return write(image, type);
        } catch (IOException | RuntimeException exception) {
            return null;
        }
    }

    // Only the JDK reader of the sniffed format is used; large images are subsampled while reading so the
    // decoded image never fills the heap.
    private static BufferedImage decode(Source source, RasterType type, Box box) throws IOException {
        Iterator<ImageReader> readers = ImageIO.getImageReadersByFormatName(type.imageIoFormat());
        if (!readers.hasNext()) {
            throw new IOException("No reader");
        }
        ImageReader reader = readers.next();
        try (ImageInputStream input = new MemoryCacheImageInputStream(new ByteArrayInputStream(source.bytes()))) {
            reader.setInput(input, true, true);
            if (reader.getWidth(0) != source.width() || reader.getHeight(0) != source.height()) {
                throw new IOException("Size differs from the header");
            }
            ImageReadParam param = reader.getDefaultReadParam();
            int step = box.subsampling(source.width(), source.height());
            param.setSourceSubsampling(step, step, 0, 0);
            return reader.read(0, param);
        } finally {
            reader.dispose();
        }
    }

    // Always redrawn into a plain RGB or ARGB image, which also normalises palettes, grey levels and
    // 16-bit channels before encoding. Halving steps keep bilinear filtering smooth on large reductions.
    private static BufferedImage scale(BufferedImage source, boolean alpha, Box box) {
        int type = alpha ? BufferedImage.TYPE_INT_ARGB : BufferedImage.TYPE_INT_RGB;
        double ratio = box.ratio(source.getWidth(), source.getHeight());
        int targetWidth = Math.max(1, (int) Math.round(source.getWidth() * ratio));
        int targetHeight = Math.max(1, (int) Math.round(source.getHeight() * ratio));
        BufferedImage current = source;
        while (current.getWidth() / 2 >= targetWidth && current.getHeight() / 2 >= targetHeight) {
            current = draw(current, current.getWidth() / 2, current.getHeight() / 2, type);
        }
        return draw(current, targetWidth, targetHeight, type);
    }

    private static BufferedImage draw(BufferedImage source, int width, int height, int type) {
        BufferedImage target = new BufferedImage(width, height, type);
        Graphics2D graphics = target.createGraphics();
        try {
            graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            graphics.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
            graphics.drawImage(source, 0, 0, width, height, null);
        } finally {
            graphics.dispose();
        }
        return target;
    }

    // In-memory streams: ImageIO's default would spill to a temporary file.
    private static byte[] write(BufferedImage image, RasterType type) throws IOException {
        ImageWriter writer = ImageIO.getImageWritersByFormatName(type.imageIoFormat()).next();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (ImageOutputStream output = new MemoryCacheImageOutputStream(out)) {
            writer.setOutput(output);
            ImageWriteParam param = writer.getDefaultWriteParam();
            if (type == RasterType.JPEG) {
                param.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
                param.setCompressionQuality(JPEG_QUALITY);
            }
            writer.write(null, new IIOImage(image, null, null), param);
        } finally {
            writer.dispose();
        }
        return out.toByteArray();
    }
}
