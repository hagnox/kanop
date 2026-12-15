// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scm;

import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.ScmType;

@Component
public class ScmProviders {

    private final Map<ScmType, ScmProvider> providers = new EnumMap<>(ScmType.class);

    public ScmProviders(List<ScmProvider> providers) {
        providers.forEach(provider -> this.providers.put(provider.type(), provider));
    }

    /** The forge types whose commit statuses are polled. */
    public Set<ScmType> pollingCommitStatuses() {
        return providers.values().stream().filter(ScmProvider::pollsCommitStatuses).map(ScmProvider::type)
                .collect(Collectors.toUnmodifiableSet());
    }

    /** 400 SCM_TYPE_NOT_SUPPORTED for a forge type without implementation yet. */
    public ScmProvider get(ScmType type) {
        ScmProvider provider = providers.get(type);
        if (provider == null) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.SCM_TYPE_NOT_SUPPORTED,
                    "Forge type " + type + " is not supported yet");
        }
        return provider;
    }
}
