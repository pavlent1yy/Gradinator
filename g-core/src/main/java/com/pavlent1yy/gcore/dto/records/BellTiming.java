package com.pavlent1yy.gcore.dto.records;

import java.time.OffsetDateTime;
import java.util.List;

public record BellTiming(String campus, String profile, String zone, List<Segment> segments) {
    public record Segment(OffsetDateTime start, OffsetDateTime end) {}
}
