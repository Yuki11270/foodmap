package com.foodmap.api;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.foodmap.state.StateStore;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController @RequestMapping("/api/recommendations")
public class RecommendationController {
    private final StateStore s;public RecommendationController(StateStore s){this.s=s;}
    @GetMapping("/{type:restaurants|dishes}") ApiResponse<?> recommend(@PathVariable String type,Authentication auth,@RequestParam(defaultValue="10") int limit){
        String coll=type.equals("restaurants")?"RESTAURANTS":"DISHES";String uid=auth==null?null:auth.getName();ObjectNode user=uid==null?null:s.find("USERS",uid);Map<String,Double> prefs=preferences(uid,type.equals("restaurants")?"restaurant":"dish");List<Map<String,Object>> scored=new ArrayList<>();
        for(JsonNode n:s.array(coll)){if(type.equals("restaurants")&&!"open".equals(n.path("status").asText()))continue;if(type.equals("dishes")&&!"on".equals(n.path("status").asText()))continue;double profile=profile(user,n,type);double popularity=(type.equals("restaurants")?n.path("baseRating").asDouble(3.5):n.path("rating").asDouble(3.5))/5.0;double behavior=prefs.getOrDefault(n.path("id").asText(),0d);double score=Math.min(1,.55*sigmoid(behavior)+.25*profile+.20*popularity);String reason=profile>.45?"符合你选择的口味与价格偏好":behavior>0?"与你近期喜欢的内容相似":"你所在城市本周热门";scored.add(Map.of("item",n,"recommendScore",Math.round(score*100)/100d,"reason",reason));}
        scored.sort((a,b)->Double.compare((double)b.get("recommendScore"),(double)a.get("recommendScore")));List<Map<String,Object>> items=scored.stream().limit(Math.max(1,Math.min(limit,50))).toList();String strategy=uid==null?"hot":prefs.size()<3?"cold_start":"personalized";return ApiResponse.ok(Map.of("items",items,"modelVersion","hybrid-cf-v1","strategy",strategy));
    }
    private Map<String,Double> preferences(String uid,String itemType){Map<String,Double>m=new HashMap<>();if(uid==null)return m;long now=System.currentTimeMillis();for(JsonNode b:s.array("BEHAVIORS")){if(!uid.equals(b.path("userId").asText())||!itemType.equals(b.path("itemType").asText()))continue;double w=switch(b.path("action").asText()){case"view"->1;case"like"->2;case"favorite","claim"->3;case"checkin","review"->4;case"dislike"->-4;case"rating"->(b.path("rating").asDouble()-3)*2;default->0;};double decay=Math.exp(-((now-b.path("at").asLong(now))/86400000d)/30);m.merge(b.path("itemId").asText(),w*decay,Double::sum);}return m;}
    private double profile(ObjectNode u,JsonNode item,String type){if(u==null)return 0;JsonNode p=u.path("profile"),rest=item;if(type.equals("dishes"))rest=s.find("RESTAURANTS",item.path("restaurantId").asText());double score=0;for(JsonNode c:p.path("cuisines"))if(c.asText().equals(rest.path("category").asText()))score+=.5;for(JsonNode t:p.path("tastes"))if(item.path("tags").toString().contains(t.asText()))score+=.3/Math.max(1,p.path("tastes").size());int price=rest.path("avgPrice").asInt();if(price>=p.path("priceMin").asInt()&&price<=p.path("priceMax").asInt(99999))score+=.2;return Math.min(1,score);}
    private double sigmoid(double x){return 1/(1+Math.exp(-x));}
}
