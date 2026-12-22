package com.pavlent1yy.gradinator.repository;

import com.pavlent1yy.gradinator.entity.ScheduleSnapshot;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.Optional;
import java.util.List;

public interface ScheduleSnapshotRepository extends JpaRepository<ScheduleSnapshot, Long> {
    @Query("""
            select distinct s.scheduleDate from ScheduleSnapshot s
            where s.scheduleDate between :from and :to
            and exists (select e.id from ScheduleEntry e where e.snapshot = s)
            order by s.scheduleDate desc
            """)
    List<LocalDate> findAvailableDates(@Param("from") LocalDate from, @Param("to") LocalDate to);

    Optional<ScheduleSnapshot> findByScheduleDate(LocalDate scheduleDate);
}
