package com.pavlent1yy.gradinator.service;

import com.pavlent1yy.gradinator.dto.DayScheduleResponse;
import com.pavlent1yy.gradinator.dto.PairResponse;
import com.pavlent1yy.gradinator.entity.ScheduleEntry;
import com.pavlent1yy.gradinator.entity.ScheduleSnapshot;
import com.pavlent1yy.gradinator.model.CellData;
import com.pavlent1yy.gradinator.repository.ScheduleEntryRepository;
import com.pavlent1yy.gradinator.repository.ScheduleSnapshotRepository;
import lombok.AllArgsConstructor;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;

@Service
@AllArgsConstructor
public class QueryService {

    private final ScheduleSnapshotRepository snapshotRepository;
    private final ScheduleEntryRepository entryRepository;
    private final WeekService weekService;
    private final BellScheduleService bellScheduleService;

    @Transactional(readOnly = true)
    public List<LocalDate> getAvailableDates(LocalDate from, LocalDate to) {
        return snapshotRepository.findAvailableDates(from, to).stream()
                .filter(date -> !weekService.isDayOff(date))
                .toList();
    }

    @Cacheable(
            value = "schedule",
            key = "#group + ':' + #date"
    )
    @Transactional(readOnly = true)
    public Optional<DayScheduleResponse> getScheduleForGroup(String group, LocalDate date) {
        if (weekService.isDayOff(date)) {
            return Optional.of(dayOffResponse(group, date));
        }

        Optional<ScheduleSnapshot> snapshot = snapshotRepository.findByScheduleDate(date);
        if (snapshot.isEmpty()) return Optional.empty();

        List<ScheduleEntry> entries = entryRepository.findBySnapshot_Id(snapshot.get().getId()).stream()
                .filter(e -> e.getGroupName().equals(group))
                .sorted(Comparator.comparingInt(ScheduleEntry::getPairNumber))
                .toList();

        if (entries.isEmpty()) return Optional.empty();

        return Optional.of(toResponse(group, date, entries));
    }

    @Transactional(readOnly = true)
    public Map<String, DayScheduleResponse> getScheduleForAllGroups(LocalDate date) {
        if (weekService.isDayOff(date)) return Map.of();

        Optional<ScheduleSnapshot> snapshot = snapshotRepository.findByScheduleDate(date);
        if (snapshot.isEmpty()) return Map.of();

        Map<String, List<ScheduleEntry>> byGroup = entryRepository.findBySnapshot_Id(snapshot.get().getId()).stream()
                .collect(Collectors.groupingBy(ScheduleEntry::getGroupName));

        Map<String, DayScheduleResponse> result = new HashMap<>();
        for (var e : byGroup.entrySet()) {
            List<ScheduleEntry> sorted = e.getValue().stream()
                    .sorted(Comparator.comparingInt(ScheduleEntry::getPairNumber))
                    .toList();
            result.put(e.getKey(), toResponse(e.getKey(), date, sorted));
        }
        return result;
    }

    private DayScheduleResponse toResponse(String group, LocalDate date, List<ScheduleEntry> entries) {
        List<PairResponse> pairs = entries.stream()
                .map(e -> new PairResponse(
                        e.getPairNumber(),
                        toCellData(group, date, e.getPairNumber(), e.getNumeratorSubjects(), e.getNumeratorTeachers(), e.getNumeratorRooms()),
                        toCellData(group, date, e.getPairNumber(), e.getDenominatorSubjects(), e.getDenominatorTeachers(), e.getDenominatorRooms()),
                        e.isHasChanges()
                ))
                .toList();

        return new DayScheduleResponse(group, entries.get(0).getDay(), weekService.getWeekTypeByDate(date), date, pairs);
    }

    // Выходной: пустой день, решение что показать остаётся за клиентом
    private DayScheduleResponse dayOffResponse(String group, LocalDate date) {
        return new DayScheduleResponse(group, "Воскресенье", weekService.getWeekTypeByDate(date), date, List.of());
    }

    private CellData toCellData(String group, LocalDate date, int pairNumber, List<String> subjects, List<String> teachers, List<String> rooms) {
        List<String> s = new ArrayList<>(subjects);
        List<String> t = new ArrayList<>(teachers);
        List<String> r = new ArrayList<>(rooms);

        boolean allEmpty = s.isEmpty() && t.isEmpty() && r.isEmpty();
        return allEmpty ? null : new CellData(s, t, r, bellScheduleService.resolve(group, date, pairNumber, r));
    }
}
