package com.foodmap;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.foodmap.state.StateStore;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import java.io.InputStream;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;

class StateStoreMigrationTest {
    private static final String CURRENT_TITLE = "本周榜单｜人气餐厅与高分菜品已更新";
    private static final String CURRENT_SUMMARY = "热门、性价比和新锐榜单同步更新，发现更多附近好店。";
    private static final String CURRENT_CONTENT = "本周榜单已更新，打开餐厅列表即可按菜系、商圈、评分和价格筛选，找到适合你的下一站。";

    @Test
    void removesRetiredStateFromMemoryAndPersistence() throws Exception {
        ObjectMapper mapper = new ObjectMapper();
        JdbcTemplate jdbc = legacyDatabase();
        ObjectNode legacy = legacyState(mapper);
        int retainedBehaviorCount = legacy.withArray("BEHAVIORS").size() - 2;

        jdbc.update(
                "insert into app_state(id,state,version,updated_at) values(1,?,0,current_timestamp)",
                mapper.writeValueAsString(legacy)
        );

        StateStore store = new StateStore(jdbc, mapper);
        store.init();

        ObjectNode snapshot = store.snapshot();
        assertMigrated(snapshot, retainedBehaviorCount);

        String persistedJson = jdbc.queryForObject("select state from app_state where id=1", String.class);
        assertNotNull(persistedJson);
        ObjectNode persisted = (ObjectNode) mapper.readTree(persistedJson);
        assertEquals(snapshot, persisted, "persisted state must match the migrated in-memory snapshot");
        assertMigrated(persisted, retainedBehaviorCount);
    }

    private JdbcTemplate legacyDatabase() {
        String name = "foodmap-legacy-" + UUID.randomUUID().toString().replace("-", "");
        DriverManagerDataSource dataSource = new DriverManagerDataSource(
                "jdbc:h2:mem:" + name + ";MODE=MySQL;DB_CLOSE_DELAY=-1", "sa", ""
        );
        JdbcTemplate jdbc = new JdbcTemplate(dataSource);
        jdbc.execute("""
                create table app_state (
                  id int primary key,
                  state clob not null,
                  version bigint not null default 0,
                  updated_at timestamp not null default current_timestamp
                )
                """);
        return jdbc;
    }

    private ObjectNode legacyState(ObjectMapper mapper) throws Exception {
        ObjectNode state;
        try (InputStream input = new ClassPathResource("seed.json").getInputStream()) {
            state = (ObjectNode) mapper.readTree(input);
        }

        state.putArray("PROMOTIONS").addObject()
                .put("id", "p1")
                .put("restaurantId", "r1")
                .put("title", "legacy campaign")
                .put("status", "on");

        ArrayNode behaviors = state.withArray("BEHAVIORS");
        behaviors.addObject()
                .put("userId", "u1")
                .put("itemType", "promotion")
                .put("itemId", "p1")
                .put("action", "view")
                .put("at", 1L);
        behaviors.addObject()
                .put("userId", "u1")
                .put("itemType", "restaurant")
                .put("itemId", "r1")
                .put("action", "claim")
                .put("at", 2L);

        ObjectNode userState = (ObjectNode) state.with("USER_STATE").get("u1");
        userState.putObject("claims").put("p1", 1);
        userState.putObject("couponCodes").putArray("p1").addObject()
                .put("code", "FM-LEGACY")
                .put("status", "unused");
        userState.putArray("usedClaims").add("p1");

        ArrayNode audits = state.putArray("AUDIT_LOGS");
        audits.addObject().put("targetType", "review").put("targetId", "rv1");
        audits.addObject().put("targetType", "promotion").put("targetId", "p1");
        state.with("_seq").put("promotion", 12);

        long now = System.currentTimeMillis();
        state.putArray("ANNOUNCEMENTS").addObject()
                .put("id", "a3")
                .put("type", "promotion")
                .put("title", "限时福利｜精选餐厅优惠券正在放送")
                .put("summary", "满减、折扣和到店赠礼同步开放，数量有限。")
                .put("content", "本周精选餐厅优惠券已开放领取。")
                .put("link", "#/restaurants")
                .put("status", "published")
                .put("pinned", false)
                .put("publishAt", now - 1_000L)
                .put("expireAt", now + 86_400_000L)
                .put("createdAt", now - 2_000L)
                .put("updatedAt", now - 1_000L);
        return state;
    }

    private void assertMigrated(ObjectNode state, int retainedBehaviorCount) {
        assertFalse(state.has("PROMOTIONS"));
        assertFalse(state.path("_seq").has("promotion"));

        JsonNode userState = state.path("USER_STATE").path("u1");
        assertFalse(userState.has("claims"));
        assertFalse(userState.has("couponCodes"));
        assertFalse(userState.has("usedClaims"));

        assertEquals(retainedBehaviorCount, state.path("BEHAVIORS").size());
        for (JsonNode behavior : state.path("BEHAVIORS")) {
            assertFalse("promotion".equals(behavior.path("itemType").asText()));
            assertFalse("claim".equals(behavior.path("action").asText()));
        }

        assertEquals(1, state.path("AUDIT_LOGS").size());
        assertEquals("review", state.path("AUDIT_LOGS").path(0).path("targetType").asText());

        JsonNode announcement = findById(state.path("ANNOUNCEMENTS"), "a3");
        assertEquals("service", announcement.path("type").asText());
        assertEquals(CURRENT_TITLE, announcement.path("title").asText());
        assertEquals(CURRENT_SUMMARY, announcement.path("summary").asText());
        assertEquals(CURRENT_CONTENT, announcement.path("content").asText());
        assertEquals("#/restaurants", announcement.path("link").asText());
    }

    private JsonNode findById(JsonNode items, String id) {
        for (JsonNode item : items) {
            if (id.equals(item.path("id").asText())) return item;
        }
        throw new AssertionError("missing item " + id);
    }
}
