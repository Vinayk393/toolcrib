package com.toolcrib;

import java.util.Map;

final class ApiProblem extends RuntimeException {
    final int status;
    final String code;
    final Map<String, Object> details;
    ApiProblem(int status, String code, String message) { this(status, code, message, Map.of()); }
    ApiProblem(int status, String code, String message, Map<String, Object> details) {
        super(message); this.status = status; this.code = code; this.details = details;
    }
}
