// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.text.Normalizer;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Branch names built from the project branch template, with the placeholders {ref} (story
 * reference, e.g. KAN-12), {uid} (story number) and {slug} (story name in lower-case ASCII). The
 * result follows git's ref name rules; characters of the reference that git or the template charset
 * refuse become '-'.
 */
public final class BranchNamer {

    public static final String REF = "{ref}";
    public static final String UID = "{uid}";
    public static final String SLUG = "{slug}";
    public static final int MAX_LENGTH = 200;
    static final int MAX_SLUG_LENGTH = 50;
    private static final String FALLBACK_SLUG = "story";
    private static final Pattern UNSAFE_REF = Pattern.compile("[^A-Za-z0-9._/-]");
    private static final Pattern NOT_SLUG = Pattern.compile("[^a-z0-9]+");

    private final String template;

    private BranchNamer(String template) {
        this.template = template;
    }

    /** IllegalArgumentException with a user-facing message when the template is unusable. */
    public static BranchNamer of(String template) {
        if (count(template, REF) > 1 || count(template, UID) > 1 || count(template, SLUG) > 1) {
            throw new IllegalArgumentException("Each placeholder appears at most once in the branch template");
        }
        if (!template.contains(REF) && !template.contains(UID)) {
            throw new IllegalArgumentException("The branch template contains {ref} or {uid}");
        }
        BranchNamer namer = new BranchNamer(template);
        String example = namer.name("KAN-12", 12, "Example story");
        if (!validRef(example)) {
            throw new IllegalArgumentException("The branch template does not give a valid git branch name");
        }
        return namer;
    }

    /** IllegalArgumentException when the name is not a valid branch name (unusual reference). */
    public String name(String reference, int uid, String storyName) {
        String withoutSlug = template.replace(REF, UNSAFE_REF.matcher(reference).replaceAll("-"))
                .replace(UID, String.valueOf(uid));
        String slug = slug(storyName, Math.max(0, MAX_LENGTH - withoutSlug.length() + SLUG.length()));
        String name = withoutSlug.replace(SLUG, slug);
        if (name.length() > MAX_LENGTH || !validRef(name)) {
            throw new IllegalArgumentException("The branch template does not give a valid git branch name");
        }
        return name;
    }

    static String slug(String text, int maxLength) {
        String ascii = Normalizer.normalize(text == null ? "" : text, Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "").toLowerCase(Locale.ROOT);
        String slug = NOT_SLUG.matcher(ascii).replaceAll("-").replaceAll("^-+|-+$", "");
        int limit = Math.min(MAX_SLUG_LENGTH, maxLength);
        if (slug.length() > limit) {
            slug = slug.substring(0, limit).replaceAll("-+$", "");
        }
        return slug.isEmpty() ? FALLBACK_SLUG.substring(0, Math.min(FALLBACK_SLUG.length(), limit)) : slug;
    }

    // git check-ref-format, for the characters the template and the reference may contain.
    static boolean validRef(String name) {
        if (name.isEmpty() || name.equals("@") || name.startsWith("/") || name.endsWith("/") || name.endsWith(".")
                || name.contains("..") || name.contains("//") || name.contains("@{") || name.startsWith("-")
                || UNSAFE_REF.matcher(name).find()) {
            return false;
        }
        for (String component : name.split("/")) {
            if (component.startsWith(".") || component.endsWith(".lock")) {
                return false;
            }
        }
        return true;
    }

    private static int count(String text, String token) {
        int count = 0;
        for (int index = text.indexOf(token); index >= 0; index = text.indexOf(token, index + token.length())) {
            count++;
        }
        return count;
    }
}
