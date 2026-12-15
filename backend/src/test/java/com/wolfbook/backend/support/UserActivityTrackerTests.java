package com.wolfbook.backend.support;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class UserActivityTrackerTests {

    private static final ZoneId ZONE = ZoneOffset.ofHours(8);

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void oneRowPerDayAndLastTimeMovesAtMostEveryTenMinutes() {
        MutableClock clock = new MutableClock(LocalDateTime.of(2026, 12, 15, 20, 0));
        UserActivityTracker tracker = new UserActivityTracker(jdbcTemplate, clock);

        tracker.touch("tracker-user");
        clock.set(LocalDateTime.of(2026, 12, 15, 20, 5));
        tracker.touch("tracker-user");
        assertEquals("2026-12-15T20:00", row("2026-12-15").get("last_time").toString().replace(" ", "T").substring(0, 16));

        clock.set(LocalDateTime.of(2026, 12, 15, 20, 11));
        tracker.touch("tracker-user");
        assertEquals("2026-12-15T20:11", row("2026-12-15").get("last_time").toString().replace(" ", "T").substring(0, 16));
        assertEquals("2026-12-15T20:00", row("2026-12-15").get("first_time").toString().replace(" ", "T").substring(0, 16));

        clock.set(LocalDateTime.of(2026, 12, 16, 0, 1));
        tracker.touch("tracker-user");
        assertEquals(2, jdbcTemplate.queryForObject("SELECT COUNT(1) FROM user_active_days WHERE openid = 'tracker-user'", Integer.class));
    }

    @Test
    void blankUserIsIgnored() {
        new UserActivityTracker(jdbcTemplate).touch(null);
        new UserActivityTracker(jdbcTemplate).touch(" ");
        assertEquals(0, jdbcTemplate.queryForObject("SELECT COUNT(1) FROM user_active_days WHERE openid = ' '", Integer.class));
    }

    private Map<String, Object> row(String day) {
        return jdbcTemplate.queryForMap(
                "SELECT first_time, last_time FROM user_active_days WHERE openid = 'tracker-user' AND active_date = ?",
                java.time.LocalDate.parse(day));
    }

    private static final class MutableClock extends Clock {
        private Instant now;

        MutableClock(LocalDateTime start) {
            set(start);
        }

        void set(LocalDateTime time) {
            now = time.atZone(ZONE).toInstant();
        }

        @Override
        public ZoneId getZone() {
            return ZONE;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }
}
