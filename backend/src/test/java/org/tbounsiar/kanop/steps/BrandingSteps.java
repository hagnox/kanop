// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import io.cucumber.java.After;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Comparator;
import java.util.stream.Stream;
import javax.imageio.ImageIO;
import javax.xml.parsers.DocumentBuilderFactory;
import lombok.RequiredArgsConstructor;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpMethod;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.util.AopTestUtils;
import org.springframework.test.util.ReflectionTestUtils;
import org.tbounsiar.kanop.api.dto.BrandingItemDto;
import org.tbounsiar.kanop.api.dto.ContentVersion;
import org.tbounsiar.kanop.api.dto.StoredImage;
import org.tbounsiar.kanop.api.model.BrandingAssetKind;
import org.tbounsiar.kanop.api.service.BrandingFolder;
import org.tbounsiar.kanop.api.service.BrandingStore;
import org.tbounsiar.kanop.api.service.LoadedBranding;
import org.tbounsiar.kanop.support.BrandingFixtures;
import org.tbounsiar.kanop.support.PhotoFixtures;
import org.w3c.dom.Element;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;

/**
 * The branding folder is read once at startup: these steps fill a temporary folder, then read it the way the
 * application does at startup and put the result in the running store. The previous branding comes back after
 * each scenario.
 */
@RequiredArgsConstructor
public class BrandingSteps {

    private static final String LOADED = "loaded";

    private final ApiSteps apiSteps;
    private final BrandingStore store;
    private final BrandingFolder folder;

    private LoadedBranding saved;
    private Path dir;
    private String configured;
    private ListAppender<ILoggingEvent> log;

    @After
    public void restoreBranding() throws IOException {
        if (saved != null) {
            ReflectionTestUtils.setField(target(), LOADED, saved);
            saved = null;
        }
        if (log != null) {
            logger().detachAppender(log);
            log = null;
        }
        if (dir != null) {
            try (Stream<Path> paths = Files.walk(dir)) {
                for (Path path : paths.sorted(Comparator.reverseOrder()).toList()) {
                    Files.delete(path);
                }
            }
            dir = null;
        }
        configured = null;
    }

    @Given("no branding folder is configured")
    public void noFolder() {
        install(null);
    }

    @Given("the branding folder does not exist")
    public void missingFolder() throws IOException {
        configured = directory().resolve("missing").toString();
    }

    @Given("the branding folder holds {string} with")
    public void file(String name, String content) throws IOException {
        Files.writeString(directory().resolve(name), content, StandardCharsets.UTF_8);
    }

    @Given("the branding folder holds {string} with the text {string}")
    public void fileText(String name, String content) throws IOException {
        file(name, content);
    }

    @Given("the branding folder holds the product name {string}")
    public void productName(String name) throws IOException {
        file(BrandingFolder.SETTINGS_FILE, "{\"productName\": \"" + name + "\"}");
    }

    @Given("the branding folder holds settings with a product name of {int} characters and a sign-in message of {int}")
    public void settingsOfLength(int nameLength, int messageLength) throws IOException {
        file(BrandingFolder.SETTINGS_FILE, "{\"productName\": \"" + "n".repeat(nameLength)
                + "\", \"loginMessage\": \"" + "m".repeat(messageLength) + "\"}");
    }

    @Given("the branding folder holds a {string} of {int} bytes")
    public void fileOfSize(String name, int size) throws IOException {
        file(name, "{\"productName\": \"Acme\"}" + " ".repeat(size - 23));
    }

    @Given("the branding folder holds {string} as {string}")
    public void image(String fixture, String name) throws IOException {
        Files.write(directory().resolve(name), BrandingFixtures.named(fixture));
    }

    @Given("the branding folder holds a directory {string}")
    public void subdirectory(String name) throws IOException {
        Files.createDirectory(directory().resolve(name));
    }

    @Given("Kanop starts with the branding folder")
    public void start() throws IOException {
        if (log == null) {
            log = new ListAppender<>();
            log.start();
            logger().addAppender(log);
        }
        install(configured != null ? configured : directory().toString());
    }

    // Uploads were the former way to set a logo: the endpoint must be gone.
    @When("the client uploads {string} as the branding asset {string}")
    public void upload(String fixture, String kind) throws Exception {
        MockMultipartFile file = new MockMultipartFile("file", "logo.png", "image/png", BrandingFixtures.named(fixture));
        apiSteps.send(multipart(HttpMethod.PUT, "/api/v1/admin/branding/assets/" + kind).file(file));
    }

    @When("the client calls GET the current URL of the branding asset {string}")
    public void getCurrentUrl(String kind) throws Exception {
        apiSteps.call("GET", "/api/v1/branding/assets/" + kind + "?v=" + ContentVersion.of(asset(kind).hash()));
    }

    @Given("the client sends the ETag of the branding asset {string} as If-None-Match")
    public void ifNoneMatch(String kind) {
        apiSteps.sendHeader("If-None-Match", "\"" + asset(kind).hash() + "\"");
    }

    @Then("the response field {string} is the URL of the branding asset {string}")
    public void urlField(String path, String kind) throws Exception {
        assetFields(path, "/api/v1/branding/assets/", kind);
    }

    @Then("the response field {string} is the administrator URL of the branding asset {string}")
    public void adminUrlField(String path, String kind) throws Exception {
        assetFields(path, "/api/v1/admin/branding/assets/", kind);
    }

    @Then("the response field {string} is the branding folder")
    public void folderField(String path) throws Exception {
        apiSteps.responseField(path, configured != null ? configured : directory().toString());
    }

    @Then("the response body does not contain the branding folder")
    public void bodyWithoutFolder() throws IOException {
        assertThat(new String(apiSteps.lastResponseBytes(), StandardCharsets.UTF_8))
                .doesNotContain(directory().toString());
    }

    @Then("the response body is the branding asset {string}")
    public void bodyIsAsset(String kind) {
        assertThat(apiSteps.lastResponseBytes()).isEqualTo(asset(kind).content());
    }

    @Then("the branding item {string} comes from {string}")
    public void itemFromFile(String item, String file) {
        assertThat(item(item)).isEqualTo(BrandingItemDto.read(file));
    }

    @Then("the branding item {string} is the default")
    public void itemDefault(String item) {
        assertThat(item(item)).isEqualTo(BrandingItemDto.UNSET);
    }

    @Then("the branding item {string} is the default because {string}")
    public void itemRefused(String item, String error) {
        BrandingItemDto report = item(item);
        assertThat(report.source()).isEqualTo(BrandingItemDto.Source.DEFAULT);
        assertThat(report.error()).contains(error);
    }

    @Then("the branding sign-in message has {int} lines")
    public void messageLines(int lines) {
        assertThat(store.loaded().settings().loginMessage().lines()).hasSize(lines);
    }

    @Then("the branding log contains {string}")
    public void logContains(String text) {
        assertThat(logText()).contains(text);
    }

    @Then("the branding log does not contain {string}")
    public void logLacks(String text) {
        assertThat(logText()).doesNotContain(text);
    }

    @Then("the branding asset {string} has the type {string}")
    public void assetType(String kind, String type) {
        assertThat(asset(kind).mediaType()).isEqualTo(type);
    }

    @Then("the branding asset {string} is {int}x{int} pixels")
    public void assetSize(String kind, int width, int height) throws IOException {
        BufferedImage image = ImageIO.read(new ByteArrayInputStream(asset(kind).content()));
        assertThat(image).isNotNull();
        assertThat(image.getWidth()).isEqualTo(width);
        assertThat(image.getHeight()).isEqualTo(height);
    }

    @Then("the branding asset {string} contains {string}")
    public void assetContains(String kind, String text) {
        assertThat(new String(asset(kind).content(), StandardCharsets.UTF_8)).contains(text);
    }

    @Then("the branding asset {string} does not contain {string}")
    public void assetLacks(String kind, String text) {
        assertThat(new String(asset(kind).content(), StandardCharsets.UTF_8)).doesNotContain(text);
    }

    @Then("the branding asset {string} holds no metadata")
    public void noMetadata(String kind) {
        assertThat(PhotoFixtures.contains(asset(kind).content(), PhotoFixtures.SECRET)).isFalse();
    }

    @Then("the branding asset {string} is well-formed SVG")
    public void wellFormedSvg(String kind) throws Exception {
        DocumentBuilderFactory factory = DocumentBuilderFactory.newDefaultInstance();
        factory.setNamespaceAware(true);
        Element root = factory.newDocumentBuilder().parse(new ByteArrayInputStream(asset(kind).content()))
                .getDocumentElement();
        assertThat(root.getNamespaceURI()).isEqualTo("http://www.w3.org/2000/svg");
        assertThat(root.getLocalName()).isEqualTo("svg");
    }

    @Then("no branding asset {string} is read")
    public void noAsset(String kind) {
        assertThat(store.loaded().asset(kind(kind))).isEmpty();
    }

    private void assetFields(String path, String base, String kind) throws Exception {
        StoredImage image = asset(kind);
        String version = ContentVersion.of(image.hash());
        apiSteps.responseField(path + ".url", base + kind + "?v=" + version);
        apiSteps.responseField(path + ".version", version);
        apiSteps.responseField(path + ".mediaType", image.mediaType());
    }

    private void install(String path) {
        if (saved == null) {
            saved = store.loaded();
        }
        ReflectionTestUtils.setField(target(), LOADED, folder.read(path));
    }

    private BrandingItemDto item(String item) {
        assertThat(store.loaded().items()).containsKey(item);
        return store.loaded().items().get(item);
    }

    private StoredImage asset(String kind) {
        return store.loaded().asset(kind(kind)).orElseThrow(() -> new AssertionError("no branding asset " + kind));
    }

    private String logText() {
        assertThat(log).as("Kanop started with the branding folder").isNotNull();
        StringBuilder text = new StringBuilder();
        log.list.forEach(event -> text.append(event.getFormattedMessage()).append('\n'));
        return text.toString();
    }

    private Object target() {
        return AopTestUtils.getUltimateTargetObject(store);
    }

    private Path directory() throws IOException {
        if (dir == null) {
            dir = Files.createTempDirectory("kanop-branding");
        }
        return dir;
    }

    private static Logger logger() {
        return (Logger) LoggerFactory.getLogger(BrandingFolder.class);
    }

    private static BrandingAssetKind kind(String pathName) {
        return BrandingAssetKind.fromPath(pathName).orElseThrow(() -> new IllegalArgumentException(pathName));
    }
}
