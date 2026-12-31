package com.toolcrib;

import java.util.Map;
import org.postgresql.util.PSQLException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;

@RestControllerAdvice
class ApiErrors {
    @ExceptionHandler(ApiProblem.class)
    ResponseEntity<Map<String, Object>> problem(ApiProblem ex) {
        Map<String,Object> body = new java.util.LinkedHashMap<>(ex.details);
        body.put("code",ex.code); body.put("message",ex.getMessage());
        return ResponseEntity.status(ex.status).body(body);
    }
    @ExceptionHandler({org.springframework.web.method.annotation.MethodArgumentTypeMismatchException.class,
        org.springframework.http.converter.HttpMessageNotReadableException.class})
    ResponseEntity<Map<String,String>> malformed(Exception ex) {
        return ResponseEntity.badRequest().body(Map.of("code","VALIDATION_ERROR","message","Check request parameters and JSON values."));
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    ResponseEntity<Map<String, String>> integrity(DataIntegrityViolationException ex) {
        Throwable cause = ex;
        while (cause != null) {
            if (cause instanceof PSQLException pg) {
                String constraint = pg.getServerErrorMessage() == null ? null : pg.getServerErrorMessage().getConstraint();
                String code = DatabaseConflicts.code(pg.getSQLState(), constraint);
                if (code != null) return ResponseEntity.status(409).body(Map.of("code", code, "message", message(code)));
                break;
            }
            cause = cause.getCause();
        }
        return ResponseEntity.internalServerError().body(Map.of("code", "INTERNAL_ERROR", "message", "Unable to complete the request."));
    }
    @ExceptionHandler({IllegalArgumentException.class, MethodArgumentNotValidException.class})
    ResponseEntity<Map<String, String>> invalid(Exception ex) {
        return ResponseEntity.badRequest().body(Map.of("code", "VALIDATION_ERROR", "message", "Check the supplied values and try again."));
    }
    private static String message(String code) {
        return switch (code) {
            case "RESERVATION_OVERLAP" -> "This item is already reserved during that time.";
            case "EQUIPMENT_CURRENTLY_CHECKED_OUT" -> "This item has not yet been returned.";
            case "EMAIL_ALREADY_EXISTS" -> "An account with that email already exists.";
            case "ASSET_TAG_ALREADY_EXISTS" -> "That asset tag is already in use.";
            default -> "The request conflicts with an existing record.";
        };
    }
}
