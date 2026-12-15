// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import io.cucumber.java.After;
import io.cucumber.java.Before;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpMethod;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.tbounsiar.kanop.api.dto.ContentVersion;
import org.tbounsiar.kanop.api.service.DecodePermits;
import org.tbounsiar.kanop.api.service.PhotoSanitizer;
import org.tbounsiar.kanop.api.service.SanitizedImage;
import org.tbounsiar.kanop.auth.external.SsoPictureListener;
import org.tbounsiar.kanop.common.net.PublicHttpsClient;
import org.tbounsiar.kanop.common.net.RemoteFetchException;
import org.tbounsiar.kanop.config.KanopProperties;
import org.tbounsiar.kanop.support.PhotoFixtures;
import org.tbounsiar.kanop.support.StubHostResolver;
import org.tbounsiar.kanop.support.StubHttpsExchange;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;

@RequiredArgsConstructor
public class PhotoSteps {

    private final ApiSteps apiSteps;
    private final McpSteps mcp;
    private final JdbcTemplate jdbc;
    private final PhotoSanitizer sanitizer;
    private final PublicHttpsClient http;
    private final StubHostResolver resolver;
    private final StubHttpsExchange exchange;
    private final SsoPictureListener pictures;
    private final DecodePermits decodes;
    private final KanopProperties properties;

    private RemoteFetchException.Reason fetchRefusal;
    private long uploadMillis;
    private CountDownLatch decodersReleased;
    private ExecutorService decoderHolders;

    @Before
    public void resetNetwork() throws IOException {
        resolver.clear();
        exchange.clear();
        fetchRefusal = null;
    }

    @After
    public void releaseResolverAndDecoders() throws InterruptedException {
        resolver.release();
        freeDecoders();
    }

    // Every permit taken through the public API by a decode that waits for the release.
    @Given("every image decoder is busy")
    public void decodersBusy() throws InterruptedException {
        int permits = properties.images().maxConcurrentDecodes();
        CountDownLatch held = new CountDownLatch(permits);
        decodersReleased = new CountDownLatch(1);
        decoderHolders = Executors.newFixedThreadPool(permits);
        for (int i = 0; i < permits; i++) {
            decoderHolders.submit(() -> decodes.run(() -> {
                held.countDown();
                try {
                    return decodersReleased.await(30, TimeUnit.SECONDS);
                } catch (InterruptedException exception) {
                    Thread.currentThread().interrupt();
                    return false;
                }
            }));
        }
        assertThat(held.await(10, TimeUnit.SECONDS)).isTrue();
    }

    @Given("the image decoders are free")
    public void freeDecoders() throws InterruptedException {
        if (decoderHolders == null) {
            return;
        }
        decodersReleased.countDown();
        decoderHolders.shutdown();
        assertThat(decoderHolders.awaitTermination(10, TimeUnit.SECONDS)).isTrue();
        decoderHolders = null;
    }

    // Always declared as a PNG named photo.png: the server must judge the bytes, not the label.
    @When("the client uploads {string} as photo")
    public void upload(String fixture) throws Exception {
        MockMultipartFile file = new MockMultipartFile("file", "photo.png", "image/png", PhotoFixtures.named(fixture));
        long start = System.nanoTime();
        apiSteps.send(multipart(HttpMethod.PUT, "/api/v1/me/photo").file(file));
        uploadMillis = (System.nanoTime() - start) / 1_000_000;
    }

    @Then("the upload took less than {int} second(s)")
    public void uploadDuration(int seconds) {
        assertThat(uploadMillis).isLessThan(seconds * 1000L);
    }

    @When("the client calls GET the current photo URL of {string}")
    public void getCurrentPhotoUrl(String username) throws Exception {
        Map<String, Object> user = jdbc.queryForMap("select id, photo_hash from app_user where username = ?", username);
        apiSteps.call("GET", "/api/v1/users/" + user.get("id") + "/photo?v="
                + ContentVersion.of((String) user.get("photo_hash")));
    }

    @When("the client sends a photo upload without file")
    public void uploadWithoutFile() throws Exception {
        apiSteps.send(multipart(HttpMethod.PUT, "/api/v1/me/photo").param("other", "x"));
    }

    @Given("the user {string} has an uploaded photo")
    public void uploadedPhoto(String username) throws Exception {
        storePhoto(username, "UPLOAD");
    }

    @Given("the user {string} has a photo from the SSO")
    public void ssoPhoto(String username) throws Exception {
        storePhoto(username, "SSO");
    }

    @Given("the (picture )host {string} resolves to {string}")
    public void hostResolves(String host, String addresses) throws Exception {
        resolver.register(host, List.of(addresses.split(",")));
    }

    @Given("the resolver hangs on {string}")
    public void resolverHangs(String host) {
        resolver.hang(host);
    }

    @When("the resolver answers")
    public void resolverAnswers() {
        resolver.release();
    }

    @Given("the URL {string} answers {int}")
    public void answers(String url, int status) {
        exchange.answer(url, status);
    }

    @Given("the URL {string} serves {string}")
    public void serves(String url, String fixture) {
        exchange.serve(url, PhotoFixtures.named(fixture));
    }

    @Given("the URL {string} drips the TLS handshake")
    public void dripsHandshake(String url) throws IOException {
        exchange.dripTlsHandshake(url);
    }

    @Given("the URL {string} redirects to {string}")
    public void redirects(String url, String location) {
        exchange.redirect(url, location);
    }

    @When("the picture {string} is fetched")
    public void fetch(String url) {
        try {
            http.get(url, PhotoSanitizer.MAX_BYTES);
        } catch (RemoteFetchException exception) {
            fetchRefusal = exception.getReason();
        }
    }

    @Then("the fetch is refused with the reason {string}")
    public void fetchRefused(String reason) {
        assertThat(fetchRefusal).isNotNull();
        assertThat(fetchRefusal.name()).isEqualTo(reason);
    }

    @Then("the picture hosts received {int} request(s)")
    public void requestsReceived(int count) {
        awaitPictures();
        assertThat(exchange.requested()).hasSize(count);
    }

    @Then("the pictures are settled within {int} seconds")
    public void picturesSettled(int seconds) {
        assertThat(pictures.awaitIdle(Duration.ofSeconds(seconds))).isTrue();
    }

    @Then("the user {string} has no photo yet")
    public void noPhotoYet(String username) {
        assertThat(photoRows(username)).isEmpty();
    }

    @Then("the user {string} has no photo")
    public void noPhoto(String username) {
        awaitPictures();
        assertThat(photoRows(username)).isEmpty();
        assertThat(jdbc.queryForObject("select photo_hash from app_user where username = ?", String.class, username))
                .isNull();
    }

    @Then("the photo of {string} comes from {string}")
    public void photoSource(String username, String source) {
        awaitPictures();
        assertThat(photoRows(username)).singleElement().extracting(row -> row.get("source")).isEqualTo(source);
    }

    @Then("the stored photo of {string} has the type {string}")
    public void storedType(String username, String type) {
        awaitPictures();
        assertThat(photoRows(username)).singleElement().extracting(row -> row.get("content_type")).isEqualTo(type);
    }

    @Then("the stored photo of {string} is {int}x{int} pixels")
    public void storedSize(String username, int width, int height) throws IOException {
        awaitPictures();
        BufferedImage image = javax.imageio.ImageIO.read(new ByteArrayInputStream(content(username)));
        assertThat(image).isNotNull();
        assertThat(image.getWidth()).isEqualTo(width);
        assertThat(image.getHeight()).isEqualTo(height);
    }

    @Then("the stored photo of {string} holds no metadata")
    public void noMetadata(String username) {
        byte[] content = content(username);
        assertThat(PhotoFixtures.contains(content, PhotoFixtures.SECRET)).isFalse();
        assertThat(PhotoFixtures.contains(content, "Exif")).isFalse();
    }

    // Corners read clockwise from the top left: TL, TR, BR, BL; each the nearest of R, G, B, W.
    @Then("the stored photo of {string} has the corners {string}")
    public void corners(String username, String expected) throws IOException {
        BufferedImage image = javax.imageio.ImageIO.read(new ByteArrayInputStream(content(username)));
        int x0 = image.getWidth() / 10;
        int y0 = image.getHeight() / 10;
        int x1 = image.getWidth() - 1 - x0;
        int y1 = image.getHeight() - 1 - y0;
        String actual = "" + PhotoFixtures.colour(image.getRGB(x0, y0)) + PhotoFixtures.colour(image.getRGB(x1, y0))
                + PhotoFixtures.colour(image.getRGB(x1, y1)) + PhotoFixtures.colour(image.getRGB(x0, y1));
        assertThat(actual).isEqualTo(expected);
    }

    @Then("the response body is the stored photo of {string}")
    public void bodyIsPhoto(String username) throws Exception {
        assertThat(apiSteps.lastResponseBytes()).isEqualTo(content(username));
    }

    @Then("the response field {string} is the photo URL of {string}")
    public void photoUrlField(String path, String username) throws Exception {
        apiSteps.responseField(path, photoUrl(username));
    }

    @Then("the MCP tool result field {string} is the photo URL of {string}")
    public void mcpPhotoUrlField(String path, String username) throws Exception {
        mcp.toolField(path, photoUrl(username));
    }

    @When("the client calls the MCP tool {string} with the photo {string}")
    public void callToolWithPhoto(String tool, String fixture) throws Exception {
        mcp.callTool(tool, "{\"content\": \"" + Base64.getEncoder().encodeToString(PhotoFixtures.named(fixture)) + "\"}");
    }

    @Given("the client sends the photo ETag of {string} as If-None-Match")
    public void ifNoneMatch(String username) {
        String hash = jdbc.queryForObject("select photo_hash from app_user where username = ?", String.class, username);
        apiSteps.sendHeader("If-None-Match", "\"" + hash + "\"");
    }

    private void storePhoto(String username, String source) throws Exception {
        SanitizedImage photo = sanitizer.sanitize(PhotoFixtures.png(64, 64));
        Long userId = jdbc.queryForObject("select id from app_user where username = ?", Long.class, username);
        jdbc.update("delete from user_photo where user_id = ?", userId);
        jdbc.update("insert into user_photo (user_id, content, content_type, source, updated_at) values (?, ?, ?, ?, ?)",
                userId, photo.content(), photo.mediaType(), source, java.sql.Timestamp.from(Instant.now()));
        String hash = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(photo.content()));
        jdbc.update("update app_user set photo_hash = ? where id = ?", hash, userId);
    }

    private String photoUrl(String username) {
        Map<String, Object> user = jdbc.queryForMap("select id, photo_hash from app_user where username = ?", username);
        String hash = (String) user.get("photo_hash");
        assertThat(hash).isNotNull();
        return "/api/v1/users/" + user.get("id") + "/photo?v=" + hash.substring(0, 16);
    }

    private List<Map<String, Object>> photoRows(String username) {
        return jdbc.queryForList("select p.content_type, p.source from user_photo p join app_user u on u.id = p.user_id "
                + "where u.username = ?", username);
    }

    private void awaitPictures() {
        assertThat(pictures.awaitIdle(Duration.ofSeconds(10))).isTrue();
    }

    private byte[] content(String username) {
        awaitPictures();
        return jdbc.queryForObject("select p.content from user_photo p join app_user u on u.id = p.user_id "
                + "where u.username = ?", byte[].class, username);
    }
}
