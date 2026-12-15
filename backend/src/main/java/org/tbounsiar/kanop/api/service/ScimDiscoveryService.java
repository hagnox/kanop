// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.ArrayList;
import java.util.List;
import org.springframework.core.io.ClassPathResource;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.tbounsiar.kanop.api.dto.ScimListResponse;
import org.tbounsiar.kanop.api.dto.ScimSchemas;
import org.tbounsiar.kanop.api.exception.ScimException;
import org.tbounsiar.kanop.config.KanopProperties;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

// What the server supports (RFC 7644 section 4): fixed documents shipped in scim/, with their location added.
@Service
@PreAuthorize("hasRole('ADMIN')")
public class ScimDiscoveryService {

    private final ObjectNode serviceProviderConfig;
    private final List<ObjectNode> resourceTypes;
    private final List<ObjectNode> schemas;

    public ScimDiscoveryService(JsonMapper jsonMapper, KanopProperties properties) {
        String base = properties.publicBaseUrl() + ScimSchemas.PATH;
        serviceProviderConfig = withLocation(read(jsonMapper, "service-provider-config.json"),
                base + "/ServiceProviderConfig");
        resourceTypes = list(read(jsonMapper, "resource-types.json"), base + "/ResourceTypes/");
        schemas = list(read(jsonMapper, "schemas.json"), base + "/Schemas/");
    }

    public JsonNode serviceProviderConfig() {
        return serviceProviderConfig;
    }

    public ScimListResponse<JsonNode> resourceTypes() {
        return ScimListResponse.of(resourceTypes.size(), 1, List.copyOf(resourceTypes));
    }

    public JsonNode resourceType(String id) {
        return find(resourceTypes, id, "ResourceType");
    }

    public ScimListResponse<JsonNode> schemas() {
        return ScimListResponse.of(schemas.size(), 1, List.copyOf(schemas));
    }

    public JsonNode schema(String id) {
        return find(schemas, id, "Schema");
    }

    private static JsonNode find(List<ObjectNode> documents, String id, String kind) {
        return documents.stream().filter(document -> document.path("id").asString().equals(id)).findFirst()
                .orElseThrow(() -> ScimException.notFound(kind + " " + id + " not found"));
    }

    private static List<ObjectNode> list(JsonNode array, String locationPrefix) {
        List<ObjectNode> documents = new ArrayList<>();
        for (JsonNode document : array.values()) {
            documents.add(withLocation(document, locationPrefix + document.path("id").asString()));
        }
        return List.copyOf(documents);
    }

    private static ObjectNode withLocation(JsonNode document, String location) {
        ObjectNode copy = (ObjectNode) document.deepCopy();
        ((ObjectNode) copy.get("meta")).put("location", location);
        return copy;
    }

    private static JsonNode read(JsonMapper jsonMapper, String file) {
        try (InputStream in = new ClassPathResource("scim/" + file).getInputStream()) {
            return jsonMapper.readTree(in);
        } catch (IOException exception) {
            throw new UncheckedIOException("Cannot read scim/" + file, exception);
        }
    }
}
