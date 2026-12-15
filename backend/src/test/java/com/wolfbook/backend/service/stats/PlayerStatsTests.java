package com.wolfbook.backend.service.stats;

import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * 今天是 2026-12-15（周二）。A 老玩家（12-01 来），B 昨天来，C 今天来，D 很久以前来过就没再来。
 * R1 预女猎白无法官局（A 房主坐 1 号预言家，B 2 号狼人）已打完好人胜；R2 狼王守卫有法官局（A 当法官，B 3 号女巫）还在打；
 * R3 是 C 建了没开的房。
 */
class PlayerStatsTests {

    private static final LocalDate TODAY = LocalDate.of(2026, 12, 15);

    private static LocalDateTime at(int month, int day, int hour, int minute) {
        return LocalDateTime.of(2026, month, day, hour, minute);
    }

    private static PlayerStats.Data data() {
        return new PlayerStats.Data(
                List.of(
                        new PlayerStats.User("A", "月下的白狼", "a.png", at(12, 1, 10, 0)),
                        new PlayerStats.User("B", "阿七", null, at(12, 14, 20, 0)),
                        new PlayerStats.User("C", "小猫", null, at(12, 15, 9, 0)),
                        new PlayerStats.User("D", "林深", null, at(11, 1, 9, 0))),
                List.of(
                        new PlayerStats.ActiveDay("A", LocalDate.of(2026, 12, 15), at(12, 15, 22, 41)),
                        new PlayerStats.ActiveDay("A", LocalDate.of(2026, 12, 9), at(12, 9, 12, 0))),
                List.of(
                        new PlayerStats.Room("R1", "预女猎白", 12, "joined", "A", "finished", "好人", at(12, 14, 21, 0)),
                        new PlayerStats.Room("R2", "狼王守卫", 9, "observer", "A", "playing", null, at(12, 15, 20, 0)),
                        new PlayerStats.Room("R3", "预女猎白", 12, "observer", "C", "lobby", null, at(12, 15, 10, 0))),
                List.of(
                        new PlayerStats.Seat("R1", "A", 1, false, "预言家", "好人", at(12, 14, 21, 0)),
                        new PlayerStats.Seat("R1", "B", 2, false, "狼人", "狼人", at(12, 14, 21, 1)),
                        new PlayerStats.Seat("R2", "A", null, true, null, null, at(12, 15, 20, 0)),
                        new PlayerStats.Seat("R2", "B", 3, false, "女巫", "好人", at(12, 15, 20, 1)),
                        new PlayerStats.Seat("R3", "C", null, true, null, null, at(12, 15, 10, 0))),
                List.of(new PlayerStats.Note("B", "预女猎白", at(12, 14, 21, 30), at(12, 14, 21, 40), 3)),
                List.of(new PlayerStats.Ask("C", "女巫能自救吗", at(12, 15, 9, 10))),
                List.of(new PlayerStats.Favorite("A", "狼王守卫", at(12, 10, 8, 0))));
    }

    @Test
    void headlineCountsMixOpeningTheAppWithDoingThings() {
        PlayerStats.Overview overview = PlayerStats.overview(data(), TODAY, 7);
        PlayerStats.Totals totals = overview.totals();

        assertEquals(4, totals.players());
        assertEquals(2, totals.newInRange());
        assertEquals(1, totals.newToday());
        assertEquals(1, totals.newYesterday());
        assertEquals(0, totals.newSameDayLastWeek());
        // 活跃 = 打开过（含登录那天）或做过事；D 两样都没有
        assertEquals(3, totals.active());
        assertEquals(3, totals.acted());
        assertEquals(0, totals.activePrev());
        // 上过桌：在开了的局里入座或当房主；C 只建了没开的房
        assertEquals(2, totals.seatedEver());
    }

    @Test
    void openingTheAppWithoutDoingAnythingStillCountsAsActive() {
        PlayerStats.Data quiet = new PlayerStats.Data(
                List.of(new PlayerStats.User("A", "a", null, at(11, 1, 9, 0))),
                List.of(new PlayerStats.ActiveDay("A", TODAY, at(12, 15, 8, 0))),
                List.of(), List.of(), List.of(), List.of(), List.of());

        PlayerStats.Totals totals = PlayerStats.overview(quiet, TODAY, 7).totals();

        assertEquals(1, totals.active());
        assertEquals(0, totals.acted());
    }

    @Test
    void secondWeekRetentionFollowsTheWeekBeforeLast() {
        PlayerStats.Totals totals = PlayerStats.overview(data(), TODAY, 7).totals();

        // 11-25 ~ 12-01 新来的只有 A，A 在第 8 天（12-09）打开过
        assertEquals(1, totals.retentionCohort());
        assertEquals(1, totals.retentionReturned());
    }

    @Test
    void dailySeriesCoversAtLeastThirtyDays() {
        PlayerStats.Overview overview = PlayerStats.overview(data(), TODAY, 7);

        assertEquals(30, overview.daily().size());
        PlayerStats.Daily today = overview.daily().get(29);
        assertEquals(TODAY, today.date());
        assertEquals(1, today.newPlayers());
        assertEquals(3, today.active());
        assertEquals(3, today.acted());
        // 没开的 R3 不算一局
        assertEquals(1, today.games());
        assertEquals(90, PlayerStats.overview(data(), TODAY, 90).daily().size());
    }

    @Test
    void featuresCountPeopleAndTimesInRange() {
        List<PlayerStats.Feature> features = PlayerStats.overview(data(), TODAY, 7).features();

        assertEquals(List.of("seat", "host", "note", "ask", "favorite"), features.stream().map(PlayerStats.Feature::key).toList());
        assertFeature(features.get(0), 2, 2);
        assertFeature(features.get(1), 1, 2);
        assertFeature(features.get(2), 1, 1);
        assertFeature(features.get(3), 1, 1);
        assertFeature(features.get(4), 1, 1);
    }

    @Test
    void funnelIsNestedOverNewPlayersInRange() {
        List<PlayerStats.FunnelStep> funnel = PlayerStats.overview(data(), TODAY, 7).funnel();

        assertEquals(List.of("joined", "seated", "finished", "returned", "hosted"), funnel.stream().map(PlayerStats.FunnelStep::key).toList());
        assertEquals(List.of(2, 1, 1, 1, 0), funnel.stream().map(PlayerStats.FunnelStep::users).toList());
    }

    @Test
    void gamesAndTheirHours() {
        PlayerStats.Overview overview = PlayerStats.overview(data(), TODAY, 7);
        PlayerStats.Games games = overview.games();

        assertEquals(2, games.started());
        assertEquals(1, games.finished());
        assertEquals(10.5, games.avgPlayers(), 0.001);
        assertEquals(1, games.withJudge());
        assertEquals(1, games.withoutJudge());
        assertEquals(2, games.topBoards().size());
        // 周一 = 0；R1 周一 21 点，R2 周二 20 点
        assertEquals(1, overview.heat().get(0).get(21));
        assertEquals(1, overview.heat().get(1).get(20));
    }

    @Test
    void playerListSortsByLastActiveAndCountsWhatEachDid() {
        List<PlayerStats.PlayerRow> players = PlayerStats.players(data());

        assertEquals(List.of("A", "B", "C", "D"), players.stream().map(PlayerStats.PlayerRow::openid).toList());
        PlayerStats.PlayerRow a = players.get(0);
        assertEquals(at(12, 15, 22, 41), a.lastActiveTime());
        assertEquals(at(12, 15, 22, 41), a.lastOpenTime());
        assertEquals(1, a.played());
        assertEquals(2, a.hosted());
        assertEquals(1, a.favorites());
        // 两个板子各一局时取最近的
        assertEquals("狼王守卫", a.topBoard());
        PlayerStats.PlayerRow b = players.get(1);
        assertEquals(2, b.played());
        assertEquals(1, b.notes());
        assertEquals(at(12, 15, 20, 1), b.lastActiveTime());
        // 没记到打开时间的人只看做过的事
        assertNull(b.lastOpenTime());
        assertEquals(at(11, 1, 9, 0), players.get(3).lastActiveTime());
    }

    @Test
    void detailShowsRolesResultsAndRecentThings() {
        PlayerStats.Detail detail = PlayerStats.detail(data(), "B").orElseThrow();

        assertEquals(List.of("女巫", "狼人"), detail.roles().stream().map(PlayerStats.RoleCount::role).sorted().toList());
        assertEquals(0, detail.good().wins() + detail.good().losses());
        assertEquals(0, detail.wolf().wins());
        assertEquals(1, detail.wolf().losses());
        PlayerStats.TimelineItem first = detail.timeline().get(0);
        assertEquals("seat", first.kind());
        assertTrue(first.title().contains("狼王守卫"));
        assertTrue(first.title().contains("3 号女巫"));
        assertEquals("playing", first.result());
        PlayerStats.TimelineItem last = detail.timeline().get(detail.timeline().size() - 1);
        assertEquals("join", last.kind());
        assertTrue(detail.timeline().stream().anyMatch(item -> "lose".equals(item.result())));
    }

    @Test
    void judgeTimelineSaysJudgeAndUnknownPlayerIsEmpty() {
        PlayerStats.Detail detail = PlayerStats.detail(data(), "A").orElseThrow();

        assertTrue(detail.timeline().stream().anyMatch(item -> "host".equals(item.kind()) && item.title().startsWith("当法官")));
        assertTrue(PlayerStats.detail(data(), "nobody").isEmpty());
    }

    private static void assertFeature(PlayerStats.Feature feature, int users, int count) {
        assertEquals(users, feature.users(), feature.key() + " users");
        assertEquals(count, feature.count(), feature.key() + " count");
    }
}
