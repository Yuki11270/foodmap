package com.foodmap.domain;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.foodmap.api.BusinessException;
import com.foodmap.state.StateStore;
import org.springframework.stereotype.Service;

import java.util.*;

@Service
public class DomainService {
    private static final List<String> PROFILE_FIELDS = List.of("cityId", "districts", "priceMin", "priceMax", "cuisines", "tastes", "avoids");
    private static final List<String> REVIEW_FIELDS = List.of("restaurantId", "dishId", "rating", "content", "perCapita", "partySize", "mealTime", "images", "imageUrls");
    private static final List<String> GUIDE_FIELDS = List.of("title", "content", "coverEmoji", "coverImage", "imageUrls", "hue", "tags", "restaurantIds");
    private static final List<String> RESTAURANT_FIELDS = List.of("name", "category", "district", "address", "avgPrice", "phone", "hours", "tags", "hue", "image");
    private static final List<String> DISH_FIELDS = List.of("name", "price", "desc", "tags", "hue", "image");
    private final StateStore store;
    private final MediaService media;

    public DomainService(StateStore store, MediaService media) { this.store = store; this.media = media; }
    public ObjectNode me(String uid) { return store.find("USERS", uid).deepCopy(); }

    public ObjectNode updateProfile(String uid, ObjectNode body) {
        return store.mutate(state -> {
            ObjectNode user = find(state, "USERS", uid);
            if (body.has("nickname")) requiredText(body, "nickname", 1, 80);
            if (body.has("avatar")) media.validateAvatar(state, uid, body.get("avatar"), user);
            if (body.has("gender") && !Set.of("unknown", "male", "female", "secret").contains(body.path("gender").asText())) throw invalid("性别选项无效");
            if (body.has("profile")) {
                if (!body.path("profile").isObject()) throw invalid("偏好必须是对象");
                ObjectNode profile = user.path("profile").isObject() ? ((ObjectNode) user.get("profile")).deepCopy() : store.mapper().createObjectNode();
                copyFields(profile, (ObjectNode) body.get("profile"), PROFILE_FIELDS);
                validateProfile(profile);
                user.set("profile", profile);
            }
            copyFields(user, body, List.of("nickname", "avatar", "gender"));
            return user.deepCopy();
        });
    }

    public void behavior(String uid, ObjectNode body) {
        String itemType = body.path("itemType").asText(), action = body.path("action").asText();
        if (!Set.of("restaurant", "dish", "guide", "review").contains(itemType)) throw invalid("行为类型无效");
        if (!Set.of("view", "search_click", "like", "favorite", "checkin", "review", "rating", "dislike").contains(action)) throw invalid("行为动作无效");
        if ("rating".equals(action)) number(body, "rating", 1, 5, true);
        store.mutate(state -> {
            find(state, collection(itemType), body.path("itemId").asText());
            ObjectNode event = state.withArray("BEHAVIORS").addObject();
            event.put("userId", uid).put("itemType", itemType).put("itemId", body.path("itemId").asText()).put("action", action).put("at", System.currentTimeMillis());
            if (body.hasNonNull("rating")) event.set("rating", body.get("rating"));
        });
    }

    public boolean favorite(String uid, String type, String id, boolean add) {
        if (!Set.of("restaurant", "dish", "guide").contains(type)) throw invalid("收藏类型无效");
        return store.mutate(state -> {
            // Removal remains possible after a previously saved item is taken down.
            if (add) VisibilityService.requirePublic(state, collection(type), id);
            return toggleState(state, uid, "favorites", type, id, add);
        });
    }

    public boolean like(String uid, String type, String id, boolean add) {
        if (!Set.of("review", "guide").contains(type)) throw invalid("点赞类型无效");
        return store.mutate(state -> {
            ObjectNode item = add ? VisibilityService.requirePublic(state, collection(type), id) : find(state, collection(type), id);
            boolean changed = toggleState(state, uid, "likes", type, id, add);
            if (changed) item.put("likeCount", Math.max(0, item.path("likeCount").asInt() + (add ? 1 : -1)));
            return changed;
        });
    }

    private boolean toggleState(ObjectNode state, String uid, String group, String type, String id, boolean add) {
        ArrayNode values = state.with("USER_STATE").with(uid).with(group).withArray(type);
        int position = index(values, id);
        if (add && position < 0) { values.add(id); return true; }
        if (!add && position >= 0) { values.remove(position); return true; }
        return false;
    }

    public boolean checkin(String uid, String rid) {
        return store.mutate(state -> {
            VisibilityService.requirePublic(state, "RESTAURANTS", rid);
            ArrayNode checkins = state.with("USER_STATE").with(uid).withArray("checkins");
            if (index(checkins, rid) >= 0) return false;
            checkins.add(rid);
            return true;
        });
    }

    public ObjectNode publish(String uid, String collection, String prefix, ObjectNode body) {
        return store.mutate(state -> {
            ObjectNode item = store.mapper().createObjectNode();
            if ("REVIEWS".equals(collection)) {
                copyFields(item, body, REVIEW_FIELDS);
                media.validateImages(state, uid, item, null);
                validateReview(state, item);
                if (!item.has("images")) item.put("images", 0);
                item.putNull("reply");
            } else if ("GUIDES".equals(collection)) {
                copyFields(item, body, GUIDE_FIELDS);
                media.validateImages(state, uid, item, null);
                if (!item.hasNonNull("coverImage") && !item.path("imageUrls").isEmpty()) item.set("coverImage", item.path("imageUrls").get(0));
                validateGuide(state, item);
                if (!item.has("tags")) item.putArray("tags");
                if (!item.has("restaurantIds")) item.putArray("restaurantIds");
                if (!item.has("coverEmoji")) item.put("coverEmoji", "📝");
                if (!item.has("hue")) item.put("hue", 200);
                item.put("viewCount", 0);
            } else throw invalid("发布类型无效");
            item.put("id", newId(prefix)).put("userId", uid).put("createdAt", System.currentTimeMillis()).put("auditStatus", "pending").put("likeCount", 0);
            state.withArray(collection).insert(0, item);
            return item.deepCopy();
        });
    }

    public ObjectNode updateReview(String uid, String id, ObjectNode body) {
        return store.mutate(state -> {
            ObjectNode review = find(state, "REVIEWS", id);
            if (!uid.equals(review.path("userId").asText())) throw new BusinessException(403, "只能修改自己的点评");
            ObjectNode updated = review.deepCopy();
            copyFields(updated, body, List.of("rating", "content", "perCapita", "partySize", "mealTime", "dishId", "imageUrls"));
            media.validateImages(state, uid, updated, review);
            validateReview(state, updated);
            updated.put("auditStatus", "pending");
            review.setAll(updated);
            return review.deepCopy();
        });
    }

    public void deleteReview(String uid, String id) {
        store.mutate(state -> {
            ObjectNode review = find(state, "REVIEWS", id);
            if (!uid.equals(review.path("userId").asText())) throw new BusinessException(403, "只能删除自己的点评");
            ArrayNode reviews = state.withArray("REVIEWS");
            for (int i = 0; i < reviews.size(); i++) if (id.equals(reviews.get(i).path("id").asText())) { reviews.remove(i); break; }
            for (JsonNode entry : state.path("USER_STATE")) {
                if (entry.path("likes").path("review") instanceof ArrayNode likes) {
                    int position = index(likes, id);
                    if (position >= 0) likes.remove(position);
                }
            }
        });
    }

    public ObjectNode merchantApply(String uid, ObjectNode body) {
        return store.mutate(state -> {
            ObjectNode user = find(state, "USERS", uid);
            if (!"user".equals(user.path("role").asText())) throw invalid("当前账号无需重复申请入驻");
            for (JsonNode application : state.path("MERCHANT_APPS")) {
                if (uid.equals(application.path("userId").asText()) && "pending".equals(application.path("status").asText())) throw invalid("已有待审核的入驻申请");
            }
            requiredText(body, "name", 1, 100);
            requiredText(body, "phone", 1, 40);
            requiredText(body, "license", 1, 200);
            find(state, "CATEGORIES", body.path("category").asText());
            ObjectNode application = store.mapper().createObjectNode();
            copyFields(application, body, List.of("name", "phone", "category", "license"));
            application.put("id", newId("ma")).put("userId", uid).put("status", "pending").put("createdAt", System.currentTimeMillis());
            state.withArray("MERCHANT_APPS").add(application);
            return application.deepCopy();
        });
    }

    public void feedback(String uid, String type, String id) {
        if (!Set.of("restaurant", "dish").contains(type)) throw invalid("推荐反馈类型无效");
        store.mutate(state -> {
            VisibilityService.requirePublic(state, collection(type), id);
            ArrayNode dislikes = state.with("USER_STATE").with(uid).withArray("dislikes");
            for (JsonNode item : dislikes) if (type.equals(item.path("type").asText()) && id.equals(item.path("id").asText())) return;
            dislikes.addObject().put("type", type).put("id", id).put("at", System.currentTimeMillis());
            toggleState(state, uid, "favorites", type, id, false);
        });
    }

    public ObjectNode merchantSave(String uid, String collection, String prefix, String id, ObjectNode body) {
        return store.mutate(state -> {
            boolean restaurant = "RESTAURANTS".equals(collection);
            if (!restaurant && !"DISHES".equals(collection)) throw invalid("经营内容类型无效");
            String merchantId = merchantId(state, uid);
            ObjectNode item;
            if (id == null) {
                item = store.mapper().createObjectNode();
                item.put("id", newId(prefix)).put("createdAt", System.currentTimeMillis());
                if (restaurant) item.put("merchantId", merchantId).putNull("baseRating");
                else {
                    ObjectNode parent = find(state, "RESTAURANTS", body.path("restaurantId").asText());
                    assertOwner(state, parent, merchantId, "RESTAURANTS");
                    item.put("restaurantId", parent.path("id").asText()).put("rating", 0).put("recommend", 50);
                }
            } else {
                item = find(state, collection, id);
                assertOwner(state, item, merchantId, collection);
                for (String field : List.of("id", "merchantId", "restaurantId")) {
                    if (body.has(field) && !Objects.equals(body.get(field), item.get(field))) throw invalid("不能修改内容标识或归属");
                }
            }
            ObjectNode previous = id == null ? null : item.deepCopy();
            copyFields(item, body, restaurant ? RESTAURANT_FIELDS : DISH_FIELDS);
            media.validateImages(state, uid, item, previous);
            requiredText(item, "name", 1, 120);
            number(item, restaurant ? "avgPrice" : "price", 0, 1_000_000, false);
            if (item.has("tags")) stringArray(item, "tags"); else item.putArray("tags");
            if (!item.has("hue")) item.put("hue", 200);
            if (restaurant) {
                find(state, "CATEGORIES", item.path("category").asText());
                find(state, "DISTRICTS", item.path("district").asText());
                normalizeRestaurantLocation(state, item);
            }
            item.put("status", "pending");
            if (id == null) state.withArray(collection).add(item);
            return item.deepCopy();
        });
    }

    public void merchantDelete(String uid, String collection, String id) {
        store.mutate(state -> {
            ObjectNode item = find(state, collection, id);
            assertOwner(state, item, merchantId(state, uid), collection);
            item.put("status", "RESTAURANTS".equals(collection) ? "closed" : "off");
        });
    }

    public ObjectNode reply(String uid, String reviewId, String content) {
        if (content == null || content.isBlank() || content.length() > 1000) throw invalid("回复需 1～1000 字");
        return store.mutate(state -> {
            String merchantId = merchantId(state, uid);
            ObjectNode review = find(state, "REVIEWS", reviewId);
            assertOwner(state, find(state, "RESTAURANTS", review.path("restaurantId").asText()), merchantId, "RESTAURANTS");
            if (!"approved".equals(review.path("auditStatus").asText())) throw invalid("只能回复已公开的点评");
            review.putObject("reply").put("merchantId", merchantId).put("content", content.trim()).put("at", System.currentTimeMillis());
            return review.deepCopy();
        });
    }

    public void audit(String uid, String type, String id, boolean approve, String reason) {
        store.mutate(state -> {
            String collection = Map.of("review", "REVIEWS", "guide", "GUIDES", "restaurant", "RESTAURANTS", "dish", "DISHES", "merchant", "MERCHANT_APPS").get(type);
            if (collection == null) throw invalid("未知审核类型");
            ObjectNode item = find(state, collection, id);
            if ("merchant".equals(type) && !"pending".equals(item.path("status").asText())) throw invalid("该入驻申请已审核");
            String status = approve ? ("restaurant".equals(type) ? "open" : "dish".equals(type) ? "on" : "approved") : "rejected";
            if ("review".equals(type) || "guide".equals(type)) item.put("auditStatus", status); else item.put("status", status);
            if ("merchant".equals(type) && approve) {
                ObjectNode user = find(state, "USERS", item.path("userId").asText());
                if (!"user".equals(user.path("role").asText())) throw invalid("该账号已有经营或管理角色");
                String merchantId = newId("mk");
                user.put("role", "merchant").put("merchantId", merchantId);
                state.withArray("MERCHANTS").addObject().put("id", merchantId).put("userId", user.path("id").asText()).put("name", item.path("name").asText()).put("auditStatus", "approved");
            }
            state.withArray("AUDIT_LOGS").insertObject(0).put("targetType", type).put("targetId", id).put("auditorId", uid).put("result", approve ? "approved" : "rejected").put("reason", reason).put("at", System.currentTimeMillis());
        });
    }

    public void tags(String type, String value, boolean add) {
        store.mutate(state -> {
            if (!state.path("TAGS").path(type).isArray() || value == null || value.isBlank()) throw invalid("标签类型或内容无效");
            ArrayNode values = state.with("TAGS").withArray(type);
            int position = index(values, value);
            if (add && position < 0) values.add(value);
            if (!add && position >= 0) values.remove(position);
        });
    }

    public ObjectNode saveAnnouncement(String id,ObjectNode body){return store.mutate(s->{validateAnnouncement(body);long now=System.currentTimeMillis();ObjectNode x;if(id==null){x=body.deepCopy();x.put("id",newId("a")).put("createdAt",now);s.withArray("ANNOUNCEMENTS").insert(0,x);}else{x=find(s,"ANNOUNCEMENTS",id);long createdAt=x.path("createdAt").asLong(now);x.setAll(body);x.put("id",id).put("createdAt",createdAt);}x.put("status",body.path("status").asText("draft")).put("updatedAt",now);if("published".equals(x.path("status").asText())&&!x.hasNonNull("publishAt"))x.put("publishAt",now);return x.deepCopy();});}
    public ObjectNode announcementStatus(String id,String status){if(!Set.of("draft","published","archived").contains(status))throw invalid("公告状态无效");return store.mutate(s->{ObjectNode x=find(s,"ANNOUNCEMENTS",id);x.put("status",status).put("updatedAt",System.currentTimeMillis());if("published".equals(status))x.put("publishAt",System.currentTimeMillis());return x.deepCopy();});}
    public void archiveAnnouncement(String id){announcementStatus(id,"archived");}
    private void validateAnnouncement(ObjectNode body){if(!Set.of("new_store","new_product","event","service").contains(body.path("type").asText()))throw invalid("公告类型无效");for(String field:List.of("title","summary","content"))if(body.path(field).asText().isBlank())throw invalid("请完整填写公告内容");String link=body.path("link").asText("");if(!link.isBlank()&&!link.startsWith("#/"))throw invalid("公告只能跳转到站内地址");String status=body.path("status").asText("draft");if(!Set.of("draft","published").contains(status))throw invalid("公告状态无效");}

    private void validateProfile(ObjectNode profile) {
        for (String field : List.of("districts", "cuisines", "tastes", "avoids")) if (profile.has(field)) stringArray(profile, field);
        if (profile.has("cityId")) number(profile, "cityId", 1, Integer.MAX_VALUE, true);
        if (profile.has("priceMin")) number(profile, "priceMin", 0, 1_000_000, false);
        if (profile.has("priceMax")) number(profile, "priceMax", 0, 1_000_000, false);
        if (profile.path("priceMin").asDouble(0) > profile.path("priceMax").asDouble(1_000_000)) throw invalid("预算下限不能大于上限");
    }

    private void validateReview(ObjectNode state, ObjectNode review) {
        String restaurantId = review.path("restaurantId").asText();
        VisibilityService.requirePublic(state, "RESTAURANTS", restaurantId);
        requiredText(review, "content", 10, 1000);
        number(review, "rating", 1, 5, true);
        if (review.hasNonNull("dishId") && !review.path("dishId").asText().isBlank()) {
            ObjectNode dish = VisibilityService.requirePublic(state, "DISHES", review.path("dishId").asText());
            if (!restaurantId.equals(dish.path("restaurantId").asText())) throw invalid("菜品不属于所选餐厅");
        }
        if (review.hasNonNull("perCapita")) number(review, "perCapita", 0, 1_000_000, false);
        if (review.hasNonNull("partySize")) number(review, "partySize", 1, 10000, true);
        if (review.hasNonNull("images")) number(review, "images", 0, 9, true);
        if (review.hasNonNull("mealTime") && !review.path("mealTime").isTextual()) throw invalid("用餐时段无效");
    }

    private void validateGuide(ObjectNode state, ObjectNode guide) {
        requiredText(guide, "title", 4, 200);
        requiredText(guide, "content", 30, 20000);
        if (guide.has("tags")) stringArray(guide, "tags");
        if (guide.has("restaurantIds")) {
            stringArray(guide, "restaurantIds");
            for (JsonNode id : guide.path("restaurantIds")) VisibilityService.requirePublic(state, "RESTAURANTS", id.asText());
        }
    }

    private String merchantId(ObjectNode state, String uid) {
        ObjectNode user = find(state, "USERS", uid);
        String id = user.path("merchantId").asText("");
        if (!"merchant".equals(user.path("role").asText()) || id.isBlank()) throw new BusinessException(403, "仅入驻商家可维护经营内容");
        return id;
    }
    private void assertOwner(ObjectNode state, ObjectNode item, String merchantId, String collection) {
        ObjectNode restaurant = "RESTAURANTS".equals(collection) ? item : find(state, "RESTAURANTS", item.path("restaurantId").asText());
        if (merchantId.isBlank() || !merchantId.equals(restaurant.path("merchantId").asText())) throw new BusinessException(403, "不能修改其他商家的内容");
    }
    private void copyFields(ObjectNode target, ObjectNode source, List<String> fields) {
        for (String field : fields) if (source.has(field)) target.set(field, source.get(field).deepCopy());
    }
    private void requiredText(ObjectNode body, String field, int min, int max) {
        JsonNode value = body.path(field);
        if (!value.isTextual() || value.asText().trim().length() < min || value.asText().trim().length() > max) throw invalid(field + "需 " + min + "～" + max + " 字");
    }
    private void stringArray(ObjectNode body, String field) {
        JsonNode value = body.path(field);
        if (!value.isArray() || value.size() > 100) throw invalid(field + "必须是字符串数组");
        for (JsonNode entry : value) if (!entry.isTextual() || entry.asText().isBlank() || entry.asText().length() > 200) throw invalid(field + "包含无效选项");
    }
    private void number(ObjectNode body, String field, double min, double max, boolean integer) {
        JsonNode value = body.path(field);
        if (!value.isNumber() || (integer && !value.isIntegralNumber()) || !Double.isFinite(value.asDouble()) || value.asDouble() < min || value.asDouble() > max) throw invalid(field + "数值无效");
    }
    private String collection(String type) {
        String collection = Map.of("restaurant", "RESTAURANTS", "dish", "DISHES", "guide", "GUIDES", "review", "REVIEWS").get(type);
        if (collection == null) throw invalid("内容类型无效");
        return collection;
    }
    private String newId(String prefix) { return prefix + UUID.randomUUID().toString().replace("-", ""); }
    private BusinessException invalid(String message) { return new BusinessException(400, message); }
    private void normalizeRestaurantLocation(ObjectNode s,ObjectNode x){ObjectNode matched=null;String address=x.path("address").asText("");String compact=address.replaceAll("\\s+","");for(JsonNode n:s.withArray("DISTRICTS")){ObjectNode d=(ObjectNode)n;String name=d.path("name").asText();String shortName=name.endsWith("商圈")?name.substring(0,name.length()-2):name;if(compact.contains(name)||compact.contains(shortName)){matched=d;break;}}if(matched==null){String district=x.path("district").asText();for(JsonNode n:s.withArray("DISTRICTS"))if(district.equals(n.path("id").asText())){matched=(ObjectNode)n;break;}}if(matched!=null){x.put("district",matched.path("id").asText());x.put("lng",matched.path("lng").asDouble());x.put("lat",matched.path("lat").asDouble());}}
    private ObjectNode find(ObjectNode s,String c,String id){for(JsonNode n:s.withArray(c))if(id.equals(n.path("id").asText()))return(ObjectNode)n;throw new BusinessException(404,"对象不存在");}
    private int index(ArrayNode a,String id){for(int i=0;i<a.size();i++)if(id.equals(a.get(i).asText()))return i;return -1;}
}
