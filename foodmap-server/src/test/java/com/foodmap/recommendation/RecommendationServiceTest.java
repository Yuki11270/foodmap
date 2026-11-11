package com.foodmap.recommendation;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.foodmap.api.RecommendationService;
import com.foodmap.state.StateStore;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class RecommendationServiceTest {
    @Test void snapshotMutationInvalidatesCacheAndResponsesDoNotExposeNeighbors() throws Exception {
        ObjectMapper mapper = new ObjectMapper();
        ObjectNode state = (ObjectNode) mapper.readTree("{\"USERS\":[{\"id\":\"private-target\",\"role\":\"user\",\"status\":\"active\",\"profile\":{}},{\"id\":\"private-neighbor\",\"role\":\"user\",\"status\":\"active\",\"profile\":{}}],\"RESTAURANTS\":[{\"id\":\"r1\",\"name\":\"A\",\"status\":\"open\"},{\"id\":\"r2\",\"name\":\"B\",\"status\":\"open\"}],\"DISHES\":[],\"BEHAVIORS\":[],\"USER_STATE\":{}}");
        StateStore store = mock(StateStore.class); when(store.mapper()).thenReturn(mapper); when(store.snapshot()).thenAnswer(i -> state.deepCopy());
        RecommendationService service = new RecommendationService(store);
        ObjectNode first = service.home("private-target", 6, 4); assertEquals(2, first.path("restaurants").size());
        assertEquals("cold_start", first.path("strategy").asText());
        ((ObjectNode) state.withArray("RESTAURANTS").get(0)).put("status", "closed");
        ObjectNode second = service.home("private-target", 6, 4); assertEquals(1, second.path("restaurants").size());
        assertEquals("r2", second.path("restaurants").get(0).path("item").path("id").asText());
        assertFalse(second.toString().contains("private-neighbor")); assertFalse(second.toString().contains("private-target"));
        assertFalse(second.has("BEHAVIORS")); assertFalse(second.has("USER_STATE"));
    }
}
