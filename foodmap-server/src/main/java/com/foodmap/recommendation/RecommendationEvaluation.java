package com.foodmap.recommendation;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.*;
import static com.foodmap.recommendation.CollaborativeEngine.*;

/** Offline executable. Reads a seed JSON only, never opens the application database. */
public final class RecommendationEvaluation {
    private static final int K = 10;
    public record Split(long cutoff, List<Event> train, List<Event> test, int targetTrainCount) {}
    public static Split temporalSplit(List<Event> events) {
        List<Event> sorted = events.stream().filter(e -> e.at() > 0).sorted(Comparator.comparingLong(Event::at).thenComparing(Event::userId).thenComparing(Event::key).thenComparing(Event::action)).toList();
        if (sorted.size() < 2) throw new IllegalArgumentException("At least two dated events are required");
        int target = Math.max(1, (int) Math.floor(sorted.size() * .8));
        long cutoff = sorted.get(Math.min(target - 1, sorted.size() - 2)).at();
        // A timestamp is never split across train/test; all events at the boundary stay in train.
        return new Split(cutoff, sorted.stream().filter(e -> e.at() <= cutoff).toList(), sorted.stream().filter(e -> e.at() > cutoff).toList(), target);
    }
    public static boolean positive(Event e) {
        return Set.of("favorite", "checkin", "like", "review").contains(e.action()) || ("rating".equals(e.action()) && e.rating() >= 4);
    }
    public static Map<String, Object> evaluate(ObjectNode state, String seedHash) {
        List<Event> all = RecommendationData.events(state); Split split = temporalSplit(all);
        Dataset source = RecommendationData.from(state, false, split.cutoff());
        Dataset train = new Dataset(source.items(), source.profiles(), source.trainingUsers(), split.train(), Map.of());
        Model model = train(train, split.cutoff(), Config.defaults());
        Set<String> universe = new TreeSet<>(); model.items().forEach(i -> universe.add(i.key()));
        Map<String, Object> report = new LinkedHashMap<>();
        report.put("modelVersion", VERSION); report.put("seedSha256", seedHash);
        report.put("protocol", "global-temporal-80/20-full-candidate-unseen-v1"); report.put("k", K);
        report.put("cutoffEpochMillis", split.cutoff()); report.put("cutoffUtc", Instant.ofEpochMilli(split.cutoff()).toString());
        report.put("rawEventCount", all.size()); report.put("targetTrainCount", split.targetTrainCount());
        report.put("rawTrainCount", split.train().size()); report.put("rawTestCount", split.test().size());
        report.put("acceptedTrainingEventCount", model.trainingEvents().size());
        report.put("excludedTrainingEventCount", split.train().size() - model.trainingEvents().size());
        report.put("activeOrdinaryUsers", train.trainingUsers().size()); report.put("candidateCatalogCount", universe.size());
        int usersWithoutCreatedAt = 0;
        for (var user : state.path("USERS")) if (!user.hasNonNull("createdAt")) usersWithoutCreatedAt++;
        report.put("usersWithoutCreationTimestamp", usersWithoutCreatedAt);
        report.put("config", Config.defaults());
        report.put("assumptions", List.of("Synthetic demonstration data; not evidence of real-user effectiveness.",
            "Profiles and current public catalog status/tags are treated as fixed pre-observation metadata; no historical metadata snapshots exist.",
            "Users with known creation time after cutoff are excluded; users missing creation time are assumed to pre-exist the observation window.",
            "Only items created by cutoff are candidates; unknown creation time inherits restaurant creation time (or zero).",
            "USER_STATE, REVIEWS, baseRating, rating, recommend, viewCount and final popularity fields are not used as training/ranking features.",
            "No future events update the model during testing; all four methods share the same full eligible candidate sets.",
            "Parameters are fixed before evaluation; no test-set tuning, sampled negatives or claims of statistical significance."));
        List<Map<String, Object>> rows = new ArrayList<>();
        for (String type : List.of("restaurant", "dish")) {
            Map<String, Set<String>> eligible = new TreeMap<>(), truth = new TreeMap<>();
            Set<String> typeUniverse = new TreeSet<>(); model.items().stream().filter(i -> i.type().equals(type)).forEach(i -> typeUniverse.add(i.key()));
            train.trainingUsers().stream().sorted().forEach(uid -> {
                Set<String> ids = new TreeSet<>(); model.candidates(uid, type, true).forEach(i -> ids.add(i.key())); eligible.put(uid, ids);
            });
            int rawPositives = 0, invalidUser = 0, unavailable = 0, seen = 0, constraints = 0, duplicates = 0;
            Set<String> usersWithRawPositives = new TreeSet<>();
            for (Event event : split.test()) {
                if (!type.equals(event.type()) || !positive(event)) continue;
                rawPositives++; usersWithRawPositives.add(event.userId());
                if (!train.trainingUsers().contains(event.userId())) { invalidUser++; continue; }
                if (!typeUniverse.contains(event.key())) { unavailable++; continue; }
                if (model.seen(event.userId()).contains(event.key())) { seen++; continue; }
                if (!eligible.get(event.userId()).contains(event.key())) { constraints++; continue; }
                if (!truth.computeIfAbsent(event.userId(), u -> new TreeSet<>()).add(event.key())) duplicates++;
            }
            Set<String> unionEligible = new TreeSet<>(); truth.keySet().forEach(uid -> unionEligible.addAll(eligible.get(uid)));
            int positivePairs = truth.values().stream().mapToInt(Set::size).sum();
            for (Method method : Method.values()) {
                double precision = 0, recall = 0, hitRate = 0, ndcg = 0, diversity = 0; int shortLists = 0;
                Set<String> recommended = new TreeSet<>();
                for (var entry : truth.entrySet()) {
                    List<Scored> ranked = model.rank(entry.getKey(), type, K, method, true);
                    if (ranked.size() < K) shortLists++;
                    int hits = 0; double dcg = 0, ideal = 0;
                    for (int i = 0; i < ranked.size(); i++) {
                        String key = ranked.get(i).item().key(); recommended.add(key);
                        if (entry.getValue().contains(key)) { hits++; dcg += 1 / log2(i + 2); }
                    }
                    for (int i = 0; i < Math.min(K, entry.getValue().size()); i++) ideal += 1 / log2(i + 2);
                    precision += hits / (double) K; recall += hits / (double) entry.getValue().size();
                    hitRate += hits > 0 ? 1 : 0; ndcg += ideal > 0 ? dcg / ideal : 0;
                    int different = 0, pairs = 0;
                    for (int a = 0; a < ranked.size(); a++) for (int b = a + 1; b < ranked.size(); b++) { pairs++; if (!ranked.get(a).item().category().equals(ranked.get(b).item().category())) different++; }
                    diversity += pairs > 0 ? different / (double) pairs : 0;
                }
                int n = truth.size();
                Map<String, Object> row = new LinkedHashMap<>();
                row.put("itemType", type); row.put("method", method.name().toLowerCase(Locale.ROOT));
                row.put("eligibleUsers", n); row.put("usersWithRawTestPositives", usersWithRawPositives.size());
                row.put("usersExcludedNoEligibleTruth", usersWithRawPositives.size() - n);
                row.put("rawTestPositiveEvents", rawPositives); row.put("uniqueEligibleTestPairs", positivePairs);
                row.put("excludedInvalidUser", invalidUser); row.put("excludedUnavailableAtCutoff", unavailable);
                row.put("excludedAlreadySeen", seen); row.put("excludedAvoidOrNegative", constraints); row.put("duplicateEligibleTestEvents", duplicates);
                row.put("eligibleCatalogUnion", unionEligible.size()); row.put("catalogAtCutoff", typeUniverse.size()); row.put("shortLists", shortLists);
                row.put("precisionAt10", mean(precision, n)); row.put("recallAt10", mean(recall, n)); row.put("hitRateAt10", mean(hitRate, n));
                row.put("ndcgAt10", mean(ndcg, n)); row.put("coverage", mean(recommended.size(), unionEligible.size()));
                row.put("intraListCategoryDiversity", mean(diversity, n)); rows.add(row);
            }
        }
        report.put("results", rows); return report;
    }
    private static double mean(double total, int n) { return n == 0 ? 0 : total / n; }
    private static double log2(double value) { return Math.log(value) / Math.log(2); }
    @SuppressWarnings("unchecked")
    public static void main(String[] args) throws Exception {
        if (args.length != 2) throw new IllegalArgumentException("Usage: RecommendationEvaluation <seed.json> <report-directory>");
        byte[] bytes = Files.readAllBytes(Path.of(args[0])); ObjectMapper mapper = new ObjectMapper();
        String hash = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        Map<String, Object> report = evaluate((ObjectNode) mapper.readTree(bytes), hash);
        Path directory = Path.of(args[1]); Files.createDirectories(directory);
        Files.writeString(directory.resolve("metrics.json"), mapper.writerWithDefaultPrettyPrinter()
                .writeValueAsString(report).replace("\r\n", "\n"), StandardCharsets.UTF_8);
        List<Map<String, Object>> rows = (List<Map<String, Object>>) report.get("results");
        List<String> headers = new ArrayList<>(rows.get(0).keySet());
        StringBuilder csv = new StringBuilder(String.join(",", headers)).append('\n');
        for (Map<String, Object> row : rows) csv.append(String.join(",", headers.stream().map(k -> row.get(k).toString()).toList())).append('\n');
        Files.writeString(directory.resolve("metrics.csv"), csv, StandardCharsets.UTF_8);
        StringBuilder md = new StringBuilder("# FoodMap 合成种子数据离线评估\n\n");
        md.append("该结果检验实现与复现流程，不能证明真实用户推荐效果。参数固定、未基于测试集调优。\n\n")
            .append("- 模型：`").append(VERSION).append("`\n- 种子 SHA-256：`").append(hash).append("`\n")
            .append("- 全局截止时间（UTC）：`").append(report.get("cutoffUtc")).append("`\n")
            .append("- 原始事件：").append(report.get("rawEventCount")).append("；训练/测试：").append(report.get("rawTrainCount")).append('/').append(report.get("rawTestCount")).append("\n")
            .append("- 合法训练事件：").append(report.get("acceptedTrainingEventCount")).append("；排除：").append(report.get("excludedTrainingEventCount")).append("\n\n")
            .append("| 类型 | 方法 | 可评估用户 | P@10 | R@10 | Hit@10 | NDCG@10 | Coverage | 类别多样性 |\n|---|---|---:|---:|---:|---:|---:|---:|---:|\n");
        for (Map<String, Object> row : rows) md.append(String.format(Locale.ROOT, "| %s | %s | %s | %.4f | %.4f | %.4f | %.4f | %.4f | %.4f |\n", row.get("itemType"), row.get("method"), row.get("eligibleUsers"), row.get("precisionAt10"), row.get("recallAt10"), row.get("hitRateAt10"), row.get("ndcgAt10"), row.get("coverage"), row.get("intraListCategoryDiversity")));
        md.append("\n完整排除数量、候选分母及配置见 [metrics.json](metrics.json)；方法、假设和局限见 [README](../README.md)。\n");
        Files.writeString(directory.resolve("RESULTS.md"), md, StandardCharsets.UTF_8);
        System.out.println(md);
    }
}
