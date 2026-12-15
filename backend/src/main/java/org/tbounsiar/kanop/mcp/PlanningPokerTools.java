// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.mcp;

import java.math.BigDecimal;
import lombok.RequiredArgsConstructor;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.EstimateRequest;
import org.tbounsiar.kanop.api.dto.PokerCardRequest;
import org.tbounsiar.kanop.api.service.PlanningPokerService;

@Component
@RequiredArgsConstructor
public class PlanningPokerTools {

    private static final String APP = " Needs the planning-poker app active in the project (else APP_DISABLED).";

    private final ToolSupport support;
    private final PlanningPokerService poker;

    @McpTool(name = "list_poker_votes",
            description = "List the open planning poker votes of a project, or every vote of one story (newest first) with storyId. Product Owner, Scrum Master and developers only. Cards of a round still voting are hidden (card null); myCard is your own card in the current round. Empty while the planning-poker app is not active.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listPokerVotes(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of a story: all its votes, closed ones included", required = false) Long storyId) {
        return support.call(() -> poker.list(projectId, storyId));
    }

    @McpTool(name = "get_poker_vote",
            description = "Get a planning poker vote: state, deck of cards, voters, rounds with who voted (cards shown once the round is revealed), your own card (myCard) and the estimate set at closing.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getPokerVote(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the vote") Long voteId) {
        return support.call(() -> poker.get(projectId, voteId));
    }

    @McpTool(name = "open_poker_vote",
            description = "Open a planning poker vote on an accepted or estimated story (Product Owner or Scrum Master); one open vote per story." + APP,
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, openWorldHint = false))
    public Object openPokerVote(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the story") Long storyId) {
        return support.call(() -> poker.open(projectId, storyId));
    }

    @McpTool(name = "play_poker_vote_card",
            description = "Play or change your card in the current round of a vote while it is voting (Scrum Master or developer). The card is one of the vote's cards (deck of the project's scale, ? when unsure); the others cannot see it before the reveal." + APP,
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object playPokerVoteCard(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the vote") Long voteId,
            @McpToolParam(description = "Card value, e.g. 5 or ?") String card) {
        return support.call(() -> poker.play(projectId, voteId, support.validated(new PokerCardRequest(card)).card()));
    }

    @McpTool(name = "reveal_poker_vote",
            description = "Reveal the cards of the current round (Product Owner or Scrum Master), whoever has voted." + APP,
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, openWorldHint = false))
    public Object revealPokerVote(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the vote") Long voteId) {
        return support.call(() -> poker.reveal(projectId, voteId));
    }

    @McpTool(name = "start_poker_vote_round",
            description = "After a reveal, start a new round of the same vote: everybody plays again; the earlier rounds are kept (Product Owner or Scrum Master)." + APP,
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, openWorldHint = false))
    public Object startPokerVoteRound(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the vote") Long voteId) {
        return support.call(() -> poker.newRound(projectId, voteId));
    }

    @McpTool(name = "estimate_poker_vote",
            description = "After a reveal, set the agreed value as the story's estimate (same rule as estimate_story) and close the vote (Product Owner or Scrum Master)." + APP,
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, openWorldHint = false))
    public Object estimatePokerVote(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the vote") Long voteId,
            @McpToolParam(description = "Agreed effort points (0 to 999.99)") BigDecimal effort) {
        return support.call(() -> poker.estimate(projectId, voteId, support.validated(new EstimateRequest(effort)).effort()));
    }

    @McpTool(name = "close_poker_vote",
            description = "Close an open vote without changing the story's estimate (Product Owner or Scrum Master). The rounds are kept." + APP,
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object closePokerVote(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the vote") Long voteId) {
        return support.call(() -> poker.close(projectId, voteId));
    }
}
