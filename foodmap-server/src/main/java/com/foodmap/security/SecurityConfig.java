package com.foodmap.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.foodmap.api.ApiResponse;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.http.HttpMethod;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

@Configuration @EnableMethodSecurity
public class SecurityConfig {
    // 本地演示环境使用 cost 6，仍为 BCrypt；避免低配机器单次登录等待数秒。
    @Bean PasswordEncoder passwordEncoder(){return new BCryptPasswordEncoder(6);}
    @Bean SecurityFilterChain chain(HttpSecurity h, JwtFilter f, ObjectMapper mapper) throws Exception {
        return h.csrf(c->c.disable()).headers(x->x.frameOptions(y->y.sameOrigin()))
            .sessionManagement(s->s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .exceptionHandling(e->e
                .authenticationEntryPoint((request,response,error)->{
                    response.setStatus(401);
                    response.setContentType("application/json;charset=UTF-8");
                    mapper.writeValue(response.getOutputStream(),ApiResponse.fail(401,"请先登录或重新登录"));
                })
                .accessDeniedHandler((request,response,error)->{
                    response.setStatus(403);
                    response.setContentType("application/json;charset=UTF-8");
                    mapper.writeValue(response.getOutputStream(),ApiResponse.fail(403,"没有访问该资源的权限"));
                }))
            .authorizeHttpRequests(a->a
                .requestMatchers("/api/auth/login","/api/auth/register","/api/auth/refresh","/api/public/**","/","/index.html","/css/**","/js/**","/vendor/**","/assets/**","/h2-console/**").permitAll()
                .requestMatchers(HttpMethod.GET,"/api/restaurants/**","/api/dishes/**","/api/guides/**","/api/announcements/**","/api/search","/api/recommendations/**").permitAll()
                .requestMatchers(HttpMethod.GET,"/api/uploads/**").permitAll()
                .anyRequest().authenticated())
            .addFilterBefore(f, UsernamePasswordAuthenticationFilter.class).build();
    }
}
