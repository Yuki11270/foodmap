package com.foodmap.api;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.foodmap.state.StateStore;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController @RequestMapping("/api")
public class PublicController {
    private final StateStore store; public PublicController(StateStore store){this.store=store;}
    @GetMapping("/public/bootstrap") ApiResponse<ObjectNode> bootstrap(){return ApiResponse.ok(store.snapshot());}
    @GetMapping("/restaurants") ApiResponse<?> restaurants(@RequestParam(defaultValue="") String keyword,@RequestParam(defaultValue="") String category,@RequestParam(defaultValue="") String district,@RequestParam(defaultValue="0") int minPrice,@RequestParam(defaultValue="99999") int maxPrice){
        List<JsonNode> out=new ArrayList<>();for(JsonNode r:store.array("RESTAURANTS"))if("open".equals(r.path("status").asText())&&(keyword.isBlank()||r.path("name").asText().contains(keyword))&&(category.isBlank()||category.equals(r.path("category").asText()))&&(district.isBlank()||district.equals(r.path("district").asText()))&&r.path("avgPrice").asInt()>=minPrice&&r.path("avgPrice").asInt()<=maxPrice)out.add(r);return ApiResponse.ok(Map.of("items",out,"total",out.size()));
    }
    @GetMapping("/restaurants/{id}") ApiResponse<?> restaurant(@PathVariable String id){return ApiResponse.ok(store.find("RESTAURANTS",id));}
    @GetMapping("/restaurants/{id}/dishes") ApiResponse<?> dishesOf(@PathVariable String id){List<JsonNode>x=new ArrayList<>();for(JsonNode d:store.array("DISHES"))if(id.equals(d.path("restaurantId").asText())&&"on".equals(d.path("status").asText()))x.add(d);return ApiResponse.ok(x);}
    @GetMapping("/dishes/{id}") ApiResponse<?> dish(@PathVariable String id){return ApiResponse.ok(store.find("DISHES",id));}
    @GetMapping("/guides") ApiResponse<?> guides(){return ApiResponse.ok(approved("GUIDES","auditStatus"));}
    @GetMapping("/guides/{id}") ApiResponse<?> guide(@PathVariable String id){ObjectNode g=store.find("GUIDES",id);if(!"approved".equals(g.path("auditStatus").asText()))throw new BusinessException(404,"攻略不存在");return ApiResponse.ok(g);}
    @GetMapping("/promotions") ApiResponse<?> promotions(){return ApiResponse.ok(store.array("PROMOTIONS"));}
    @GetMapping("/announcements") ApiResponse<?> announcements(){long now=System.currentTimeMillis();List<JsonNode> out=new ArrayList<>();for(JsonNode a:store.array("ANNOUNCEMENTS"))if("published".equals(a.path("status").asText())&&(!a.hasNonNull("publishAt")||a.path("publishAt").asLong()<=now)&&(!a.hasNonNull("expireAt")||a.path("expireAt").asLong()>now))out.add(a);out.sort(Comparator.<JsonNode,Boolean>comparing(x->x.path("pinned").asBoolean()).reversed().thenComparing(Comparator.comparingLong((JsonNode x)->x.path("publishAt").asLong()).reversed()));return ApiResponse.ok(out);}
    @GetMapping("/search") ApiResponse<?> search(@RequestParam String q){String k=q.toLowerCase();Map<String,List<JsonNode>> out=new LinkedHashMap<>();out.put("restaurants",matching("RESTAURANTS",k,"name","address","tags"));out.put("dishes",matching("DISHES",k,"name","desc","tags"));out.put("guides",matching("GUIDES",k,"title","content","tags"));return ApiResponse.ok(out);}
    private List<JsonNode> approved(String c,String f){List<JsonNode>x=new ArrayList<>();for(JsonNode n:store.array(c))if("approved".equals(n.path(f).asText()))x.add(n);return x;}
    private List<JsonNode> matching(String c,String k,String...fields){List<JsonNode>x=new ArrayList<>();for(JsonNode n:store.array(c)){boolean hit=false;for(String f:fields)hit|=n.path(f).toString().toLowerCase().contains(k);if(hit)x.add(n);}return x;}
}
