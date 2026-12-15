// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;

/** Every {@link AppDefinition} bean, sorted by id. */
@Component
public class AppCatalogue {

    private final List<AppDefinition> apps;
    private final Map<String, AppDefinition> byId;

    public AppCatalogue(List<AppDefinition> definitions) {
        this.apps = definitions.stream().sorted(Comparator.comparing(AppDefinition::id)).toList();
        this.byId = apps.stream().collect(Collectors.toUnmodifiableMap(AppDefinition::id, Function.identity()));
    }

    public List<AppDefinition> all() {
        return apps;
    }

    public Optional<AppDefinition> find(String id) {
        return Optional.ofNullable(id == null ? null : byId.get(id));
    }

    public AppDefinition require(String id) {
        return find(id).orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.APP_NOT_FOUND,
                "No such app in the catalogue"));
    }
}
