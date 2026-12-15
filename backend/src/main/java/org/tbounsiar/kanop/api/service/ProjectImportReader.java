// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.ImportIssue;
import org.tbounsiar.kanop.api.dto.ImportMessage;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument;
import org.tbounsiar.kanop.api.dto.ProjectImportPreview.Source;
import org.tbounsiar.kanop.api.service.IceScrumReader.IceScrumExport;
import org.tbounsiar.kanop.api.service.KanopArchiveReader.KanopArchive;

/**
 * Tells a Kanop export (a zip with {@code project.json}) from an iceScrum one (a bare XML file, or a zip with the XML
 * at its root) and reads it with the matching reader.
 */
@Component
@RequiredArgsConstructor
public class ProjectImportReader {

    private static final byte[] ZIP = {'P', 'K'};

    private final KanopArchiveReader kanop;
    private final IceScrumReader iceScrum;

    /** The document of a file, where it comes from, and what the reader had to leave out. */
    public record ImportedFile(ProjectExportDocument document, Source source, String sourceVersion,
                               List<ImportMessage> warnings) {
    }

    public ImportedFile read(Path file) {
        if (!zip(file)) {
            return iceScrum(iceScrum.readXml(file));
        }
        String xml;
        try (ImportArchive archive = ImportArchive.open(file)) {
            xml = archive.contains(ProjectExportService.DOCUMENT_ENTRY) ? null : IceScrumReader.rootXml(archive);
            if (xml != null) {
                return iceScrum(iceScrum.readZip(archive, xml));
            }
        }
        KanopArchive archive = kanop.read(file);
        List<ImportMessage> warnings = new ArrayList<>();
        if (archive.unexpectedEntries() > 0) {
            warnings.add(ImportMessage.of(ImportIssue.UNEXPECTED_FILES, "count", archive.unexpectedEntries()));
        }
        return new ImportedFile(archive.document(), Source.KANOP, archive.document().kanopVersion(), warnings);
    }

    /** What the writer reads the files of the document from; the caller closes it. */
    public ImportFiles files(Path file) {
        return zip(file) ? ImportArchive.open(file) : ImportFiles.NONE;
    }

    private static ImportedFile iceScrum(IceScrumExport export) {
        return new ImportedFile(export.document(), Source.ICESCRUM, export.version(), export.warnings());
    }

    private static boolean zip(Path file) {
        try (InputStream in = Files.newInputStream(file)) {
            byte[] start = in.readNBytes(ZIP.length);
            return start.length == ZIP.length && start[0] == ZIP[0] && start[1] == ZIP[1];
        } catch (IOException exception) {
            throw new UncheckedIOException(exception);
        }
    }
}
