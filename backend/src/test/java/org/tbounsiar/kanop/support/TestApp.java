// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.support;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.service.AppDefinition;

/** An app of the catalogue in tests only, that records its hook calls. */
@Component
public class TestApp implements AppDefinition {

    public static final String ID = "test-app";

    private final Map<Long, List<String>> calls = new ConcurrentHashMap<>();

    @Override
    public String id() {
        return ID;
    }

    @Override
    public String name() {
        return "Test app";
    }

    @Override
    public String description() {
        return "An app that exists in the tests only.";
    }

    @Override
    public String docsPath() {
        return "user-guide/apps/";
    }

    @Override
    public void onEnable(Long projectId) {
        calls.computeIfAbsent(projectId, id -> new ArrayList<>()).add("enable");
    }

    @Override
    public void onDisable(Long projectId) {
        calls.computeIfAbsent(projectId, id -> new ArrayList<>()).add("disable");
    }

    public List<String> calls(Long projectId) {
        return List.copyOf(calls.getOrDefault(projectId, List.of()));
    }

    public void reset() {
        calls.clear();
    }
}
