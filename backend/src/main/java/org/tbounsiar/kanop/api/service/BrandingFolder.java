// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.InvalidPathException;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.BrandingItemDto;
import org.tbounsiar.kanop.api.dto.BrandingSettings;
import org.tbounsiar.kanop.api.dto.StoredImage;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.model.BrandingAssetKind;
import org.tbounsiar.kanop.common.Hashes;
import tools.jackson.core.JacksonException;
import tools.jackson.core.StreamReadFeature;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Reads the branding folder with the checks of the former uploads: the texts of branding.json against the
 * BrandingSettings constraints, the logos and the favicon through BrandingAssetSanitizer. Each item is judged
 * alone: a refused one keeps the Kanop default and the others still apply. Never throws, so a bad folder never
 * stops Kanop from starting. Warnings carry Kanop's own messages, never the content of a file.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class BrandingFolder {

    public static final String SETTINGS_FILE = "branding.json";
    static final int MAX_SETTINGS_BYTES = 16 * 1024;
    private static final int MAX_IGNORED_KEYS = 10;
    private static final int MAX_KEY_LENGTH = 64;

    private static final JsonMapper JSON = JsonMapper.builder()
            .enable(StreamReadFeature.STRICT_DUPLICATE_DETECTION)
            .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
            .build();

    private final BrandingAssetSanitizer sanitizer;
    private final Validator validator;

    public LoadedBranding read(String dir) {
        if (dir == null || dir.isBlank()) {
            return LoadedBranding.NONE;
        }
        String folder = dir.strip();
        Path path = directory(folder);
        if (path == null) {
            log.warn("Branding folder {} (kanop.branding.dir) does not exist or is not a directory: the Kanop look"
                    + " stays", folder);
            return LoadedBranding.unreadable(folder, "The folder does not exist or is not a directory");
        }
        Map<String, BrandingItemDto> items = LoadedBranding.unsetItems();
        List<String> ignoredKeys = new ArrayList<>();
        BrandingSettings settings = readSettings(path.resolve(SETTINGS_FILE), items, ignoredKeys);
        Map<BrandingAssetKind, StoredImage> assets = new EnumMap<>(BrandingAssetKind.class);
        for (BrandingAssetKind kind : BrandingAssetKind.values()) {
            StoredImage image = readAsset(path, kind, items);
            if (image != null) {
                assets.put(kind, image);
            }
        }
        byte[] mailLogo = mailLogo(assets.get(BrandingAssetKind.LOGO_LIGHT), items);
        LoadedBranding loaded = new LoadedBranding(folder, null, settings, assets, mailLogo, items, ignoredKeys);
        logRead(loaded);
        return loaded;
    }

    private static Path directory(String folder) {
        try {
            Path path = Path.of(folder);
            return Files.isDirectory(path) ? path : null;
        } catch (InvalidPathException exception) {
            return null;
        }
    }

    private BrandingSettings readSettings(Path file, Map<String, BrandingItemDto> items, List<String> ignoredKeys) {
        if (!Files.exists(file)) {
            return BrandingSettings.DEFAULTS;
        }
        JsonNode root;
        try {
            root = parse(file);
        } catch (RefusedFileException exception) {
            LoadedBranding.SETTINGS.forEach(name -> refuse(items, name, SETTINGS_FILE, exception.getMessage()));
            return BrandingSettings.DEFAULTS;
        }
        Map<String, String> texts = new HashMap<>();
        Map<String, String> typeErrors = new HashMap<>();
        for (String name : LoadedBranding.SETTINGS) {
            JsonNode node = root.get(name);
            if (node == null || node.isNull()) {
                continue;
            }
            if (node.isString()) {
                texts.put(name, node.stringValue());
            } else {
                typeErrors.put(name, "must be text");
            }
        }
        root.propertyNames().stream().filter(key -> !LoadedBranding.SETTINGS.contains(key))
                .limit(MAX_IGNORED_KEYS)
                .map(key -> key.length() > MAX_KEY_LENGTH ? key.substring(0, MAX_KEY_LENGTH) + "…" : key)
                .forEach(ignoredKeys::add);
        if (!ignoredKeys.isEmpty()) {
            log.warn("Branding file {} has keys Kanop does not read, ignored: {}", SETTINGS_FILE, ignoredKeys);
        }
        // A blank sign-in message means none, not an invalid one.
        texts.computeIfPresent(LoadedBranding.LOGIN_MESSAGE, (name, message) -> message.isBlank() ? null : message);
        BrandingSettings raw = new BrandingSettings(texts.get(LoadedBranding.PRODUCT_NAME),
                texts.get(LoadedBranding.BRAND_COLOR), texts.get(LoadedBranding.LOGIN_MESSAGE));
        String productName = checked(raw, LoadedBranding.PRODUCT_NAME, texts, typeErrors, items);
        String brandColor = checked(raw, LoadedBranding.BRAND_COLOR, texts, typeErrors, items);
        String loginMessage = checked(raw, LoadedBranding.LOGIN_MESSAGE, texts, typeErrors, items);
        return new BrandingSettings(productName == null ? null : productName.strip(),
                brandColor == null ? null : brandColor.toLowerCase(Locale.ROOT),
                loginMessage == null ? null : loginMessage.strip());
    }

    private static JsonNode parse(Path file) throws RefusedFileException {
        byte[] bytes = readFile(file, SETTINGS_FILE, MAX_SETTINGS_BYTES);
        if (bytes.length > MAX_SETTINGS_BYTES) {
            throw new RefusedFileException(SETTINGS_FILE + " must not exceed " + MAX_SETTINGS_BYTES / 1024 + " KB");
        }
        if (new String(bytes, StandardCharsets.UTF_8).isBlank()) {
            throw new RefusedFileException(SETTINGS_FILE + " is empty");
        }
        JsonNode root;
        try {
            root = JSON.readTree(bytes);
        } catch (JacksonException exception) {
            // Jackson's message quotes the input: only the position is kept.
            throw new RefusedFileException(SETTINGS_FILE + " is not valid JSON" + position(exception));
        }
        if (root == null || !root.isObject()) {
            throw new RefusedFileException(SETTINGS_FILE + " must hold a JSON object");
        }
        return root;
    }

    private static String position(JacksonException exception) {
        var location = exception.getLocation();
        return location == null || location.getLineNr() < 1 ? ""
                : " (line " + location.getLineNr() + ", column " + location.getColumnNr() + ")";
    }

    // The value when it passes the constraints, else null with the item refused.
    private String checked(BrandingSettings raw, String name, Map<String, String> texts,
                           Map<String, String> typeErrors, Map<String, BrandingItemDto> items) {
        if (typeErrors.containsKey(name)) {
            refuse(items, name, SETTINGS_FILE, typeErrors.get(name));
            return null;
        }
        String value = texts.get(name);
        if (value == null) {
            return null;
        }
        String violations = validator.validateProperty(raw, name).stream()
                .map(ConstraintViolation::getMessage).sorted().collect(Collectors.joining("; "));
        if (!violations.isEmpty()) {
            refuse(items, name, SETTINGS_FILE, violations);
            return null;
        }
        items.put(name, BrandingItemDto.read(SETTINGS_FILE));
        return value;
    }

    private StoredImage readAsset(Path folder, BrandingAssetKind kind, Map<String, BrandingItemDto> items) {
        List<String> present = kind.fileNames().stream().filter(name -> Files.exists(folder.resolve(name)))
                .toList();
        if (present.isEmpty()) {
            return null;
        }
        String name = present.getFirst();
        if (present.size() > 1) {
            refuse(items, kind.itemName(), name, "Keep only one of " + String.join(" and ", present));
            return null;
        }
        try {
            byte[] bytes = readFile(folder.resolve(name), name, BrandingAssetSanitizer.MAX_BYTES);
            SanitizedImage image = sanitizer.sanitize(kind, bytes);
            items.put(kind.itemName(), BrandingItemDto.read(name));
            return new StoredImage(image.content(), image.mediaType(), Hashes.sha256Hex(image.content()));
        } catch (RefusedFileException | ApiRuntimeException exception) {
            refuse(items, kind.itemName(), name, exception.getMessage());
            return null;
        }
    }

    // Mail clients do not all show SVG, so only a PNG light logo goes into mails. One too heavy at mail size is
    // left out of mails only: the pages still show it.
    private byte[] mailLogo(StoredImage light, Map<String, BrandingItemDto> items) {
        if (light == null || !RasterType.PNG.mediaType().equals(light.mediaType())) {
            return null;
        }
        try {
            return sanitizer.mailLogo(light.content());
        } catch (ApiRuntimeException exception) {
            log.warn("Branding {} from {} is left out of e-mails: {}", BrandingAssetKind.LOGO_LIGHT.itemName(),
                    items.get(BrandingAssetKind.LOGO_LIGHT.itemName()).file(), exception.getMessage());
            return null;
        }
    }

    // At most limit + 1 bytes: enough to tell a file over the limit without reading it all.
    private static byte[] readFile(Path file, String name, int limit) throws RefusedFileException {
        if (!Files.isRegularFile(file)) {
            throw new RefusedFileException(name + " is not a regular file");
        }
        try (InputStream in = Files.newInputStream(file)) {
            return in.readNBytes(limit + 1);
        } catch (IOException exception) {
            throw new RefusedFileException(name + " cannot be read");
        }
    }

    private static void refuse(Map<String, BrandingItemDto> items, String item, String file, String error) {
        items.put(item, BrandingItemDto.refused(file, error));
        log.warn("Branding {} from {} refused, the Kanop default applies: {}", item, file, error);
    }

    private static void logRead(LoadedBranding loaded) {
        List<String> set = new ArrayList<>();
        List<String> refused = new ArrayList<>();
        loaded.items().forEach((item, report) -> {
            if (report.source() == BrandingItemDto.Source.FILE) {
                set.add(item);
            } else if (report.error() != null) {
                refused.add(item);
            }
        });
        log.info("Branding folder {} read: set {}, refused {}. A change needs a restart", loaded.folder(), set,
                refused);
    }

    private static final class RefusedFileException extends Exception {

        RefusedFileException(String message) {
            super(message, null, false, false);
        }
    }
}
