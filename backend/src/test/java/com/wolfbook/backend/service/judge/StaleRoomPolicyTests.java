package com.wolfbook.backend.service.judge;

import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;

import static com.wolfbook.backend.service.judge.StaleRoomPolicy.Verdict.ABANDON;
import static com.wolfbook.backend.service.judge.StaleRoomPolicy.Verdict.DELETE;
import static com.wolfbook.backend.service.judge.StaleRoomPolicy.Verdict.KEEP;

class StaleRoomPolicyTests {

    private static final LocalDateTime NOW = LocalDateTime.of(2026, 12, 15, 12, 0);

    @Test
    void lobbyRoomIsDeletedAfterADayWithoutActivity() {
        Assertions.assertEquals(KEEP, StaleRoomPolicy.decide("lobby", NOW.minusHours(23), NOW));
        Assertions.assertEquals(KEEP, StaleRoomPolicy.decide("lobby", NOW.minusHours(24), NOW));
        Assertions.assertEquals(DELETE, StaleRoomPolicy.decide("lobby", NOW.minusHours(24).minusMinutes(1), NOW));
    }

    @Test
    void gameEndsAsDrawAfterSixHoursWithoutActivity() {
        Assertions.assertEquals(KEEP, StaleRoomPolicy.decide("playing", NOW.minusHours(5), NOW));
        Assertions.assertEquals(KEEP, StaleRoomPolicy.decide("playing", NOW.minusHours(6), NOW));
        Assertions.assertEquals(ABANDON, StaleRoomPolicy.decide("playing", NOW.minusHours(6).minusMinutes(1), NOW));
    }

    @Test
    void finishedRoomsAreKeptForTheirRecord() {
        Assertions.assertEquals(KEEP, StaleRoomPolicy.decide("finished", NOW.minusDays(300), NOW));
        Assertions.assertEquals(KEEP, StaleRoomPolicy.decide(null, NOW.minusDays(300), NOW));
    }

    @Test
    void roomWithNoKnownTimeIsKept() {
        Assertions.assertEquals(KEEP, StaleRoomPolicy.decide("lobby", null, NOW));
    }

    @Test
    void lastActivityIsTheLatestOfAllTimes() {
        Assertions.assertEquals(NOW, StaleRoomPolicy.lastActivity(NOW.minusDays(2), null, NOW, NOW.minusHours(1)));
        Assertions.assertNull(StaleRoomPolicy.lastActivity(null, null));
    }
}
