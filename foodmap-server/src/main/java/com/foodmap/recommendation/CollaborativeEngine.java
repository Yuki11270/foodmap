package com.foodmap.recommendation;

import java.util.*;
import java.util.stream.Collectors;

/** Shared, dependency-free recommendation model. Every time-dependent feature uses asOf. */
public final class CollaborativeEngine {
    public static final String VERSION = "hybrid-usercf-itemcf-v2";
    public static final long DAY = 86_400_000L;
    public enum Method { POPULAR, USER_CF, ITEM_CF, HYBRID }
    public record Config(double decayDays, double shrinkage, int neighbors, int coldStartEvents,
                         double diversityPenalty) {
        public static Config defaults() { return new Config(30, 50, 20, 3, .06); }
    }
    public record Item(String id, String type, String restaurantId, String category, Set<String> tags,
                       String name, String district, double price, double longitude, double latitude,
                       long createdAt) {
        public Item { tags = Set.copyOf(tags); }
        public String key() { return type + ":" + id; }
    }
    public record Profile(String id, Set<String> cuisines, Set<String> tastes, Set<String> avoids,
                          Set<String> districts, double minPrice, double maxPrice,
                          double longitude, double latitude) {
        public Profile {
            cuisines = Set.copyOf(cuisines); tastes = Set.copyOf(tastes);
            avoids = Set.copyOf(avoids); districts = Set.copyOf(districts);
        }
    }
    public record Event(String userId, String type, String itemId, String action, double rating, long at) {
        public String key() { return type + ":" + itemId; }
    }
    public record Dataset(List<Item> items, Map<String, Profile> profiles, Set<String> trainingUsers,
                          List<Event> events, Map<String, Set<String>> exclusions) {
        public Dataset {
            items = List.copyOf(items); profiles = Map.copyOf(profiles); trainingUsers = Set.copyOf(trainingUsers);
            events = List.copyOf(events);
            exclusions = exclusions.entrySet().stream().collect(Collectors.toUnmodifiableMap(Map.Entry::getKey, e -> Set.copyOf(e.getValue())));
        }
    }
    public record Scored(Item item, double score, double userCf, double itemCf, double profile,
                         double popularity, double distance, double freshness) {}
    public record Similarity(double value, int common) {}

    public static double weight(Event event) {
        return switch (event.action()) {
            case "view" -> 1;
            case "search_click" -> 1.5;
            case "like" -> 2;
            case "favorite" -> 3;
            case "checkin", "review" -> 4;
            case "dislike" -> -4;
            case "rating" -> event.rating() >= 1 && event.rating() <= 5 ? (event.rating() - 3) * 2 : 0;
            default -> 0;
        };
    }

    /** Full sparse-vector cosine (missing entries are zero), with common-support shrinkage. */
    public static Similarity cosine(Map<String, Double> a, Map<String, Double> b, double shrinkage) {
        double dot = 0, aa = 0, bb = 0; int common = 0;
        for (var entry : a.entrySet()) {
            double x = entry.getValue(); aa += x * x;
            Double y = b.get(entry.getKey());
            if (y != null && x != 0 && y != 0) { dot += x * y; common++; }
        }
        for (double y : b.values()) bb += y * y;
        if (aa == 0 || bb == 0 || common == 0) return new Similarity(0, common);
        double value = dot / Math.sqrt(aa * bb) * common / (common + shrinkage);
        return new Similarity(Double.isFinite(value) ? Math.max(-1, Math.min(1, value)) : 0, common);
    }

    public static Model train(Dataset data, long asOf, Config config) { return new Model(data, asOf, config); }

    public static final class Model {
        private final Dataset data;
        private final long asOf;
        private final Config config;
        private final Map<String, Item> items = new TreeMap<>();
        private final Map<String, Map<String, Map<String, Double>>> matrices = new TreeMap<>();
        private final Map<String, Map<String, Map<String, Double>>> itemMatrices = new TreeMap<>();
        private final Map<String, Map<String, Double>> itemSimilarities = new TreeMap<>();
        private final Map<String, Double> popularity = new TreeMap<>();
        private final Map<String, Integer> eventCounts = new TreeMap<>();
        private final Map<String, Set<String>> seen = new TreeMap<>(), excluded = new TreeMap<>();
        private final List<Event> trainingEvents = new ArrayList<>();

        private Model(Dataset data, long asOf, Config config) {
            this.data = data; this.asOf = asOf; this.config = config;
            data.items().stream().filter(i -> i.createdAt() <= asOf).sorted(Comparator.comparing(Item::key)).forEach(i -> items.put(i.key(), i));
            data.exclusions().forEach((uid, ids) -> excluded.put(uid, new TreeSet<>(ids)));
            List<Event> sorted = data.events().stream().sorted(Comparator.comparingLong(Event::at)
                .thenComparing(Event::userId).thenComparing(Event::key).thenComparing(Event::action)).toList();
            for (Event event : sorted) {
                if (event.at() <= 0 || event.at() > asOf || !items.containsKey(event.key()) || !data.trainingUsers().contains(event.userId())) continue;
                // Neutral ratings do not affect preferences, but the item was still observed.
                if (weight(event) != 0 || ("rating".equals(event.action()) && event.rating() >= 1 && event.rating() <= 5))
                    seen.computeIfAbsent(event.userId(), k -> new TreeSet<>()).add(event.key());
                if (weight(event) == 0) continue;
                trainingEvents.add(event); eventCounts.merge(event.userId(), 1, Integer::sum);
                double decayed = weight(event) * Math.exp(-Math.max(0, asOf - event.at()) / (config.decayDays() * DAY));
                matrices.computeIfAbsent(event.type(), k -> new TreeMap<>()).computeIfAbsent(event.userId(), k -> new TreeMap<>()).merge(event.key(), decayed, Double::sum);
                if ("dislike".equals(event.action())) {
                    excluded.computeIfAbsent(event.userId(), k -> new TreeSet<>()).add(event.key());
                    if ("restaurant".equals(event.type())) excluded.get(event.userId()).add("parent:" + event.itemId());
                }
            }
            matrices.forEach((type, users) -> users.forEach((uid, vector) -> vector.replaceAll((key, value) -> Math.max(-20, Math.min(20, value)))));
            matrices.forEach((type, users) -> users.forEach((uid, vector) -> vector.forEach((key, value) -> {
                itemMatrices.computeIfAbsent(type, k -> new TreeMap<>()).computeIfAbsent(key, k -> new TreeMap<>()).put(uid, value);
                popularity.merge(key, Math.max(0, value), Double::sum);
            })));
            popularity.replaceAll((key, value) -> Math.log1p(value));
            itemMatrices.forEach((type, vectors) -> vectors.forEach((a, av) -> {
                Map<String, Double> similarities = new TreeMap<>();
                vectors.forEach((b, bv) -> { if (!a.equals(b)) { double sim = cosine(av, bv, config.shrinkage()).value(); if (sim > 0) similarities.put(b, sim); } });
                itemSimilarities.put(a, Collections.unmodifiableMap(similarities));
            }));
        }

        public long asOf() { return asOf; }
        public int eventCount(String uid) { return uid == null ? 0 : eventCounts.getOrDefault(uid, 0); }
        public boolean cold(String uid) { return uid != null && eventCount(uid) < config.coldStartEvents(); }
        public List<Event> trainingEvents() { return List.copyOf(trainingEvents); }
        public Set<String> seen(String uid) { return uid == null ? Set.of() : Collections.unmodifiableSet(seen.getOrDefault(uid, Set.of())); }
        public List<Item> items() { return List.copyOf(items.values()); }
        public boolean hasProfile(String uid) { return uid != null && data.profiles().containsKey(uid); }

        public List<Item> candidates(String uid, String type, boolean excludeSeen) {
            Profile profile = uid == null ? null : data.profiles().get(uid);
            Set<String> banned = uid == null ? Set.of() : excluded.getOrDefault(uid, Set.of());
            return items.values().stream().filter(i -> i.type().equals(type))
                .filter(i -> !banned.contains(i.key()) && !banned.contains("parent:" + i.restaurantId()))
                .filter(i -> !excludeSeen || !seen(uid).contains(i.key()))
                .filter(i -> !avoided(profile, i)).toList();
        }

        public List<Scored> rank(String uid, String type, int limit, Method method, boolean excludeSeen) {
            List<Item> candidates = candidates(uid, type, excludeSeen);
            if (limit <= 0 || candidates.isEmpty()) return List.of();
            Map<String, Double> userScores = userScores(uid, type), itemScores = itemScores(uid, type);
            double uMax = maxPositive(userScores), iMax = maxPositive(itemScores);
            double hotMax = candidates.stream().mapToDouble(i -> popularity.getOrDefault(i.key(), 0d)).max().orElse(1);
            List<Scored> remaining = new ArrayList<>();
            Profile profile = uid == null ? null : data.profiles().get(uid);
            for (Item item : candidates) {
                double u = normalized(userScores.getOrDefault(item.key(), 0d), uMax);
                double i = normalized(itemScores.getOrDefault(item.key(), 0d), iMax);
                double p = profileFit(profile, item), hot = normalized(popularity.getOrDefault(item.key(), 0d), hotMax);
                double distance = profile == null ? 0 : 1 / (1 + kilometers(profile.longitude(), profile.latitude(), item.longitude(), item.latitude()) / 5);
                double fresh = item.createdAt() <= 0 ? 0 : Math.exp(-Math.max(0, asOf - item.createdAt()) / (30d * DAY));
                double score = switch (method) {
                    case POPULAR -> hot;
                    case USER_CF -> u;
                    case ITEM_CF -> i;
                    case HYBRID -> uid == null ? hot : cold(uid) ? .65 * p + .20 * hot + .10 * distance + .05 * fresh
                        : .25 * u + .30 * i + .20 * p + .10 * hot + .10 * distance + .05 * fresh;
                };
                remaining.add(new Scored(item, finite(score), u, i, p, hot, distance, fresh));
            }
            // Fixed, small category-repetition penalty. Baselines are left untouched.
            List<Scored> result = new ArrayList<>(); Map<String, Integer> categoryCounts = new HashMap<>();
            while (!remaining.isEmpty() && result.size() < Math.min(100, limit)) {
                remaining.sort(Comparator.<Scored>comparingDouble(s -> -(s.score() - (method == Method.HYBRID && uid != null ? config.diversityPenalty() * categoryCounts.getOrDefault(s.item().category(), 0) : 0)))
                    .thenComparing(s -> s.item().id()));
                Scored best = remaining.remove(0); result.add(best); categoryCounts.merge(best.item().category(), 1, Integer::sum);
            }
            return List.copyOf(result);
        }

        private Map<String, Double> userScores(String uid, String type) {
            Map<String, Double> result = new TreeMap<>();
            if (uid == null) return result;
            Map<String, Map<String, Double>> users = matrices.getOrDefault(type, Map.of());
            Map<String, Double> mine = users.getOrDefault(uid, Map.of());
            List<Map.Entry<String, Double>> neighbors = new ArrayList<>();
            users.forEach((other, vector) -> { if (!other.equals(uid)) { double sim = cosine(mine, vector, config.shrinkage()).value(); if (sim > 0) neighbors.add(Map.entry(other, sim)); } });
            neighbors.sort(Map.Entry.<String, Double>comparingByValue().reversed().thenComparing(Map.Entry.comparingByKey()));
            double denominator = neighbors.stream().limit(config.neighbors()).mapToDouble(Map.Entry::getValue).sum();
            if (denominator == 0) return result;
            neighbors.stream().limit(config.neighbors()).forEach(neighbor -> users.get(neighbor.getKey()).forEach((key, value) -> result.merge(key, neighbor.getValue() * value / denominator, Double::sum)));
            return result;
        }

        private Map<String, Double> itemScores(String uid, String type) {
            if (uid == null) return Map.of();
            Map<String, Double> mine = matrices.getOrDefault(type, Map.of()).getOrDefault(uid, Map.of());
            double denominator = mine.values().stream().mapToDouble(Math::abs).sum();
            Map<String, Double> result = new TreeMap<>();
            if (denominator == 0) return result;
            items.values().stream().filter(item -> item.type().equals(type)).forEach(item -> {
                List<Map.Entry<String, Double>> neighbors = itemSimilarities.getOrDefault(item.key(), Map.of()).entrySet().stream().filter(e -> mine.containsKey(e.getKey()))
                    .sorted(Map.Entry.<String, Double>comparingByValue().reversed().thenComparing(Map.Entry.comparingByKey())).limit(config.neighbors()).toList();
                double score = neighbors.stream().mapToDouble(e -> e.getValue() * mine.get(e.getKey()) / denominator).sum();
                result.put(item.key(), score);
            });
            return result;
        }
    }

    private static double profileFit(Profile profile, Item item) {
        if (profile == null) return 0;
        double taste = profile.tastes().isEmpty() ? 0 : profile.tastes().stream().filter(item.tags()::contains).count() / (double) profile.tastes().size();
        return (profile.cuisines().contains(item.category()) ? .55 : 0) + .20 * taste
            + (item.price() >= profile.minPrice() && item.price() <= profile.maxPrice() ? .15 : 0)
            + (profile.districts().contains(item.district()) ? .10 : 0);
    }
    private static boolean avoided(Profile profile, Item item) {
        if (profile == null) return false;
        String text = item.name() + " " + String.join(" ", item.tags());
        for (String avoid : profile.avoids()) {
            if ("海鲜过敏".equals(avoid) && text.matches(".*(海鲜|虾|刺身|蟹|贝).*")) return true;
            if ("花生过敏".equals(avoid) && text.contains("花生")) return true;
            if (!avoid.isBlank() && !avoid.endsWith("过敏") && text.contains(avoid)) return true;
        }
        return false;
    }
    private static double maxPositive(Map<String, Double> scores) { return scores.values().stream().mapToDouble(Double::doubleValue).filter(v -> v > 0).max().orElse(0); }
    private static double normalized(double value, double max) { return max > 0 ? Math.max(-1, Math.min(1, finite(value / max))) : 0; }
    private static double finite(double value) { return Double.isFinite(value) ? value : 0; }
    private static double kilometers(double lng1, double lat1, double lng2, double lat2) {
        double dLat = Math.toRadians(lat2 - lat1), dLng = Math.toRadians(lng2 - lng1);
        double a = Math.pow(Math.sin(dLat / 2), 2) + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2)) * Math.pow(Math.sin(dLng / 2), 2);
        return 6371 * 2 * Math.asin(Math.sqrt(Math.max(0, Math.min(1, a))));
    }
}
