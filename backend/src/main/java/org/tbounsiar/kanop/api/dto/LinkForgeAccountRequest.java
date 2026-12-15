// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.tbounsiar.kanop.api.model.ScmAccount;

/**
 * A GitHub, Gitea or Forgejo login, a GitLab username or a Bitbucket Cloud Atlassian account id (557058:...); it is
 * put in a forge URL, so only the characters forges allow.
 */
public record LinkForgeAccountRequest(
        @NotBlank @Size(max = ScmAccount.MAX_LOGIN_LENGTH)
        @Pattern(regexp = "^[A-Za-z0-9_][A-Za-z0-9_.:-]*$", message = "must be a forge login such as octocat")
        String login) {
}
