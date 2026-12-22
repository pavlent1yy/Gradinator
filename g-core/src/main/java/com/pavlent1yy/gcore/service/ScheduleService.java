package com.pavlent1yy.gcore.service;

import com.pavlent1yy.gcore.client.GApiClient;
import com.pavlent1yy.gcore.dto.records.ScheduleResponse;
import com.pavlent1yy.gcore.dto.records.WeekDayResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class ScheduleService {

    private final GApiClient gApiClient;

    public List<LocalDate> getAvailableDates() {
        return gApiClient.getAvailableDates();
    }

    public ScheduleResponse getSchedule(String group, LocalDate date) {
        return gApiClient.getSchedule(group, date);
    }

    public List<WeekDayResponse> getWeek(String group, LocalDate date) {
        return gApiClient.getWeek(group, date);
    }

    public List<String> getAllGroups(){
        return gApiClient.getAllGroups();
    }

    public Map<String, List<String>> getGroupsWithDepartments(){
        return gApiClient.getAllGroupsWithDepartments();
    }

    public String getDepartmentsByGroup(String group){
        return gApiClient.getDepartmentsByGroup(group);
    }

    public List<String> getDepartmentNames(){
        return gApiClient.getDepartmentNames();
    }

    public Map<String, String> getCurrentWeekType() {
        return gApiClient.getCurrentWeekType();
    }
}
