package com.wolfbook.backend.service.judge;

import com.wolfbook.backend.entity.RoleEntity;
import com.wolfbook.backend.support.JudgeSupportLevels;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class RoleSkillRegistryTests {

    @Test
    void fromCodeIgnoresCaseAndUnknown() {
        assertEquals(Optional.of(Mechanic.GUARD), Mechanic.fromCode(" Guard "));
        assertTrue(Mechanic.fromCode("demon_hunter").isEmpty());
        assertTrue(Mechanic.fromCode(null).isEmpty());
        assertTrue(Mechanic.fromCode("  ").isEmpty());
    }

    @Test
    void mechanicsCarryTheirNightBehaviour() {
        assertEquals(NightKind.WITCH, Mechanic.WITCH.nightKind());
        assertEquals(Set.of("save", "poison", "none"), Mechanic.WITCH.actions());
        assertEquals(NightKind.NONE, Mechanic.VILLAGER.nightKind());
        assertTrue(Mechanic.WOLF.wolfTeam());
        assertFalse(Mechanic.WOLF.solo());
        assertTrue(Mechanic.GUARD.solo());
    }

    @Test
    void nightPriorityMatchesTheSpec() {
        assertEquals(List.of(1, 2, 3, 4), List.of(Mechanic.GUARD.nightPriority(), Mechanic.WOLF.nightPriority(),
                Mechanic.WITCH.nightPriority(), Mechanic.SEER.nightPriority()));
    }

    @Test
    void renamedRoleWithAMechanicCountsAsSupported() {
        // 角色叫「看门人」，机制是守卫：板子仍是 full
        assertEquals(JudgeSupportLevels.FULL, RoleSkillRegistry.supportLevel(List.of(
                role("看门人", "好人", "guard"), role("狼人", "狼人", "wolf"), role("村民", "好人", "villager"))));
    }

    @Test
    void wolfKingBoardIsFull() {
        assertEquals(JudgeSupportLevels.FULL, RoleSkillRegistry.supportLevel(List.of(
                role("预言家", "好人", "seer"), role("女巫", "好人", "witch"), role("猎人", "好人", "hunter"),
                role("守卫", "好人", "guard"), role("黑狼王", "狼人", "wolf_king"), role("狼人", "狼人", "wolf"),
                role("平民", "好人", "villager"))));
        Mechanic wolfKing = Mechanic.fromCode("wolf_king").orElseThrow();
        assertEquals(Mechanic.WOLF_KING, wolfKing);
        assertTrue(wolfKing.wolfTeam());
        assertEquals(NightKind.WOLF, wolfKing.nightKind());
        assertTrue(wolfKing.canShoot());
        assertEquals("狼王", wolfKing.label());
        assertEquals(Mechanic.WOLF_KING, RoleSkillRegistry.legacyMechanic("黑狼王").orElseThrow());
    }

    @Test
    void wolfBeautyKnightBoardIsFull() {
        // 24 狼美人骑士：狼美人跟狼队一起刀、不能自爆；骑士夜里是空步、白天能决斗
        assertEquals(JudgeSupportLevels.FULL, RoleSkillRegistry.supportLevel(List.of(
                role("平民", "好人", "villager"), role("预言家", "好人", "seer"), role("女巫", "好人", "witch"),
                role("骑士", "好人", "knight"), role("守卫", "好人", "guard"), role("狼人", "狼人", "wolf"),
                role("狼美人", "狼人", "wolf_beauty"))));
        assertTrue(Mechanic.WOLF_BEAUTY.wolfTeam());
        assertEquals(NightKind.WOLF, Mechanic.WOLF_BEAUTY.nightKind());
        assertFalse(Mechanic.WOLF_BEAUTY.canSelfDestruct());
        assertTrue(Mechanic.WOLF_BEAUTY.charms());
        assertEquals(NightKind.IDLE, Mechanic.KNIGHT.nightKind());
        assertTrue(Mechanic.KNIGHT.canDuel());
        assertFalse(Mechanic.WOLF.canDuel());
        assertFalse(Mechanic.WOLF.charms());
    }

    @Test
    void onlyHunterAndWolfKingCanShoot() {
        assertTrue(Mechanic.HUNTER.canShoot());
        assertFalse(Mechanic.WOLF.canShoot());
        assertFalse(Mechanic.IDIOT.canShoot());
    }

    @Test
    void roleWithoutMechanicMakesTheBoardPartial() {
        assertEquals(JudgeSupportLevels.PARTIAL, RoleSkillRegistry.supportLevel(List.of(
                role("守卫", "好人", null), role("狼人", "狼人", "wolf"))));
        assertEquals(JudgeSupportLevels.MANUAL_ONLY, RoleSkillRegistry.supportLevel(List.of(
                role("摄梦人", "好人", null), role("爱神", "第三方", null))));
    }

    @Test
    void thirdPartyKeepsABoardPartial() {
        assertEquals(JudgeSupportLevels.PARTIAL, RoleSkillRegistry.supportLevel(List.of(
                role("狼人", "狼人", "wolf"), role("情侣", "第三方", "villager"))));
    }

    @Test
    void wolfTeamFollowsTheMechanicFirst() {
        assertTrue(RoleSkillRegistry.isWolfTeam(Mechanic.WOLF, "夜行者", "狼人"));
        assertFalse(RoleSkillRegistry.isWolfTeam(Mechanic.SEER, "狼人", "狼人"));
        // 没有机制时沿用一期规则：狼人阵营里除了石像鬼、机械狼都跟狼队一起
        assertTrue(RoleSkillRegistry.isWolfTeam(null, "白狼王", "狼人"));
        assertFalse(RoleSkillRegistry.isWolfTeam(null, "石像鬼", "狼人"));
        assertFalse(RoleSkillRegistry.isWolfTeam(null, "预言家", "好人"));
    }

    @Test
    void legacyNamesMapToMechanicsForOldSeats() {
        assertEquals(Optional.of(Mechanic.GUARD), RoleSkillRegistry.legacyMechanic("守卫"));
        assertEquals(Optional.of(Mechanic.VILLAGER), RoleSkillRegistry.legacyMechanic("平民"));
        assertTrue(RoleSkillRegistry.legacyMechanic("摄梦人").isEmpty());
    }

    @Test
    void legacyChineseActionNamesMapToTheEnglishOnes() {
        assertEquals("kill", RoleSkillRegistry.LEGACY_ACTIONS.get("刀人"));
        assertEquals("none", RoleSkillRegistry.LEGACY_ACTIONS.get("空守"));
        assertEquals("check", RoleSkillRegistry.LEGACY_ACTIONS.get("查验"));
    }

    @Test
    void psychicAndMechWolfAreMechanics() {
        assertEquals(NightKind.PSYCHIC, Mechanic.PSYCHIC.nightKind());
        assertEquals(Integer.valueOf(4), Mechanic.PSYCHIC.nightPriority());
        assertEquals(NightKind.MECH_WOLF, Mechanic.MECH_WOLF.nightKind());
        assertEquals(Integer.valueOf(0), Mechanic.MECH_WOLF.nightPriority());
        assertFalse(Mechanic.MECH_WOLF.wolfTeam());
        assertFalse(Mechanic.MECH_WOLF.canShoot());
        assertFalse(Mechanic.MECH_WOLF.canSelfDestruct());
        assertEquals(Set.of("learn", "none", "check", "poison", "guard", "kill", "kill_pierce"), Mechanic.MECH_WOLF.actions());
        assertEquals(Optional.of(Mechanic.PSYCHIC), RoleSkillRegistry.legacyMechanic("通灵师"));
        assertEquals(Optional.of(Mechanic.MECH_WOLF), RoleSkillRegistry.legacyMechanic("机械狼"));
    }

    @Test
    void idiotHasAFiveSecondIdleStep() {
        assertEquals(NightKind.IDLE, Mechanic.IDIOT.nightKind());
        assertEquals(Set.of("confirm"), Mechanic.IDIOT.actions());
    }

    @Test
    void mechWolfBoardIsFull() {
        assertEquals(JudgeSupportLevels.FULL, RoleSkillRegistry.supportLevel(List.of(
                role("通灵师", "好人", "psychic"), role("女巫", "好人", "witch"), role("猎人", "好人", "hunter"),
                role("守卫", "好人", "guard"), role("狼人", "狼人", "wolf"), role("机械狼", "狼人", "mech_wolf"),
                role("平民", "好人", "villager"))));
        assertFalse(RoleSkillRegistry.isWolfTeam(Mechanic.MECH_WOLF, "机械狼", "狼人"));
    }

    @Test
    void whiteWolfKingBoardIsFull() {
        // 11 白狼王骑士：白狼王跟狼队一起刀、能自爆，自爆后能带走一人；出局时不能开枪
        assertEquals(JudgeSupportLevels.FULL, RoleSkillRegistry.supportLevel(List.of(
                role("平民", "好人", "villager"), role("预言家", "好人", "seer"), role("女巫", "好人", "witch"),
                role("骑士", "好人", "knight"), role("守卫", "好人", "guard"), role("狼人", "狼人", "wolf"),
                role("白狼王", "狼人", "white_wolf_king"))));
        Mechanic whiteWolfKing = Mechanic.fromCode("white_wolf_king").orElseThrow();
        assertTrue(whiteWolfKing.wolfTeam());
        assertEquals(NightKind.WOLF, whiteWolfKing.nightKind());
        assertEquals(Set.of("kill", "none"), whiteWolfKing.actions());
        assertTrue(whiteWolfKing.canSelfDestruct());
        assertFalse(whiteWolfKing.canShoot(), "被刀、被放逐、被毒出局都不能带人");
        assertTrue(whiteWolfKing.takesOnSelfDestruct());
        assertEquals(whiteWolfKing, RoleSkillRegistry.legacyMechanic("白狼王").orElseThrow());
    }

    @Test
    void onlyTheWhiteWolfKingTakesSomeoneWhenExploding() {
        for (Mechanic mechanic : Mechanic.values()) {
            assertEquals("white_wolf_king".equals(mechanic.code()), mechanic.takesOnSelfDestruct(), mechanic.code());
        }
    }

    @Test
    void onlyWolvesAndWolfKingsCanSelfDestruct() {
        Set<Mechanic> exploders = Set.of(Mechanic.WOLF, Mechanic.WOLF_KING, Mechanic.fromCode("white_wolf_king").orElseThrow());
        for (Mechanic mechanic : Mechanic.values()) {
            assertEquals(exploders.contains(mechanic), mechanic.canSelfDestruct(), mechanic.code());
        }
    }

    private static RoleEntity role(String name, String faction, String mechanic) {
        RoleEntity role = new RoleEntity();
        role.setName(name);
        role.setFaction(faction);
        role.setMechanic(mechanic);
        return role;
    }
}
