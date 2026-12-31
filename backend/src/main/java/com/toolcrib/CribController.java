package com.toolcrib;

import java.time.Instant;
import java.util.*;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
class CribController {
    private final CribService service;
    CribController(CribService service) { this.service=service; }
    @GetMapping("/health") Map<String,String> health() { return Map.of("status","ok"); }
    @GetMapping("/equipment") List<Map<String,Object>> equipment(@RequestParam(required=false) Integer durationMinutes) { return service.catalog(durationMinutes); }
    @GetMapping("/equipment/{id}") Map<String,Object> detail(@PathVariable UUID id,@RequestParam(required=false) Integer durationMinutes) { return service.detail(id,durationMinutes); }
    @PostMapping("/organizer/equipment") @ResponseStatus(HttpStatus.CREATED)
    Map<String,Object> createEquipment(@RequestBody @Valid EquipmentInput input,Authentication auth) { return service.createEquipment(input,auth); }
    @PutMapping("/organizer/equipment/{id}") Map<String,Object> editEquipment(@PathVariable UUID id,@RequestBody @Valid EquipmentInput input,Authentication auth) { return service.updateEquipment(id,input,auth); }
    @DeleteMapping("/organizer/equipment/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    void archive(@PathVariable UUID id,Authentication auth) { service.archiveEquipment(id,auth); }
    @GetMapping("/calendar") Map<String,Object> calendar(@RequestParam Instant start,@RequestParam Instant end,Authentication auth) { return service.calendar(start,end,auth); }
    @GetMapping("/reservations/mine") List<Map<String,Object>> mine(Authentication auth) { return service.mine(auth); }
    @PostMapping("/reservations") @ResponseStatus(HttpStatus.CREATED)
    Map<String,Object> reserve(@RequestBody @Valid ReservationInput input,Authentication auth) { return service.reserve(input,auth); }
    @PostMapping("/reservations/{id}/cancel") Map<String,Object> cancel(@PathVariable UUID id,Authentication auth) { return service.cancel(id,auth); }
    @PostMapping("/organizer/reservations/{id}/pickup") Map<String,Object> pickup(@PathVariable UUID id,Authentication auth) { return service.pickup(id,auth); }
    @PostMapping("/reservations/{id}/return") Map<String,Object> giveBack(@PathVariable UUID id,Authentication auth) { return service.giveBack(id,auth); }
    @PostMapping("/maintenance") @ResponseStatus(HttpStatus.CREATED)
    Map<String,Object> maintenance(@RequestBody @Valid MaintenanceInput input,Authentication auth) { return service.createMaintenance(input,auth); }
    @PostMapping("/maintenance/{id}/resolve") Map<String,Object> resolve(@PathVariable UUID id,Authentication auth) { return service.resolveMaintenance(id,auth); }
    @GetMapping("/maintenance") List<Map<String,Object>> maintenance(Authentication auth) { return service.maintenance(auth); }
    @GetMapping("/organizer/pickups") List<Map<String,Object>> pickups(Authentication auth) { return service.organizerReservations(false,auth); }
    @GetMapping("/organizer/overdue") List<Map<String,Object>> overdue(Authentication auth) { return service.organizerReservations(true,auth); }
}
