// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.bridge;

import java.time.Clock;
import java.time.Instant;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import lombok.experimental.Accessors;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.service.CommentService;
import org.tbounsiar.kanop.api.service.FeatureService;
import org.tbounsiar.kanop.api.service.ProjectService;
import org.tbounsiar.kanop.api.service.RequestValidator;
import org.tbounsiar.kanop.api.service.StoryPlanningService;
import org.tbounsiar.kanop.api.service.StoryService;
import org.tbounsiar.kanop.api.service.TaskService;
import org.tbounsiar.kanop.common.net.AddressGuard;
import org.tbounsiar.kanop.config.KanopProperties;
import org.tbounsiar.kanop.scripting.ConditionalOnScripting;
import org.tbounsiar.kanop.scripting.config.GlobalSettings;

@Component
@ConditionalOnScripting
@RequiredArgsConstructor
@Getter
@Accessors(fluent = true)
public class BridgeServices {

    private final ProjectService projectService;
    private final StoryService storyService;
    private final StoryPlanningService storyPlanningService;
    private final TaskService taskService;
    private final FeatureService featureService;
    private final CommentService commentService;
    private final RequestValidator validator;
    private final ScriptHttpTransport httpTransport;
    private final AddressGuard addressGuard;
    private final KanopProperties properties;
    private final Clock clock;

    public KanopBridge create(JsonCodec codec, String scriptName, boolean readOnly, GlobalSettings settings,
                              SecretValues secrets, Instant deadline) {
        ScriptHttp http = new ScriptHttp(codec, settings, httpTransport, addressGuard, secrets,
                properties.scripting().limits(), clock, deadline);
        return new KanopBridge(this, codec, scriptName, readOnly, http, secrets);
    }
}
