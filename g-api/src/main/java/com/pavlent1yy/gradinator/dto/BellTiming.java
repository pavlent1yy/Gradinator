package com.pavlent1yy.gradinator.dto;

import java.time.OffsetDateTime;
import java.util.List;

public record BellTiming(String campus, String profile, String zone, List<Segment> segments) {
    public record Segment(OffsetDateTime start, OffsetDateTime end) {}
}
