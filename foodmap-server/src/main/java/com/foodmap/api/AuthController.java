package com.foodmap.api;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.foodmap.security.AuthService;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController @RequestMapping("/api/auth")
public class AuthController {
    private final AuthService auth; public AuthController(AuthService auth){this.auth=auth;}
    @PostMapping("/login") ApiResponse<?> login(@RequestBody ObjectNode b){return ApiResponse.ok(auth.login(b.path("username").asText(),b.path("password").asText()));}
    @PostMapping("/register") ApiResponse<?> register(@RequestBody ObjectNode b){return ApiResponse.ok(auth.register(b));}
    @PostMapping("/refresh") ApiResponse<?> refresh(@RequestBody ObjectNode b){return ApiResponse.ok(auth.refresh(b.path("refreshToken").asText()));}
    @PostMapping("/logout") ApiResponse<?> logout(Authentication authentication){auth.logout(authentication,false);return ApiResponse.ok(true);}
    @PostMapping("/logout-all") ApiResponse<?> logoutAll(Authentication authentication){auth.logout(authentication,true);return ApiResponse.ok(true);}
}
