package com.foodmap.security;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.ObjectReader;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.fasterxml.jackson.core.JsonParser;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;
import java.util.Set;

@Service
public class JwtService {
    private final byte[] secret;
    private final long ttl;
    private final ObjectMapper mapper;
    private final ObjectReader tokenReader;

    public JwtService(@Value("${foodmap.jwt-secret}") String secret,
            @Value("${foodmap.access-token-seconds}") long ttl, ObjectMapper mapper) {
        this.secret = secret.getBytes(StandardCharsets.UTF_8);
        this.ttl = ttl;
        this.mapper = mapper;
        this.tokenReader = mapper.reader().with(JsonParser.Feature.STRICT_DUPLICATE_DETECTION)
                .with(DeserializationFeature.FAIL_ON_TRAILING_TOKENS);
        if (this.secret.length < 32 || ttl <= 0) throw new IllegalArgumentException("JWT 密钥至少 32 字节且有效期必须为正数");
    }

    public String issue(String userId, String role, String sessionId) {
        try {
            long issuedAt = Instant.now().getEpochSecond();
            ObjectNode header = mapper.createObjectNode().put("alg", "HS256").put("typ", "JWT");
            ObjectNode body = mapper.createObjectNode().put("sub", userId).put("role", role).put("sid", sessionId)
                    .put("iat", issuedAt).put("exp", Math.addExact(issuedAt, ttl));
            String content = encode(mapper.writeValueAsBytes(header)) + "." + encode(mapper.writeValueAsBytes(body));
            return content + "." + encode(sign(content));
        } catch (Exception e) { throw new IllegalStateException("签发访问令牌失败", e); }
    }

    public Claims verify(String token) {
        try {
            if (token == null || token.length() > 4096) return null;
            String[] pieces = token.split("\\.", -1);
            if (pieces.length != 3) return null;
            for (String piece : pieces) if (piece.isEmpty() || !piece.matches("[A-Za-z0-9_-]+")) return null;
            if (!MessageDigest.isEqual(sign(pieces[0] + "." + pieces[1]), Base64.getUrlDecoder().decode(pieces[2]))) return null;
            JsonNode header = tokenReader.readTree(Base64.getUrlDecoder().decode(pieces[0]));
            if (!header.isObject() || header.size() != 2 || !"HS256".equals(header.path("alg").asText()) || !"JWT".equals(header.path("typ").asText())) return null;
            JsonNode body = tokenReader.readTree(Base64.getUrlDecoder().decode(pieces[1]));
            if (!body.isObject() || !text(body, "sub", 64) || !text(body, "sid", 64) || !text(body, "role", 20)) return null;
            if (!Set.of("user", "merchant", "admin").contains(body.path("role").asText())) return null;
            if (!body.path("iat").isIntegralNumber() || !body.path("iat").canConvertToLong()
                    || !body.path("exp").isIntegralNumber() || !body.path("exp").canConvertToLong()) return null;
            long issuedAt = body.path("iat").asLong(), expiresAt = body.path("exp").asLong();
            long now = Instant.now().getEpochSecond();
            if (issuedAt < 0 || issuedAt > now || expiresAt <= now || expiresAt <= issuedAt || expiresAt - issuedAt > ttl) return null;
            return new Claims(body.path("sub").asText(), body.path("role").asText(), body.path("sid").asText());
        } catch (Exception e) { return null; }
    }

    public long expiresIn() { return ttl; }
    private boolean text(JsonNode value, String field, int max) {
        return value.path(field).isTextual() && !value.path(field).asText().isBlank() && value.path(field).asText().length() <= max;
    }
    private byte[] sign(String value) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret, "HmacSHA256"));
        return mac.doFinal(value.getBytes(StandardCharsets.UTF_8));
    }
    private String encode(byte[] value) { return Base64.getUrlEncoder().withoutPadding().encodeToString(value); }
    public record Claims(String userId, String role, String sessionId) {}
}
