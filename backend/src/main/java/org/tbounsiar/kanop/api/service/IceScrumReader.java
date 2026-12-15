// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;
import javax.xml.stream.XMLStreamConstants;
import javax.xml.stream.XMLStreamException;
import javax.xml.stream.XMLStreamReader;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.ImportMessage;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;

/**
 * Reads an iceScrum project export (version 7 and later), a bare {@code .xml} or a zip holding it with its
 * {@code attachments/}, into the document a Kanop export gives, so that the same validation and writer create the
 * project. {@link IceScrumParser} reads the XML, {@link IceScrumMapper} turns it into the document; what Kanop has no
 * place for is dropped and counted in {@link IceScrumExport#warnings()}.
 */
@Component
public class IceScrumReader {

    public static final long MAX_XML_BYTES = KanopArchiveReader.MAX_DOCUMENT_BYTES;

    // "7.55", "R6#14.11" or "R6#14.11-v7": the version goes into the preview, so anything else is refused.
    private static final Pattern VERSION = Pattern.compile("[A-Za-z0-9.#_-]{1,40}");

    /** The document, the iceScrum version that wrote it and what could not be imported. */
    public record IceScrumExport(ProjectExportDocument document, String version, List<ImportMessage> warnings) {
    }

    /** A bare XML file: attachments, which only a zip export holds, are left out. */
    public IceScrumExport readXml(Path file) {
        try {
            if (Files.size(file) > MAX_XML_BYTES) {
                throw new ApiRuntimeException(HttpStatus.CONTENT_TOO_LARGE, Code.IMPORT_TOO_LARGE,
                        "The iceScrum XML is larger than " + ImportArchive.size(MAX_XML_BYTES));
            }
            try (InputStream in = Files.newInputStream(file)) {
                return read(in, null);
            }
        } catch (IOException exception) {
            throw new UncheckedIOException(exception);
        }
    }

    /** The XML at the root of a zip export, with the files under {@code attachments/}. */
    public IceScrumExport readZip(ImportArchive archive, String xmlEntry) {
        try (InputStream in = archive.stream(xmlEntry, MAX_XML_BYTES)) {
            return read(in, archive);
        } catch (IOException exception) {
            throw new UncheckedIOException(exception);
        }
    }

    /** The single XML file at the root of the zip, or null when there is none. */
    static String rootXml(ImportArchive archive) {
        List<String> xml = archive.names().stream()
                .filter(name -> !name.contains("/") && name.toLowerCase(Locale.ROOT).endsWith(".xml"))
                .filter(archive::contains)
                .toList();
        if (xml.size() > 1) {
            throw ImportArchive.corrupted("The archive holds several XML files at its root: an iceScrum export"
                    + " holds one");
        }
        return xml.isEmpty() ? null : xml.getFirst();
    }

    private static IceScrumExport read(InputStream in, ImportArchive archive) {
        IceScrumFile file = new IceScrumFile();
        try {
            XMLStreamReader reader = SecureXml.streamReader(new XmlCharacters(
                    new InputStreamReader(in, StandardCharsets.UTF_8)));
            reader.nextTag();
            if (!"export".equals(reader.getLocalName())) {
                throw ImportArchive.corrupted("The XML file is not an iceScrum export (its root is <"
                        + IceScrumValues.shortened(reader.getLocalName(), 40) + ">)");
            }
            file.version = version(reader.getAttributeValue(null, "version"));
            boolean project = false;
            while (reader.nextTag() == XMLStreamConstants.START_ELEMENT) {
                if ("project".equals(reader.getLocalName()) && !project) {
                    project = true;
                    IceScrumParser.project(reader, file);
                } else {
                    IceScrumParser.skip(reader);
                }
            }
            if (!project) {
                throw ImportArchive.corrupted("The iceScrum export holds no project");
            }
        } catch (XMLStreamException exception) {
            throw ImportArchive.corrupted("The iceScrum export cannot be read: " + location(exception)
                    + IceScrumValues.shortened(message(exception), 300));
        }
        IceScrumExport export = IceScrumMapper.map(file, archive);
        KanopArchiveReader.checkStoryDependencies(export.document().stories());
        return export;
    }

    private static String version(String version) {
        if (version == null || !VERSION.matcher(version).matches()) {
            throw ImportArchive.corrupted("The iceScrum export has no readable version"
                    + (version == null ? "" : " (" + IceScrumValues.shortened(version, 40) + ")"));
        }
        if (version.startsWith("R6") && !version.endsWith("-v7")) {
            throw ImportArchive.corrupted("iceScrum exports before version 7 cannot be imported (version "
                    + version + "): open the project in iceScrum 7 and export it again");
        }
        return version;
    }

    private static String location(XMLStreamException exception) {
        return exception.getLocation() == null || exception.getLocation().getLineNumber() < 0 ? ""
                : "line " + exception.getLocation().getLineNumber() + ": ";
    }

    private static String message(XMLStreamException exception) {
        String message = exception.getMessage();
        int index = message == null ? -1 : message.indexOf("Message: ");
        return index < 0 ? String.valueOf(message) : message.substring(index + "Message: ".length());
    }
}
