package com.foodmap.security;

import com.foodmap.state.StateStore;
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
import java.util.Set;

@Component
public class JwtFilter extends OncePerRequestFilter {
    private final JwtService jwt;
    private final StateStore store;
    public JwtFilter(JwtService jwt, StateStore store) { this.jwt = jwt; this.store = store; }
    @Override protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain) throws ServletException, IOException {
        String h=req.getHeader("Authorization");
        if(h!=null&&h.startsWith("Bearer ")){
            JwtService.Claims c=jwt.verify(h.substring(7));
            if(c!=null) store.findOptional("USERS",c.userId()).ifPresent(user -> {
                String role=user.path("role").asText();
                if("active".equals(user.path("status").asText())&&Set.of("user","merchant","admin").contains(role)) {
                    SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(c.userId(),null,List.of(new SimpleGrantedAuthority("ROLE_"+role.toUpperCase(java.util.Locale.ROOT)))));
                }
            });
        }
        chain.doFilter(req,res);
    }
}
