package com.foodmap.security;

import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.foodmap.api.BusinessException;
import com.foodmap.state.StateStore;
import jakarta.annotation.PostConstruct;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.security.MessageDigest;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;

@Service
public class AuthService {
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();
    private final StateStore store; private final JdbcTemplate jdbc; private final PasswordEncoder passwords; private final JwtService jwt;
    public AuthService(StateStore store, JdbcTemplate jdbc, PasswordEncoder passwords, JwtService jwt){this.store=store;this.jdbc=jdbc;this.passwords=passwords;this.jwt=jwt;}
    @PostConstruct void seedCredentials(){
        for(var user:store.array("USERS")){
            String id=user.path("id").asText();
            List<String> hashes=jdbc.query("select password_hash from user_credentials where user_id=?",(r,n)->r.getString(1),id);
            if(hashes.isEmpty()) jdbc.update("insert into user_credentials(user_id,password_hash) values(?,?)",id,passwords.encode("123456"));
            else if(isSeedAccount(id) && !hashes.get(0).startsWith("$2a$06$"))
                jdbc.update("update user_credentials set password_hash=? where user_id=?",passwords.encode("123456"),id);
        }
    }
    private boolean isSeedAccount(String id){return id.equals("admin")||id.equals("m1")||id.equals("m2")||id.matches("u(1|4|7|10)");}
    public Map<String,Object> login(String username,String password){
        ObjectNode u=store.findUserByUsername(username);
        if("disabled".equals(u.path("status").asText())) throw new BusinessException(403,"账号已被禁用，请联系平台");
        List<String> hashes=jdbc.query("select password_hash from user_credentials where user_id=?",(r,n)->r.getString(1),u.path("id").asText());
        if(hashes.isEmpty()||!passwords.matches(password,hashes.get(0))) throw new BusinessException(401,"用户名或密码错误");
        return tokens(u);
    }
    public Map<String,Object> register(ObjectNode body){
        String username=required(body,"username"), password=required(body,"password");
        if(username.length()<3||password.length()<6) throw new BusinessException(400,"用户名至少 3 位，密码至少 6 位");
        for(var n:store.array("USERS")) if(username.equalsIgnoreCase(n.path("username").asText())) throw new BusinessException(400,"用户名已存在");
        ObjectNode user=store.mutate(s->{
            ArrayNode users=(ArrayNode)s.withArray("USERS");
            String id="u"+(users.size()+1)+"_"+Long.toString(System.currentTimeMillis(),36);
            ObjectNode u=store.mapper().createObjectNode(); u.put("id",id).put("username",username).put("nickname",body.path("nickname").asText(username)).put("avatar","🙂").put("role","user").put("status","active");
            ObjectNode p=u.putObject("profile");p.put("cityId",1).putArray("districts").add(body.path("district").asText("wenhui"));
            p.put("priceMin",body.path("priceMin").asInt(0)).put("priceMax",body.path("priceMax").asInt(999));
            p.set("cuisines",body.path("cuisines").isArray()?body.path("cuisines"):store.mapper().createArrayNode());
            p.set("tastes",body.path("tastes").isArray()?body.path("tastes"):store.mapper().createArrayNode());
            p.set("avoids",body.path("avoids").isArray()?body.path("avoids"):store.mapper().createArrayNode());
            users.add(u); ObjectNode ud=s.with("USER_STATE").putObject(id);ud.putObject("favorites").putArray("restaurant");ud.with("favorites").putArray("dish");ud.with("favorites").putArray("guide");ud.putObject("likes").putArray("review");ud.with("likes").putArray("guide");ud.putArray("dislikes");ud.putArray("checkins");ud.putObject("claims");ud.putObject("couponCodes");ud.putArray("usedClaims");ud.putArray("history");return u;
        });
        jdbc.update("insert into user_credentials(user_id,password_hash) values(?,?)",user.path("id").asText(),passwords.encode(password));
        return tokens(user);
    }
    public Map<String,Object> refresh(String token){
        String hash=sha(token);List<String> ids=jdbc.query("select user_id from user_credentials where refresh_token_hash=? and refresh_expires_at>current_timestamp",(r,n)->r.getString(1),hash);
        if(ids.isEmpty()) throw new BusinessException(401,"刷新令牌无效或已过期"); return tokens(store.find("USERS",ids.get(0)));
    }
    public void changePassword(String userId,String currentPassword,String newPassword){
        if(newPassword==null||newPassword.length()<6) throw new BusinessException(400,"新密码至少 6 位");
        if(Objects.equals(currentPassword,newPassword)) throw new BusinessException(400,"新密码不能与当前密码相同");
        List<String> hashes=jdbc.query("select password_hash from user_credentials where user_id=?",(r,n)->r.getString(1),userId);
        if(hashes.isEmpty()||!passwords.matches(currentPassword,hashes.get(0))) throw new BusinessException(400,"当前密码不正确");
        jdbc.update("update user_credentials set password_hash=?,refresh_token_hash=null,refresh_expires_at=null where user_id=?",passwords.encode(newPassword),userId);
    }
    private Map<String,Object> tokens(ObjectNode user){
        byte[] tokenBytes=new byte[32];SECURE_RANDOM.nextBytes(tokenBytes);String raw=HexFormat.of().formatHex(tokenBytes);String id=user.path("id").asText();
        jdbc.update("update user_credentials set refresh_token_hash=?,refresh_expires_at=? where user_id=?",sha(raw),Timestamp.from(Instant.now().plusSeconds(30L*86400)),id);
        return Map.of("accessToken",jwt.issue(id,user.path("role").asText()),"refreshToken",raw,"expiresIn",7200,"user",user.deepCopy());
    }
    private String required(ObjectNode b,String k){String v=b.path(k).asText("").trim();if(v.isEmpty())throw new BusinessException(400,k+"不能为空");return v;}
    private String sha(String s){try{return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(s.getBytes()));}catch(Exception e){throw new IllegalStateException(e);}}
}
