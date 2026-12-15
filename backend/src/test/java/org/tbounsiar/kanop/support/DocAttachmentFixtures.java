// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.support;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;

/** Files uploaded as page attachments in the scenarios; anything else is looked up in {@link PhotoFixtures}. */
public final class DocAttachmentFixtures {

    public static final String DIAGRAM_SOURCE = "<mxfile host=\"embed.diagrams.net\"><diagram id=\"d\">"
            + "<mxGraphModel><root><mxCell id=\"0\"/></root></mxGraphModel></diagram></mxfile>";

    public static final byte[] PDF = ("%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n")
            .getBytes(StandardCharsets.US_ASCII);

    private DocAttachmentFixtures() {
    }

    public static byte[] named(String name) {
        return switch (name) {
            case "a draw.io diagram" -> diagram("1.0", "<rect width=\"120\" height=\"60\"/>"
                    + "<text x=\"60\" y=\"34\">Start</text>");
            case "a draw.io diagram with scripts" -> diagram("1.0", "<script>alert('svg')</script>"
                    + "<rect width=\"120\" height=\"60\" onclick=\"alert(1)\"/>"
                    + "<foreignObject><div xmlns=\"http://www.w3.org/1999/xhtml\">Start</div></foreignObject>"
                    + "<a href=\"javascript:alert(2)\"><text>link</text></a>");
            case "a draw.io diagram in XML 1.1" -> diagram("1.1", "<rect width=\"1\" height=\"1\"/>");
            case "a plain SVG" -> ("<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"10\" height=\"10\">"
                    + "<rect width=\"10\" height=\"10\"/></svg>").getBytes(StandardCharsets.UTF_8);
            case "a PDF" -> PDF;
            case "a text file" -> "Release notes\nCafé\n".getBytes(StandardCharsets.UTF_8);
            case "a file of 4 MB" -> Arrays.copyOf(PDF, 4 * 1024 * 1024);
            case "a file of 4 MB and 1 byte" -> Arrays.copyOf(PhotoFixtures.png(10, 10), 4 * 1024 * 1024 + 1);
            default -> PhotoFixtures.named(name);
        };
    }

    private static byte[] diagram(String xmlVersion, String drawing) {
        String source = DIAGRAM_SOURCE.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
                .replace("\"", "&quot;");
        return ("<?xml version=\"" + xmlVersion + "\" encoding=\"UTF-8\"?>"
                + "<svg xmlns=\"http://www.w3.org/2000/svg\" version=\"1.1\" width=\"121px\" height=\"61px\""
                + " viewBox=\"-0.5 -0.5 121 61\" content=\"" + source + "\">" + drawing + "</svg>")
                .getBytes(StandardCharsets.UTF_8);
    }
}
