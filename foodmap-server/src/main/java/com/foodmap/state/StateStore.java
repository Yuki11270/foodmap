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
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.io.InputStream;
import java.sql.ResultSet;
import java.util.*;
import java.util.function.Consumer;
import java.util.function.Function;

@Service @DependsOnDatabaseInitialization
public class StateStore {
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    private final TransactionTemplate transactions;
    private ObjectNode state;
    private boolean mutating;

    public StateStore(JdbcTemplate jdbc, ObjectMapper mapper) {
        this.jdbc = jdbc;
        this.mapper = mapper;
        DataSourceTransactionManager manager = new DataSourceTransactionManager(Objects.requireNonNull(jdbc.getDataSource()));
        manager.setRollbackOnCommitFailure(true);
        this.transactions = new TransactionTemplate(manager);
    }

    @PostConstruct
    public synchronized void init() throws Exception {
        assertTransactionOwner();
        List<String> rows = jdbc.query("select state from app_state where id=1", (ResultSet rs, int n) -> rs.getString(1));
        ObjectNode previous = state;
        try {
            if (rows.isEmpty()) {
                try (InputStream in = new ClassPathResource("seed.json").getInputStream()) {
                    state = (ObjectNode) mapper.readTree(in);
                }
            } else state = (ObjectNode) mapper.readTree(rows.get(0));
            migrateDemoUsernames();
            migrateDemoLabels();
            migrateFoodCatalog();
            migrateRestaurantLocations();
            migrateAnnouncements();
            removeRetiredState();
            removeSeedPasswords();
            transactions.executeWithoutResult(status -> {
                if (rows.isEmpty()) persistInsert(state);
                else persist(state);
            });
        } catch (Exception e) {
            state = previous;
            throw e;
        }
    }

    private void migrateDemoUsernames() {
        Map<String, String> names = Map.of("u1", "user1", "u4", "user2", "u7", "user3", "u10", "user4");
        for (JsonNode user : mutableArray("USERS")) {
            String username = names.get(user.path("id").asText());
            if (username != null && user instanceof ObjectNode o) o.put("username", username);
        }
    }

    private void migrateDemoLabels() {
        findMutable("RESTAURANTS", "r14").ifPresent(restaurant -> {
            if ("待审核的新餐厅".equals(restaurant.path("name").asText())) restaurant.put("name", "江南粤味馆");
        });
    }

    private void migrateRestaurantLocations() {
        for (JsonNode restaurant : mutableArray("RESTAURANTS")) {
            if (!(restaurant instanceof ObjectNode r)) continue;
            ObjectNode district = findMutable("DISTRICTS", r.path("district").asText()).orElse(null);
            if (district == null) {
                district = districtFromAddress(r.path("address").asText(""));
                if (district != null) r.put("district", district.path("id").asText());
            }
            if (district == null) continue;
            if (!validCoordinate(r.path("lng"), 180) && validCoordinate(district.path("lng"), 180)) {
                r.set("lng", district.get("lng"));
            }
            if (!validCoordinate(r.path("lat"), 90) && validCoordinate(district.path("lat"), 90)) {
                r.set("lat", district.get("lat"));
            }
        }
    }

    private boolean validCoordinate(JsonNode value, double limit) {
        return value.isNumber() && Double.isFinite(value.asDouble()) && Math.abs(value.asDouble()) <= limit;
    }

    private ObjectNode districtFromAddress(String address) {
        String compact = address == null ? "" : address.replaceAll("\\s+", "");
        if (compact.isBlank()) return null;
        for (JsonNode n : mutableArray("DISTRICTS")) {
            ObjectNode district = (ObjectNode) n;
            String name = district.path("name").asText();
            String shortName = name.endsWith("商圈") ? name.substring(0, name.length() - 2) : name;
            if ((!name.isBlank() && compact.contains(name)) || (!shortName.isBlank() && compact.contains(shortName))) return district;
        }
        return null;
    }

    private void migrateFoodCatalog() throws Exception {
        ObjectNode catalog;
        try (InputStream in = new ClassPathResource("static/assets/food/catalog.json").getInputStream()) {
            catalog = (ObjectNode) mapper.readTree(in);
        }

        Map<String, String> categoryImages = new HashMap<>();
        catalog.with("categoryImages").fields().forEachRemaining(e -> categoryImages.put(e.getKey(), e.getValue().asText()));
        Map<String, String> restaurantImages = imageMap(catalog.with("itemImages").with("restaurants"));
        Map<String, String> dishImages = imageMap(catalog.with("itemImages").with("dishes"));
        Map<String, String> guideImages = imageMap(catalog.with("itemImages").with("guides"));

        for (JsonNode restaurant : mutableArray("RESTAURANTS")) {
            if (restaurant instanceof ObjectNode r) applyItemImage(r, restaurantImages, categoryImages);
        }

        for (JsonNode entry : catalog.withArray("restaurants")) {
            ObjectNode source = (ObjectNode) entry;
            ObjectNode restaurant = findMutable("RESTAURANTS", source.path("id").asText()).orElse(null);
            if (restaurant == null) {
                restaurant = source.deepCopy();
                restaurant.remove("dishes");
                if (!restaurant.has("merchantId")) restaurant.putNull("merchantId");
                if (!restaurant.has("createdAt")) {
                    restaurant.put("createdAt", 1785000000000L - restaurant.path("id").asText().hashCode() * 1000L);
                }
                applyItemImage(restaurant, restaurantImages, categoryImages);
                mutableArray("RESTAURANTS").add(restaurant);
            }

            for (JsonNode entryDish : source.withArray("dishes")) {
                if (findMutable("DISHES", entryDish.path("id").asText()).isPresent()) continue;
                ObjectNode dish = ((ObjectNode) entryDish).deepCopy();
                dish.put("restaurantId", restaurant.path("id").asText());
                if (!dish.has("status")) dish.put("status", "on");
                if (!dish.has("hue")) dish.put("hue", restaurant.path("hue").asInt());
                dish.put("image", dishImages.getOrDefault(dish.path("id").asText(), restaurant.path("image").asText()));
                mutableArray("DISHES").add(dish);
            }
        }

        for (JsonNode dish : mutableArray("DISHES")) {
            if (!(dish instanceof ObjectNode d)) continue;
            if (uploadedImage(d, "image")) continue;
            String image = dishImages.get(d.path("id").asText());
            if (image != null) d.put("image", image);
            else findMutable("RESTAURANTS", d.path("restaurantId").asText()).ifPresent(r -> {
                String categoryImage = categoryImages.get(r.path("category").asText());
                if (categoryImage != null) d.put("image", categoryImage);
            });
        }

        for (JsonNode guide : mutableArray("GUIDES")) {
            if (!(guide instanceof ObjectNode g)) continue;
            if (uploadedImage(g, "coverImage")) continue;
            String guideImage = guideImages.get(g.path("id").asText());
            if (guideImage != null) g.put("coverImage", guideImage);
            else if (!g.path("restaurantIds").isEmpty()) findMutable("RESTAURANTS", g.path("restaurantIds").get(0).asText())
                    .ifPresent(r -> g.put("coverImage", r.path("image").asText()));
        }
    }

    private void removeRetiredState() {
        state.remove("PROMOTIONS");

        Set<String> itemTypes = Set.of("restaurant", "dish", "guide", "review");
        Set<String> actions = Set.of("view", "search_click", "like", "favorite", "checkin", "review", "rating", "dislike");
        removeArrayEntries("BEHAVIORS", item ->
                !itemTypes.contains(item.path("itemType").asText())
                        || !actions.contains(item.path("action").asText()));

        state.with("USER_STATE").fields().forEachRemaining(entry -> {
            if (entry.getValue() instanceof ObjectNode userState) {
                userState.remove("claims");
                userState.remove("couponCodes");
                userState.remove("usedClaims");
            }
        });

        Set<String> auditTypes = Set.of("review", "guide", "restaurant", "dish", "merchant");
        removeArrayEntries("AUDIT_LOGS", item ->
                !auditTypes.contains(item.path("targetType").asText()));
        state.with("_seq").remove("promotion");

        Set<String> announcementTypes = Set.of("new_store", "new_product", "event", "service");
        for (JsonNode item : state.withArray("ANNOUNCEMENTS")) {
            if (!(item instanceof ObjectNode announcement)) continue;
            boolean shippedLegacyAnnouncement = "a3".equals(announcement.path("id").asText())
                    && (!announcementTypes.contains(announcement.path("type").asText())
                    || announcement.path("title").asText().contains("优惠券"));
            if (shippedLegacyAnnouncement) {
                announcement.put("type", "service")
                        .put("title", "本周榜单｜人气餐厅与高分菜品已更新")
                        .put("summary", "热门、性价比和新锐榜单同步更新，发现更多附近好店。")
                        .put("content", "本周榜单已更新，打开餐厅列表即可按菜系、商圈、评分和价格筛选，找到适合你的下一站。")
                        .put("link", "#/restaurants");
            } else if (!announcementTypes.contains(announcement.path("type").asText())) {
                announcement.put("type", "event");
            }
            String link = announcement.path("link").asText("");
            if (link.matches("(?i)#/(?:merchant/)?promotions?(?:[/?#].*)?")) {
                announcement.put("link", "#/announcements");
            }
        }
    }

    private void removeArrayEntries(String collection, java.util.function.Predicate<JsonNode> retired) {
        ArrayNode items = state.withArray(collection);
        for (int i = items.size() - 1; i >= 0; i--) {
            if (retired.test(items.get(i))) items.remove(i);
        }
    }

    private void migrateAnnouncements() {
        if (state.has("ANNOUNCEMENTS")) return;
        long now = System.currentTimeMillis();
        ArrayNode announcements = state.putArray("ANNOUNCEMENTS");
        addAnnouncement(announcements, "a1", "new_store", "新店开张｜江南粤味馆入驻 FoodMap",
                "地道广府风味来到大学城，开业期间到店打卡可领取限定小食。",
                "江南粤味馆现已正式入驻 FoodMap。主打现点现蒸的广式点心与每日慢煲老火汤，开业首周到店完成打卡，即有机会领取限定小食。",
                "#/restaurants/r14", true, now - 12 * 3600000L, now + 20 * 86400000L);
        addAnnouncement(announcements, "a2", "new_product", "本周上新｜蜀香老火锅推出夏日冰粉",
                "红糖醪糟冰粉清凉上线，搭配红锅更解辣。",
                "蜀香老火锅夏日新品红糖醪糟冰粉现已上线。手工冰粉搭配红糖、醪糟与花生碎，适合在麻辣红锅之后清爽解辣。",
                "#/restaurants/r2", false, now - 36 * 3600000L, now + 14 * 86400000L);
        addAnnouncement(announcements, "a3", "service", "本周榜单｜人气餐厅与高分菜品已更新",
                "热门、性价比和新锐榜单同步更新，发现更多附近好店。",
                "本周榜单已更新，打开餐厅列表即可按菜系、商圈、评分和价格筛选，找到适合你的下一站。",
                "#/restaurants", false, now - 3 * 86400000L, now + 10 * 86400000L);
        addAnnouncement(announcements, "a4", "event", "城市寻味季｜完成 3 次探店打卡点亮勋章",
                "发现城市好味道，记录你的真实到店体验。",
                "城市寻味季正式开启。活动期间在不同餐厅完成 3 次真实探店打卡，即可点亮个人主页限定勋章。",
                "#/restaurants", false, now - 5 * 86400000L, now + 25 * 86400000L);
        ObjectNode draft = announcements.addObject();
        draft.put("id", "a5").put("type", "service").put("title", "服务通知｜点评图片上传功能维护")
                .put("summary", "维护期间文字点评和评分功能不受影响。")
                .put("content", "点评图片上传功能计划于本周四 02:00 至 04:00 维护，期间文字点评、评分和收藏功能可正常使用。")
                .put("link", "").put("status", "draft").put("pinned", false)
                .putNull("publishAt").putNull("expireAt").put("createdAt", now).put("updatedAt", now);
    }

    private void addAnnouncement(ArrayNode target, String id, String type, String title, String summary,
                                 String content, String link, boolean pinned, long publishAt, long expireAt) {
        ObjectNode item = target.addObject();
        item.put("id", id).put("type", type).put("title", title).put("summary", summary).put("content", content)
                .put("link", link).put("status", "published").put("pinned", pinned)
                .put("publishAt", publishAt).put("expireAt", expireAt).put("createdAt", publishAt).put("updatedAt", publishAt);
    }

    private Map<String, String> imageMap(ObjectNode images) {
        Map<String, String> result = new HashMap<>();
        images.fields().forEachRemaining(e -> result.put(e.getKey(), e.getValue().asText()));
        return result;
    }

    private void applyItemImage(ObjectNode restaurant, Map<String, String> itemImages,
                                Map<String, String> categoryImages) {
        if (uploadedImage(restaurant, "image")) return;
        String image = itemImages.getOrDefault(
                restaurant.path("id").asText(),
                categoryImages.get(restaurant.path("category").asText())
        );
        if (image != null) restaurant.put("image", image);
    }

    private boolean uploadedImage(ObjectNode item, String field) {
        return item.path(field).asText("").startsWith("/api/uploads/");
    }

    private ArrayNode mutableArray(String name) {
        return state.withArray(name);
    }

    private Optional<ObjectNode> findMutable(String collection, String id) {
        for (JsonNode item : mutableArray(collection)) {
            if (id.equals(item.path("id").asText())) return Optional.of((ObjectNode) item);
        }
        return Optional.empty();
    }

    private void removeSeedPasswords() {
        // Password hashes are held separately from the public snapshot by AuthService.
        for (JsonNode user : mutableArray("USERS")) if (user instanceof ObjectNode o) o.remove("password");
    }

    public synchronized ObjectNode snapshot() { return state.deepCopy(); }
    public synchronized ArrayNode array(String name) {
        JsonNode items = state.path(name);
        return items.isArray() ? ((ArrayNode) items).deepCopy() : mapper.createArrayNode();
    }
    public synchronized ObjectNode userState() {
        JsonNode users = state.path("USER_STATE");
        return users.isObject() ? ((ObjectNode) users).deepCopy() : mapper.createObjectNode();
    }

    public synchronized ObjectNode find(String collection, String id) {
        return findOptional(collection, id).orElseThrow(() -> new BusinessException(404, "对象不存在"));
    }

    public synchronized Optional<ObjectNode> findOptional(String collection, String id) {
        for (JsonNode n : state.path(collection)) {
            if (id.equals(n.path("id").asText())) return Optional.of(((ObjectNode) n).deepCopy());
        }
        return Optional.empty();
    }

    public synchronized ObjectNode findUserByUsername(String username) {
        for (JsonNode n : state.path("USERS")) {
            if (username.equalsIgnoreCase(n.path("username").asText())) return ((ObjectNode) n).deepCopy();
        }
        throw new BusinessException(401, "用户名或密码错误");
    }

    public synchronized <T> T mutate(Function<ObjectNode, T> fn) {
        assertTransactionOwner();
        mutating = true;
        try {
            Commit<T> committed = transactions.execute(status -> {
                ObjectNode candidate = state.deepCopy();
                T result = fn.apply(candidate);
                if (status.isRollbackOnly()) throw new IllegalStateException("业务事务已标记回滚");
                // JDBC writes performed by the callback use this same datasource transaction.
                ObjectNode detached = candidate.deepCopy();
                persist(detached);
                return new Commit<>(detached, result);
            });
            // TransactionTemplate returns only after commit; the monitor stays held throughout.
            state = Objects.requireNonNull(committed).state();
            return committed.result();
        } finally { mutating = false; }
    }

    private record Commit<T>(ObjectNode state, T result) {}

    private void assertTransactionOwner() {
        if (mutating || TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("StateStore 必须拥有事务边界，不能嵌套 mutate 或外层事务");
        }
    }

    public synchronized void mutate(Consumer<ObjectNode> fn) { mutate(s -> { fn.accept(s); return null; }); }

    private void persistInsert(ObjectNode value) {
        try { jdbc.update("insert into app_state(id,state,version,updated_at) values(1,?,0,current_timestamp)", mapper.writeValueAsString(value)); }
        catch (Exception e) { throw new IllegalStateException("初始化业务状态失败", e); }
    }
    private void persist(ObjectNode value) {
        try {
            int updated = jdbc.update("update app_state set state=?,version=version+1,updated_at=current_timestamp where id=1", mapper.writeValueAsString(value));
            if (updated != 1) throw new IllegalStateException("业务状态记录不存在");
        }
        catch (Exception e) { throw new IllegalStateException("保存业务状态失败", e); }
    }

    public ObjectMapper mapper() { return mapper; }
}
