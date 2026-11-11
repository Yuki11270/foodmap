package com.foodmap;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.util.HashSet;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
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
    private String registerRecommendationUser(String cuisine) throws Exception {
        String username="rec_"+Long.toString(System.nanoTime(),36);
        String cuisines=cuisine==null?"[]":"[\""+cuisine+"\"]";
        String payload="{\"username\":\""+username+"\",\"password\":\"123456\",\"nickname\":\"推荐测试\",\"district\":\"wenhui\",\"priceMin\":0,\"priceMax\":999,\"cuisines\":"+cuisines+",\"tastes\":[],\"avoids\":[]}";
        String json=mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON).content(payload))
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return mapper.readTree(json).path("data").path("accessToken").asText();
    }
    private JsonNode recommendationHome(String token) throws Exception {
        String json=mvc.perform(get("/api/recommendations/home").header("Authorization","Bearer "+token))
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return mapper.readTree(json).path("data");
    }
    private Set<String> recommendationIds(JsonNode home) {
        Set<String> ids=new HashSet<>();for(JsonNode entry:home.path("restaurants"))ids.add(entry.path("item").path("id").asText());return ids;
    }
    private JsonNode foodCatalog() throws Exception {
        try (var in = new ClassPathResource("static/assets/food/catalog.json").getInputStream()) {
            return mapper.readTree(in);
        }
    }
    private Map<String, String> catalogImageMap(JsonNode catalog, String kind) {
        Map<String, String> result = new HashMap<>();
        catalog.path("itemImages").path(kind).fields().forEachRemaining(e -> result.put(e.getKey(), e.getValue().asText()));
        return result;
    }
    private Map<String, String> categoryImageMap(JsonNode catalog) {
        Map<String, String> result = new HashMap<>();
        catalog.path("categoryImages").fields().forEachRemaining(e -> result.put(e.getKey(), e.getValue().asText()));
        return result;
    }
    @Test void publicCatalogAndRecommendationsAreAvailable() throws Exception {
        JsonNode catalog = foodCatalog();
        Map<String, String> restaurantImages = catalogImageMap(catalog, "restaurants");
        Map<String, String> categoryImages = categoryImageMap(catalog);
        String listJson = mvc.perform(get("/api/restaurants")).andExpect(status().isOk())
            .andExpect(jsonPath("$.data.total").value(48))
            .andReturn().getResponse().getContentAsString();
        JsonNode items = mapper.readTree(listJson).path("data").path("items");
        for (int i = 0; i < 2; i++) {
            JsonNode item = items.path(i);
            String expected = restaurantImages.getOrDefault(item.path("id").asText(),
                categoryImages.get(item.path("category").asText()));
            assertEquals(expected, item.path("image").asText(),
                item.path("id").asText() + " cover should follow the food catalog");
        }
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
    @Test void removedCampaignEndpointsReturnNotFound() throws Exception {
        String userAuth="Bearer "+login("user3");
        String merchantAuth="Bearer "+login("merchant1");

        mvc.perform(get("/api/promotions").header("Authorization",userAuth))
            .andExpect(status().isNotFound());
        mvc.perform(post("/api/promotions/p2/claim").header("Authorization",userAuth))
            .andExpect(status().isNotFound());
        mvc.perform(get("/api/merchant/promotions").header("Authorization",merchantAuth))
            .andExpect(status().isNotFound());
        mvc.perform(post("/api/merchant/promotions").header("Authorization",merchantAuth)
                .contentType(MediaType.APPLICATION_JSON).content("{}"))
            .andExpect(status().isNotFound());
        mvc.perform(put("/api/merchant/promotions/p1").header("Authorization",merchantAuth)
                .contentType(MediaType.APPLICATION_JSON).content("{}"))
            .andExpect(status().isNotFound());
        mvc.perform(delete("/api/merchant/promotions/p1").header("Authorization",merchantAuth))
            .andExpect(status().isNotFound());
        mvc.perform(post("/api/merchant/coupons/redeem").header("Authorization",merchantAuth)
                .contentType(MediaType.APPLICATION_JSON).content("{\"code\":\"REMOVED\"}"))
            .andExpect(status().isNotFound());
    }
    @Test void bootstrapContainsNoRemovedCampaignState() throws Exception {
        byte[] bootstrapJson=mvc.perform(get("/api/public/bootstrap"))
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
        JsonNode state=mapper.readTree(bootstrapJson).path("data");

        assertFalse(state.has("PROMOTIONS"), "bootstrap must not expose the removed collection");
        assertFalse(state.path("_seq").has("promotion"), "bootstrap must not expose the removed sequence");
        state.path("USER_STATE").fields().forEachRemaining(entry -> {
            JsonNode userState=entry.getValue();
            assertFalse(userState.has("claims"), entry.getKey()+" must not expose claims");
            assertFalse(userState.has("couponCodes"), entry.getKey()+" must not expose coupon codes");
            assertFalse(userState.has("usedClaims"), entry.getKey()+" must not expose used claims");
        });
        for(JsonNode behavior:state.path("BEHAVIORS")) {
            assertNotEquals("promotion",behavior.path("itemType").asText());
            assertNotEquals("claim",behavior.path("action").asText());
        }
    }
    @Test void removedCampaignInputsAreRejected() throws Exception {
        String userAuth="Bearer "+login("user1");
        mvc.perform(post("/api/behaviors").header("Authorization",userAuth)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"itemType\":\"restaurant\",\"itemId\":\"r1\",\"action\":\"claim\"}"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.message").value("行为动作无效"));
        mvc.perform(post("/api/behaviors").header("Authorization",userAuth)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"itemType\":\"promotion\",\"itemId\":\"p1\",\"action\":\"view\"}"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.message").value("行为类型无效"));

        String removedAnnouncementType="{\"type\":\"promotion\",\"title\":\"旧类型\",\"summary\":\"必须拒绝旧公告类型\",\"content\":\"该请求不应写入公告集合。\",\"link\":\"#/announcements\",\"status\":\"draft\",\"pinned\":false}";
        mvc.perform(post("/api/admin/announcements").header("Authorization","Bearer "+login("admin"))
                .contentType(MediaType.APPLICATION_JSON).content(removedAnnouncementType))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.message").value("公告类型无效"));
        mvc.perform(post("/api/admin/audits/promotion/p1").header("Authorization","Bearer "+login("admin"))
                .contentType(MediaType.APPLICATION_JSON).content("{\"approve\":true,\"reason\":\"removed\"}"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.message").value("未知审核类型"));
    }
    @Test void anonymousWritesAreRejected() throws Exception {
        mvc.perform(post("/api/favorites").contentType(MediaType.APPLICATION_JSON).content("{\"type\":\"restaurant\",\"id\":\"r1\"}"))
            .andExpect(status().isUnauthorized());
    }
    @Test void announcementsArePublicButManagedOnlyByAdmins() throws Exception {
        mvc.perform(get("/api/announcements"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data").isArray());

        String payload = "{\"type\":\"service\",\"title\":\"测试服务公告\",\"summary\":\"用于验证公告权限\",\"content\":\"这是一条集成测试公告。\",\"link\":\"#/announcements\",\"status\":\"draft\",\"pinned\":false}";
        mvc.perform(post("/api/admin/announcements").header("Authorization", "Bearer " + login("merchant1"))
                .contentType(MediaType.APPLICATION_JSON).content(payload))
            .andExpect(status().isForbidden());

        String defaultDraftPayload = "{\"type\":\"service\",\"title\":\"默认草稿公告\",\"summary\":\"用于验证缺省状态\",\"content\":\"省略状态时应保存为草稿。\",\"link\":\"\",\"pinned\":false}";
        mvc.perform(post("/api/admin/announcements").header("Authorization", "Bearer " + login("admin"))
                .contentType(MediaType.APPLICATION_JSON).content(defaultDraftPayload))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.status").value("draft"));

        String created = mvc.perform(post("/api/admin/announcements").header("Authorization", "Bearer " + login("admin"))
                .contentType(MediaType.APPLICATION_JSON).content(payload))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.status").value("draft"))
            .andReturn().getResponse().getContentAsString();
        String id = mapper.readTree(created).path("data").path("id").asText();

        mvc.perform(put("/api/admin/announcements/" + id + "/status").header("Authorization", "Bearer " + login("admin"))
                .contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"published\"}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.status").value("published"));

        JsonNode published = mapper.readTree(mvc.perform(get("/api/announcements"))
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray()).path("data");
        boolean found = false;
        long now = System.currentTimeMillis();
        for (JsonNode announcement : published) {
            assertEquals("published", announcement.path("status").asText());
            assertTrue(!announcement.hasNonNull("publishAt") || announcement.path("publishAt").asLong() <= now);
            assertTrue(!announcement.hasNonNull("expireAt") || announcement.path("expireAt").asLong() > now);
            found |= id.equals(announcement.path("id").asText());
        }
        assertTrue(found, "a newly published announcement must be publicly visible regardless of seed dates");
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

        JsonNode catalog = foodCatalog();
        Map<String, String> restaurantImages = catalogImageMap(catalog, "restaurants");
        Map<String, String> dishImages = catalogImageMap(catalog, "dishes");
        Map<String, String> categoryImages = categoryImageMap(catalog);
        for (JsonNode restaurant : state.path("RESTAURANTS")) {
            String expected = restaurantImages.getOrDefault(restaurant.path("id").asText(),
                categoryImages.get(restaurant.path("category").asText()));
            assertEquals(expected, restaurant.path("image").asText(),
                restaurant.path("name").asText() + " should use the catalog cover");
        }
        for (JsonNode dish : state.path("DISHES")) {
            String image = dish.path("image").asText();
            String declared = dishImages.get(dish.path("id").asText());
            if (declared != null) {
                assertEquals(declared, image, dish.path("name").asText() + " should use its catalog photo");
            } else {
                assertTrue(categoryImages.containsValue(image) || restaurantImages.containsValue(image),
                    dish.path("name").asText() + " should fall back to a catalog category or restaurant photo");
            }
        }

        int checkedRatings = 0;
        // user1-4 have dense behavior evidence (reasons resolve via favorites/ratings);
        // newfood is the cold-start demo account whose reasons always use rating math
        for (String username : new String[]{"user1", "user2", "user3", "user4", "newfood"}) {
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

    @Test void recommendationChangesAfterProfileUpdate() throws Exception {
        String token=registerRecommendationUser("chuancai");String auth="Bearer "+token;
        JsonNode before=recommendationHome(token);
        assertEquals("chuancai",before.path("restaurants").path(0).path("item").path("category").asText());

        String profile="{\"profile\":{\"cityId\":1,\"districts\":[\"gaoxin\"],\"priceMin\":0,\"priceMax\":80,\"cuisines\":[\"tianpin\"],\"tastes\":[\"甜\"],\"avoids\":[]}}";
        mvc.perform(put("/api/users/me/profile").header("Authorization",auth).contentType(MediaType.APPLICATION_JSON).content(profile)).andExpect(status().isOk());
        JsonNode after=recommendationHome(token);
        assertEquals("tianpin",after.path("restaurants").path(0).path("item").path("category").asText());
        assertNotEquals(recommendationIds(before),recommendationIds(after));
    }

    @Test void favoriteCheckinAndBehaviorSignalsChangeRecommendations() throws Exception {
        String favoriteToken=registerRecommendationUser(null), favoriteAuth="Bearer "+favoriteToken;
        JsonNode favoriteBefore=recommendationHome(favoriteToken);
        mvc.perform(post("/api/favorites").header("Authorization",favoriteAuth).contentType(MediaType.APPLICATION_JSON).content("{\"type\":\"restaurant\",\"id\":\"r21\"}"))
            .andExpect(status().isOk());
        JsonNode favoriteAfter=recommendationHome(favoriteToken);
        assertEquals("yuecai",favoriteAfter.path("restaurants").path(0).path("item").path("category").asText());
        assertFalse(recommendationIds(favoriteAfter).contains("r21"));
        assertNotEquals(recommendationIds(favoriteBefore),recommendationIds(favoriteAfter));
        mvc.perform(delete("/api/favorites").header("Authorization",favoriteAuth).contentType(MediaType.APPLICATION_JSON).content("{\"type\":\"restaurant\",\"id\":\"r21\"}"))
            .andExpect(status().isOk());
        JsonNode favoriteRemoved=recommendationHome(favoriteToken);
        assertNotEquals(recommendationIds(favoriteAfter),recommendationIds(favoriteRemoved));

        String checkinToken=registerRecommendationUser(null), checkinAuth="Bearer "+checkinToken;
        JsonNode checkinBefore=recommendationHome(checkinToken);
        mvc.perform(post("/api/restaurants/r17/checkins").header("Authorization",checkinAuth)).andExpect(status().isOk());
        JsonNode checkinAfter=recommendationHome(checkinToken);
        assertEquals("huoguo",checkinAfter.path("restaurants").path(0).path("item").path("category").asText());
        assertFalse(recommendationIds(checkinAfter).contains("r17"));
        assertNotEquals(recommendationIds(checkinBefore),recommendationIds(checkinAfter));

        String behaviorToken=registerRecommendationUser(null), behaviorAuth="Bearer "+behaviorToken;
        JsonNode behaviorBefore=recommendationHome(behaviorToken);
        for(int i=0;i<3;i++)mvc.perform(post("/api/behaviors").header("Authorization",behaviorAuth).contentType(MediaType.APPLICATION_JSON).content("{\"itemType\":\"restaurant\",\"itemId\":\"r27\",\"action\":\"view\"}"))
            .andExpect(status().isOk());
        JsonNode behaviorAfter=recommendationHome(behaviorToken);
        assertEquals("tianpin",behaviorAfter.path("restaurants").path(0).path("item").path("category").asText());
        assertNotEquals(recommendationIds(behaviorBefore),recommendationIds(behaviorAfter));

        String dislikeId=behaviorAfter.path("restaurants").path(0).path("item").path("id").asText();
        mvc.perform(post("/api/recommendations/restaurant/"+dislikeId+"/feedback").header("Authorization",behaviorAuth)).andExpect(status().isOk());
        mvc.perform(post("/api/behaviors").header("Authorization",behaviorAuth).contentType(MediaType.APPLICATION_JSON).content("{\"itemType\":\"restaurant\",\"itemId\":\""+dislikeId+"\",\"action\":\"dislike\"}"))
            .andExpect(status().isOk());
        assertFalse(recommendationIds(recommendationHome(behaviorToken)).contains(dislikeId));

        String ratingToken=registerRecommendationUser(null), ratingAuth="Bearer "+ratingToken;
        JsonNode ratingBefore=recommendationHome(ratingToken);
        mvc.perform(post("/api/behaviors").header("Authorization",ratingAuth).contentType(MediaType.APPLICATION_JSON).content("{\"itemType\":\"restaurant\",\"itemId\":\"r10\",\"action\":\"rating\",\"rating\":5}"))
            .andExpect(status().isOk());
        JsonNode ratingAfter=recommendationHome(ratingToken);
        assertEquals("xiaochi",ratingAfter.path("restaurants").path(0).path("item").path("category").asText());
        assertNotEquals(recommendationIds(ratingBefore),recommendationIds(ratingAfter));
    }
}
