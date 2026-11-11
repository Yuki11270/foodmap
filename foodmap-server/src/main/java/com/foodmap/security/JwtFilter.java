package com.foodmap.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

@Component
public class JwtFilter extends OncePerRequestFilter {
    private final JwtService jwt;
    private final AuthService auth;
    public JwtFilter(JwtService jwt, AuthService auth) { this.jwt = jwt; this.auth = auth; }
    @Override protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain) throws ServletException, IOException {
        String h=req.getHeader("Authorization");
        if(h!=null&&h.startsWith("Bearer ")){
            JwtService.Claims c=jwt.verify(h.substring(7));
            if(c!=null) auth.authenticate(c).ifPresent(user -> {
                String role=user.path("role").asText();
                var authentication=new UsernamePasswordAuthenticationToken(c.userId(),null,List.of(new SimpleGrantedAuthority("ROLE_"+role.toUpperCase(java.util.Locale.ROOT))));
                authentication.setDetails(c);
                SecurityContextHolder.getContext().setAuthentication(authentication);
            });
        }
        chain.doFilter(req,res);
    }
}
