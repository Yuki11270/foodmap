package com.foodmap.api;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.foodmap.state.StateStore;
import org.springframework.stereotype.Service;

import java.util.*;

@Service
public class RecommendationService {
    private static final String MODEL = "hybrid-user-item-cf-v2";
    private final StateStore store;
    public RecommendationService(StateStore store) { this.store = store; }

    public ObjectNode home(String userId, int restaurantLimit, int dishLimit) {
        ObjectNode state = store.snapshot();
        List<ObjectNode> restaurants = candidates(state, restaurants(state), userId, false), dishes = candidates(state, dishes(state), userId, true);
        Map<String, Double> interests = interests(state, userId);
        Evidence evidence = evidence(state, userId);
        String strategy = userId == null ? "hot" : interests.isEmpty() ? "cold_start" : "personalized";
        restaurants.sort((a,b) -> Double.compare(score(state, b, interests, userId, false), score(state, a, interests, userId, false)));
        dishes.sort((a,b) -> Double.compare(score(state, b, interests, userId, true), score(state, a, interests, userId, true)));
        ObjectNode out = store.mapper().createObjectNode();
        out.put("strategy", strategy).put("modelVersion", MODEL).put("coldStart", "cold_start".equals(strategy));
        out.set("restaurants", "hot".equals(strategy) ? raw(restaurants, restaurantLimit) : ranked(state, restaurants, restaurantLimit, strategy, evidence, false));
        out.set("dishes", "hot".equals(strategy) ? raw(dishes, dishLimit) : ranked(state, dishes, dishLimit, strategy, evidence, true));
        ArrayNode forYou = out.putArray("forYou"), trending = out.putArray("trending");
        int count = Math.min(restaurantLimit, restaurants.size());
        for (int i=0;i<count;i++) (userId != null && i < Math.max(1,count/2) ? forYou : trending).add(entry(restaurants.get(i), reason(state, strategy, i, restaurants.get(i), false, evidence)));
        out.putObject("meta").put("generatedAt",System.currentTimeMillis()).put("restaurantCount",restaurants.size()).put("dishCount",dishes.size());
        return out;
    }

    public ObjectNode recommend(String type, String userId, int limit) {
        ObjectNode state=store.snapshot(); Map<String,Double> interests=interests(state,userId);
        String strategy=userId==null?"hot":interests.isEmpty()?"cold_start":"personalized";
        List<ObjectNode> items=candidates(state, "dishes".equals(type)?dishes(state):restaurants(state), userId, "dishes".equals(type));
        boolean dish="dishes".equals(type);
        items.sort((a,b)->Double.compare(score(state,b,interests,userId,dish),score(state,a,interests,userId,dish)));
        ObjectNode out=store.mapper().createObjectNode(); out.put("strategy",strategy).put("modelVersion",MODEL); out.set(type,ranked(state,items,limit,strategy,evidence(state,userId),dish));
        ArrayNode legacy=out.putArray("items"); for(int i=0;i<Math.min(limit,items.size());i++) legacy.add(items.get(i));
        return out;
    }

    private record Reason(String text, String kind) {}
    private record Evidence(Set<String> favorites, Set<String> ratings, Set<String> checkins, Set<String> profile) {}

    private ArrayNode ranked(ObjectNode state,List<ObjectNode> items,int limit,String strategy,Evidence evidence,boolean dish){ArrayNode out=store.mapper().createArrayNode();for(int i=0;i<Math.min(limit,items.size());i++)out.add(entry(items.get(i),reason(state,strategy,i,items.get(i),dish,evidence)));return out;}
    private ArrayNode raw(List<ObjectNode> items,int limit){ArrayNode out=store.mapper().createArrayNode();for(int i=0;i<Math.min(limit,items.size());i++)out.add(items.get(i));return out;}
    private ObjectNode entry(ObjectNode item,Reason reason){ObjectNode out=store.mapper().createObjectNode();out.set("item",item.deepCopy());out.putObject("reason").put("text",reason.text()).put("kind",reason.kind());return out;}

    private Reason reason(ObjectNode state,String strategy,int rank,ObjectNode item,boolean dish,Evidence evidence){
        if("hot".equals(strategy))return rank<2?new Reason("本周热门","r-hot"):new Reason("当前人气推荐","r-hot");
        String category=item.path("category").asText(),name=categoryName(state,category);
        if(evidence.favorites().contains(category)&&(!evidence.profile().contains(category)||rank==0))return new Reason("与你收藏的"+name+"属于相似口味","r-cf");
        if(evidence.checkins().contains(category))return new Reason("根据你的"+name+"打卡偏好推荐","r-near");
        if(evidence.ratings().contains(category))return new Reason("你曾给"+name+"相关餐厅打过高分","r-profile");
        if(evidence.profile().contains(category))return new Reason("符合你设置的"+name+"口味偏好","r-profile");
        if(dish&&item.path("recommend").asInt()>=80)return new Reason("推荐度 "+item.path("recommend").asInt()+"%，是店内热门菜","r-hot");
        double rating=dish?item.path("rating").asDouble():effectiveRating(state,item);
        if(rating>0)return new Reason("评分 "+String.format(Locale.ROOT,"%.1f",rating)+"，近期口碑不错","r-hot");
        if(evidence.profile().contains(category))return new Reason("符合你设置的"+name+"口味偏好","r-profile");
        return new Reason("当前人气推荐","r-hot");
    }

    private Evidence evidence(ObjectNode state,String uid){
        Set<String> favorites=new HashSet<>(),ratings=new HashSet<>(),checkins=new HashSet<>(),profile=new HashSet<>();
        if(uid==null)return new Evidence(favorites,ratings,checkins,profile);
        for(JsonNode u:state.withArray("USERS"))if(uid.equals(u.path("id").asText()))for(JsonNode c:u.path("profile").path("cuisines"))profile.add(c.asText());
        JsonNode userState=state.path("USER_STATE").path(uid);
        for(String type:List.of("restaurant","dish"))for(JsonNode id:userState.path("favorites").path(type))category(state,type,id.asText()).ifPresent(favorites::add);
        for(JsonNode review:state.withArray("REVIEWS"))if(uid.equals(review.path("userId").asText())&&review.path("rating").asDouble()>=4)category(state,"restaurant",review.path("restaurantId").asText()).ifPresent(ratings::add);
        for(JsonNode b:state.withArray("BEHAVIORS")){
            if(!uid.equals(b.path("userId").asText()))continue;
            String action=b.path("action").asText();
            if("rating".equals(action)&&b.path("rating").asDouble()>=4)category(state,b.path("itemType").asText(),b.path("itemId").asText()).ifPresent(ratings::add);
            if("checkin".equals(action))category(state,b.path("itemType").asText(),b.path("itemId").asText()).ifPresent(checkins::add);
        }
        return new Evidence(favorites,ratings,checkins,profile);
    }

    private String categoryName(ObjectNode state,String id){for(JsonNode c:state.withArray("CATEGORIES"))if(id.equals(c.path("id").asText()))return c.path("name").asText(id);return id;}

    private List<ObjectNode> restaurants(ObjectNode state){List<ObjectNode> out=new ArrayList<>();for(JsonNode n:state.withArray("RESTAURANTS"))if("open".equals(n.path("status").asText()))out.add(((ObjectNode)n).deepCopy());return out;}
    private List<ObjectNode> dishes(ObjectNode state){
        Map<String,String> categories=new HashMap<>();
        for(ObjectNode r:restaurants(state))categories.put(r.path("id").asText(),r.path("category").asText());
        List<ObjectNode> out=new ArrayList<>();
        for(JsonNode n:state.withArray("DISHES")){
            String restaurantId=n.path("restaurantId").asText();
            if(!"on".equals(n.path("status").asText())||!categories.containsKey(restaurantId))continue;
            ObjectNode dish=((ObjectNode)n).deepCopy();
            dish.put("category",categories.get(restaurantId));
            out.add(dish);
        }
        return out;
    }
    private double effectiveRating(ObjectNode state,ObjectNode restaurant){
        double sum=0,count=0;
        if(restaurant.hasNonNull("baseRating")){sum=restaurant.path("baseRating").asDouble()*8;count=8;}
        String restaurantId=restaurant.path("id").asText();
        for(JsonNode review:state.withArray("REVIEWS")){
            if(restaurantId.equals(review.path("restaurantId").asText())&&"approved".equals(review.path("auditStatus").asText())){
                sum+=review.path("rating").asDouble();count++;
            }
        }
        return count==0?0:Math.round(sum/count*10)/10d;
    }
    private List<ObjectNode> candidates(ObjectNode state,List<ObjectNode> items,String uid,boolean dish){
        if(uid==null)return items;
        Set<String> excludedItems=new HashSet<>(), excludedRestaurants=new HashSet<>();
        JsonNode userState=state.path("USER_STATE").path(uid);
        String type=dish?"dish":"restaurant";
        for(JsonNode id:userState.path("favorites").path(type))excludedItems.add(id.asText());
        for(JsonNode id:userState.path("checkins"))excludedRestaurants.add(id.asText());
        for(JsonNode feedback:userState.path("dislikes")){
            if(type.equals(feedback.path("type").asText()))excludedItems.add(feedback.path("id").asText());
        }
        for(JsonNode behavior:state.withArray("BEHAVIORS")){
            if(uid.equals(behavior.path("userId").asText())&&"dislike".equals(behavior.path("action").asText())&&type.equals(behavior.path("itemType").asText()))excludedItems.add(behavior.path("itemId").asText());
        }
        List<ObjectNode> out=new ArrayList<>();
        for(ObjectNode item:items){
            String restaurantId=dish?item.path("restaurantId").asText():item.path("id").asText();
            if(excludedItems.contains(item.path("id").asText())||excludedRestaurants.contains(restaurantId)||violatesAvoids(state,uid,item,dish))continue;
            out.add(item);
        }
        return out;
    }
    private double score(ObjectNode state,ObjectNode item,Map<String,Double> interests,String uid,boolean dish){
        String category=item.path("category").asText();
        double affinity=interests.getOrDefault(category,0d);
        double quality=dish?item.path("recommend").asDouble()/20d+item.path("rating").asDouble()/10d:effectiveRating(state,item)+(item.path("featured").asBoolean()?1d:0d);
        return quality+affinity+profileFit(state,uid,item,dish)+freshness(item.path("createdAt").asLong());
    }
    private double freshness(long at){return at<=0?0:Math.max(0,1-(System.currentTimeMillis()-at)/2.592e9);}
    private Map<String,Double> interests(ObjectNode state,String uid){
        Map<String,Double> out=new HashMap<>();if(uid==null)return out;
        for(JsonNode u:state.withArray("USERS"))if(uid.equals(u.path("id").asText()))for(JsonNode c:u.path("profile").path("cuisines"))out.merge(c.asText(),50d,Double::sum);
        JsonNode userState=state.path("USER_STATE").path(uid);
        Map<String,Double> favorites=new HashMap<>(),checkins=new HashMap<>(),behaviors=new HashMap<>();
        for(String type:List.of("restaurant","dish"))for(JsonNode id:userState.path("favorites").path(type))category(state,type,id.asText()).ifPresent(c->favorites.merge(c,10d,Double::sum));
        favorites.forEach((c,w)->out.merge(c,Math.min(20d,w),Double::sum));
        for(JsonNode id:userState.path("checkins"))category(state,"restaurant",id.asText()).ifPresent(c->checkins.merge(c,8d,Double::sum));
        checkins.forEach((c,w)->out.merge(c,Math.min(16d,w),Double::sum));
        for(JsonNode b:state.withArray("BEHAVIORS")){
            if(!uid.equals(b.path("userId").asText()))continue;
            String action=b.path("action").asText();
            if("favorite".equals(action)||"checkin".equals(action))continue;
            double w=switch(action){case"rating"->(b.path("rating").asDouble(3)-3)*4;case"review"->3;case"claim"->4;case"view"->2;case"search_click"->2;case"like"->1;case"dislike"->-12;default->0;};
            if(w!=0)category(state,b.path("itemType").asText(),b.path("itemId").asText()).ifPresent(c->behaviors.merge(c,w,Double::sum));
        }
        behaviors.forEach((c,w)->out.merge(c,Math.max(-20d,Math.min(20d,w)),Double::sum));
        return out;
    }
    private double profileFit(ObjectNode state,String uid,ObjectNode item,boolean dish){
        ObjectNode user=user(state,uid);if(user==null)return 0d;
        JsonNode profile=user.path("profile");ObjectNode restaurant=dish?restaurant(state,item.path("restaurantId").asText()):item;
        if(restaurant==null)return 0d;
        double score=0d;
        Set<String> tags=new HashSet<>();for(JsonNode tag:item.path("tags"))tags.add(tag.asText());for(JsonNode tag:restaurant.path("tags"))tags.add(tag.asText());
        for(JsonNode taste:profile.path("tastes"))if(tags.contains(taste.asText()))score+=3d;
        double price=restaurant.path("avgPrice").asDouble();double min=profile.path("priceMin").asDouble(0);double max=profile.path("priceMax").asDouble(Double.MAX_VALUE);
        if(price>=min&&price<=max)score+=3d;else if(price>max)score-=Math.min(4d,(price-max)/30d);
        for(JsonNode district:profile.path("districts"))if(district.asText().equals(restaurant.path("district").asText())){score+=3d;break;}
        return score;
    }
    private boolean violatesAvoids(ObjectNode state,String uid,ObjectNode item,boolean dish){
        ObjectNode user=user(state,uid);if(user==null)return false;
        JsonNode avoids=user.path("profile").path("avoids");if(!avoids.isArray()||avoids.isEmpty())return false;
        ObjectNode restaurant=dish?restaurant(state,item.path("restaurantId").asText()):item;
        String text=(item.path("name").asText()+" "+item.path("tags").toString()+" "+(restaurant==null?"":restaurant.path("name").asText()+" "+restaurant.path("tags").toString()));
        for(JsonNode avoid:avoids){String value=avoid.asText();if(("海鲜过敏".equals(value)&&text.matches(".*(海鲜|虾|刺身|蟹|贝).*"))||("花生过敏".equals(value)&&text.contains("花生")))return true;}
        return false;
    }
    private Optional<String> category(ObjectNode state,String type,String id){
        if("restaurant".equals(type)){ObjectNode restaurant=restaurant(state,id);return restaurant==null||restaurant.path("category").asText().isBlank()?Optional.empty():Optional.of(restaurant.path("category").asText());}
        if("dish".equals(type)){for(JsonNode dish:state.withArray("DISHES"))if(id.equals(dish.path("id").asText()))return category(state,"restaurant",dish.path("restaurantId").asText());}
        return Optional.empty();
    }
    private ObjectNode user(ObjectNode state,String uid){if(uid==null)return null;for(JsonNode node:state.withArray("USERS"))if(uid.equals(node.path("id").asText()))return(ObjectNode)node;return null;}
    private ObjectNode restaurant(ObjectNode state,String id){for(JsonNode node:state.withArray("RESTAURANTS"))if(id.equals(node.path("id").asText()))return(ObjectNode)node;return null;}
}
