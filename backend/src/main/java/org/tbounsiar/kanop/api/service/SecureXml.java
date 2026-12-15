// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.io.InputStream;
import java.io.Reader;
import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilder;
import javax.xml.parsers.DocumentBuilderFactory;
import javax.xml.parsers.ParserConfigurationException;
import javax.xml.stream.XMLInputFactory;
import javax.xml.stream.XMLStreamConstants;
import javax.xml.stream.XMLStreamException;
import javax.xml.stream.XMLStreamReader;
import javax.xml.stream.util.StreamReaderDelegate;
import org.xml.sax.ErrorHandler;
import org.xml.sax.SAXException;
import org.xml.sax.SAXParseException;

// XML from users (uploaded SVGs, imported files) is read only through these parsers. Both refuse a DOCTYPE outright
// rather than ignoring it, so no entity is ever declared (no billion laughs, no external entity, no external DTD), and
// both are the JDK's own implementations whatever else is on the classpath.
final class SecureXml {

    private static final ErrorHandler REFUSE = new ErrorHandler() {
        @Override
        public void warning(SAXParseException exception) {
        }

        @Override
        public void error(SAXParseException exception) throws SAXException {
            throw exception;
        }

        @Override
        public void fatalError(SAXParseException exception) throws SAXException {
            throw exception;
        }
    };

    // The parser keeps an entry per open element: without a limit, millions of nested tags fill the memory. iceScrum
    // exports nest about 15 levels deep.
    private static final String MAX_ELEMENT_DEPTH = "jdk.xml.maxElementDepth";
    static final int MAX_DEPTH = 200;

    private SecureXml() {
    }

    /** A namespace-aware DOM builder that fails on any error, a DOCTYPE included. */
    static DocumentBuilder documentBuilder() throws ParserConfigurationException {
        DocumentBuilderFactory factory = DocumentBuilderFactory.newDefaultInstance();
        factory.setNamespaceAware(true);
        factory.setXIncludeAware(false);
        factory.setExpandEntityReferences(false);
        factory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
        factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
        factory.setFeature("http://xml.org/sax/features/external-general-entities", false);
        factory.setFeature("http://xml.org/sax/features/external-parameter-entities", false);
        factory.setFeature("http://apache.org/xml/features/nonvalidating/load-external-dtd", false);
        factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_DTD, "");
        factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_SCHEMA, "");
        DocumentBuilder builder = factory.newDocumentBuilder();
        builder.setErrorHandler(REFUSE);
        builder.setEntityResolver((publicId, systemId) -> {
            throw new SAXException("External entity refused");
        });
        return builder;
    }

    /** A streaming reader over bytes; the encoding comes from the XML declaration. */
    static XMLStreamReader streamReader(InputStream in) throws XMLStreamException {
        return refusingDtd(Stax.FACTORY.createXMLStreamReader(in));
    }

    /** A streaming reader over characters already decoded. */
    static XMLStreamReader streamReader(Reader in) throws XMLStreamException {
        return refusingDtd(Stax.FACTORY.createXMLStreamReader(in));
    }

    // Built on first StAX use only, so a StAX setup failure cannot break the DOM parsing of SVG uploads. Shared by
    // every thread: safe only because nothing changes its properties after staxFactory().
    private static final class Stax {
        static final XMLInputFactory FACTORY = staxFactory();
    }

    private static XMLInputFactory staxFactory() {
        XMLInputFactory factory = XMLInputFactory.newDefaultFactory();
        factory.setProperty(XMLInputFactory.SUPPORT_DTD, false);
        factory.setProperty(XMLInputFactory.IS_SUPPORTING_EXTERNAL_ENTITIES, false);
        factory.setProperty(XMLConstants.ACCESS_EXTERNAL_DTD, "");
        factory.setProperty(XMLConstants.ACCESS_EXTERNAL_SCHEMA, "");
        factory.setProperty(MAX_ELEMENT_DEPTH, MAX_DEPTH);
        return factory;
    }

    // With SUPPORT_DTD off the JDK reader skips a DOCTYPE and reports it as a DTD event: turn that into a failure.
    private static XMLStreamReader refusingDtd(XMLStreamReader reader) throws XMLStreamException {
        XMLStreamReader checked = new StreamReaderDelegate(reader) {
            @Override
            public int next() throws XMLStreamException {
                return refuseDtd(super.next());
            }

            // The StAX nextTag algorithm over the guarded next(): the parent's own nextTag would skip our check.
            @Override
            public int nextTag() throws XMLStreamException {
                int event = next();
                while (isIgnorable(event)) {
                    event = next();
                }
                if (event != XMLStreamConstants.START_ELEMENT && event != XMLStreamConstants.END_ELEMENT) {
                    throw new XMLStreamException("Expected a start or end tag", getLocation());
                }
                return event;
            }

            private boolean isIgnorable(int event) {
                return switch (event) {
                    case XMLStreamConstants.SPACE, XMLStreamConstants.COMMENT,
                         XMLStreamConstants.PROCESSING_INSTRUCTION -> true;
                    case XMLStreamConstants.CHARACTERS, XMLStreamConstants.CDATA -> isWhiteSpace();
                    default -> false;
                };
            }

            private int refuseDtd(int event) throws XMLStreamException {
                if (event == XMLStreamConstants.DTD) {
                    throw new XMLStreamException("A DOCTYPE is not accepted", getLocation());
                }
                return event;
            }
        };
        if (reader.getEventType() == XMLStreamConstants.DTD) {
            throw new XMLStreamException("A DOCTYPE is not accepted", reader.getLocation());
        }
        return checked;
    }
}
