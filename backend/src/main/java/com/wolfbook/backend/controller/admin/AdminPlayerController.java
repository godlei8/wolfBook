package com.wolfbook.backend.controller.admin;

import com.wolfbook.backend.common.ApiResponse;
import com.wolfbook.backend.service.AdminService;
import com.wolfbook.backend.service.stats.PlayerStats;
import com.wolfbook.backend.service.stats.PlayerStatsService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** 后台「玩家」页：总览、名单、单人经历。 */
@RestController
@RequestMapping("/admin/players")
public class AdminPlayerController {

    private final AdminService adminService;
    private final PlayerStatsService playerStatsService;

    public AdminPlayerController(AdminService adminService, PlayerStatsService playerStatsService) {
        this.adminService = adminService;
        this.playerStatsService = playerStatsService;
    }

    @GetMapping("/overview")
    public ApiResponse<PlayerStats.Overview> overview(@RequestHeader("Authorization") String authorization,
                                                      @RequestParam(defaultValue = "7") int days) {
        adminService.requireAdmin(authorization);
        return ApiResponse.success(playerStatsService.overview(days));
    }

    @GetMapping
    public ApiResponse<PlayerStatsService.PlayersView> players(@RequestHeader("Authorization") String authorization) {
        adminService.requireAdmin(authorization);
        return ApiResponse.success(playerStatsService.players());
    }

    @GetMapping("/detail")
    public ApiResponse<PlayerStats.Detail> detail(@RequestHeader("Authorization") String authorization,
                                                  @RequestParam String openid) {
        adminService.requireAdmin(authorization);
        return ApiResponse.success(playerStatsService.detail(openid));
    }
}
