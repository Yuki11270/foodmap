package com.foodmap.api;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.foodmap.domain.VisibilityService;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController @RequestMapping("/api")
public class PublicController {
    private final VisibilityService visibility;
    public PublicController(VisibilityService visibility) { this.visibility = visibility; }

    @GetMapping("/public/bootstrap")
    ApiResponse<ObjectNode> bootstrap(Authentication authentication) { return ApiResponse.ok(visibility.bootstrap(authentication)); }

    @GetMapping("/restaurants")
    ApiResponse<?> restaurants(@RequestParam(defaultValue="") String keyword, @RequestParam(defaultValue="") String category,
            @RequestParam(defaultValue="") String district, @RequestParam(defaultValue="0") int minPrice,
            @RequestParam(defaultValue="99999") int maxPrice) {
        if (minPrice < 0 || maxPrice < minPrice) throw new BusinessException(400, "价格范围无效");
        List<JsonNode> items = new ArrayList<>();
        for (JsonNode restaurant : visibility.publicCollection("RESTAURANTS")) {
            if ((keyword.isBlank() || restaurant.path("name").asText().contains(keyword))
                    && (category.isBlank() || category.equals(restaurant.path("category").asText()))
                    && (district.isBlank() || district.equals(restaurant.path("district").asText()))
                    && restaurant.path("avgPrice").asDouble() >= minPrice && restaurant.path("avgPrice").asDouble() <= maxPrice) items.add(restaurant);
        }
        return ApiResponse.ok(Map.of("items", items, "total", items.size()));
    }

    @GetMapping("/restaurants/{id}") ApiResponse<?> restaurant(@PathVariable String id) { return ApiResponse.ok(visibility.publicItem("RESTAURANTS", id)); }
    @GetMapping("/restaurants/{id}/dishes") ApiResponse<?> dishesOf(@PathVariable String id) {
        visibility.publicItem("RESTAURANTS", id);
        List<JsonNode> items = new ArrayList<>();
        for (JsonNode dish : visibility.publicCollection("DISHES")) if (id.equals(dish.path("restaurantId").asText())) items.add(dish);
        return ApiResponse.ok(items);
    }
    @GetMapping("/dishes/{id}") ApiResponse<?> dish(@PathVariable String id) { return ApiResponse.ok(visibility.publicItem("DISHES", id)); }
    @GetMapping("/guides") ApiResponse<?> guides() { return ApiResponse.ok(visibility.publicCollection("GUIDES")); }
    @GetMapping("/guides/{id}") ApiResponse<?> guide(@PathVariable String id) { return ApiResponse.ok(visibility.publicItem("GUIDES", id)); }
    @GetMapping("/announcements") ApiResponse<?> announcements() { return ApiResponse.ok(visibility.publicCollection("ANNOUNCEMENTS")); }
    @GetMapping("/search") ApiResponse<?> search(@RequestParam String q) {
        String keyword = q.trim().toLowerCase(Locale.ROOT);
        Map<String, List<JsonNode>> result = new LinkedHashMap<>();
        result.put("restaurants", matching("RESTAURANTS", keyword, "name", "address", "tags"));
        result.put("dishes", matching("DISHES", keyword, "name", "desc", "tags"));
        result.put("guides", matching("GUIDES", keyword, "title", "content", "tags"));
        return ApiResponse.ok(result);
    }
    private List<JsonNode> matching(String collection, String keyword, String... fields) {
        List<JsonNode> result = new ArrayList<>();
        if (keyword.isBlank()) return result;
        for (JsonNode item : visibility.publicCollection(collection)) {
            for (String field : fields) {
                if (item.path(field).toString().toLowerCase(Locale.ROOT).contains(keyword)) { result.add(item); break; }
            }
        }
        return result;
    }
}
