// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config.security;

import static org.junit.jupiter.api.Assertions.assertEquals;

import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import java.lang.reflect.Method;
import java.util.Arrays;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.core.annotation.AnnotationUtils;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.RequestMapping;
import org.tbounsiar.kanop.auth.token.AccessLevel;

/**
 * Read-only personal access tokens: every REST handler says whether it reads or writes ({@link AccessLevel} on the
 * method or its controller), and every MCP tool declares its {@code readOnlyHint}. Unmarked ones count as writes,
 * so this test is what keeps a new read from being refused, and a new write from passing unnoticed.
 */
class TokenAccessCoverageTest {

    private static final JavaClasses CLASSES = new ClassFileImporter()
            .withImportOption(ImportOption.Predefined.DO_NOT_INCLUDE_TESTS)
            .importPackages("org.tbounsiar.kanop");

    @Test
    void everyRestHandlerDeclaresItsLevel() {
        List<String> missing = CLASSES.stream()
                .map(javaClass -> javaClass.reflect())
                .filter(type -> AnnotatedElementUtils.hasAnnotation(type, Controller.class))
                .flatMap(type -> Arrays.stream(type.getDeclaredMethods())
                        .filter(method -> AnnotatedElementUtils.hasAnnotation(method, RequestMapping.class))
                        .filter(method -> !AnnotatedElementUtils.hasAnnotation(method, AccessLevel.class)
                                && !AnnotatedElementUtils.hasAnnotation(type, AccessLevel.class))
                        .map(method -> type.getSimpleName() + "." + method.getName()))
                .sorted()
                .toList();
        assertEquals(List.of(), missing, "REST handlers without @AccessLevel(READ|WRITE)");
    }

    @Test
    void everyMcpToolDeclaresWhetherItOnlyReads() {
        Object unset = AnnotationUtils.getDefaultValue(McpTool.class, "annotations");
        List<String> missing = CLASSES.stream()
                .map(javaClass -> javaClass.reflect())
                .flatMap(type -> Arrays.stream(type.getDeclaredMethods()))
                .filter(method -> method.isAnnotationPresent(McpTool.class))
                .filter(method -> method.getAnnotation(McpTool.class).annotations().equals(unset))
                .map(TokenAccessCoverageTest::toolName)
                .sorted()
                .toList();
        assertEquals(List.of(), missing, "MCP tools without annotations = @McpAnnotations(readOnlyHint = ...)");
    }

    private static String toolName(Method method) {
        return method.getAnnotation(McpTool.class).name();
    }
}
