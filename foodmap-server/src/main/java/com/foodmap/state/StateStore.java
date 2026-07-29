package com.foodmap.state;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.foodmap.api.BusinessException;
import jakarta.annotation.PostConstruct;
import org.springframework.core.io.ClassPathResource;
import org.springframework.boot.sql.init.dependency.DependsOnDatabaseInitialization;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.InputStream;
import java.sql.ResultSet;
import java.util.*;
import java.util.function.Consumer;
import java.util.function.Function;

@Service @DependsOnDatabaseInitialization
public class StateStore {
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    private ObjectNode state;

    public StateStore(JdbcTemplate jdbc, ObjectMapper mapper) { this.jdbc = jdbc; this.mapper = mapper; }

    @PostConstruct
    public synchronized void init() throws Exception {
        List<String> rows = jdbc.query("select state from app_state where id=1", (ResultSet rs, int n) -> rs.getString(1));
        if (rows.isEmpty()) {
            try (InputStream in = new ClassPathResource("seed.json").getInputStream()) {
                state = (ObjectNode) mapper.readTree(in);
            }
            persistInsert();
        } else state = (ObjectNode) mapper.readTree(rows.get(0));
        migrateDemoUsernames();
        migrateDemoLabels();
        migrateRestaurantLocations();
        hashSeedPasswords();
    }

    private void migrateDemoUsernames() {
        Map<String, String> names = Map.of("u1", "user1", "u4", "user2", "u7", "user3", "u10", "user4");
        for (JsonNode user : array("USERS")) {
            String username = names.get(user.path("id").asText());
            if (username != null && user instanceof ObjectNode o) o.put("username", username);
        }
    }

    private void migrateDemoLabels() {
        findOptional("RESTAURANTS", "r14").ifPresent(restaurant -> {
            if ("待审核的新餐厅".equals(restaurant.path("name").asText())) restaurant.put("name", "江南粤味馆");
        });
    }

    private void migrateRestaurantLocations() {
        for (JsonNode restaurant : array("RESTAURANTS")) {
            if (!(restaurant instanceof ObjectNode r)) continue;
            ObjectNode district = districtFromAddress(r.path("address").asText(""));
            if (district == null) continue;
            r.put("district", district.path("id").asText());
            r.put("lng", district.path("lng").asDouble());
            r.put("lat", district.path("lat").asDouble());
        }
    }

    private ObjectNode districtFromAddress(String address) {
        String compact = address == null ? "" : address.replaceAll("\\s+", "");
        if (compact.isBlank()) return null;
        for (JsonNode n : array("DISTRICTS")) {
            ObjectNode district = (ObjectNode) n;
            String name = district.path("name").asText();
            String shortName = name.endsWith("商圈") ? name.substring(0, name.length() - 2) : name;
            if (compact.contains(name) || compact.contains(shortName)) return district;
        }
        return null;
    }

    private void hashSeedPasswords() {
        // Password hashes are held separately from the public snapshot by AuthService.
        for (JsonNode user : array("USERS")) if (user instanceof ObjectNode o) o.remove("password");
        persist();
    }

    public synchronized ObjectNode snapshot() { return state.deepCopy(); }
    public synchronized ArrayNode array(String name) { return (ArrayNode) state.withArray(name); }
    public synchronized ObjectNode userState() { return state.with("USER_STATE"); }

    public synchronized ObjectNode find(String collection, String id) {
        for (JsonNode n : array(collection)) if (id.equals(n.path("id").asText())) return (ObjectNode) n;
        throw new BusinessException(404, "对象不存在");
    }

    public synchronized Optional<ObjectNode> findOptional(String collection, String id) {
        for (JsonNode n : array(collection)) if (id.equals(n.path("id").asText())) return Optional.of((ObjectNode) n);
        return Optional.empty();
    }

    public synchronized ObjectNode findUserByUsername(String username) {
        for (JsonNode n : array("USERS")) if (username.equalsIgnoreCase(n.path("username").asText())) return (ObjectNode) n;
        throw new BusinessException(401, "用户名或密码错误");
    }

    @Transactional
    public synchronized <T> T mutate(Function<ObjectNode, T> fn) {
        T result = fn.apply(state);
        persist();
        return result;
    }

    @Transactional
    public synchronized void mutate(Consumer<ObjectNode> fn) { mutate(s -> { fn.accept(s); return null; }); }

    private void persistInsert() throws Exception {
        jdbc.update("insert into app_state(id,state,version,updated_at) values(1,?,0,current_timestamp)", mapper.writeValueAsString(state));
    }
    private void persist() {
        try { jdbc.update("update app_state set state=?,version=version+1,updated_at=current_timestamp where id=1", mapper.writeValueAsString(state)); }
        catch (Exception e) { throw new IllegalStateException("保存业务状态失败", e); }
    }

    public ObjectMapper mapper() { return mapper; }
}
