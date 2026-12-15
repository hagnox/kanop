// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.config.KanopProperties;

/** Absolute links to Kanop (KANOP_PUBLIC_URL, base path included), for mails, forge comments and webhook URLs. */
@Component
public class PublicLinks {

    private final String base;

    public PublicLinks(KanopProperties properties) {
        this.base = properties.publicBaseUrl();
    }

    /** path starts with '/'. */
    public String page(String path) {
        return base + path;
    }

    public String story(Long projectId, Long storyId) {
        return page("/projects/" + projectId + "/backlog?story=" + storyId);
    }
}
