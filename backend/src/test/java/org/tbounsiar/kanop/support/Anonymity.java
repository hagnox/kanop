// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.support;

import org.tbounsiar.kanop.api.model.User;

import static org.assertj.core.api.Assertions.assertThat;

/** Checks that a JSON text tells nothing about a user: no summary of them, no author or voter field. */
public final class Anonymity {

    private Anonymity() {
    }

    public static void assertNotMentioned(String json, User user) {
        assertThat(json).as("JSON naming %s", user.getUsername())
                .doesNotContain("\"username\":\"" + user.getUsername() + "\"")
                .doesNotContain("\"actorId\":" + user.getId() + ",")
                .doesNotContain("\"actorId\":" + user.getId() + "}")
                .doesNotContain("\"author\"")
                .doesNotContain("\"authorId\"")
                .doesNotContain("\"voters\"");
    }
}
