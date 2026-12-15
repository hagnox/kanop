// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config.security;

import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.Team;
import org.tbounsiar.kanop.api.model.TeamMember;
import org.tbounsiar.kanop.api.model.TeamRole;
import org.tbounsiar.kanop.api.repository.TeamMemberRepository;
import org.tbounsiar.kanop.api.repository.TeamRepository;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.auth.KanopPrincipal;
import org.tbounsiar.kanop.auth.token.TokenLimits;

/** Team access rules (legacy TeamController): the owner and Scrum Masters manage a team, admin passes. */
@Component("teamSecurity")
@RequiredArgsConstructor
public class TeamSecurity {

    private final TeamRepository teamRepository;
    private final TeamMemberRepository teamMemberRepository;

    // Members (any team role) and the owner see the team; anyone else gets 404, so ids cannot be probed.
    public boolean visible(Long teamId) {
        if (!isMember(teamId)) {
            throw new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.TEAM_NOT_FOUND);
        }
        return true;
    }

    // Owner, any team role or admin; never throws.
    public boolean isMember(Long teamId) {
        KanopPrincipal principal = CurrentUser.get().orElse(null);
        Team team = teamId == null ? null : teamRepository.findById(teamId).orElse(null);
        return principal != null && team != null
                && (principal.admin() || owner(team, principal) || row(teamId, principal).isPresent());
    }

    public boolean isManager(Long teamId) {
        return check(teamId, true);
    }

    public boolean isOwner(Long teamId) {
        return check(teamId, false);
    }

    // Managing a team reaches every project of the team: never through a token limited to some projects.
    private boolean check(Long teamId, boolean scrumMasterPasses) {
        KanopPrincipal principal = CurrentUser.get().orElse(null);
        if (TokenLimits.current().projectLimited()) {
            return false;
        }
        Team team = teamId == null ? null : teamRepository.findById(teamId).orElse(null);
        if (principal == null || team == null) {
            return false;
        }
        if (principal.admin() || owner(team, principal)) {
            return true;
        }
        return scrumMasterPasses
                && row(teamId, principal).map(TeamMember::getRole).filter(TeamRole.SCRUM_MASTER::equals).isPresent();
    }

    private static boolean owner(Team team, KanopPrincipal principal) {
        return team.getOwner().getId().equals(principal.id());
    }

    private Optional<TeamMember> row(Long teamId, KanopPrincipal principal) {
        return teamMemberRepository.findByTeamIdAndUserId(teamId, principal.id());
    }
}
