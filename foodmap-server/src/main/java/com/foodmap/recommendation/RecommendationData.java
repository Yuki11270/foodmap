package com.foodmap.recommendation;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.util.*;
import static com.foodmap.recommendation.CollaborativeEngine.*;

/** Converts a server/seed snapshot to the shared model; evaluation never consumes USER_STATE or review aggregates. */
public final class RecommendationData {
    private RecommendationData() {}
    public static Dataset from(ObjectNode state, boolean currentUserState, long asOf) {
        List<Item> items = new ArrayList<>(); Map<String, JsonNode> restaurants = new TreeMap<>();
        for (JsonNode r : state.path("RESTAURANTS")) if ("open".equals(r.path("status").asText()) && r.path("createdAt").asLong() <= asOf) {
            restaurants.put(r.path("id").asText(), r);
            items.add(item(r, r, false));
        }
        for (JsonNode d : state.path("DISHES")) {
            JsonNode restaurant = restaurants.get(d.path("restaurantId").asText());
            if (restaurant != null && "on".equals(d.path("status").asText()) && d.path("createdAt").asLong() <= asOf) items.add(item(d, restaurant, true));
        }
        Map<String, Profile> profiles = new TreeMap<>(); Set<String> trainingUsers = new TreeSet<>();
        for (JsonNode user : state.path("USERS")) {
            if (!"active".equals(user.path("status").asText()) || user.path("createdAt").asLong() > asOf) continue;
            String uid = user.path("id").asText(); JsonNode p = user.path("profile");
            Set<String> districts = strings(p.path("districts")); JsonNode district = null;
            for (JsonNode candidate : state.path("DISTRICTS")) if (districts.contains(candidate.path("id").asText())) { district = candidate; break; }
            profiles.put(uid, new Profile(uid, strings(p.path("cuisines")), strings(p.path("tastes")), strings(p.path("avoids")), districts,
                p.path("priceMin").asDouble(0), p.path("priceMax").asDouble(99999), district == null ? 120.155 : district.path("lng").asDouble(), district == null ? 30.274 : district.path("lat").asDouble()));
            if ("user".equals(user.path("role").asText())) trainingUsers.add(uid);
        }
        List<Event> events = events(state);
        Map<String, Set<String>> exclusions = new TreeMap<>();
        if (currentUserState) state.path("USER_STATE").fields().forEachRemaining(entry -> {
            String uid = entry.getKey(); JsonNode ud = entry.getValue(); Set<String> ids = new TreeSet<>();
            for (String type : List.of("restaurant", "dish")) for (JsonNode id : ud.path("favorites").path(type)) ids.add(type + ":" + id.asText());
            for (JsonNode id : ud.path("checkins")) { ids.add("restaurant:" + id.asText()); ids.add("parent:" + id.asText()); }
            for (JsonNode dislike : ud.path("dislikes")) {
                ids.add(dislike.path("type").asText() + ":" + dislike.path("id").asText());
                if ("restaurant".equals(dislike.path("type").asText())) ids.add("parent:" + dislike.path("id").asText());
            }
            exclusions.put(uid, ids);
        });
        return new Dataset(items, profiles, trainingUsers, events, exclusions);
    }
    public static List<Event> events(ObjectNode state) {
        List<Event> events = new ArrayList<>();
        for (JsonNode b : state.path("BEHAVIORS")) events.add(new Event(b.path("userId").asText(), b.path("itemType").asText(), b.path("itemId").asText(), b.path("action").asText(), b.path("rating").asDouble(3), b.path("at").asLong()));
        return events;
    }
    private static Item item(JsonNode n, JsonNode restaurant, boolean dish) {
        Set<String> tags = strings(n.path("tags")); tags.addAll(strings(restaurant.path("tags")));
        return new Item(n.path("id").asText(), dish ? "dish" : "restaurant", restaurant.path("id").asText(), restaurant.path("category").asText(), tags,
            n.path("name").asText() + (dish ? " " + restaurant.path("name").asText() : ""), restaurant.path("district").asText(), restaurant.path("avgPrice").asDouble(),
            restaurant.path("lng").asDouble(), restaurant.path("lat").asDouble(), n.path("createdAt").asLong(restaurant.path("createdAt").asLong()));
    }
    public static Set<String> strings(JsonNode array) { Set<String> result = new TreeSet<>(); for (JsonNode n : array) result.add(n.asText()); return result; }
}
