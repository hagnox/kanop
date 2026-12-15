// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.mcp;

import lombok.RequiredArgsConstructor;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.model.ScriptJobStatus;
import org.tbounsiar.kanop.api.model.ScriptKind;
import org.tbounsiar.kanop.api.model.ScriptRunStatus;
import org.tbounsiar.kanop.scripting.admin.ScriptAdminAccess;

// The tools only read and trigger what the config folder defines: scripts, payloads and secrets are
// never returned, and nothing here writes a script.
@Component
@RequiredArgsConstructor
public class ScriptingTools {

    private static final int DEFAULT_PAGE_SIZE = 20;

    private final ToolSupport support;
    private final ScriptAdminAccess scripting;

    @McpTool(name = "get_scripting_status", description = "Administrators only. Get the scripting status: enabled or not, config folder, reload mode, engine, and each config file with its kind, status (OK or ERROR with the message) and summary. Script sources are never returned.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getScriptingStatus() {
        return support.call(scripting::status);
    }

    @McpTool(name = "reload_scripting", description = "Administrators only. Reload the scripting config folder from disk and return the new status. Fails with SCRIPTING_DISABLED when scripting is off.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object reloadScripting() {
        return support.call(() -> scripting.require().reload());
    }

    @McpTool(name = "list_script_runs", description = "Administrators only. List the runs of hooks, endpoints, schedules and mappings, newest first, with paging (total in the result). Payloads are never returned.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listScriptRuns(
            @McpToolParam(description = "HOOK, ENDPOINT, SCHEDULE or MAPPING", required = false) ScriptKind kind,
            @McpToolParam(description = "Name of the hook, endpoint, schedule or mapping", required = false) String name,
            @McpToolParam(description = "SUCCESS, REJECTED or FAILED", required = false) ScriptRunStatus status,
            @McpToolParam(description = "Page number, from 0 (default 0)", required = false) Integer page,
            @McpToolParam(description = "Page size, 1 to 100 (default 20)", required = false) Integer size) {
        return support.call(() -> scripting.require().runs(kind, name, status, ToolSupport.keep(page, 0),
                ToolSupport.keep(size, DEFAULT_PAGE_SIZE)));
    }

    @McpTool(name = "list_script_jobs", description = "Administrators only. List the asynchronous hook jobs, newest first, with paging (total in the result). Payloads are never returned.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listScriptJobs(
            @McpToolParam(description = "PENDING, RUNNING, DONE, FAILED or DEAD", required = false) ScriptJobStatus status,
            @McpToolParam(description = "Page number, from 0 (default 0)", required = false) Integer page,
            @McpToolParam(description = "Page size, 1 to 100 (default 20)", required = false) Integer size) {
        return support.call(() -> scripting.require().jobs(status, ToolSupport.keep(page, 0),
                ToolSupport.keep(size, DEFAULT_PAGE_SIZE)));
    }

    @McpTool(name = "retry_script_job", description = "Administrators only. Retry a FAILED or DEAD hook job: it goes back to PENDING with its attempts reset.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object retryScriptJob(@McpToolParam(description = "Numeric id of the job") Long jobId) {
        return support.call(() -> scripting.require().retryJob(jobId));
    }

    @McpTool(name = "run_script_schedule", description = "Destructive: administrators only. Run a schedule now, as its configured user, and return the recorded run: the script does whatever it is written for (changes in Kanop, calls to remote systems). Refused while the schedule is already running.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = false, openWorldHint = true))
    public Object runScriptSchedule(@McpToolParam(description = "Name of the schedule") String name) {
        return support.call(() -> scripting.require().runSchedule(name));
    }

    @McpTool(name = "preview_script_mapping", description = "Administrators only. Dry run of a membership mapping: computes the memberships it would add, update or remove, without applying anything. Login-only mappings cannot be run on demand.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = true))
    public Object previewScriptMapping(@McpToolParam(description = "Name of the mapping") String name) {
        return support.call(() -> scripting.require().dryRunMapping(name));
    }

    @McpTool(name = "run_script_mapping", description = "Destructive: administrators only. Run a membership mapping now and apply its diff: project memberships managed by the mapping are added, updated or removed (within its removal guard). Preview it first with preview_script_mapping.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = true, openWorldHint = true))
    public Object runScriptMapping(@McpToolParam(description = "Name of the mapping") String name) {
        return support.call(() -> scripting.require().runMapping(name));
    }
}
