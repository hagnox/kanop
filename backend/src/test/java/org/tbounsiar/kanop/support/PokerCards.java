// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.support;

import static org.assertj.core.api.Assertions.assertThat;

import com.jayway.jsonpath.JsonPath;
import java.util.List;
import java.util.Map;

/**
 * Checks that a vote, or every vote of a list, as some reader got it discloses no card of a round still voting
 * but the reader's own (myCard).
 */
public final class PokerCards {

    private PokerCards() {
    }

    // ownCard "none": the reader has played no card in the current round.
    public static void assertHidden(String json, String path, String ownCard) {
        Object read = JsonPath.read(json, path);
        List<?> votes = read instanceof List<?> list ? list : List.of(read);
        assertThat(votes).as("votes in " + json).isNotEmpty();
        for (Object vote : votes) {
            assertVoteHidden((Map<?, ?>) vote, ownCard, json);
        }
    }

    private static void assertVoteHidden(Map<?, ?> vote, String ownCard, String json) {
        for (Object round : (List<?>) vote.get("rounds")) {
            Map<?, ?> fields = (Map<?, ?>) round;
            if ("VOTING".equals(fields.get("state"))) {
                for (Object card : (List<?>) fields.get("votes")) {
                    assertThat(((Map<?, ?>) card).get("card")).as("card of a round still voting in " + json).isNull();
                }
            }
        }
        if ("none".equals(ownCard)) {
            assertThat(vote.get("myCard")).as("myCard in " + json).isNull();
        } else {
            assertThat(vote.get("myCard")).as("myCard in " + json).isEqualTo(ownCard);
        }
    }
}
