package com.pavlent1yy.gradinator.controller;

import com.pavlent1yy.gradinator.dto.DayScheduleResponse;
import com.pavlent1yy.gradinator.dto.WeekDayResponse;
import com.pavlent1yy.gradinator.enums.WeekType;
import com.pavlent1yy.gradinator.service.QueryService;
import com.pavlent1yy.gradinator.service.WeekService;
import lombok.AllArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.time.temporal.TemporalAdjusters;
import java.util.List;
import java.util.Map;
import java.util.stream.IntStream;

@RestController
@RequestMapping("/api/schedule")
@AllArgsConstructor
public class ScheduleController {

    private final QueryService queryService;
    private final WeekService weekService;
    private static final int MAX_GROUP_LENGTH = 30;
    private static final long HISTORY_DAYS = 90;
    private static final long FUTURE_DAYS = 30;
    private static final int STUDY_DAYS = 6;

    @GetMapping("/dates")
    public List<LocalDate> getAvailableDates() {
        LocalDate today = LocalDate.now();
        return queryService.getAvailableDates(today.minusDays(HISTORY_DAYS), today.plusDays(FUTURE_DAYS));
    }

    @GetMapping
    public ResponseEntity<?> getSchedule(
            @RequestParam(required = false) String group,
            @RequestParam(required = false) String date) {
        LocalDate target;
        try {
            target = date == null
                    ? LocalDate.now()
                    : resolveDate(date);
        } catch (DateTimeParseException e) {
            return ResponseEntity.badRequest()
                    .body(Map.of(
                            "error",
                            "Некорректная дата, ожидается yyyy-MM-dd"
                    ));
        }

        if (!isDateAllowed(target)) {
            return ResponseEntity.badRequest()
                    .body(Map.of(
                            "error",
                            "Дата находится вне допустимого диапазона"
                    ));
        }

        return respondForDate(group, target);
    }

    @GetMapping("/week")
    public ResponseEntity<?> getWeek(
            @RequestParam String group,
            @RequestParam(required = false) String date) {
        LocalDate target;
        try {
            target = date == null ? LocalDate.now() : resolveDate(date);
        } catch (DateTimeParseException e) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", "Некорректная дата, ожидается yyyy-MM-dd"));
        }

        String trimmedGroup = group.trim();
        if (trimmedGroup.isEmpty() || trimmedGroup.length() > MAX_GROUP_LENGTH) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", "Некорректное название группы"));
        }

        LocalDate monday = target.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));

        List<WeekDayResponse> week = IntStream.range(0, STUDY_DAYS)
                .mapToObj(monday::plusDays)
                .map(day -> new WeekDayResponse(
                        day,
                        isDateAllowed(day)
                                ? queryService.getScheduleForGroup(trimmedGroup, day).orElse(null)
                                : null
                ))
                .toList();

        return ResponseEntity.ok(week);
    }

    @GetMapping("/today")
    public ResponseEntity<?> getToday(@RequestParam(required = false) String group) {
        return respondForDate(group, LocalDate.now());
    }

    @GetMapping("/tomorrow")
    public ResponseEntity<?> getTomorrow(@RequestParam(required = false) String group) {
        return respondForDate(group, LocalDate.now().plusDays(1));
    }

    @GetMapping("/yesterday")
    public ResponseEntity<?> getYesterday(@RequestParam(required = false) String group) {
        return respondForDate(group, LocalDate.now().minusDays(1));
    }


    @GetMapping("/current-weektype")
    public ResponseEntity<?> getCurrentWeekType() {
        WeekType type = weekService.getCurrentWeekType();
        String label = type == WeekType.NUMERATOR ? "Числитель" : "Знаменатель";
        return ResponseEntity.ok(Map.of("weekType", type, "label", label));
    }

    private ResponseEntity<?> respondForDate(String group, LocalDate date) {
        if (group == null || group.isBlank()) {
            Map<String, DayScheduleResponse> all =
                    queryService.getScheduleForAllGroups(date);

            if (all.isEmpty() && !weekService.isDayOff(date)) {
                return ResponseEntity.status(404)
                        .body(Map.of(
                                "error",
                                "Снапшот на дату " + date + " ещё не посчитан"
                        ));
            }

            return ResponseEntity.ok(all);
        }

        String trimmedGroup = group.trim();

        if (trimmedGroup.length() > MAX_GROUP_LENGTH) {
            return ResponseEntity.badRequest()
                    .body(Map.of(
                            "error",
                            "Некорректное название группы"
                    ));
        }

        return queryService.getScheduleForGroup(trimmedGroup, date)
                .<ResponseEntity<?>>map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.status(404)
                        .body(Map.of(
                                "error",
                                "Нет актуальных данных для группы '" +
                                        trimmedGroup +
                                        "' на " + date
                        )));
    }

    private LocalDate resolveDate(String date) {
        return switch (date) {
            case "today" -> LocalDate.now();
            case "tomorrow" -> LocalDate.now().plusDays(1);
            case "yesterday" -> LocalDate.now().minusDays(1);
            default -> LocalDate.parse(date);
        };
    }

    private boolean isDateAllowed(LocalDate date) {
        LocalDate now = LocalDate.now();

        return !date.isBefore(now.minusDays(HISTORY_DAYS))
                && !date.isAfter(now.plusDays(FUTURE_DAYS));
    }
}
