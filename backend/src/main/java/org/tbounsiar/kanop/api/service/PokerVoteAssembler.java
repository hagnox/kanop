// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.EnumSet;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.PokerCardDto;
import org.tbounsiar.kanop.api.dto.PokerRoundDto;
import org.tbounsiar.kanop.api.dto.PokerVoteDto;
import org.tbounsiar.kanop.api.dto.UserSummaryDto;
import org.tbounsiar.kanop.api.model.PokerCard;
import org.tbounsiar.kanop.api.model.PokerRound;
import org.tbounsiar.kanop.api.model.PokerRoundState;
import org.tbounsiar.kanop.api.model.PokerVote;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.ProjectRole;
import org.tbounsiar.kanop.api.model.Story;
import org.tbounsiar.kanop.api.model.User;

/** Builds the reader-independent view of a vote; the cards of a round still voting never enter the shared part. */
@Component
@RequiredArgsConstructor
public class PokerVoteAssembler {

    static final Set<ProjectRole> VOTER_ROLES = EnumSet.of(ProjectRole.SCRUM_MASTER, ProjectRole.TEAM_MEMBER);

    private final ProjectMembersView membersView;

    public PokerVoteView view(PokerVote vote) {
        return view(vote, voters(vote.getProject()));
    }

    public List<PokerVoteView> views(List<PokerVote> votes) {
        Map<Long, List<UserSummaryDto>> voters = new HashMap<>();
        return votes.stream().map(vote -> view(vote, voters.computeIfAbsent(vote.getProject().getId(),
                id -> voters(vote.getProject())))).toList();
    }

    private PokerVoteView view(PokerVote vote, List<UserSummaryDto> voters) {
        PokerRound current = vote.currentRound();
        Map<Long, String> currentCards = new HashMap<>();
        current.getCards().forEach(card -> currentCards.put(card.getVoter().getId(), card.getCard()));
        Story story = vote.getStory();
        Project project = vote.getProject();
        PokerVoteDto shared = new PokerVoteDto(vote.getId(), project.getId(), story.getId(), story.getUid(),
                story.getName(), vote.getState(), project.getPlanningPoker(),
                PokerDeck.cards(project.getPlanningPoker()), voters, current.getNumber(), current.getState(),
                vote.getRounds().stream().map(PokerVoteAssembler::round).toList(), null, vote.getEstimate(),
                summary(vote.getOpenedBy()), vote.getCreatedAt(), summary(vote.getClosedBy()), vote.getClosedAt(),
                vote.getUpdatedAt());
        return new PokerVoteView(shared, currentCards);
    }

    private List<UserSummaryDto> voters(Project project) {
        return membersView.list(project).stream()
                .filter(member -> member.roles().stream().anyMatch(VOTER_ROLES::contains))
                .map(member -> member.user()).toList();
    }

    private static PokerRoundDto round(PokerRound round) {
        boolean revealed = round.getState() == PokerRoundState.REVEALED;
        return new PokerRoundDto(round.getNumber(), round.getState(), round.getRevealedAt(),
                round.getCards().stream().map(card -> card(card, revealed)).toList());
    }

    private static PokerCardDto card(PokerCard card, boolean revealed) {
        return new PokerCardDto(UserSummaryDto.of(card.getVoter()), revealed ? card.getCard() : null,
                card.getCreatedAt());
    }

    private static UserSummaryDto summary(User user) {
        return user == null ? null : UserSummaryDto.of(user);
    }
}
