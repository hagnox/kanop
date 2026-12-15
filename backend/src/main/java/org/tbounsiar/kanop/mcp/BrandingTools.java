// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.mcp;

import lombok.RequiredArgsConstructor;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.service.BrandingService;

// Read only: whoever deploys Kanop sets the branding in the branding folder, never through a tool.
@Component
@RequiredArgsConstructor
public class BrandingTools {

    private final ToolSupport support;
    private final BrandingService branding;

    @McpTool(name = "get_branding", description = "Get the organisation branding every user sees, also on the login page: product name, brand colour (#rrggbb, null for the Kanop default colour), login message, and the URL, version and type of the dark logo, light logo and favicon (null when not set). It is set by whoever deploys Kanop, in the branding folder; without one the Kanop defaults are returned.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getBranding() {
        return support.call(branding::get);
    }

    @McpTool(name = "check_branding_folder", description = "Administrators only. Check the branding folder: folder (configured path, null when none), folderError, branding (what the folder gives), items keyed by productName, brandColor, loginMessage, logoDark, logoLight and favicon, each with its source (FILE or DEFAULT), file and error, and ignoredKeys (unknown keys in the folder's settings file).",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object checkBrandingFolder() {
        return support.call(branding::setup);
    }
}
