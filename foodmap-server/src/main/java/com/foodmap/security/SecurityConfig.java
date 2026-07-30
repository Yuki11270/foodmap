package com.foodmap.security;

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
    @Bean SecurityFilterChain chain(HttpSecurity h, JwtFilter f) throws Exception {
        return h.csrf(c->c.disable()).headers(x->x.frameOptions(y->y.sameOrigin()))
            .sessionManagement(s->s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(a->a
                .requestMatchers("/api/auth/**","/api/public/**","/","/index.html","/css/**","/js/**","/vendor/**","/assets/**","/h2-console/**").permitAll()
                .requestMatchers(HttpMethod.GET,"/api/restaurants/**","/api/dishes/**","/api/guides/**","/api/promotions/**","/api/announcements/**","/api/search","/api/recommendations/**").permitAll()
                .anyRequest().authenticated())
            .addFilterBefore(f, UsernamePasswordAuthenticationFilter.class).build();
    }
}
