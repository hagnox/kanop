// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.support;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.color.ColorSpace;
import java.awt.color.ICC_Profile;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.CRC32;
import java.util.zip.Deflater;
import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.ImageOutputStream;
import javax.imageio.stream.MemoryCacheImageOutputStream;

// Image files built on the fly for the photo scenarios, by name, with the JDK encoders.
public final class PhotoFixtures {

    public static final String SECRET = "kanop-secret-metadata";
    private static final Pattern ORIENTED = Pattern.compile("a four-colour JPEG of 200x100 with EXIF orientation (\\d)");

    private PhotoFixtures() {
    }

    public static byte[] named(String name) {
        Matcher oriented = ORIENTED.matcher(name);
        if (oriented.matches()) {
            return withExifOrientation(write(quadrants(200, 100), "jpeg"), Integer.parseInt(oriented.group(1)));
        }
        return switch (name) {
            case "a PNG of 600x400" -> png(600, 400);
            case "a PNG of 100x80" -> png(100, 80);
            case "a PNG with a text comment" -> withPngText(png(300, 300));
            case "a PNG with a compressed text bomb" -> withPngTextBomb(png(10, 10));
            case "a PNG of 5000x10" -> png(5000, 10);
            case "a JPEG of 400x200" -> jpeg(400, 200);
            case "a JPEG of 400x200 rotated by EXIF" -> withExifOrientation(jpeg(400, 200), 6);
            case "a JPEG of 2100x2100" -> jpeg(2100, 2100);
            case "a JPEG of 5000x10" -> jpeg(5000, 10);
            case "a progressive JPEG of 600x400" -> progressiveJpeg(600, 400);
            case "a progressive JPEG of 2100x2100" -> progressiveJpeg(2100, 2100);
            case "a JPEG with a colour profile and comments" -> withProfileAndComments(jpeg(400, 200));
            case "a WebP with metadata" -> webpWithMetadata(64, 48);
            case "a simple WebP" -> webp(null, chunk("VP8L", vp8l(20, 10)));
            case "an SVG image" -> ("<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"10\" height=\"10\">"
                    + "<script>alert(1)</script></svg>").getBytes(StandardCharsets.UTF_8);
            case "a GIF image" -> gif();
            case "an HTML page" -> "<html><script>alert(1)</script></html>".getBytes(StandardCharsets.UTF_8);
            case "a damaged PNG" -> Arrays.copyOf(png(100, 100), 60);
            case "an oversized PNG" -> Arrays.copyOf(png(10, 10), 2 * 1024 * 1024 + 1);
            case "an empty file" -> new byte[0];
            default -> throw new IllegalArgumentException(name);
        };
    }

    public static byte[] png(int width, int height) {
        return write(image(width, height, BufferedImage.TYPE_INT_ARGB), "png");
    }

    public static byte[] jpeg(int width, int height) {
        return write(image(width, height, BufferedImage.TYPE_INT_RGB), "jpeg");
    }

    // The JDK writer's default progressive mode: libjpeg's standard scan script (10 scans for colour).
    public static byte[] progressiveJpeg(int width, int height) {
        ImageWriter writer = ImageIO.getImageWritersByFormatName("jpeg").next();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (ImageOutputStream output = new MemoryCacheImageOutputStream(out)) {
            writer.setOutput(output);
            ImageWriteParam param = writer.getDefaultWriteParam();
            param.setProgressiveMode(ImageWriteParam.MODE_DEFAULT);
            writer.write(null, new IIOImage(image(width, height, BufferedImage.TYPE_INT_RGB), null, null), param);
        } catch (IOException exception) {
            throw new UncheckedIOException(exception);
        } finally {
            writer.dispose();
        }
        return out.toByteArray();
    }

    public static byte[] greyJpeg(int width, int height) {
        return write(image(width, height, BufferedImage.TYPE_BYTE_GRAY), "jpeg");
    }

    // The segments a camera or an editor adds: an sRGB ICC profile (APP2), Photoshop data (APP13), a comment.
    public static byte[] withProfileAndComments(byte[] jpeg) {
        byte[] secret = SECRET.getBytes(StandardCharsets.ISO_8859_1);
        byte[] profile = concat("ICC_PROFILE\0".getBytes(StandardCharsets.ISO_8859_1), new byte[] {1, 1},
                ICC_Profile.getInstance(ColorSpace.CS_sRGB).getData());
        return insertJpegSegments(jpeg, jpegSegment(0xE2, profile),
                jpegSegment(0xED, concat("Photoshop 3.0\0".getBytes(StandardCharsets.ISO_8859_1), secret)),
                jpegSegment(0xFE, secret));
    }

    public static byte[] jpegSegment(int marker, byte[] payload) {
        ByteBuffer segment = ByteBuffer.allocate(4 + payload.length);
        segment.put((byte) 0xFF).put((byte) marker).putShort((short) (payload.length + 2)).put(payload);
        return segment.array();
    }

    // Right after the APP0 (JFIF) segment the JDK writer puts first.
    public static byte[] insertJpegSegments(byte[] jpeg, byte[]... segments) {
        int app0End = 4 + ((jpeg[4] & 0xFF) << 8 | (jpeg[5] & 0xFF));
        return concat(Arrays.copyOfRange(jpeg, 0, app0End), concat(segments),
                Arrays.copyOfRange(jpeg, app0End, jpeg.length));
    }

    // One letter per colour (R, G, B, W): the nearest of the four quadrant colours.
    public static char colour(int rgb) {
        int r = (rgb >> 16) & 0xFF;
        int g = (rgb >> 8) & 0xFF;
        int b = rgb & 0xFF;
        if (r > 160 && g > 160 && b > 160) {
            return 'W';
        }
        return r >= g && r >= b ? 'R' : g >= b ? 'G' : 'B';
    }

    private static byte[] gif() {
        return write(image(10, 10, BufferedImage.TYPE_INT_RGB), "gif");
    }

    private static BufferedImage image(int width, int height, int type) {
        BufferedImage image = new BufferedImage(width, height, type);
        Graphics2D graphics = image.createGraphics();
        graphics.setColor(Color.ORANGE);
        graphics.fillRect(0, 0, width, height);
        graphics.setColor(Color.BLUE);
        graphics.fillRect(0, 0, width / 2, height / 2);
        graphics.dispose();
        return image;
    }

    // Top left red, top right green, bottom left blue, bottom right white.
    private static BufferedImage quadrants(int width, int height) {
        BufferedImage image = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        Graphics2D graphics = image.createGraphics();
        int halfWidth = width / 2;
        int halfHeight = height / 2;
        graphics.setColor(Color.RED);
        graphics.fillRect(0, 0, halfWidth, halfHeight);
        graphics.setColor(Color.GREEN);
        graphics.fillRect(halfWidth, 0, width - halfWidth, halfHeight);
        graphics.setColor(Color.BLUE);
        graphics.fillRect(0, halfHeight, halfWidth, height - halfHeight);
        graphics.setColor(Color.WHITE);
        graphics.fillRect(halfWidth, halfHeight, width - halfWidth, height - halfHeight);
        graphics.dispose();
        return image;
    }

    private static byte[] write(BufferedImage image, String format) {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            ImageIO.write(image, format, out);
            return out.toByteArray();
        } catch (IOException exception) {
            throw new UncheckedIOException(exception);
        }
    }

    private static byte[] withPngText(byte[] png) {
        return insertPngChunk(png, "tEXt", ("Comment\0" + SECRET).getBytes(StandardCharsets.ISO_8859_1));
    }

    // zTXt chunk whose 64 MB of text deflate to about 64 KB: it must be dropped before any reader inflates it.
    private static byte[] withPngTextBomb(byte[] png) {
        Deflater deflater = new Deflater(Deflater.BEST_COMPRESSION);
        byte[] zeros = new byte[1024 * 1024];
        ByteArrayOutputStream compressed = new ByteArrayOutputStream();
        byte[] buffer = new byte[64 * 1024];
        for (int i = 0; i < 64; i++) {
            deflater.setInput(zeros);
            while (!deflater.needsInput()) {
                compressed.write(buffer, 0, deflater.deflate(buffer));
            }
        }
        deflater.finish();
        while (!deflater.finished()) {
            compressed.write(buffer, 0, deflater.deflate(buffer));
        }
        deflater.end();
        byte[] keyword = (SECRET + "\0").getBytes(StandardCharsets.ISO_8859_1);
        return insertPngChunk(png, "zTXt", concat(keyword, new byte[] {0}, compressed.toByteArray()));
    }

    // Inserts a chunk right after IHDR (8-byte signature + 25-byte IHDR chunk).
    static byte[] insertPngChunk(byte[] png, String type, byte[] data) {
        ByteBuffer chunk = ByteBuffer.allocate(12 + data.length);
        chunk.putInt(data.length).put(type.getBytes(StandardCharsets.ISO_8859_1)).put(data);
        CRC32 crc = new CRC32();
        crc.update(chunk.array(), 4, 4 + data.length);
        chunk.putInt((int) crc.getValue());
        return concat(Arrays.copyOfRange(png, 0, 33), chunk.array(), Arrays.copyOfRange(png, 33, png.length));
    }

    // APP1 Exif segment (big-endian TIFF, one IFD entry: orientation) right after SOI, plus the secret.
    private static byte[] withExifOrientation(byte[] jpeg, int orientation) {
        byte[] secret = SECRET.getBytes(StandardCharsets.ISO_8859_1);
        ByteBuffer tiff = ByteBuffer.allocate(8 + 2 + 12 + 4 + secret.length).order(ByteOrder.BIG_ENDIAN);
        tiff.put((byte) 'M').put((byte) 'M').putShort((short) 42).putInt(8);
        tiff.putShort((short) 1);
        tiff.putShort((short) 0x0112).putShort((short) 3).putInt(1).putShort((short) orientation).putShort((short) 0);
        tiff.putInt(0).put(secret);
        byte[] exif = concat("Exif\0\0".getBytes(StandardCharsets.ISO_8859_1), tiff.array());
        return concat(Arrays.copyOfRange(jpeg, 0, 2), jpegSegment(0xE1, exif), Arrays.copyOfRange(jpeg, 2, jpeg.length));
    }

    // WebP container (VP8X with EXIF and ICC flags, VP8L header, EXIF chunk holding the secret): photos and
    // logos refuse WebP from its signature, so the image data is never read.
    private static byte[] webpWithMetadata(int width, int height) {
        return webp(vp8x(0x28, width, height), chunk("VP8L", vp8l(width, height)),
                chunk("EXIF", SECRET.getBytes(StandardCharsets.ISO_8859_1)));
    }

    private static byte[] vp8x(int flags, int width, int height) {
        ByteBuffer vp8x = ByteBuffer.allocate(10).order(ByteOrder.LITTLE_ENDIAN);
        vp8x.put((byte) flags).put(new byte[3]);
        putU24(vp8x, width - 1);
        putU24(vp8x, height - 1);
        return chunk("VP8X", vp8x.array());
    }

    private static byte[] vp8l(int width, int height) {
        ByteBuffer vp8l = ByteBuffer.allocate(6).order(ByteOrder.LITTLE_ENDIAN);
        vp8l.put((byte) 0x2F).putInt((width - 1) | (height - 1) << 14).put((byte) 0);
        return vp8l.array();
    }

    // extended is null for the simple format (image chunk only).
    private static byte[] webp(byte[] extended, byte[]... chunks) {
        byte[] body = extended == null ? concat(chunks) : concat(extended, concat(chunks));
        ByteBuffer header = ByteBuffer.allocate(12).order(ByteOrder.LITTLE_ENDIAN);
        header.put("RIFF".getBytes(StandardCharsets.ISO_8859_1)).putInt(body.length + 4)
                .put("WEBP".getBytes(StandardCharsets.ISO_8859_1));
        return concat(header.array(), body);
    }

    private static byte[] chunk(String fourCc, byte[] payload) {
        int padded = payload.length + (payload.length & 1);
        ByteBuffer chunk = ByteBuffer.allocate(8 + padded).order(ByteOrder.LITTLE_ENDIAN);
        chunk.put(fourCc.getBytes(StandardCharsets.ISO_8859_1)).putInt(payload.length).put(payload);
        return chunk.array();
    }

    private static void putU24(ByteBuffer buffer, int value) {
        buffer.put((byte) value).put((byte) (value >> 8)).put((byte) (value >> 16));
    }

    private static byte[] concat(byte[]... parts) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        for (byte[] part : parts) {
            out.writeBytes(part);
        }
        return out.toByteArray();
    }

    public static boolean contains(byte[] haystack, String needle) {
        byte[] bytes = needle.getBytes(StandardCharsets.ISO_8859_1);
        outer:
        for (int i = 0; i + bytes.length <= haystack.length; i++) {
            for (int j = 0; j < bytes.length; j++) {
                if (haystack[i + j] != bytes[j]) {
                    continue outer;
                }
            }
            return true;
        }
        return false;
    }
}
