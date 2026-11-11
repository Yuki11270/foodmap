package com.foodmap.domain;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.foodmap.api.BusinessException;
import com.foodmap.state.StateStore;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;

import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.function.Predicate;

/** One visibility policy for public queries and role-scoped application snapshots. */
@Service
public class VisibilityService {
    private final StateStore store;

    public VisibilityService(StateStore store) { this.store = store; }

    public ObjectNode bootstrap(Authentication authentication) {
        ObjectNode state = store.snapshot();
        ObjectNode me = authentication == null ? null : findOptional(state, "USERS", authentication.getName());
        if (me != null && !"active".equals(me.path("status").asText())) me = null;
        String uid = me == null ? "" : me.path("id").asText();
        String role = me == null ? "" : me.path("role").asText();
        if ("admin".equals(role)) {
            state.put("__CURRENT_USER_ID", uid);
            state.putObject("MERCHANT_STATS");
            return state;
        }

        ObjectNode result = store.mapper().createObjectNode();
        for (String field : List.of("CITY", "CITIES", "DISTRICTS", "CATEGORIES", "TAGS", "CLUSTERS")) {
            if (state.has(field)) result.set(field, state.get(field));
        }
        result.putObject("_seq");
        if (me == null) result.putNull("__CURRENT_USER_ID"); else result.put("__CURRENT_USER_ID", uid);
        String merchantId = "merchant".equals(role) ? me.path("merchantId").asText("") : "";
        Set<String> ownedRestaurants = new HashSet<>();
        for (JsonNode restaurant : state.withArray("RESTAURANTS")) {
            if (!merchantId.isBlank() && merchantId.equals(restaurant.path("merchantId").asText())) {
                ownedRestaurants.add(restaurant.path("id").asText());
            }
        }

        ArrayNode users = result.putArray("USERS");
        for (JsonNode user : state.withArray("USERS")) {
            if (!uid.isBlank() && uid.equals(user.path("id").asText())) users.add(user);
            else {
                ObjectNode author = users.addObject();
                for (String field : List.of("id", "nickname", "avatar")) if (user.has(field)) author.set(field, user.get(field));
            }
        }
        result.set("RESTAURANTS", selected(state, "RESTAURANTS", r -> isPublic(state, "RESTAURANTS", r) || ownedRestaurants.contains(r.path("id").asText())));
        result.set("DISHES", selected(state, "DISHES", d -> isPublic(state, "DISHES", d) || ownedRestaurants.contains(d.path("restaurantId").asText())));
        result.set("REVIEWS", selected(state, "REVIEWS", r -> isPublic(state, "REVIEWS", r)
                || (!uid.isBlank() && uid.equals(r.path("userId").asText()))
                || (ownedRestaurants.contains(r.path("restaurantId").asText()) && "approved".equals(r.path("auditStatus").asText()))));
        result.set("GUIDES", selected(state, "GUIDES", g -> isPublic(state, "GUIDES", g) || (!uid.isBlank() && uid.equals(g.path("userId").asText()))));
        result.set("ANNOUNCEMENTS", publicCollection(state, "ANNOUNCEMENTS"));
        result.set("MERCHANTS", selected(state, "MERCHANTS", m -> !merchantId.isBlank() && merchantId.equals(m.path("id").asText())));
        result.set("BEHAVIORS", selected(state, "BEHAVIORS", b -> !uid.isBlank() && uid.equals(b.path("userId").asText())));
        result.set("MERCHANT_APPS", selected(state, "MERCHANT_APPS", a -> !uid.isBlank() && uid.equals(a.path("userId").asText())));
        result.putArray("AUDIT_LOGS");
        ObjectNode userState = result.putObject("USER_STATE");
        if (!uid.isBlank() && state.path("USER_STATE").has(uid)) userState.set(uid, state.path("USER_STATE").get(uid));
        ObjectNode stats = result.putObject("MERCHANT_STATS");
        if (!merchantId.isBlank()) {
            int checkins = 0;
            for (JsonNode entry : state.path("USER_STATE")) {
                for (JsonNode id : entry.path("checkins")) if (ownedRestaurants.contains(id.asText())) checkins++;
            }
            stats.put("checkinCount", checkins);
        }
        return result;
    }

    public ArrayNode publicCollection(String collection) { return publicCollection(store.snapshot(), collection); }

    public ObjectNode publicItem(String collection, String id) {
        return requirePublic(store.snapshot(), collection, id);
    }

    public ArrayNode publicCollection(ObjectNode state, String collection) {
        ArrayNode result = selected(state, collection, item -> isPublic(state, collection, item));
        if ("ANNOUNCEMENTS".equals(collection)) {
            List<JsonNode> sorted = new java.util.ArrayList<>();
            result.forEach(sorted::add);
            sorted.sort(Comparator.<JsonNode, Boolean>comparing(a -> a.path("pinned").asBoolean()).reversed()
                    .thenComparing(Comparator.comparingLong((JsonNode a) -> a.path("publishAt").asLong()).reversed()));
            result.removeAll();
            sorted.forEach(result::add);
        }
        return result;
    }

    public static ObjectNode requirePublic(ObjectNode state, String collection, String id) {
        ObjectNode item = findOptional(state, collection, id);
        if (item == null || !isPublic(state, collection, item)) throw new BusinessException(404, "对象不存在或尚未公开");
        return item;
    }

    public static boolean isPublic(ObjectNode state, String collection, JsonNode item) {
        return switch (collection) {
            case "RESTAURANTS" -> "open".equals(item.path("status").asText());
            case "DISHES" -> "on".equals(item.path("status").asText()) && restaurantOpen(state, item.path("restaurantId").asText());
            case "REVIEWS" -> "approved".equals(item.path("auditStatus").asText()) && restaurantOpen(state, item.path("restaurantId").asText());
            case "GUIDES" -> "approved".equals(item.path("auditStatus").asText());
            case "ANNOUNCEMENTS" -> "published".equals(item.path("status").asText())
                    && (!item.hasNonNull("publishAt") || item.path("publishAt").asLong() <= System.currentTimeMillis())
                    && (!item.hasNonNull("expireAt") || item.path("expireAt").asLong() > System.currentTimeMillis());
            default -> false;
        };
    }

    private static boolean restaurantOpen(ObjectNode state, String id) {
        ObjectNode restaurant = findOptional(state, "RESTAURANTS", id);
        return restaurant != null && "open".equals(restaurant.path("status").asText());
    }

    private static ObjectNode findOptional(ObjectNode state, String collection, String id) {
        for (JsonNode item : state.path(collection)) if (id.equals(item.path("id").asText())) return (ObjectNode) item;
        return null;
    }

    private ArrayNode selected(ObjectNode state, String collection, Predicate<JsonNode> visible) {
        ArrayNode items = store.mapper().createArrayNode();
        for (JsonNode item : state.path(collection)) if (visible.test(item)) items.add(item);
        return items;
    }
}
