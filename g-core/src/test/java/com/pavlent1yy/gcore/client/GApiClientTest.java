package com.pavlent1yy.gcore.client;

import com.pavlent1yy.gcore.customExceptions.ScheduleNotFoundException;
import com.pavlent1yy.gcore.dto.records.ScheduleResponse;
import com.pavlent1yy.gcore.enums.WeekType;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.HttpServerErrorException;
import org.springframework.web.client.RestClient;

import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class GApiClientTest {

    private static final String BASE = "http://g-api.test";

    private MockRestServiceServer server;
    private GApiClient client;

    @Test
    void getsAvailableDates() {
        server.expect(requestTo(BASE + "/api/schedule/dates"))
                .andRespond(withSuccess("[\"2026-10-05\",\"2026-10-03\"]", MediaType.APPLICATION_JSON));

        assertThat(client.getAvailableDates()).containsExactly(LocalDate.of(2026, 10, 5), LocalDate.of(2026, 10, 3));
        server.verify();
    }

    @Test
    void getsEmptyAvailableDates() {
        server.expect(requestTo(BASE + "/api/schedule/dates"))
                .andRespond(withSuccess("[]", MediaType.APPLICATION_JSON));

        assertThat(client.getAvailableDates()).isEmpty();
        server.verify();
    }

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder().baseUrl(BASE);
        server = MockRestServiceServer.bindTo(builder).build();
        client = new GApiClient(builder.build());
    }

    @Test
    void preservesBellTimesFromGApi() {
        server.expect(requestTo(BASE + "/api/schedule?group=A&date=2026-12-21"))
                .andRespond(withSuccess("""
                        {"group":"A","day":"Понедельник","weekType":"NUMERATOR","date":"2026-12-21",
                         "pairs":[{"pairNumber":2,"hasChanges":false,"denominator":null,
                         "numerator":{"subjects":["Физика"],"teachers":[],"rooms":["М106"],
                         "timing":{"campus":"М","profile":"am","zone":"Europe/Moscow","segments":[
                         {"start":"2026-12-21T11:00:00+03:00","end":"2026-12-21T11:45:00+03:00"},
                         {"start":"2026-12-21T12:25:00+03:00","end":"2026-12-21T13:10:00+03:00"}]}}}]}
                        """, MediaType.APPLICATION_JSON));

        var timing = client.getSchedule("A", LocalDate.of(2026, 12, 21)).pairs().get(0).numerator().timing();
        assertThat(timing.campus()).isEqualTo("М");
        assertThat(timing.segments()).hasSize(2);
        assertThat(timing.segments().get(1).start().toInstant())
                .isEqualTo(java.time.OffsetDateTime.parse("2026-12-21T12:25:00+03:00").toInstant());
        assertThat(timing.zone()).isEqualTo("Europe/Moscow");
        server.verify();
    }

    @Test
    void getsScheduleForGroupAndDate() {
        server.expect(requestTo(BASE + "/api/schedule?group=%D0%98%D0%A11-33&date=2026-10-05"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("""
                        {"group":"ИС1-33","day":"Понедельник","weekType":"DENOMINATOR","date":"2026-10-05",
                         "pairs":[{"pairNumber":1,
                                   "numerator":{"subjects":["Математика"],"teachers":["Иванов"],"rooms":["101"],"empty":false},
                                   "denominator":null,"hasChanges":true}]}
                        """, MediaType.APPLICATION_JSON));

        ScheduleResponse response = client.getSchedule("ИС1-33", LocalDate.of(2026, 10, 5));

        assertThat(response.group()).isEqualTo("ИС1-33");
        assertThat(response.weekType()).isEqualTo(WeekType.DENOMINATOR);
        assertThat(response.date()).isEqualTo(LocalDate.of(2026, 10, 5));
        assertThat(response.pairs()).singleElement().satisfies(p -> {
            assertThat(p.pairNumber()).isEqualTo(1);
            assertThat(p.hasChanges()).isTrue();
            assertThat(p.numerator().subjects()).containsExactly("Математика");
            assertThat(p.denominator()).isNull();
        });
        server.verify();
    }

    @Test
    void notFoundIsWrappedScheduleNotFound() {
        server.expect(requestTo(BASE + "/api/schedule?group=X&date=2026-10-05"))
                .andRespond(withStatus(HttpStatus.NOT_FOUND));

        assertThatThrownBy(() -> client.getSchedule("X", LocalDate.of(2026, 10, 5)))
                .isInstanceOf(ScheduleNotFoundException.class)
                .hasMessage("Нет актуальных данных для группы 'X' на 2026-10-05");
    }

    @Test
    void serverErrorIsPropagated() {
        server.expect(requestTo(BASE + "/api/schedule?group=X&date=2026-10-05")).andRespond(withServerError());

        assertThatThrownBy(() -> client.getSchedule("X", LocalDate.of(2026, 10, 5)))
                .isInstanceOf(HttpServerErrorException.class);
    }

    @Test
    void getsGroupLists() {
        server.expect(requestTo(BASE + "/api/groups"))
                .andRespond(withSuccess("[\"ИС1-33\",\"СА1-21\"]", MediaType.APPLICATION_JSON));
        server.expect(requestTo(BASE + "/api/groups/departments"))
                .andRespond(withSuccess("{\"oit\":[\"ИС1-33\"]}", MediaType.APPLICATION_JSON));
        server.expect(requestTo(BASE + "/api/groups/department-names"))
                .andRespond(withSuccess("[\"oit\",\"ort\"]", MediaType.APPLICATION_JSON));

        assertThat(client.getAllGroups()).containsExactly("ИС1-33", "СА1-21");
        assertThat(client.getAllGroupsWithDepartments()).containsEntry("oit", java.util.List.of("ИС1-33"));
        assertThat(client.getDepartmentNames()).containsExactly("oit", "ort");
        server.verify();
    }

    @Test
    void findsDepartmentByGroup() {
        server.expect(requestTo(BASE + "/api/groups/find-department?group=%D0%98%D0%A11-33"))
                .andRespond(withSuccess("oit", MediaType.TEXT_PLAIN));

        assertThat(client.getDepartmentsByGroup("ИС1-33")).isEqualTo("oit");
    }

    @Test
    void getsWeekInOneRequest() {
        server.expect(requestTo(BASE + "/api/schedule/week?group=%D0%98%D0%A11-33&date=2026-10-07"))
                .andRespond(withSuccess("""
                        [{"date":"2026-10-05","schedule":{"group":"ИС1-33","day":"Понедельник","weekType":"NUMERATOR","date":"2026-10-05","pairs":[]}},
                         {"date":"2026-10-06","schedule":null}]
                        """, MediaType.APPLICATION_JSON));

        var week = client.getWeek("ИС1-33", LocalDate.of(2026, 10, 7));

        assertThat(week).hasSize(2);
        assertThat(week.get(0).schedule().group()).isEqualTo("ИС1-33");
        assertThat(week.get(1).schedule()).isNull();
        server.verify();
    }
}
