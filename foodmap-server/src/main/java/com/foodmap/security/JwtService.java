package com.foodmap.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;

@Service
public class JwtService {
    private final byte[] secret;
    private final long ttl;
    private final ObjectMapper mapper;
    public JwtService(@Value("${foodmap.jwt-secret}") String secret, @Value("${foodmap.access-token-seconds}") long ttl, ObjectMapper mapper) {
        this.secret = secret.getBytes(StandardCharsets.UTF_8); this.ttl = ttl; this.mapper = mapper;
    }
    public String issue(String id, String role) {
        try {
            String h = enc(mapper.writeValueAsBytes(Map.of("alg", "HS256", "typ", "JWT")));
            String p = enc(mapper.writeValueAsBytes(Map.of("sub", id, "role", role, "exp", Instant.now().getEpochSecond() + ttl)));
            return h + "." + p + "." + enc(sign(h + "." + p));
        } catch (Exception e) { throw new IllegalStateException(e); }
    }
    @SuppressWarnings("unchecked")
    public Claims verify(String token) {
        try {
            String[] p = token.split("\\.");
            if (p.length != 3 || !constant(enc(sign(p[0] + "." + p[1])), p[2])) return null;
            Map<String,Object> body = mapper.readValue(Base64.getUrlDecoder().decode(p[1]), Map.class);
            if (((Number) body.get("exp")).longValue() <= Instant.now().getEpochSecond()) return null;
            return new Claims(String.valueOf(body.get("sub")), String.valueOf(body.get("role")));
        } catch (Exception e) { return null; }
    }
    private byte[] sign(String value) throws Exception { Mac m=Mac.getInstance("HmacSHA256");m.init(new SecretKeySpec(secret,"HmacSHA256"));return m.doFinal(value.getBytes(StandardCharsets.UTF_8)); }
    private String enc(byte[] v) { return Base64.getUrlEncoder().withoutPadding().encodeToString(v); }
    private boolean constant(String a,String b){return java.security.MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8),b.getBytes(StandardCharsets.UTF_8));}
    public record Claims(String userId, String role) {}
}
