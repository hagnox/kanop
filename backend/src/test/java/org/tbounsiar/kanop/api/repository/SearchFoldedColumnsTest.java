// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.regex.Pattern;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.tbounsiar.kanop.common.TextFold;

class SearchFoldedColumnsTest {

    @ParameterizedTest
    @ValueSource(strings = {"postgresql", "h2"})
    void theEightGeneratedColumnsFoldLikeTextFold(String vendor) throws IOException {
        String migration;
        try (InputStream in = getClass().getResourceAsStream(
                "/db/vendor/" + vendor + "/V63__search_folded_columns.sql")) {
            assertThat(in).isNotNull();
            migration = new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
        String fold = "'" + TextFold.FROM + "', '" + TextFold.TO + "'";
        assertThat(Pattern.compile("translate\\(lower\\(").matcher(migration).results().count()).isEqualTo(8);
        assertThat(Pattern.compile(Pattern.quote(fold)).matcher(migration).results().count()).isEqualTo(8);
    }
}
