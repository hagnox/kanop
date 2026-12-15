// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import org.springframework.stereotype.Component;

/**
 * The draw.io editor of the documentation pages: creating and editing diagrams ({@link DocAttachmentService}).
 * The rest of the documentation space works without it. No hook: while the app is off the stored diagrams are kept and
 * still shown as images, only their writes are refused.
 */
@Component
public class DocDiagramsApp implements AppDefinition {

    public static final String ID = "doc-diagrams";

    @Override
    public String id() {
        return ID;
    }

    @Override
    public String name() {
        return "draw.io diagrams";
    }

    @Override
    public String description() {
        return "Draw diagrams in the documentation pages with the draw.io editor: new diagrams and edits of the"
                + " existing ones, stored as editable images attached to the page. Needs draw.io set up on the"
                + " server. Diagrams already drawn stay shown and kept while the app is off.";
    }

    @Override
    public String docsPath() {
        return "user-guide/apps/";
    }
}
