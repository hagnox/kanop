// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth.token;

import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.config.KanopProperties;

@Component
public class PublicEndpoints {

    public static final String MCP_PATH = "/mcp";
    public static final String METADATA_PATH = "/.well-known/oauth-protected-resource";
    public static final String MCP_SCOPE = "kanop.mcp";
    public static final String API_SCOPE = "kanop.api";
    // Directory provisioning (SCIM), granted to administrators' personal access tokens only.
    public static final String SCIM_SCOPE = "kanop.scim";
    // The application's consent page; the authorization endpoint sends the user there with client_id, scope and
    // state.
    public static final String CONSENT_PAGE = "/consent";

    private static final String API_PATH = "/api";

    private final String baseUrl;
    private final String issuer;

    public PublicEndpoints(KanopProperties properties) {
        this.baseUrl = properties.publicBaseUrl();
        String configuredIssuer = properties.auth().token().issuer();
        this.issuer = configuredIssuer == null || configuredIssuer.isBlank() ? baseUrl : configuredIssuer;
    }

    public String mcpResource() {
        return baseUrl + MCP_PATH;
    }

    public String apiResource() {
        return baseUrl + API_PATH;
    }

    public String issuer() {
        return issuer;
    }

    public String resourceMetadataUrl() {
        return baseUrl + METADATA_PATH + MCP_PATH;
    }
}
