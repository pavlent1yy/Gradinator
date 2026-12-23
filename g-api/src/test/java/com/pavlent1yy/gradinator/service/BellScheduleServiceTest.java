package com.pavlent1yy.gradinator.service;

import com.pavlent1yy.gradinator.dto.BellTiming;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import tools.jackson.databind.json.JsonMapper;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class BellScheduleServiceTest {
    private static final LocalDate MONDAY = LocalDate.of(2026, 12, 21);
    private static final LocalDate SATURDAY = LocalDate.of(2026, 12, 19);
    private final Path config = Files.exists(Path.of("bells.yaml")) ? Path.of("bells.yaml") : Path.of("..", "bells.yaml");
    private BellScheduleService service;

    @TempDir
    Path temporary;

    @BeforeEach
    void setUp() throws Exception {
        service = new BellScheduleService(config.toString(), JsonMapper.builder().build());
    }

    private List<String> times(BellTiming timing) {
        return timing.segments().stream().map(segment -> segment.start().toLocalTime() + "–" + segment.end().toLocalTime()).toList();
    }

    @Test
    void resolvesCampusOfEachLessonAndKeepsInternalBreak() {
        assertThat(times(service.resolve("ИС1-33", MONDAY, 2, List.of("М106"))))
                .containsExactly("11:00–11:45", "12:25–13:10");
        assertThat(times(service.resolve("ИС1-33", MONDAY, 2, List.of("Б201")))).containsExactly("11:00–12:30");
        assertThat(service.resolve("ИС1-33", MONDAY, 2, List.of("М106")).segments().get(0).start().getOffset().toString()).isEqualTo("+03:00");
    }

    @Test
    void supportsZeroPairAndNonNinetyMinuteLessons() {
        assertThat(times(service.resolve("ИС1-33", MONDAY, 0, List.of("А101")))).containsExactly("08:00–09:10");
        assertThat(times(service.resolve("ИС1-33", MONDAY, 6, List.of("А101")))).containsExactly("18:45–19:55");
    }

    @Test
    void saturdayIsDifferentForEachCampus() {
        assertThat(times(service.resolve("A", SATURDAY, 5, List.of("А101")))).containsExactly("16:45–18:15");
        assertThat(times(service.resolve("A", SATURDAY, 5, List.of("Ф101")))).containsExactly("16:45–18:15");
        assertThat(times(service.resolve("A", SATURDAY, 5, List.of("Т101")))).containsExactly("16:40–18:10");
        assertThat(service.resolve("A", SATURDAY, 6, List.of("А101"))).isNull();
        assertThat(service.resolve("A", SATURDAY, 0, List.of("А101"))).isNull();
    }

    @Test
    void fFirstYearUsesItsOwnSecondPairAndConfigurableCommonLaterPairs() {
        assertThat(times(service.resolve("ЮР 1-11", MONDAY, 2, List.of("Ф101"))))
                .containsExactly("11:00–11:45", "12:30–13:15");
        assertThat(times(service.resolve("ЮР1-11", MONDAY, 3, List.of("Ф101")))).containsExactly("13:25–14:55");
        assertThat(times(service.resolve("ЮР1-21", MONDAY, 2, List.of("Ф101")))).containsExactly("11:00–12:30");
        assertThat(service.resolve("неизвестная группа", MONDAY, 2, List.of("Ф101"))).isNull();
    }

    @Test
    void toProfilesSeparateKnownProgramsAndDoNotInventUnknownSecondPair() {
        assertThat(times(service.resolve("МА1-21", MONDAY, 2, List.of("Т101")))).hasSize(2);
        assertThat(times(service.resolve("ЗМ1-11", MONDAY, 2, List.of("Т101")))).hasSize(2);
        assertThat(times(service.resolve("ЗМ1-31", MONDAY, 2, List.of("Т101")))).containsExactly("11:00–12:30");
        assertThat(service.resolve("4 ИКС", MONDAY, 2, List.of("О101"))).isNull();
        assertThat(times(service.resolve("4 ИКС", MONDAY, 3, List.of("О101")))).containsExactly("13:20–14:50");
    }

    @Test
    void suppressesRemoteUnknownAndConflictingRooms() {
        for (var rooms : List.of(List.of("ДОТ"), List.of("101"), List.of("спортзал"), List.of("А101", "ДОТ"), List.of("М101, Б201"))) {
            assertThat(service.resolve("ИС1-33", MONDAY, 2, rooms)).isNull();
        }
        assertThat(service.resolve("ИС1-33", MONDAY, 1, List.of("А101, М201"))).isNotNull();
        assertThat(service.resolve("ИС1-33", MONDAY, 1, List.of("M106"))).isNotNull();
    }

    @Test
    void doesNotApplyCurrentAcademicYearToOldDatesOrSunday() {
        assertThat(service.resolve("A", LocalDate.of(2025, 12, 21), 1, List.of("А101"))).isNull();
        assertThat(service.resolve("A", LocalDate.of(2026, 12, 20), 1, List.of("А101"))).isNull();
    }

    private BellScheduleService changed(String original, String replacement) throws Exception {
        Path file = temporary.resolve("bells.yaml");
        Files.writeString(file, Files.readString(config).replace("\r\n", "\n").replace(original, replacement));
        return new BellScheduleService(file.toString(), JsonMapper.builder().build());
    }

    @Test
    void explicitCalendarOverridesRegularSchedule() throws Exception {
        var shortened = changed("overrides: {}", "overrides:\n      \"2026-12-21\": shortened");
        assertThat(times(shortened.resolve("A", MONDAY, 2, List.of("А101")))).containsExactly("10:20–11:20");
        var off = changed("overrides: {}", "overrides:\n      \"2026-12-21\": \"off\"");
        assertThat(off.resolve("A", MONDAY, 1, List.of("А101"))).isNull();
    }

    @Test
    void validatesVersionIntervalsPrioritiesAndUnknownFields() {
        assertThatThrownBy(() -> changed("version: 1", "version: 2")).hasMessageContaining("version");
        assertThatThrownBy(() -> changed("12:25", "11:30")).hasMessageContaining("пересекаются");
        assertThatThrownBy(() -> changed("priority: 20", "priority: 10")).hasMessageContaining("уникальны");
        assertThatThrownBy(() -> changed("timezone:", "timezon:")).hasMessageContaining("timezon");
        assertThatThrownBy(() -> changed("profile: am\n", "profile: missing\n")).hasMessageContaining("missing");
    }
}
