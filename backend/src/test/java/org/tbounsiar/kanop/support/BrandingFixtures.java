// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.support;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Random;
import javax.imageio.ImageIO;

// Branding folder files: SVG files, hostile ones included, and the raster sizes around the branding limits. Any
// other name is a photo fixture.
public final class BrandingFixtures {

    private static final String SVG_OPEN = "<svg xmlns=\"http://www.w3.org/2000/svg\" "
            + "xmlns:xlink=\"http://www.w3.org/1999/xlink\" viewBox=\"0 0 120 40\">";

    private BrandingFixtures() {
    }

    public static byte[] named(String name) {
        return switch (name) {
            case "a PNG of 2048x16" -> PhotoFixtures.png(2048, 16);
            case "a PNG of 2048x2048" -> PhotoFixtures.png(2048, 2048);
            // One bit per pixel of noise: about 280 KB, several MB once redrawn in colour.
            case "a noisy black and white PNG of 1500x1500" -> noise(1500, 1500, BufferedImage.TYPE_BYTE_BINARY);
            // Fits the mail size as it is, and too heavy for a mail.
            case "a noisy PNG of 480x96" -> noise(480, 96, BufferedImage.TYPE_INT_ARGB);
            case "a PNG of 2049x16" -> PhotoFixtures.png(2049, 16);
            case "a PNG just over 512 KB" -> Arrays.copyOf(PhotoFixtures.png(10, 10), 512 * 1024 + 1);
            case "a PNG holding a script" -> PhotoFixtures.insertPngChunk(PhotoFixtures.png(40, 40), "tEXt",
                    ("Comment\0<svg onload=alert(1)><script>alert('png')</script></svg>")
                            .getBytes(StandardCharsets.ISO_8859_1));
            case "a clean SVG" -> utf8("""
                    <?xml version="1.0" encoding="UTF-8"?>
                    <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" \
                    viewBox="0 0 120 40" width="120" height="40">
                      <defs>
                        <linearGradient id="brand"><stop offset="0" stop-color="#1a73e8"/>\
                    <stop offset="1" stop-color="#0b3d91"/></linearGradient>
                        <style>.word { fill: url(#brand); font-family: sans-serif; }</style>
                      </defs>
                      <title>Acme</title>
                      <rect id="mark" width="40" height="40" rx="8" fill="url('#brand')"/>
                      <use xlink:href="#mark" x="44"/>
                      <text class="word" x="90" y="28" style="font-weight: bold">Acme &amp; Co</text>
                    </svg>
                    """);
            case "an SVG with scripts" -> svg("""
                    <script>alert('svg')</script>
                    <script type="text/ecmascript"><![CDATA[alert(2)]]></script>
                    <rect width="10" height="10"/>
                    """);
            case "an SVG with event handlers" -> utf8("""
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" onload="alert(1)">
                    <rect width="10" height="10" onclick="alert(2)" onmouseover="alert(3)" ONFOCUS="alert(4)"/>
                    <animate attributeName="href" to="javascript:alert(5)"/>
                    <set attributeName="onclick" to="alert(6)"/>
                    </svg>
                    """);
            case "an SVG with external links" -> svg("""
                    <use href="https://evil.example/sprite.svg#icon"/>
                    <use xlink:href="//evil.example/x.svg#a"/>
                    <use href="sprite.svg#relative"/>
                    <image href="https://evil.example/track.png" width="1" height="1"/>
                    <a href="https://evil.example/"><rect width="5" height="5"/></a>
                    <filter id="f"><feImage href="https://evil.example/f.png"/></filter>
                    <rect id="local" width="1" height="1"/>
                    <use href="#local" x="2"/>
                    """);
            case "an SVG with javascript links" -> svg("""
                    <a href="javascript:alert(1)"><rect width="5" height="5"/></a>
                    <use href="javascript:alert(2)"/>
                    <use xlink:href=" javascript:alert(3)"/>
                    """);
            case "an SVG with a foreign object" -> svg("""
                    <foreignObject width="100" height="100">
                      <body xmlns="http://www.w3.org/1999/xhtml"><iframe src="https://evil.example/"></iframe>\
                    <script>alert(1)</script></body>
                    </foreignObject>
                    <rect width="5" height="5"/>
                    """);
            case "an SVG with external styles" -> svg("""
                    <style>@import url(https://evil.example/a.css); rect { fill: red }</style>
                    <style>@import "https://evil.example/b.css";</style>
                    <style>rect { fill: u\\72l(https://evil.example/escaped) }</style>
                    <rect width="1" height="1" style="fill: url(https://evil.example/p.svg#x)"/>
                    <rect width="1" height="1" style="background-image: image-set('https://evil.example/i.png' 1x)"/>
                    <rect width="1" height="1" fill="url(https://evil.example/paint#x)"/>
                    <rect width="1" height="1" fill="url(#ok) url(https://evil.example/second)"/>
                    <rect width="2" height="2" style="fill: url(#ok)"/>
                    """);
            case "an SVG with data URLs" -> svg("""
                    <image href="data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=" width="1" height="1"/>
                    <use href="data:image/svg+xml,%3Csvg%3E%3C/svg%3E#a"/>
                    <rect width="1" height="1" style="fill: url(data:image/png;base64,AAAA)"/>
                    <rect width="1" height="1" class="DATA:x"/>
                    """);
            case "an SVG with a DOCTYPE entity" -> utf8("""
                    <?xml version="1.0"?>
                    <!DOCTYPE svg [<!ENTITY xxe SYSTEM "file:///etc/passwd">]>
                    <svg xmlns="http://www.w3.org/2000/svg"><text>&xxe;</text></svg>
                    """);
            case "an SVG with an entity expansion bomb" -> utf8("""
                    <?xml version="1.0"?>
                    <!DOCTYPE svg [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;&a;&a;&a;&a;&a;&a;&a;">\
                    <!ENTITY c "&b;&b;&b;&b;&b;&b;&b;&b;&b;&b;"><!ENTITY d "&c;&c;&c;&c;&c;&c;&c;&c;&c;&c;">]>
                    <svg xmlns="http://www.w3.org/2000/svg"><text>&d;&d;&d;&d;&d;&d;&d;&d;&d;&d;</text></svg>
                    """);
            case "an SVG with an external DTD" -> utf8("""
                    <?xml version="1.0"?>
                    <!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">
                    <svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1"/></svg>
                    """);
            case "an SVG with a style sheet instruction" -> utf8("""
                    <?xml version="1.0"?>
                    <?xml-stylesheet type="text/css" href="https://evil.example/s.css"?>
                    <svg xmlns="http://www.w3.org/2000/svg"><!-- a comment --><rect width="1" height="1"/></svg>
                    """);
            case "an SVG that is not well-formed" -> utf8("<svg xmlns=\"http://www.w3.org/2000/svg\"><rect></svg>");
            case "an SVG followed by other data" -> concat(named("a clean SVG"), PhotoFixtures.png(4, 4));
            case "an XHTML page holding an SVG" -> utf8("""
                    <html xmlns="http://www.w3.org/1999/xhtml"><body>
                    <svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1"/></svg>
                    <script>alert(1)</script></body></html>
                    """);
            case "an SVG nested too deep" -> svg("<g>".repeat(70) + "<rect width=\"1\" height=\"1\"/>"
                    + "</g>".repeat(70));
            case "an SVG with a 12-level use chain" -> svg(useChain(12));
            case "an SVG with a huge numOctaves" -> svg("""
                    <filter id="noise"><feTurbulence baseFrequency="0.9" numOctaves="1000000"/></filter>
                    <rect width="120" height="40" filter="url(#noise)"/>
                    """);
            case "an XML 1.1 SVG" -> utf8("""
                    <?xml version="1.1" encoding="UTF-8"?>
                    <svg xmlns="http://www.w3.org/2000/svg"><text>&#1;&#x85;</text></svg>
                    """);
            // Each > is written back as &gt;: 180 KB in, 720 KB out.
            case "an SVG whose text grows past 512 KB once rebuilt" -> svg("<text>" + ">".repeat(180_000) + "</text>");
            case "an SVG with modest filters and uses" -> svg("""
                    <filter id="soft"><feTurbulence numOctaves="4"/><feGaussianBlur stdDeviation="2 3"/>
                    <feMorphology radius="1"/><feConvolveMatrix order="3" kernelMatrix="0 1 0 1 1 1 0 1 0"/></filter>
                    <symbol id="dot"><circle r="2"/></symbol>
                    <use href="#dot" x="4"/><use href="#dot" x="8"/>
                    <rect width="10" height="10" filter="url(#soft)"/>
                    """);
            default -> PhotoFixtures.named(name);
        };
    }

    // Each level draws the previous one twice: 2^levels copies of the first rectangle.
    private static String useChain(int levels) {
        StringBuilder body = new StringBuilder("<defs><rect id=\"l0\" width=\"1\" height=\"1\"/>");
        for (int level = 1; level <= levels; level++) {
            body.append("<g id=\"l").append(level).append("\"><use href=\"#l").append(level - 1)
                    .append("\"/><use href=\"#l").append(level - 1).append("\" x=\"1\"/></g>");
        }
        return body.append("</defs><use href=\"#l").append(levels).append("\"/>").toString();
    }

    private static byte[] noise(int width, int height, int type) {
        BufferedImage image = new BufferedImage(width, height, type);
        Random random = new Random(42);
        for (int y = 0; y < height; y++) {
            for (int x = 0; x < width; x++) {
                image.setRGB(x, y, random.nextInt() | 0xff000000);
            }
        }
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try {
            ImageIO.write(image, "png", out);
        } catch (IOException exception) {
            throw new UncheckedIOException(exception);
        }
        return out.toByteArray();
    }

    private static byte[] svg(String body) {
        return utf8(SVG_OPEN + body + "</svg>");
    }

    private static byte[] utf8(String text) {
        return text.getBytes(StandardCharsets.UTF_8);
    }

    private static byte[] concat(byte[] first, byte[] second) {
        byte[] result = Arrays.copyOf(first, first.length + second.length);
        System.arraycopy(second, 0, result, first.length, second.length);
        return result;
    }
}
