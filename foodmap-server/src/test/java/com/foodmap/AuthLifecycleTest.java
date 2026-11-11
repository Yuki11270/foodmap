package com.foodmap;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.foodmap.api.BusinessException;
import com.foodmap.security.AuthService;
import com.foodmap.security.JwtService;
import com.foodmap.state.StateStore;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.AbstractDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.lang.reflect.Method;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Proxy;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;
import java.util.function.Function;
import java.util.concurrent.atomic.AtomicBoolean;
import java.sql.Connection;
import java.sql.SQLException;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:foodmap-auth-lifecycle;MODE=MySQL;DB_CLOSE_DELAY=-1")
@AutoConfigureMockMvc
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class AuthLifecycleTest {
    private static final String SECRET = "foodmap-test-secret-must-be-long-enough";
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @Autowired StateStore store;
    @Autowired JdbcTemplate jdbc;
    @Autowired AuthService auth;
    @Autowired JwtService jwt;
    @Autowired PasswordEncoder passwords;
    private ObjectNode baseline;
    private final Map<String, String> initialHashes = new HashMap<>();

    @BeforeAll void captureBaseline() {
        baseline = store.snapshot();
        jdbc.query("select user_id,password_hash from user_credentials", row -> { initialHashes.put(row.getString(1), row.getString(2)); });
    }
    @BeforeEach void reset() {
        store.mutate(state -> {
            jdbc.update("delete from auth_sessions");
            jdbc.update("delete from user_credentials");
            state.removeAll(); state.setAll(baseline.deepCopy());
            for (JsonNode user : baseline.path("USERS")) {
                String id = user.path("id").asText();
                jdbc.update("insert into user_credentials(user_id,username_key,password_hash) values(?,?,?)", id, user.path("username").asText().toLowerCase(Locale.ROOT), initialHashes.get(id));
            }
        });
    }

    private JsonNode data(MockHttpServletRequestBuilder request) throws Exception {
        return mapper.readTree(mvc.perform(request).andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray()).path("data");
    }
    private JsonNode login(String username, String password) throws Exception {
        return data(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(Map.of("username", username, "password", password))));
    }
    private String bearer(JsonNode session) { return "Bearer " + session.path("accessToken").asText(); }
    private void rejected(JsonNode session) throws Exception {
        mvc.perform(get("/api/users/me").header("Authorization", bearer(session))).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/refresh").contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(Map.of("refreshToken", session.path("refreshToken").asText())))).andExpect(status().isUnauthorized());
    }
    private ObjectNode registration(String username) { return mapper.createObjectNode().put("username", username).put("password", "private-password"); }
    private String uniqueName() { return "auth_" + UUID.randomUUID().toString().replace("-", ""); }
    private ObjectNode persisted() throws Exception { return (ObjectNode) mapper.readTree(jdbc.queryForObject("select state from app_state where id=1", String.class)); }
    private int count(String table) { return jdbc.queryForObject("select count(*) from " + table, Integer.class); }
    private ObjectNode mutable(ObjectNode state, String collection, String id) {
        for (JsonNode item : state.path(collection)) if (id.equals(item.path("id").asText())) return (ObjectNode) item;
        throw new AssertionError("Missing " + id);
    }

    @Test void currentLogoutRevokesOnlyThatSessionAndAllLogoutRevokesEverySession() throws Exception {
        JsonNode first = login("user1", "123456"), second = login("user1", "123456");
        assertNotEquals(jwt.verify(first.path("accessToken").asText()).sessionId(), jwt.verify(second.path("accessToken").asText()).sessionId());
        data(post("/api/auth/logout").header("Authorization", bearer(first)));
        rejected(first);
        data(get("/api/users/me").header("Authorization", bearer(second)));
        JsonNode third = login("user1", "123456");
        data(post("/api/auth/logout-all").header("Authorization", bearer(second)));
        rejected(second); rejected(third);
        mvc.perform(post("/api/auth/logout")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/logout-all")).andExpect(status().isUnauthorized());
    }

    @Test void passwordChangeRevokesAllAccessAndRefreshTokens() throws Exception {
        JsonNode first = login("user1", "123456"), second = login("user1", "123456");
        data(put("/api/users/me/password").header("Authorization", bearer(first)).contentType(MediaType.APPLICATION_JSON).content("{\"currentPassword\":\"123456\",\"newPassword\":\"changed-password\"}"));
        rejected(first); rejected(second);
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content("{\"username\":\"user1\",\"password\":\"123456\"}")).andExpect(status().isUnauthorized());
        JsonNode replacement = login("user1", "changed-password");
        data(get("/api/users/me").header("Authorization", bearer(replacement)));
    }

    @Test void disableAndReenableNeverRevivesPriorSessionsEvenAfterRestart() throws Exception {
        JsonNode session = login("user1", "123456"), admin = login("admin", "123456");
        data(put("/api/admin/users/u1/status").header("Authorization", bearer(admin)).contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"disabled\"}"));
        rejected(session);
        data(put("/api/admin/users/u1/status").header("Authorization", bearer(admin)).contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"active\"}"));
        store.init();
        Method initialize = AuthService.class.getDeclaredMethod("seedCredentials");
        initialize.setAccessible(true); initialize.invoke(auth);
        rejected(session);
        data(get("/api/users/me").header("Authorization", bearer(login("user1", "123456"))));
    }

    @Test void sessionRecordsSurviveRestartWithoutExposingRawRefreshTokens() throws Exception {
        JsonNode session = login("user1", "123456");
        String hash = jdbc.queryForObject("select refresh_token_hash from auth_sessions where user_id='u1'", String.class);
        assertNotEquals(session.path("refreshToken").asText(), hash);
        assertEquals(64, hash.length());
        assertNull(jdbc.queryForObject("select refresh_token_hash from user_credentials where user_id='u1'", String.class));
        store.init();
        data(get("/api/users/me").header("Authorization", bearer(session)));
        jdbc.update("update auth_sessions set refresh_expires_at=dateadd('SECOND', -1, current_timestamp) where user_id='u1'");
        rejected(session);
    }

    @Test void concurrentRefreshConsumesTheOldTokenExactlyOnce() throws Exception {
        JsonNode session = login("user1", "123456");
        String refresh = session.path("refreshToken").asText();
        List<Object> results = concurrent(6, index -> {
            try { return auth.refresh(refresh); }
            catch (BusinessException e) { return e.code(); }
        });
        assertEquals(1, results.stream().filter(Map.class::isInstance).count());
        assertEquals(5, results.stream().filter(value -> Integer.valueOf(401).equals(value)).count());
        @SuppressWarnings("unchecked") Map<String, Object> winner = (Map<String, Object>) results.stream().filter(Map.class::isInstance).findFirst().orElseThrow();
        assertNotEquals(refresh, winner.get("refreshToken"));
        assertEquals(jwt.verify(session.path("accessToken").asText()).sessionId(), jwt.verify((String) winner.get("accessToken")).sessionId());
        assertThrows(BusinessException.class, () -> auth.refresh(refresh));
        assertNotNull(auth.refresh((String) winner.get("refreshToken")));
        assertEquals(1, count("auth_sessions"));
    }

    @Test void logoutRacingWithRefreshNeverRevivesTheSession() throws Exception {
        JsonNode session = login("user1", "123456");
        JwtService.Claims claims = jwt.verify(session.path("accessToken").asText());
        var authentication = new UsernamePasswordAuthenticationToken("u1", null, List.of());
        authentication.setDetails(claims);
        List<Object> results = concurrent(2, index -> {
            if (index == 0) { auth.logout(authentication, false); return "logged-out"; }
            try { return auth.refresh(session.path("refreshToken").asText()); }
            catch (BusinessException e) { return e.code(); }
        });
        assertTrue(auth.authenticate(claims).isEmpty());
        rejected(session);
        for (Object result : results) if (result instanceof Map<?, ?> rotated) {
            assertTrue(auth.authenticate(Objects.requireNonNull(jwt.verify((String) rotated.get("accessToken")))).isEmpty());
            assertThrows(BusinessException.class, () -> auth.refresh((String) rotated.get("refreshToken")));
        }
        assertEquals(1, jdbc.queryForObject("select count(*) from auth_sessions where revoked_at is not null", Integer.class));
    }

    @Test void concurrentRegistrationHasOneCaseInsensitiveUsernameAndNoOrphans() throws Exception {
        String name = uniqueName();
        int users = baseline.path("USERS").size(), credentials = count("user_credentials");
        List<Object> results = concurrent(6, index -> {
            try { return auth.register(registration(index % 2 == 0 ? name.toUpperCase(Locale.ROOT) : name)); }
            catch (BusinessException e) { return e.code(); }
        });
        assertEquals(1, results.stream().filter(Map.class::isInstance).count());
        assertEquals(5, results.stream().filter(value -> Integer.valueOf(400).equals(value)).count());
        assertEquals(users + 1, store.snapshot().path("USERS").size());
        assertEquals(credentials + 1, count("user_credentials"));
        assertEquals(1, count("auth_sessions"));
        assertEquals(1, jdbc.queryForObject("select count(*) from user_credentials where username_key=?", Integer.class, name));
        assertEquals(store.snapshot(), persisted());
        assertNotNull(auth.login(name.toUpperCase(Locale.ROOT), "private-password"));
    }

    @Test void credentialInsertFailureRollsBackRegistrationStateAndSession() throws Exception {
        String name = uniqueName();
        ObjectNode before = store.snapshot();
        int credentials = count("user_credentials");
        jdbc.execute("alter table user_credentials add constraint reject_registration check(username_key <> '" + name + "')");
        try {
            assertThrows(RuntimeException.class, () -> auth.register(registration(name)));
            assertEquals(before, store.snapshot()); assertEquals(before, persisted());
            assertEquals(credentials, count("user_credentials"));
            assertEquals(0, count("auth_sessions"));
        } finally { jdbc.execute("alter table user_credentials drop constraint reject_registration"); }
        assertNotNull(auth.register(registration(name)));
    }

    @Test void stateWriteFailureRollsBackCredentialsAndSessionAsWellAsMemory() throws Exception {
        String name = uniqueName();
        ObjectNode before = store.snapshot();
        int credentials = count("user_credentials");
        long version = jdbc.queryForObject("select version from app_state where id=1", Long.class);
        jdbc.execute("alter table app_state add constraint reject_auth_state check(version <= " + version + ")");
        try {
            assertThrows(IllegalStateException.class, () -> auth.register(registration(name)));
            assertEquals(before, store.snapshot()); assertEquals(before, persisted());
            assertEquals(credentials, count("user_credentials"));
            assertEquals(0, count("auth_sessions"));
            assertEquals(0, jdbc.queryForObject("select count(*) from user_credentials where username_key=?", Integer.class, name));
        } finally { jdbc.execute("alter table app_state drop constraint reject_auth_state"); }
    }

    @Test void commitFailureRollsBackRegistrationBeforeRestoringAutoCommit() throws Exception {
        DriverManagerDataSource backing = new DriverManagerDataSource("jdbc:h2:mem:auth-commit-" + UUID.randomUUID() + ";MODE=MySQL;DB_CLOSE_DELAY=-1", "sa", "");
        AtomicBoolean failCommit = new AtomicBoolean();
        AbstractDataSource failing = new AbstractDataSource() {
            @Override public Connection getConnection() throws SQLException { return wrap(backing.getConnection()); }
            @Override public Connection getConnection(String username, String password) throws SQLException { return wrap(backing.getConnection(username, password)); }
            private Connection wrap(Connection connection) {
                return (Connection) Proxy.newProxyInstance(Connection.class.getClassLoader(), new Class<?>[]{Connection.class}, (proxy, method, arguments) -> {
                    if ("commit".equals(method.getName()) && failCommit.compareAndSet(true, false)) throw new SQLException("Simulated failure before commit");
                    try { return method.invoke(connection, arguments); }
                    catch (InvocationTargetException error) { throw error.getCause(); }
                });
            }
        };
        JdbcTemplate local = new JdbcTemplate(failing);
        try {
            new ResourceDatabasePopulator(new ClassPathResource("schema.sql")).execute(failing);
            StateStore localStore = new StateStore(local, mapper); localStore.init();
            AuthService localAuth = new AuthService(localStore, local, passwords, jwt);
            ObjectNode before = localStore.snapshot();
            String beforeJson = local.queryForObject("select state from app_state where id=1", String.class);
            failCommit.set(true);
            assertThrows(RuntimeException.class, () -> localAuth.register(registration(uniqueName())));
            assertFalse(failCommit.get());
            assertEquals(before, localStore.snapshot());
            assertEquals(beforeJson, local.queryForObject("select state from app_state where id=1", String.class));
            assertEquals(0, local.queryForObject("select count(*) from user_credentials", Integer.class));
            assertEquals(0, local.queryForObject("select count(*) from auth_sessions", Integer.class));
        } finally { new JdbcTemplate(backing).execute("shutdown"); }
    }

    @Test void failedPasswordOrStatusWriteDoesNotPartiallyRevokeSessions() throws Exception {
        JsonNode session = login("user1", "123456");
        long version = jdbc.queryForObject("select version from app_state where id=1", Long.class);
        String hash = jdbc.queryForObject("select password_hash from user_credentials where user_id='u1'", String.class);
        jdbc.execute("alter table app_state add constraint reject_auth_status check(version <= " + version + ")");
        try {
            assertThrows(IllegalStateException.class, () -> auth.userStatus("u1", "disabled"));
            assertThrows(IllegalStateException.class, () -> auth.changePassword("u1", "123456", "changed-password"));
            assertEquals("active", store.find("USERS", "u1").path("status").asText());
            assertEquals(hash, jdbc.queryForObject("select password_hash from user_credentials where user_id='u1'", String.class));
            assertEquals(0, jdbc.queryForObject("select count(*) from auth_sessions where revoked_at is not null", Integer.class));
        } finally { jdbc.execute("alter table app_state drop constraint reject_auth_status"); }
        data(get("/api/users/me").header("Authorization", bearer(session)));
    }

    @Test void nestedMutationsAndOuterTransactionsCannotPublishUncommittedState() throws Exception {
        ObjectNode before = store.snapshot();
        assertThrows(IllegalStateException.class, () -> store.mutate((Function<ObjectNode, ObjectNode>) state -> {
            mutable(state, "USERS", "u1").put("nickname", "outer-unsaved");
            store.mutate(nested -> { mutable(nested, "USERS", "u1").put("nickname", "nested-unsaved"); });
            return state;
        }));
        TransactionTemplate outer = new TransactionTemplate(new DataSourceTransactionManager(Objects.requireNonNull(jdbc.getDataSource())));
        assertThrows(IllegalStateException.class, () -> outer.executeWithoutResult(status -> store.mutate(state -> { state.put("uncommitted", true); })));
        assertEquals(before, store.snapshot()); assertEquals(before, persisted());
    }

    @Test void legacySchemaUpgradeIsIdempotentAndDoesNotAssignDemoPasswordToOrphans() throws Exception {
        DriverManagerDataSource source = new DriverManagerDataSource("jdbc:h2:mem:auth-upgrade-" + UUID.randomUUID() + ";MODE=MySQL;DB_CLOSE_DELAY=-1", "sa", "");
        JdbcTemplate legacy = new JdbcTemplate(source);
        try {
            legacy.execute("create table app_state(id int primary key,state clob not null,version bigint not null default 0,updated_at timestamp default current_timestamp)");
            legacy.execute("create table user_credentials(user_id varchar(64) primary key,password_hash varchar(100) not null,refresh_token_hash varchar(128),refresh_expires_at timestamp)");
            ObjectNode old = baseline.deepCopy();
            old.withArray("USERS").addObject().put("id", "u-legacy-orphan").put("username", "legacy-orphan").put("nickname", "legacy").put("role", "user").put("status", "active");
            legacy.update("insert into app_state(id,state) values(1,?)", mapper.writeValueAsString(old));
            String retained = passwords.encode("legacy-private-password");
            legacy.update("insert into user_credentials(user_id,password_hash,refresh_token_hash,refresh_expires_at) values(?,?,?,dateadd('DAY',1,current_timestamp))", "u1", retained, "old-refresh-hash");
            ResourceDatabasePopulator migration = new ResourceDatabasePopulator(new ClassPathResource("schema.sql"));
            migration.execute(source); migration.execute(source);
            StateStore upgradedStore = new StateStore(legacy, mapper); upgradedStore.init();
            AuthService upgraded = new AuthService(upgradedStore, legacy, passwords, jwt);
            Method initialize = AuthService.class.getDeclaredMethod("seedCredentials"); initialize.setAccessible(true);
            initialize.invoke(upgraded); initialize.invoke(upgraded);
            assertEquals(retained, legacy.queryForObject("select password_hash from user_credentials where user_id='u1'", String.class));
            assertEquals("user1", legacy.queryForObject("select username_key from user_credentials where user_id='u1'", String.class));
            assertNull(legacy.queryForObject("select refresh_token_hash from user_credentials where user_id='u1'", String.class));
            assertEquals(0, legacy.queryForObject("select count(*) from user_credentials where user_id='u-legacy-orphan'", Integer.class));
            assertThrows(BusinessException.class, () -> upgraded.login("legacy-orphan", "123456"));
            assertNotNull(upgraded.login("user1", "legacy-private-password"));
        } finally { legacy.execute("shutdown"); }
    }

    @Test void jwtRejectsLegacyAndMalformedSignedClaimsAndRequiresAnActiveSession() throws Exception {
        JsonNode session = login("user1", "123456");
        String sid = jwt.verify(session.path("accessToken").asText()).sessionId();
        long now = Instant.now().getEpochSecond();
        ObjectNode header = mapper.createObjectNode().put("alg", "HS256").put("typ", "JWT");
        ObjectNode claims = mapper.createObjectNode().put("sub", "u1").put("role", "user").put("sid", sid).put("iat", now).put("exp", now + 7200);
        assertNotNull(jwt.verify(signed(header, claims)));
        List<ObjectNode> invalid = new ArrayList<>();
        ObjectNode missingSid = claims.deepCopy(); missingSid.remove("sid"); invalid.add(missingSid);
        invalid.add(claims.deepCopy().put("exp", Long.toString(now + 7200)));
        invalid.add(claims.deepCopy().put("exp", now));
        invalid.add(claims.deepCopy().put("exp", now + 7201));
        invalid.add(claims.deepCopy().put("iat", now + 10));
        invalid.add(claims.deepCopy().put("sub", ""));
        invalid.add(claims.deepCopy().put("role", "unknown"));
        for (ObjectNode payload : invalid) assertNull(jwt.verify(signed(header, payload)), payload.toString());
        assertNull(jwt.verify(signed(header.deepCopy().put("alg", "none"), claims)));
        assertNull(jwt.verify(signed(header.deepCopy().put("typ", "not-jwt"), claims)));
        assertNull(jwt.verify(signed(header.deepCopy().put("kid", "unexpected"), claims)));
        assertNull(jwt.verify(signedJson(mapper.writeValueAsString(header), mapper.writeValueAsString(claims) + " {}")));
        String duplicateSubject = mapper.writeValueAsString(claims).replaceFirst("\\{", "{\"sub\":\"someone-else\",");
        assertNull(jwt.verify(signedJson(mapper.writeValueAsString(header), duplicateSubject)));
        mvc.perform(get("/api/users/me").header("Authorization", "Bearer " + signed(header, missingSid))).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/users/me").header("Authorization", "Bearer " + signed(header, claims.deepCopy().put("sid", "not-a-real-session")))).andExpect(status().isUnauthorized());
    }

    @Test void uploadedCatalogImagesSurviveRestart() throws Exception {
        store.mutate(state -> {
            mutable(state, "RESTAURANTS", "r1").put("image", "/api/uploads/restaurant-upload");
            mutable(state, "DISHES", "d1").put("image", "/api/uploads/dish-upload");
            mutable(state, "GUIDES", "g1").put("coverImage", "/api/uploads/guide-upload");
        });
        store.init();
        assertEquals("/api/uploads/restaurant-upload", store.find("RESTAURANTS", "r1").path("image").asText());
        assertEquals("/api/uploads/dish-upload", store.find("DISHES", "d1").path("image").asText());
        assertEquals("/api/uploads/guide-upload", store.find("GUIDES", "g1").path("coverImage").asText());
    }

    private List<Object> concurrent(int size, Function<Integer, Object> operation) throws Exception {
        ExecutorService executor = Executors.newFixedThreadPool(size);
        CountDownLatch ready = new CountDownLatch(size), go = new CountDownLatch(1);
        try {
            List<Future<Object>> results = new ArrayList<>();
            for (int i = 0; i < size; i++) {
                int index = i;
                results.add(executor.submit(() -> { ready.countDown(); if (!go.await(10, TimeUnit.SECONDS)) throw new AssertionError("start timeout"); return operation.apply(index); }));
            }
            assertTrue(ready.await(10, TimeUnit.SECONDS)); go.countDown();
            List<Object> completed = new ArrayList<>();
            for (Future<Object> result : results) completed.add(result.get(20, TimeUnit.SECONDS));
            return completed;
        } finally { go.countDown(); executor.shutdownNow(); }
    }
    private String signed(ObjectNode header, ObjectNode body) throws Exception {
        return signedJson(mapper.writeValueAsString(header), mapper.writeValueAsString(body));
    }
    private String signedJson(String header, String body) throws Exception {
        Base64.Encoder encoder = Base64.getUrlEncoder().withoutPadding();
        String content = encoder.encodeToString(header.getBytes(StandardCharsets.UTF_8)) + "." + encoder.encodeToString(body.getBytes(StandardCharsets.UTF_8));
        Mac mac = Mac.getInstance("HmacSHA256"); mac.init(new SecretKeySpec(SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return content + "." + encoder.encodeToString(mac.doFinal(content.getBytes(StandardCharsets.UTF_8)));
    }
}
