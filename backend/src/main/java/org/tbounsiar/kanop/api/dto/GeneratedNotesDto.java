// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import org.tbounsiar.kanop.api.model.NotesFormat;

/** fileName: a suggested name for saving the text, with the extension of the format. */
public record GeneratedNotesDto(Long templateId, NotesFormat format, String fileName, String text) {
}
