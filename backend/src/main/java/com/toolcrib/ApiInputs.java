package com.toolcrib;

import java.time.Instant;
import java.util.UUID;
import jakarta.validation.constraints.*;

record EquipmentInput(@NotBlank @Size(max=40) String assetTag, @NotBlank @Size(max=160) String name,
                      @NotBlank @Size(max=80) String category, @NotNull @Size(max=4000) String description,
                      @Min(1) @Max(336) int maxLoanHours) {}
record ReservationInput(@NotNull UUID equipmentId, @NotNull Instant startAt, @NotNull Instant endAt,
                        @Size(max=240) String purpose) {}
record MaintenanceInput(@NotNull UUID equipmentId, @NotNull Instant startAt, @NotNull Instant endAt,
                        @NotBlank @Size(max=500) String reason) {}
