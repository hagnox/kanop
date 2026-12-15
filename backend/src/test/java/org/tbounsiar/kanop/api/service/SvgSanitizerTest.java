// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;

// The drawing budgets of SvgSanitizer at their boundaries.
class SvgSanitizerTest {

    private static final String NESTED_USE = "A use element must not point at another use or at an element holding one";

    @Test
    void keepsUpTo4096Elements() {
        assertThatCode(() -> sanitize("<rect/>".repeat(4095))).doesNotThrowAnyException();
        assertThatThrownBy(() -> sanitize("<rect/>".repeat(4096)))
                .isInstanceOf(RefusedImageException.class)
                .hasMessage("The SVG must not hold more than 4096 elements");
    }

    @Test
    void keepsUpTo256UseElements() {
        assertThatCode(() -> sanitize("<rect id=\"r\"/>" + "<use href=\"#r\"/>".repeat(256)))
                .doesNotThrowAnyException();
        assertThatThrownBy(() -> sanitize("<rect id=\"r\"/>" + "<use href=\"#r\"/>".repeat(257)))
                .hasMessage("The SVG must not hold more than 256 use elements");
    }

    // A group of 64 elements: 65 written elements before the uses, each use draws 1 + 64 more.
    @Test
    void drawsUpTo16384ElementsUseCopiesIncluded() {
        String group = "<g id=\"g\">" + "<rect/>".repeat(63) + "</g>";
        assertThatCode(() -> sanitize(group + "<use href=\"#g\"/>".repeat(251))).doesNotThrowAnyException();
        assertThatThrownBy(() -> sanitize(group + "<use href=\"#g\"/>".repeat(252)))
                .hasMessage("The SVG must not draw more than 16384 elements, use copies included");
    }

    @Test
    void refusesAUseOfAnotherUse() {
        assertThatThrownBy(() -> sanitize("<rect id=\"r\"/><use id=\"u\" href=\"#r\"/><use href=\"#u\"/>"))
                .hasMessage(NESTED_USE);
        assertThatThrownBy(() -> sanitize("<rect id=\"r\"/><g id=\"g\"><use href=\"#r\"/></g><use href=\"#g\"/>"))
                .hasMessage(NESTED_USE);
        assertThatThrownBy(() -> sanitize("<use id=\"self\" href=\"#self\"/>")).hasMessage(NESTED_USE);
        assertThatThrownBy(() -> sanitize("<g id=\"up\"><use href=\"#up\"/></g>")).hasMessage(NESTED_USE);
        assertThatThrownBy(() -> sanitize("<rect id=\"r\"/><symbol id=\"s\"><use xlink:href=\"#r\"/></symbol>"
                + "<use xlink:href=\"#s\"/>")).hasMessage(NESTED_USE);
    }

    @Test
    void acceptsUsesOfPlainShapesAndOfNothing() {
        assertThatCode(() -> sanitize("<symbol id=\"s\"><rect/><circle/></symbol><use href=\"#s\"/>"
                + "<use href=\"#missing\"/><script id=\"x\"/><use href=\"#x\"/>")).doesNotThrowAnyException();
    }

    // A dropped element is never drawn, so it cannot hide a use either.
    @Test
    void judgesUsesOnTheKeptDrawingOnly() {
        assertThatCode(() -> sanitize("<g id=\"g\"><rect/><a><use href=\"#g\"/></a></g><use href=\"#g\"/>"))
                .doesNotThrowAnyException();
    }

    @Test
    void capsTheCostOfFilterPrimitives() {
        assertThatCode(() -> sanitize("<filter><feTurbulence numOctaves=\"10\"/>"
                + "<feGaussianBlur stdDeviation=\"100 2\"/><feDropShadow stdDeviation=\"100\"/>"
                + "<feMorphology radius=\"100,100\"/><feConvolveMatrix order=\"5 5\"/></filter>"))
                .doesNotThrowAnyException();
        assertThatThrownBy(() -> sanitize("<filter><feTurbulence numOctaves=\"11\"/></filter>"))
                .hasMessage("The SVG attribute numOctaves must not exceed 10");
        assertThatThrownBy(() -> sanitize("<filter><feGaussianBlur stdDeviation=\"2 101\"/></filter>"))
                .hasMessage("The SVG attribute stdDeviation must not exceed 100");
        assertThatThrownBy(() -> sanitize("<filter><feDropShadow stdDeviation=\"-1e9\"/></filter>"))
                .hasMessage("The SVG attribute stdDeviation must not exceed 100");
        assertThatThrownBy(() -> sanitize("<filter><feMorphology radius=\"1e400\"/></filter>"))
                .hasMessage("The SVG attribute radius must not exceed 100");
        assertThatThrownBy(() -> sanitize("<filter><feConvolveMatrix order=\"3,6\"/></filter>"))
                .hasMessage("The SVG attribute order must not exceed 5");
    }

    @Test
    void acceptsXml10Only() {
        assertThat(SvgSanitizer.sanitize(utf8("<?xml version=\"1.0\"?>" + open() + "<rect/></svg>"))).isNotNull();
        assertThatThrownBy(() -> SvgSanitizer.sanitize(utf8("<?xml version=\"1.1\"?>" + open()
                + "<text>&#1;</text></svg>"))).hasMessage("The SVG must be XML 1.0");
    }

    @Test
    void refusesWhatCannotBeRead() {
        assertThatThrownBy(() -> SvgSanitizer.sanitize(utf8("<svg xmlns=\"http://www.w3.org/2000/svg\"><rect>")))
                .hasMessage("The SVG cannot be read or sanitised");
        assertThatThrownBy(() -> sanitize("<g>".repeat(70) + "</g>".repeat(70)))
                .hasMessage("The SVG cannot be read or sanitised");
    }

    // As draw.io exports an editable SVG: HTML labels in a foreignObject with an SVG text fallback, and a link
    // telling viewers without foreignObject support why the text may be missing.
    @Test
    void keepsTheDiagramSourceOfADrawioFile() throws Exception {
        String source = "<mxfile host=\"embed.diagrams.net\"><diagram id=\"d\" name=\"Page-1\"><mxGraphModel>"
                + "<root><mxCell id=\"0\"/><mxCell id=\"2\" value=\"&lt;b&gt;Start&lt;/b&gt;\" vertex=\"1\"/>"
                + "</root></mxGraphModel></diagram></mxfile>";
        String file = "<svg xmlns=\"http://www.w3.org/2000/svg\" xmlns:xlink=\"http://www.w3.org/1999/xlink\""
                + " version=\"1.1\" width=\"121px\" height=\"61px\" viewBox=\"-0.5 -0.5 121 61\" onload=\"alert(1)\""
                + " content=\"" + escape(source) + "\"><defs/><g><rect x=\"0\" y=\"0\" width=\"120\" height=\"60\"/>"
                + "<switch><foreignObject requiredFeatures=\"http://www.w3.org/TR/SVG11/feature#Extensibility\">"
                + "<div xmlns=\"http://www.w3.org/1999/xhtml\"><b>Start</b></div></foreignObject>"
                + "<text x=\"60\" y=\"34\">Start</text></switch></g><switch><g requiredFeatures="
                + "\"http://www.w3.org/TR/SVG11/feature#Extensibility\"/><a xlink:href=\"https://www.drawio.com/doc\""
                + " target=\"_blank\"><text>Text is not SVG - cannot display</text></a></switch>"
                + "<script>alert(2)</script></svg>";

        byte[] cleaned = SvgSanitizer.sanitizeDiagram(utf8(file));

        String text = new String(cleaned, StandardCharsets.UTF_8);
        assertThat(text).contains("<text x=\"60\" y=\"34\">Start</text>").doesNotContain("foreignObject")
                .doesNotContain("script").doesNotContain("onload").doesNotContain("drawio.com")
                .doesNotContain("<div").doesNotContain("<b>");
        org.w3c.dom.Element root = javax.xml.parsers.DocumentBuilderFactory.newDefaultNSInstance()
                .newDocumentBuilder().parse(new java.io.ByteArrayInputStream(cleaned)).getDocumentElement();
        assertThat(root.getAttribute("content")).isEqualTo(source);
        assertThat(SvgSanitizer.sanitizeDiagram(cleaned)).isEqualTo(cleaned);
    }

    @Test
    void refusesAnSvgWithoutDiagramSourceAsADiagram() {
        assertThatThrownBy(() -> SvgSanitizer.sanitizeDiagram(utf8(open() + "<rect/></svg>")))
                .isInstanceOf(SvgSanitizer.NotDiagramException.class);
        assertThatThrownBy(() -> SvgSanitizer.sanitizeDiagram(utf8(
                "<svg xmlns=\"http://www.w3.org/2000/svg\" content=\"&lt;html&gt;\"><rect/></svg>")))
                .isInstanceOf(SvgSanitizer.NotDiagramException.class);
        assertThat(new String(SvgSanitizer.sanitize(utf8(
                "<svg xmlns=\"http://www.w3.org/2000/svg\" content=\"&lt;mxfile/&gt;\"><rect/></svg>")),
                StandardCharsets.UTF_8)).doesNotContain("content");
    }

    @Test
    void appliesTheDrawingBudgetsToDiagrams() {
        assertThatThrownBy(() -> SvgSanitizer.sanitizeDiagram(utf8(
                "<svg xmlns=\"http://www.w3.org/2000/svg\" content=\"&lt;mxfile/&gt;\">" + "<rect/>".repeat(4096)
                        + "</svg>"))).hasMessage("The SVG must not hold more than 4096 elements");
        assertThatThrownBy(() -> SvgSanitizer.sanitizeDiagram(utf8("<?xml version=\"1.1\"?>"
                + "<svg xmlns=\"http://www.w3.org/2000/svg\" content=\"&lt;mxfile/&gt;\"/>")))
                .hasMessage("The SVG must be XML 1.0");
    }

    private static String escape(String text) {
        return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;");
    }

    private static byte[] sanitize(String body) {
        return SvgSanitizer.sanitize(utf8(open() + body + "</svg>"));
    }

    private static String open() {
        return "<svg xmlns=\"http://www.w3.org/2000/svg\" xmlns:xlink=\"http://www.w3.org/1999/xlink\">";
    }

    private static byte[] utf8(String text) {
        return text.getBytes(StandardCharsets.UTF_8);
    }
}
