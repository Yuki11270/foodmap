package com.foodmap.api;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.foodmap.domain.MediaService;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/uploads")
public class MediaController {
    private final MediaService media;
    public MediaController(MediaService media) { this.media = media; }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    ApiResponse<ObjectNode> upload(Authentication authentication, @RequestPart("file") MultipartFile file) {
        return ApiResponse.ok(media.upload(authentication.getName(), file));
    }

    @GetMapping("/{id}")
    ResponseEntity<byte[]> image(@PathVariable String id, Authentication authentication) {
        MediaService.ImageContent image = media.read(id, authentication);
        // Visibility is checked on every request, including content taken down after previous publication.
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(image.mimeType()))
                .cacheControl(CacheControl.noStore()).header("X-Content-Type-Options", "nosniff")
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + image.filename() + "\"")
                .body(image.bytes());
    }

    @DeleteMapping("/{id}")
    ApiResponse<Boolean> delete(@PathVariable String id, Authentication authentication) {
        media.delete(authentication.getName(), id);
        return ApiResponse.ok(true);
    }
}
