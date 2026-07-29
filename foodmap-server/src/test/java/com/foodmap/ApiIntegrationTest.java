package com.foodmap;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest @AutoConfigureMockMvc
class ApiIntegrationTest {
    @Autowired MockMvc mvc; @Autowired ObjectMapper mapper;

    private String login(String username) throws Exception {
        String json=mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content("{\"username\":\""+username+"\",\"password\":\"123456\"}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.code").value(0)).andReturn().getResponse().getContentAsString();
        JsonNode body=mapper.readTree(json);return body.path("data").path("accessToken").asText();
    }
    @Test void publicCatalogAndRecommendationsAreAvailable() throws Exception {
        mvc.perform(get("/api/restaurants")).andExpect(status().isOk()).andExpect(jsonPath("$.data.total").value(12));
        mvc.perform(get("/api/recommendations/restaurants")).andExpect(status().isOk()).andExpect(jsonPath("$.data.strategy").value("hot")).andExpect(jsonPath("$.data.items").isArray());
    }
    @Test void authenticationAndRbacAreEnforced() throws Exception {
        String user=login("user1");
        mvc.perform(get("/api/users/me").header("Authorization","Bearer "+user)).andExpect(status().isOk()).andExpect(jsonPath("$.data.username").value("user1"));
        mvc.perform(get("/api/admin/audits").header("Authorization","Bearer "+user)).andExpect(status().isForbidden());
        mvc.perform(get("/api/admin/audits").header("Authorization","Bearer "+login("admin"))).andExpect(status().isOk());
    }
    @Test void promotionClaimIsAtomicAndLimited() throws Exception {
        String token=login("user3");String auth="Bearer "+token;
        mvc.perform(post("/api/promotions/p2/claim").header("Authorization",auth)).andExpect(status().isOk());
        mvc.perform(post("/api/promotions/p2/claim").header("Authorization",auth)).andExpect(status().isOk());
        mvc.perform(post("/api/promotions/p2/claim").header("Authorization",auth)).andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value("已达限领次数"));
    }
    @Test void anonymousWritesAreRejected() throws Exception {
        mvc.perform(post("/api/favorites").contentType(MediaType.APPLICATION_JSON).content("{\"type\":\"restaurant\",\"id\":\"r1\"}"))
            .andExpect(status().isForbidden());
    }
}
