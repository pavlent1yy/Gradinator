package com.pavlent1yy.gcore.dto.records;

import java.util.List;

public record CellData(
        List<String> subjects,
        List<String> teachers,
        List<String> rooms,
        BellTiming timing
) {
    public CellData(List<String> subjects, List<String> teachers, List<String> rooms) {
        this(subjects, teachers, rooms, null);
    }

    public boolean isEmpty() {
        return subjects.isEmpty()
                && teachers.isEmpty()
                && rooms.isEmpty();
    }
}
