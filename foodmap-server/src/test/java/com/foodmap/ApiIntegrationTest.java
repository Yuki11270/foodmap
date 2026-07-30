package com.foodmap;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.util.HashSet;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest @AutoConfigureMockMvc
class ApiIntegrationTest {
    @Autowired MockMvc mvc; @Autowired ObjectMapper mapper;

    private String login(String username) throws Exception {
        String json=mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content("{\"username\":\""+username+"\",\"password\":\"123456\"}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.code").value(0)).andReturn().getResponse().getContentAsString();
        JsonNode body=mapper.readTree(json);return body.path("data").path("accessToken").asText();
    }
    @Test void publicCatalogAndRecommendationsAreAvailable() throws Exception {
        mvc.perform(get("/api/restaurants")).andExpect(status().isOk())
            .andExpect(jsonPath("$.data.total").value(32))
            .andExpect(jsonPath("$.data.items[0].image").value("assets/food/dishes/d1.jpg"))
            .andExpect(jsonPath("$.data.items[1].image").value("assets/food/dishes/d4.jpg"));
        for (String category : new String[]{"chuancai", "huoguo", "xiangcai", "yuecai", "riliao", "shaokao", "tianpin", "kafei", "kuaican", "xiaochi"}) {
            mvc.perform(get("/api/restaurants").param("category", category)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(greaterThanOrEqualTo(3)));
        }
        mvc.perform(get("/assets/food/dishes/d1.jpg")).andExpect(status().isOk())
            .andExpect(content().contentType(MediaType.IMAGE_JPEG));
        mvc.perform(get("/api/recommendations/restaurants")).andExpect(status().isOk()).andExpect(jsonPath("$.data.strategy").value("hot")).andExpect(jsonPath("$.data.items").isArray());
    }
    @Test void authenticationAndRbacAreEnforced() throws Exception {
        String user=login("user1");
        mvc.perform(get("/api/users/me").header("Authorization","Bearer "+user)).andExpect(status().isOk()).andExpect(jsonPath("$.data.username").value("user1"));
        mvc.perform(get("/api/admin/audits").header("Authorization","Bearer "+user)).andExpect(status().isForbidden());
        mvc.perform(get("/api/admin/audits").header("Authorization","Bearer "+login("admin"))).andExpect(status().isOk());
    }
    @Test void promotionClaimIsAtomicAndLimited() throws Exception {
        String token=login("user3");String auth="Bearer "+token;
        mvc.perform(post("/api/promotions/p2/claim").header("Authorization",auth)).andExpect(status().isOk());
        mvc.perform(post("/api/promotions/p2/claim").header("Authorization",auth)).andExpect(status().isOk());
        mvc.perform(post("/api/promotions/p2/claim").header("Authorization",auth)).andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value("已达限领次数"));
    }
    @Test void anonymousWritesAreRejected() throws Exception {
        mvc.perform(post("/api/favorites").contentType(MediaType.APPLICATION_JSON).content("{\"type\":\"restaurant\",\"id\":\"r1\"}"))
            .andExpect(status().isForbidden());
    }
    @Test void announcementsArePublicButManagedOnlyByAdmins() throws Exception {
        mvc.perform(get("/api/announcements"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data").isArray())
            .andExpect(jsonPath("$.data[0].status").value("published"));

        String payload = "{\"type\":\"service\",\"title\":\"测试服务公告\",\"summary\":\"用于验证公告权限\",\"content\":\"这是一条集成测试公告。\",\"link\":\"#/announcements\",\"status\":\"draft\",\"pinned\":false}";
        mvc.perform(post("/api/admin/announcements").header("Authorization", "Bearer " + login("merchant1"))
                .contentType(MediaType.APPLICATION_JSON).content(payload))
            .andExpect(status().isForbidden());

        String created = mvc.perform(post("/api/admin/announcements").header("Authorization", "Bearer " + login("admin"))
                .contentType(MediaType.APPLICATION_JSON).content(payload))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.status").value("draft"))
            .andReturn().getResponse().getContentAsString();
        String id = mapper.readTree(created).path("data").path("id").asText();

        mvc.perform(put("/api/admin/announcements/" + id + "/status").header("Authorization", "Bearer " + login("admin"))
                .contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"published\"}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.status").value("published"));
    }
    @Test void demoProfilesGetDishesMatchingTheirOwnPreferences() throws Exception {
        Map<String, Set<String>> expectedCategories = Map.of(
            "user1", Set.of("chuancai", "huoguo", "xiangcai"),
            "user2", Set.of("riliao", "yuecai"),
            "user3", Set.of("tianpin", "kafei"),
            "user4", Set.of("kuaican", "xiaochi")
        );

        for (Map.Entry<String, Set<String>> entry : expectedCategories.entrySet()) {
            String json = mvc.perform(get("/api/recommendations/home")
                    .header("Authorization", "Bearer " + login(entry.getKey())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.strategy").value("personalized"))
                .andReturn().getResponse().getContentAsString();
            JsonNode dishes = mapper.readTree(json).path("data").path("dishes");
            assertTrue(dishes.size() >= 2, entry.getKey() + " should receive at least two dish recommendations");
            Set<String> reasons = new HashSet<>();
            for (int i = 0; i < Math.min(4, dishes.size()); i++) {
                String category = dishes.path(i).path("item").path("category").asText();
                assertTrue(entry.getValue().contains(category),
                    entry.getKey() + " received an unrelated dish category: " + category);
                reasons.add(dishes.path(i).path("reason").path("text").asText());
            }
            assertTrue(reasons.size() >= 2, entry.getKey() + " should receive varied recommendation reasons");
        }
    }

    @Test void recommendationRatingsAndCatalogImagesStayConsistent() throws Exception {
        byte[] bootstrapJson = mvc.perform(get("/api/public/bootstrap"))
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
        JsonNode state = mapper.readTree(bootstrapJson).path("data");

        Map<String, JsonNode> firstDishByRestaurant = new HashMap<>();
        for (JsonNode dish : state.path("DISHES")) {
            assertEquals("assets/food/dishes/" + dish.path("id").asText() + ".jpg", dish.path("image").asText());
            firstDishByRestaurant.putIfAbsent(dish.path("restaurantId").asText(), dish);
        }
        for (JsonNode restaurant : state.path("RESTAURANTS")) {
            String image = restaurant.path("image").asText();
            assertTrue(image.startsWith("assets/food/dishes/"), restaurant.path("name").asText() + " should use a matching dish cover");
            JsonNode firstDish = firstDishByRestaurant.get(restaurant.path("id").asText());
            if (firstDish != null) assertEquals(firstDish.path("image").asText(), image, restaurant.path("name").asText());
        }

        int checkedRatings = 0;
        for (String username : new String[]{"user1", "user2", "user3", "user4"}) {
            byte[] recommendationsJson = mvc.perform(get("/api/recommendations/home")
                    .header("Authorization", "Bearer " + login(username)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
            JsonNode recommendations = mapper.readTree(recommendationsJson).path("data").path("restaurants");
            for (JsonNode entry : recommendations) {
                String reason = entry.path("reason").path("text").asText();
                if (!reason.startsWith("评分 ")) continue;
                JsonNode restaurant = entry.path("item");
                double sum = restaurant.path("baseRating").asDouble() * 8;
                int count = restaurant.hasNonNull("baseRating") ? 8 : 0;
                for (JsonNode review : state.path("REVIEWS")) {
                    if (restaurant.path("id").asText().equals(review.path("restaurantId").asText())
                            && "approved".equals(review.path("auditStatus").asText())) {
                        sum += review.path("rating").asDouble();
                        count++;
                    }
                }
                double expected = Math.round(sum / count * 10) / 10d;
                assertEquals("评分 " + String.format(Locale.ROOT, "%.1f", expected) + "，近期口碑不错", reason);
                checkedRatings++;
            }
        }
        assertTrue(checkedRatings > 0, "recommendations should include at least one rating-based reason");
    }
}
