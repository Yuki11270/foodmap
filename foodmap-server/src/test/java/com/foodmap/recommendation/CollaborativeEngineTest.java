package com.foodmap.recommendation;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;
import java.util.*;
import static com.foodmap.recommendation.CollaborativeEngine.*;
import static org.junit.jupiter.api.Assertions.*;

class CollaborativeEngineTest {
    private static final long NOW = 1_700_000_000_000L;
    private Item item(String id, String category) { return new Item(id, "restaurant", id, category, Set.of(), id, "district", 50, 120, 30, NOW - DAY); }
    private Profile profile(String id) { return new Profile(id, Set.of(), Set.of(), Set.of(), Set.of("district"), 0, 100, 120, 30); }
    private Event event(String uid, String iid, String action, long at) { return new Event(uid, "restaurant", iid, action, 5, at); }
    private Dataset data(List<Event> events) {
        return new Dataset(List.of(item("a", "A"), item("b", "B"), item("c", "C")),
            Map.of("target", profile("target"), "neighbor", profile("neighbor"), "other", profile("other")),
            Set.of("target", "neighbor", "other"), events, Map.of());
    }

    @Test void neighborEvidenceChangesBothCollaborativeRankings() {
        List<Event> events = List.of(event("target", "a", "favorite", NOW - 10), event("neighbor", "a", "favorite", NOW - 10),
            event("neighbor", "b", "favorite", NOW - 10), event("other", "c", "favorite", NOW - 10));
        Model model = train(data(events), NOW, Config.defaults());
        for (Method method : List.of(Method.USER_CF, Method.ITEM_CF)) {
            List<Scored> ranked = model.rank("target", "restaurant", 10, method, true);
            assertEquals("b", ranked.get(0).item().id());
            assertTrue(ranked.get(0).score() > ranked.get(1).score());
        }
        assertTrue(cosine(Map.of("a", 1d), Map.of("a", 1d), 50).value() < .02);
    }

    @Test void trainingRejectsFutureUnknownUsersAndUnavailableItems() {
        List<Event> events = List.of(event("target", "a", "view", NOW - 1), event("target", "b", "favorite", NOW + 1),
            event("disabled", "a", "favorite", NOW - 1), event("target", "missing", "favorite", NOW - 1));
        Model model = train(data(events), NOW, Config.defaults());
        assertEquals(1, model.trainingEvents().size());
        assertEquals(Set.of("restaurant:a"), model.seen("target"));
        assertTrue(model.rank("target", "restaurant", 10, Method.ITEM_CF, true).stream().allMatch(s -> s.itemCf() == 0));
        Model neutral = train(data(List.of(new Event("target", "restaurant", "a", "rating", 3, NOW - 1))), NOW, Config.defaults());
        assertEquals(0, neutral.eventCount("target"));
        assertTrue(neutral.rank("target", "restaurant", 10, Method.HYBRID, true).stream().noneMatch(s -> s.item().id().equals("a")));
    }

    @Test void coldStartUsesActualEventsAndRankingIsFiniteAndDeterministic() {
        Dataset data = data(List.of(event("target", "a", "view", NOW - 3), event("target", "a", "view", NOW - 2)));
        Model model = train(data, NOW, Config.defaults()); assertTrue(model.cold("target"));
        List<Event> three = new ArrayList<>(data.events()); three.add(event("target", "a", "view", NOW - 1));
        Model personalized = train(data(three), NOW, Config.defaults()); assertFalse(personalized.cold("target"));
        List<Scored> ranked = personalized.rank("target", "restaurant", 10, Method.HYBRID, false);
        assertEquals(ranked, train(data(three), NOW, Config.defaults()).rank("target", "restaurant", 10, Method.HYBRID, false));
        assertTrue(ranked.stream().allMatch(s -> Double.isFinite(s.score())));
        assertFalse(model.rank(null, "restaurant", 10, Method.HYBRID, false).isEmpty());
    }

    @Test void negativesFavoritesCheckinsAndAvoidsAreExcluded() {
        Profile avoid = new Profile("target", Set.of(), Set.of(), Set.of("花生过敏"), Set.of(), 0, 100, 120, 30);
        Item peanut = new Item("p", "restaurant", "p", "A", Set.of("花生"), "花生", "district", 50, 120, 30, NOW - DAY);
        Dataset ds = new Dataset(List.of(item("a", "A"), item("b", "B"), peanut), Map.of("target", avoid), Set.of("target"),
            List.of(event("target", "b", "dislike", NOW - 1)), Map.of("target", Set.of("restaurant:a")));
        assertTrue(train(ds, NOW, Config.defaults()).rank("target", "restaurant", 10, Method.HYBRID, false).isEmpty());
    }

    @Test void temporalBoundaryKeepsEqualTimestampsTogetherAndHoldoutOutOfModel() {
        List<Event> events = new ArrayList<>();
        for (int i = 1; i <= 10; i++) events.add(event("target", i <= 8 ? "a" : "b", "favorite", NOW + i));
        RecommendationEvaluation.Split split = RecommendationEvaluation.temporalSplit(events);
        assertEquals(8, split.train().size()); assertEquals(2, split.test().size());
        assertEquals(NOW + 8, split.cutoff());
        Model model = train(data(events), split.cutoff(), Config.defaults());
        assertTrue(model.trainingEvents().stream().allMatch(e -> e.at() <= split.cutoff()));
        assertFalse(model.seen("target").contains("restaurant:b"));
    }

    @Test void evaluationAdapterNeverUsesFinalUserStateOrAggregateScores() throws Exception {
        ObjectMapper mapper = new ObjectMapper();
        ObjectNode state = (ObjectNode) mapper.readTree("{\"USERS\":[{\"id\":\"target\",\"role\":\"user\",\"status\":\"active\"}],\"RESTAURANTS\":[{\"id\":\"a\",\"status\":\"open\",\"baseRating\":5}],\"USER_STATE\":{\"target\":{\"favorites\":{\"restaurant\":[\"a\"]}}},\"REVIEWS\":[{\"restaurantId\":\"a\",\"rating\":5}],\"BEHAVIORS\":[]}");
        Dataset before = RecommendationData.from(state, false, NOW);
        state.withArray("REVIEWS").removeAll(); state.with("USER_STATE").removeAll(); ((ObjectNode)state.withArray("RESTAURANTS").get(0)).put("baseRating", 1);
        Dataset after = RecommendationData.from(state, false, NOW);
        assertEquals(before, after);
        ((ObjectNode) state.withArray("USERS").get(0)).put("createdAt", NOW + 1);
        assertTrue(RecommendationData.from(state, false, NOW).profiles().isEmpty());
    }

    @Test void evaluationMetricsMatchHandCalculatedShortListAndDeduplicatedTruth() throws Exception {
        ObjectMapper mapper = new ObjectMapper();
        ObjectNode state = (ObjectNode) mapper.readTree("{\"USERS\":[{\"id\":\"target\",\"role\":\"user\",\"status\":\"active\"}],\"RESTAURANTS\":[{\"id\":\"a\",\"status\":\"open\"},{\"id\":\"b\",\"status\":\"open\"}],\"BEHAVIORS\":[]}");
        for (int i = 1; i <= 10; i++) state.withArray("BEHAVIORS").addObject().put("userId", "target")
            .put("itemType", "restaurant").put("itemId", i <= 8 ? "a" : "b").put("action", "favorite").put("at", NOW + i);
        var report = RecommendationEvaluation.evaluate(state, "fixture");
        @SuppressWarnings("unchecked") var rows = (List<Map<String, Object>>) report.get("results");
        for (var row : rows) if ("restaurant".equals(row.get("itemType"))) {
            assertEquals(1, row.get("eligibleUsers")); assertEquals(1, row.get("uniqueEligibleTestPairs"));
            assertEquals(1, row.get("duplicateEligibleTestEvents")); assertEquals(1, row.get("shortLists"));
            assertEquals(.1, (double) row.get("precisionAt10"), 1e-12);
            for (String metric : List.of("recallAt10", "hitRateAt10", "ndcgAt10", "coverage")) assertEquals(1d, (double) row.get(metric), 1e-12);
            assertEquals(0d, (double) row.get("intraListCategoryDiversity"));
        }
    }
}
