// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.hook;

import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.config.security.ProjectSecurity;
import org.tbounsiar.kanop.scripting.ConditionalOnScripting;
import org.tbounsiar.kanop.scripting.config.HookDefinition;

// A hook only receives the data of projects its runAs user can read, by the project rules of a request
// of that user. A hook without projectKeys covers the projects its runAs user can read: the others are
// out of its scope. A hook that names a project its runAs user cannot read is misconfigured: denied.
@Component
@ConditionalOnScripting
@RequiredArgsConstructor
class HookScope {

    enum Decision {
        RUN, IGNORE, DENY
    }

    private final UserRepository userRepository;
    private final ProjectSecurity security;

    // A runAs user that cannot run scripts (unknown, disabled, administrator) gives RUN: the run then
    // fails closed with RUN_AS_UNAVAILABLE, so a validation hook still refuses the change.
    Decision decide(HookDefinition hook, Long projectId) {
        if (projectId == null) {
            return Decision.RUN;
        }
        Optional<User> runAs = userRepository.findByUsername(hook.runAs()).filter(User::isEnabled)
                .filter(user -> !user.isAdmin());
        if (runAs.isEmpty() || security.canRead(runAs.get(), projectId)) {
            return Decision.RUN;
        }
        return hook.filter().projectKeys().isEmpty() ? Decision.IGNORE : Decision.DENY;
    }

    static String notVisible(HookDefinition hook, String projectKey) {
        return "runAs " + hook.runAs() + " cannot read the project " + projectKey;
    }
}
