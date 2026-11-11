package com.foodmap.security;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.foodmap.api.BusinessException;
import com.foodmap.state.StateStore;
import jakarta.annotation.PostConstruct;
import org.springframework.core.io.ClassPathResource;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;

@Service
public class AuthService {
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final long REFRESH_SECONDS = 30L * 86400;
    private final StateStore store;
    private final JdbcTemplate jdbc;
    private final PasswordEncoder passwords;
    private final JwtService jwt;

    public AuthService(StateStore store, JdbcTemplate jdbc, PasswordEncoder passwords, JwtService jwt) {
        this.store = store; this.jdbc = jdbc; this.passwords = passwords; this.jwt = jwt;
    }

    @PostConstruct void seedCredentials() throws Exception {
        Map<String, String> seedAccounts = new HashMap<>();
        try (var input = new ClassPathResource("seed.json").getInputStream()) {
            for (JsonNode user : store.mapper().readTree(input).path("USERS")) seedAccounts.put(user.path("id").asText(), usernameKey(user.path("username").asText()));
        }
        store.mutate(state -> {
            for (JsonNode user : state.path("USERS")) {
                String id = user.path("id").asText(), key = usernameKey(user.path("username").asText());
                List<String> hashes = jdbc.query("select password_hash from user_credentials where user_id=?", (row, n) -> row.getString(1), id);
                if (hashes.isEmpty()) {
                    // Failed legacy registrations must never acquire a known demo password on restart.
                    if (key.equals(seedAccounts.get(id))) jdbc.update("insert into user_credentials(user_id,username_key,password_hash) values(?,?,?)", id, key, passwords.encode("123456"));
                } else {
                    jdbc.update("update user_credentials set username_key=? where user_id=?", key, id);
                }
            }
            // Pre-session refresh tokens are intentionally invalidated during the idempotent migration.
            jdbc.update("update user_credentials set refresh_token_hash=null,refresh_expires_at=null where refresh_token_hash is not null or refresh_expires_at is not null");
        });
    }

    public Map<String, Object> login(String username, String password) {
        if (username == null || password == null || password.getBytes(StandardCharsets.UTF_8).length > 72) throw credentialsError();
        String key = usernameKey(username);
        return store.mutate(state -> {
            ObjectNode user = findByUsername(state, key);
            requireActive(user);
            List<String> hashes = jdbc.query("select password_hash from user_credentials where user_id=?", (row, n) -> row.getString(1), user.path("id").asText());
            if (hashes.isEmpty() || !passwords.matches(password, hashes.get(0))) throw credentialsError();
            return newSession(user);
        });
    }

    public Map<String, Object> register(ObjectNode body) {
        String username = required(body, "username").trim(), password = required(body, "password");
        if (username.length() < 3 || username.length() > 80 || username.chars().anyMatch(Character::isISOControl)) throw invalid("用户名需 3～80 个字符");
        validatePassword(password);
        ObjectNode profile = registrationProfile(body);
        String nickname = body.path("nickname").asText("").trim();
        if (nickname.length() > 80) throw invalid("昵称最多 80 个字符");
        String finalNickname = nickname.isBlank() ? username : nickname;
        String key = usernameKey(username), passwordHash = passwords.encode(password);
        try {
            return store.mutate(state -> {
                for (JsonNode existing : state.path("USERS")) if (key.equals(usernameKey(existing.path("username").asText()))) throw invalid("用户名已存在");
                String id = "u" + UUID.randomUUID().toString().replace("-", "");
                ObjectNode user = store.mapper().createObjectNode().put("id", id).put("username", username).put("nickname", finalNickname)
                        .put("avatar", "🙂").put("role", "user").put("status", "active");
                user.set("profile", profile.deepCopy());
                state.withArray("USERS").add(user);
                ObjectNode userState = state.with("USER_STATE").putObject(id);
                ObjectNode favorites = userState.putObject("favorites");
                for (String type : List.of("restaurant", "dish", "guide")) favorites.putArray(type);
                ObjectNode likes = userState.putObject("likes");
                likes.putArray("review"); likes.putArray("guide");
                userState.putArray("dislikes"); userState.putArray("checkins"); userState.putArray("history");
                jdbc.update("insert into user_credentials(user_id,username_key,password_hash) values(?,?,?)", id, key, passwordHash);
                return newSession(user);
            });
        } catch (DuplicateKeyException e) { throw invalid("用户名已存在"); }
    }

    public Map<String, Object> refresh(String token) {
        if (token == null || !token.matches("[0-9a-f]{64}")) throw invalidRefresh();
        String hash = sha(token);
        return store.mutate(state -> {
            List<Session> sessions = jdbc.query("select session_id,user_id from auth_sessions where refresh_token_hash=? and revoked_at is null and refresh_expires_at>current_timestamp", (row, n) -> new Session(row.getString(1), row.getString(2)), hash);
            if (sessions.isEmpty()) throw invalidRefresh();
            Session session = sessions.get(0);
            ObjectNode user = findUser(state, session.userId());
            requireActive(user);
            String replacement = randomToken();
            int consumed = jdbc.update("update auth_sessions set refresh_token_hash=?,rotated_at=current_timestamp where session_id=? and refresh_token_hash=? and revoked_at is null and refresh_expires_at>current_timestamp", sha(replacement), session.id(), hash);
            if (consumed != 1) throw invalidRefresh();
            return response(user, session.id(), replacement);
        });
    }

    public Optional<ObjectNode> authenticate(JwtService.Claims claims) {
        synchronized (store) {
            Optional<ObjectNode> user = store.findOptional("USERS", claims.userId());
            if (user.isEmpty() || !"active".equals(user.get().path("status").asText()) || !Set.of("user", "merchant", "admin").contains(user.get().path("role").asText())) return Optional.empty();
            Integer active = jdbc.queryForObject("select count(*) from auth_sessions where session_id=? and user_id=? and revoked_at is null and refresh_expires_at>current_timestamp", Integer.class, claims.sessionId(), claims.userId());
            return active != null && active == 1 ? user : Optional.empty();
        }
    }

    public void logout(Authentication authentication, boolean all) {
        if (authentication == null || !(authentication.getDetails() instanceof JwtService.Claims claims)) throw new BusinessException(401, "请重新登录");
        store.mutate(state -> {
            if (all) revokeAll(authentication.getName());
            else jdbc.update("update auth_sessions set revoked_at=current_timestamp where session_id=? and user_id=? and revoked_at is null", claims.sessionId(), authentication.getName());
        });
    }

    public void changePassword(String userId, String currentPassword, String newPassword) {
        validatePassword(newPassword);
        if (Objects.equals(currentPassword, newPassword)) throw invalid("新密码不能与当前密码相同");
        String replacementHash = passwords.encode(newPassword);
        store.mutate(state -> {
            requireActive(findUser(state, userId));
            List<String> hashes = jdbc.query("select password_hash from user_credentials where user_id=?", (row, n) -> row.getString(1), userId);
            if (currentPassword == null || currentPassword.getBytes(StandardCharsets.UTF_8).length > 72 || hashes.isEmpty() || !passwords.matches(currentPassword, hashes.get(0))) throw invalid("当前密码不正确");
            jdbc.update("update user_credentials set password_hash=?,refresh_token_hash=null,refresh_expires_at=null where user_id=?", replacementHash, userId);
            revokeAll(userId);
        });
    }

    public void userStatus(String userId, String status) {
        if (!Set.of("active", "disabled").contains(status)) throw invalid("账号状态无效");
        store.mutate(state -> {
            findUser(state, userId).put("status", status);
            if ("disabled".equals(status)) revokeAll(userId);
        });
    }

    private void revokeAll(String userId) {
        jdbc.update("update auth_sessions set revoked_at=current_timestamp where user_id=? and revoked_at is null", userId);
        jdbc.update("update user_credentials set refresh_token_hash=null,refresh_expires_at=null where user_id=?", userId);
    }
    private Map<String, Object> newSession(ObjectNode user) {
        String sessionId = UUID.randomUUID().toString().replace("-", ""), refresh = randomToken();
        jdbc.update("insert into auth_sessions(session_id,user_id,refresh_token_hash,refresh_expires_at) values(?,?,?,?)", sessionId, user.path("id").asText(), sha(refresh), Timestamp.from(Instant.now().plusSeconds(REFRESH_SECONDS)));
        return response(user, sessionId, refresh);
    }
    private Map<String, Object> response(ObjectNode user, String sessionId, String refresh) {
        return Map.of("accessToken", jwt.issue(user.path("id").asText(), user.path("role").asText(), sessionId),
                "refreshToken", refresh, "expiresIn", jwt.expiresIn(), "user", user.deepCopy());
    }
    private ObjectNode registrationProfile(ObjectNode body) {
        ObjectNode profile = store.mapper().createObjectNode().put("cityId", 1);
        String district = body.path("district").asText("wenhui");
        if (district.isBlank() || district.length() > 80) throw invalid("商圈选项无效");
        profile.putArray("districts").add(district);
        for (String field : List.of("priceMin", "priceMax")) {
            JsonNode value = body.path(field);
            if (!value.isMissingNode() && (!value.isNumber() || !Double.isFinite(value.asDouble()) || value.asDouble() < 0 || value.asDouble() > 1_000_000)) throw invalid("预算范围无效");
            profile.put(field, value.asDouble("priceMin".equals(field) ? 0 : 999));
        }
        if (profile.path("priceMin").asDouble() > profile.path("priceMax").asDouble()) throw invalid("预算下限不能大于上限");
        for (String field : List.of("cuisines", "tastes", "avoids")) {
            JsonNode values = body.path(field);
            ArrayNode target = profile.putArray(field);
            if (values.isMissingNode()) continue;
            if (!values.isArray() || values.size() > 100) throw invalid("偏好必须是字符串数组");
            for (JsonNode value : values) {
                if (!value.isTextual() || value.asText().isBlank() || value.asText().length() > 200) throw invalid("偏好选项无效");
                target.add(value.asText());
            }
        }
        return profile;
    }
    private void validatePassword(String password) {
        if (password == null || password.length() < 6 || password.getBytes(StandardCharsets.UTF_8).length > 72) throw invalid("密码至少 6 个字符且最多 72 字节");
    }
    private String required(ObjectNode body, String key) {
        JsonNode value = body.path(key);
        if (!value.isTextual() || value.asText().isBlank()) throw invalid(key + "不能为空");
        return value.asText();
    }
    private ObjectNode findByUsername(ObjectNode state, String key) {
        for (JsonNode user : state.path("USERS")) if (key.equals(usernameKey(user.path("username").asText()))) return (ObjectNode) user;
        throw credentialsError();
    }
    private ObjectNode findUser(ObjectNode state, String id) {
        for (JsonNode user : state.path("USERS")) if (id.equals(user.path("id").asText())) return (ObjectNode) user;
        throw new BusinessException(401, "账号不存在，请重新登录");
    }
    private String usernameKey(String username) { return username.trim().toLowerCase(Locale.ROOT); }
    private void requireActive(ObjectNode user) { if (!"active".equals(user.path("status").asText())) throw new BusinessException(403, "账号已被禁用，请联系平台"); }
    private BusinessException invalid(String message) { return new BusinessException(400, message); }
    private BusinessException credentialsError() { return new BusinessException(401, "用户名或密码错误"); }
    private BusinessException invalidRefresh() { return new BusinessException(401, "刷新令牌无效或已使用，请重新登录"); }
    private String randomToken() { byte[] bytes = new byte[32]; RANDOM.nextBytes(bytes); return HexFormat.of().formatHex(bytes); }
    private String sha(String value) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8))); }
        catch (Exception e) { throw new IllegalStateException(e); }
    }
    private record Session(String id, String userId) {}
}
