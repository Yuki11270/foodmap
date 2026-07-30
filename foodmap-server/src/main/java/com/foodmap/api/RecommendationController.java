package com.foodmap.api;

import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController @RequestMapping("/api/recommendations")
public class RecommendationController {
    private final RecommendationService recommendations;
    public RecommendationController(RecommendationService recommendations){this.recommendations=recommendations;}
    @GetMapping("/home") ApiResponse<?> home(Authentication auth,@RequestParam(defaultValue="6") int restaurantLimit,@RequestParam(defaultValue="4") int dishLimit){return ApiResponse.ok(recommendations.home(userId(auth),restaurantLimit,dishLimit));}
    @GetMapping("/{type:restaurants|dishes}") ApiResponse<?> recommend(@PathVariable String type,Authentication auth,@RequestParam(defaultValue="10") int limit){
        return ApiResponse.ok(recommendations.recommend(type,userId(auth),limit));
    }
    private String userId(Authentication auth){return auth==null?null:auth.getName();}
}
