package com.foodmap.api;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.foodmap.recommendation.CollaborativeEngine;
import com.foodmap.recommendation.RecommendationData;
import com.foodmap.state.StateStore;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import static com.foodmap.recommendation.CollaborativeEngine.*;

@Service
public class RecommendationService {
    private final StateStore store;
    // One immutable model, bounded to a single snapshot; mutations change its SHA-256 key immediately.
    private Model cached;
    private String cachedHash = "";
    private long cachedAt;
    public RecommendationService(StateStore store) { this.store = store; }

    private synchronized Model model(ObjectNode state, long now) {
        String hash = snapshotHash(state);
        if (cached == null || !hash.equals(cachedHash) || now - cachedAt >= 60_000 || now < cachedAt) {
            cached = CollaborativeEngine.train(RecommendationData.from(state, true, now), now, Config.defaults());
            cachedHash = hash; cachedAt = now;
        }
        return cached;
    }
    private String snapshotHash(ObjectNode state) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(state.toString().getBytes(StandardCharsets.UTF_8))); }
        catch (Exception e) { throw new IllegalStateException("推荐状态摘要计算失败", e); }
    }

    public ObjectNode home(String userId, int restaurantLimit, int dishLimit) {
        ObjectNode state = store.snapshot(); Model model = model(state, System.currentTimeMillis());
        String uid = model.hasProfile(userId) ? userId : null;
        String strategy = uid == null ? "hot" : model.cold(uid) ? "cold_start" : "personalized";
        List<Scored> restaurants = model.rank(uid, "restaurant", clamp(restaurantLimit), Method.HYBRID, false);
        List<Scored> dishes = model.rank(uid, "dish", clamp(dishLimit), Method.HYBRID, false);
        ObjectNode out = store.mapper().createObjectNode();
        out.put("strategy", strategy).put("modelVersion", VERSION).put("coldStart", "cold_start".equals(strategy));
        out.set("restaurants", "hot".equals(strategy) ? raw(state, restaurants) : ranked(state, restaurants, uid, strategy));
        out.set("dishes", "hot".equals(strategy) ? raw(state, dishes) : ranked(state, dishes, uid, strategy));
        ArrayNode forYou = out.putArray("forYou"), trending = out.putArray("trending");
        for (int i = 0; i < restaurants.size(); i++) (uid != null && i < Math.max(1, restaurants.size() / 2) ? forYou : trending).add(entry(state, restaurants.get(i), uid, strategy));
        out.putObject("meta").put("generatedAt", System.currentTimeMillis()).put("modelAsOf", model.asOf())
            .put("restaurantCount", model.candidates(uid, "restaurant", false).size()).put("dishCount", model.candidates(uid, "dish", false).size())
            .put("behaviorCount", uid == null ? 0 : model.eventCount(uid)).put("coldStartThreshold", Config.defaults().coldStartEvents());
        return out;
    }

    public ObjectNode recommend(String type, String userId, int limit) {
        ObjectNode state = store.snapshot(); Model model = model(state, System.currentTimeMillis());
        String uid = model.hasProfile(userId) ? userId : null;
        String strategy = uid == null ? "hot" : model.cold(uid) ? "cold_start" : "personalized";
        List<Scored> items = model.rank(uid, "dishes".equals(type) ? "dish" : "restaurant", clamp(limit), Method.HYBRID, false);
        ObjectNode out = store.mapper().createObjectNode();
        out.put("strategy", strategy).put("modelVersion", VERSION).put("coldStart", "cold_start".equals(strategy));
        out.set(type, ranked(state, items, uid, strategy)); out.set("items", raw(state, items));
        return out;
    }

    private int clamp(int n) { return Math.max(0, Math.min(50, n)); }
    private ArrayNode raw(ObjectNode state, List<Scored> items) {
        ArrayNode out = store.mapper().createArrayNode(); for (Scored scored : items) out.add(payload(state, scored.item())); return out;
    }
    private ArrayNode ranked(ObjectNode state, List<Scored> items, String uid, String strategy) {
        ArrayNode out = store.mapper().createArrayNode(); for (Scored scored : items) out.add(entry(state, scored, uid, strategy)); return out;
    }
    private ObjectNode payload(ObjectNode state, Item item) {
        String collection = "dish".equals(item.type()) ? "DISHES" : "RESTAURANTS";
        for (JsonNode node : state.path(collection)) if (item.id().equals(node.path("id").asText())) {
            ObjectNode result = ((ObjectNode) node).deepCopy(); result.put("category", item.category()); return result;
        }
        throw new IllegalStateException("推荐候选不存在");
    }
    private ObjectNode entry(ObjectNode state, Scored scored, String uid, String strategy) {
        ObjectNode out = store.mapper().createObjectNode(), item = payload(state, scored.item());
        out.set("item", item); out.put("score", scored.score());
        ObjectNode reason = out.putObject("reason");
        if ("hot".equals(strategy)) reason.put("text", "近期行为热度推荐").put("kind", "r-hot");
        else if (!"cold_start".equals(strategy) && scored.itemCf() > 0 && scored.itemCf() >= scored.userCf()) reason.put("text", "与你互动过的美食有相似偏好人群").put("kind", "r-cf");
        else if (!"cold_start".equals(strategy) && scored.userCf() > 0) reason.put("text", "与你口味相近的用户也喜欢").put("kind", "r-cf");
        else if (matchesCuisine(state, uid, scored.item().category())) reason.put("text", "符合你设置的" + categoryName(state, scored.item().category()) + "口味偏好").put("kind", "r-profile");
        else {
            double rating = "dish".equals(scored.item().type()) ? item.path("rating").asDouble() : rating(state, item);
            if (rating > 0) reason.put("text", "评分 " + String.format(Locale.ROOT, "%.1f", rating) + "，近期口碑不错").put("kind", "r-hot");
            else reason.put("text", "结合预算、距离与近期热度推荐").put("kind", "r-near");
        }
        // Aggregated feature scores are explainable; neighbors' identifiers/individual histories are never serialized.
        out.putObject("components").put("userCf", scored.userCf()).put("itemCf", scored.itemCf()).put("profile", scored.profile())
            .put("popularity", scored.popularity()).put("distance", scored.distance()).put("freshness", scored.freshness());
        return out;
    }
    private boolean matchesCuisine(ObjectNode state, String uid, String category) {
        for (JsonNode user : state.path("USERS")) if (user.path("id").asText().equals(uid)) for (JsonNode c : user.path("profile").path("cuisines")) if (category.equals(c.asText())) return true;
        return false;
    }
    private String categoryName(ObjectNode state, String category) { for (JsonNode c : state.path("CATEGORIES")) if (category.equals(c.path("id").asText())) return c.path("name").asText(); return category; }
    private double rating(ObjectNode state, ObjectNode restaurant) {
        double sum = restaurant.path("baseRating").asDouble() * 8; int count = restaurant.hasNonNull("baseRating") ? 8 : 0;
        for (JsonNode review : state.path("REVIEWS")) if (restaurant.path("id").asText().equals(review.path("restaurantId").asText()) && "approved".equals(review.path("auditStatus").asText())) { sum += review.path("rating").asDouble(); count++; }
        return count == 0 ? 0 : Math.round(sum / count * 10) / 10d;
    }
}
