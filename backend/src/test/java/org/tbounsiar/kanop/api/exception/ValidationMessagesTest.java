// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.exception;

import static org.assertj.core.api.Assertions.assertThat;

import jakarta.validation.Valid;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

class ValidationMessagesTest {

    private static ValidatorFactory factory;
    private static Validator validator;

    record Item(@Size(min = 2, max = 5) String name) {
    }

    record Form(@NotNull Integer count, @Max(10) Integer max, @DecimalMax(value = "1.5", inclusive = false) BigDecimal ratio,
                @Email String email, @Size(min = 3) List<String> codes, @Size(min = 4, max = 4) String pin,
                @Size(max = 3, message = "keep it short") String nick, List<@Valid Item> items) {
    }

    @BeforeAll
    static void start() {
        factory = Validation.buildDefaultValidatorFactory();
        validator = factory.getValidator();
    }

    @AfterAll
    static void stop() {
        factory.close();
    }

    @Test
    void everyFieldIsNamedInPlainWords() {
        Form form = new Form(null, 11, new BigDecimal("1.5"), "nope", List.of("a"), "12", "long nick",
                List.of(new Item("ok"), new Item("x")));
        Map<String, String> fields = ValidationMessages.fields(validator.validate(form));
        assertThat(fields).containsExactly(
                Map.entry("codes", "at least 3 items"),
                Map.entry("count", "required"),
                Map.entry("email", "must be an e-mail address"),
                Map.entry("items[1].name", "between 2 and 5 characters"),
                Map.entry("max", "at most 10"),
                Map.entry("nick", "keep it short"),
                Map.entry("pin", "exactly 4 characters"),
                Map.entry("ratio", "less than 1.5"));
    }

    @Test
    void theSummaryListsTheFieldsWithoutTheRejectedValues() {
        Form form = new Form(1, 1, BigDecimal.ONE, null, null, null, "secret value", null);
        Map<String, String> fields = ValidationMessages.fields(validator.validate(form));
        assertThat(ValidationMessages.summary(fields)).isEqualTo("nick: keep it short");
        assertThat(new ValidationException(fields).getMessage()).doesNotContain("secret");
    }
}
