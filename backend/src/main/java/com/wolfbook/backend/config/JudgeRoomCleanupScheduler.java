package com.wolfbook.backend.config;

import com.wolfbook.backend.service.JudgeRoomCleanupService;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;

import java.time.LocalDateTime;
import java.time.ZoneId;

/**
 * 每小时清理一次过期的电子法官房间（见 {@code JudgeRoomCleanupService}）。
 * 单测里用 {@code wolfbook.judge.cleanup.enabled=false} 关掉，测试直接调服务。
 */
@Configuration
@EnableScheduling
@ConditionalOnProperty(name = "wolfbook.judge.cleanup.enabled", havingValue = "true", matchIfMissing = true)
public class JudgeRoomCleanupScheduler {

    private final JudgeRoomCleanupService cleanupService;

    public JudgeRoomCleanupScheduler(JudgeRoomCleanupService cleanupService) {
        this.cleanupService = cleanupService;
    }

    @Scheduled(cron = "0 20 * * * *", zone = "Asia/Shanghai")
    public void cleanUpStaleRooms() {
        cleanupService.cleanUp(LocalDateTime.now(ZoneId.of("Asia/Shanghai")));
    }
}
