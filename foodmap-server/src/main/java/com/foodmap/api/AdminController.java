package com.foodmap.api;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.foodmap.domain.DomainService;
import com.foodmap.state.StateStore;
import com.foodmap.security.AuthService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController @RequestMapping("/api/admin") @PreAuthorize("hasRole('ADMIN')")
public class AdminController {
    private final DomainService d;private final StateStore s;private final AuthService auth;public AdminController(DomainService d,StateStore s,AuthService auth){this.d=d;this.s=s;this.auth=auth;}
    @GetMapping("/audits") ApiResponse<?> audits(){return ApiResponse.ok(s.snapshot());}
    @PostMapping("/audits/{type}/{id}") ApiResponse<?> audit(Authentication a,@PathVariable String type,@PathVariable String id,@RequestBody ObjectNode b){d.audit(a.getName(),type,id,b.path("approve").asBoolean(),b.path("reason").asText(""));return ApiResponse.ok(true);}
    @GetMapping("/merchants") ApiResponse<?> merchants(){return ApiResponse.ok(s.array("MERCHANT_APPS"));}
    @PostMapping("/merchants/{id}/audit") ApiResponse<?> merchantAudit(Authentication a,@PathVariable String id,@RequestBody ObjectNode b){d.audit(a.getName(),"merchant",id,b.path("approve").asBoolean(),b.path("reason").asText(""));return ApiResponse.ok(true);}
    @PutMapping("/users/{id}/status") ApiResponse<?> userStatus(@PathVariable String id,@RequestBody ObjectNode b){auth.userStatus(id,b.path("status").asText());return ApiResponse.ok(true);}
    @PostMapping("/tags") ApiResponse<?> addTag(@RequestBody ObjectNode b){d.tags(b.path("type").asText(),b.path("value").asText(),true);return ApiResponse.ok(true);}
    @DeleteMapping("/tags") ApiResponse<?> delTag(@RequestBody ObjectNode b){d.tags(b.path("type").asText(),b.path("value").asText(),false);return ApiResponse.ok(true);}
    @PostMapping("/announcements") ApiResponse<?> addAnnouncement(@RequestBody ObjectNode b){return ApiResponse.ok(d.saveAnnouncement(null,b));}
    @PutMapping("/announcements/{id}") ApiResponse<?> editAnnouncement(@PathVariable String id,@RequestBody ObjectNode b){return ApiResponse.ok(d.saveAnnouncement(id,b));}
    @PutMapping("/announcements/{id}/status") ApiResponse<?> announcementStatus(@PathVariable String id,@RequestBody ObjectNode b){return ApiResponse.ok(d.announcementStatus(id,b.path("status").asText()));}
    @DeleteMapping("/announcements/{id}") ApiResponse<?> archiveAnnouncement(@PathVariable String id){d.archiveAnnouncement(id);return ApiResponse.ok(true);}
}
