package com.foodmap.api;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.security.authorization.AuthorizationDeniedException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

@RestControllerAdvice
public class GlobalExceptionHandler {
    @ExceptionHandler(AuthorizationDeniedException.class)
    ResponseEntity<ApiResponse<Void>> denied(AuthorizationDeniedException e) {
        return ResponseEntity.status(403).body(ApiResponse.fail(403, "没有访问该资源的权限"));
    }
    @ExceptionHandler(BusinessException.class)
    ResponseEntity<ApiResponse<Void>> business(BusinessException e) {
        int status = e.code() == 404 ? 404 : e.code() == 401 ? 401 : e.code() == 403 ? 403 : 400;
        return ResponseEntity.status(status).body(ApiResponse.fail(e.code(), e.getMessage()));
    }
    @ExceptionHandler(NoResourceFoundException.class)
    ResponseEntity<ApiResponse<Void>> notFound(NoResourceFoundException e) {
        return ResponseEntity.status(404).body(ApiResponse.fail(404, "资源不存在"));
    }
    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<ApiResponse<Void>> validation(MethodArgumentNotValidException e) {
        return ResponseEntity.badRequest().body(ApiResponse.fail(400, e.getBindingResult().getAllErrors().get(0).getDefaultMessage()));
    }
    @ExceptionHandler(Exception.class)
    ResponseEntity<ApiResponse<Void>> general(Exception e) {
        return ResponseEntity.internalServerError().body(ApiResponse.fail(500, e.getMessage()));
    }
}
