package com.foodmap;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.foodmap.state.StateStore;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.function.Function;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class StateStoreReliabilityTest {
    private final ObjectMapper mapper = new ObjectMapper();
    private final List<JdbcTemplate> databases = new ArrayList<>();

    @AfterEach
    void closeDatabases() {
        databases.forEach(jdbc -> jdbc.execute("shutdown"));
    }

    @Test
    void failedBusinessMutationLeavesMemoryAndDatabaseUnchanged() throws Exception {
        JdbcTemplate jdbc = database();
        StateStore store = initializedStore(jdbc);
        ObjectNode before = store.snapshot();
        long beforeVersion = version(jdbc);

        assertThrows(IllegalArgumentException.class, () -> store.mutate((Function<ObjectNode, ObjectNode>) state -> {
            find(state, "RESTAURANTS", "r1").put("name", "must not be saved");
            state.withArray("BEHAVIORS").removeAll();
            throw new IllegalArgumentException("invalid business operation");
        }));

        assertEquals(before, store.snapshot());
        assertEquals(before, persisted(jdbc));
        assertEquals(beforeVersion, version(jdbc));
    }

    @Test
    void failedJdbcWriteLeavesMemoryAndDatabaseUnchanged() throws Exception {
        JdbcTemplate jdbc = database();
        StateStore store = initializedStore(jdbc);
        ObjectNode before = store.snapshot();
        long beforeVersion = version(jdbc);
        jdbc.execute("alter table app_state add constraint frozen_version check(version <= " + beforeVersion + ")");

        IllegalStateException failure = assertThrows(IllegalStateException.class,
                () -> store.mutate(state -> {
                    find(state, "RESTAURANTS", "r1").put("name", "rejected by database");
                }));

        assertEquals("保存业务状态失败", failure.getMessage());
        assertNotNull(failure.getCause());
        assertEquals(before, store.snapshot());
        assertEquals(before, persisted(jdbc));
        assertEquals(beforeVersion, version(jdbc));
    }

    @Test
    void missingPersistenceRowDoesNotPublishSuccessfulMemoryChange() throws Exception {
        JdbcTemplate jdbc = database();
        StateStore store = initializedStore(jdbc);
        ObjectNode before = store.snapshot();
        jdbc.update("delete from app_state where id=1");

        assertThrows(IllegalStateException.class, () -> store.mutate(state -> {
            find(state, "RESTAURANTS", "r1").put("name", "unsaved change");
        }));

        assertEquals(before, store.snapshot());
        assertEquals(0, jdbc.queryForObject("select count(*) from app_state", Integer.class));
    }

    @Test
    void readResultsAndMutationResultsCannotChangeCommittedState() throws Exception {
        JdbcTemplate jdbc = database();
        StateStore store = initializedStore(jdbc);
        ObjectNode result = store.mutate(state -> {
            ObjectNode restaurant = find(state, "RESTAURANTS", "r1");
            restaurant.put("name", "saved name");
            return restaurant;
        });
        ObjectNode committed = store.snapshot();

        result.put("name", "changed after callback");
        store.find("RESTAURANTS", "r1").put("name", "changed through find");
        store.findOptional("RESTAURANTS", "r1").orElseThrow().put("name", "changed through optional");
        store.findUserByUsername("user1").put("role", "admin");
        store.array("RESTAURANTS").removeAll();
        store.userState().removeAll();
        store.snapshot().removeAll();
        store.array("UNKNOWN").add("must not create a collection");

        assertEquals(committed, store.snapshot());
        assertEquals(committed, persisted(jdbc));
        assertFalse(store.snapshot().has("UNKNOWN"));
        assertEquals("saved name", initializedStore(jdbc).find("RESTAURANTS", "r1").path("name").asText());
    }

    @Test
    void restartPreservesBusinessEditsAndOnlyRefreshesMappedImages() throws Exception {
        JdbcTemplate jdbc = database();
        StateStore store = initializedStore(jdbc);
        JsonNode catalog = resource("static/assets/food/catalog.json");
        String restaurantId = catalog.path("restaurants").get(0).path("id").asText();
        String dishId = catalog.path("restaurants").get(0).path("dishes").get(0).path("id").asText();
        store.mutate(state -> {
            find(state, "RESTAURANTS", restaurantId)
                    .put("name", "商家修改后的餐厅").put("merchantId", "m1").put("status", "closed")
                    .put("address", "文汇商圈自定义地址").put("district", "binjiang")
                    .put("lng", 121.12345).put("lat", 31.54321).put("avgPrice", 177)
                    .put("createdAt", 1_700_000_000_000L).put("image", "outdated-image.jpg");
            find(state, "DISHES", dishId)
                    .put("name", "商家修改后的菜品").put("restaurantId", "r1").put("status", "off")
                    .put("price", 88).put("desc", "商家维护的介绍").put("image", "outdated-dish.jpg");
            find(state, "GUIDES", "g1").put("title", "用户编辑的攻略").put("coverImage", "outdated-guide.jpg");
        });
        ObjectNode expected = store.snapshot();
        find(expected, "RESTAURANTS", restaurantId).set("image", catalog.path("itemImages").path("restaurants").get(restaurantId));
        find(expected, "DISHES", dishId).set("image", catalog.path("itemImages").path("dishes").get(dishId));
        find(expected, "GUIDES", "g1").set("coverImage", catalog.path("itemImages").path("guides").get("g1"));

        StateStore restarted = initializedStore(jdbc);

        assertEquals(expected, restarted.snapshot());
        assertEquals(expected, persisted(jdbc));
        assertEquals(expected, initializedStore(jdbc).snapshot(), "migration must be idempotent");
    }

    @Test
    void initializationAddsMissingCatalogEntitiesAndFillsOnlyMissingCoordinates() throws Exception {
        JdbcTemplate jdbc = database();
        ObjectNode seed = resource("seed.json");
        JsonNode catalog = resource("static/assets/food/catalog.json");
        JsonNode firstCatalogRestaurant = catalog.path("restaurants").get(0);
        String restaurantId = firstCatalogRestaurant.path("id").asText();
        String dishId = firstCatalogRestaurant.path("dishes").get(0).path("id").asText();
        remove(seed.withArray("RESTAURANTS"), restaurantId);
        remove(seed.withArray("DISHES"), dishId);
        ObjectNode firstDistrict = (ObjectNode) seed.path("DISTRICTS").get(0);
        ObjectNode restaurant = find(seed, "RESTAURANTS", "r1");
        restaurant.put("district", firstDistrict.path("id").asText()).put("lng", 0);
        restaurant.remove("lat");
        ObjectNode addressOnly = find(seed, "RESTAURANTS", "r2");
        addressOnly.put("address", firstDistrict.path("name").asText() + " 88号");
        addressOnly.remove(List.of("district", "lng", "lat"));
        jdbc.update("insert into app_state(id,state,version) values(1,?,0)", mapper.writeValueAsString(seed));

        StateStore store = initializedStore(jdbc);

        assertEquals(firstCatalogRestaurant.path("name"), store.find("RESTAURANTS", restaurantId).path("name"));
        assertEquals(restaurantId, store.find("DISHES", dishId).path("restaurantId").asText());
        assertEquals("on", store.find("DISHES", dishId).path("status").asText());
        assertTrue(store.find("DISHES", dishId).path("image").asText().startsWith("assets/food/"));
        assertEquals(0, store.find("RESTAURANTS", "r1").path("lng").asDouble());
        assertEquals(firstDistrict.path("lat"), store.find("RESTAURANTS", "r1").path("lat"));
        assertEquals(firstDistrict.path("id"), store.find("RESTAURANTS", "r2").path("district"));
        assertEquals(firstDistrict.path("lng"), store.find("RESTAURANTS", "r2").path("lng"));
        assertEquals(firstDistrict.path("lat"), store.find("RESTAURANTS", "r2").path("lat"));
        assertEquals(store.snapshot(), persisted(jdbc));
    }

    private JdbcTemplate database() {
        DriverManagerDataSource dataSource = new DriverManagerDataSource(
                "jdbc:h2:mem:foodmap-reliability-" + UUID.randomUUID() + ";MODE=MySQL;DB_CLOSE_DELAY=-1", "sa", "");
        JdbcTemplate jdbc = new JdbcTemplate(dataSource);
        jdbc.execute("create table app_state(id int primary key, state clob not null, version bigint not null default 0, updated_at timestamp default current_timestamp)");
        databases.add(jdbc);
        return jdbc;
    }

    private StateStore initializedStore(JdbcTemplate jdbc) throws Exception {
        StateStore store = new StateStore(jdbc, mapper);
        store.init();
        return store;
    }

    private ObjectNode resource(String path) throws Exception {
        try (InputStream input = new ClassPathResource(path).getInputStream()) {
            return (ObjectNode) mapper.readTree(input);
        }
    }

    private ObjectNode persisted(JdbcTemplate jdbc) throws Exception {
        return (ObjectNode) mapper.readTree(jdbc.queryForObject("select state from app_state where id=1", String.class));
    }

    private long version(JdbcTemplate jdbc) {
        return jdbc.queryForObject("select version from app_state where id=1", Long.class);
    }

    private ObjectNode find(ObjectNode state, String collection, String id) {
        for (JsonNode item : state.path(collection)) {
            if (id.equals(item.path("id").asText())) return (ObjectNode) item;
        }
        throw new AssertionError("missing item " + id);
    }

    private void remove(ArrayNode items, String id) {
        for (int index = items.size() - 1; index >= 0; index--) {
            if (id.equals(items.get(index).path("id").asText())) items.remove(index);
        }
    }
}
