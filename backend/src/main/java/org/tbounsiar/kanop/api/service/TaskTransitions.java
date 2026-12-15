// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.event.StateChangeCause;
import org.tbounsiar.kanop.api.event.TaskStateChangedEvent;
import org.tbounsiar.kanop.api.model.Task;
import org.tbounsiar.kanop.api.model.TaskState;
import org.tbounsiar.kanop.auth.CurrentUser;

@Component
@RequiredArgsConstructor
public class TaskTransitions {

    private final ApplicationEventPublisher events;

    public void change(Task task, TaskState to) {
        TaskState from = task.getState();
        task.setState(to);
        if (from != to && task.getId() != null) {
            events.publishEvent(new TaskStateChangedEvent(task.getId(), task.getProject().getId(), from, to,
                    CurrentUser.idOrNull(), StateChangeCause.orCurrent(null)));
        }
    }
}
