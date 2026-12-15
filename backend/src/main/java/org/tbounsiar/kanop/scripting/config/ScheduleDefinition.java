// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.config;

import java.time.ZoneId;
import org.springframework.scheduling.support.CronExpression;
import org.tbounsiar.kanop.scripting.engine.ScriptDefinition;
import org.tbounsiar.kanop.scripting.engine.ScriptLimits;

public record ScheduleDefinition(String name, String cron, CronExpression expression, ZoneId zone, String runAs,
                                 ScriptDefinition script, ScriptLimits limits) {
}
