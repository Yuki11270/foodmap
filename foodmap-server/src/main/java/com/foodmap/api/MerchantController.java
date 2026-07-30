package com.foodmap.api;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.foodmap.domain.DomainService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController @RequestMapping("/api/merchant") @PreAuthorize("hasRole('MERCHANT')")
public class MerchantController {
    private final DomainService d; public MerchantController(DomainService d){this.d=d;}
    @PostMapping("/restaurants") ApiResponse<?> addRestaurant(Authentication a,@RequestBody ObjectNode b){return ApiResponse.ok(d.merchantSave(a.getName(),"RESTAURANTS","r",null,b));}
    @PutMapping("/restaurants/{id}") ApiResponse<?> editRestaurant(Authentication a,@PathVariable String id,@RequestBody ObjectNode b){return ApiResponse.ok(d.merchantSave(a.getName(),"RESTAURANTS","r",id,b));}
    @DeleteMapping("/restaurants/{id}") ApiResponse<?> delRestaurant(Authentication a,@PathVariable String id){d.merchantDelete(a.getName(),"RESTAURANTS",id);return ApiResponse.ok(true);}
    @PostMapping("/dishes") ApiResponse<?> addDish(Authentication a,@RequestBody ObjectNode b){return ApiResponse.ok(d.merchantSave(a.getName(),"DISHES","d",null,b));}
    @PutMapping("/dishes/{id}") ApiResponse<?> editDish(Authentication a,@PathVariable String id,@RequestBody ObjectNode b){return ApiResponse.ok(d.merchantSave(a.getName(),"DISHES","d",id,b));}
    @DeleteMapping("/dishes/{id}") ApiResponse<?> delDish(Authentication a,@PathVariable String id){d.merchantDelete(a.getName(),"DISHES",id);return ApiResponse.ok(true);}
    @PostMapping("/promotions") ApiResponse<?> addPromo(Authentication a,@RequestBody ObjectNode b){return ApiResponse.ok(d.merchantSave(a.getName(),"PROMOTIONS","p",null,b));}
    @GetMapping("/promotions") ApiResponse<?> promotions(Authentication a){return ApiResponse.ok(d.merchantItems(a.getName(),"PROMOTIONS"));}
    @PutMapping("/promotions/{id}") ApiResponse<?> editPromo(Authentication a,@PathVariable String id,@RequestBody ObjectNode b){return ApiResponse.ok(d.merchantSave(a.getName(),"PROMOTIONS","p",id,b));}
    @DeleteMapping("/promotions/{id}") ApiResponse<?> delPromo(Authentication a,@PathVariable String id){d.merchantDelete(a.getName(),"PROMOTIONS",id);return ApiResponse.ok(true);}
    @PostMapping("/coupons/redeem") ApiResponse<?> redeem(Authentication a,@RequestBody ObjectNode b){return ApiResponse.ok(d.redeemCoupon(a.getName(),b.path("code").asText()));}
    @PostMapping("/reviews/{id}/replies") ApiResponse<?> reply(Authentication a,@PathVariable String id,@RequestBody ObjectNode b){return ApiResponse.ok(d.reply(a.getName(),id,b.path("content").asText()));}
}
