package com.wolfbook.backend.service.stats;

import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class PlayerStatsServiceTests {

    @Test
    void timesStoredInUtcBecomeBeijingTime() {
        // 线上 UTC 存的 12-14 16:30 是北京时间 12-15 00:30，应该算第二天
        assertEquals(LocalDateTime.of(2026, 12, 15, 0, 30),
                PlayerStatsService.toBeijing(LocalDateTime.of(2026, 12, 14, 16, 30), ZoneOffset.UTC));
        assertEquals(LocalDateTime.of(2026, 12, 14, 16, 30),
                PlayerStatsService.toBeijing(LocalDateTime.of(2026, 12, 14, 16, 30), ZoneId.of("Asia/Shanghai")));
        assertNull(PlayerStatsService.toBeijing(null, ZoneOffset.UTC));
    }
}
