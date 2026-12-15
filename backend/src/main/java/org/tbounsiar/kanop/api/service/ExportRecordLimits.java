// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Size;
import java.lang.reflect.AnnotatedParameterizedType;
import java.lang.reflect.AnnotatedType;
import java.lang.reflect.RecordComponent;
import java.math.BigDecimal;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.function.Consumer;

/**
 * Fits a record of {@link org.tbounsiar.kanop.api.dto.ProjectExportDocument} to the {@code @Size} and
 * {@code @Digits} limits its components declare: longer texts are cut, longer lists keep their first items, and a
 * number with more integer digits than allowed is left out. A file from another tool can
 * hold more than Kanop allows; cutting keeps the rest of the item instead of refusing the whole import. The limits are
 * read from the record, so they cannot drift from what the validator checks.
 */
final class ExportRecordLimits {

    private ExportRecordLimits() {
    }

    /** A value cut: {@code field} such as "sprint.retrospective", {@code label} "sprint retrospective". */
    record Cut(String field, String label) {
    }

    /** The record fitted to its limits; {@code changed} hears each cut. */
    @SuppressWarnings("unchecked")
    static <T extends Record> T fit(T record, Consumer<Cut> changed) {
        RecordComponent[] components = record.getClass().getRecordComponents();
        Object[] values = new Object[components.length];
        boolean any = false;
        for (int index = 0; index < components.length; index++) {
            Object value = read(components[index], record);
            values[index] = fit(record, components[index], value, changed);
            any |= values[index] != value;
        }
        if (!any) {
            return record;
        }
        Class<?>[] types = Arrays.stream(components).map(RecordComponent::getType).toArray(Class<?>[]::new);
        try {
            return (T) record.getClass().getDeclaredConstructor(types).newInstance(values);
        } catch (ReflectiveOperationException exception) {
            throw new IllegalStateException("Cannot rebuild " + record.getClass(), exception);
        }
    }

    private static Object fit(Record record, RecordComponent component, Object value, Consumer<Cut> changed) {
        Digits digits = component.getAccessor().getAnnotation(Digits.class);
        if (value instanceof BigDecimal number && digits != null
                && number.precision() - number.scale() > digits.integer()) {
            changed.accept(cut(record, component));
            return null;
        }
        Size size = component.getAccessor().getAnnotation(Size.class);
        if (value instanceof String text && size != null && text.length() > size.max()) {
            changed.accept(cut(record, component));
            return cut(text, size.max());
        }
        if (!(value instanceof List<?> list)) {
            return value;
        }
        List<?> kept = list;
        if (size != null && list.size() > size.max()) {
            changed.accept(cut(record, component));
            kept = list.subList(0, size.max());
        }
        Size itemSize = itemSize(component.getAnnotatedType());
        if (itemSize != null && kept.stream().anyMatch(item -> item instanceof String text
                && text.length() > itemSize.max())) {
            changed.accept(cut(record, component));
            kept = kept.stream().map(item -> item instanceof String text ? cut(text, itemSize.max()) : item)
                    .distinct().toList();
        }
        return kept == list ? list : List.copyOf(kept);
    }

    private static Size itemSize(AnnotatedType type) {
        return type instanceof AnnotatedParameterizedType parameterized
                && parameterized.getAnnotatedActualTypeArguments().length == 1
                ? parameterized.getAnnotatedActualTypeArguments()[0].getAnnotation(Size.class) : null;
    }

    private static String cut(String text, int max) {
        if (text.length() <= max) {
            return text;
        }
        int end = Character.isHighSurrogate(text.charAt(max - 1)) ? max - 1 : max;
        return text.substring(0, end).strip();
    }

    /** "SprintData" and "doneDefinition" give "sprint.doneDefinition" and "sprint done definition". */
    private static Cut cut(Record record, RecordComponent component) {
        String type = record.getClass().getSimpleName().replaceFirst("Data$", "");
        return new Cut(Character.toLowerCase(type.charAt(0)) + type.substring(1) + "." + component.getName(),
                words(type) + " " + words(component.getName()));
    }

    private static String words(String camelCase) {
        return camelCase.replaceAll("(?<=[a-z])(?=[A-Z])", " ").toLowerCase(Locale.ROOT);
    }

    private static Object read(RecordComponent component, Record record) {
        try {
            return component.getAccessor().invoke(record);
        } catch (ReflectiveOperationException exception) {
            throw new IllegalStateException("Cannot read " + component, exception);
        }
    }
}
