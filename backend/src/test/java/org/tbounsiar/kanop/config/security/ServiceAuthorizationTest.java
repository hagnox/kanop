// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config.security;

import static org.junit.jupiter.api.Assertions.assertEquals;

import com.tngtech.archunit.core.domain.JavaClass;
import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.domain.JavaCodeUnit;
import com.tngtech.archunit.core.domain.JavaMethod;
import com.tngtech.archunit.core.domain.JavaModifier;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.context.event.EventListener;
import org.springframework.security.access.annotation.Secured;
import org.springframework.security.access.prepost.PostAuthorize;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.bind.annotation.RestController;

/**
 * Deny by default: controllers and MCP tools carry no authorization of their own, so every service method
 * they reach must say who may call it ({@code permitAll()} included, for the public endpoints that check
 * a signature or a token themselves). A helper without a rule is package-private.
 */
class ServiceAuthorizationTest {

    private static final JavaClasses CLASSES = new ClassFileImporter()
            .withImportOption(ImportOption.Predefined.DO_NOT_INCLUDE_TESTS)
            .importPackages("org.tbounsiar.kanop");

    @Test
    void everyServiceMethodCalledByAControllerOrAToolIsAuthorized() {
        List<String> missing = servicesCalledByEntryPoints().stream()
                .filter(method -> !authorized(method))
                .map(JavaMethod::getFullName)
                .distinct()
                .sorted()
                .toList();
        assertEquals(List.of(), missing);
    }

    // Covers the helpers next to the entry methods: a later controller or tool calling one would be open.
    @Test
    void everyPublicMethodOfTheseServicesIsAuthorized() {
        Set<JavaClass> services = servicesCalledByEntryPoints().stream()
                .map(JavaMethod::getOwner)
                .collect(Collectors.toSet());
        List<String> missing = services.stream()
                .flatMap(service -> service.getMethods().stream())
                .filter(method -> method.getModifiers().contains(JavaModifier.PUBLIC))
                .filter(method -> !method.getModifiers().contains(JavaModifier.STATIC))
                .filter(method -> !method.getModifiers().contains(JavaModifier.SYNTHETIC))
                .filter(method -> !method.isAnnotatedWith(EventListener.class)
                        && !method.isAnnotatedWith(TransactionalEventListener.class))
                .filter(method -> !authorized(method))
                .map(JavaMethod::getFullName)
                .sorted()
                .toList();
        assertEquals(List.of(), missing);
    }

    private static List<JavaMethod> servicesCalledByEntryPoints() {
        return CLASSES.stream()
                .filter(ServiceAuthorizationTest::isEntryPoint)
                .flatMap(entryPoint -> entryPoint.getCodeUnits().stream())
                .flatMap(ServiceAuthorizationTest::calledMethods)
                .filter(method -> method.getOwner().isAnnotatedWith(Service.class))
                .toList();
    }

    private static boolean isEntryPoint(JavaClass type) {
        return type.isAnnotatedWith(RestController.class)
                || type.getMethods().stream().anyMatch(method -> method.isAnnotatedWith(McpTool.class));
    }

    private static Stream<JavaMethod> calledMethods(JavaCodeUnit unit) {
        return Stream.concat(
                unit.getMethodCallsFromSelf().stream().flatMap(call -> call.getTarget().resolveMember().stream()),
                unit.getMethodReferencesFromSelf().stream()
                        .flatMap(reference -> reference.getTarget().resolveMember().stream()));
    }

    private static boolean authorized(JavaMethod method) {
        return hasRule(method.getOwner()) || Stream.of(PreAuthorize.class, PostAuthorize.class, Secured.class)
                .anyMatch(method::isAnnotatedWith);
    }

    private static boolean hasRule(JavaClass type) {
        return Stream.of(PreAuthorize.class, PostAuthorize.class, Secured.class).anyMatch(type::isAnnotatedWith);
    }
}
