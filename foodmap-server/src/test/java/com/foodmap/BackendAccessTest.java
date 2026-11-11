package com.foodmap;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.foodmap.security.AuthService;
import com.foodmap.state.StateStore;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.lang.reflect.Method;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:foodmap-access-test;MODE=MySQL;DB_CLOSE_DELAY=-1")
@AutoConfigureMockMvc
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class BackendAccessTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @Autowired StateStore store;
    @Autowired JdbcTemplate jdbc;
    @Autowired AuthService auth;
    private ObjectNode baseline;

    @BeforeAll void captureBaseline() { baseline = store.snapshot(); }
    @BeforeEach void restoreState() { store.mutate(state -> { state.removeAll(); state.setAll(baseline.deepCopy()); }); }

    private JsonNode data(MockHttpServletRequestBuilder request) throws Exception {
        return mapper.readTree(mvc.perform(request).andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray()).path("data");
    }
    private JsonNode login(String username) throws Exception {
        return data(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content(mapper.writeValueAsString(java.util.Map.of("username", username, "password", "123456"))));
    }
    private String bearer(String username) throws Exception { return "Bearer " + login(username).path("accessToken").asText(); }
    private JsonNode bootstrap(String authorization) throws Exception {
        var request = get("/api/public/bootstrap");
        if (authorization != null) request.header("Authorization", authorization);
        return data(request);
    }
    private JsonNode item(JsonNode values, String id) {
        for (JsonNode value : values) if (id.equals(value.path("id").asText())) return value;
        return mapper.nullNode();
    }
    private ObjectNode mutable(ObjectNode state, String collection, String id) {
        return (ObjectNode) item(state.path(collection), id);
    }
    private void privateFixtures() {
        store.mutate(state -> {
            state.withArray("REVIEWS").addObject().put("id", "rv-private-one").put("userId", "u1").put("restaurantId", "r1").put("auditStatus", "pending").put("content", "private-probe");
            state.withArray("REVIEWS").addObject().put("id", "rv-private-two").put("userId", "u4").put("restaurantId", "r4").put("auditStatus", "pending").put("content", "private-probe");
            state.withArray("GUIDES").addObject().put("id", "g-private-one").put("userId", "u1").put("auditStatus", "pending").put("title", "private-probe");
            state.withArray("MERCHANT_APPS").addObject().put("id", "ma-private-one").put("userId", "u1").put("status", "pending").put("phone", "private-phone");
            state.withArray("AUDIT_LOGS").addObject().put("targetId", "private-probe");
        });
    }

    @Test void anonymousBootstrapContainsOnlyPublicContentAndAuthorFields() throws Exception {
        privateFixtures();
        JsonNode result = bootstrap(null);
        assertTrue(result.path("__CURRENT_USER_ID").isNull());
        for (String key : new String[]{"USER_STATE", "BEHAVIORS", "MERCHANT_APPS", "AUDIT_LOGS", "MERCHANTS"}) assertEquals(0, result.path(key).size(), key);
        for (JsonNode user : result.path("USERS")) {
            user.fieldNames().forEachRemaining(field -> assertTrue(Set.of("id", "nickname", "avatar").contains(field), field));
        }
        assertTrue(item(result.path("RESTAURANTS"), "r13").isNull());
        assertTrue(item(result.path("RESTAURANTS"), "r14").isNull());
        assertTrue(item(result.path("REVIEWS"), "rv-private-one").isNull());
        assertTrue(item(result.path("GUIDES"), "g-private-one").isNull());
        for (JsonNode announcement : result.path("ANNOUNCEMENTS")) assertEquals("published", announcement.path("status").asText());
    }

    @Test void userBootstrapAddsOnlyTheCurrentUsersPrivateRecords() throws Exception {
        privateFixtures();
        JsonNode result = bootstrap(bearer("user1"));
        assertEquals("u1", result.path("__CURRENT_USER_ID").asText());
        assertTrue(item(result.path("USERS"), "u1").has("profile"));
        assertFalse(item(result.path("USERS"), "u4").has("profile"));
        assertEquals(1, result.path("USER_STATE").size());
        assertTrue(result.path("USER_STATE").has("u1"));
        for (JsonNode event : result.path("BEHAVIORS")) assertEquals("u1", event.path("userId").asText());
        assertFalse(item(result.path("REVIEWS"), "rv-private-one").isNull());
        assertTrue(item(result.path("REVIEWS"), "rv-private-two").isNull());
        assertFalse(item(result.path("GUIDES"), "g-private-one").isNull());
        for (JsonNode application : result.path("MERCHANT_APPS")) assertEquals("u1", application.path("userId").asText());
        assertEquals(0, result.path("AUDIT_LOGS").size());
    }

    @Test void merchantBootstrapIncludesOwnHiddenInventoryAndOnlyAggregateCheckins() throws Exception {
        privateFixtures();
        store.mutate(state -> {
            mutable(state, "RESTAURANTS", "r1").put("status", "closed");
            mutable(state, "RESTAURANTS", "r4").put("status", "pending");
            mutable(state, "DISHES", "d1").put("status", "off");
        });
        JsonNode result = bootstrap(bearer("merchant1"));
        assertEquals("closed", item(result.path("RESTAURANTS"), "r1").path("status").asText());
        assertEquals("off", item(result.path("DISHES"), "d1").path("status").asText());
        assertTrue(item(result.path("RESTAURANTS"), "r4").isNull());
        assertEquals(1, result.path("MERCHANTS").size());
        assertEquals("mk1", result.path("MERCHANTS").path(0).path("id").asText());
        assertEquals(1, result.path("USER_STATE").size());
        assertTrue(result.path("MERCHANT_STATS").path("checkinCount").isIntegralNumber());
        assertTrue(result.path("MERCHANT_STATS").path("checkinCount").asInt() > 0);
        assertTrue(item(result.path("REVIEWS"), "rv-private-one").isNull(), "merchant must not see pending customer submissions");
    }

    @Test void adminBootstrapRetainsTheManagementSnapshot() throws Exception {
        privateFixtures();
        JsonNode result = bootstrap(bearer("admin"));
        assertEquals("admin", result.path("__CURRENT_USER_ID").asText());
        assertFalse(item(result.path("RESTAURANTS"), "r14").isNull());
        assertFalse(item(result.path("REVIEWS"), "rv-private-one").isNull());
        assertTrue(result.path("USER_STATE").size() > 1);
        assertTrue(result.path("AUDIT_LOGS").size() > 0);
        assertTrue(item(result.path("USERS"), "u1").has("profile"));
    }

    @Test void publicDetailAndSearchShareTheSameVisibilityRules() throws Exception {
        privateFixtures();
        store.mutate(state -> {
            mutable(state, "RESTAURANTS", "r13").put("name", "private-probe");
            mutable(state, "DISHES", "d1").put("name", "private-probe").put("status", "off");
        });
        for (String path : new String[]{"/api/restaurants/r13", "/api/restaurants/r14", "/api/restaurants/r13/dishes", "/api/dishes/d1", "/api/guides/g-private-one"}) {
            mvc.perform(get(path)).andExpect(status().isNotFound());
        }
        JsonNode results = data(get("/api/search").param("q", "private-probe"));
        assertEquals(0, results.path("restaurants").size());
        assertEquals(0, results.path("dishes").size());
        assertEquals(0, results.path("guides").size());
        store.mutate(state -> { mutable(state, "RESTAURANTS", "r1").put("status", "closed"); mutable(state, "DISHES", "d1").put("status", "on"); });
        mvc.perform(get("/api/dishes/d1")).andExpect(status().isNotFound());
    }

    @Test void partialProfileUpdatePreservesPreferencesAndRejectsInvalidValues() throws Exception {
        String token = bearer("user1");
        JsonNode before = data(get("/api/users/me").header("Authorization", token));
        JsonNode updated = data(put("/api/users/me/profile").header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                .content("{\"nickname\":\"资料测试\",\"gender\":\"female\",\"role\":\"admin\",\"profile\":{\"cityId\":1}}"));
        assertEquals(before.path("profile"), updated.path("profile"));
        assertEquals("female", updated.path("gender").asText());
        assertEquals("user", updated.path("role").asText());
        for (String payload : new String[]{"{\"profile\":null}", "{\"profile\":{\"cuisines\":\"chuancai\"}}", "{\"profile\":{\"priceMin\":1000,\"priceMax\":10}}", "{\"gender\":\"invalid\"}"}) {
            mvc.perform(put("/api/users/me/profile").header("Authorization", token).contentType(MediaType.APPLICATION_JSON).content(payload)).andExpect(status().isBadRequest());
            assertEquals(updated, data(get("/api/users/me").header("Authorization", token)));
        }
        JsonNode cleared = data(put("/api/users/me/profile").header("Authorization", token).contentType(MediaType.APPLICATION_JSON).content("{\"profile\":{\"cuisines\":[]}}"));
        assertEquals(0, cleared.path("profile").path("cuisines").size());
        assertEquals(before.path("profile").path("districts"), cleared.path("profile").path("districts"));
    }

    @Test void merchantWritesLockOwnershipAndCannotSkipReview() throws Exception {
        String token = bearer("merchant1");
        int initialCount = store.snapshot().path("DISHES").size();
        mvc.perform(post("/api/merchant/dishes").header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                .content("{\"restaurantId\":\"r4\",\"name\":\"越权菜品\",\"price\":10}"))
                .andExpect(status().isForbidden());
        assertEquals(initialCount, store.snapshot().path("DISHES").size());
        for (String payload : new String[]{"{\"id\":\"d2\"}", "{\"restaurantId\":\"r4\"}", "{\"merchantId\":\"mk2\"}"}) {
            mvc.perform(put("/api/merchant/dishes/d1").header("Authorization", token).contentType(MediaType.APPLICATION_JSON).content(payload)).andExpect(status().isBadRequest());
        }
        JsonNode created = data(post("/api/merchant/dishes").header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                .content("{\"restaurantId\":\"r1\",\"name\":\"新菜品\",\"price\":10,\"status\":\"on\",\"rating\":5,\"recommend\":100,\"merchantId\":\"mk2\"}"));
        assertEquals("pending", created.path("status").asText());
        assertEquals(0, created.path("rating").asInt());
        assertFalse(created.has("merchantId"));
        JsonNode updated = data(put("/api/merchant/restaurants/r1").header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"新的餐厅名称\",\"status\":\"open\",\"baseRating\":5}"));
        assertEquals("pending", updated.path("status").asText());
        assertEquals("mk1", updated.path("merchantId").asText());
        assertEquals(4.7, updated.path("baseRating").asDouble());
        data(delete("/api/merchant/restaurants/r1").header("Authorization", token));
        assertEquals("closed", store.find("RESTAURANTS", "r1").path("status").asText());
        JsonNode restored = data(put("/api/merchant/restaurants/r1").header("Authorization", token).contentType(MediaType.APPLICATION_JSON).content("{}"));
        assertEquals("pending", restored.path("status").asText());
    }

    @Test void disabledAccountsCannotUseExistingAccessOrRefreshTokens() throws Exception {
        JsonNode session = login("user1");
        String token = "Bearer " + session.path("accessToken").asText();
        data(put("/api/admin/users/u1/status").header("Authorization", bearer("admin")).contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"disabled\"}"));
        mvc.perform(get("/api/users/me").header("Authorization", token)).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value(401));
        mvc.perform(post("/api/auth/refresh").contentType(MediaType.APPLICATION_JSON)
                .content(mapper.writeValueAsString(java.util.Map.of("refreshToken", session.path("refreshToken").asText()))))
                .andExpect(status().isUnauthorized());
        JsonNode result = bootstrap(token);
        assertTrue(result.path("__CURRENT_USER_ID").isNull());
        assertEquals(0, result.path("USER_STATE").size());
    }

    @Test void authorizationUsesTheCurrentServerRole() throws Exception {
        String token = bearer("merchant1");
        store.mutate(state -> { mutable(state, "USERS", "m1").put("role", "user"); });
        mvc.perform(delete("/api/merchant/restaurants/r1").header("Authorization", token)).andExpect(status().isForbidden());
        assertEquals("open", store.find("RESTAURANTS", "r1").path("status").asText());
    }

    @Test void invalidInteractionsLeaveNoStateAndValidLikesAreIdempotent() throws Exception {
        String username = "access_" + UUID.randomUUID().toString().replace("-", "");
        JsonNode session = data(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content(mapper.writeValueAsString(java.util.Map.of("username", username, "password", "123456"))));
        String token = "Bearer " + session.path("accessToken").asText();
        String uid = session.path("user").path("id").asText();
        JsonNode before = store.snapshot().path("USER_STATE").path(uid);
        mvc.perform(post("/api/reviews/not-found/likes").header("Authorization", token)).andExpect(status().isNotFound());
        mvc.perform(post("/api/favorites").header("Authorization", token).contentType(MediaType.APPLICATION_JSON).content("{\"type\":\"restaurant\",\"id\":\"r14\"}")).andExpect(status().isNotFound());
        mvc.perform(post("/api/favorites").header("Authorization", token).contentType(MediaType.APPLICATION_JSON).content("{\"type\":\"users\",\"id\":\"admin\"}")).andExpect(status().isBadRequest());
        mvc.perform(post("/api/restaurants/not-found/checkins").header("Authorization", token)).andExpect(status().isNotFound());
        assertEquals(before, store.snapshot().path("USER_STATE").path(uid));
        int likes = store.find("REVIEWS", "rv1").path("likeCount").asInt();
        assertTrue(data(post("/api/reviews/rv1/likes").header("Authorization", token)).asBoolean());
        assertFalse(data(post("/api/reviews/rv1/likes").header("Authorization", token)).asBoolean());
        assertEquals(likes + 1, store.find("REVIEWS", "rv1").path("likeCount").asInt());
    }

    @Test void publishingValidatesReferencesAndProtectsModerationFields() throws Exception {
        String token = bearer("user1");
        int count = store.snapshot().path("REVIEWS").size();
        for (String payload : new String[]{"{\"restaurantId\":\"r1\",\"rating\":6,\"content\":\"这是一条正文长度足够的点评内容\"}", "{\"restaurantId\":\"r1\",\"rating\":5,\"content\":\"短\"}", "{\"restaurantId\":\"r1\",\"dishId\":\"d10\",\"rating\":5,\"content\":\"这是一条正文长度足够的点评内容\"}"}) {
            mvc.perform(post("/api/reviews").header("Authorization", token).contentType(MediaType.APPLICATION_JSON).content(payload)).andExpect(status().isBadRequest());
        }
        assertEquals(count, store.snapshot().path("REVIEWS").size());
        JsonNode review = data(post("/api/reviews").header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                .content("{\"restaurantId\":\"r1\",\"rating\":5,\"content\":\"这是一条正文长度足够的点评内容\",\"auditStatus\":\"approved\",\"userId\":\"admin\",\"likeCount\":99,\"reply\":{\"content\":\"伪造商家回复\"}}"));
        assertEquals("u1", review.path("userId").asText());
        assertEquals("pending", review.path("auditStatus").asText());
        assertEquals(0, review.path("likeCount").asInt());
        assertTrue(review.path("reply").isNull());
    }

    @Test void credentialInitializationPreservesExistingPasswordHashes() throws Exception {
        String original = jdbc.queryForObject("select password_hash from user_credentials where user_id='u1'", String.class);
        String preserved = "$2a$10$existing-user-password-must-never-be-replaced";
        try {
            jdbc.update("update user_credentials set password_hash=? where user_id='u1'", preserved);
            Method initialize = AuthService.class.getDeclaredMethod("seedCredentials");
            initialize.setAccessible(true);
            initialize.invoke(auth);
            assertEquals(preserved, jdbc.queryForObject("select password_hash from user_credentials where user_id='u1'", String.class));
        } finally {
            jdbc.update("update user_credentials set password_hash=? where user_id='u1'", original);
        }
    }
}
