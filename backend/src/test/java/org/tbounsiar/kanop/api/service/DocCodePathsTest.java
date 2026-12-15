// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;

import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;

class DocCodePathsTest {

    @Test
    void aPlainPathIsAFileOrAFolder() {
        assertThat(DocCodePaths.touches(List.of("src/auth"), List.of("src/auth"))).isTrue();
        assertThat(DocCodePaths.touches(List.of("src/auth"), List.of("src/auth/Login.java"))).isTrue();
        assertThat(DocCodePaths.touches(List.of("src/auth"), List.of("src/authz/Policy.java"))).isFalse();
        assertThat(DocCodePaths.touches(List.of("src/auth"), List.of("lib/src/auth/x"))).isFalse();
    }

    @Test
    void wildcardsFollowFolders() {
        assertThat(DocCodePaths.touches(List.of("src/auth/**"), List.of("src/auth/a/b/C.java"))).isTrue();
        assertThat(DocCodePaths.touches(List.of("*.md"), List.of("README.md"))).isTrue();
        assertThat(DocCodePaths.touches(List.of("*.md"), List.of("docs/README.md"))).isFalse();
        assertThat(DocCodePaths.touches(List.of("**/*.sql"), List.of("V1.sql", "db/migration/V2.sql"))).isTrue();
        assertThat(DocCodePaths.touches(List.of("**/*.sql"), List.of("db/V2.sqlx"))).isFalse();
        assertThat(DocCodePaths.touches(List.of("src/v?/api.ts"), List.of("src/v2/api.ts"))).isTrue();
        assertThat(DocCodePaths.touches(List.of("a+b/(x).txt"), List.of("a+b/(x).txt"))).isTrue();
        assertThat(DocCodePaths.touches(List.of("SRC/auth"), List.of("src/auth/x"))).isFalse();
    }

    @Test
    void doubleStarAlsoMatchesNoFolder() {
        assertThat(DocCodePaths.touches(List.of("src/auth/**"), List.of("src/auth"))).isTrue();
        assertThat(DocCodePaths.touches(List.of("src/**/api/*.ts"), List.of("src/api/a.ts", "x"))).isTrue();
        assertThat(DocCodePaths.touches(List.of("src/**/api/*.ts"), List.of("src/v1/v2/api/a.ts"))).isTrue();
        assertThat(DocCodePaths.touches(List.of("src/**/api/*.ts"), List.of("src/v1/api/x/a.ts"))).isFalse();
    }

    @Test
    void wildcardHeavyPatternsStayFast() {
        String stars = "*a".repeat(200) + "*b";
        String deep = "**/".repeat(150) + "x";
        String name = "a".repeat(250);
        String path = "a/".repeat(240) + "y";
        assertTimeoutPreemptively(Duration.ofSeconds(1), () -> {
            assertThat(DocCodePaths.touches(List.of(stars), List.of(name))).isFalse();
            assertThat(DocCodePaths.touches(List.of(deep), List.of(path))).isFalse();
        });
    }

    @Test
    void patternsAreNormalizedAndDeduplicated() {
        assertThat(DocCodePaths.normalize(List.of("./src/auth/", "src\\auth", "/docs//a.md", " b ")))
                .containsExactly("src/auth", "docs/a.md", "b");
    }

    @Test
    void relativeSegmentsAndEmptyPathsAreRefused() {
        assertThatThrownBy(() -> DocCodePaths.normalize(List.of("src/../x"))).isInstanceOf(ApiRuntimeException.class);
        assertThatThrownBy(() -> DocCodePaths.normalize(List.of("./"))).isInstanceOf(ApiRuntimeException.class);
        assertThatThrownBy(() -> DocCodePaths.normalize(List.of("a/./b"))).isInstanceOf(ApiRuntimeException.class);
    }
}
