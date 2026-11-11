package com.foodmap.domain;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.foodmap.api.BusinessException;
import com.foodmap.state.StateStore;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.MemoryCacheImageInputStream;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.ArrayList;

/** Authenticated image storage. Files are never exposed through the static resource handler. */
@Service
public class MediaService {
    private static final Logger LOG = LoggerFactory.getLogger(MediaService.class);
    public static final String URL_PREFIX = "/api/uploads/";
    private static final int MAX_BYTES = 5 * 1024 * 1024;
    private static final long MAX_PIXELS = 16_000_000L;
    private static final int MAX_FILES_PER_USER = 100;
    private static final long MAX_BYTES_PER_USER = 100L * 1024 * 1024;
    private static final long UNBOUND_RETENTION_MILLIS = 24L * 60 * 60 * 1000;
    private static final List<String> CONTENT_COLLECTIONS = List.of("RESTAURANTS", "DISHES", "REVIEWS", "GUIDES");
    private final StateStore store;
    private final Path directory;

    public MediaService(StateStore store, @Value("${foodmap.upload-directory:../foodmap-data/uploads}") String directory) {
        this.store = store;
        this.directory = Path.of(directory).toAbsolutePath().normalize();
    }

    public ObjectNode upload(String uid, MultipartFile file) {
        if (file == null || file.isEmpty()) throw invalid("请选择 JPEG 或 PNG 图片");
        if (file.getSize() > MAX_BYTES) throw new BusinessException(413, "单张图片不能超过 5MB");
        EncodedImage image = decode(file);
        purgeExpiredUnbound(uid);
        String id = UUID.randomUUID().toString().replace("-", "");
        String filename = id + "." + image.extension();
        Path target = filePath(filename);
        ObjectNode record = store.mapper().createObjectNode();
        record.put("id", id).put("ownerId", uid).put("filename", filename).put("url", URL_PREFIX + id)
                .put("mimeType", image.mimeType()).put("width", image.width()).put("height", image.height())
                .put("size", image.bytes().length).put("createdAt", System.currentTimeMillis());
        boolean[] created = { false };
        try {
            return store.mutate(state -> {
                ObjectNode user = find(state, "USERS", uid);
                if (user == null || !"active".equals(user.path("status").asText())) throw new BusinessException(401, "请重新登录");
                int count = 0;
                long bytes = 0;
                for (JsonNode media : state.path("MEDIA")) {
                    if (uid.equals(media.path("ownerId").asText())) { count++; bytes += media.path("size").asLong(); }
                }
                if (count >= MAX_FILES_PER_USER || bytes + image.bytes().length > MAX_BYTES_PER_USER) {
                    throw new BusinessException(409, "图片空间已满（最多 100 张、合计 100MB），请先删除未使用的图片");
                }
                try {
                    Files.createDirectories(directory);
                    try (OutputStream output = Files.newOutputStream(target, StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE)) {
                        created[0] = true;
                        output.write(image.bytes());
                    }
                } catch (IOException e) { throw new IllegalStateException("保存图片文件失败", e); }
                state.withArray("MEDIA").add(record);
                ObjectNode result = record.deepCopy();
                result.remove(List.of("ownerId", "filename", "createdAt"));
                return result;
            });
        } catch (RuntimeException e) {
            if (created[0]) try { Files.deleteIfExists(target); } catch (IOException cleanup) { e.addSuppressed(cleanup); }
            throw e;
        }
    }

    private void purgeExpiredUnbound(String uid) {
        long cutoff = System.currentTimeMillis() - UNBOUND_RETENTION_MILLIS;
        List<String> filenames = store.mutate(state -> {
            List<String> expired = new ArrayList<>();
            ArrayNode media = state.withArray("MEDIA");
            for (int i = media.size() - 1; i >= 0; i--) {
                JsonNode item = media.get(i);
                String id = item.path("id").asText();
                if (uid.equals(item.path("ownerId").asText()) && item.path("createdAt").asLong() < cutoff
                        && !anyReference(state, URL_PREFIX + id)) {
                    expired.add(item.path("filename").asText());
                    media.remove(i);
                }
            }
            return expired;
        });
        // Metadata commits first; a failed disk cleanup cannot expose an abandoned file again.
        for (String filename : filenames) {
            try { Files.deleteIfExists(filePath(filename)); }
            catch (RuntimeException | IOException e) { LOG.warn("Could not remove expired upload {}", filename, e); }
        }
    }

    public ImageContent read(String id, Authentication authentication) {
        requireId(id);
        ObjectNode state = store.snapshot();
        ObjectNode media = find(state, "MEDIA", id);
        if (media == null) throw missing();
        ObjectNode user = currentUser(state, authentication);
        boolean owner = user != null && user.path("id").asText().equals(media.path("ownerId").asText());
        boolean admin = user != null && "admin".equals(user.path("role").asText());
        String url = URL_PREFIX + id;
        if (!owner && !admin && !publicReference(state, url) && !merchantReference(state, user, url)) throw missing();
        try {
            Path path = filePath(media.path("filename").asText());
            if (!Files.isRegularFile(path) || Files.isSymbolicLink(path)) throw missing();
            return new ImageContent(Files.readAllBytes(path), media.path("mimeType").asText(), media.path("filename").asText());
        } catch (IOException e) { throw new IllegalStateException("读取图片失败", e); }
    }

    public void delete(String uid, String id) {
        requireId(id);
        // Holding the StateStore mutation lock prevents a concurrent content write from binding a removed image.
        ObjectNode removed = store.mutate(state -> {
            ObjectNode media = find(state, "MEDIA", id);
            if (media == null) throw missing();
            ObjectNode user = find(state, "USERS", uid);
            if (user == null || (!uid.equals(media.path("ownerId").asText()) && !"admin".equals(user.path("role").asText()))) throw missing();
            if (anyReference(state, URL_PREFIX + id)) throw new BusinessException(409, "图片已被内容引用，请先移除引用");
            ArrayNode items = state.withArray("MEDIA");
            for (int i = 0; i < items.size(); i++) if (id.equals(items.get(i).path("id").asText())) { items.remove(i); break; }
            return media.deepCopy();
        });
        try { Files.deleteIfExists(filePath(removed.path("filename").asText())); }
        catch (IOException e) { throw new IllegalStateException("图片已解除访问，但文件清理失败", e); }
    }

    public void validateImages(ObjectNode state, String uid, ObjectNode item, ObjectNode previous) {
        if (item.has("imageUrls")) {
            JsonNode urls = item.path("imageUrls");
            if (!urls.isArray() || urls.size() > 9) throw invalid("每篇内容最多上传 9 张图片");
            Set<String> seen = new HashSet<>();
            for (JsonNode value : urls) {
                if (!value.isTextual() || !seen.add(value.asText())) throw invalid("图片地址无效或重复");
                validateReference(state, uid, value.asText(), previous, false);
            }
            item.put("images", urls.size());
        }
        for (String field : List.of("image", "coverImage")) {
            if (!item.has(field)) continue;
            if (!item.path(field).isTextual()) throw invalid("图片地址格式无效");
            if (!item.path(field).asText().isBlank()) validateReference(state, uid, item.path(field).asText(), previous, false);
        }
    }

    public void validateAvatar(ObjectNode state, String uid, JsonNode avatar, ObjectNode previous) {
        if (!avatar.isTextual()) throw invalid("头像格式无效");
        String value = avatar.asText();
        if (previous != null && avatar.equals(previous.path("avatar"))) return;
        if (value.isEmpty()) return;
        // Existing emoji avatars remain supported; new files go through the authenticated upload endpoint.
        boolean emoji = value.codePointCount(0, value.length()) <= 16 && value.codePoints().allMatch(c -> c >= 0x2000);
        if (!emoji) validateReference(state, uid, value, previous, true);
    }

    private void validateReference(ObjectNode state, String uid, String url, ObjectNode previous, boolean avatar) {
        if (url.startsWith(URL_PREFIX)) {
            String id = url.substring(URL_PREFIX.length());
            requireId(id);
            ObjectNode media = find(state, "MEDIA", id);
            if (media == null) throw invalid("图片不存在，请重新上传");
            if (!uid.equals(media.path("ownerId").asText()) && (previous == null || !references(previous, url))) {
                throw new BusinessException(403, "只能引用自己上传的图片");
            }
            return;
        }
        String builtin = avatar ? "assets/(?:food|test-avatars)/[a-zA-Z0-9/_-]+\\.(?:jpg|jpeg|png)" : "assets/food/[a-zA-Z0-9/_-]+\\.(?:jpg|jpeg|png)";
        if (!url.matches(builtin) || !new ClassPathResource("static/" + url).exists()) throw invalid("请使用本地素材或已上传的图片");
    }

    private boolean publicReference(ObjectNode state, String url) {
        for (JsonNode user : state.path("USERS")) {
            if ("active".equals(user.path("status").asText()) && url.equals(user.path("avatar").asText())) return true;
        }
        for (String collection : CONTENT_COLLECTIONS) {
            for (JsonNode item : state.path(collection)) {
                if (references(item, url) && VisibilityService.isPublic(state, collection, item)) return true;
            }
        }
        return false;
    }

    private boolean merchantReference(ObjectNode state, ObjectNode user, String url) {
        if (user == null || !"merchant".equals(user.path("role").asText())) return false;
        String merchantId = user.path("merchantId").asText("");
        for (JsonNode review : state.path("REVIEWS")) {
            if (!"approved".equals(review.path("auditStatus").asText()) || !references(review, url)) continue;
            ObjectNode restaurant = find(state, "RESTAURANTS", review.path("restaurantId").asText());
            if (restaurant != null && !merchantId.isBlank() && merchantId.equals(restaurant.path("merchantId").asText())) return true;
        }
        return false;
    }

    private boolean anyReference(ObjectNode state, String url) {
        for (JsonNode user : state.path("USERS")) if (url.equals(user.path("avatar").asText())) return true;
        for (String collection : CONTENT_COLLECTIONS) for (JsonNode item : state.path(collection)) if (references(item, url)) return true;
        return false;
    }

    private boolean references(JsonNode item, String url) {
        for (String field : List.of("image", "coverImage", "avatar")) if (url.equals(item.path(field).asText())) return true;
        for (JsonNode image : item.path("imageUrls")) if (url.equals(image.asText())) return true;
        return false;
    }

    private ObjectNode currentUser(ObjectNode state, Authentication authentication) {
        if (authentication == null) return null;
        ObjectNode user = find(state, "USERS", authentication.getName());
        return user != null && "active".equals(user.path("status").asText()) ? user : null;
    }

    private ObjectNode find(ObjectNode state, String collection, String id) {
        for (JsonNode item : state.path(collection)) if (id.equals(item.path("id").asText())) return (ObjectNode) item;
        return null;
    }

    private EncodedImage decode(MultipartFile file) {
        try (InputStream input = file.getInputStream()) {
            byte[] original = input.readNBytes(MAX_BYTES + 1);
            if (original.length > MAX_BYTES) throw new BusinessException(413, "单张图片不能超过 5MB");
            try (MemoryCacheImageInputStream imageInput = new MemoryCacheImageInputStream(new ByteArrayInputStream(original))) {
                Iterator<ImageReader> readers = ImageIO.getImageReaders(imageInput);
                if (!readers.hasNext()) throw invalid("文件不是有效的 JPEG 或 PNG 图片");
                ImageReader reader = readers.next();
                try {
                    String format = reader.getFormatName();
                    boolean png = "png".equalsIgnoreCase(format);
                    if (!png && !"jpeg".equalsIgnoreCase(format) && !"jpg".equalsIgnoreCase(format)) throw invalid("仅支持 JPEG 和 PNG 图片");
                    reader.setInput(imageInput, true, true);
                    int width = reader.getWidth(0), height = reader.getHeight(0);
                    if (width < 1 || height < 1 || (long) width * height > MAX_PIXELS) throw invalid("图片总像素不能超过 1600 万");
                    BufferedImage decoded = reader.read(0);
                    if (decoded == null) throw invalid("图片解码失败");
                    BufferedImage clean = new BufferedImage(width, height, png ? BufferedImage.TYPE_INT_ARGB : BufferedImage.TYPE_INT_RGB);
                    Graphics2D graphics = clean.createGraphics();
                    try { graphics.drawImage(decoded, 0, 0, null); } finally { graphics.dispose(); decoded.flush(); }
                    ByteArrayOutputStream output = new ByteArrayOutputStream();
                    try {
                        if (!ImageIO.write(clean, png ? "png" : "jpeg", output)) throw invalid("图片编码失败");
                    } finally { clean.flush(); }
                    byte[] bytes = output.toByteArray();
                    if (bytes.length > MAX_BYTES) throw new BusinessException(413, "图片处理后超过 5MB，请压缩后重试");
                    return new EncodedImage(bytes, png ? "png" : "jpg", png ? "image/png" : "image/jpeg", width, height);
                } finally { reader.dispose(); }
            }
        } catch (IOException e) { throw invalid("图片损坏或无法解码，请重新选择"); }
    }

    private Path filePath(String filename) {
        if (!filename.matches("[a-f0-9]{32}\\.(?:png|jpg)")) throw missing();
        Path path = directory.resolve(filename).normalize();
        if (!path.startsWith(directory)) throw missing();
        return path;
    }
    private void requireId(String id) { if (id == null || !id.matches("[a-f0-9]{32}")) throw missing(); }
    private BusinessException missing() { return new BusinessException(404, "图片不存在或暂无查看权限"); }
    private BusinessException invalid(String message) { return new BusinessException(400, message); }
    private record EncodedImage(byte[] bytes, String extension, String mimeType, int width, int height) {}
    public record ImageContent(byte[] bytes, String mimeType, String filename) {}
}
