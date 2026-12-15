// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.nio.ByteBuffer;
import java.nio.CharBuffer;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.CoderResult;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.List;

// The type of an attached file, read from its first bytes, never from the client's header or the file name. It is
// only shown and sent as Content-Type of a download (with nosniff and a sandbox policy), so an unknown file is
// simply application/octet-stream. Text types are never guessed as HTML or SVG: a browser could render those.
final class FileTypes {

    static final String UNKNOWN = "application/octet-stream";

    private record Signature(int offset, byte[] magic, String type) {
    }

    private static final List<Signature> SIGNATURES = List.of(
            new Signature(0, ascii("%PDF-"), "application/pdf"),
            new Signature(0, new byte[] {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n'}, "image/png"),
            new Signature(0, new byte[] {(byte) 0xff, (byte) 0xd8, (byte) 0xff}, "image/jpeg"),
            new Signature(0, ascii("GIF87a"), "image/gif"),
            new Signature(0, ascii("GIF89a"), "image/gif"),
            new Signature(8, ascii("WEBP"), "image/webp"),
            new Signature(0, new byte[] {'P', 'K', 3, 4}, "application/zip"),
            new Signature(0, new byte[] {0x1f, (byte) 0x8b}, "application/gzip"),
            new Signature(0, new byte[] {(byte) 0xd0, (byte) 0xcf, 0x11, (byte) 0xe0}, "application/x-ole-storage"),
            new Signature(4, ascii("ftyp"), "video/mp4"));

    private static final int TEXT_SAMPLE = 8192;

    private FileTypes() {
    }

    static String detect(byte[] bytes) {
        for (Signature signature : SIGNATURES) {
            if (startsWith(bytes, signature.offset(), signature.magic())
                    && (!"image/webp".equals(signature.type()) || startsWith(bytes, 0, ascii("RIFF")))) {
                return signature.type();
            }
        }
        return isText(bytes) ? "text/plain" : UNKNOWN;
    }

    private static boolean startsWith(byte[] bytes, int offset, byte[] magic) {
        return bytes.length >= offset + magic.length
                && Arrays.equals(bytes, offset, offset + magic.length, magic, 0, magic.length);
    }

    // UTF-8 without NUL in the first 8 KiB; a sample cut in the middle of a character still counts as text.
    private static boolean isText(byte[] bytes) {
        int length = Math.min(bytes.length, TEXT_SAMPLE);
        for (int index = 0; index < length; index++) {
            if (bytes[index] == 0) {
                return false;
            }
        }
        CoderResult result = StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT)
                .onUnmappableCharacter(CodingErrorAction.REPORT)
                .decode(ByteBuffer.wrap(bytes, 0, length), CharBuffer.allocate(length), length == bytes.length);
        return !result.isError();
    }

    private static byte[] ascii(String text) {
        return text.getBytes(StandardCharsets.US_ASCII);
    }
}
