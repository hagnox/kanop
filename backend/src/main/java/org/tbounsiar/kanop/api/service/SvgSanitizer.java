// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.IdentityHashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import javax.xml.parsers.ParserConfigurationException;
import javax.xml.stream.XMLOutputFactory;
import javax.xml.stream.XMLStreamException;
import javax.xml.stream.XMLStreamWriter;
import org.w3c.dom.Attr;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.NamedNodeMap;
import org.w3c.dom.Node;
import org.xml.sax.SAXException;

// An uploaded SVG is rebuilt from an allow-list, never filtered in place. The parser refuses any DOCTYPE (so no
// entity, no external DTD) and loads nothing outside the file. Only allow-listed SVG elements and attributes are
// written back into a new document: no script, event handler, foreignObject, animation, image, link, comment or
// processing instruction; href only to a local #fragment; no url() other than a local url(#id), no data: URL.
// What is kept must also be cheap to draw: bounded element and use counts, no use of a use (copies of copies grow
// exponentially), filter primitives whose cost per pixel stays bounded.
final class SvgSanitizer {

    static final String MEDIA_TYPE = "image/svg+xml";
    private static final String DIAGRAM_SOURCE = "content";
    private static final String SVG = "http://www.w3.org/2000/svg";
    private static final String XLINK = "http://www.w3.org/1999/xlink";
    private static final int MAX_DEPTH = 64;
    private static final int MAX_ELEMENTS = 4096;
    private static final int MAX_USES = 256;
    private static final int MAX_DRAWN = 16384;
    // Each one multiplies the work per pixel of its primitive; far above what a logo needs.
    private static final Map<String, Integer> FILTER_LIMITS = Map.of("numOctaves", 10, "stdDeviation", 100,
            "radius", 100, "order", 5);
    private static final Pattern NUMBER_SEPARATOR = Pattern.compile("[\\s,]+");

    private static final Set<String> ELEMENTS = words("""
            svg g defs symbol use switch title desc path rect circle ellipse line polyline polygon text tspan
            textPath linearGradient radialGradient stop pattern clipPath mask marker style filter feBlend
            feColorMatrix feComponentTransfer feComposite feConvolveMatrix feDiffuseLighting feDisplacementMap
            feDistantLight feDropShadow feFlood feFuncA feFuncB feFuncG feFuncR feGaussianBlur feMerge feMergeNode
            feMorphology feOffset fePointLight feSpecularLighting feSpotLight feTile feTurbulence
            """);
    private static final Set<String> TEXT_ELEMENTS = words("text tspan textPath title desc");
    private static final Set<String> ATTRIBUTES = words("""
            id class style href transform viewBox preserveAspectRatio version width height x y x1 y1 x2 y2 cx cy r
            rx ry fx fy fr d points pathLength fill fill-opacity fill-rule stroke stroke-width stroke-linecap
            stroke-linejoin stroke-miterlimit stroke-dasharray stroke-dashoffset stroke-opacity opacity color
            display visibility overflow clip-path clip-rule mask filter marker-start marker-mid marker-end
            stop-color stop-opacity flood-color flood-opacity lighting-color color-interpolation
            color-interpolation-filters shape-rendering text-rendering image-rendering vector-effect paint-order
            mix-blend-mode isolation mask-type transform-origin font-family font-size font-weight font-style
            font-variant font-stretch text-anchor dominant-baseline alignment-baseline baseline-shift
            letter-spacing word-spacing text-decoration writing-mode direction dx dy rotate textLength
            lengthAdjust startOffset method spacing side gradientUnits gradientTransform spreadMethod offset
            patternUnits patternContentUnits patternTransform clipPathUnits maskUnits maskContentUnits
            markerWidth markerHeight markerUnits refX refY orient filterUnits primitiveUnits in in2 result
            stdDeviation mode operator k1 k2 k3 k4 type values tableValues slope intercept amplitude exponent
            kernelMatrix kernelUnitLength order divisor bias targetX targetY edgeMode preserveAlpha surfaceScale
            diffuseConstant specularConstant specularExponent azimuth elevation pointsAtX pointsAtY pointsAtZ
            limitingConeAngle z scale xChannelSelector yChannelSelector baseFrequency numOctaves seed
            stitchTiles radius
            """);

    private static final Pattern LOCAL_REFERENCE = Pattern.compile("#[A-Za-z_][A-Za-z0-9_.:-]*");
    // Matched on the lower-cased value.
    private static final Pattern LOCAL_URL = Pattern.compile("url\\(\\s*(['\"]?)#[a-z0-9_.:-]+\\1\\s*\\)");
    // CSS functions and schemes that load or run something. A backslash is refused too: CSS escapes could
    // spell any of them.
    private static final List<String> FORBIDDEN = List.of("url(", "image(", "image-set(", "cross-fade(",
            "element(", "src(", "@import", "expression(", "javascript:", "vbscript:", "data:", "\\", "<");

    private SvgSanitizer() {
    }

    // A well-formed SVG whose root carries no draw.io diagram source.
    static final class NotDiagramException extends RefusedImageException {

        NotDiagramException() {
            super("The SVG holds no draw.io diagram: export it from draw.io as an editable SVG (.drawio.svg)");
        }
    }

    // The SVG namespace is required for a file to render as SVG at all; the parser has the last word.
    static boolean looksLikeSvg(byte[] bytes) {
        String text = new String(bytes, StandardCharsets.ISO_8859_1);
        String start = text.startsWith("ï»¿") ? text.substring(3) : text;
        return start.stripLeading().startsWith("<") && text.contains(SVG);
    }

    // RefusedImageException when the file is not well-formed XML 1.0 without DOCTYPE, its root is not an SVG svg
    // element, the kept elements nest deeper than MAX_DEPTH, or the drawing is over a budget.
    static byte[] sanitize(byte[] bytes) {
        return sanitize(bytes, false);
    }

    // A draw.io diagram (.drawio.svg): the same rebuilt drawing, plus the content attribute of the root, which holds
    // the diagram source the editor loads back. Browsers ignore that attribute, so its value is kept as written (the
    // writer escapes it). NotDiagramException when the root has no such source.
    static byte[] sanitizeDiagram(byte[] bytes) {
        return sanitize(bytes, true);
    }

    private static byte[] sanitize(byte[] bytes, boolean diagram) {
        Document document = parse(bytes);
        if (document == null) {
            throw unreadable();
        }
        // XML 1.1 accepts characters, such as most control characters, that the XML 1.0 output cannot hold.
        if (!"1.0".equals(document.getXmlVersion())) {
            throw new RefusedImageException("The SVG must be XML 1.0");
        }
        Element root = document.getDocumentElement();
        if (!SVG.equals(root.getNamespaceURI()) || !"svg".equals(root.getLocalName())) {
            throw unreadable();
        }
        String source = diagram ? diagramSource(root) : null;
        new Drawing().check(root);
        ByteArrayOutputStream out = new ByteArrayOutputStream(bytes.length);
        try {
            XMLStreamWriter writer = XMLOutputFactory.newDefaultFactory().createXMLStreamWriter(out, "UTF-8");
            writer.writeStartDocument("UTF-8", "1.0");
            copy(writer, root, 0, source);
            writer.writeEndDocument();
            writer.close();
        } catch (XMLStreamException exception) {
            throw unreadable();
        }
        return out.toByteArray();
    }

    // draw.io writes the diagram as an mxfile document (its diagrams compressed or not), older versions as a bare
    // mxGraphModel.
    private static String diagramSource(Element root) {
        Attr attribute = root.getAttributeNodeNS(null, DIAGRAM_SOURCE);
        String source = attribute == null ? "" : attribute.getValue().stripLeading();
        if (!source.startsWith("<mxfile") && !source.startsWith("<mxGraphModel")) {
            throw new NotDiagramException();
        }
        return attribute.getValue();
    }

    private static RefusedImageException unreadable() {
        return new RefusedImageException("The SVG cannot be read or sanitised");
    }

    private static Document parse(byte[] bytes) {
        try {
            return SecureXml.documentBuilder().parse(new ByteArrayInputStream(bytes));
        } catch (ParserConfigurationException | SAXException | IOException | RuntimeException exception) {
            return null;
        }
    }

    // source: the diagram source written on the root, null for none.
    private static void copy(XMLStreamWriter writer, Element element, int depth, String source)
            throws XMLStreamException {
        String name = element.getLocalName();
        writer.writeStartElement(name);
        if (depth == 0) {
            writer.writeDefaultNamespace(SVG);
        }
        for (Map.Entry<String, String> attribute : attributes(element).entrySet()) {
            writer.writeAttribute(attribute.getKey(), attribute.getValue());
        }
        if (source != null) {
            writer.writeAttribute(DIAGRAM_SOURCE, source);
        }
        if ("style".equals(name)) {
            writer.writeCharacters(text(element));
        } else {
            for (Node child = element.getFirstChild(); child != null; child = child.getNextSibling()) {
                if (child instanceof Element nested) {
                    if (kept(nested)) {
                        copy(writer, nested, depth + 1, null);
                    }
                } else if (isText(child) && TEXT_ELEMENTS.contains(name)) {
                    writer.writeCharacters(child.getNodeValue());
                }
            }
        }
        writer.writeEndElement();
    }

    private static boolean kept(Element element) {
        if (!SVG.equals(element.getNamespaceURI()) || !ELEMENTS.contains(element.getLocalName())) {
            return false;
        }
        return !"style".equals(element.getLocalName()) || safeValue(text(element));
    }

    // xlink:href is written back as href (SVG 2), so the output declares no other namespace.
    private static Map<String, String> attributes(Element element) {
        Map<String, String> kept = new LinkedHashMap<>();
        String xlinkHref = null;
        NamedNodeMap attributes = element.getAttributes();
        for (int i = 0; i < attributes.getLength(); i++) {
            Attr attribute = (Attr) attributes.item(i);
            String namespace = attribute.getNamespaceURI();
            String name = attribute.getLocalName();
            if (namespace == null && ATTRIBUTES.contains(name) && allowed(name, attribute.getValue())) {
                kept.put(name, attribute.getValue());
            } else if (XLINK.equals(namespace) && "href".equals(name)) {
                xlinkHref = attribute.getValue();
            }
        }
        if (xlinkHref != null && !kept.containsKey("href") && allowed("href", xlinkHref)) {
            kept.put("href", xlinkHref);
        }
        return kept;
    }

    private static boolean allowed(String name, String value) {
        return "href".equals(name) ? LOCAL_REFERENCE.matcher(value.strip()).matches() : safeValue(value);
    }

    private static boolean safeValue(String value) {
        String outside = LOCAL_URL.matcher(value.toLowerCase(Locale.ROOT)).replaceAll("");
        return FORBIDDEN.stream().noneMatch(outside::contains);
    }

    // Direct text children only: getTextContent would recurse through any depth of nested elements.
    private static String text(Element element) {
        StringBuilder text = new StringBuilder();
        for (Node child = element.getFirstChild(); child != null; child = child.getNextSibling()) {
            if (isText(child)) {
                text.append(child.getNodeValue());
            }
        }
        return text.toString();
    }

    private static boolean isText(Node node) {
        return node.getNodeType() == Node.TEXT_NODE || node.getNodeType() == Node.CDATA_SECTION_NODE;
    }

    private static boolean exceeds(String numbers, int limit) {
        for (String number : NUMBER_SEPARATOR.split(numbers.strip())) {
            try {
                if (Math.abs(Double.parseDouble(number)) > limit) {
                    return true;
                }
            } catch (NumberFormatException exception) {
                // Not a number: the browser ignores the attribute.
            }
        }
        return false;
    }

    private static Set<String> words(String text) {
        return Set.copyOf(List.of(text.strip().split("\\s+")));
    }

    // The kept elements as the browser will draw them, measured before anything is written. A use draws a copy
    // of its target's subtree, so it costs that subtree's size; an id resolves to the first kept element.
    private static final class Drawing {

        private final Map<String, Element> ids = new HashMap<>();
        private final Map<Element, Subtree> subtrees = new IdentityHashMap<>();
        private final List<String> useTargets = new ArrayList<>();
        private int elements;
        private int uses;

        private record Subtree(int size, boolean holdsUse) {
        }

        void check(Element root) {
            walk(root, 0);
            long drawn = elements;
            for (String target : useTargets) {
                Element element = ids.get(target);
                if (element == null) {
                    continue;
                }
                Subtree subtree = subtrees.get(element);
                if (subtree.holdsUse()) {
                    throw new RefusedImageException(
                            "A use element must not point at another use or at an element holding one");
                }
                drawn += subtree.size();
            }
            if (drawn > MAX_DRAWN) {
                throw new RefusedImageException("The SVG must not draw more than " + MAX_DRAWN
                        + " elements, use copies included");
            }
        }

        private Subtree walk(Element element, int depth) {
            if (depth > MAX_DEPTH) {
                throw unreadable();
            }
            if (++elements > MAX_ELEMENTS) {
                throw new RefusedImageException("The SVG must not hold more than " + MAX_ELEMENTS + " elements");
            }
            Map<String, String> attributes = attributes(element);
            String id = attributes.get("id");
            boolean firstWithId = id != null && ids.putIfAbsent(id, element) == null;
            FILTER_LIMITS.forEach((attribute, limit) -> {
                String value = attributes.get(attribute);
                if (value != null && exceeds(value, limit)) {
                    throw new RefusedImageException("The SVG attribute " + attribute + " must not exceed " + limit);
                }
            });
            String name = element.getLocalName();
            boolean use = "use".equals(name);
            if (use) {
                if (++uses > MAX_USES) {
                    throw new RefusedImageException("The SVG must not hold more than " + MAX_USES + " use elements");
                }
                String href = attributes.get("href");
                if (href != null) {
                    useTargets.add(href.strip().substring(1));
                }
            }
            int size = 1;
            boolean holdsUse = use;
            if (!"style".equals(name)) {
                for (Node child = element.getFirstChild(); child != null; child = child.getNextSibling()) {
                    if (child instanceof Element nested && kept(nested)) {
                        Subtree subtree = walk(nested, depth + 1);
                        size += subtree.size();
                        holdsUse |= subtree.holdsUse();
                    }
                }
            }
            Subtree subtree = new Subtree(size, holdsUse);
            if (firstWithId) {
                subtrees.put(element, subtree);
            }
            return subtree;
        }
    }
}
