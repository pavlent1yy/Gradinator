package com.pavlent1yy.gradinator.service;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.pavlent1yy.gradinator.dto.BellTiming;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.yaml.snakeyaml.LoaderOptions;
import org.yaml.snakeyaml.Yaml;
import org.yaml.snakeyaml.constructor.SafeConstructor;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.*;
import java.util.*;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
public class BellScheduleService {
    public record Config(int version, String timezone, Map<String, String> campusAliases,
                         Map<String, Profile> profiles, List<Period> periods) {}
    public record Profile(@JsonProperty("extends") String parent, Map<Integer, List<List<String>>> pairs) {}
    public record Period(LocalDate from, LocalDate to, Map<LocalDate, String> overrides, List<Rule> rules) {}
    public record Rule(int priority, List<String> campuses, List<Integer> days, String dayType,
                       List<String> groups, String profile) {}

    private final Config config;
    private final ZoneId zone;
    private final Map<String, Map<Integer, List<List<String>>>> profiles = new HashMap<>();
    private final Map<String, Pattern> groupPatterns = new HashMap<>();

    public BellScheduleService(@Value("${api.bells-config-path:./bells.yaml}") String path, ObjectMapper mapper) throws IOException {
        LoaderOptions options = new LoaderOptions();
        options.setAllowDuplicateKeys(false);
        options.setMaxAliasesForCollections(0);
        try (var input = Files.newInputStream(Path.of(path))) {
            Object yaml = new Yaml(new SafeConstructor(options)).load(input);
            config = mapper.readerFor(Config.class).with(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
                    .readValue(mapper.writeValueAsBytes(yaml));
        }
        require(config != null && config.version() == 1, "Поддерживается version: 1");
        zone = ZoneId.of(Objects.requireNonNull(config.timezone(), "timezone"));
        require(config.campusAliases() != null && !config.campusAliases().isEmpty(), "Не заданы campusAliases");
        require(config.profiles() != null && !config.profiles().isEmpty(), "Не заданы profiles");
        require(config.periods() != null && !config.periods().isEmpty(), "Не заданы periods");
        config.campusAliases().forEach((alias, campus) -> require(alias.length() == 1 && campus != null && !campus.isBlank(), "Некорректный campusAliases"));
        config.profiles().forEach((name, profile) -> {
            require(profile != null && profile.pairs() != null, "Нет pairs: " + name);
            Map<Integer, List<List<String>>> pairs = new TreeMap<>();
            if (profile.parent() != null) {
                Profile parent = config.profiles().get(profile.parent());
                require(parent != null && parent.parent() == null && parent.pairs() != null, "Допустим один уровень extends: " + name);
                pairs.putAll(parent.pairs());
            }
            pairs.putAll(profile.pairs());
            validatePairs(name, pairs);
            profiles.put(name, pairs);
        });
        List<Period> periods = config.periods().stream().sorted(Comparator.comparing(Period::from)).toList();
        LocalDate previousEnd = null;
        for (Period period : periods) {
            require(period.from() != null && period.to() != null && !period.to().isBefore(period.from()), "Некорректный период");
            require(previousEnd == null || period.from().isAfter(previousEnd), "Периоды пересекаются");
            previousEnd = period.to();
            require(period.rules() != null && !period.rules().isEmpty(), "Нет rules");
            Set<Integer> priorities = new HashSet<>();
            Set<String> dayTypes = new HashSet<>();
            for (Rule rule : period.rules()) {
                require(priorities.add(rule.priority()), "Приоритеты rules должны быть уникальны в периоде");
                require(profiles.containsKey(rule.profile()), "Неизвестный profile: " + rule.profile());
                require(rule.campuses() != null && !rule.campuses().isEmpty()
                        && config.campusAliases().values().containsAll(rule.campuses()), "Неизвестный корпус в rules");
                require(rule.days() != null && !rule.days().isEmpty() && rule.days().stream().allMatch(day -> day != null && day >= 1 && day <= 7), "Дни задаются числами 1–7");
                require(rule.dayType() != null && !rule.dayType().isBlank(), "Нет dayType");
                dayTypes.add(rule.dayType());
                if (rule.groups() != null) for (String pattern : rule.groups()) {
                    require(pattern != null && !pattern.isBlank() && pattern.length() <= 100, "Некорректный шаблон группы");
                    groupPatterns.put(pattern, Pattern.compile(Arrays.stream(normalize(pattern).split("\\*", -1))
                            .map(Pattern::quote).collect(Collectors.joining(".*", "^", "$"))));
                }
            }
            if (period.overrides() != null) period.overrides().forEach((date, type) ->
                    require(!date.isBefore(period.from()) && !date.isAfter(period.to())
                            && ("off".equals(type) || dayTypes.contains(type)), "Некорректный overrides"));
        }
    }

    private void validatePairs(String name, Map<Integer, List<List<String>>> pairs) {
        LocalTime previousEnd = null;
        for (var entry : pairs.entrySet()) {
            require(entry.getKey() >= 0 && entry.getValue() != null, "Некорректная пара: " + name);
            for (var segment : entry.getValue()) {
                require(segment != null && segment.size() == 2, "Интервал должен содержать начало и конец: " + name);
                LocalTime start = LocalTime.parse(segment.get(0));
                LocalTime end = LocalTime.parse(segment.get(1));
                require(end.isAfter(start) && (previousEnd == null || !start.isBefore(previousEnd)), "Интервалы пересекаются: " + name);
                previousEnd = end;
            }
        }
    }

    public BellTiming resolve(String group, LocalDate date, int pairNumber, List<String> rooms) {
        if (group == null || date == null || rooms == null || rooms.isEmpty()) return null;
        Set<String> campuses = new TreeSet<>();
        for (String roomList : rooms) {
            if (roomList == null || roomList.isBlank()) return null;
            for (String room : roomList.split("[,;/]")) {
                String normalized = normalize(room);
                if (normalized.isEmpty() || normalized.equals("ДОТ")) return null;
                String campus = config.campusAliases().get(normalized.substring(0, 1));
                if (campus == null || normalized.length() < 2 || !Character.isDigit(normalized.charAt(1))) return null;
                campuses.add(campus);
            }
        }
        Period period = config.periods().stream().filter(p -> !date.isBefore(p.from()) && !date.isAfter(p.to())).findFirst().orElse(null);
        if (period == null) return null;
        String dayType = period.overrides() == null ? null : period.overrides().get(date);
        if (dayType == null) dayType = date.getDayOfWeek() == DayOfWeek.SUNDAY ? "off" : "regular";
        if (dayType.equals("off")) return null;
        List<BellTiming.Segment> resolved = null;
        Set<String> selectedProfiles = new TreeSet<>();
        for (String campus : campuses) {
            String selectedDayType = dayType;
            Rule rule = period.rules().stream().filter(r -> r.campuses().contains(campus)
                            && r.days().contains(date.getDayOfWeek().getValue()) && r.dayType().equals(selectedDayType)
                            && (r.groups() == null || r.groups().stream().anyMatch(pattern -> groupPatterns.get(pattern).matcher(normalize(group)).matches())))
                    .max(Comparator.comparingInt(Rule::priority)).orElse(null);
            if (rule == null) return null;
            var ranges = profiles.get(rule.profile()).get(pairNumber);
            if (ranges == null || ranges.isEmpty()) return null;
            var segments = ranges.stream().map(range -> new BellTiming.Segment(
                    date.atTime(LocalTime.parse(range.get(0))).atZone(zone).toOffsetDateTime(),
                    date.atTime(LocalTime.parse(range.get(1))).atZone(zone).toOffsetDateTime())).toList();
            if (resolved != null && !resolved.equals(segments)) return null;
            resolved = segments;
            selectedProfiles.add(rule.profile());
        }
        return resolved == null ? null : new BellTiming(String.join(" / ", campuses), String.join(" / ", selectedProfiles), zone.getId(), resolved);
    }

    private static String normalize(String text) {
        return text.trim().toUpperCase(Locale.ROOT).replaceAll("[\\s\u00a0]+", "").replace('–', '-').replace('—', '-');
    }

    private static void require(boolean valid, String message) {
        if (!valid) throw new IllegalArgumentException("bells.yaml: " + message);
    }
}
