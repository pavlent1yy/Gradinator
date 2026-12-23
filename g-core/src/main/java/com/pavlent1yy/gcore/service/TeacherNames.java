package com.pavlent1yy.gcore.service;

import java.util.*;
import java.util.regex.Pattern;

final class TeacherNames {
    private static final Pattern NAME = Pattern.compile("([а-яё-]+)\\s+([а-яё])\\s*\\.?\\s*([а-яё])\\.?", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);

    private TeacherNames() {}

    static String key(String value) {
        String normalized = SearchService.normalize(value);
        var matcher = NAME.matcher(normalized);
        return matcher.matches() ? matcher.group(1) + " " + matcher.group(2) + matcher.group(3)
                : normalized;
    }

    private static boolean similar(String left, String right) {
        int length = left.indexOf(' ');
        if (length < 9 || right.indexOf(' ') != length || !left.substring(length).equals(right.substring(length))) {
            return false;
        }
        int differences = 0;
        for (int i = 0; i < length; i++) {
            if (left.charAt(i) != right.charAt(i) && ++differences > 1) return false;
        }
        return differences == 1;
    }

    static boolean fullName(String value) {
        return NAME.matcher(value).matches();
    }

    static Set<String> matchingKeys(String query, Collection<String> names) {
        String target = key(query);
        if (!fullName(target)) return Set.of(target);
        var candidates = names.stream().map(TeacherNames::key).filter(TeacherNames::fullName).distinct().toList();
        var matches = candidates.stream().filter(k -> similar(target, k)).toList();
        if (matches.size() != 1) return Set.of(target);
        String other = matches.get(0);
        return candidates.stream().anyMatch(k -> !k.equals(target) && similar(other, k))
                ? Set.of(target) : Set.of(target, other);
    }

    static Map<String, String> aliases(Collection<String> names) {
        Map<String, String> labels = new LinkedHashMap<>();
        for (String name : names) {
            labels.merge(key(name), name, TeacherNames::preferred);
        }
        var keys = labels.keySet().stream().filter(k -> NAME.matcher(k).matches()).toList();
        Map<String, List<String>> neighbors = new HashMap<>();
        for (String key : keys) {
            neighbors.put(key, keys.stream().filter(other -> similar(key, other)).toList());
        }
        neighbors.forEach((key, matches) -> {
            if (matches.size() == 1 && neighbors.get(matches.get(0)).size() == 1) {
                String other = matches.get(0);
                labels.put(key, preferred(labels.get(key), labels.get(other)));
            }
        });
        return labels;
    }

    private static String preferred(String a, String b) {
        long dotsA = a.chars().filter(c -> c == '.').count();
        long dotsB = b.chars().filter(c -> c == '.').count();
        if (dotsA != dotsB) return dotsA > dotsB ? a : b;
        return a.compareToIgnoreCase(b) <= 0 ? a : b;
    }
}
