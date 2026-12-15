// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import java.nio.charset.StandardCharsets;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;
import org.springframework.web.util.HtmlUtils;
import org.tbounsiar.kanop.config.KanopProperties;

// Every mail Kanop sends carries the organisation branding: the product name as subject prefix, sender name and
// signature, and the mail-sized copy of the logo for light backgrounds (LoadedBranding.mailLogo) inline above an
// HTML copy of the text. Without it the mail stays plain text: a logo made for dark backgrounds would not show on
// a white mail.
@Component
@RequiredArgsConstructor
public class BrandedMail {

    private static final String LOGO_ID = "brand-logo";
    private static final String PNG = "image/png";
    // A trailing dot, comma or bracket ends the sentence, not the link.
    private static final Pattern LINK = Pattern.compile("https?://[^\\s<>\"]*[^\\s<>\".,;:!?)\\]]");

    private final BrandingStore store;
    private final KanopProperties properties;
    private final PublicLinks links;

    public String productName() {
        return store.loaded().productName();
    }

    public Brand current() {
        LoadedBranding branding = store.loaded();
        String name = branding.productName();
        return new Brand(name, properties.mail().sender(name), links.page("/"), branding.mailLogo());
    }

    public record Brand(String productName, InternetAddress sender, String site, byte[] logo) {

        public MimeMessage message(JavaMailSender mailSender, String to, String subject, String text)
                throws MessagingException {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, logo != null, StandardCharsets.UTF_8.name());
            helper.setFrom(sender);
            helper.setTo(to);
            helper.setSubject("[" + productName + "] " + subject);
            String body = text + "\n\n-- \n" + productName + " · " + site + "\n";
            if (logo == null) {
                helper.setText(body);
            } else {
                helper.setText(body, html(body));
                helper.addInline(LOGO_ID, new ByteArrayResource(logo), PNG);
            }
            return message;
        }

        // The text escaped as it is, the links to this instance made clickable. Any other address, from a comment
        // or a story name, stays text: a branded mail must not dress up a phishing link. site ends with '/', so
        // http://kanop.example.evil.org/ and http://kanop.example@evil.org/ stay text too.
        private String html(String body) {
            StringBuilder text = new StringBuilder();
            Matcher link = LINK.matcher(body);
            int last = 0;
            while (link.find()) {
                if (!link.group().startsWith(site)) {
                    continue;
                }
                String url = HtmlUtils.htmlEscape(link.group());
                text.append(HtmlUtils.htmlEscape(body.substring(last, link.start())))
                        .append("<a href=\"").append(url).append("\">").append(url).append("</a>");
                last = link.end();
            }
            text.append(HtmlUtils.htmlEscape(body.substring(last)));
            return "<!DOCTYPE html><html><body><p><img src=\"cid:" + LOGO_ID + "\" alt=\""
                    + HtmlUtils.htmlEscape(productName) + "\" style=\"max-height:48px;max-width:240px\"></p>"
                    + "<div style=\"white-space:pre-wrap;font-family:sans-serif\">" + text + "</div></body></html>";
        }
    }
}
