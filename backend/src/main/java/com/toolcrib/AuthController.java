package com.toolcrib;

import java.util.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/auth")
class AuthController {
    private final JdbcTemplate jdbc;
    private final PasswordEncoder passwords;
    AuthController(JdbcTemplate jdbc, PasswordEncoder passwords) { this.jdbc = jdbc; this.passwords = passwords; }

    record Registration(@NotBlank @Email @Size(max=254) String email,
                        @NotBlank @Size(min=12,max=72) String password,
                        @NotBlank @Size(max=120) String displayName) {}

    @GetMapping("/csrf") Map<String, String> csrf(CsrfToken token) {
        return Map.of("headerName", token.getHeaderName(), "cookieName", "XSRF-TOKEN");
    }

    @PostMapping("/register") @ResponseStatus(HttpStatus.CREATED) @Transactional
    Map<String, Object> register(@RequestBody @Valid Registration body) {
        // BCrypt has a 72-byte limit, which can be reached before 72 Unicode characters.
        if (body.password().getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 72)
            throw new IllegalArgumentException("Password must be at most 72 UTF-8 bytes.");
        UUID id = UUID.randomUUID();
        String email = body.email().strip().toLowerCase(Locale.ROOT);
        jdbc.update("INSERT INTO users(id,email,password_hash,display_name,role) VALUES (?,?,?,?,'MEMBER')",
            id, email, passwords.encode(body.password()), body.displayName().strip());
        return Map.of("id", id, "email", email, "role", "MEMBER");
    }

    @GetMapping("/me") Map<String, Object> me(Authentication auth) {
        return Map.of("email", auth.getName(), "roles", auth.getAuthorities().stream().map(Object::toString).toList());
    }
}
