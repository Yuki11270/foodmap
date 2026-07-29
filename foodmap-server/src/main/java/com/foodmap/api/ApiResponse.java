package com.foodmap.api;

import java.util.UUID;

public record ApiResponse<T>(int code, String message, T data, String requestId) {
    public static <T> ApiResponse<T> ok(T data) { return new ApiResponse<>(0, "success", data, shortId()); }
    public static <T> ApiResponse<T> fail(int code, String message) { return new ApiResponse<>(code, message, null, shortId()); }
    private static String shortId() { return UUID.randomUUID().toString().replace("-", "").substring(0, 16); }
}
