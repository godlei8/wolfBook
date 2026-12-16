package com.wolfbook.backend.service.judge;

import com.wolfbook.backend.common.ApiException;
import com.wolfbook.backend.domain.BoardRoleRef;
import com.wolfbook.backend.domain.BoardRuleDetail;
import com.wolfbook.backend.entity.RoleEntity;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class NightPlanTests {

    private static final Map<Integer, RoleEntity> ROLES = Map.of(
            1, role(1, "预言家", "好人", "seer"),
            2, role(2, "女巫", "好人", "witch"),
            3, role(3, "猎人", "好人", "hunter"),
            4, role(4, "守卫", "好人", "guard"),
            6, role(6, "狼人", "狼人", "wolf"),
            8, role(8, "白痴", "好人", "idiot"),
            9, role(9, "平民", "好人", "villager"),
            10, role(10, "白狼王", "狼人", null),
            11, role(11, "黑狼王", "狼人", "wolf_king"),
            15, role(15, "织梦人", "好人", null)
    );

    /** 24 狼美人骑士的阵容。 */
    private static final Map<Integer, RoleEntity> ROLES24 = Map.of(
            1, role(1, "预言家", "好人", "seer"),
            2, role(2, "女巫", "好人", "witch"),
            4, role(4, "守卫", "好人", "guard"),
            6, role(6, "狼人", "狼人", "wolf"),
            9, role(9, "平民", "好人", "villager"),
            24, role(24, "狼美人", "狼人", "wolf_beauty"),
            25, role(25, "骑士", "好人", "knight")
    );

    /** 改了名字的角色：引擎只看机制。 */
    private static final Map<Integer, RoleEntity> RENAMED = Map.of(
            31, role(31, "预见者", "好人", "seer"),
            32, role(32, "夜行者", "狼人", "wolf"),
            33, role(33, "配药人", "好人", "witch"),
            34, role(34, "看门人", "好人", "guard"),
            35, role(35, "无名客", "好人", null),
            36, role(36, "枪手", "好人", "hunter")
    );

    @Test
    void autoOrderFollowsMechanicPriority() {
        List<NightPlan.NightStep> steps = NightPlan.build(BoardRuleDetail.empty(),
                List.of(new BoardRoleRef(31, 1), new BoardRoleRef(35, 1), new BoardRoleRef(32, 2), new BoardRoleRef(36, 1),
                        new BoardRoleRef(33, 1), new BoardRoleRef(34, 1)),
                RENAMED, 1);
        assertEquals(List.of(NightKind.GUARD, NightKind.WOLF, NightKind.WITCH, NightKind.SEER, NightKind.HUNTER, NightKind.GENERIC),
                steps.stream().map(NightPlan.NightStep::kind).toList());
        assertEquals("看门人", steps.get(0).roleName());
        assertEquals("无名客", steps.get(5).roleName());
    }

    @Test
    void wolfVariantWithoutMechanicJoinsTheWolfStepByFaction() {
        // 白狼王还没有机制：夜里照样跟狼队一起刀人（一期规则），不另起一步
        List<NightPlan.NightStep> steps = NightPlan.build(BoardRuleDetail.empty(),
                List.of(new BoardRoleRef(6, 2), new BoardRoleRef(10, 1), new BoardRoleRef(1, 1)), ROLES, 1);
        assertEquals(List.of(NightKind.WOLF, NightKind.SEER), steps.stream().map(NightPlan.NightStep::kind).toList());
        assertEquals(List.of(6, 10), steps.get(0).roleIds());
    }

    @Test
    void theBeautyKnifesWithTheWolvesThenCharmsAlone() {
        // 24 狼美人骑士：守卫 → 狼人 + 狼美人 → 狼美人 → 女巫 → 预言家 → 骑士（空步）
        List<NightPlan.NightStep> steps = NightPlan.build(BoardRuleDetail.empty(),
                List.of(new BoardRoleRef(9, 4), new BoardRoleRef(1, 1), new BoardRoleRef(2, 1), new BoardRoleRef(25, 1),
                        new BoardRoleRef(4, 1), new BoardRoleRef(6, 3), new BoardRoleRef(24, 1)), ROLES24, 1);
        assertEquals(List.of(NightKind.GUARD, NightKind.WOLF, NightKind.CHARM, NightKind.WITCH, NightKind.SEER, NightKind.IDLE),
                steps.stream().map(NightPlan.NightStep::kind).toList());
        assertTrue(steps.get(1).roleIds().containsAll(List.of(6, 24)), "狼美人和狼人一起刀");
        assertEquals(List.of(24), steps.get(2).roleIds());
        assertEquals("狼美人", steps.get(2).roleName());
        assertEquals("骑士", steps.get(5).roleName());
    }

    @Test
    void theWhiteWolfKingKnifesWithTheWolves() {
        // 11 白狼王骑士：守卫 → 狼人 + 白狼王 → 女巫 → 预言家 → 骑士（空步）
        Map<Integer, RoleEntity> roles = new java.util.HashMap<>(ROLES24);
        roles.put(10, role(10, "白狼王", "狼人", "white_wolf_king"));
        List<NightPlan.NightStep> steps = NightPlan.build(BoardRuleDetail.empty(),
                List.of(new BoardRoleRef(9, 4), new BoardRoleRef(1, 1), new BoardRoleRef(2, 1), new BoardRoleRef(25, 1),
                        new BoardRoleRef(4, 1), new BoardRoleRef(6, 3), new BoardRoleRef(10, 1)), roles, 1);
        assertEquals(List.of(NightKind.GUARD, NightKind.WOLF, NightKind.WITCH, NightKind.SEER, NightKind.IDLE),
                steps.stream().map(NightPlan.NightStep::kind).toList());
        assertTrue(steps.get(1).roleIds().containsAll(List.of(6, 10)), "白狼王和狼人一起刀");
        assertEquals("骑士", steps.get(4).roleName());
    }

    @Test
    void wolfKingJoinsTheWolfStep() {
        // 狼王守卫：狼王和狼人一起睁眼刀人，不单独成步
        List<NightPlan.NightStep> steps = NightPlan.build(BoardRuleDetail.empty(),
                List.of(new BoardRoleRef(1, 1), new BoardRoleRef(2, 1), new BoardRoleRef(3, 1), new BoardRoleRef(4, 1),
                        new BoardRoleRef(11, 1), new BoardRoleRef(6, 3), new BoardRoleRef(9, 4)), ROLES, 1);
        assertEquals(List.of(NightKind.GUARD, NightKind.WOLF, NightKind.WITCH, NightKind.SEER, NightKind.HUNTER),
                steps.stream().map(NightPlan.NightStep::kind).toList());
        assertTrue(steps.get(1).roleIds().containsAll(List.of(6, 11)));
    }

    @Test
    void defaultOrderOnlyIncludesRolesInTheLineup() {
        // 守卫九人局：3 狼、预言家、女巫、守卫、3 平民，没有猎人
        List<NightPlan.NightStep> steps = NightPlan.build(BoardRuleDetail.empty(),
                List.of(new BoardRoleRef(6, 3), new BoardRoleRef(1, 1), new BoardRoleRef(2, 1), new BoardRoleRef(4, 1), new BoardRoleRef(9, 3)),
                ROLES, 1);
        assertEquals(List.of(NightKind.GUARD, NightKind.WOLF, NightKind.WITCH, NightKind.SEER), steps.stream().map(NightPlan.NightStep::kind).toList());
        assertTrue(steps.get(1).team());
        assertEquals(List.of(0, 1, 2, 3), steps.stream().map(NightPlan.NightStep::index).toList());
    }

    @Test
    void configuredOrderMergesWolvesIntoOneStep() {
        BoardRuleDetail detail = new BoardRuleDetail(null, List.of(
                new BoardRuleDetail.NightStep(6, "狼人睁眼"),
                new BoardRuleDetail.NightStep(10, "白狼王睁眼"),
                new BoardRuleDetail.NightStep(2, "女巫睁眼"),
                new BoardRuleDetail.NightStep(15, "织梦人睁眼"),
                new BoardRuleDetail.NightStep(8, "白痴睁眼")
        ), List.of(), List.of());
        List<NightPlan.NightStep> steps = NightPlan.build(detail,
                List.of(new BoardRoleRef(6, 2), new BoardRoleRef(10, 1), new BoardRoleRef(2, 1), new BoardRoleRef(15, 1), new BoardRoleRef(8, 1)),
                ROLES, 2);
        // 白痴是 5 秒空步（按配置的位置）；织梦人没登记，只播报
        assertEquals(List.of(NightKind.WOLF, NightKind.WITCH, NightKind.GENERIC, NightKind.IDLE), steps.stream().map(NightPlan.NightStep::kind).toList());
        assertEquals(List.of(6, 10), steps.get(0).roleIds());
        assertEquals("织梦人", steps.get(2).roleName());
        assertEquals(25, steps.get(2).durationSeconds());
    }

    @Test
    void wolfDurationIs90OnTheFirstNightThen60() {
        List<BoardRoleRef> lineup = List.of(new BoardRoleRef(6, 2), new BoardRoleRef(1, 1), new BoardRoleRef(9, 2));
        assertEquals(90, NightPlan.build(BoardRuleDetail.empty(), lineup, ROLES, 1).get(0).durationSeconds());
        assertEquals(60, NightPlan.build(BoardRuleDetail.empty(), lineup, ROLES, 2).get(0).durationSeconds());
        assertEquals(30, NightPlan.build(BoardRuleDetail.empty(), lineup, ROLES, 2).get(1).durationSeconds());
    }

    @Test
    void durationsComeFromTheRoomRules() {
        com.wolfbook.backend.domain.JudgeRules rules = new com.wolfbook.backend.domain.JudgeRules(
                null, null, null, null, null, null, 40, 20);
        List<BoardRoleRef> lineup = List.of(new BoardRoleRef(4, 1), new BoardRoleRef(6, 2), new BoardRoleRef(9, 2));
        List<NightPlan.NightStep> first = NightPlan.build(BoardRuleDetail.empty(), lineup, ROLES, 1, rules);
        assertEquals(20, first.get(0).durationSeconds(), "守卫用单人时长");
        assertEquals(70, first.get(1).durationSeconds(), "首夜狼队多 30 秒互认队友");
        assertEquals(40, NightPlan.build(BoardRuleDetail.empty(), lineup, ROLES, 2, rules).get(1).durationSeconds());
    }

    @Test
    void lineStartsWithTheRoleName() {
        List<NightPlan.NightStep> steps = NightPlan.build(BoardRuleDetail.empty(),
                List.of(new BoardRoleRef(6, 2), new BoardRoleRef(3, 1)), ROLES, 1);
        assertTrue(steps.get(0).line().startsWith("狼人请睁眼"));
        assertTrue(steps.get(1).line().startsWith("猎人请睁眼"));
    }

    @Test
    void witchBeforeWolvesIsRejected() {
        BoardRuleDetail detail = new BoardRuleDetail(null, List.of(
                new BoardRuleDetail.NightStep(2, "女巫"),
                new BoardRuleDetail.NightStep(6, "狼人")
        ), List.of(), List.of());
        List<NightPlan.NightStep> steps = NightPlan.build(detail, List.of(new BoardRoleRef(2, 1), new BoardRoleRef(6, 2)), ROLES, 1);
        ApiException error = assertThrows(ApiException.class, () -> NightPlan.validateOrder(steps));
        assertEquals(4000, error.getCode());
    }

    @Test
    void guardAfterWolvesIsRejected() {
        BoardRuleDetail detail = new BoardRuleDetail(null, List.of(
                new BoardRuleDetail.NightStep(6, "狼人"),
                new BoardRuleDetail.NightStep(4, "守卫")
        ), List.of(), List.of());
        List<NightPlan.NightStep> steps = NightPlan.build(detail, List.of(new BoardRoleRef(4, 1), new BoardRoleRef(6, 2)), ROLES, 1);
        assertThrows(ApiException.class, () -> NightPlan.validateOrder(steps));
    }

    /** 08 通灵师机械狼人：没配夜间顺序。 */
    private static final Map<Integer, RoleEntity> ROLES_08 = Map.of(
            14, role(14, "通灵师", "好人", "psychic"),
            2, role(2, "女巫", "好人", "witch"),
            3, role(3, "猎人", "好人", "hunter"),
            4, role(4, "守卫", "好人", "guard"),
            6, role(6, "狼人", "狼人", "wolf"),
            12, role(12, "机械狼", "狼人", "mech_wolf"),
            9, role(9, "平民", "好人", "villager")
    );
    private static final List<BoardRoleRef> LINEUP_08 = List.of(new BoardRoleRef(9, 4), new BoardRoleRef(14, 1), new BoardRoleRef(2, 1),
            new BoardRoleRef(3, 1), new BoardRoleRef(4, 1), new BoardRoleRef(6, 3), new BoardRoleRef(12, 1));
    /** 01 预女猎白。 */
    private static final List<BoardRoleRef> LINEUP_01 = List.of(new BoardRoleRef(9, 4), new BoardRoleRef(1, 1), new BoardRoleRef(2, 1),
            new BoardRoleRef(3, 1), new BoardRoleRef(8, 1), new BoardRoleRef(6, 4));

    @Test
    void mechWolfWakesFirstAndPsychicWithTheSeer() {
        List<NightKind> kinds = NightPlan.build(BoardRuleDetail.empty(), LINEUP_08, ROLES_08, 1).stream().map(NightPlan.NightStep::kind).toList();
        assertEquals(List.of(NightKind.MECH_WOLF, NightKind.GUARD, NightKind.WOLF, NightKind.WITCH, NightKind.PSYCHIC, NightKind.HUNTER), kinds);
        // 机械狼不在狼队那一步
        assertEquals(List.of(6), NightPlan.build(BoardRuleDetail.empty(), LINEUP_08, ROLES_08, 1).get(2).roleIds());
    }

    @Test
    void idiotGetsAFiveSecondIdleStepAtTheEnd() {
        List<NightPlan.NightStep> steps = NightPlan.build(BoardRuleDetail.empty(), LINEUP_01, ROLES, 1);
        assertEquals(List.of(NightKind.WOLF, NightKind.WITCH, NightKind.SEER, NightKind.HUNTER, NightKind.IDLE),
                steps.stream().map(NightPlan.NightStep::kind).toList());
        NightPlan.NightStep last = steps.get(steps.size() - 1);
        assertEquals(5, last.durationSeconds());
        assertEquals("白痴", last.roleName());
    }

    @Test
    void mechWolfAndPsychicStepsUseTheRoleSeconds() {
        com.wolfbook.backend.domain.JudgeRules rules = new com.wolfbook.backend.domain.JudgeRules(
                null, null, null, null, null, null, 60, 45);
        List<NightPlan.NightStep> steps = NightPlan.build(BoardRuleDetail.empty(), LINEUP_08, ROLES_08, 2, rules);
        assertEquals(45, steps.get(0).durationSeconds(), "机械狼");
        assertEquals(45, steps.get(4).durationSeconds(), "通灵师");
        assertTrue(steps.get(4).line().startsWith("通灵师请睁眼"));
    }

    @Test
    void mechWolfAfterWolvesIsRejected() {
        BoardRuleDetail detail = new BoardRuleDetail(null, List.of(
                new BoardRuleDetail.NightStep(6, "狼人"),
                new BoardRuleDetail.NightStep(12, "机械狼")
        ), List.of(), List.of());
        List<NightPlan.NightStep> steps = NightPlan.build(detail, LINEUP_08, ROLES_08, 1);
        assertThrows(ApiException.class, () -> NightPlan.validateOrder(steps));
    }

    private static RoleEntity role(int id, String name, String faction, String mechanic) {
        RoleEntity role = new RoleEntity();
        role.setId(id);
        role.setName(name);
        role.setFaction(faction);
        role.setMechanic(mechanic);
        return role;
    }
}
