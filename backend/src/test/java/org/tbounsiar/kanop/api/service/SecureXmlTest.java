// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.ByteArrayInputStream;
import java.io.StringReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import javax.xml.stream.XMLStreamConstants;
import javax.xml.stream.XMLStreamException;
import javax.xml.stream.XMLStreamReader;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.w3c.dom.Document;
import org.xml.sax.SAXException;

class SecureXmlTest {

    private static final String INTERNAL_ENTITIES = """
            <?xml version="1.0"?>
            <!DOCTYPE export [
              <!ENTITY a "aaaaaaaaaa">
              <!ENTITY b "&a;&a;&a;&a;&a;&a;&a;&a;&a;&a;">
            ]>
            <export version="7.0">&b;</export>
            """;

    private static final String REFUSED = "A DOCTYPE is not accepted";

    @TempDir
    Path folder;

    @Test
    void readsPlainXmlInBothModels() throws Exception {
        String xml = "<?xml version=\"1.0\" encoding=\"UTF-8\"?><export version=\"7.0\"><name>R&amp;D é</name></export>";

        Document document = SecureXml.documentBuilder().parse(bytes(xml));
        assertThat(document.getDocumentElement().getTextContent()).isEqualTo("R&D é");

        XMLStreamReader reader = SecureXml.streamReader(bytes(xml));
        assertThat(reader.nextTag()).isEqualTo(XMLStreamConstants.START_ELEMENT);
        assertThat(reader.getAttributeValue(null, "version")).isEqualTo("7.0");
        reader.nextTag();
        assertThat(reader.getElementText()).isEqualTo("R&D é");
    }

    @Test
    void refusesADoctypeWithInternalEntities() {
        assertThatThrownBy(() -> SecureXml.documentBuilder().parse(bytes(INTERNAL_ENTITIES))).isInstanceOf(SAXException.class);
        assertThatThrownBy(() -> readAll(SecureXml.streamReader(bytes(INTERNAL_ENTITIES))))
                .isInstanceOf(XMLStreamException.class)
                .hasMessageContaining(REFUSED);
        assertThatThrownBy(() -> readAll(SecureXml.streamReader(new StringReader(INTERNAL_ENTITIES))))
                .isInstanceOf(XMLStreamException.class)
                .hasMessageContaining(REFUSED);
        assertThatThrownBy(() -> SecureXml.streamReader(bytes(INTERNAL_ENTITIES)).nextTag())
                .isInstanceOf(XMLStreamException.class)
                .hasMessageContaining(REFUSED);
    }

    @Test
    void neverReadsAnExternalEntity() throws Exception {
        Path secret = Files.writeString(folder.resolve("secret.txt"), "top secret");
        String xml = "<?xml version=\"1.0\"?><!DOCTYPE export [<!ENTITY s SYSTEM \"" + secret.toUri()
                + "\">]><export>&s;</export>";

        assertThatThrownBy(() -> SecureXml.documentBuilder().parse(bytes(xml))).isInstanceOf(SAXException.class);
        assertThatThrownBy(() -> readAll(SecureXml.streamReader(bytes(xml))))
                .isInstanceOf(XMLStreamException.class)
                .hasMessageContaining(REFUSED);
    }

    @Test
    void neverReadsAnExternalParameterEntity() throws Exception {
        Path secret = Files.writeString(folder.resolve("secret.dtd"), "<!ENTITY s \"top secret\">");
        String xml = "<?xml version=\"1.0\"?><!DOCTYPE export [<!ENTITY % p SYSTEM \"" + secret.toUri()
                + "\"> %p;]><export/>";

        assertThatThrownBy(() -> SecureXml.documentBuilder().parse(bytes(xml))).isInstanceOf(SAXException.class);
        assertThatThrownBy(() -> readAll(SecureXml.streamReader(bytes(xml))))
                .isInstanceOf(XMLStreamException.class)
                .hasMessageContaining(REFUSED);
    }

    @Test
    void refusesAnExternalDtd() {
        String xml = "<?xml version=\"1.0\"?><!DOCTYPE export SYSTEM \"http://127.0.0.1:1/export.dtd\"><export/>";

        assertThatThrownBy(() -> SecureXml.documentBuilder().parse(bytes(xml))).isInstanceOf(SAXException.class);
        assertThatThrownBy(() -> readAll(SecureXml.streamReader(bytes(xml))))
                .isInstanceOf(XMLStreamException.class)
                .hasMessageContaining(REFUSED);
    }

    @Test
    void refusesAnUndeclaredEntity() {
        String xml = "<export>&undeclared;</export>";

        assertThatThrownBy(() -> SecureXml.documentBuilder().parse(bytes(xml))).isInstanceOf(SAXException.class);
        assertThatThrownBy(() -> readAll(SecureXml.streamReader(bytes(xml))))
                .isInstanceOf(XMLStreamException.class);
    }

    @Test
    void refusesElementsNestedDeeperThanTheLimit() throws Exception {
        String depth = "<a>".repeat(SecureXml.MAX_DEPTH) + "</a>".repeat(SecureXml.MAX_DEPTH);
        readAll(SecureXml.streamReader(bytes(depth)));
        String deeper = "<a>".repeat(SecureXml.MAX_DEPTH + 1) + "</a>".repeat(SecureXml.MAX_DEPTH + 1);
        assertThatThrownBy(() -> readAll(SecureXml.streamReader(bytes(deeper))))
                .isInstanceOf(XMLStreamException.class);
    }

    private static ByteArrayInputStream bytes(String xml) {
        return new ByteArrayInputStream(xml.getBytes(StandardCharsets.UTF_8));
    }

    private static void readAll(XMLStreamReader reader) throws XMLStreamException {
        while (reader.hasNext()) {
            reader.next();
        }
    }
}
