package com.foodmap.api;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.foodmap.domain.DomainService;
import com.foodmap.security.AuthService;
import org.springframework.security.core.Authentication;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController @RequestMapping("/api")
public class UserController {
    private final DomainService d; private final AuthService auth;
    public UserController(DomainService d,AuthService auth){this.d=d;this.auth=auth;}
    @GetMapping("/users/me") ApiResponse<?> me(Authentication a){return ApiResponse.ok(d.me(a.getName()));}
    @PutMapping("/users/me/profile") ApiResponse<?> profile(Authentication a,@RequestBody ObjectNode b){return ApiResponse.ok(d.updateProfile(a.getName(),b));}
    @PutMapping("/users/me/password") ApiResponse<?> password(Authentication a,@RequestBody ObjectNode b){auth.changePassword(a.getName(),b.path("currentPassword").asText(),b.path("newPassword").asText());return ApiResponse.ok(true);}
    @PostMapping("/behaviors") ApiResponse<?> behavior(Authentication a,@RequestBody ObjectNode b){d.behavior(a.getName(),b);return ApiResponse.ok(true);}
    @PostMapping("/favorites") ApiResponse<?> fav(Authentication a,@RequestBody ObjectNode b){return ApiResponse.ok(d.favorite(a.getName(),b.path("type").asText(),b.path("id").asText(),true));}
    @DeleteMapping("/favorites") ApiResponse<?> unfav(Authentication a,@RequestBody ObjectNode b){return ApiResponse.ok(d.favorite(a.getName(),b.path("type").asText(),b.path("id").asText(),false));}
    @PostMapping("/reviews") ApiResponse<?> review(Authentication a,@RequestBody ObjectNode b){return ApiResponse.ok(d.publish(a.getName(),"REVIEWS","rv",b));}
    @PutMapping("/reviews/{id}") ApiResponse<?> updateReview(Authentication a,@PathVariable String id,@RequestBody ObjectNode b){return ApiResponse.ok(d.updateReview(a.getName(),id,b));}
    @DeleteMapping("/reviews/{id}") ApiResponse<?> deleteReview(Authentication a,@PathVariable String id){d.deleteReview(a.getName(),id);return ApiResponse.ok(true);}
    @PostMapping("/guides") ApiResponse<?> guide(Authentication a,@RequestBody ObjectNode b){return ApiResponse.ok(d.publish(a.getName(),"GUIDES","g",b));}
    @PostMapping("/{type:reviews|guides}/{id}/likes") ApiResponse<?> like(Authentication a,@PathVariable String type,@PathVariable String id){return ApiResponse.ok(d.like(a.getName(),type.equals("reviews")?"review":"guide",id,true));}
    @DeleteMapping("/{type:reviews|guides}/{id}/likes") ApiResponse<?> unlike(Authentication a,@PathVariable String type,@PathVariable String id){return ApiResponse.ok(d.like(a.getName(),type.equals("reviews")?"review":"guide",id,false));}
    @PostMapping("/restaurants/{id}/checkins") ApiResponse<?> checkin(Authentication a,@PathVariable String id){return ApiResponse.ok(d.checkin(a.getName(),id));}
    @PostMapping("/promotions/{id}/claim") ApiResponse<?> claim(Authentication a,@PathVariable String id){return ApiResponse.ok(d.claim(a.getName(),id));}
    @PostMapping("/recommendations/{type}/{id}/feedback") ApiResponse<?> feedback(Authentication a,@PathVariable String type,@PathVariable String id){d.feedback(a.getName(),type,id);return ApiResponse.ok(true);}
    @PostMapping("/merchant-applications") ApiResponse<?> apply(Authentication a,@RequestBody ObjectNode b){return ApiResponse.ok(d.merchantApply(a.getName(),b));}
    @PostMapping("/reviews/{id}/replies") @PreAuthorize("hasRole('MERCHANT')") ApiResponse<?> reply(Authentication a,@PathVariable String id,@RequestBody ObjectNode b){return ApiResponse.ok(d.reply(a.getName(),id,b.path("content").asText()));}
}
