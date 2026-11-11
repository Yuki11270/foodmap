package com.foodmap;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.foodmap.state.StateStore;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.UUID;
import java.util.zip.CRC32;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:foodmap-media-test;MODE=MySQL;DB_CLOSE_DELAY=-1")
@AutoConfigureMockMvc
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class MediaIntegrationTest {
    @TempDir static Path uploadDirectory;
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @Autowired StateStore store;
    private ObjectNode baseline;
    private String ownerId;

    @DynamicPropertySource
    static void isolatedUploads(DynamicPropertyRegistry registry) {
        registry.add("foodmap.upload-directory", () -> uploadDirectory.toString());
    }

    @BeforeEach
    void prepareUser() {
        baseline = store.snapshot();
        ownerId = "media-" + UUID.randomUUID();
        store.mutate(state -> {
            state.withArray("USERS").addObject().put("id", ownerId).put("username", ownerId)
                    .put("nickname", "图片测试用户").put("role", "user").put("status", "active");
        });
    }

    @AfterEach
    void restoreState() {
        store.mutate(state -> { state.removeAll(); state.setAll(baseline); });
    }

    @Test
    void uploadReencodesActualImageAndKeepsUnboundFilesPrivateAndDeletable() throws Exception {
        byte[] png = picture("png");
        byte[] trailer = "<script>not image content</script>".getBytes(StandardCharsets.UTF_8);
        byte[] disguised = Arrays.copyOf(png, png.length + trailer.length);
        System.arraycopy(trailer, 0, disguised, png.length, trailer.length);
        MockMultipartFile file = new MockMultipartFile("file", "../../attack.svg", "text/html", disguised);
        mvc.perform(multipart("/api/uploads").file(file)).andExpect(status().isUnauthorized());
        JsonNode uploaded = upload(file);
        String url = uploaded.path("url").asText();
        assertTrue(url.matches("/api/uploads/[a-f0-9]{32}"));
        assertEquals("image/png", uploaded.path("mimeType").asText());
        assertEquals(12, uploaded.path("width").asInt());
        assertEquals(8, uploaded.path("height").asInt());
        assertFalse(uploaded.has("filename"));
        assertFalse(uploaded.has("ownerId"));

        mvc.perform(get(url)).andExpect(status().isNotFound());
        mvc.perform(get(url).with(user("u1").roles("USER"))).andExpect(status().isNotFound());
        byte[] saved = mvc.perform(get(url).with(owner())).andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.IMAGE_PNG)).andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("Cache-Control", "no-store")).andReturn().getResponse().getContentAsByteArray();
        assertNotNull(ImageIO.read(new ByteArrayInputStream(saved)));
        assertFalse(new String(saved, StandardCharsets.ISO_8859_1).contains("script"));
        mvc.perform(get(url).with(user("admin").roles("ADMIN"))).andExpect(status().isOk());
        mvc.perform(delete(url).with(user("u1").roles("USER"))).andExpect(status().isNotFound());
        mvc.perform(delete(url).with(owner())).andExpect(status().isOk());
        mvc.perform(get(url).with(owner())).andExpect(status().isNotFound());
        assertFalse(Files.exists(uploadDirectory.resolve(uploaded.path("id").asText() + ".png")));
    }

    @Test
    void validatesImageBytesDimensionsSizeAndQuota() throws Exception {
        mvc.perform(multipart("/api/uploads").file(new MockMultipartFile("file", "test.png", "image/png", "<svg><script/></svg>".getBytes())).with(owner()))
                .andExpect(status().isBadRequest());
        mvc.perform(multipart("/api/uploads").file(new MockMultipartFile("file", "test.png", "image/png", new byte[5 * 1024 * 1024 + 1])).with(owner()))
                .andExpect(status().isPayloadTooLarge());
        byte[] enormous = picture("png");
        putInt(enormous, 16, 5000);
        putInt(enormous, 20, 5000);
        CRC32 crc = new CRC32();
        crc.update(enormous, 12, 17);
        putInt(enormous, 29, (int) crc.getValue());
        mvc.perform(multipart("/api/uploads").file(new MockMultipartFile("file", "test.png", "image/png", enormous)).with(owner()))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value("图片总像素不能超过 1600 万"));
        assertEquals(0, ownMediaCount());
        JsonNode jpeg = upload(new MockMultipartFile("file", "photo.jpg", "image/jpeg", picture("jpeg")));
        assertEquals("image/jpeg", jpeg.path("mimeType").asText());
        store.mutate(state -> {
            ArrayNode files = state.withArray("MEDIA");
            for (int i = 0; i < 99; i++) files.addObject().put("id", "quota-" + i).put("ownerId", ownerId).put("size", 1).put("createdAt", System.currentTimeMillis());
        });
        mvc.perform(multipart("/api/uploads").file(new MockMultipartFile("file", "next.png", "image/png", picture("png"))).with(owner()))
                .andExpect(status().isConflict());
        assertEquals(100, ownMediaCount());
    }

    @Test
    void reviewMediaVisibilityFollowsModerationAndCannotBeStolenOrDeletedWhileReferenced() throws Exception {
        String url = upload(new MockMultipartFile("file", "review.png", "image/png", picture("png"))).path("url").asText();
        ObjectNode payload = review(url);
        mvc.perform(post("/api/reviews").with(user("u1").roles("USER")).contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsBytes(payload)))
                .andExpect(status().isForbidden());
        JsonNode saved = data(mvc.perform(post("/api/reviews").with(owner()).contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsBytes(payload)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.images").value(1)).andReturn().getResponse().getContentAsString());
        String reviewId = saved.path("id").asText();
        mvc.perform(get(url)).andExpect(status().isNotFound());
        mvc.perform(get(url).with(user("m1").roles("MERCHANT"))).andExpect(status().isNotFound());
        mvc.perform(delete(url).with(owner())).andExpect(status().isConflict());
        audit("review", reviewId, true);
        mvc.perform(get(url)).andExpect(status().isOk());
        mvc.perform(get("/api/public/bootstrap")).andExpect(status().isOk()).andExpect(jsonPath("$.data.MEDIA").doesNotExist());
        audit("review", reviewId, false);
        mvc.perform(get(url)).andExpect(status().isNotFound());
        mvc.perform(get(url).with(owner())).andExpect(status().isOk());
        mvc.perform(delete("/api/reviews/" + reviewId).with(owner())).andExpect(status().isOk());
        mvc.perform(delete(url).with(owner())).andExpect(status().isOk());
    }

    @Test
    void avatarGuideAndMerchantReferencesAreValidatedAndExposeOnlyApprovedContent() throws Exception {
        String avatar = upload(new MockMultipartFile("file", "avatar.jpg", "image/jpeg", picture("jpeg"))).path("url").asText();
        mvc.perform(put("/api/users/me/profile").with(owner()).contentType(MediaType.APPLICATION_JSON)
                .content(mapper.writeValueAsBytes(mapper.createObjectNode().put("avatar", avatar)))).andExpect(status().isOk());
        mvc.perform(get(avatar)).andExpect(status().isOk());
        mvc.perform(put("/api/users/me/profile").with(owner()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"avatar\":\"javascript:alert(1)\"}")).andExpect(status().isBadRequest());
        mvc.perform(put("/api/users/me/profile").with(owner()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"avatar\":\"🙂\"}")).andExpect(status().isOk());
        mvc.perform(get(avatar)).andExpect(status().isNotFound());

        String guideImage = upload(new MockMultipartFile("file", "guide.png", "image/png", picture("png"))).path("url").asText();
        ObjectNode guide = mapper.createObjectNode().put("title", "测试探店图片攻略").put("content", "这是一篇用于验证真实图片上传和审核后公开的探店攻略，正文长度满足发布条件。");
        guide.putArray("imageUrls").add(guideImage);
        JsonNode savedGuide = data(mvc.perform(post("/api/guides").with(owner()).contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsBytes(guide)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.coverImage").value(guideImage)).andReturn().getResponse().getContentAsString());
        mvc.perform(get(guideImage)).andExpect(status().isNotFound());
        audit("guide", savedGuide.path("id").asText(), true);
        mvc.perform(get(guideImage)).andExpect(status().isOk());

        JsonNode restaurantImage = data(mvc.perform(multipart("/api/uploads")
                .file(new MockMultipartFile("file", "restaurant.png", "image/png", picture("png"))).with(user("m1").roles("MERCHANT")))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        String imageUrl = restaurantImage.path("url").asText();
        mvc.perform(put("/api/merchant/restaurants/r1").with(user("m1").roles("MERCHANT"))
                .contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsBytes(mapper.createObjectNode().put("image", imageUrl))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.status").value("pending"));
        mvc.perform(get(imageUrl)).andExpect(status().isNotFound());
        audit("restaurant", "r1", true);
        mvc.perform(get(imageUrl)).andExpect(status().isOk());
    }

    @Test
    void rejectsUnsafeReferencesTooManyPicturesAndDerivesCountsWhilePreservingLegacy() throws Exception {
        ObjectNode legacy = review(null);
        legacy.put("images", 3);
        mvc.perform(post("/api/reviews").with(owner()).contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsBytes(legacy)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.images").value(3));
        for (String unsafe : new String[]{"https://example.com/image.png", "file:///etc/passwd", "assets/food/../../seed.json", "data:image/svg+xml,<svg/>"}) {
            mvc.perform(post("/api/reviews").with(owner()).contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsBytes(review(unsafe))))
                    .andExpect(status().isBadRequest());
        }
        ObjectNode many = review(null);
        ArrayNode urls = many.putArray("imageUrls");
        for (int i = 0; i < 10; i++) urls.add("assets/food/dishes/d" + (i + 1) + ".jpg");
        mvc.perform(post("/api/reviews").with(owner()).contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsBytes(many)))
                .andExpect(status().isBadRequest());
        ObjectNode empty = review(null);
        empty.put("images", 999).putArray("imageUrls");
        mvc.perform(post("/api/reviews").with(owner()).contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsBytes(empty)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.images").value(0));
    }

    @Test
    void nextUploadPurgesOnlyExpiredUnboundFilesAndPreservesRecentAndReferencedImages() throws Exception {
        JsonNode oldUnused = upload(new MockMultipartFile("file", "old.png", "image/png", picture("png")));
        JsonNode bound = upload(new MockMultipartFile("file", "bound.png", "image/png", picture("png")));
        JsonNode recent = upload(new MockMultipartFile("file", "recent.png", "image/png", picture("png")));
        mvc.perform(post("/api/reviews").with(owner()).contentType(MediaType.APPLICATION_JSON)
                .content(mapper.writeValueAsBytes(review(bound.path("url").asText())))).andExpect(status().isOk());
        store.mutate(state -> {
            for (JsonNode value : state.path("MEDIA")) {
                if (oldUnused.path("id").asText().equals(value.path("id").asText()) || bound.path("id").asText().equals(value.path("id").asText())) {
                    ((ObjectNode) value).put("createdAt", System.currentTimeMillis() - 25L * 60 * 60 * 1000);
                }
            }
        });

        upload(new MockMultipartFile("file", "trigger.png", "image/png", picture("png")));

        assertEquals(3, ownMediaCount());
        mvc.perform(get(oldUnused.path("url").asText()).with(owner())).andExpect(status().isNotFound());
        assertFalse(Files.exists(uploadDirectory.resolve(oldUnused.path("id").asText() + ".png")));
        mvc.perform(get(bound.path("url").asText()).with(owner())).andExpect(status().isOk());
        mvc.perform(get(recent.path("url").asText()).with(owner())).andExpect(status().isOk());
    }

    private JsonNode upload(MockMultipartFile file) throws Exception {
        return data(mvc.perform(multipart("/api/uploads").file(file).with(owner())).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
    }
    private RequestPostProcessor owner() { return user(ownerId).roles("USER"); }
    private JsonNode data(String body) throws Exception { return mapper.readTree(body).path("data"); }
    private ObjectNode review(String image) {
        ObjectNode review = mapper.createObjectNode().put("restaurantId", "r1").put("rating", 5).put("content", "这是包含真实图片的餐厅点评，口味和用餐环境都很好。");
        if (image != null) review.put("images", 8).putArray("imageUrls").add(image);
        return review;
    }
    private void audit(String type, String id, boolean approve) throws Exception {
        mvc.perform(post("/api/admin/audits/" + type + "/" + id).with(user("admin").roles("ADMIN"))
                .contentType(MediaType.APPLICATION_JSON).content("{\"approve\":" + approve + "}")).andExpect(status().isOk());
    }
    private int ownMediaCount() {
        int count = 0;
        for (JsonNode image : store.array("MEDIA")) if (ownerId.equals(image.path("ownerId").asText())) count++;
        return count;
    }
    private byte[] picture(String type) throws Exception {
        BufferedImage image = new BufferedImage(12, 8, BufferedImage.TYPE_INT_RGB);
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        assertTrue(ImageIO.write(image, type, output));
        return output.toByteArray();
    }
    private void putInt(byte[] data, int offset, int value) {
        for (int i = 0; i < 4; i++) data[offset + i] = (byte) (value >>> (24 - 8 * i));
    }
}
