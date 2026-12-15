// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scm;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.tbounsiar.kanop.scm.GiteaProvider.Flavor;
import tools.jackson.databind.json.JsonMapper;

/** One GiteaProvider per flavour, so that ScmProviders finds both types. */
@Configuration(proxyBeanMethods = false)
class GiteaProviders {

    @Bean
    GiteaProvider giteaProvider(ForgeHttp http, JsonMapper jsonMapper) {
        return new GiteaProvider(Flavor.GITEA, http, jsonMapper);
    }

    @Bean
    GiteaProvider forgejoProvider(ForgeHttp http, JsonMapper jsonMapper) {
        return new GiteaProvider(Flavor.FORGEJO, http, jsonMapper);
    }
}
