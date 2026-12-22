/* ============================================================
   아우렐리아: 바람의 섬 — 웹 3D 툰 셰이딩 액션 어드벤처 (1단계)
   Three.js r147 (local three.min.js) · no external network
   ============================================================ */
(function () {
'use strict';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rand = (a, b) => a + Math.random() * (b - a);
const easeOut = t => 1 - (1 - t) * (1 - t);
const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
const shortestAngle = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
const dist2d = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

const $ = s => document.querySelector(s);
const canvas = $('#game');
if (!window.THREE) {
  document.body.innerHTML = '<div style="color:#fff;padding:24px;font:16px sans-serif">3D 라이브러리를 불러오지 못했어요.</div>';
  return;
}

/* ------------------------------ state ------------------------------ */
const state = {
  started: false, realTime: 0, timeScale: 1, slowmo: 0, hitstop: 0, camShake: 0,
  camKickX: 0, camKickZ: 0, camZoom: 0, lastHit: null,
  bossDeadT: -1, victoryShown: false, zone: null, floatT: 0, defeatT: -1,
  activeBoss: null, namedBannerT: 0, frozen: false, playTime: 0
};
const stats = { parries: 0, streak: 0, bestStreak: 0, counters: 0, guards: 0, reflects: 0, lastParryT: -99, ripostes: 0, riposteChances: 0, heals: 0, lifesteal: 0, healed: 0, springs: 0, kills: 0, clashes: 0, airParries: 0, airClashes: 0 };

/* ------------------------------ v12: progression (Hollow-Knight style slow growth), wind crystals & skill tree ------------------------------ */
const SAVE_KEYS = ['aurelia_v4_meta', 'aurelia_v4_skills', 'aurelia_v4_warps', 'aurelia_v4_steles', 'aurelia_v4_chests', 'aurelia_v4_bosses', 'aurelia_v4_named'];
const JOURNAL_KEY = 'aurelia_v6_journal';
const SAVE_VERSION = 13;
/* v12: 레벨/경험치 시스템 완전 제거 — 레벨·XP·SP 필드는 없다.
   유일한 성장 경로: ① 보스 처치 유물 각성 ② 탐험 중 찾는 태고의 결정·성소 상자 ③ 바람의 결정(shards)을 묵직하게 모아 천천히 여는 스킬·검 연마 */
function freshProgress() {
  return {
    shards: 0, totalShards: 0, maxHpBonus: 0, atkBonus: 0, swordLv: 0,
    skills: {}, warps: { meadow: true }, steles: {}, chests: {}, bosses: {}, named: {},
    abilities: { dash: false, glider: false, doubleJump: false },
    sealTier: 0, relics: {}, dchests: {}, crystals: {}, crystalCount: 0,
    guardKills: {}, gates: {},   /* v13: 던전 수호 몹 처치 기록 + 열린 보스방 봉인 게이트 */
    seenPrologue: false, endingShown: false, journal: {},
    v14: { chests: {}, vistas: {}, challenges: {}, puzzles: {}, bonfires: {}, lore: {}, broken: {} }   /* v14: 던전 진입로 탐험 발견 */
  };
}
const progress = freshProgress();
/* v6 relics (Hollow-Knight style awakenings): boss / elite rewards + passive powers */
const RELICS = [
  { id: 'ab_dash', icon: '⚡', name: '바람의 망토 각성', short: '질주 도약', desc: '공중 대시({roll} 또는 ⚡) 해금 — 모래 협곡과 끊긴 시계 다리를 건너뛴다', src: '등대 성채 정예 수호기사', kind: 'ability' },
  { id: 'ab_glider', icon: '🕊️', name: '창공의 날개 각성', short: '글라이더', desc: '공중에서 {jump} 길게 눌러 활공 — 상승 기류로 천공 신전에 오른다', src: '라그니르(설산) 또는 크라켄(산호)', kind: 'ability' },
  { id: 'ab_doubleJump', icon: '✨', name: '영혼의 이중 도약 각성', short: '이중 도약', desc: '공중에서 한 번 더 도약({jump}) — 피라미드 제단과 시계탑 발코니에 닿는다', src: '사막·버섯숲·화산의 핵심 보스', kind: 'ability' },
  { id: 'arkas', icon: '🌟', name: '별빛의 맹세', short: '별빛 기사', desc: '최대 HP +6 · 최대 스태미나 +15', src: '고대 기사 · 아르카스', kind: 'relic' },
  { id: 'frost', icon: '❄️', name: '서리 심장', short: '서리 거신', desc: '칼날 클래시(공격 맞받아치기) 성공 시 적을 냉기로 동결시켜 더 오래 묶는다', src: '서리 거신 · 라그니르', kind: 'relic' },
  { id: 'lava', icon: '🔥', name: '잿빛 검혼', short: '잿빛 군주', desc: '공격 적중 시 화염 폭발과 화상 도트 피해 추가', src: '잿빛 군주 · 볼카르', kind: 'relic' },
  { id: 'sky', icon: '🌩️', name: '폭풍의 가호', short: '폭풍 성기사단장', desc: '피격 시 폭풍 충격파로 주변 적 반격 · 스킬 쿨다운 15% 감소', src: '폭풍 성기사단장 · 젠', kind: 'relic' },
  { id: 'kraken', icon: '🌊', name: '심해의 가호', short: '심해 크라켄', desc: '화상·수중 저항 + 검 가드 피해 30% 감소', src: '심해 크라켄 · 아비소스', kind: 'relic' },
  { id: 'sunlord', icon: '☀️', name: '태양의 심장', short: '태양 모래 군주', desc: '최대 스태미나 +25 · 스태미나 회복 +30%', src: '태양 모래 군주 · 라호르', kind: 'relic' },
  { id: 'forestking', icon: '🍄', name: '포자 흡혈', short: '고대 숲 정령왕', desc: '타격 시 마나·HP를 조금씩 흡수하고 처치 시 더 크게 회복', src: '고대 숲 정령왕 · 실바누스', kind: 'relic' },
  { id: 'automaton', icon: '⚙️', name: '시계태엽 과부하', short: '오토마톤 로드', desc: '모든 스킬 쿨다운 35% 감소 · 대시 쿨다운 35% 감소', src: '오토마톤 로드 · 크로니우스', kind: 'relic' }
];
const RELIC_MAP = {};
RELICS.forEach(function (r) { RELIC_MAP[r.id] = r; });
function relicOwned(id) {
  const r = RELIC_MAP[id];
  if (!r) return false;
  if (r.kind === 'ability') return !!progress.abilities[r.id.slice(3)];
  return !!progress.relics[id];
}
(function loadProgress() {
  try {
    const raw = localStorage.getItem(SAVE_KEYS[0]);
    const meta = raw ? JSON.parse(raw) : null;
    if (!meta || meta.v !== SAVE_VERSION) {
      /* v12: 이전 세이브(레벨·XP·SP·구 코스트 체계)는 폐기하고 바람의 마을에서 깨끗한 v12 상태로 시작한다 */
      if (raw !== null) { SAVE_KEYS.forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} }); try { localStorage.removeItem(JOURNAL_KEY); } catch (e) {} }
      try { localStorage.setItem(SAVE_KEYS[0], JSON.stringify({ v: SAVE_VERSION })); } catch (e) {}
      return;
    }
    function rd(k) { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; }
    progress.shards = meta.shards | 0; progress.totalShards = meta.totalShards | 0; progress.swordLv = meta.swordLv | 0;
    progress.maxHpBonus = meta.maxHpBonus | 0; progress.atkBonus = meta.atkBonus || 0;
    progress.skills = rd(SAVE_KEYS[1]) || {};
    progress.warps = Object.assign({ meadow: true }, rd(SAVE_KEYS[2]) || {});
    progress.steles = rd(SAVE_KEYS[3]) || {};
    progress.chests = rd(SAVE_KEYS[4]) || {};
    progress.bosses = rd(SAVE_KEYS[5]) || {};
    progress.named = rd(SAVE_KEYS[6]) || {};
    progress.abilities = Object.assign({ dash: false, glider: false, doubleJump: false }, meta.abilities || {});
    progress.sealTier = meta.sealTier | 0; progress.relics = meta.relics || {}; progress.dchests = meta.dchests || {};
    progress.crystals = meta.crystals || {}; progress.crystalCount = meta.crystalCount | 0;
    progress.guardKills = meta.guardKills || {}; progress.gates = meta.gates || {};
    progress.v14 = Object.assign({ chests: {}, vistas: {}, challenges: {}, puzzles: {}, bonfires: {}, lore: {}, broken: {} }, meta.v14 || {});
    progress.seenPrologue = !!meta.seenPrologue; progress.endingShown = !!meta.endingShown;
    try { const jr = localStorage.getItem(JOURNAL_KEY); progress.journal = jr ? JSON.parse(jr) : {}; } catch (e) { progress.journal = {}; }
    /* mid-run v6 세이브 보정: 보스/정예 격파 기록에서 봉인 단계·유물을 되살린다 */
    function syn() { if (progress.bosses.arkas || progress.named['등대 성채의 정예 기사 · 발드란']) { progress.sealTier = Math.max(progress.sealTier, 1); if (progress.bosses.arkas) progress.relics.arkas = true; } if (progress.bosses.frost || progress.bosses.kraken) { progress.sealTier = Math.max(progress.sealTier, 2); } if (progress.bosses.lava || progress.bosses.sunlord || progress.bosses.forestking) progress.sealTier = Math.max(progress.sealTier, 3); ['arkas','frost','lava','sky','kraken','sunlord','forestking','automaton'].forEach(function (k) { if (progress.bosses[k]) progress.relics[k] = true; }); }
    syn();
  } catch (e) {}
})();
let saveProgressT = null;
function saveProgressSoon() {
  if (saveProgressT) clearTimeout(saveProgressT);
  saveProgressT = setTimeout(function () {
    try {
      localStorage.setItem(SAVE_KEYS[0], JSON.stringify({
        v: SAVE_VERSION, shards: progress.shards, totalShards: progress.totalShards, swordLv: progress.swordLv,
        maxHpBonus: progress.maxHpBonus, atkBonus: progress.atkBonus, abilities: progress.abilities,
        sealTier: progress.sealTier, relics: progress.relics, dchests: progress.dchests,
        crystals: progress.crystals, crystalCount: progress.crystalCount,
        guardKills: progress.guardKills, gates: progress.gates, v14: progress.v14,
        seenPrologue: progress.seenPrologue, endingShown: progress.endingShown
      }));
      localStorage.setItem(SAVE_KEYS[1], JSON.stringify(progress.skills));
      localStorage.setItem(SAVE_KEYS[2], JSON.stringify(progress.warps));
      localStorage.setItem(SAVE_KEYS[3], JSON.stringify(progress.steles));
      localStorage.setItem(SAVE_KEYS[4], JSON.stringify(progress.chests));
      localStorage.setItem(SAVE_KEYS[5], JSON.stringify(progress.bosses));
      localStorage.setItem(SAVE_KEYS[6], JSON.stringify(progress.named));
      localStorage.setItem(JOURNAL_KEY, JSON.stringify(progress.journal || {}));
    } catch (e) {}
  }, 250);
}
/* v12: 새 게임(초기화) — localStorage 저장 전체 삭제 후 바람의 마을에서 재시작 */
function resetGameProgress() {
  try { SAVE_KEYS.forEach(function (k) { localStorage.removeItem(k); }); } catch (e) {}
  try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf('aurelia_') === 0) localStorage.removeItem(k); }); } catch (e) {}
  try { localStorage.setItem(SAVE_KEYS[0], JSON.stringify({ v: SAVE_VERSION })); } catch (e) {}
  try { location.reload(); } catch (e) {}
}
const SKILL_TREES = [
  { id: 'blade', name: '검술', icon: '⚔️', nodes: [
    { id: 'b1', name: '예리한 칼날', icon: '🗡️', desc: '공격력 +15%', cost: 12 },
    { id: 'b2', name: '광폭한 베기', icon: '🌀', desc: '공격 사거리 +18% · 반격 일섬 피해 +30% · 공격 속도 소폭 상승', cost: 20, req: 'b1' },
    { id: 'b3', name: '초승달 검기 [액티브]', icon: '🌙', desc: '[{skill1Long}] 거대한 초승달 검기를 날려 관통 (26 피해). 스킬 트리 투자만큼 검기가 커지고 화려해짐', cost: 32, req: 'b2' },
    { id: 'b4', name: '만월의 검기', icon: '🌕', desc: '초승달 검기 3갈래 발사 + 적중 시 폭발 · 검기 피해 +45% · 공격 속도 상승', cost: 48, req: 'b3' },
    { id: 'b5', name: '성광 메테오 [액티브]', icon: '🌠', desc: '[{skill4Long}] 하늘에서 성광 운석을 소환해 광역 폭발 (52 피해 · 기절). 검술 투자만큼 위력과 폭발 범위 증가', cost: 64, req: 'b4' }
  ] },
  { id: 'ward', name: '방어·클래시', icon: '🗡️', nodes: [
    { id: 'p1', name: '굳건한 검격', icon: '⚔️', desc: '검으로 막기({guard}) 스태미나 소모 -25% · 막기 무피해 판정 +0.10초 · ⚔️ 칼로 막기 성공 시 마나 +4 (칼날 클래시는 공격 1회 무피해로 씹기 전용 — 추가 보상 없음)', cost: 12 },
    { id: 'p2', name: '칼날 클래시 [진화]', icon: '⚔️', desc: '칼날 클래시 적 경직 +0.02초 · 반사 피해 +50% · ✈️ 공중 패링 보강: 공중 방어({guard})·칼날 클래시({attack}) 성공 시 짧은 히트스톱 + 체공 + 소폭 재도약(vy 4.6 · 이중 도약 리셋) — 공중 방어·점프 패링 자체는 처음부터 가능', cost: 20, req: 'p1' },
    { id: 'p3', name: '반사 충격파', icon: '💫', desc: '칼날 클래시 성공 시 주변 황금 충격파 발동 · 투사체 반사 피해 +100%', cost: 32, req: 'p2' },
    { id: 'p4', name: '수호자의 분노', icon: '⚡', desc: '칼날 클래시 경직 +0.03초 · 적 처치 흡혈 +1 → +2 HP · 스턴된 적에게 주는 피해 +25% · 반사 피해 +50% · 액티브 스킬 스턴 +0.8초 · 방어 패링 성공 시 상대 경직 +0.15초', cost: 48, req: 'p3' }
  ] },
  { id: 'wind', name: '기동·생존', icon: '🌬️', nodes: [
    { id: 'm1', name: '바람의 체력', icon: '❤️', desc: '최대 체력 +8 · 최대 스태미나 +25', cost: 12 },
    { id: 'm2', name: '활공의 달인', icon: '🪶', desc: '글라이더 활공 속도 +35% · 상승 기류 상승력 +50% · 활공 스태미나 소모 -50%', cost: 20, req: 'm1' },
    { id: 'm3', name: '치유의 숨결', icon: '💚', desc: '힐 회복량 +8 · 힐 쿨다운 -45% · 마나 소모 -10', cost: 32, req: 'm2' },
    { id: 'm4', name: '폭풍의 심장 [액티브]', icon: '🌪️', desc: '[{skill2Long}] 폭풍 회전 참격 · [{skill3Long}] 천공 낙하 강타 해금 · 스태미나 최대치 +10 · 액티브 쿨다운 -15% · 공격 속도 소폭 상승 · 유성 낙하·비거 점프 시 충격파', cost: 48, req: 'm3' },
    { id: 'm5', name: '이중 도약 [기동]', icon: '✨', desc: '공중에서 한 번 더 도약 (2단 점프) · 피라미드 상층 제단 · 시계탑 발코니 같은 높은 곳에 도달', cost: 64, req: 'm4' }
  ] }
];
const SKILL_NODES = {};
SKILL_TREES.forEach(function (t) { t.nodes.forEach(function (n) { n.tree = t.id; SKILL_NODES[n.id] = n; }); });
const SK = {
  atkMult: 1, rangeMult: 1, riposteMult: 1, parryWindow: 0.26, guardCostMult: 1, parryShock: false, clashShock: false,
  reflectMult: 1, stunBonus: 0, stunDmgMult: 1, lifestealRiposte: 2, lifestealKill: 1,
  parryManaGain: 0, guardManaGain: 0, clashManaGain: 0, clashStagger: 0.04, parryStun: 0, riposteUnlocked: false, airParry: false,
  healAmt: 10, healCd: 0.9, healCost: 35, glideSpeed: 11, glideLift: 1, glideStamina: 1,
  waveUnlocked: false, waveTriple: false, waveMult: 1, whirlUnlocked: false, slamUnlocked: false, starUnlocked: false, activeCdMult: 1,
  bladePts: 0, wardPts: 0, windPts: 0
};
const BASE_MAX_HP = 12, BASE_MAX_STAMINA = 100;
function hasSkill(id) { return !!progress.skills[id]; }
function treePointsOf(treeId) {
  let n = 0;
  progress.skills && Object.keys(progress.skills).forEach(function (k) { if (progress.skills[k] && SKILL_NODES[k] && SKILL_NODES[k].tree === treeId) n += SKILL_NODES[k].cost; });
  return n;
}
/* v12: 전투 연출 성장 단계(0~3) — 레벨/XP 없음. 해금된 유물·각성 수와 해금한 스킬 수·투자량만으로 천천히 0→1→2→3 오른다.
   검 궤적 · 클래시 불꽃 스파크 · 가드 패링 충격파가 단계적으로 커지고 화려해진다. 0 = 기본(절제된 담백한 연출). */
function combatUpgradeLevel() {
  let relics = 0;
  RELICS.forEach(function (r) { if (relicOwned(r.id)) relics++; });
  let skills = 0, invest = 0;
  SKILL_TREES.forEach(function (t) { t.nodes.forEach(function (n) { if (hasSkill(n.id)) { skills++; invest += n.cost; } }); });
  const s = Math.min(4, relics) * 1.0 + Math.min(6, skills) * 0.45 + Math.min(2, invest / 90);
  return s >= 5.6 ? 3 : s >= 3.2 ? 2 : s >= 1.4 ? 1 : 0;
}
function recalcStats(noHeal) {
  SK.bladePts = treePointsOf('blade'); SK.wardPts = treePointsOf('ward'); SK.windPts = treePointsOf('wind');
  /* v12 growth: skill + boss relic rewards + blacksmith sword sharpening (no level/XP) */
  SK.atkMult = 1 + (hasSkill('b1') ? 0.15 : 0) + (progress.atkBonus || 0) + (progress.swordLv || 0) * 0.06;
  SK.rangeMult = 1 + (hasSkill('b2') ? 0.18 : 0);
  SK.riposteMult = 1 + (hasSkill('b2') ? 0.30 : 0);
  /* v9 성장형 보상: 기본은 순수 방어/맞받아치기(보상 없음)
     → p1 마나 회수 → p2 클래시 경직 강화 + 공중 패링 보강(체공·재도약) → p3 클래시 충격파 + 반사 강화 → p4 지배 */
  SK.parryWindow = 0.26 + (hasSkill('p1') ? 0.10 : 0);
  SK.guardCostMult = 1 - (hasSkill('p1') ? 0.25 : 0);
  SK.parryManaGain = 0;                                   /* v9: 전용 방어는 기본 보상 없음 */
  SK.guardManaGain = hasSkill('p1') ? 4 : 0;              /* p1: 방어 성공 시 마나 +4 */
  SK.clashManaGain = 0;                                   /* v13: 칼날 클래시 베네핏 축소 — 마나 회복 제거 (공격 1회 무피해로 씹기 전용) */
  SK.riposteUnlocked = false;                              /* v9: 자동 반격 일섬 제거 — 후속타는 플레이어가 직접 */
  /* v8/v9/v11: 공중 패링 보강(SK.airParry) — 공중 방어·공중 클래시 자체는 처음부터 기본 해금이고, 이 플래그는 체공·소폭 재도약·이중 도약 리셋 보너스에만 쓰인다 */
  SK.airParry = hasSkill('p2') || hasSkill('p3') || hasSkill('p4') || !!progress.abilities.doubleJump || !!progress.relics.arkas || !!progress.relics.kraken || !!progress.relics.sky;
  SK.parryShock = false;                                   /* v9: 전용 방어에는 충격파 없음 */
  SK.clashShock = hasSkill('p3');                          /* p3: 칼날 클래시 성공 시 황금 충격파 */
  SK.clashStagger = 0.04 + (hasSkill('p2') ? 0.02 : 0) + (hasSkill('p4') ? 0.03 : 0);   /* v13: 기본 경직 최소화(0.22 → 0.04), 후반 스킬은 소폭만 */
  SK.parryStun = hasSkill('p4') ? 0.15 : 0;                /* v14: 기본 방어 패링 경직 0.00초 — 후반 스킬(p4 수호자의 분노) 해금 시에만 짧은 경직 */
  SK.reflectMult = 1 + (hasSkill('p2') ? 0.5 : 0) + (hasSkill('p3') ? 1.0 : 0) + (hasSkill('p4') ? 0.5 : 0);
  SK.stunBonus = hasSkill('p4') ? 0.8 : 0;
  SK.stunDmgMult = hasSkill('p4') ? 1.25 : 1;
  SK.lifestealRiposte = hasSkill('p4') ? 4 : 2;
  SK.lifestealKill = hasSkill('p4') ? 2 : 1;
  SK.healAmt = 10 + (hasSkill('m3') ? 8 : 0);
  SK.healCd = 0.9 * (hasSkill('m3') ? 0.55 : 1);
  SK.healCost = 35 - (hasSkill('m3') ? 10 : 0);
  SK.glideSpeed = 11 * (1 + (hasSkill('m2') ? 0.35 : 0));
  SK.glideLift = 1 + (hasSkill('m2') ? 0.5 : 0);
  SK.glideStamina = hasSkill('m2') ? 0.5 : 1;
  SK.waveUnlocked = hasSkill('b3'); SK.waveTriple = hasSkill('b4');
  SK.waveMult = 1 + (hasSkill('b4') ? 0.45 : 0);
  SK.whirlUnlocked = hasSkill('m4'); SK.slamUnlocked = hasSkill('m4');
  SK.starUnlocked = hasSkill('b5');
  SK.activeCdMult = (hasSkill('m4') ? 0.75 : 1) * (progress.relics.sky ? 0.85 : 1) * (progress.relics.automaton ? 0.65 : 1);
  const prevMax = P.maxHp;
  P.maxHp = BASE_MAX_HP + (hasSkill('m1') ? 8 : 0) + (progress.relics.arkas ? 6 : 0) + (progress.maxHpBonus || 0);
  P.maxStamina = BASE_MAX_STAMINA + (hasSkill('m1') ? 25 : 0) + (progress.relics.arkas ? 15 : 0) + (progress.relics.sunlord ? 25 : 0);
  if (P.maxHp > prevMax && !noHeal) { P.hp = Math.min(P.maxHp, P.hp + (P.maxHp - prevMax)); }
  P.hp = Math.min(P.hp, P.maxHp); P.stamina = Math.min(P.stamina, P.maxStamina);
  if (typeof refreshHeartsDom === 'function') refreshHeartsDom();
  if (typeof refreshSPHud === 'function') refreshSPHud();
}
/* v12: 바람의 결정(shards) — 스킬 해금·검 연마의 유일한 화폐. 잡몹은 소량(1~2)만 떨어뜨린다(할로우 나이트의 Geo처럼) */
function grantCrystal(n, pos, label) {
  progress.shards += n; progress.totalShards += n;
  saveProgressSoon(); refreshSPHud();
  const at = pos ? new THREE.Vector3(pos.x, (pos.y || 0) + 2.4, pos.z) : new THREE.Vector3(P.pos.x, P.pos.y + 2.4, P.pos.z);
  popup('💎 바람의 결정 +' + n + (label ? ' · ' + label : ''), at, 'sp');
  spawnBurst(new THREE.Vector3(at.x, at.y - 1.1, at.z), 0xffe27a, 10, 3.0, { grav: -1, size: 1.2 });
  sfx('sp'); burstSPBadge();
}
function grantMaxHp(n, label) {
  progress.maxHpBonus = (progress.maxHpBonus || 0) + n;
  recalcStats(); saveProgressSoon();
  popup(label || ('최대 체력 +' + n), new THREE.Vector3(P.pos.x, P.pos.y + 2.8, P.pos.z), 'heal');
  spawnFxRing(new THREE.Vector3(P.pos.x, P.pos.y, P.pos.z), { color: 0xff7d95, r0: 0.4, r1: 3.0, dur: 0.45, yOff: 0.1, opacity: 0.9 });
  spawnBurst(new THREE.Vector3(P.pos.x, P.pos.y + 1.2, P.pos.z), 0xff8fa8, 18, 5, { grav: -1, size: 1.4 });
  flashHeal(); sfx('bless');
}


/* v7: tablet Safari reports a Macintosh UA, so rely on maxTouchPoints (plus coarse pointer) instead of UA sniffing */
const isTouch = (window.matchMedia && matchMedia('(pointer: coarse)').matches) || (navigator.maxTouchPoints > 0) || ('ontouchstart' in window);
const LITE = /[?&]lite=1/.test(location.search); // software-GL / low-power screenshot mode
if (isTouch) document.body.classList.add('isTouch');
/* virtual pad (joystick + action buttons): auto-shown on touch devices, toggleable with the 🎮 HUD button on any device */
let touchUIOn = (function () { try { const v = localStorage.getItem('aurelia_touchui'); return v === null ? isTouch : v === '1'; } catch (e) { return isTouch; } })();
function applyTouchUI() {
  document.body.classList.toggle('touchUI', !!touchUIOn);
  const b = document.getElementById('touchBtn');
  if (b) b.classList.toggle('on', !!touchUIOn);
}
applyTouchUI();

/* ------------------------------ renderer / scene ------------------------------ */
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !LITE, powerPreference: 'high-performance' });
renderer.setPixelRatio(LITE ? 1 : Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = LITE ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const FOG_COLOR = 0xc4e6ff;
scene.fog = new THREE.Fog(FOG_COLOR, 66, 205);

const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 1400);
const CAM_OFF = new THREE.Vector3(-8, 20, 20);   /* v13: 스폰 정면(남문 → 다리 → 갈림길 → 등대 성채 길)이 한눈에 보이도록 남향으로 조정 */
camera.position.set(0 + 14, 14, 15.5 + 20);

const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x5fa85c, 0.37);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xfff0d0, 0.64);
sun.castShadow = true;
const SHADOW_RES = LITE ? 512 : isTouch ? 1024 : 2048;
sun.shadow.mapSize.set(SHADOW_RES, SHADOW_RES);
sun.shadow.camera.left = -22; sun.shadow.camera.right = 22;
sun.shadow.camera.top = 22; sun.shadow.camera.bottom = -22;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 80;
sun.shadow.bias = -0.0007;
sun.shadow.normalBias = 0.035;
scene.add(sun);
scene.add(sun.target);
const SUN_OFF = new THREE.Vector3(16, 28, 11);

/* ------------------------------ toon helpers ------------------------------ */
const GRAD_DATA = new Uint8Array([86, 152, 214, 255]);
const GRAD = new THREE.DataTexture(GRAD_DATA, GRAD_DATA.length, 1, THREE.RedFormat);
GRAD.minFilter = GRAD.magFilter = THREE.NearestFilter;
GRAD.generateMipmaps = false;
GRAD.unpackAlignment = 1;
GRAD.needsUpdate = true;

function toonMat(color, opts) {
  return new THREE.MeshToonMaterial(Object.assign({ color: color, gradientMap: GRAD }, opts || {}));
}
function basicMat(color, opts) {
  return new THREE.MeshBasicMaterial(Object.assign({ color: color }, opts || {}));
}
/* v7: floor decal material — polygon offset + no depth write so painted rings/dials never z-fight with the slab */
function decalMat(color, opts) {
  return new THREE.MeshBasicMaterial(Object.assign({
    color: color, transparent: true, opacity: 1, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
  }, opts || {}));
}

/* ============================================================
   v6: procedural canvas textures — generated at boot, no network
   ============================================================ */
const PT_ANISO = (function () {
  try { return Math.max(4, Math.min(8, renderer.capabilities.getMaxAnisotropy())); } catch (e) { return 4; }
})();
const PT = (function () {
  function mk(size, draw) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d'); draw(g, size);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = PT_ANISO;
    t.needsUpdate = true;
    return t;
  }
  function speck(g, s, seed, cnt, a0, a1, cols, sz) {
    const r = mulberry32(seed);
    for (let i = 0; i < cnt; i++) {
      g.globalAlpha = a0 + r() * (a1 - a0);
      g.fillStyle = cols[(r() * cols.length) | 0];
      const w = (sz || 2) * (0.4 + r());
      g.fillRect(r() * s, r() * s, w, w);
    }
    g.globalAlpha = 1;
  }
  const T = {};
  T.grass = mk(128, function (g, s) {
    g.fillStyle = '#74c25a'; g.fillRect(0, 0, s, s);
    speck(g, s, 101, 420, 0.12, 0.34, ['#4c9c44', '#8ed866', '#5cb154', '#a6e57a', '#3f8a4c'], 3);
    const r = mulberry32(41);
    for (let i = 0; i < 110; i++) { const x = r() * s, y = r() * s; g.strokeStyle = r() < 0.5 ? 'rgba(56,126,52,.55)' : 'rgba(176,236,124,.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + r() * 3 - 1.5, y - 4 - r() * 4); g.stroke(); }
  });
  T.moss = mk(128, function (g, s) {
    g.fillStyle = '#5b9a6a'; g.fillRect(0, 0, s, s);
    speck(g, s, 202, 360, 0.14, 0.4, ['#3f7a58', '#7fc48c', '#4e8c62', '#a2dca0', '#2f5e52'], 4);
    const r = mulberry32(67);
    for (let i = 0; i < 26; i++) { g.strokeStyle = 'rgba(30,70,54,.4)'; g.lineWidth = 1.4; g.beginPath(); g.arc(r() * s, r() * s, 4 + r() * 10, 0, 6.28); g.stroke(); }
  });
  T.sand = mk(128, function (g, s) {
    g.fillStyle = '#edd292'; g.fillRect(0, 0, s, s);
    speck(g, s, 303, 300, 0.1, 0.26, ['#d9b56a', '#f8e6b4', '#cfa75c', '#fff0c8'], 2);
    for (let k = 0; k < 7; k++) {
      const y0 = k * 18 + 6;
      for (let pass = 0; pass < 2; pass++) {
        g.strokeStyle = pass === 0 ? 'rgba(176,134,72,.42)' : 'rgba(255,244,206,.55)';
        g.lineWidth = pass === 0 ? 2.2 : 1.4;
        g.beginPath();
        for (let x = 0; x <= s; x += 4) { const y = y0 + Math.sin(x * 0.13 + k * 1.3) * 4 + Math.sin(x * 0.31 + k) * 1.5 + pass * 2; if (x === 0) g.moveTo(x, y); else g.lineTo(x, y); }
        g.stroke();
      }
    }
  });
  T.snow = mk(128, function (g, s) {
    g.fillStyle = '#f1f8ff'; g.fillRect(0, 0, s, s);
    speck(g, s, 404, 300, 0.08, 0.22, ['#cfe4fa', '#ffffff', '#b8d6f2', '#e6f4ff'], 3);
    const r = mulberry32(88);
    for (let i = 0; i < 18; i++) { g.strokeStyle = 'rgba(150,190,230,.4)'; g.lineWidth = 1; g.beginPath(); g.moveTo(r() * s, r() * s); g.lineTo(r() * s, r() * s); g.stroke(); }
    for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(255,255,255,.95)'; g.fillRect(r() * s, r() * s, 1.6, 1.6); }
  });
  T.ice = mk(128, function (g, s) {
    g.fillStyle = '#a9e0fb'; g.fillRect(0, 0, s, s);
    speck(g, s, 505, 240, 0.1, 0.26, ['#d6f4ff', '#6fc4ec', '#bff0ff', '#4aa8dc'], 4);
    const r = mulberry32(97);
    for (let i = 0; i < 16; i++) { g.strokeStyle = 'rgba(235,252,255,.7)'; g.lineWidth = 1.5; g.beginPath(); const x = r() * s, y = r() * s; g.moveTo(x, y); g.lineTo(x + r() * 40 - 20, y + r() * 40 - 20); g.stroke(); }
  });
  T.basalt = mk(128, function (g, s) {
    g.fillStyle = '#33293a'; g.fillRect(0, 0, s, s);
    speck(g, s, 606, 420, 0.15, 0.4, ['#1e1824', '#4a3c50', '#2a2232', '#5a4658', '#161018'], 4);
    const r = mulberry32(113);
    for (let i = 0; i < 9; i++) {
      let x = r() * s, y = r() * s;
      g.strokeStyle = i % 2 ? 'rgba(255,120,40,.55)' : 'rgba(12,8,16,.85)'; g.lineWidth = i % 2 ? 1.6 : 2.4;
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 6; k++) { x += r() * 24 - 12; y += r() * 24 - 12; g.lineTo(x, y); }
      g.stroke();
    }
  });
  T.lava = mk(128, function (g, s) {
    g.fillStyle = '#ff7a22'; g.fillRect(0, 0, s, s);
    speck(g, s, 707, 240, 0.2, 0.55, ['#ffd05a', '#ff9a2e', '#c43a10', '#fff0a0'], 5);
    const r = mulberry32(131);
    for (let i = 0; i < 8; i++) { g.strokeStyle = 'rgba(90,20,8,.7)'; g.lineWidth = 2.4; g.beginPath(); let x = r() * s, y = r() * s; g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += r() * 26 - 13; y += r() * 26 - 13; g.lineTo(x, y); } g.stroke(); }
  });
  T.marble = mk(128, function (g, s) {
    g.fillStyle = '#e9e8e0'; g.fillRect(0, 0, s, s);
    speck(g, s, 808, 220, 0.06, 0.16, ['#cfd0cc', '#ffffff', '#d9d4c6', '#b9bcc4'], 4);
    const r = mulberry32(151);
    for (let i = 0; i < 7; i++) { g.strokeStyle = 'rgba(120,126,140,.35)'; g.lineWidth = 1.4; g.beginPath(); let x = r() * s, y = 0; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += r() * 26 - 13; y += s / 6; g.lineTo(x, y); } g.stroke(); }
  });
  T.marbleTile = mk(128, function (g, s) {
    g.fillStyle = '#eef0e8'; g.fillRect(0, 0, s, s);
    speck(g, s, 818, 240, 0.06, 0.16, ['#d2d6d0', '#ffffff', '#dfd8c8', '#c4c8cc'], 4);
    const r = mulberry32(157);
    for (let i = 0; i < 5; i++) { g.strokeStyle = 'rgba(132,124,104,.3)'; g.lineWidth = 1.3; g.beginPath(); let x = r() * s, y = r() * s; g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += r() * 30 - 15; y += r() * 30 - 15; g.lineTo(x, y); } g.stroke(); }
    g.strokeStyle = 'rgba(92,88,76,.55)'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, s - 3, s - 3);
    g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1; g.strokeRect(4, 4, s - 8, s - 8);
    g.fillStyle = 'rgba(196,168,92,.75)'; g.fillRect(s / 2 - 5, s / 2 - 5, 10, 10); g.fillRect(8, 8, 6, 6); g.fillRect(s - 14, s - 14, 6, 6);
  });
  T.stone = mk(128, function (g, s) {
    g.fillStyle = '#9aa3b6'; g.fillRect(0, 0, s, s);
    speck(g, s, 909, 380, 0.12, 0.3, ['#7d879c', '#b6c0d4', '#8b94a8', '#cfd7e8', '#6c768a'], 4);
    g.strokeStyle = 'rgba(50,58,76,.6)'; g.lineWidth = 3;
    for (let k = 0; k <= 2; k++) { g.beginPath(); g.moveTo(0, k * (s / 2)); g.lineTo(s, k * (s / 2)); g.stroke(); }
    for (let row = 0; row < 2; row++) { const off = row % 2 ? s / 4 : 0; for (let k = 0; k < 2; k++) { g.beginPath(); g.moveTo(off + k * (s / 2), row * (s / 2)); g.lineTo(off + k * (s / 2), (row + 1) * (s / 2)); g.stroke(); } }
  });
  T.bark = mk(128, function (g, s) {
    g.fillStyle = '#7c5636'; g.fillRect(0, 0, s, s);
    const r0 = mulberry32(177);
    for (let i = 0; i < 40; i++) { g.strokeStyle = 'rgba(' + (r0() < 0.5 ? '52,34,18' : '150,112,74') + ',' + (0.25 + r0() * 0.3) + ')'; g.lineWidth = 1.4 + r0() * 2.2; const x = r0() * s; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + r0() * 10 - 5, s); g.stroke(); }
  });
  T.wood = mk(128, function (g, s) {
    g.fillStyle = '#b57a45'; g.fillRect(0, 0, s, s);
    const r = mulberry32(181);
    for (let i = 0; i < 46; i++) { g.strokeStyle = 'rgba(' + (r() < 0.5 ? '96,58,28' : '214,158,104') + ',' + (0.18 + r() * 0.25) + ')'; g.lineWidth = 1 + r() * 1.6; const x = r() * s; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + r() * 8 - 4, s * 0.33, x + r() * 8 - 4, s * 0.66, x + r() * 6 - 3, s); g.stroke(); }
    for (let i = 0; i < 4; i++) { const x = r() * s, y = r() * s; g.strokeStyle = 'rgba(82,48,22,.5)'; g.lineWidth = 1.4; g.beginPath(); g.arc(x, y, 3 + r() * 3, 0, 6.28); g.stroke(); }
    g.strokeStyle = 'rgba(70,40,18,.5)'; g.lineWidth = 2; g.strokeRect(1, 1, s - 2, s - 2);
  });
  T.brass = mk(128, function (g, s) {
    g.fillStyle = '#d2a044'; g.fillRect(0, 0, s, s);
    speck(g, s, 1010, 260, 0.08, 0.24, ['#a87a26', '#f6d27a', '#c9942e', '#ffe9a8'], 4);
    for (let i = 0; i < 26; i++) { g.strokeStyle = 'rgba(255,232,160,.22)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, i * 5 + 1); g.lineTo(s, i * 5 + 2); g.stroke(); }
    g.strokeStyle = 'rgba(92,62,14,.6)'; g.lineWidth = 4; g.strokeRect(2, 2, s - 4, s - 4);
    g.fillStyle = 'rgba(255,230,150,.85)'; [[12, 12], [s - 12, 12], [12, s - 12], [s - 12, s - 12], [s / 2, 10], [s / 2, s - 10]].forEach(function (p) { g.beginPath(); g.arc(p[0], p[1], 3.2, 0, 6.28); g.fill(); });
  });
  T.obsidian = mk(128, function (g, s) {
    g.fillStyle = '#2a2034'; g.fillRect(0, 0, s, s);
    speck(g, s, 1111, 260, 0.12, 0.34, ['#4a3560', '#181020', '#3a2a54', '#6a4a8a'], 5);
    const r = mulberry32(193);
    for (let i = 0; i < 10; i++) { g.strokeStyle = 'rgba(150,110,200,.35)'; g.lineWidth = 1.4; g.beginPath(); const x = r() * s, y = r() * s; g.moveTo(x, y); g.lineTo(x + r() * 34 - 17, y + r() * 34 - 17); g.stroke(); }
  });
  T.detail = mk(64, function (g, s) {
    g.fillStyle = '#dcdcdc'; g.fillRect(0, 0, s, s);
    const r = mulberry32(2222);
    for (let i = 0; i < 460; i++) {
      const v = 190 + Math.floor(r() * 62);
      g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
      const w = 1 + Math.floor(r() * 3);
      g.fillRect(Math.floor(r() * s), Math.floor(r() * s), w, w);
    }
  });
  return T;
})();
function ptex(name, rx, ry) {
  const t = PT[name].clone(); t.needsUpdate = true;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = PT_ANISO;
  t.repeat.set(rx === undefined ? 1 : rx, ry === undefined ? (rx === undefined ? 1 : rx) : ry);
  return t;
}
function toonTexMat(color, name, rx, opts) {
  const m = ptex(name, rx);
  return toonMat(color, Object.assign({ map: m, bumpMap: m, bumpScale: 0.014 }, opts || {}));
}

const glowTex = (function () {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.3, 'rgba(255,255,255,0.62)');
  gr.addColorStop(0.65, 'rgba(255,255,255,0.18)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  return t;
})();
function glowSprite(color, scale, opacity) {
  const m = new THREE.SpriteMaterial({ map: glowTex, color: color, transparent: true, opacity: opacity === undefined ? 0.6 : opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const s = new THREE.Sprite(m);
  s.scale.setScalar(scale);
  return s;
}

/* geometry merge helper */
const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
function Mx(tx, ty, tz, rx, ry, rz, sx, sy, sz) {
  _e.set(rx || 0, ry || 0, rz || 0);
  _q.setFromEuler(_e);
  return new THREE.Matrix4().compose(new THREE.Vector3(tx, ty, tz), _q, new THREE.Vector3(sx === undefined ? 1 : sx, sy === undefined ? 1 : sy, sz === undefined ? 1 : sz));
}
function mergeGeos(list) {
  const geos = list.map(it => {
    const g = it.geo.index ? it.geo.toNonIndexed() : it.geo.clone();
    if (it.m) g.applyMatrix4(it.m);
    return g;
  });
  let total = 0;
  geos.forEach(g => total += g.attributes.position.count);
  const pos = new Float32Array(total * 3), norm = new Float32Array(total * 3), uv = new Float32Array(total * 2);
  let o = 0;
  geos.forEach(g => {
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    pos.set(p.array, o * 3);
    if (n) norm.set(n.array, o * 3);
    if (u) uv.set(u.array, o * 2);
    o += p.count;
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}

/* ------------------------------ world constants ------------------------------ */
const RUINS = { x: -12, z: -8, r: 7.5 };
const ARENA = { x: 14, z: -60, r: 9.1 };   // v7: 별빛 제단을 마을에서 멀리(남쪽 구릉)로 이격 — 시작하자마자 보스가 코앞에 보이지 않게
const SPAWN = { x: 0, z: 23.5 };   /* v8: 중앙 광장 중심(확장 마을) */
/* v13: 플레이어 시작/부활 지점 — 광장 중심에서 남문(첫 출구) 바로 앞으로. 스폰 정면에 남문 아치 → 다리 → 갈림길이 보인다 */
const START = { x: 0, z: 17.4 };
const BRIDGE_Z = 7.2;
const ISLAND = { cx: 0, cz: 0, R: 104 };   /* v8: 마을 확장(반경 54)에 맞춰 섬 반경 84→104 */
/* v8: 월드 매크로 확장 계수 — 7개 바이옴·통로·결계·워프·비석·결정·수호자·경계·안개지도를 비례 확장 */
const WM = 1.45;
const RAVINE = { x: -56, z: 30, r: 13 };   // 수정 협곡 (Crystal Ravine)
const CITADEL = { x: 50, z: -44, r: 14 };   // v7: 등대 성채를 남동쪽 해안으로 이격 (마을→교량→길목→성채)
/* v4: open world — world radius 430 (면적 26배 / 반경 5.1배 확장) */
const WORLD = { cx: 0, cz: 0, R: 790, walkR: 780, half: 826 };   /* v8: 545/538/570 × 1.45 */
const FROST = { x: 0, z: -413, r: 118, y: 6.2 };       // 서리봉 설산 유적
const VOLCANO = { x: 423, z: 162, r: 118, y: 8.4 };    // 잿빛 화산·흑요석 협곡
const SKY = { x: -423, z: 162, r: 118, y: 6.4 };       // 천공의 부유 신전 (지상 고원)
/* v5: four themed outer biomes */
const CORAL = { x: -261, z: 558, r: 104, y: 1.8 };     // 심연 산호 해구 (남서)
const DESERT = { x: 261, z: 558, r: 104, y: 3.0 };     // 황금 사막·피라미드 (남동)
const MUSH = { x: -558, z: -261, r: 104, y: 3.4 };     // 형광 버섯 환상숲 (북서)
const CLOCK = { x: 558, z: -261, r: 104, y: 3.2 };     // 고대 시계탑 유적 (북동)
const OASIS = { x: 218, z: 606, r: 7.6 };              // 사막 오아시스
const CLOCK_BRIDGES = [
  { x1: CLOCK.x - 0.906 * 42, z1: CLOCK.z + 0.4235 * 42, x2: CLOCK.x - 0.906 * 19.5, z2: CLOCK.z + 0.4235 * 19.5, w: 4.8, y: CLOCK.y + 0.28 }
];
/* v5 landmarks: sunken marble arcade bridge (coral) · stepped temple causeway (desert) · crystal pond & mushroom platforms (mushroom) */
const CORAL_BRIDGES = [
  { x1: CORAL.x + 0.418 * 19, z1: CORAL.z - 0.909 * 19, x2: CORAL.x + 0.418 * 51, z2: CORAL.z - 0.909 * 51, w: 5.4, y: CORAL.y + 0.28 }
];
const DESERT_CAUSEWAY = { x1: DESERT.x - 0.418 * 17, z1: DESERT.z - 0.909 * 17, x2: DESERT.x - 0.418 * 50, z2: DESERT.z - 0.909 * 50, w: 6.2, y: DESERT.y + 0.16 };
const MUSH_POND = { x: MUSH.x + 12.5, z: MUSH.z - 27.3, r: 8.2 };
const MUSH_PLATFORMS = [
  { x: MUSH_POND.x + 7.0, z: MUSH_POND.z + 5.2, y: MUSH.y + 1.9, r: 3.5 },
  { x: MUSH_POND.x + 12.2, z: MUSH_POND.z + 8.6, y: MUSH.y + 3.8, r: 3.2 },
  { x: MUSH_POND.x + 17.0, z: MUSH_POND.z + 5.0, y: MUSH.y + 5.7, r: 2.9 },
  { x: MUSH_POND.x + 15.2, z: MUSH_POND.z - 0.2, y: MUSH.y + 7.6, r: 2.8 },
  { x: MUSH_POND.x + 9.6, z: MUSH_POND.z - 1.8, y: MUSH.y + 9.5, r: 3.4 }
];
/* v5 ability gates: wide ravines (need ⚡ 질주 도약 dash) + high ledges (need ✨ 이중 도약) */
const GAPS = [
  { name: 'desert', cx: DESERT.x, cz: DESERT.z, ux: -0.418, uz: -0.909, d0: 26.5, d1: 35.0, halfW: 3.4, top: DESERT.y + 0.16, bottom: DESERT.y - 4.8, rampD0: 32.0 },
  { name: 'clock', cx: CLOCK.x, cz: CLOCK.z, ux: -0.909, uz: 0.418, d0: 24.5, d1: 32.0, halfW: 2.6, top: CLOCK.y + 0.28, bottom: CLOCK.y - 5.2, rampD0: 29.5 }
];
function gapFloorAt(x, z) {
  for (let i = 0; i < GAPS.length; i++) {
    const g = GAPS[i];
    const dx = x - g.cx, dz = z - g.cz;
    const d = dx * g.ux + dz * g.uz;
    if (d < g.d0 || d > g.d1) continue;
    const lat = dx * (-g.uz) + dz * g.ux;
    if (Math.abs(lat) > g.halfW) continue;
    let yb = g.bottom;
    if (d > g.rampD0) yb = lerp(g.bottom, g.top, sstep(g.rampD0, g.d1, d));
    return yb;
  }
  return null;
}
const LEDGE_PLATFORMS = [
  { x: DESERT.x - 40, z: DESERT.z - 5, y: DESERT.y + 5.8, r: 2.7, kind: 'desert' },
  { x: CLOCK.x - 13, z: CLOCK.z - 10, y: CLOCK.y + 5.7, r: 2.7, kind: 'clock' }
];

/* v14: 던전 진입로 점프맵 · 랜드마크 · 사이드 컨텐츠 저장소 */
const V14_PLATS = [];
const V14 = { zones: [], movers: [], chests: [], puzzles: [], challenges: [], bonfires: [], vistas: [], breakables: [] };
const SKY_TEMPLE_Y = 46;
const WATER_Y = -1.02;
const MOAT_H = -5.8;
const ISLAND_WALK_R = ISLAND.R - 0.6;
/* v7: boss-arena floor slabs sit slightly above the terrain plateau so the slab top and the
   ground never share a plane (kills Z-fighting) and the terrain can never poke through the floor.
   The slab top is the gameplay floor; terrain is cut flat to (arena y - ARENA_TERRAIN_DROP). */
const ARENA_FLOOR_LIFT = 0.18;      /* slab top above base y (matches arenaFloorAt) */
const ARENA_FLOOR_R = 15.4;         /* flat top radius (CylinderGeometry top) */
const ARENA_BEVEL_R = 16.7;         /* slab base radius (CylinderGeometry bottom) */
const ARENA_SLAB_H = 0.9;           /* slab thickness top-to-bottom */
const ARENA_TERRAIN_DROP = 0.10;    /* terrain plateau sits this far below base y */
const ARENA_FLOORS = [
  { id: 'frost', x: FROST.x, z: FROST.z, y: FROST.y },
  { id: 'volcano', x: VOLCANO.x, z: VOLCANO.z, y: VOLCANO.y },
  { id: 'coral', x: CORAL.x, z: CORAL.z, y: CORAL.y },
  { id: 'desert', x: DESERT.x, z: DESERT.z, y: DESERT.y },
  { id: 'mushroom', x: MUSH.x, z: MUSH.z, y: MUSH.y },
  { id: 'clock', x: CLOCK.x, z: CLOCK.z, y: CLOCK.y }
];
function arenaFloorAt(x, z) {
  let best = -1e9;
  for (let i = 0; i < ARENA_FLOORS.length; i++) {
    const a = ARENA_FLOORS[i];
    const d = Math.hypot(x - a.x, z - a.z);
    if (d > ARENA_BEVEL_R) continue;
    const top = a.y + ARENA_FLOOR_LIFT;
    let y = top;
    if (d > ARENA_FLOOR_R) y = top - (d - ARENA_FLOOR_R) * (ARENA_SLAB_H / (ARENA_BEVEL_R - ARENA_FLOOR_R));
    if (y > best) best = y;
  }
  return best;
}
/* height of the RENDERED terrain mesh (exact triangle interpolation of the same grid buildTerrain uses).
   Physics uses this instead of the analytic groundH so feet match the visible ground 1:1. */
const _tmCache = new Map();
function _tmVert(x, z) {
  const key = x + '|' + z;
  let v = _tmCache.get(key);
  if (v === undefined) { v = groundH(x, z); if (_tmCache.size < 120000) _tmCache.set(key, v); }
  return v;
}
function terrainMeshH(x, z) {
  const half = WORLD.half, CS = 40;
  let gx = Math.floor((x + half) / CS), gz = Math.floor((z + half) / CS);
  const maxG = Math.round(half * 2 / CS) - 1;
  if (gx < 0) gx = 0; else if (gx > maxG) gx = maxG;
  if (gz < 0) gz = 0; else if (gz > maxG) gz = maxG;
  const cx = -half + gx * CS + CS / 2, cz = -half + gz * CS + CS / 2;
  const inner = Math.abs(cx) <= 80 && Math.abs(cz) <= 80;
  const seg = inner ? 24 : 10, step = CS / seg;
  const x0 = cx - CS / 2, z0 = cz - CS / 2;
  let fx = (x - x0) / step, fz = (z - z0) / step;
  if (fx < 0) fx = 0; else if (fx > seg) fx = seg;
  if (fz < 0) fz = 0; else if (fz > seg) fz = seg;
  let ix = Math.floor(fx), iz = Math.floor(fz);
  if (ix >= seg) ix = seg - 1;
  if (iz >= seg) iz = seg - 1;
  fx -= ix; fz -= iz;
  const xa = x0 + ix * step, xb = xa + step, za = z0 + iz * step, zb = za + step;
  const y00 = _tmVert(xa, za), y10 = _tmVert(xb, za), y01 = _tmVert(xa, zb), y11 = _tmVert(xb, zb);
  if (fx + fz <= 1) return y00 + (y10 - y00) * fx + (y01 - y00) * fz;
  return y11 + (y01 - y11) * (1 - fx) + (y10 - y11) * (1 - fz);
}

/* outer causeways (land bridges across the moat) linking the island to the seven outer biomes */
const CORRIDORS_ORIG = [
  [[0, -84], [0, -120], [0, -172], [0, -238]],
  [[54, 34], [88, 46], [122, 66], [168, 80], [218, 90], [260, 103]],
  [[-56, 30], [-90, 52], [-126, 70], [-172, 84], [-224, 94], [-266, 110]],
  /* v5: 남동 황금 사막 · 남서 산호 해구 · 북동 시계탑 · 북서 버섯숲 */
  [[33, 71], [47, 100], [68, 145], [93, 199], [119, 254], [140, 299], [157, 335], [161.6, 348.9], [166.2, 362.7], [170.8, 376.5]],
  [[-33, 71], [-47, 100], [-68, 145], [-93, 199], [-119, 254], [-140, 299], [-157, 335], [-161.6, 348.9], [-166.2, 362.7], [-170.8, 376.5]],
  [[71, -33], [109, -51], [163, -76], [217, -102], [272, -127], [313, -146], [335, -157], [345.0, -161.6], [355.0, -166.2], [365.0, -170.8]],
  [[-71, -33], [-109, -51], [-163, -76], [-217, -102], [-272, -127], [-313, -146], [-335, -157], [-345.0, -161.6], [-355.0, -166.2], [-365.0, -170.8]]
];
/* v8: macro expansion — the corridor start stays on the enlarged central island (r < 104); the rest is scaled ×WM and the
   tail is pinned to the biome entrance at its original relative offset so the pass carving still lines up with the corridor */
const WM_ORIG_BIOMES = { frost: [0, -285, 118], volcano: [292, 112, 118], sky: [-292, 112, 118], coral: [-180, 385, 104], desert: [180, 385, 104], mushroom: [-385, -180, 104], clock: [385, -180, 104] };
function wmScale(x, z) {
  if (Math.hypot(x, z) < 110) return [x, z];                       /* 중앙 섬(마을·유적·협곡·성채·별빛 제단)은 그대로 */
  let best = null, bd = 1e9;
  for (const k in WM_ORIG_BIOMES) { const o = WM_ORIG_BIOMES[k]; const d = Math.hypot(x - o[0], z - o[1]); if (d < o[2] + 20 && d < bd) { bd = d; best = k; } }
  if (best) { const o = WM_ORIG_BIOMES[best], n = ({ frost: FROST, volcano: VOLCANO, sky: SKY, coral: CORAL, desert: DESERT, mushroom: MUSH, clock: CLOCK })[best]; return [n.x + (x - o[0]), n.z + (z - o[1])]; }
  return [x * WM, z * WM];
}
function wmCorridor(pts, key) {
  const o = WM_ORIG_BIOMES[key], n = ({ frost: FROST, volcano: VOLCANO, sky: SKY, coral: CORAL, desert: DESERT, mushroom: MUSH, clock: CLOCK })[key];
  const last = pts[pts.length - 1], m = pts.length - 1;
  const tx = n.x + (last[0] - o[0]), tz = n.z + (last[1] - o[1]);
  const dx = tx - last[0] * WM, dz = tz - last[1] * WM;
  return pts.map(function (p, i) {
    if (Math.hypot(p[0], p[1]) < 104) return [p[0], p[1]];
    const w = Math.pow(i / m, 3);
    return [p[0] * WM + dx * w, p[1] * WM + dz * w];
  });
}
const CORRIDORS = [
  wmCorridor(CORRIDORS_ORIG[0], 'frost'), wmCorridor(CORRIDORS_ORIG[1], 'volcano'), wmCorridor(CORRIDORS_ORIG[2], 'sky'),
  wmCorridor(CORRIDORS_ORIG[3], 'desert'), wmCorridor(CORRIDORS_ORIG[4], 'coral'), wmCorridor(CORRIDORS_ORIG[5], 'clock'), wmCorridor(CORRIDORS_ORIG[6], 'mushroom')
];
function snapCorridor(x, z) {
  let bx = x, bz = z, bd = 1e9;
  for (let c = 0; c < CORRIDORS.length; c++) {
    const pts = CORRIDORS[c];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const vx = b[0] - a[0], vz = b[1] - a[1];
      const t = clamp(((x - a[0]) * vx + (z - a[1]) * vz) / (vx * vx + vz * vz || 1), 0, 1);
      const px = a[0] + vx * t, pz = a[1] + vz * t, d = Math.hypot(x - px, z - pz);
      if (d < bd) { bd = d; bx = px; bz = pz; }
    }
  }
  return [bx, bz];
}
/* lava rivers in the volcano biome */
const LAVA_RIVERS = [
  [[304, 118], [324, 140], [350, 148], [374, 172]],
  [[280, 120], [252, 138], [222, 146], [198, 138]]
];
for (let _i = 0; _i < LAVA_RIVERS.length; _i++) { LAVA_RIVERS[_i] = LAVA_RIVERS[_i].map(function (q) { const r = wmScale(q[0], q[1]); return [+r[0].toFixed(1), +r[1].toFixed(1)]; }); }
/* floating platforms above the sky highlands (world x, z, radius, top y) */
const SKY_PLATFORMS = [
  { x: SKY.x, z: SKY.z, r: 16, y: SKY_TEMPLE_Y, main: true },
  { x: SKY.x - 31, z: SKY.z, r: 8, y: SKY_TEMPLE_Y },
  { x: SKY.x + 31, z: SKY.z, r: 8, y: SKY_TEMPLE_Y },
  { x: SKY.x, z: SKY.z - 30, r: 8, y: SKY_TEMPLE_Y },
  { x: SKY.x, z: SKY.z + 34, r: 7, y: 38 }
];
/* stone bridges between floating platforms: [x1,z1,x2,z2] */
const SKY_BRIDGES = [
  { seg: [SKY.x - 23.5, SKY.z, SKY.x - 15.5, SKY.z], w: 4.4, y: SKY_TEMPLE_Y },
  { seg: [SKY.x + 15.5, SKY.z, SKY.x + 23.5, SKY.z], w: 4.4, y: SKY_TEMPLE_Y },
  { seg: [SKY.x, SKY.z - 22.5, SKY.x, SKY.z - 15.5], w: 4.4, y: SKY_TEMPLE_Y }
];
/* updraft geysers lifting the player up to the floating temple */
const UPDRAFTS = [
  { x: SKY.x, z: SKY.z + 47, r: 5.4, top: 58 },
  { x: SKY.x - 47, z: SKY.z + 6, r: 5.0, top: 54 },
  { x: SKY.x + 47, z: SKY.z + 6, r: 5.0, top: 54 },
  { x: SKY.x + 2, z: SKY.z - 49, r: 4.8, top: 52 },
  { x: SKY.x - 30, z: SKY.z + 46, r: 4.4, top: 47 }
];

/* ============================================================
   v6: 바람의 마을 (안전 지대) · 단계적 봉인 결계 · 던전 · 수집 요소
   ============================================================ */
const VILLAGE = { x: 0, z: 26, r: 54, name: '바람의 마을', spawnX: 0, spawnZ: 23.5, plazaR: 12.5 };   /* v8: 마을 반경 30 → 54 (1.8×), 중앙 광장 r 8.8 → 12.5 */
const SAFE_ZONE = { x: VILLAGE.x, z: VILLAGE.z, r: VILLAGE.r };
function inSafeZone(x, z, pad) { return Math.hypot(x - SAFE_ZONE.x, z - SAFE_ZONE.z) < SAFE_ZONE.r + (pad || 0); }
const SEAL_TIERS = [
  null,
  { tier: 1, title: '1차 봉인 해제', name: '바람의 인장', icon: '⚡', ability: 'dash', desc: '서리봉 설산 · 심연 산호 해구가 열린다', condText: '등대 성채의 정예 기사 격파', color: 0x7fe8ff },
  { tier: 2, title: '2차 봉인 해제', name: '창공의 인장', icon: '🕊️', ability: 'glider', desc: '황금 사막 · 형광 버섯숲 · 잿빛 화산이 열린다', condText: '설산 라그니르 또는 산호 크라켄 격파', color: 0xffe08a },
  { tier: 3, title: '최종 봉인 해제', name: '영혼의 인장', icon: '✨', ability: 'doubleJump', desc: '천공 신전 · 고대 시계탑 유적이 열린다', condText: '사막 · 버섯숲 · 화산의 핵심 보스 격파', color: 0xffb0ff }
];
/* 결계 위치: 바이옴 경계(코리더) — ux,uz는 섬에서 바이옴 안쪽으로 향하는 단위 방향 */
const SEAL_DEFS = [
  { id: 'frost', biome: '서리봉 설산', tier: 1, x: 0, z: -170, ux: 0, uz: -1, halfW: 15, color: 0x7fd8ff, col2: 0xe6fbff },
  { id: 'coral', biome: '심연 산호 해구', tier: 1, x: -136.1, z: 290.7, ux: -0.4226, uz: 0.9055, halfW: 15, color: 0x3fe0d8, col2: 0xbffcf6 },
  { id: 'volcano', biome: '잿빛 화산', tier: 2, x: 177.9, z: 82.0, ux: 0.981, uz: 0.196, halfW: 15, color: 0xff7a3c, col2: 0xffd08a },
  { id: 'desert', biome: '황금 사막', tier: 2, x: 136.1, z: 290.7, ux: 0.4226, uz: 0.9055, halfW: 15, color: 0xffc24a, col2: 0xfff0c0 },
  { id: 'mushroom', biome: '형광 버섯 환상숲', tier: 2, x: -290.9, z: -135.8, ux: -0.908, uz: -0.421, halfW: 15, color: 0xb79bff, col2: 0x8fffe0 },
  { id: 'sky', biome: '천공의 고원', tier: 3, x: -177.1, z: 85.0, ux: -0.982, uz: 0.189, halfW: 15, color: 0xffe08a, col2: 0xd6f0ff },
  { id: 'clock', biome: '고대 시계탑 유적', tier: 3, x: 290.9, z: -135.8, ux: 0.908, uz: -0.421, halfW: 15, color: 0xffc860, col2: 0xfff2c8 }
];
/* 던전: 각 성소 보스 방 — 벽·기둥·횃불·아치로 둘러싸인 폐쇄감 있는 방 + 입구 회랑 */
SEAL_DEFS.forEach(function (d) { const p = snapCorridor(d.x * WM, d.z * WM); d.x = +p[0].toFixed(2); d.z = +p[1].toFixed(2); });
const DUNGEON_DEFS = [
  { id: 'frost', boss: 'frost', name: '서리봉 성소', cx: FROST.x, cz: FROST.z, y: FROST.y, r: 18.6, dx: 0.1116, dz: 0.9938, wall: 0xb9d4ec, wallDark: 0x7f9ec0, torch: 0x8fe0ff, floor: 0xd8ecfa },
  { id: 'volcano', boss: 'lava', name: '잿빛 화산 성소', cx: VOLCANO.x, cz: VOLCANO.z, y: VOLCANO.y, r: 18.6, dx: -0.988, dz: -0.152, wall: 0x3a2f3e, wallDark: 0x211a26, torch: 0xff8a3c, floor: 0x493c4a },
  { id: 'sky', boss: 'sky', name: '천공 신전', cx: SKY.x, cz: SKY.z, y: SKY_TEMPLE_Y, r: 15.6, dx: 0.967, dz: 0.258, wall: 0xe6ecfb, wallDark: 0xaebede, torch: 0xffe08a, floor: 0xfff2cc, lowWall: true, platY: SKY_TEMPLE_Y },
  { id: 'coral', boss: 'kraken', name: '산호 해구 신전', cx: CORAL.x, cz: CORAL.z, y: CORAL.y, r: 18.6, dx: 0.417, dz: -0.909, wall: 0xbfe0d8, wallDark: 0x5f9ea0, torch: 0x6fffe0, floor: 0xd6f0e8 },
  { id: 'desert', boss: 'sunlord', name: '태양 피라미드 성소', cx: DESERT.x, cz: DESERT.z, y: DESERT.y, r: 18.6, dx: -0.417, dz: -0.909, wall: 0xe6cc94, wallDark: 0xb08a50, torch: 0xffc24a, floor: 0xf2dcab },
  { id: 'mushroom', boss: 'forestking', name: '고목 제단 성소', cx: MUSH.x, cz: MUSH.z, y: MUSH.y, r: 18.6, dx: 0.909, dz: 0.418, wall: 0x6f8f86, wallDark: 0x3e5a58, torch: 0xb79bff, floor: 0x6fa89a },
  { id: 'clock', boss: 'automaton', name: '시계탑 유적 성소', cx: CLOCK.x, cz: CLOCK.z, y: CLOCK.y, r: 18.6, dx: -0.909, dz: 0.426, wall: 0xb29a70, wallDark: 0x6e5c44, torch: 0xffc860, floor: 0xc9b48a }
];
/* 원신풍 필드 수집 요소: 바람의 결정 (지붕 위·절벽·상승기류 꼭대기·숨은 길) */
const CRYSTAL_DEFS = [
  /* 바람의 마을 지붕 위 */
  { id: 'c_v01', x: -14, z: 33, y: 7.6 }, { id: 'c_v02', x: 12.5, z: 35.8, y: 8.6 }, { id: 'c_v03', x: 25, z: 22, y: 7.2 },
  /* 바람의 섬 비밀 지점 */
  { id: 'c_i01', x: -56, z: 30, y: 5.4 }, { id: 'c_i02', x: 54, z: 34, y: 13.2 }, { id: 'c_i03', x: -12, z: -8, y: 5.2 }, { id: 'c_i04', x: 10, z: -14, y: 4.4 },
  /* 설산 · 화산 · 천공 */
  { id: 'c_f01', x: 24, z: -300, y: 16.5 }, { id: 'c_f02', x: -22, z: -255, y: 14.5 },
  { id: 'c_l01', x: 300, z: 130, y: 18.5 }, { id: 'c_l02', x: 260, z: 90, y: 15.5 },
  { id: 'c_s01', x: SKY.x, z: SKY.z, y: SKY_TEMPLE_Y + 4.2 }, { id: 'c_s02', x: SKY.x, z: SKY.z + 47, y: 59.5 },
  /* 산호 · 사막 · 버섯 · 시계탑 */
  { id: 'c_c01', x: -205, z: 400, y: 10.5 }, { id: 'c_c02', x: -170, z: 365, y: 8.5 },
  { id: 'c_d01', x: 128, z: 388, y: 21.5 }, { id: 'c_d02', x: 150, z: 418, y: 8.4 }, { id: 'c_d03', x: 220, z: 350, y: 13.5 },
  { id: 'c_m01', x: MUSH_PLATFORMS[4].x, z: MUSH_PLATFORMS[4].z, y: MUSH_PLATFORMS[4].y + 2.6 }, { id: 'c_m02', x: MUSH_POND.x, z: MUSH_POND.z, y: MUSH.y + 16.2 },
  { id: 'c_k01', x: 407.7, z: -190.5, y: 26.5 }, { id: 'c_k02', x: LEDGE_PLATFORMS[1].x, z: LEDGE_PLATFORMS[1].z, y: LEDGE_PLATFORMS[1].y + 2.4 }
];
['c_f01', 'c_f02', 'c_l01', 'c_l02', 'c_c01', 'c_c02', 'c_d01', 'c_d02', 'c_d03', 'c_k01'].forEach(function (id) { const c = CRYSTAL_DEFS.find(function (q) { return q.id === id; }); if (c) { const p = wmScale(c.x, c.z); c.x = +p[0].toFixed(1); c.z = +p[1].toFixed(1); } });
function segDist(x, z, s) {
  const vx = s[2] - s[0], vz = s[3] - s[1];
  const t = clamp(((x - s[0]) * vx + (z - s[1]) * vz) / (vx * vx + vz * vz), 0, 1);
  return Math.hypot(x - (s[0] + vx * t), z - (s[1] + vz * t));
}
function polyDist(x, z, pts) {
  let best = 999;
  for (let i = 0; i < pts.length - 1; i++) {
    const d = segDist(x, z, [pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]]);
    if (d < best) best = d;
  }
  return best;
}
const PATH_SEGS = [
  [0, 18.5, 0, 10.9],
  [0, 3.5, -5, 1.5], [-5, 1.5, -11.5, -7.5],
  [0, 3.5, 5, 1.0], [5, 1.0, 14, -6],
  [14, -6, 15, -24], [15, -24, 14, -60],                                  /* v7: 다리 건너 → 남쪽 별빛 제단 */
  [14, -6, 30, -18], [30, -18, 44, -34], [44, -34, 49, -38],              /* v7: 다리 건너 → 남동쪽 등대 성채 */
  [0, 20.5, -14, 24.5], [-14, 24.5, -40, 27.5], [-40, 27.5, -52.5, 30],
  [0, 20.5, 14, 25]
];
function pathDist(x, z) {
  let best = 999;
  for (let i = 0; i < PATH_SEGS.length; i++) {
    const d = segDist(x, z, PATH_SEGS[i]);
    if (d < best) best = d;
  }
  return best;
}
function creekZ(x) { return 7.2 + Math.sin(x * 0.16) * 2.1; }
function corridorDist(x, z) {
  let best = 999;
  for (let c = 0; c < CORRIDORS.length; c++) { const d = polyDist(x, z, CORRIDORS[c]); if (d < best) best = d; }
  return best;
}
function lavaDist(x, z) {
  let best = 999;
  for (let c = 0; c < LAVA_RIVERS.length; c++) { const d = polyDist(x, z, LAVA_RIVERS[c]); if (d < best) best = d; }
  return best;
}

/* original central island height field */
function islandH(x, z) {
  const r = Math.hypot(x - ISLAND.cx, z - ISLAND.cz);
  const dSpawn = Math.hypot(x - SPAWN.x, z - SPAWN.z);
  const dArena = Math.hypot(x - ARENA.x, z - ARENA.z);
  const dRuins = Math.hypot(x - RUINS.x, z - RUINS.z);
  const dRav = Math.hypot(x - RAVINE.x, z - RAVINE.z);
  const dCit = Math.hypot(x - CITADEL.x, z - CITADEL.z);
  let h = Math.sin(x * 0.13 + 0.4) * 0.55 + Math.cos(z * 0.16 - 0.6) * 0.5 + Math.sin((x * 0.6 + z * 0.8) * 0.11) * 0.42;
  let flat = 1;
  flat *= sstep(VILLAGE.plazaR + 0.8, VILLAGE.plazaR + 7.0, dSpawn);   /* v8: 확장 광장(r 12.5)에 맞춘 평탄화 */
  flat *= sstep(10.6, 15.5, dArena);
  flat *= sstep(8.2, 14.5, dRuins);
  flat *= sstep(RAVINE.r + 1.0, RAVINE.r + 8.0, dRav);
  flat *= sstep(CITADEL.r + 0.6, CITADEL.r + 8.0, dCit);
  h *= flat;
  h += (1 - sstep(4.5, 13, dRuins)) * 0.35;
  h += (1 - sstep(RAVINE.r - 1.0, RAVINE.r + 7.0, dRav)) * 0.22;
  h += (1 - sstep(CITADEL.r - 1.0, CITADEL.r + 7.5, dCit)) * 0.82;   /* v7: raise terrace to meet the 0.9 platform (no 0.44 step) */
  const dzc = Math.abs(z - creekZ(x));
  const carve = 1 - sstep(1.05, 3.3, dzc);
  if (carve > 0) h = h * (1 - carve) + (-1.32) * carve;
  h -= sstep(ISLAND.R - 2.5, ISLAND.R + 6.0, r) * 5.8;
  return h;
}

function terrainHills(x, z) {
  return 2.6 + Math.sin(x * 0.031 + 0.7) * 1.5 + Math.cos(z * 0.027 - 0.4) * 1.3
    + Math.sin((x * 0.6 + z * 0.8) * 0.021) * 1.15 + Math.sin(x * 0.083 + z * 0.05) * 0.45;
}

function outerH(x, z, r) {
  let h = terrainHills(x, z);
  /* ---- frostpeak snowfield & mountains ---- */
  {
    const dx = x - FROST.x, dz = z - FROST.z, d = Math.hypot(dx, dz);
    if (d < FROST.r + 30) {
      const w = 1 - sstep(FROST.r - 26, FROST.r + 30, d);
      const flat = sstep(15, 34, d);
      let fh = 5.2 + Math.sin(dx * 0.045) * 0.55 + Math.cos(dz * 0.05) * 0.5;
      const ring = sstep(50, 76, d) * (1 - sstep(98, 122, d));
      const ridge = Math.abs(Math.sin(dx * 0.057 + dz * 0.024)) * 0.72 + Math.abs(Math.sin(dz * 0.066 - dx * 0.031)) * 0.5;
      fh += ring * (3.8 + ridge * 13.5);
      fh = lerp(FROST.y, fh, flat);
      /* snowy pass carved along the causeway through the mountain ring */
      const cpF = corridorDist(x, z);
      if (cpF < 12) {
        const pass = (1 - sstep(5, 12, cpF)) * sstep(17, 30, d);
        fh = lerp(fh, lerp(FROST.y, 5.7, sstep(18, 44, d)), pass);
      }
      h = lerp(h, fh, w);
    }
  }
  /* ---- ashfall volcano caldera & obsidian canyons ---- */
  {
    const dx = x - VOLCANO.x, dz = z - VOLCANO.z, d = Math.hypot(dx, dz);
    if (d < VOLCANO.r + 30) {
      const w = 1 - sstep(VOLCANO.r - 26, VOLCANO.r + 30, d);
      let vh = 4.8 + Math.abs(Math.sin(dx * 0.04 + dz * 0.033)) * 2.2 + Math.sin(dz * 0.05) * 0.6;
      const rim = sstep(17, 30, d) * (1 - sstep(30, 92, d));
      const rimNoise = 0.7 + 0.3 * Math.abs(Math.sin(Math.atan2(dz, dx) * 5.0));
      vh = Math.max(vh, 4.6 + rim * 13.0 * rimNoise);
      const caldera = 1 - sstep(15.5, 21, d);
      vh = lerp(vh, VOLCANO.y, caldera);
      /* caldera ramp carved along the causeway so the rim can be walked into */
      const cpV = corridorDist(x, z);
      if (cpV < 13) {
        const pass = (1 - sstep(5.5, 13, cpV)) * sstep(13, 20, d);
        vh = lerp(vh, lerp(VOLCANO.y, 6.2, sstep(15, 38, d)), pass);
      }
      const ld = lavaDist(x, z);
      if (ld < 9.5) {
        const carve = 1 - sstep(2.4, 9.5, ld);
        vh = lerp(vh, Math.min(vh, 1.6), carve);
      }
      h = lerp(h, vh, w);
    }
  }
  /* ---- sky highlands ---- */
  {
    const dx = x - SKY.x, dz = z - SKY.z, d = Math.hypot(dx, dz);
    if (d < SKY.r + 30) {
      const w = 1 - sstep(SKY.r - 26, SKY.r + 30, d);
      let sh = 6.0 + Math.sin(dx * 0.042 + 1.1) * 1.3 + Math.cos(dz * 0.047 - 0.5) * 1.2 + Math.sin((dx + dz) * 0.03) * 1.3;
      const plaza = 1 - sstep(10, 26, d);
      sh = lerp(sh, SKY.y, plaza * 0.85);
      h = lerp(h, sh, w);
    }
  }
  /* ---- v5: 심연 산호 해구 — sunken reef trench + coral cliff ring ---- */
  {
    const dx = x - CORAL.x, dz = z - CORAL.z, d = Math.hypot(dx, dz);
    if (d < CORAL.r + 30) {
      const w = 1 - sstep(CORAL.r - 26, CORAL.r + 30, d);
      const flat = sstep(15, 34, d);
      let ch = CORAL.y + Math.sin(dx * 0.05 + 0.8) * 0.42 + Math.cos(dz * 0.055 - 0.4) * 0.38;
      const shelf = Math.abs(Math.sin(dx * 0.045 + dz * 0.021)) * 0.8;
      ch += sstep(18, 46, d) * shelf * 1.3;
      const ring = sstep(58, 78, d) * (1 - sstep(88, 106, d));
      ch += ring * (4.2 + shelf * 5.0);
      ch = lerp(CORAL.y, ch, flat);
      const cp = corridorDist(x, z);
      if (cp < 11) {
        const pass = (1 - sstep(4.5, 11, cp)) * sstep(13, 26, d);
        ch = lerp(ch, lerp(CORAL.y, 2.3, sstep(18, 44, d)), pass);
      }
      h = lerp(h, ch, w);
    }
  }
  /* ---- v5: 황금 사막 — rolling dunes, mesas + oasis basin ---- */
  {
    const dx = x - DESERT.x, dz = z - DESERT.z, d = Math.hypot(dx, dz);
    if (d < DESERT.r + 30) {
      const w = 1 - sstep(DESERT.r - 26, DESERT.r + 30, d);
      const flat = sstep(15, 34, d);
      let dh = DESERT.y + Math.sin(dx * 0.055 + dz * 0.02) * 1.25 + Math.sin(dz * 0.065 - dx * 0.022) * 0.95;
      const ridge = Math.abs(Math.sin(dx * 0.048 + dz * 0.028));
      dh += sstep(18, 42, d) * ridge * 2.6;
      const mesa = sstep(70, 86, d) * (1 - sstep(92, 106, d));
      dh += mesa * (3.4 + Math.abs(Math.sin(Math.atan2(dz, dx) * 3.0)) * 4.8);
      const doa = Math.hypot(x - OASIS.x, z - OASIS.z);
      if (doa < 22) dh = lerp(DESERT.y - 0.55, dh, sstep(7, 22, doa));
      dh = lerp(DESERT.y, dh, flat);
      const cp = corridorDist(x, z);
      if (cp < 11) {
        const pass = (1 - sstep(4.5, 11, cp)) * sstep(13, 26, d);
        dh = lerp(dh, lerp(DESERT.y, 2.6, sstep(18, 44, d)), pass);
      }
      /* v5: sand ravine across the desert causeway (dash gate) */
      {
        const gdx = x - DESERT.x, gdz = z - DESERT.z;
        const gd = gdx * -0.418 + gdz * -0.909;
        const gl = gdx * 0.909 + gdz * -0.418;
        if (gd > 26.5 && gd < 35.0 && Math.abs(gl) < 6.4) {
          let pf = DESERT.y - 4.8;
          if (gd > 32.0) pf = lerp(DESERT.y - 4.8, DESERT.y + 0.16, sstep(32.0, 35.0, gd));
          dh = lerp(dh, pf, 1 - sstep(3.4, 6.4, Math.abs(gl)));
        }
      }
      h = lerp(h, dh, w);
    }
  }
  /* ---- v5: 형광 버섯 환상숲 — rolling glowing hollows + ridge ring ---- */
  {
    const dx = x - MUSH.x, dz = z - MUSH.z, d = Math.hypot(dx, dz);
    if (d < MUSH.r + 30) {
      const w = 1 - sstep(MUSH.r - 26, MUSH.r + 30, d);
      const flat = sstep(15, 34, d);
      let mh = MUSH.y + Math.sin(dx * 0.045 + 0.5) * 1.0 + Math.cos(dz * 0.05 - 0.3) * 0.9 + Math.sin((dx + dz) * 0.03) * 0.7;
      const ridgeM = Math.abs(Math.sin(dx * 0.05 - dz * 0.03));
      mh += sstep(60, 80, d) * (1 - sstep(90, 106, d)) * (2.8 + ridgeM * 4.6);
      const dpo = Math.hypot(x - MUSH_POND.x, z - MUSH_POND.z);
      if (dpo < 19) mh = lerp(MUSH.y - 0.5, mh, sstep(6.5, 19, dpo));
      mh = lerp(MUSH.y, mh, flat);
      const cp = corridorDist(x, z);
      if (cp < 11) {
        const pass = (1 - sstep(4.5, 11, cp)) * sstep(13, 26, d);
        mh = lerp(mh, lerp(MUSH.y, 2.7, sstep(18, 44, d)), pass);
      }
      h = lerp(h, mh, w);
    }
  }
  /* ---- v5: 고대 시계탑 유적 — stepped brass terraces + wall ring ---- */
  {
    const dx = x - CLOCK.x, dz = z - CLOCK.z, d = Math.hypot(dx, dz);
    if (d < CLOCK.r + 30) {
      const w = 1 - sstep(CLOCK.r - 26, CLOCK.r + 30, d);
      const flat = sstep(15, 34, d);
      let kh = CLOCK.y + Math.sin(dx * 0.04 + 1.2) * 0.5 + Math.cos(dz * 0.045) * 0.45;
      const terrace = Math.floor(clamp((d - 22) / 14, 0, 5)) * 0.35;
      kh += sstep(20, 30, d) * terrace;
      const wall = sstep(72, 88, d) * (1 - sstep(94, 108, d));
      kh += wall * (3.2 + Math.abs(Math.sin(Math.atan2(dz, dx) * 4.0)) * 3.8);
      kh = lerp(CLOCK.y, kh, flat);
      const cp = corridorDist(x, z);
      if (cp < 11) {
        const pass = (1 - sstep(4.5, 11, cp)) * sstep(13, 26, d);
        kh = lerp(kh, lerp(CLOCK.y, 2.5, sstep(18, 44, d)), pass);
      }
      /* v5: broken clock-bridge chasm (dash gate) */
      {
        const kdx = x - CLOCK.x, kdz = z - CLOCK.z;
        const kd = kdx * -0.909 + kdz * 0.418;
        const kl = kdx * 0.418 + kdz * 0.909;
        if (kd > 24.5 && kd < 32.0 && Math.abs(kl) < 5.4) {
          let pf = CLOCK.y - 5.2;
          if (kd > 29.5) pf = lerp(CLOCK.y - 5.2, CLOCK.y + 0.28, sstep(29.5, 32.0, kd));
          kh = lerp(kh, pf, 1 - sstep(2.6, 5.4, Math.abs(kl)));
        }
      }
      h = lerp(h, kh, w);
    }
  }
  /* v7: cut the terrain flat beneath each boss-arena slab (no coplanar ground, no poke-through) */
  for (let ai = 0; ai < ARENA_FLOORS.length; ai++) {
    const af = ARENA_FLOORS[ai]; const ad = Math.hypot(x - af.x, z - af.z);
    if (ad < 18.6) h = lerp(af.y - ARENA_TERRAIN_DROP, h, sstep(16.2, 18.6, ad));
  }
  const rise = sstep(ISLAND.R + 18, ISLAND.R + 52, r);   /* v8: 확장된 섬(104) 바깥 해구 */
  return lerp(MOAT_H, h, rise);
}

function groundH(x, z) {
  const r = Math.hypot(x, z);
  let h = islandH(x, z);
  if (r > ISLAND.R - 2) {
    const oh = outerH(x, z, r);
    if (oh > h) h = oh;
    if (r > ISLAND.R - 6 && r < 176) {
      const cd = corridorDist(x, z);
      if (cd < 8.5) {
        const cw = (1 - sstep(4.4, 8.5, cd)) * sstep(ISLAND.R - 4, ISLAND.R + 3, r);
        const deck = 1.15 + Math.sin(r * 0.09) * 0.18;
        const bridgeH = lerp(h, Math.max(h, deck), cw);
        if (bridgeH > h) h = bridgeH;
      }
    }
  }
  return h;
}
function bridgeArch(z) {
  const t = (z - BRIDGE_Z) / 3.8;
  if (Math.abs(t) > 1) return null;
  return 0.2 + 0.42 * Math.cos(t * Math.PI / 2);
}
function bridgeAt(x, z) {
  if (Math.abs(x) > 1.075) return null;          /* v8: matches the rendered plank half-width (2.15 / 2) */
  const a = bridgeArch(z);
  return a === null ? null : a + 0.07;             /* v8: plank top = arch + 0.02 + thickness 0.10/2 = arch + 0.07 */
}
/* v8: every structure slab is floor-covered across its full rendered top INCLUDING the outer rim / bevel:
   the hero's feet must land on the same height the mesh is drawn at, never fall through a rim band onto the terrain below. */
const SLAB_PLAZA_OUTER = VILLAGE.plazaR + 0.55;     /* marble disc r 8.8 + brass border ring 8.75..9.35 */
function floorY(x, z) {
  const gfy = gapFloorAt(x, z);
  if (gfy !== null) return gfy;
  let y = terrainMeshH(x, z);
  const b = bridgeAt(x, z); if (b !== null && b > y) y = b;
  /* ruins dais: top disc 0.60 (r 7.5) · stone rim top 0.59 (r 7.85) · rim bevel 0.59→0.09 (7.85→8.0) */
  { const d = Math.hypot(x - RUINS.x, z - RUINS.z);
    if (d < RUINS.r) y = Math.max(y, 0.60);
    else if (d < RUINS.r + 0.35) y = Math.max(y, 0.59);
    else if (d < RUINS.r + 0.50) y = Math.max(y, 0.59 - (d - (RUINS.r + 0.35)) * (0.5 / 0.15)); }
  /* star altar: top disc 0.26 (r 9.1) · base slab top 0.22 (r 9.45) · base bevel 0.22→-0.08 (9.45→9.7) */
  { const d = Math.hypot(x - ARENA.x, z - ARENA.z);
    if (d < ARENA.r) y = Math.max(y, 0.26);
    else if (d < ARENA.r + 0.35) y = Math.max(y, 0.22);
    else if (d < ARENA.r + 0.60) y = Math.max(y, 0.22 - (d - (ARENA.r + 0.35)) * (0.30 / 0.25)); }
  if (Math.hypot(x - RAVINE.x, z - RAVINE.z) < RAVINE.r - 0.6) y = Math.max(y, 0.22);
  /* lighthouse citadel: platform top 0.90 (r 14) · plinth bevel 0.90→0.28 (14→14.5) */
  { const d = Math.hypot(x - CITADEL.x, z - CITADEL.z);
    if (d < CITADEL.r) y = Math.max(y, 0.90);
    else if (d < CITADEL.r + 0.5) y = Math.max(y, 0.90 - (d - CITADEL.r) * (0.62 / 0.5)); }
  /* village marble plaza: disc top 0.045, brass border ring top = 0.045 + 0.02 = 0.065 out to r 9.35 (was 0.06 // r 8.8 → the whole ring band fell through to the creek bed) */
  { const d = Math.hypot(x - VILLAGE.spawnX, z - VILLAGE.spawnZ);
    if (d < SLAB_PLAZA_OUTER) y = Math.max(y, 0.065); }
  const afy = arenaFloorAt(x, z); if (afy > y) y = afy;
  /* v5: landmark decks — clocktower bridge, coral arcade bridge, desert temple causeway */
  for (let i = 0; i < CLOCK_BRIDGES.length; i++) {
    const b = CLOCK_BRIDGES[i];
    if (segDist(x, z, [b.x1, b.z1, b.x2, b.z2]) <= b.w * 0.5) y = Math.max(y, b.y);
  }
  for (let i = 0; i < CORAL_BRIDGES.length; i++) {
    const b = CORAL_BRIDGES[i];
    if (segDist(x, z, [b.x1, b.z1, b.x2, b.z2]) <= b.w * 0.5) y = Math.max(y, b.y);
  }
  {
    const b = DESERT_CAUSEWAY;
    if (segDist(x, z, [b.x1, b.z1, b.x2, b.z2]) <= b.w * 0.5) y = Math.max(y, b.y);
  }
  return y;
}
/* floating platform surface at (x,z) not above refY+0.6 (returns -1e9 when none) */
function skyPlatformAt(x, z, refY) {
  let best = -1e9;
  for (let i = 0; i < SKY_PLATFORMS.length; i++) {
    const p = SKY_PLATFORMS[i];
    if (p.y > refY + 0.6 || p.y <= best) continue;
    if (Math.hypot(x - p.x, z - p.z) <= p.r) best = p.y;
  }
  for (let i = 0; i < SKY_BRIDGES.length; i++) {
    const b = SKY_BRIDGES[i];
    if (b.y > refY + 0.6 || b.y <= best) continue;
    if (segDist(x, z, b.seg) <= b.w * 0.5) best = b.y;
  }
  return best;
}
function floorAt(x, z, refY) {
  let y = floorY(x, z);
  const ry = refY === undefined ? 999 : refY;
  const p = skyPlatformAt(x, z, ry);
  if (p > y) y = p;
  /* v5: giant mushroom cap platforms (multi-level climb & glide route) */
  let mp = -1e9;
  for (let i = 0; i < MUSH_PLATFORMS.length; i++) {
    const q = MUSH_PLATFORMS[i];
    if (q.y > ry + 0.6 || q.y <= mp) continue;
    if (Math.hypot(x - q.x, z - q.z) <= q.r) mp = q.y;
  }
  if (mp > y) y = mp;
  /* v5: high ledges (double-jump reward platforms) */
  let lp = -1e9;
  for (let i = 0; i < LEDGE_PLATFORMS.length; i++) {
    const q = LEDGE_PLATFORMS[i];
    if (q.y > ry + 0.6 || q.y <= lp) continue;
    if (Math.hypot(x - q.x, z - q.z) <= q.r) lp = q.y;
  }
  if (lp > y) y = lp;
  /* v14: 던전 진입로 점프맵 발판(정적 · 이동 · 바운스 · 퍼즐 다리) — 위에서 내려앉을 때만 착지 */
  for (let i = 0; i < V14_PLATS.length; i++) {
    const q = V14_PLATS[i];
    if (!q.active || q.y > ry + 0.6 || q.y <= y) continue;
    const ddx = x - q.x, ddz = z - q.z;
    if (ddx * ddx + ddz * ddz <= q.r * q.r) y = q.y;
  }
  return y;
}
/* lava rivers: returns 1 when standing in molten lava (hazard) */
function inLava(x, z, y) {
  if (Math.hypot(x - VOLCANO.x, z - VOLCANO.z) > VOLCANO.r + 14) return false;
  if (lavaDist(x, z) > 2.2) return false;
  const g = groundH(x, z);
  return (y === undefined ? g : y) < 2.42;
}
function clampWorld(pos, R) {
  const dx = pos.x - WORLD.cx, dz = pos.z - WORLD.cz;
  const d = Math.hypot(dx, dz);
  if (d > R) { const k = R / d; pos.x = WORLD.cx + dx * k; pos.z = WORLD.cz + dz * k; }
}
function clampIsland(pos, R) { clampWorld(pos, R === undefined ? WORLD.walkR : R); }

/* static colliders (spatial-hashed for the 26x larger world)
   v13: single-source collision solver. Every solid the hero can touch registers ONE collider whose footprint and
   height match its rendered mesh 1:1 (see the addCollider / addBoxCollider call right beside each builder).
   Guarantees: (1) no tunneling — moves are split into substeps ≤ 0.4 × hero radius; (2) no sticking — up to 8
   relaxation passes per substep, recomputing the grid cell each pass; (3) no "buried in a wall" state — if the body
   is ever found overlapping (teleport, stacked obstacles, numeric corner), it is pushed out to the nearest free spot. */
const colliders = [];
const collGrid = new Map();
const COLL_CELL = 24;
const COLL_ITERS = 8;              /* v13: relaxation passes per substep (was 4) */
const COLL_SUB_K = 0.4;            /* v13: substep length ≤ 0.4 × radius (anti-tunnel) */
const COLL_MAX_SUB = 96;           /* v13: upper bound of substeps per move (dt-spike safe) */
const COLL_EPS = 0.002;
let _collFromX = 0, _collFromZ = 0;
function _collInsert(c, x, z, br) {
  const x0 = Math.floor((x - br) / COLL_CELL), x1 = Math.floor((x + br) / COLL_CELL);
  const z0 = Math.floor((z - br) / COLL_CELL), z1 = Math.floor((z + br) / COLL_CELL);
  for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
    const k = gx * 8192 + gz + 4096;
    let arr = collGrid.get(k); if (!arr) { arr = []; collGrid.set(k, arr); }
    arr.push(c);
  }
}
function addCollider(x, z, r, yMin, yMax) {
  const c = { x: x, z: z, r: Math.max(0.02, r), off: false, yMin: yMin, yMax: yMax };
  colliders.push(c);
  _collInsert(c, x, z, c.r);
  return c;
}
/* oriented box collider: half extents hw (local X) × hd (local Z), rotation.y = rot (same value as the mesh) */
function addBoxCollider(x, z, hw, hd, rot, yMin, yMax) {
  const ry = rot || 0;
  const c = { box: true, x: x, z: z, hw: hw, hd: hd, cs: Math.cos(ry), sn: Math.sin(ry), r: Math.hypot(hw, hd), off: false, yMin: yMin, yMax: yMax };
  colliders.push(c);
  _collInsert(c, x, z, c.r);
  return c;
}
/* v13: height gate honours BOTH bounds (v12 only checked when yMin was set, so a yMax-only collider like the plaza
   rim guard silently ignored its own height and a yMin-only wall blocked forever) */
function _collActive(c, y) {
  if (c.yMin !== undefined && y < c.yMin) return false;
  if (c.yMax !== undefined && y > c.yMax) return false;
  return true;
}
function _forNearColliders(x, z, fn) {
  const cx = Math.floor(x / COLL_CELL), cz = Math.floor(z / COLL_CELL);
  for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gz = cz - 1; gz <= cz + 1; gz++) {
    const arr = collGrid.get(gx * 8192 + gz + 4096); if (!arr) continue;
    for (let i = 0; i < arr.length; i++) { const c = arr[i]; if (!c.off) fn(c); }
  }
}
function _resolveOneCollider(pos, rad, c) {
  if (!_collActive(c, pos.y)) return false;
  if (!c.box) {
    const dx = pos.x - c.x, dz = pos.z - c.z;
    const min = rad + c.r;
    const d2 = dx * dx + dz * dz;
    if (d2 >= min * min) return false;
    if (d2 <= 1e-8) {
      /* exact centre: eject back along the incoming direction (deterministic) */
      let fx = _collFromX - pos.x, fz = _collFromZ - pos.z; const fl = Math.hypot(fx, fz);
      if (fl > 1e-6) { fx /= fl; fz /= fl; } else { fx = 1; fz = 0; }
      pos.x = c.x + fx * (min + COLL_EPS); pos.z = c.z + fz * (min + COLL_EPS);
      return true;
    }
    const d = Math.sqrt(d2);
    const push = (min - d) + COLL_EPS;
    pos.x += dx / d * push; pos.z += dz / d * push;
    return true;
  }
  /* OBB: push the player circle out of the box (closest point → smooth corner slide) */
  const dx = pos.x - c.x, dz = pos.z - c.z;
  const lx = dx * c.cs - dz * c.sn, lz = dx * c.sn + dz * c.cs;   /* world → local (inverse rotation.y) */
  const qx = Math.max(-c.hw, Math.min(c.hw, lx)), qz = Math.max(-c.hd, Math.min(c.hd, lz));
  let nx = lx - qx, nz = lz - qz;
  const d2 = nx * nx + nz * nz;
  if (d2 > 1e-10) {
    if (d2 >= rad * rad) return false;
    const d = Math.sqrt(d2);
    const push = (rad - d) + COLL_EPS;
    nx /= d; nz /= d;
    pos.x += (nx * c.cs + nz * c.sn) * push;
    pos.z += (-nx * c.sn + nz * c.cs) * push;
    return true;
  }
  /* centre is inside the box: eject through the nearest face */
  const px = c.hw - Math.abs(lx), pz = c.hd - Math.abs(lz);
  let ex = 0, ez = 0;
  if (px < pz) ex = (lx >= 0 ? 1 : -1) * (px + rad + COLL_EPS);
  else ez = (lz >= 0 ? 1 : -1) * (pz + rad + COLL_EPS);
  pos.x += ex * c.cs + ez * c.sn;
  pos.z += -ex * c.sn + ez * c.cs;
  return true;
}
/* how deep the body at pos overlaps the nearest collider (0 = free) — the invariant every v13 test checks */
function colliderPenetration(pos, rad) {
  let worst = 0;
  _forNearColliders(pos.x, pos.z, function (c) {
    if (!_collActive(c, pos.y)) return;
    let depth;
    if (!c.box) depth = rad + c.r - Math.hypot(pos.x - c.x, pos.z - c.z);
    else {
      const dx = pos.x - c.x, dz = pos.z - c.z;
      const lx = dx * c.cs - dz * c.sn, lz = dx * c.sn + dz * c.cs;
      const qx = Math.max(-c.hw, Math.min(c.hw, lx)), qz = Math.max(-c.hd, Math.min(c.hd, lz));
      const nx = lx - qx, nz = lz - qz;
      if (nx === 0 && nz === 0) depth = rad + Math.min(c.hw - Math.abs(lx), c.hd - Math.abs(lz));
      else depth = rad - Math.hypot(nx, nz);
    }
    if (depth > worst) worst = depth;
  });
  return worst;
}
/* v13 safety net: nearest free spot around pos (spiral ring sample), used when relaxation alone cannot resolve
   a stacked corner or when the body was placed inside a collider (teleport / spawn / knockback) */
function ejectFromColliders(pos, rad) {
  const ox = pos.x, oz = pos.z, y = pos.y;
  for (let ring = 1; ring <= 16; ring++) {
    const R0 = ring * 0.2;
    const NQ = ring < 3 ? 8 : 16;
    for (let q = 0; q < NQ; q++) {
      const a = (q / NQ) * TAU + (ring % 2) * (Math.PI / NQ);
      const tx = ox + Math.cos(a) * R0, tz = oz + Math.sin(a) * R0;
      if (colliderPenetration({ x: tx, y: y, z: tz }, rad) <= COLL_EPS) { pos.x = tx; pos.z = tz; return true; }
    }
  }
  if (colliderPenetration({ x: _collFromX, y: y, z: _collFromZ }, rad) <= COLL_EPS) { pos.x = _collFromX; pos.z = _collFromZ; return true; }
  return false;
}
function resolveColliders(pos, rad) {
  let hitAny = false;
  for (let iter = 0; iter < COLL_ITERS; iter++) {
    let moved = false;
    _forNearColliders(pos.x, pos.z, function (c) { if (_resolveOneCollider(pos, rad, c)) moved = true; });
    if (!moved) return;
    hitAny = true;
  }
  /* still overlapping after the relaxation passes (dense corner / stacked obstacles): eject to the nearest free spot */
  if (hitAny && colliderPenetration(pos, rad) > COLL_EPS) ejectFromColliders(pos, rad);
}
/* swept move: subdivide a long horizontal step (dash / roll / knockback / glide) into substeps of at most
   0.4 × radius so it can never tunnel through a wall, carrying each push-out forward so the body slides along walls
   and around corners instead of sticking. A body that starts inside a collider is ejected before the sweep. */
function sweptColliders(pos, rad, fromX, fromZ) {
  const dx = pos.x - fromX, dz = pos.z - fromZ;
  const len = Math.hypot(dx, dz);
  _collFromX = fromX; _collFromZ = fromZ;
  if (len < 1e-9) { resolveColliders(pos, rad); return; }
  const step = Math.max(0.05, rad * COLL_SUB_K);
  const n = Math.min(COLL_MAX_SUB, Math.max(1, Math.ceil(len / step)));
  pos.x = fromX; pos.z = fromZ;
  if (colliderPenetration(pos, rad) > COLL_EPS) resolveColliders(pos, rad);
  const sx = dx / n, sz = dz / n;
  for (let i = 1; i <= n; i++) {
    pos.x += sx; pos.z += sz;
    resolveColliders(pos, rad);
  }
}
function moveEntity(pos, mx, mz, rad) {
  const fx = pos.x, fz = pos.z;
  pos.x += mx; pos.z += mz;
  sweptColliders(pos, rad, fx, fz);
  clampWorld(pos, WORLD.walkR);
}

/* ------------------------------ sky + clouds ------------------------------ */
const skyUniforms = { top: { value: new THREE.Color(0x48a9f8) }, mid: { value: new THREE.Color(0xa8defc) }, bot: { value: new THREE.Color(0xc4e6ff) } };
(function buildSky() {
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: skyUniforms,
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 bot; void main(){ float h = normalize(vP).y; vec3 c = mix(bot, mid, smoothstep(-0.04, 0.22, h)); c = mix(c, top, smoothstep(0.16, 0.7, h)); gl_FragColor = vec4(c, 1.0); }'
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 28, 18), skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  scene.add(sky);
  window.__sky = sky;
})();

const cloudGroup = new THREE.Group();
const cloudSea = new THREE.Group();
(function buildClouds() {
  const rng = mulberry32(777);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.93, fog: false });
  /* distant sky clouds across the whole open world (1 draw call per cloud) */
  for (let i = 0; i < 16; i++) {
    const n = 3 + Math.floor(rng() * 2);
    const list = [];
    for (let k = 0; k < n; k++) {
      const m = new THREE.SphereGeometry(1, 9, 7);
      m.scale(1.5 + rng() * 0.7, 0.72 + rng() * 0.25, 1.1 + rng() * 0.5);
      m.translate((k - (n - 1) / 2) * 1.7 + rng() * 0.5, rng() * 0.5, rng() * 1.2);
      list.push({ geo: m });
    }
    const g = new THREE.Mesh(mergeGeos(list), mat);
    const a = (i / 16) * TAU + rng() * 0.5;
    const R = 150 + rng() * 130;
    g.position.set(Math.cos(a) * R, 86 + rng() * 24, Math.sin(a) * R);
    g.scale.setScalar(2.6 + rng() * 2.2);
    cloudGroup.add(g);
  }
  scene.add(cloudGroup);

  /* rolling cloud sea beneath the floating sky temple (single InstancedMesh) */
  const puffGeo = mergeGeos([
    { geo: new THREE.SphereGeometry(1, 9, 7), m: Mx(0, 0, 0, 0, 0, 0, 1.6, 0.78, 1.2) },
    { geo: new THREE.SphereGeometry(1, 9, 7), m: Mx(1.25, 0.12, 0.3, 0, 0, 0, 1.25, 0.62, 1.0) },
    { geo: new THREE.SphereGeometry(1, 9, 7), m: Mx(-1.15, 0.06, -0.25, 0, 0, 0, 1.1, 0.58, 0.95) }
  ]);
  const seaMat = new THREE.MeshBasicMaterial({ color: 0xf4fbff, transparent: true, opacity: 0.62, fog: false, depthWrite: false });
  const COUNT = 92;
  const sea = new THREE.InstancedMesh(puffGeo, seaMat, COUNT);
  sea.frustumCulled = false;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < COUNT; i++) {
    /* ring of clouds circling the highlands (kept clear of the walkable highland plateau) */
    const a = (i / COUNT) * TAU + rng() * 0.18, rr = 126 + Math.sqrt(rng()) * 120;
    dummy.position.set(SKY.x + Math.cos(a) * rr, 15 + rng() * 7.5 + Math.sin(a * 3) * 1.2, SKY.z + Math.sin(a) * rr);
    dummy.rotation.set(0, rng() * TAU, 0);
    const sc = 2.6 + rng() * 2.4;
    dummy.scale.set(sc, sc * 0.62, sc);
    dummy.updateMatrix();
    sea.setMatrixAt(i, dummy.matrix);
  }
  sea.instanceMatrix.needsUpdate = true;
  cloudSea.add(sea);
  scene.add(cloudSea);
})();

/* ------------------------------ terrain ------------------------------ */
const TC = {
  gA: new THREE.Color(0x72c861), gB: new THREE.Color(0x4daa5a), gC: new THREE.Color(0x9adc70),
  sand: new THREE.Color(0xe2cb98), path: new THREE.Color(0xe9d59e), bed: new THREE.Color(0x6aa69c),
  ruin: new THREE.Color(0xb4c0da), arena: new THREE.Color(0xbcc4de), shore: new THREE.Color(0xe4d0a0),
  rav: new THREE.Color(0xa89bf0), cit: new THREE.Color(0xd3d8ea)
};
/* outer continent palette */
const OC = {
  gA: new THREE.Color(0x62bd78), gB: new THREE.Color(0x479e6c), rock: new THREE.Color(0x8a93a8),
  road: new THREE.Color(0xdcc994),
  frostA: new THREE.Color(0xe9f3fd), frostB: new THREE.Color(0xa9c8e8), frostRock: new THREE.Color(0x5b7194), frostIce: new THREE.Color(0x82c4e2),
  volA: new THREE.Color(0x3a2f3c), volB: new THREE.Color(0x2a2330), volAsh: new THREE.Color(0x4c434c), volEmber: new THREE.Color(0x8f3418), volRock: new THREE.Color(0x554a58),
  skyG: new THREE.Color(0x62cf90), skyGold: new THREE.Color(0xe8d596), skyPale: new THREE.Color(0xbdeccd),
  /* v5: coral trench · golden desert · glowing mushroom forest · clockwork ruins */
  coralA: new THREE.Color(0x35b0a2), coralB: new THREE.Color(0x116476), coralSand: new THREE.Color(0x86dcc4), coralGlow: new THREE.Color(0x6fffe0),
  desertA: new THREE.Color(0xf7d68e), desertB: new THREE.Color(0xdba64e), desertStone: new THREE.Color(0xc08f50), desertDark: new THREE.Color(0x9f6f38),
  mushA: new THREE.Color(0x5a48a8), mushB: new THREE.Color(0x282058), mushMoss: new THREE.Color(0x4fd8b8), mushGlow: new THREE.Color(0xb49bff),
  clockA: new THREE.Color(0x8f7f60), clockB: new THREE.Color(0x665c4c), clockBrass: new THREE.Color(0xc9a24e), clockStone: new THREE.Color(0xa99c84)
};
const _tc = new THREE.Color(), _tc2 = new THREE.Color();
function terrainColor(x, z, y, out) {
  const r = Math.hypot(x, z);
  if (r < 104) {
    /* ---------- central island (original palette) ---------- */
    const n = 0.5 + 0.5 * Math.sin(x * 0.31 + 1.7) * Math.cos(z * 0.27 - 0.4) + 0.18 * Math.sin(x * 0.9 + z * 0.8);
    out.copy(TC.gB).lerp(TC.gA, clamp(n, 0, 1));
    out.lerp(TC.gC, clamp((y - 0.3) * 0.5, 0, 0.55));
    const dR = Math.hypot(x - RUINS.x, z - RUINS.z);
    if (dR < 9.6) out.lerp(TC.ruin, (1 - sstep(5.6, 9.6, dR)) * 0.72);
    const dA = Math.hypot(x - ARENA.x, z - ARENA.z);
    if (dA < 12.5) out.lerp(TC.arena, (1 - sstep(9.0, 12.5, dA)) * 0.55);
    const dRv = Math.hypot(x - RAVINE.x, z - RAVINE.z);
    if (dRv < RAVINE.r + 5) out.lerp(TC.rav, (1 - sstep(RAVINE.r - 1.5, RAVINE.r + 5, dRv)) * 0.62);
    const dCi = Math.hypot(x - CITADEL.x, z - CITADEL.z);
    if (dCi < CITADEL.r + 5) out.lerp(TC.cit, (1 - sstep(CITADEL.r - 1.0, CITADEL.r + 5, dCi)) * 0.6);
    const dPlaza = Math.hypot(x - VILLAGE.spawnX, z - VILLAGE.spawnZ);
    if (dPlaza < VILLAGE.plazaR + 1.5) out.lerp(TC.ruin, (1 - sstep(VILLAGE.plazaR - 0.4, VILLAGE.plazaR + 1.5, dPlaza)) * 0.85);
    const pd = pathDist(x, z);
    if (pd < 1.7) out.lerp(TC.path, (1 - sstep(0.55, 1.7, pd)) * 0.9);
    const dzc = Math.abs(z - creekZ(x));
    if (dzc < 4.4) {
      const tt = 1 - sstep(1.3, 4.4, dzc);
      out.lerp(TC.sand, tt * 0.88);
      if (y < -0.7) out.lerp(TC.bed, sstep(-0.7, -1.25, y) * 0.85);
    }
    if (y < -0.15) out.lerp(TC.shore, sstep(-0.15, -0.95, y) * 0.92);
    if (y < -1.0) out.lerp(TC.bed, sstep(-1.0, -2.2, y) * 0.72);
    return out;
  }
  /* ---------- outer continent: temperate highland base ---------- */
  const n1 = 0.5 + 0.5 * Math.sin(x * 0.045 + 1.3) * Math.cos(z * 0.041 - 0.2);
  out.copy(OC.gB).lerp(OC.gA, clamp(n1, 0, 1));
  if (y > 10) out.lerp(OC.rock, clamp((y - 10) * 0.07, 0, 0.78));
  /* frostpeak: snow, ice and blue rock */
  const dF = Math.hypot(x - FROST.x, z - FROST.z);
  if (dF < FROST.r + 46) {
    const wF = 1 - sstep(FROST.r - 10, FROST.r + 46, dF);
    const sn = 0.5 + 0.5 * Math.sin(x * 0.08 + z * 0.065);
    _tc.copy(OC.frostB).lerp(OC.frostA, sn);
    if (y > 9) _tc.lerp(OC.frostRock, clamp((y - 9) * 0.06, 0, 0.7));
    if (y < 4.4) _tc.lerp(OC.frostIce, clamp((4.8 - y) * 0.35, 0, 0.65));
    out.lerp(_tc, wF);
  }
  /* volcano: basalt, ash and ember near lava */
  const dV = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
  if (dV < VOLCANO.r + 46) {
    const wV = 1 - sstep(VOLCANO.r - 10, VOLCANO.r + 46, dV);
    const vn = 0.5 + 0.5 * Math.sin(x * 0.11 + z * 0.09);
    _tc.copy(OC.volB).lerp(OC.volA, vn);
    if (y > 12) _tc.lerp(OC.volRock, clamp((y - 12) * 0.07, 0, 0.6));
    if (y < 4.0) _tc.lerp(OC.volAsh, 0.35);
    const ld = lavaDist(x, z);
    if (ld < 7.5) _tc.lerp(OC.volEmber, (1 - sstep(2.0, 7.5, ld)) * 0.8);
    out.lerp(_tc, wV);
  }
  /* sky highlands: jade meadows & pale gold */
  const dS = Math.hypot(x - SKY.x, z - SKY.z);
  if (dS < SKY.r + 46) {
    const wS = 1 - sstep(SKY.r - 10, SKY.r + 46, dS);
    const sn2 = 0.5 + 0.5 * Math.sin(x * 0.07 + 0.5) * Math.cos(z * 0.06);
    _tc.copy(OC.skyG).lerp(OC.skyPale, sn2);
    const plaza = 1 - sstep(14, 34, dS);
    _tc.lerp(OC.skyGold, plaza * 0.7);
    out.lerp(_tc, wS);
  }
  /* v5: abyssal coral trench (depth bands + wavy sand ripples) */
  const dC = Math.hypot(x - CORAL.x, z - CORAL.z);
  if (dC < CORAL.r + 46) {
    const wC = 1 - sstep(CORAL.r - 10, CORAL.r + 46, dC);
    const cn = 0.5 + 0.5 * Math.sin(x * 0.075 + z * 0.06);
    _tc.copy(OC.coralB).lerp(OC.coralA, cn);
    const angC = Math.atan2(z - CORAL.z, x - CORAL.x);
    const ripple = 0.5 + 0.5 * Math.sin(dC * 0.55 + Math.sin(angC * 3.0) * 1.5);
    _tc.lerp(OC.coralSand, ripple * 0.42);
    const glowC = 0.5 + 0.5 * Math.sin(x * 0.13 - z * 0.11);
    _tc.lerp(OC.coralGlow, glowC * 0.22);
    const plazaC = 1 - sstep(14, 28, dC); _tc.lerp(OC.coralSand, plazaC * 0.4);
    out.lerp(_tc, wC);
  }
  /* v5: golden desert (dune crests & lee shadows) */
  const dD = Math.hypot(x - DESERT.x, z - DESERT.z);
  if (dD < DESERT.r + 46) {
    const wD = 1 - sstep(DESERT.r - 10, DESERT.r + 46, dD);
    const dn = 0.5 + 0.5 * Math.sin(x * 0.06 + z * 0.05);
    _tc.copy(OC.desertB).lerp(OC.desertA, dn);
    const crest = Math.sin(x * 0.055 + z * 0.02) * 0.6 + Math.sin(z * 0.065 - x * 0.022) * 0.4;
    if (crest > 0.15) _tc.lerp(OC.desertA, clamp(crest * 0.5, 0, 0.5));
    else if (crest < -0.15) _tc.lerp(OC.desertDark, clamp(-crest * 0.55, 0, 0.55));
    const rippleD = 0.5 + 0.5 * Math.sin(x * 0.22 + Math.sin(z * 0.11) * 1.6);
    _tc.lerp(OC.desertDark, rippleD * 0.16);
    if (y > DESERT.y + 2.2) _tc.lerp(OC.desertDark, clamp((y - DESERT.y - 2.2) * 0.16, 0, 0.55));
    const plazaD = 1 - sstep(14, 28, dD); _tc.lerp(OC.desertStone, plazaD * 0.55);
    const dO = Math.hypot(x - OASIS.x, z - OASIS.z);
    if (dO < 16) _tc.lerp(OC.desertDark, (1 - sstep(6, 16, dO)) * 0.35);
    out.lerp(_tc, wD);
  }
  /* v5: glowing mushroom forest */
  const dMb = Math.hypot(x - MUSH.x, z - MUSH.z);
  if (dMb < MUSH.r + 46) {
    const wM = 1 - sstep(MUSH.r - 10, MUSH.r + 46, dMb);
    const mn = 0.5 + 0.5 * Math.sin(x * 0.07 + 1.1) * Math.cos(z * 0.065 - 0.3);
    _tc.copy(OC.mushB).lerp(OC.mushA, mn);
    const moss = 0.5 + 0.5 * Math.sin(x * 0.13 + z * 0.11) * Math.cos(x * 0.09 - z * 0.07);
    _tc.lerp(OC.mushMoss, moss * 0.42);
    const spec = 0.5 + 0.5 * Math.sin(x * 0.31 + z * 0.27);
    _tc.lerp(OC.mushGlow, spec * spec * 0.22);
    const plazaM = 1 - sstep(14, 28, dMb); _tc.lerp(OC.mushGlow, plazaM * 0.26);
    const dP = Math.hypot(x - MUSH_POND.x, z - MUSH_POND.z);
    if (dP < 13) _tc.lerp(OC.mushMoss, (1 - sstep(7, 13, dP)) * 0.45);
    out.lerp(_tc, wM);
  }
  /* v5: ancient clockwork ruins (tiled checker + concentric brass rings) */
  const dK = Math.hypot(x - CLOCK.x, z - CLOCK.z);
  if (dK < CLOCK.r + 46) {
    const wK = 1 - sstep(CLOCK.r - 10, CLOCK.r + 46, dK);
    const kn = 0.5 + 0.5 * Math.sin(x * 0.09) * Math.cos(z * 0.08);
    _tc.copy(OC.clockB).lerp(OC.clockA, kn);
    const checker = ((Math.floor((x + 600) * 0.25) + Math.floor((z + 600) * 0.25)) & 1) ? 0.16 : 0.02;
    _tc.lerp(OC.clockStone, checker + 0.08);
    const plazaK = 1 - sstep(14, 28, dK); _tc.lerp(OC.clockStone, plazaK * 0.5);
    const ringK = Math.abs(Math.sin(dK * 0.35)); _tc.lerp(OC.clockBrass, ringK * 0.24);
    out.lerp(_tc, wK);
  }
  /* causeway road */
  const cd = corridorDist(x, z);
  if (cd < 4.4) out.lerp(OC.road, (1 - sstep(1.6, 4.4, cd)) * 0.85);
  if (y < -0.2) out.lerp(TC.shore, sstep(-0.2, -1.1, y) * 0.9);
  if (y < -1.2) out.lerp(TC.bed, sstep(-1.2, -3.6, y) * 0.82);
  return out;
}

/* distance-culled chunked terrain: 40u chunks, 5x5 detailed center chunks at 1.67u, outer chunks at 4u */
const terrainChunks = [];
const CHUNK = 40, GRID_N = Math.round(WORLD.half * 2 / CHUNK);
function buildChunkGeo(cx, cz, size, seg, skirt) {
  const N = seg + 1;
  const pos = [], col = [], idx = [], uv = [];
  const c = new THREE.Color();
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = cx - size / 2 + (i / seg) * size, z = cz - size / 2 + (j / seg) * size;
    const y = groundH(x, z);
    pos.push(x, y, z);
    uv.push(x * 0.115, z * 0.115);
    terrainColor(x, z, y, c);
    col.push(c.r, c.g, c.b);
  }
  for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) {
    const a = j * N + i, b = a + 1, cc = a + N, d = cc + 1;
    idx.push(a, cc, b, b, cc, d);
  }
  if (skirt) {
    /* downward skirts hide seams between chunks of different resolution */
    const edges = [
      function (k) { return k; },               /* j = 0 edge */
      function (k) { return seg * N + k; },     /* j = seg edge */
      function (k) { return k * N; },           /* i = 0 edge */
      function (k) { return k * N + seg; }      /* i = seg edge */
    ];
    for (let e = 0; e < 4; e++) {
      const base = pos.length / 3;
      for (let k = 0; k < N; k++) {
        const vi = edges[e](k);
        pos.push(pos[vi * 3], pos[vi * 3 + 1] - 2.6, pos[vi * 3 + 2]);
        uv.push(uv[vi * 2], uv[vi * 2 + 1]);
        col.push(col[vi * 3] * 0.82, col[vi * 3 + 1] * 0.82, col[vi * 3 + 2] * 0.82);
      }
      for (let k = 0; k < seg; k++) {
        const a = base + k, b = base + k + 1;
        const vi0 = edges[e](k), vi1 = edges[e](k + 1);
        idx.push(vi0, a, vi1, vi1, a, b, vi0, vi1, a, vi1, b, a);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}
(function buildTerrain() {
  const detailMap = ptex('detail', 1, 1);
  const mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: GRAD, map: detailMap, bumpMap: detailMap, bumpScale: 0.02 });
  for (let gz = 0; gz < GRID_N; gz++) for (let gx = 0; gx < GRID_N; gx++) {
    const cx = -WORLD.half + gx * CHUNK + CHUNK / 2, cz = -WORLD.half + gz * CHUNK + CHUNK / 2;
    const cr = Math.hypot(cx, cz);
    if (cr > WORLD.R + 82) continue;
    const inner = Math.abs(cx) <= 80 && Math.abs(cz) <= 80;
    const SEG = inner ? 24 : 10;
    const geo = buildChunkGeo(cx, cz, CHUNK, SEG, true);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.visible = false;
    scene.add(mesh);
    terrainChunks.push({ x: cx, z: cz, mesh: mesh, r: CHUNK * 0.72 });
  }
})();

/* ------------------------------ water ------------------------------ */
const uTime = { value: 0 };
const waterMats = [];
function makeWaterMat(o) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: uTime,
      uDeep: { value: new THREE.Color(o.deep) }, uShallow: { value: new THREE.Color(o.shallow) },
      uFoamCol: { value: new THREE.Color(0xf2fdff) }, uFog: { value: new THREE.Color(FOG_COLOR) },
      uBand: { value: o.band }, uSpark: { value: o.spark }, uFoam: { value: o.foam }, uFade: { value: o.fade },
      uSky: { value: new THREE.Color(0xa8defc) }
    },
    vertexShader: [
      'uniform float uTime; varying vec2 vUv; varying vec3 vW;',
      'void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0);',
      '  wp.y += sin(wp.x * 1.25 + uTime * 2.1 + wp.z * 0.8) * 0.045;',
      '  vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }'
    ].join('\n'),
    fragmentShader: [
      'uniform float uTime; uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uFoamCol; uniform vec3 uFog; uniform vec3 uSky;',
      'uniform float uBand; uniform float uSpark; uniform float uFoam; uniform float uFade;',
      'varying vec2 vUv; varying vec3 vW;',
      'void main(){',
      '  float t = uTime;',
      '  float band = sin(vW.x * uBand - t * 2.2 + sin(vW.z * uBand * 1.35 + t * 1.15) * 0.85);',
      '  float ripple = smoothstep(0.45, 0.95, band);',
      '  float swell = sin(vW.z * 1.7 + vW.x * 0.9 + t * 0.9) * 0.5 + 0.5;',
      '  vec3 col = mix(uDeep, uShallow, 0.25 + 0.45 * ripple + 0.25 * swell);',
      '  float sp = sin(vW.x * 5.9 + t * 2.7 + sin(vW.z * 4.3) * 1.9) * sin(vW.z * 5.3 - t * 2.1 + sin(vW.x * 3.1) * 1.4);',
      '  float glint = smoothstep(0.82, 0.98, sp) * uSpark;',
      '  col = mix(col, vec3(1.0, 1.0, 0.96), glint);',
      '  vec3 vdir = normalize(cameraPosition - vW);',
      '  float fres = pow(1.0 - clamp(vdir.y, 0.0, 1.0), 2.2);',
      '  col = mix(col, uSky * (0.9 + 0.25 * ripple), fres * 0.42);',
      '  float caust = sin(vW.x * 2.3 + t * 1.4 + sin(vW.z * 1.9 - t) * 1.2) * 0.5 + 0.5;',
      '  col += vec3(0.07, 0.10, 0.11) * smoothstep(0.72, 1.0, caust) * (0.45 + uSpark);',
      '  float across = abs(vUv.y - 0.5) * 2.0;',
      '  float edge = smoothstep(0.74, 1.0, across) * uFoam;',
      '  col = mix(col, uFoamCol, edge * 0.72);',
      '  float d = length(vW - cameraPosition);',
      '  float f = smoothstep(38.0, 92.0, d);',
      '  col = mix(col, uFog, f);',
      '  float a = 0.9 * (1.0 - smoothstep(86.0, 91.5, abs(vW.x)) * uFade);',
      '  gl_FragColor = vec4(col, a);',
      '}'
    ].join('\n'),
    transparent: true, depthWrite: false, side: THREE.DoubleSide
  });
  waterMats.push(mat);
  return mat;
}
(function buildWater() {
  // creek ribbon
  const N = 132, M = 6, halfW = 2.8;
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const x = lerp(-92, 92, i / N);
    const cz = creekZ(x);
    for (let j = 0; j <= M; j++) {
      const v = j / M;
      pos.push(x, -0.6, cz + (v - 0.5) * 2 * halfW);
      uv.push(i / N, v);
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
    const a = i * (M + 1) + j, b = a + 1, c = a + (M + 1), d = c + 1;
    idx.push(a, c, b); idx.push(b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const creek = new THREE.Mesh(g, makeWaterMat({ deep: 0x2e9be6, shallow: 0x8be4ff, band: 1.7, spark: 1.0, foam: 1, fade: 1 }));
  creek.renderOrder = 2;
  scene.add(creek);

  // ocean (open-world: radius 1400)
  const og = new THREE.CircleGeometry(1400, 72);
  og.rotateX(-Math.PI / 2);
  og.translate(0, -1.02, 0);
  const ocean = new THREE.Mesh(og, makeWaterMat({ deep: 0x2f8fe0, shallow: 0x86d9ff, band: 0.16, spark: 0.45, foam: 0, fade: 0 }));
  ocean.renderOrder = 1;
  scene.add(ocean);
})();

/* ------------------------------ merged simple props ------------------------------ */
/* central-island static structures live in one group that is hidden when the player is far away */
const staticRoot = new THREE.Group();
scene.add(staticRoot);
/* static structures of the outer biomes (distance-culled per biome) */
const biomeGroups = {
  frost: new THREE.Group(), volcano: new THREE.Group(), sky: new THREE.Group(),
  coral: new THREE.Group(), desert: new THREE.Group(), mushroom: new THREE.Group(), clock: new THREE.Group()
};
Object.keys(biomeGroups).forEach(function (k) { biomeGroups[k].visible = false; scene.add(biomeGroups[k]); });
function parentForPoint(x, z) {
  if (Math.hypot(x, z) < 120) return staticRoot;
  if (Math.hypot(x - FROST.x, z - FROST.z) < FROST.r + 72) return biomeGroups.frost;
  if (Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < VOLCANO.r + 72) return biomeGroups.volcano;
  if (Math.hypot(x - SKY.x, z - SKY.z) < SKY.r + 72) return biomeGroups.sky;
  if (Math.hypot(x - CORAL.x, z - CORAL.z) < CORAL.r + 72) return biomeGroups.coral;
  if (Math.hypot(x - DESERT.x, z - DESERT.z) < DESERT.r + 72) return biomeGroups.desert;
  if (Math.hypot(x - MUSH.x, z - MUSH.z) < MUSH.r + 72) return biomeGroups.mushroom;
  if (Math.hypot(x - CLOCK.x, z - CLOCK.z) < CLOCK.r + 72) return biomeGroups.clock;
  return propGroupAt(Math.floor(x / CHUNK_V), Math.floor(z / CHUNK_V)).obj;
}
const animators = [];
const mapTrees = [];
const rngWorld = mulberry32(20261221);

/* tree factory */
const treeMats = {
  trunk: toonTexMat(0x9a6a44, 'wood', 1), 
  trunkDark: toonTexMat(0x805838, 'bark', 1),
  leafA: toonMat(0x4eb967), leafB: toonMat(0x3fa870), leafC: toonMat(0x6ccd6c),
  pineA: toonMat(0x35a883), pineB: toonMat(0x2b917a),
  blossomA: toonMat(0xff9ec4), blossomB: toonMat(0xff7db0), blossomC: toonMat(0xffbcd6)
};
const treeGeoCache = {};
function mergeColored(list) {
  const geos = list.map(it => {
    const g = it.geo.index ? it.geo.toNonIndexed() : it.geo.clone();
    if (it.m) g.applyMatrix4(it.m);
    g.userData._col = new THREE.Color(it.color);
    return g;
  });
  let total = 0;
  geos.forEach(g => total += g.attributes.position.count);
  const pos = new Float32Array(total * 3), norm = new Float32Array(total * 3), uv = new Float32Array(total * 2), col = new Float32Array(total * 3);
  let o = 0;
  geos.forEach(g => {
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, c = g.userData._col;
    pos.set(p.array, o * 3);
    if (n) norm.set(n.array, o * 3);
    if (u) uv.set(u.array, o * 2);
    for (let k = 0; k < p.count; k++) { col[(o + k) * 3] = c.r; col[(o + k) * 3 + 1] = c.g; col[(o + k) * 3 + 2] = c.b; }
    o += p.count;
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}
/* ------- wind sway shader helper ------- */
const uWind = { value: 0 };
function applyWind(mat, amp) {
  mat.onBeforeCompile = function (shader) {
    shader.uniforms.uWind = uWind;
    shader.vertexShader = 'uniform float uWind;\n' + shader.vertexShader.replace('#include <begin_vertex>', [
      '#include <begin_vertex>',
      '#ifdef USE_INSTANCING',
      '  vec4 wPos = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);',
      '  float sw = sin(uWind * 2.1 + wPos.x * 0.55 + wPos.z * 0.4) * 0.62 + sin(uWind * 3.4 + wPos.x * 1.35 + wPos.z * 0.7) * 0.28;',
      '  float hh = max(transformed.y, 0.0);',
      '  transformed.x += sw * ' + amp.toFixed(3) + ' * hh;',
      '  transformed.z += sw * ' + (amp * 0.5).toFixed(3) + ' * hh;',
      '#endif'
    ].join('\n'));
  };
}

/* ------- open-world flora & props: chunk-instanced (InstancedMesh per 40u chunk) ------- */
const propGroups = [];
const propGroupByKey = new Map();
const CULL_DIST = 172;
function propGroupAt(gx, gz) {
  const k = gx * 8192 + gz + 4096;
  let g = propGroupByKey.get(k);
  if (!g) {
    g = { gx: gx, gz: gz, x: gx * CHUNK_V + CHUNK_V / 2, z: gz * CHUNK_V + CHUNK_V / 2, obj: new THREE.Group() };
    g.obj.visible = false;
    scene.add(g.obj);
    propGroupByKey.set(k, g);
    propGroups.push(g);
  }
  return g;
}
const CHUNK_V = 40;

/* wind sway for merged tree geometry: only the canopy (y > 1.2) sways */
function applyTreeWind(mat, amp) {
  mat.onBeforeCompile = function (shader) {
    shader.uniforms.uWind = uWind;
    shader.vertexShader = 'uniform float uWind;\n' + shader.vertexShader.replace('#include <begin_vertex>', [
      '#include <begin_vertex>',
      '#ifdef USE_INSTANCING',
      '  vec4 wPos = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);',
      '  float sw = sin(uWind * 1.9 + wPos.x * 0.35 + wPos.z * 0.27) * 0.65 + sin(uWind * 3.1 + wPos.x * 0.9 + wPos.z * 0.6) * 0.3;',
      '  float hh = max(transformed.y - 1.2, 0.0);',
      '  transformed.x += sw * ' + amp.toFixed(3) + ' * hh;',
      '  transformed.z += sw * ' + (amp * 0.5).toFixed(3) + ' * hh;',
      '#endif'
    ].join('\n'));
  };
}

/* merged tree geometry (trunk + canopy, vertex colours) per species */
const TREE_GEO = {};
function treeGeoOf(type) {
  if (TREE_GEO[type]) return TREE_GEO[type];
  const list = [];
  const trunkCol = type === 'frostpine' ? 0x5d6f86 : type === 'charred' ? 0x241d20 : type === 'gold' ? 0x8a6a3a : type === 'pine' ? 0x6e452c : type === 'palm' ? 0x9a7748 : 0x835537;
  const trunkH = type === 'charred' ? 2.1 : type === 'palm' ? 3.4 : 1.9;
  list.push({ geo: new THREE.CylinderGeometry(0.18, 0.34, trunkH, 6), m: Mx(0, trunkH / 2, 0), color: trunkCol });
  if (type === 'pine' || type === 'frostpine') {
    const cols = type === 'frostpine' ? [0x3f87a8, 0x2f6f94, 0xdff3ff] : [0x35a883, 0x2b917a, 0x35a883];
    const sizes = [[1.15, 1.5, 2.2, 0.0], [0.86, 1.3, 3.05, 0.5], [0.6, 1.1, 3.85, 1.0]];
    sizes.forEach(function (s, i) { list.push({ geo: new THREE.ConeGeometry(s[0], s[1], 7), m: Mx(0, s[2], 0, 0, s[3], 0), color: cols[i] }); });
    if (type === 'frostpine') { list.push({ geo: new THREE.ConeGeometry(0.99, 0.4, 7), m: Mx(0, 2.42, 0), color: 0xf3fbff }); list.push({ geo: new THREE.ConeGeometry(0.7, 0.34, 7), m: Mx(0, 3.27, 0, 0, 0.5, 0), color: 0xf3fbff }); }
  } else if (type === 'palm') {
    /* desert palm: arched fronds radiating from the trunk top */
    const frond = new THREE.ConeGeometry(0.34, 2.2, 5); frond.translate(0, 1.1, 0);
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * TAU;
      const fm = new THREE.Matrix4().multiplyMatrices(Mx(0.3, 3.35, 0, 0, a, 0), Mx(0, 0, 0, 0, 0, 1.22));
      list.push({ geo: frond, m: fm, color: k % 2 ? 0x46b872 : 0x59c986 });
    }
    list.push({ geo: new THREE.SphereGeometry(0.24, 8, 6), m: Mx(0.3, 3.4, 0), color: 0x7a5a32 });
  } else if (type === 'charred') {
    /* leafless burnt tree: jagged bare branches with a faint ember crown */
    list.push({ geo: new THREE.ConeGeometry(0.16, 1.0, 5), m: Mx(0.34, 2.5, 0.05, 0, 0, -0.62), color: 0x241d20 });
    list.push({ geo: new THREE.ConeGeometry(0.14, 0.9, 5), m: Mx(-0.3, 2.55, -0.05, 0.2, 0, 0.66), color: 0x2a2124 });
    list.push({ geo: new THREE.ConeGeometry(0.1, 0.7, 5), m: Mx(0.05, 2.9, 0.16, 0.55, 0, 0.12), color: 0x241d20 });
    list.push({ geo: new THREE.OctahedronGeometry(0.3, 0), m: Mx(0.34, 3.05, 0.05, 0, 0.4, 0, 0.7, 1.4, 0.7), color: 0xff6a24 });
  } else {
    const cols = type === 'blossom' ? [0xff9ec4, 0xff7db0, 0xffbcd6] : type === 'gold' ? [0xffd56a, 0xf5b83c, 0xffe9a8] : [0x4eb967, 0x3fa870, 0x6ccd6c];
    const parts = [[0, 2.75, 0, 1.2, 0], [0.68, 2.3, 0.2, 0.9, 1], [-0.62, 2.45, -0.15, 0.92, 2], [0.05, 3.55, -0.1, 0.86, 1], [0.1, 2.4, 0.62, 0.78, 2]];
    parts.forEach(function (p) { list.push({ geo: new THREE.IcosahedronGeometry(p[3], 1), m: Mx(p[0], p[1], p[2]), color: cols[p[4] % cols.length] }); });
  }
  const geo = mergeColored(list);
  TREE_GEO[type] = geo;
  return geo;
}

const propTreeMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: GRAD });
applyTreeWind(propTreeMat, 0.05);
const propFlatMat = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: GRAD });
const propGlowMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
const PROP_DEFS = {};
function defineProp(id, geo, mat, opts) { PROP_DEFS[id] = Object.assign({ geo: geo, mat: mat, shadow: true }, opts || {}); }
['round', 'pine', 'blossom', 'frostpine', 'charred', 'gold', 'palm'].forEach(function (t) { PROP_DEFS['tree_' + t] = { geo: treeGeoOf(t), mat: propTreeMat, shadow: true, colorTint: true }; });
defineProp('rock', new THREE.DodecahedronGeometry(1, 0), propFlatMat);
defineProp('bush', mergeGeos([
  { geo: new THREE.IcosahedronGeometry(0.55, 1), m: Mx(0, 0.42, 0, 0, 0, 0, 1, 0.85, 1) },
  { geo: new THREE.IcosahedronGeometry(0.42, 1), m: Mx(0.46, 0.3, 0.15) },
  { geo: new THREE.IcosahedronGeometry(0.4, 1), m: Mx(-0.42, 0.28, -0.13) }
]), propFlatMat);
const grassGeo = new THREE.ConeGeometry(0.075, 0.62, 4, 1); grassGeo.translate(0, 0.31, 0);
const grassMat = toonMat(0xffffff); applyWind(grassMat, 0.3);
defineProp('grass', grassGeo, grassMat, { shadow: false });
const flowerGeo = mergeGeos([{ geo: new THREE.CylinderGeometry(0.016, 0.024, 0.34, 4), m: Mx(0, 0.17, 0) }, { geo: new THREE.IcosahedronGeometry(0.09, 0), m: Mx(0, 0.38, 0) }]);
const flowerMat = toonMat(0xffffff); applyWind(flowerMat, 0.26);
defineProp('flower', flowerGeo, flowerMat, { shadow: false });
defineProp('ice', new THREE.OctahedronGeometry(1, 0), propFlatMat);
defineProp('obsidian', new THREE.ConeGeometry(0.55, 1, 5), propFlatMat);
defineProp('deadbush', mergeGeos([
  { geo: new THREE.ConeGeometry(0.1, 0.9, 4), m: Mx(0.2, 0.4, 0, 0, 0, -0.5) },
  { geo: new THREE.ConeGeometry(0.1, 0.8, 4), m: Mx(-0.2, 0.36, 0.05, 0, 0, 0.55) },
  { geo: new THREE.ConeGeometry(0.09, 0.7, 4), m: Mx(0.02, 0.32, 0.2, 0.5, 0, 0) }
]), propFlatMat, { shadow: false });
/* v5: glowing coral cluster, desert cactus, giant mushroom, ground shrooms, static brass gear */
defineProp('coral', mergeGeos([
  { geo: new THREE.ConeGeometry(0.17, 1.4, 5), m: Mx(0, 0.7, 0) },
  { geo: new THREE.ConeGeometry(0.13, 1.05, 5), m: Mx(0.32, 1.05, 0.06, 0, 0, -0.55) },
  { geo: new THREE.ConeGeometry(0.13, 1.0, 5), m: Mx(-0.3, 1.0, -0.05, 0.1, 0, 0.6) },
  { geo: new THREE.ConeGeometry(0.11, 0.85, 5), m: Mx(0.05, 1.25, 0.28, 0.5, 0, 0.1) },
  { geo: new THREE.SphereGeometry(0.22, 8, 6), m: Mx(0, 1.48, 0) }
]), propGlowMat, { shadow: false });
defineProp('cactus', mergeGeos([
  { geo: new THREE.CapsuleGeometry(0.28, 1.6, 4, 8), m: Mx(0, 1.1, 0) },
  { geo: new THREE.CapsuleGeometry(0.17, 0.62, 4, 8), m: Mx(0.56, 1.22, 0) },
  { geo: new THREE.CapsuleGeometry(0.15, 0.42, 4, 8), m: Mx(0.76, 1.34, 0) },
  { geo: new THREE.CapsuleGeometry(0.17, 0.55, 4, 8), m: Mx(-0.54, 1.0, 0) },
  { geo: new THREE.CapsuleGeometry(0.15, 0.4, 4, 8), m: Mx(-0.72, 1.14, 0) }
]), propFlatMat);
const propGlowVC = new THREE.MeshBasicMaterial({ vertexColors: true });
applyTreeWind(propGlowVC, 0.04);
const mushGeo = mergeColored([
  { geo: new THREE.CylinderGeometry(0.36, 0.6, 3.0, 8), m: Mx(0, 1.5, 0), color: 0x7a7694 },
  { geo: new THREE.SphereGeometry(1.45, 14, 9), m: Mx(0, 3.15, 0, 0, 0, 0, 1, 0.5, 1), color: 0xffffff },
  { geo: new THREE.ConeGeometry(1.42, 0.9, 14), m: Mx(0, 3.72, 0), color: 0xffffff }
]);
PROP_DEFS['mush'] = { geo: mushGeo, mat: propGlowVC, shadow: true, colorTint: true };
const shroomGeo = mergeColored([
  { geo: new THREE.CylinderGeometry(0.12, 0.18, 0.7, 6), m: Mx(0, 0.35, 0), color: 0x7a7694 },
  { geo: new THREE.SphereGeometry(0.42, 10, 7), m: Mx(0, 0.74, 0, 0, 0, 0, 1, 0.5, 1), color: 0xffffff },
  { geo: new THREE.CylinderGeometry(0.12, 0.18, 0.5, 6), m: Mx(0.42, 0.25, 0.1), color: 0x7a7694 },
  { geo: new THREE.SphereGeometry(0.3, 9, 6), m: Mx(0.42, 0.52, 0.1, 0, 0, 0, 1, 0.5, 1), color: 0xffffff },
  { geo: new THREE.CylinderGeometry(0.1, 0.15, 0.42, 6), m: Mx(-0.34, 0.21, -0.14), color: 0x7a7694 },
  { geo: new THREE.SphereGeometry(0.26, 9, 6), m: Mx(-0.34, 0.44, -0.14, 0, 0, 0, 1, 0.5, 1), color: 0xffffff }
]);
PROP_DEFS['shroom'] = { geo: shroomGeo, mat: propGlowVC, shadow: true, colorTint: true };
(function () {
  const parts = [{ geo: new THREE.CylinderGeometry(0.72, 0.72, 0.3, 14), m: Mx(0, 0, 0, Math.PI / 2, 0, 0) }];
  parts.push({ geo: new THREE.CylinderGeometry(0.24, 0.24, 0.42, 10), m: Mx(0, 0, 0, Math.PI / 2, 0, 0) });
  for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; parts.push({ geo: new THREE.BoxGeometry(0.24, 0.2, 0.3), m: Mx(Math.cos(a) * 0.8, Math.sin(a) * 0.8, 0, 0, 0, a + Math.PI / 2) }); }
  for (let k = 0; k < 4; k++) { const a = k / 4 * TAU; parts.push({ geo: new THREE.BoxGeometry(0.5, 0.1, 0.22), m: Mx(Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0, 0, 0, a) }); }
  defineProp('gearS', mergeGeos(parts), propFlatMat, { shadow: true });
  defineProp('kelp', mergeGeos([
    { geo: new THREE.ConeGeometry(0.15, 2.4, 4), m: Mx(0, 1.2, 0, 0, 0, 0.12, 1, 1, 0.35) },
    { geo: new THREE.ConeGeometry(0.13, 1.9, 4), m: Mx(0.34, 0.95, 0.06, 0, 0, -0.25, 1, 1, 0.35) },
    { geo: new THREE.ConeGeometry(0.12, 1.7, 4), m: Mx(-0.3, 0.85, -0.05, 0, 0, 0.3, 1, 1, 0.35) }
  ]), propFlatMat, { shadow: false });
})();

const instBuckets = new Map();
const _instCol = new THREE.Color();
function queueInst(id, x, y, z, ry, sx, sy, sz, colorHex, rx, rz) {
  const gx = Math.floor(x / CHUNK_V), gz = Math.floor(z / CHUNK_V);
  const k = gx + ':' + gz + ':' + id;
  let b = instBuckets.get(k);
  if (!b) { b = { id: id, gx: gx, gz: gz, items: [] }; instBuckets.set(k, b); }
  b.items.push([x, y, z, ry || 0, sx === undefined ? 1 : sx, sy === undefined ? sx === undefined ? 1 : sx : sy, sz === undefined ? (sx === undefined ? 1 : sx) : sz, colorHex === undefined ? 0xffffff : colorHex, rx || 0, rz || 0]);
}
function flushInstances() {
  const dummy = new THREE.Object3D();
  instBuckets.forEach(function (b) {
    const def = PROP_DEFS[b.id]; if (!def || !b.items.length) return;
    const grp = propGroupAt(b.gx, b.gz);
    const mesh = new THREE.InstancedMesh(def.geo, def.mat, b.items.length);
    mesh.frustumCulled = true;
    mesh.castShadow = !!def.shadow;
    mesh.receiveShadow = true;
    for (let i = 0; i < b.items.length; i++) {
      const it = b.items[i];
      dummy.position.set(it[0], it[1], it[2]);
      dummy.rotation.set(it[8], it[3], it[9]);
      dummy.scale.set(it[4], it[5], it[6]);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (def.mat === propTreeMat) { const t = it[7]; mesh.setColorAt(i, _instCol.setRGB(t, t, t)); }
      else mesh.setColorAt(i, _instCol.setHex(it[7]));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.matrixAutoUpdate = false;
    grp.obj.add(mesh);
  });
  instBuckets.clear();
}

/* points of interest that flora must keep clear of (warps, steles, springs, arenas) */
const FLORA_EXCLUDE = [
  [VILLAGE.x, VILLAGE.z, VILLAGE.r + 3], [VILLAGE.spawnX, VILLAGE.spawnZ, VILLAGE.plazaR + 2],
  [RUINS.x, RUINS.z, 12], [ARENA.x, ARENA.z, 13], [SPAWN.x, SPAWN.z, 5], [RAVINE.x, RAVINE.z, RAVINE.r + 3], [CITADEL.x, CITADEL.z, CITADEL.r + 3],
  [FROST.x, FROST.z, 26], [VOLCANO.x, VOLCANO.z, 27], [SKY.x, SKY.z, 22],
  [3.4, 12.4, 5], [-52.5, 23.2, 5], [47.5, -48.0, 5], [5.5, -364.2, 6], [371.4, 154.4, 6], [-393.4, 170.4, 6],
  [-8.6, 11.0, 3], [-18.2, -3.0, 3], [-64.5, 37.0, 3], [55.5, -40.5, 3], [11.5, -354.2, 3], [-23.0, -390.2, 3], [363.4, 154.4, 3], [453.4, 182.4, 3], [-376.4, 168.4, 3],
  [-18.0, -374.2, 4], [367.4, 158.4, 4], [-377.4, 178.4, 4],
  [-18.0, -380.2, 4], [16.0, -434.2, 4], [-30.0, -446.2, 4], [461.4, 146.4, 4], [393.4, 210.4, 4], [477.4, 202.4, 4], [-461.4, 150.4, 4], [-381.4, 202.4, 4],
  /* v5: new biome POIs */
  [CORAL.x, CORAL.z, 21], [DESERT.x, DESERT.z, 21], [MUSH.x, MUSH.z, 21], [CLOCK.x, CLOCK.z, 22],
  [-238.0, 508.2, 6], [238.0, 508.2, 6], [-508.2, -238.0, 6], [508.2, -238.0, 6],
  [-226.0, 514.2, 3], [226.0, 514.2, 3], [-513.2, -227.0, 3], [503.2, -227.0, 3],
  [-286.0, 545.2, 4], [286.0, 545.2, 4], [-578.2, -244.0, 4], [578.2, -244.0, 4],
  [-271.0, 582.2, 4], [-297.0, 559.2, 4], [271.0, 582.2, 4], [297.0, 559.2, 4],
  [-568.2, -287.0, 4], [-593.2, -271.0, 4], [568.2, -287.0, 4], [593.2, -271.0, 4],
  [-226.3, 483.9, 4], [226.3, 483.9, 4], [-483.9, -226.3, 4], [483.9, -226.3, 4],
  [209.0, 561.2, 13], [293.0, 523.2, 10], [309.0, 595.2, 9], [OASIS.x, OASIS.z, 14], [581.0, -271.6, 8],
  [-583.9, -281.4, 7], [569.5, -236.5, 4], [547.0, -285.5, 4], [583.1, -259.4, 4],
  [MUSH_POND.x, MUSH_POND.z, 14], [MUSH_POND.x + 12.2, MUSH_POND.z + 8.6, 4.5], [MUSH_POND.x + 17.0, MUSH_POND.z + 5.0, 4.5],
  [545.2, -274.0, 5], [LEDGE_PLATFORMS[0].x, LEDGE_PLATFORMS[0].z, 6], [LEDGE_PLATFORMS[1].x, LEDGE_PLATFORMS[1].z, 6]
];
function floraBlocked(x, z, pad) {
  for (let i = 0; i < FLORA_EXCLUDE.length; i++) {
    const e = FLORA_EXCLUDE[i];
    if (Math.hypot(x - e[0], z - e[1]) < e[2] + (pad || 0)) return true;
  }
  return false;
}

(function placeWorldFlora() {
  const rng = mulberry32(20261222);
  /* ---- central island trees (62, same look as v3) ---- */
  const islandSpots = [];
  for (let i = 0; i < 1700 && islandSpots.length < 62; i++) {
    const a = rngWorld() * TAU;
    const rr = 12.5 + Math.sqrt(rngWorld()) * (ISLAND.R - 14.5);
    const x = Math.cos(a) * rr + ISLAND.cx, z = Math.sin(a) * rr + ISLAND.cz;
    if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < 4.5) continue;
    if (Math.hypot(x - RUINS.x, z - RUINS.z) < RUINS.r + 3.6) continue;
    if (Math.hypot(x - ARENA.x, z - ARENA.z) < ARENA.r + 3.8) continue;
    if (Math.hypot(x - RAVINE.x, z - RAVINE.z) < RAVINE.r + 3.2) continue;
    if (Math.hypot(x - CITADEL.x, z - CITADEL.z) < CITADEL.r + 3.6) continue;
    if (pathDist(x, z) < 2.9) continue;
    if (corridorDist(x, z) < 3.2) continue;
    if (groundH(x, z) < -0.35) continue;
    let ok = true;
    for (let k = 0; k < islandSpots.length; k++) { if (Math.hypot(x - islandSpots[k][0], z - islandSpots[k][1]) < 3.4) { ok = false; break; } }
    if (!ok) continue;
    islandSpots.push([x, z]);
  }
  islandSpots.forEach(function (s) {
    const x = s[0], z = s[1];
    const rv = rngWorld();
    const type = rv < 0.4 ? 'round' : rv < 0.72 ? 'pine' : 'blossom';
    const sc = 0.85 + rngWorld() * 0.5;
    queueInst('tree_' + type, x, floorY(x, z) - 0.05, z, rngWorld() * TAU, sc, sc, sc, 0.9 + rngWorld() * 0.1);
    addCollider(x, z, 0.55 * sc);
    mapTrees.push([x, z, type === 'blossom' ? 1 : 0]);
  });

  /* ---- outer continent trees ---- */
  const outerTreeMax = LITE ? 520 : isTouch ? 800 : 1180;
  let placed = 0, guard = 0;
  while (placed < outerTreeMax && guard < 42000) {
    guard++;
    const a = rng() * TAU, rr = 108 + Math.sqrt(rng()) * (WORLD.R - 114);
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    const y = groundH(x, z);
    if (y < 0.6 || y > 20) continue;
    if (corridorDist(x, z) < 3.6) continue;
    if (floraBlocked(x, z, 1.5)) continue;
    const dF = Math.hypot(x - FROST.x, z - FROST.z), dV = Math.hypot(x - VOLCANO.x, z - VOLCANO.z), dS = Math.hypot(x - SKY.x, z - SKY.z);
    if (dV < VOLCANO.r + 16 && lavaDist(x, z) < 6.5) continue;
    /* v5: new themed biomes grow their own flora instead of generic trees */
    if (Math.hypot(x - CORAL.x, z - CORAL.z) < CORAL.r + 8) continue;
    if (Math.hypot(x - DESERT.x, z - DESERT.z) < DESERT.r + 8) continue;
    if (Math.hypot(x - MUSH.x, z - MUSH.z) < MUSH.r + 10) continue;
    if (Math.hypot(x - CLOCK.x, z - CLOCK.z) < CLOCK.r + 8) continue;
    let type, prob;
    if (dF < FROST.r + 16) { type = 'frostpine'; prob = dF < 44 ? 0.1 : 0.48; }
    else if (dV < VOLCANO.r + 16) { type = 'charred'; prob = 0.3; }
    else if (dS < SKY.r + 16) { type = rng() < 0.55 ? 'gold' : 'round'; prob = 0.5; }
    else { const t = rng(); type = t < 0.4 ? 'round' : t < 0.76 ? 'pine' : 'blossom'; prob = 0.62; }
    if (rng() > prob) continue;
    const sc = 0.9 + rng() * 0.8;
    queueInst('tree_' + type, x, y - 0.05, z, rng() * TAU, sc, sc, sc, 0.84 + rng() * 0.16);
    addCollider(x, z, 0.5 * sc);
    placed++;
  }

  /* ---- grass ---- */
  const grassMax = LITE ? 3600 : isTouch ? 8000 : 15000;
  let gp = 0; guard = 0;
  while (gp < grassMax && guard < grassMax * 9) {
    guard++;
    const a = rng() * TAU, rr = Math.sqrt(rng()) * (WORLD.R - 4);
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    const y = groundH(x, z);
    if (y < -0.15 || y > 19) continue;
    if (rr < 100) {
      if (pathDist(x, z) < 1.75) continue;
      if (Math.hypot(x - ARENA.x, z - ARENA.z) < 9.5) continue;
      if (Math.hypot(x - RUINS.x, z - RUINS.z) < RUINS.r + 0.6) continue;
      if (Math.hypot(x - RAVINE.x, z - RAVINE.z) < RAVINE.r - 1.5) continue;
      if (Math.hypot(x - CITADEL.x, z - CITADEL.z) < CITADEL.r + 0.4) continue;
      if (Math.abs(z - creekZ(x)) < 2.2) continue;
    } else {
      if (corridorDist(x, z) < 3.0) continue;
      if (floraBlocked(x, z, 0)) continue;
      const dV = Math.hypot(x - VOLCANO.x, z - VOLCANO.z), dF = Math.hypot(x - FROST.x, z - FROST.z);
      const dCo = Math.hypot(x - CORAL.x, z - CORAL.z), dDe = Math.hypot(x - DESERT.x, z - DESERT.z), dMu = Math.hypot(x - MUSH.x, z - MUSH.z), dCl = Math.hypot(x - CLOCK.x, z - CLOCK.z);
      if (dCo < CORAL.r + 4 || dCl < CLOCK.r + 4) continue;
      if (dDe < DESERT.r + 4 && rng() > 0.05) continue;
      if (dV < VOLCANO.r && lavaDist(x, z) < 5) continue;
      if (rng() > (dF < FROST.r ? 0.3 : dV < VOLCANO.r ? 0.12 : dMu < MUSH.r ? 0.5 : 0.8)) continue;
    }
    const sc = 0.75 + rng() * 0.9;
    let colHex;
    const dF = Math.hypot(x - FROST.x, z - FROST.z), dV = Math.hypot(x - VOLCANO.x, z - VOLCANO.z), dS = Math.hypot(x - SKY.x, z - SKY.z);
    const dDe = Math.hypot(x - DESERT.x, z - DESERT.z), dMu = Math.hypot(x - MUSH.x, z - MUSH.z);
    if (dF < FROST.r) { const t = rng(); colHex = t < 0.5 ? 0xbfe3f2 : t < 0.8 ? 0xe8f6ff : 0x8fc3dd; }
    else if (dV < VOLCANO.r) { colHex = rng() < 0.5 ? 0x5a3a3a : 0x7a4a38; }
    else if (dS < SKY.r) { const t = rng(); colHex = t < 0.5 ? 0x7fe0a4 : t < 0.8 ? 0xb6f0b0 : 0xe6dc8a; }
    else if (dDe < DESERT.r) { colHex = rng() < 0.5 ? 0xd8bd78 : 0xc4a45e; }
    else if (dMu < MUSH.r) { const t = rng(); colHex = t < 0.4 ? 0x5fe0c0 : t < 0.75 ? 0x9f8bff : 0x4fc8a8; }
    else { const t = rng(); colHex = t < 0.4 ? 0x50bd5f : t < 0.75 ? 0x8bd672 : 0x3fa860; }
    queueInst('grass', x, y, z, rng() * TAU, sc, sc * (0.8 + rng() * 0.5), sc, colHex, 0, (rng() - 0.5) * 0.25);
    gp++;
  }

  /* ---- flowers ---- */
  const flowerMax = LITE ? 500 : isTouch ? 1400 : 2300;
  let fp = 0; guard = 0;
  const palette = [0xff9ec4, 0xffe066, 0xfff7ef, 0x8fd3ff, 0xcfa8ff];
  const frostPal = [0xffffff, 0xbfe8ff, 0xd6f2ff, 0xa8d8ff];
  while (fp < flowerMax && guard < flowerMax * 12) {
    guard++;
    const a = rng() * TAU, rr = Math.sqrt(rng()) * (WORLD.R - 6);
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    const y = groundH(x, z);
    if (y < 0.0 || y > 15) continue;
    if (corridorDist(x, z) < 3.2) continue;
    if (floraBlocked(x, z, 0)) continue;
    const dV = Math.hypot(x - VOLCANO.x, z - VOLCANO.z), dF = Math.hypot(x - FROST.x, z - FROST.z);
    if (dV < VOLCANO.r) continue;
    const dCo = Math.hypot(x - CORAL.x, z - CORAL.z), dDe = Math.hypot(x - DESERT.x, z - DESERT.z), dMu = Math.hypot(x - MUSH.x, z - MUSH.z), dCl = Math.hypot(x - CLOCK.x, z - CLOCK.z);
    if (dCo < CORAL.r + 4 || dCl < CLOCK.r + 4) continue;
    if (dDe < DESERT.r + 4) continue;
    if (rr < 100) {
      if (pathDist(x, z) < 2.1) continue;
      if (Math.hypot(x - ARENA.x, z - ARENA.z) < 10) continue;
      if (Math.hypot(x - RUINS.x, z - RUINS.z) < RUINS.r + 1.2) continue;
      if (Math.hypot(x - RAVINE.x, z - RAVINE.z) < RAVINE.r - 1.0) continue;
      if (Math.hypot(x - CITADEL.x, z - CITADEL.z) < CITADEL.r + 0.8) continue;
    }
    const sc = 0.8 + rng() * 0.7;
    const mushPal = [0x7de8d0, 0xc59bff, 0x9f8bff, 0xff9ee8, 0x6fe8ff];
    const hex = dF < FROST.r ? frostPal[Math.floor(rng() * frostPal.length)] : dMu < MUSH.r ? mushPal[Math.floor(rng() * mushPal.length)] : palette[Math.floor(rng() * palette.length)];
    queueInst('flower', x, y, z, rng() * TAU, sc, sc, sc, hex, 0, (rng() - 0.5) * 0.2);
    fp++;
  }

  /* ---- outer rocks, bushes, biome-specific spires ---- */
  const outerRocks = LITE ? 90 : 230;
  let rp = 0; guard = 0;
  while (rp < outerRocks && guard < 6000) {
    guard++;
    const a = rng() * TAU, rr = 108 + Math.sqrt(rng()) * (WORLD.R - 114);
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    const y = groundH(x, z);
    if (y < 0.4 || y > 22) continue;
    if (corridorDist(x, z) < 4.2 || floraBlocked(x, z, 2)) continue;
    const dV = Math.hypot(x - VOLCANO.x, z - VOLCANO.z), dF = Math.hypot(x - FROST.x, z - FROST.z), dS = Math.hypot(x - SKY.x, z - SKY.z);
    if (Math.hypot(x - CORAL.x, z - CORAL.z) < CORAL.r + 6 || Math.hypot(x - DESERT.x, z - DESERT.z) < DESERT.r + 6 || Math.hypot(x - MUSH.x, z - MUSH.z) < MUSH.r + 6 || Math.hypot(x - CLOCK.x, z - CLOCK.z) < CLOCK.r + 6) continue;
    if (dV < VOLCANO.r && lavaDist(x, z) < 5.5) continue;
    const sc = 0.7 + rng() * 1.5;
    let hex = 0x9daac6; if (dF < FROST.r) hex = rng() < 0.5 ? 0xbcd6ea : 0x8aa6c4; else if (dV < VOLCANO.r) hex = rng() < 0.5 ? 0x3a313c : 0x554455; else if (dS < SKY.r) hex = rng() < 0.5 ? 0xd6ddf0 : 0xa9b6d6;
    queueInst('rock', x, y + sc * 0.34, z, rng() * TAU, sc, sc * (0.7 + rng() * 0.3), sc * (0.85 + rng() * 0.25), hex, rng() * 0.5, rng() * 0.5);
    addCollider(x, z, sc * 1.04);
    rp++;
  }
  const outerBush = LITE ? 80 : 210;
  let bp = 0; guard = 0;
  while (bp < outerBush && guard < 6000) {
    guard++;
    const a = rng() * TAU, rr = 108 + Math.sqrt(rng()) * (WORLD.R - 114);
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    const y = groundH(x, z);
    if (y < 0.5 || y > 18) continue;
    if (corridorDist(x, z) < 3.4 || floraBlocked(x, z, 1.5)) continue;
    const dV = Math.hypot(x - VOLCANO.x, z - VOLCANO.z), dF = Math.hypot(x - FROST.x, z - FROST.z), dS = Math.hypot(x - SKY.x, z - SKY.z);
    if (Math.hypot(x - CORAL.x, z - CORAL.z) < CORAL.r + 6 || Math.hypot(x - DESERT.x, z - DESERT.z) < DESERT.r + 6 || Math.hypot(x - MUSH.x, z - MUSH.z) < MUSH.r + 6 || Math.hypot(x - CLOCK.x, z - CLOCK.z) < CLOCK.r + 6) continue;
    if (dV < VOLCANO.r) {
      if (lavaDist(x, z) < 5) continue;
      if (rng() < 0.6) { const sc = 0.8 + rng() * 0.9; queueInst('deadbush', x, y, z, rng() * TAU, sc, sc, sc, rng() < 0.5 ? 0x3a2f33 : 0x4a3438); bp++; }
      continue;
    }
    const sc = 0.8 + rng() * 0.7;
    const hex = dF < FROST.r ? 0x9fc4dd : dS < SKY.r ? (rng() < 0.5 ? 0x58c98a : 0x7fd98f) : (rng() < 0.5 ? 0x4dba66 : 0x40a363);
    queueInst('bush', x, y, z, rng() * TAU, sc, sc, sc, hex);
    bp++;
  }
  /* frost: glacier ice spires */
  const iceMax = LITE ? 26 : 64;
  let ip = 0; guard = 0;
  while (ip < iceMax && guard < 3000) {
    guard++;
    const a = rng() * TAU, rr = 30 + Math.sqrt(rng()) * (FROST.r - 24);
    const x = FROST.x + Math.cos(a) * rr, z = FROST.z + Math.sin(a) * rr;
    const d = Math.hypot(x - FROST.x, z - FROST.z);
    if (d < 24 || corridorDist(x, z) < 5 || floraBlocked(x, z, 1)) continue;
    const y = groundH(x, z);
    if (y < 2.0) continue;
    const h = 3.2 + rng() * 5.2, w = 0.8 + rng() * 1.1;
    const hex = rng() < 0.5 ? 0x9fe0ff : rng() < 0.5 ? 0xc9ecff : 0x7fcdf2;
    queueInst('ice', x, y + h * 0.42, z, rng() * TAU, w, h, w, hex, (rng() - 0.5) * 0.28, (rng() - 0.5) * 0.28);
    addCollider(x, z, w * 0.85);
    ip++;
  }
  /* volcano: obsidian spikes */
  const obsMax = LITE ? 40 : 95;
  let op = 0; guard = 0;
  while (op < obsMax && guard < 4000) {
    guard++;
    const a = rng() * TAU, rr = 26 + Math.sqrt(rng()) * (VOLCANO.r - 20);
    const x = VOLCANO.x + Math.cos(a) * rr, z = VOLCANO.z + Math.sin(a) * rr;
    if (corridorDist(x, z) < 5 || floraBlocked(x, z, 1)) continue;
    if (lavaDist(x, z) < 5.0) continue;
    const y = groundH(x, z);
    if (y < 2.2) continue;
    const h = 2.8 + rng() * 5.8, w = 0.7 + rng() * 1.0;
    const hex = rng() < 0.5 ? 0x1d1824 : rng() < 0.5 ? 0x2a2233 : 0x3a2630;
    queueInst('obsidian', x, y + h * 0.42, z, rng() * TAU, w, h, w, hex, (rng() - 0.5) * 0.35, (rng() - 0.5) * 0.35);
    addCollider(x, z, w * 0.85);
    op++;
  }
  /* v5: 심연 산호 해구 — glowing emerald/teal corals, sea plants & reef rocks */
  const coralPal = [0x3fffd8, 0x5fe8ff, 0x9fffcf, 0xff8fd8, 0x7fb8ff, 0xb7ffe0, 0x5fd0ff];
  const coralMax = LITE ? 95 : 260;
  let cp1 = 0; guard = 0;
  while (cp1 < coralMax && guard < 6000) {
    guard++;
    const a = rng() * TAU, rr = 17 + Math.sqrt(rng()) * (CORAL.r - 22);
    const x = CORAL.x + Math.cos(a) * rr, z = CORAL.z + Math.sin(a) * rr;
    if (corridorDist(x, z) < 4.6 || floraBlocked(x, z, 1)) continue;
    const y = groundH(x, z);
    if (y < 0.4) continue;
    const sc = 0.75 + rng() * 1.5;
    queueInst('coral', x, y, z, rng() * TAU, sc, sc * (0.85 + rng() * 0.6), sc, coralPal[Math.floor(rng() * coralPal.length)], (rng() - 0.5) * 0.3, (rng() - 0.5) * 0.3);
    if (sc > 1.25) addCollider(x, z, 0.3 * sc);
    cp1++;
  }
  /* v5: kelp & seaweed colonies */
  const kelpMax = LITE ? 52 : 150;
  let kp1 = 0; guard = 0;
  while (kp1 < kelpMax && guard < 6000) {
    guard++;
    const a = rng() * TAU, rr = 17 + Math.sqrt(rng()) * (CORAL.r - 20);
    const x = CORAL.x + Math.cos(a) * rr, z = CORAL.z + Math.sin(a) * rr;
    if (corridorDist(x, z) < 4.4 || floraBlocked(x, z, 1)) continue;
    const y = groundH(x, z);
    if (y < 0.4) continue;
    const sc = 0.7 + rng() * 0.9;
    const kpal = [0x3fcf9a, 0x49b8d8, 0x58d6b0, 0x9fe86a, 0x7fe0c0];
    queueInst('kelp', x, y, z, rng() * TAU, sc, sc * (0.8 + rng() * 0.6), sc, kpal[Math.floor(rng() * kpal.length)]);
    kp1++;
  }
  const cRockMax = LITE ? 18 : 46;
  let crp = 0; guard = 0;
  while (crp < cRockMax && guard < 3000) {
    guard++;
    const a = rng() * TAU, rr = 18 + Math.sqrt(rng()) * (CORAL.r - 20);
    const x = CORAL.x + Math.cos(a) * rr, z = CORAL.z + Math.sin(a) * rr;
    if (corridorDist(x, z) < 4.2 || floraBlocked(x, z, 2)) continue;
    const y = groundH(x, z);
    if (y < 0.4) continue;
    const sc = 0.7 + rng() * 1.5;
    const hex = rng() < 0.5 ? 0x2f8f96 : rng() < 0.5 ? 0x3fb0a8 : 0x5fc8c0;
    queueInst('rock', x, y + sc * 0.3, z, rng() * TAU, sc, sc * (0.7 + rng() * 0.3), sc * (0.85 + rng() * 0.2), hex, rng() * 0.5, rng() * 0.5);
    addCollider(x, z, sc * 1.04);
    crp++;
  }
  /* v5: 황금 사막 — cacti, desert scrub, palms around the oasis & sandstone rocks */
  const cactusMax = LITE ? 42 : 110;
  let ccp = 0; guard = 0;
  while (ccp < cactusMax && guard < 4000) {
    guard++;
    const a = rng() * TAU, rr = 20 + Math.sqrt(rng()) * (DESERT.r - 26);
    const x = DESERT.x + Math.cos(a) * rr, z = DESERT.z + Math.sin(a) * rr;
    if (corridorDist(x, z) < 4.6 || floraBlocked(x, z, 1.5)) continue;
    if (Math.hypot(x - OASIS.x, z - OASIS.z) < 15) continue;
    const y = groundH(x, z);
    if (y < 0.4) continue;
    const sc = 0.8 + rng() * 0.9;
    queueInst('cactus', x, y, z, rng() * TAU, sc, sc * (0.85 + rng() * 0.5), sc, rng() < 0.5 ? 0x4fa86a : 0x5fb87a);
    addCollider(x, z, 0.55 * sc);
    ccp++;
  }
  for (let k = 0; k < 18; k++) {
    const a = (k / 18) * TAU + 0.3;
    const rr = OASIS.r + 1.8 + (k % 4) * 1.5;
    const x = OASIS.x + Math.cos(a) * rr, z = OASIS.z + Math.sin(a) * rr;
    if (corridorDist(x, z) < 4) continue;
    const y = groundH(x, z);
    const sc = 1.0 + rng() * 0.45;
    queueInst('tree_palm', x, y - 0.05, z, rng() * TAU, sc, sc, sc, 0.86 + rng() * 0.14);
    addCollider(x, z, 0.45 * sc);
  }
  const dbMax = LITE ? 28 : 82;
  let dbp = 0; guard = 0;
  while (dbp < dbMax && guard < 3000) {
    guard++;
    const a = rng() * TAU, rr = 18 + Math.sqrt(rng()) * (DESERT.r - 22);
    const x = DESERT.x + Math.cos(a) * rr, z = DESERT.z + Math.sin(a) * rr;
    if (corridorDist(x, z) < 4 || floraBlocked(x, z, 1)) continue;
    const y = groundH(x, z);
    if (y < 0.4) continue;
    const sc = 0.8 + rng() * 0.8;
    queueInst('deadbush', x, y, z, rng() * TAU, sc, sc, sc, rng() < 0.5 ? 0x9a7b4a : 0xb59058);
    dbp++;
  }
  const dRockMax = LITE ? 28 : 78;
  let drp = 0; guard = 0;
  while (drp < dRockMax && guard < 3000) {
    guard++;
    const a = rng() * TAU, rr = 18 + Math.sqrt(rng()) * (DESERT.r - 20);
    const x = DESERT.x + Math.cos(a) * rr, z = DESERT.z + Math.sin(a) * rr;
    if (corridorDist(x, z) < 4.2 || floraBlocked(x, z, 2)) continue;
    if (Math.hypot(x - OASIS.x, z - OASIS.z) < 12) continue;
    const y = groundH(x, z);
    if (y < 0.4) continue;
    const sc = 0.7 + rng() * 1.7;
    const hex = rng() < 0.5 ? 0xd9b97a : rng() < 0.5 ? 0xc49a5e : 0xe8cf9a;
    queueInst('rock', x, y + sc * 0.3, z, rng() * TAU, sc, sc * (0.7 + rng() * 0.3), sc * (0.85 + rng() * 0.2), hex, rng() * 0.5, rng() * 0.5);
    addCollider(x, z, sc * 1.04);
    drp++;
  }
  /* v5: 형광 버섯 환상숲 — giant glowing mushrooms + ground shroom clusters */
  const mushPal2 = [0x9f6bff, 0x6fe8ff, 0xff7be8, 0x5fe0c0, 0xb38bff, 0x7fb0ff];
  const mushMax = LITE ? 66 : 172;
  let mp1 = 0; guard = 0;
  while (mp1 < mushMax && guard < 8000) {
    guard++;
    const a = rng() * TAU, rr = 21 + Math.sqrt(rng()) * (MUSH.r - 27);
    const x = MUSH.x + Math.cos(a) * rr, z = MUSH.z + Math.sin(a) * rr;
    if (corridorDist(x, z) < 5 || floraBlocked(x, z, 2)) continue;
    if (Math.hypot(x - MUSH.x, z - MUSH.z) < 27) continue;
    const y = groundH(x, z);
    if (y < 0.6) continue;
    const sc = 1.05 + rng() * 1.75;
    queueInst('mush', x, y - 0.1, z, rng() * TAU, sc, sc * (0.9 + rng() * 0.35), sc, mushPal2[Math.floor(rng() * mushPal2.length)]);
    addCollider(x, z, 0.5 * sc);
    mp1++;
  }
  const shroomMax = LITE ? 115 : 330;
  let sp1 = 0; guard = 0;
  while (sp1 < shroomMax && guard < 8000) {
    guard++;
    const a = rng() * TAU, rr = 17 + Math.sqrt(rng()) * (MUSH.r - 20);
    const x = MUSH.x + Math.cos(a) * rr, z = MUSH.z + Math.sin(a) * rr;
    if (corridorDist(x, z) < 4.2 || floraBlocked(x, z, 1)) continue;
    const y = groundH(x, z);
    if (y < 0.5) continue;
    const sc = 0.75 + rng() * 1.25;
    queueInst('shroom', x, y, z, rng() * TAU, sc, sc, sc, mushPal2[Math.floor(rng() * mushPal2.length)]);
    sp1++;
  }
  /* v5: 고대 시계탑 유적 — brass rubble and static cog wheels */
  const brassPal = [0xd9a84a, 0xb8863a, 0x8a6a2e, 0xc09a4a];
  const gearSMax = LITE ? 24 : 60;
  let gsp = 0; guard = 0;
  while (gsp < gearSMax && guard < 3000) {
    guard++;
    const a = rng() * TAU, rr = 19 + Math.sqrt(rng()) * (CLOCK.r - 24);
    const x = CLOCK.x + Math.cos(a) * rr, z = CLOCK.z + Math.sin(a) * rr;
    if (corridorDist(x, z) < 4.6 || floraBlocked(x, z, 2)) continue;
    const y = groundH(x, z);
    if (y < 0.6) continue;
    const sc = 0.7 + rng() * 1.1;
    const standing = rng() < 0.55;
    const ry = rng() * TAU;
    if (standing) {
      queueInst('gearS', x, y + sc * 0.95, z, ry, sc, sc, sc, brassPal[Math.floor(rng() * brassPal.length)], (rng() - 0.5) * 0.24);
      addCollider(x, z, sc * 0.95);
    } else {
      queueInst('gearS', x, y + 0.16 * sc, z, ry, sc * 1.1, sc * 1.1, sc, brassPal[Math.floor(rng() * brassPal.length)], -Math.PI / 2, 0);
    }
    gsp++;
  }
  const kRockMax = LITE ? 26 : 70;
  let krp = 0; guard = 0;
  while (krp < kRockMax && guard < 3000) {
    guard++;
    const a = rng() * TAU, rr = 18 + Math.sqrt(rng()) * (CLOCK.r - 20);
    const x = CLOCK.x + Math.cos(a) * rr, z = CLOCK.z + Math.sin(a) * rr;
    if (corridorDist(x, z) < 4.2 || floraBlocked(x, z, 2)) continue;
    const y = groundH(x, z);
    if (y < 0.4) continue;
    const sc = 0.7 + rng() * 1.5;
    const hex = rng() < 0.5 ? 0xb08a4a : rng() < 0.5 ? 0x8a7a5c : 0xc9a25e;
    queueInst('rock', x, y + sc * 0.3, z, rng() * TAU, sc, sc * (0.7 + rng() * 0.3), sc * (0.85 + rng() * 0.2), hex, rng() * 0.5, rng() * 0.5);
    addCollider(x, z, sc * 1.04);
    krp++;
  }
})();

flushInstances();

/* ------- rocks & bushes ------- */
(function placeRocks() {
  const mat = toonMat(0x9daac6), mat2 = toonMat(0x8a97b4);
  /* v13: [7.4,13.2] rock (blocked the new 남문 게이트 passage) → [10.8,16.4] (flanks the gate east) */
  const spots = [[-5.5, 12.3, 1.0], [10.8, 16.4, 0.85], [-18.5, 6.5, 1.3], [16.5, 3.5, 1.0], [-22.5, -1.5, 1.1], [20.5, -5.5, 1.2], [3.5, -1.0, 0.7], [-3.8, -13.5, 1.1], [19.8, -10.2, 0.9], [-19.5, -15.5, 1.2], [23.5, 10.5, 1.25], [-24.5, 12.5, 1.1], [8.5, 25.5, 1.0], [-14.5, 22.5, 0.9],
    [-44.5, 22.0, 1.2], [-38.0, 33.0, 1.15], [-64.0, 16.5, 1.3], [-70.5, 27.5, 1.25], [-50.0, 45.5, 1.2], [-41.5, 40.0, 1.0],
    [37.5, -34.5, 1.15], [45.0, -55.0, 1.2], [59.5, -35.0, 1.3], [64.5, -49.5, 1.2], [32.0, -49.0, 1.05], [54.0, -59.5, 1.1],
    [-26.0, -26.0, 1.2], [28.0, -24.0, 1.25], [44.0, 4.0, 1.1], [-44.0, -6.0, 1.15], [0.5, 44.0, 1.1], [-24.0, 48.0, 1.2], [26.0, 52.0, 1.15]];
  spots.forEach((s, i) => {
    const r = s[2];
    if (Math.hypot(s[0] - VILLAGE.spawnX, s[1] - VILLAGE.spawnZ) < 10.5) return;
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), i % 2 ? mat : mat2);
    const y = floorY(s[0], s[1]);
    m.position.set(s[0], y + r * 0.45, s[1]);
    m.scale.set(1, 0.72 + (i % 3) * 0.1, 0.9 + (i % 2) * 0.15);
    m.rotation.set(i * 0.7, i * 1.9, i * 0.4);
    m.castShadow = true; m.receiveShadow = true;
    staticRoot.add(m);
    addCollider(s[0], s[1], r * 1.02);   /* v13: was r*0.85 → the hero's shoulder sank into big boulders */
  });
  // bushes
  const bMat = toonMat(0x4dba66), bMat2 = toonMat(0x40a363);
  const bspots = [[-2.5, 12], [6.5, 11.8], [-10, 15.5], [12.5, 16], [-16, 12], [18.5, 13.5], [-4.5, 21.5], [6, 22.5], [-9.5, 2.5], [9.5, 2.0], [-20, -10.5], [15.5, -19],
    [-30, 30], [-44, 31], [-60, 20], [-66, 36], [-48, 43], [30, 28], [44, 30], [50, 24], [62, 44], [66, 32], [42, 44], [20, 44], [-18, 38], [16, 58], [-36, 44]];
  bspots.forEach((s, i) => {
    if (Math.hypot(s[0] - VILLAGE.spawnX, s[1] - VILLAGE.spawnZ) < 10.5) return;
    const g = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42 + (k === 0 ? 0.15 : 0), 1), k % 2 ? bMat : bMat2);
      m.position.set((k - 1) * 0.45, 0.3 + (k === 0 ? 0.12 : 0), (k === 1 ? 0.2 : -0.1));
      m.castShadow = true; g.add(m);
    }
    g.position.set(s[0], floorY(s[0], s[1]), s[1]);
    g.scale.setScalar(0.8 + (i % 3) * 0.18);
    staticRoot.add(g);
  });
})();

/* ------- bridge ------- */
(function buildBridge() {
  /* v13: side rails — the hero can no longer step sideways off the plank bridge (active above the creek only) */
  addBoxCollider(-1.16, BRIDGE_Z, 0.07, 3.75, 0, 0.0, 8);
  addBoxCollider(1.16, BRIDGE_Z, 0.07, 3.75, 0, 0.0, 8);
  const woodA = toonTexMat(0xd29a62, 'wood', 1), woodB = toonTexMat(0xc08650, 'wood', 1), woodDark = toonTexMat(0x96623a, 'wood', 1), ropeM = toonMat(0xead9b0);
  const N = 14, len = 7.6, half = 3.8;
  for (let i = 0; i < N; i++) {
    const z = BRIDGE_Z - half + (i + 0.5) * (len / N);
    const arch = 0.2 + 0.42 * Math.cos((z - BRIDGE_Z) / half * Math.PI / 2);
    const dy = -0.42 * (Math.PI / 2 / half) * Math.sin((z - BRIDGE_Z) / half * Math.PI / 2);
    const plank = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.1, len / N + 0.03), i % 2 ? woodA : woodB);
    plank.position.set((i % 2 ? 1 : -1) * 0.02, arch + 0.02, z);
    plank.rotation.x = -Math.atan(dy);
    plank.rotation.y = (i % 3 - 1) * 0.02;
    plank.castShadow = true; plank.receiveShadow = true;
    staticRoot.add(plank);
  }
  const postZ = [-3.75, -1.25, 1.25, 3.75];
  [-1, 1].forEach(side => {
    const tops = [];
    postZ.forEach(pz => {
      const z = BRIDGE_Z + pz;
      const arch = 0.2 + 0.42 * Math.cos(pz / half * Math.PI / 2);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 1.05, 6), woodDark);
      post.position.set(side * 1.08, arch + 0.52, z); post.castShadow = true; staticRoot.add(post);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), woodA);
      cap.position.set(side * 1.08, arch + 1.08, z); staticRoot.add(cap);
      tops.push(new THREE.Vector3(side * 1.08, arch + 0.95, z));
    });
    for (let i = 0; i < tops.length - 1; i++) {
      const p1 = tops[i], p2 = tops[i + 1];
      const mid = p1.clone().add(p2).multiplyScalar(0.5);
      const dir = p2.clone().sub(p1); const L = dir.length();
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, L, 5), ropeM);
      rope.position.copy(mid);
      rope.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      staticRoot.add(rope);
    }
  });
})();

/* ------- ruins ------- */
(function buildRuins() {
  const stone = toonMat(0xbac6e3), stoneDark = toonMat(0x8493bb), stoneWarm = toonMat(0xa6b5d9);
  // platforms
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(RUINS.r + 0.35, RUINS.r + 0.5, 0.5, 40), stoneDark);
  rim.position.set(RUINS.x, 0.34, RUINS.z); rim.receiveShadow = true; rim.castShadow = true; staticRoot.add(rim);
  const plat = new THREE.Mesh(new THREE.CylinderGeometry(RUINS.r, RUINS.r + 0.1, 0.42, 40), stoneWarm);
  plat.position.set(RUINS.x, 0.39, RUINS.z); plat.receiveShadow = true; plat.castShadow = true; staticRoot.add(plat);
  const mosaic = new THREE.Mesh(new THREE.RingGeometry(2.1, 3.1, 40), basicMat(0x8aa2cc));
  mosaic.rotation.x = -Math.PI / 2; mosaic.position.set(RUINS.x, 0.606, RUINS.z); staticRoot.add(mosaic);
  const mosaic2 = new THREE.Mesh(new THREE.RingGeometry(5.15, 5.6, 48), basicMat(0x9cb0d2));
  mosaic2.rotation.x = -Math.PI / 2; mosaic2.position.set(RUINS.x, 0.604, RUINS.z); staticRoot.add(mosaic2);

  // columns around ring 5.9 (skip entrance angle 0.785 = SE)
  const colGeo = new THREE.CylinderGeometry(0.44, 0.5, 1, 12);
  const capGeo = new THREE.BoxGeometry(1.12, 0.28, 1.12);
  const baseGeo = new THREE.BoxGeometry(1.16, 0.3, 1.16);
  function makeColumn(x, z, h, broken, tilt) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(baseGeo, stoneDark); base.position.y = 0.15; base.castShadow = true; base.receiveShadow = true; g.add(base);
    const shaft = new THREE.Mesh(colGeo, stone); shaft.scale.y = h; shaft.position.y = 0.3 + h / 2; shaft.castShadow = true; shaft.receiveShadow = true; g.add(shaft);
    if (broken) {
      const brk = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.3, 0.5, 8), stoneDark);
      brk.position.set(0.08, 0.3 + h + 0.15, 0.05); brk.rotation.z = 0.35; brk.castShadow = true; g.add(brk);
    } else {
      const cap = new THREE.Mesh(capGeo, stoneWarm); cap.position.y = 0.3 + h + 0.14; cap.castShadow = true; cap.receiveShadow = true; g.add(cap);
    }
    if (tilt) { shaft.rotation.z = tilt; shaft.position.x = -tilt * h * 0.4; }
    g.position.set(x, 0.6, z);
    return g;
  }
  const colHeights = [0, 3.4, 3.1, 1.5, 3.3, 1.3, 3.2, 2.9]; // index 0 skipped
  for (let i = 1; i <= 7; i++) {
    const a = 0.785 + i * 0.785;
    const x = RUINS.x + Math.cos(a) * 5.9, z = RUINS.z + Math.sin(a) * 5.9;
    const broken = (i === 3 || i === 5);
    const h = colHeights[i];
    const col = makeColumn(x, z, h, broken, (i % 2 ? 0.035 : -0.03));
    col.rotation.y = i * 0.6;
    staticRoot.add(col);
    addCollider(x, z, 0.84);        /* v8: stone base/cap 1.16×1.16 → half diagonal 0.82 */
  }
  // fallen column piece near SW
  const fallen = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 2.4, 12), stone);
  fallen.rotation.z = Math.PI / 2; fallen.rotation.y = 0.7;
  fallen.position.set(RUINS.x - 4.9, 0.6 + 0.42, RUINS.z + 3.6);
  fallen.castShadow = true; fallen.receiveShadow = true; staticRoot.add(fallen);
  addCollider(RUINS.x - 4.9, RUINS.z + 3.6, 0.7);

  // broken arch at north edge
  const archX = RUINS.x, archZ = RUINS.z - 6.9;
  [-1.5, 1.5].forEach(off => {
    const p = makeColumn(archX + off, archZ, 3.0, false, 0);
    staticRoot.add(p); addCollider(archX + off, archZ, 0.72);
  });
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.5, 1.1), stoneWarm);
  lintel.position.set(archX + 0.2, 0.6 + 3.0 + 0.6, archZ); lintel.rotation.z = 0.045; lintel.castShadow = true; lintel.receiveShadow = true;
  staticRoot.add(lintel);

  // central shrine pedestal + floating crystal
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.2, 0.55, 10), stoneDark);
  ped.position.set(RUINS.x, 0.6 + 0.27, RUINS.z); ped.castShadow = true; ped.receiveShadow = true; staticRoot.add(ped);
  const pedTop = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.95, 0.16, 10), stone);
  pedTop.position.set(RUINS.x, 0.6 + 0.62, RUINS.z); pedTop.castShadow = true; staticRoot.add(pedTop);
  addCollider(RUINS.x, RUINS.z, 1.22);   /* v8: pedestal base r 1.2 */

  const crystalMat = toonMat(0x9ff5ff, { emissive: 0x2fc9ff, emissiveIntensity: 1.25 });
  const bigCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), crystalMat);
  bigCrystal.scale.set(0.8, 1.8, 0.8); bigCrystal.position.set(RUINS.x, 2.55, RUINS.z); bigCrystal.castShadow = true;
  staticRoot.add(bigCrystal);
  const cGlow = glowSprite(0x6fe6ff, 4.6, 0.7); cGlow.position.set(RUINS.x, 2.55, RUINS.z); staticRoot.add(cGlow);
  const cLight = new THREE.PointLight(0x66e4ff, 0.9, 14, 2); cLight.position.set(RUINS.x, 2.7, RUINS.z); staticRoot.add(cLight);
  animators.push(function (t) {
    bigCrystal.position.y = 2.55 + Math.sin(t * 1.7) * 0.16;
    bigCrystal.rotation.y = t * 0.9;
    cGlow.position.y = bigCrystal.position.y;
    const p = 0.88 + Math.sin(t * 3.1) * 0.12;
    cGlow.scale.set(4.6 * p, 4.6 * p, 1);
    cLight.intensity = 0.8 + Math.sin(t * 3.1) * 0.12;
  });
})();

/* ------- arena (altar of starlight) ------- */
(function buildArena() {
  const baseMat = toonMat(0x99a8cf), topMat = toonMat(0xbfc9e3), dark = toonMat(0x7c8ab2);
  /* v7: base cap sits below the top disc (was coplanar at 0.25 → z-fight); top surface = 0.26 (physics floorY 0.26) */
  const base = new THREE.Mesh(new THREE.CylinderGeometry(ARENA.r + 0.35, ARENA.r + 0.6, 0.3, 56), baseMat);
  base.position.set(ARENA.x, 0.07, ARENA.z); base.receiveShadow = true; base.castShadow = true; staticRoot.add(base);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(ARENA.r, ARENA.r + 0.1, 0.30, 56), topMat);
  top.position.set(ARENA.x, 0.11, ARENA.z); top.receiveShadow = true; top.castShadow = true; staticRoot.add(top);
  // rune rings
  const runeMat1 = basicMat(0x9a66ff, { transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const ring1 = new THREE.Mesh(new THREE.RingGeometry(5.3, 5.85, 56), runeMat1);
  ring1.rotation.x = -Math.PI / 2; ring1.position.set(ARENA.x, 0.285, ARENA.z); staticRoot.add(ring1);
  const ring2 = new THREE.Mesh(new THREE.RingGeometry(2.0, 2.3, 40), runeMat1.clone());
  ring2.rotation.x = -Math.PI / 2; ring2.position.set(ARENA.x, 0.29, ARENA.z); staticRoot.add(ring2);
  const runeDots = [];
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * TAU + 0.39;
    const d = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), toonMat(0xe6d6ff, { emissive: 0xa774ff, emissiveIntensity: 1.2 }));
    d.scale.set(0.5, 1.1, 0.5);
    d.position.set(ARENA.x + Math.cos(a) * 5.57, 0.3, ARENA.z + Math.sin(a) * 5.57);
    staticRoot.add(d); runeDots.push(d);
  }
  animators.push(function (t) {
    const p = 0.62 + Math.sin(t * 2.2) * 0.18;
    runeMat1.opacity = p; ring2.material.opacity = p * 0.9;
    runeDots.forEach((d, i) => { d.rotation.y = t * 1.2 + i; d.scale.y = 1.1 + Math.sin(t * 3 + i) * 0.15; });
  });
  // obelisks
  const obMat = toonMat(0x5c508c), obTrim = toonMat(0x8573c6);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * Math.PI / 2;
    const x = ARENA.x + Math.cos(a) * 8.55, z = ARENA.z + Math.sin(a) * 8.55;
    const g = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.62, 2.9, 0.62), obMat);
    shaft.position.y = 1.45 + 0.24; shaft.castShadow = true; shaft.receiveShadow = true; g.add(shaft);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.6, 4), obTrim);
    tip.position.y = 0.24 + 2.9 + 0.3; tip.rotation.y = Math.PI / 4; tip.castShadow = true; g.add(tip);
    const rune = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.6, 0.06), toonMat(0xfff0c0, { emissive: 0xffc861, emissiveIntensity: 1.1 }));
    rune.position.set(0, 0.24 + 1.6, 0.33); g.add(rune);
    g.position.set(x, 0.26, z); g.rotation.y = -a + Math.PI / 2;
    staticRoot.add(g);
    addCollider(x, z, 0.55);
    const gl = glowSprite(0xffd27a, 1.6, 0.35); gl.position.set(x, 0.24 + 2.1, z); staticRoot.add(gl);
  }
  // torch factory
  window.__torches = [];
  function makeTorch(x, z, phase) {
    const y = floorY(x, z);
    const g = new THREE.Group();
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.42, 0.95, 8), dark); ped.position.y = 0.48; ped.castShadow = true; ped.receiveShadow = true; g.add(ped);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.32, 0.26, 8), baseMat); bowl.position.y = 1.05; bowl.castShadow = true; g.add(bowl);
    const flameO = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 0), toonMat(0xff9a3d, { emissive: 0xff7b1c, emissiveIntensity: 1.5 }));
    flameO.position.y = 1.42; g.add(flameO);
    const flameI = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 0), basicMat(0xfff2a8));
    flameI.position.y = 1.4; g.add(flameI);
    const gl = glowSprite(0xffb04a, 2.3, 0.45); gl.position.y = 1.45; g.add(gl);
    const light = new THREE.PointLight(0xffa54a, 0.9, 11, 2); light.position.y = 1.6; g.add(light);
    g.position.set(x, y, z);
    staticRoot.add(g);
    addCollider(x, z, 0.42);
    animators.push(function (t) {
      const f = Math.sin(t * 13 + phase) * 0.5 + Math.sin(t * 21 + phase * 2) * 0.5;
      flameO.scale.set(1 + f * 0.12, 1.15 + f * 0.2, 1 + f * 0.12);
      flameO.rotation.y = t * 3 + phase;
      flameI.position.y = 1.38 + f * 0.05;
      light.intensity = 0.85 + f * 0.16;
      gl.scale.setScalar(2.3 + f * 0.28);
    });
  }
  makeTorch(ARENA.x - 4.4, ARENA.z + 9.9, 0.3);
  makeTorch(ARENA.x + 4.4, ARENA.z + 9.9, 2.1);
  makeTorch(ARENA.x - 9.6, ARENA.z + 4.0, 4.0);
  makeTorch(ARENA.x + 9.6, ARENA.z + 4.0, 5.2);
})();

/* ------- glowing crystal clusters ------- */
const crystalAnim = [];
(function buildCrystals() {
  const clusters = [
    [-18.8, -1.6, 1.6, 1], [-5.2, -12.8, 1.4, 1], [-3.4, -3.0, 1.15, 0],
    [20.2, -20.5, 1.3, 1], [0.2, -18.8, 1.1, 0], [-22.5, 9.8, 1.2, 0], [22.5, 2.0, 1.1, 0]
  ];
  const shardGeo = new THREE.OctahedronGeometry(0.42, 0);
  clusters.forEach((c, ci) => {
    const cx = c[0], cz = c[1], sc = c[2];
    const y0 = floorY(cx, cz);
    const g = new THREE.Group();
    const mat = toonMat(0x8fe9ff, { emissive: 0x22b4f0, emissiveIntensity: 0.8 });
    const mat2 = toonMat(0xd0b0ff, { emissive: 0x9466f0, emissiveIntensity: 0.8 });
    const rng = mulberry32(900 + ci * 17);
    const n = 4;
    for (let k = 0; k < n; k++) {
      const m = new THREE.Mesh(shardGeo, k % 3 === 2 ? mat2 : mat);
      const h = (1.3 + rng() * 1.4) * sc * (k === 0 ? 1.25 : 0.85);
      m.scale.set(0.75 + rng() * 0.4, h, 0.75 + rng() * 0.4);
      const a = k / n * TAU + rng();
      const rr = k === 0 ? 0 : 0.32 * sc + rng() * 0.22;
      m.position.set(Math.cos(a) * rr, h * 0.42 * 0.42 + 0.1, Math.sin(a) * rr);
      m.rotation.set((rng() - 0.5) * 0.5, rng() * TAU, (rng() - 0.5) * 0.5);
      m.castShadow = true;
      g.add(m);
    }
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55 * sc, 0), toonMat(0x7a84a8));
    rock.scale.y = 0.45; rock.position.y = 0.1; rock.receiveShadow = true; rock.castShadow = true; g.add(rock);
    const gl = glowSprite(0x7fe9ff, 3.4 * sc, 0.42); gl.position.y = 1.1 * sc; g.add(gl);
    if (c[3]) { const pl = new THREE.PointLight(0x66e4ff, 0.62, 10, 2); pl.position.y = 1.6 * sc; g.add(pl); }
    g.position.set(cx, y0, cz);
    staticRoot.add(g);
    addCollider(cx, cz, 0.62 * sc);
    const ph = ci * 1.7;
    crystalAnim.push(function (t) {
      const p = 0.9 + Math.sin(t * 2.4 + ph) * 0.1;
      g.scale.set(p, 1 + Math.sin(t * 2.0 + ph) * 0.04, p);
      gl.scale.setScalar((3.4 + Math.sin(t * 2.8 + ph) * 0.5) * sc);
    });
  });
})();

/* ------- breakable pots & chests ------- */
const pots = [];
const potGeo = (function () {
  return mergeGeos([
    { geo: new THREE.CylinderGeometry(0.24, 0.34, 0.5, 10), m: Mx(0, 0.25, 0) },
    { geo: new THREE.TorusGeometry(0.25, 0.06, 6, 16), m: Mx(0, 0.5, 0, Math.PI / 2, 0, 0) }
  ]);
})();
(function buildPots() {
  const mat = toonTexMat(0xe0a074, 'wood', 1), mat2 = toonTexMat(0xcc8a5e, 'wood', 1);
  const wood = toonTexMat(0xb8804a, 'wood', 1), woodDark = toonTexMat(0x86582e, 'wood', 1), goldM = toonTexMat(0xffd05a, 'brass', 1, { emissive: 0x6b4308, emissiveIntensity: 0.3 });
  const frostWood = toonMat(0x8fb4d4), frostDark = toonMat(0x6288ad), volcRock = toonMat(0x3a2f3c), volcDark = toonMat(0x241c28);
  function makeChestMesh(ancient, theme) {
    const g = new THREE.Group();
    const themeBody = { frost: frostWood, volcano: volcRock, coral: toonMat(0x3fa8a0), desert: toonMat(0xd9b06a), mushroom: toonMat(0x6b4fa8), clock: toonMat(0xa8843c) };
    const themeLid = { frost: frostDark, volcano: volcDark, coral: toonMat(0x2f7f88), desert: toonMat(0xb98f52), mushroom: toonMat(0x4a3480), clock: toonMat(0x6e5326) };
    const bodyM = ancient ? goldM : (themeBody[theme] || wood);
    const lidM = ancient ? toonMat(0xffe08a, { emissive: 0x9a6a10, emissiveIntensity: 0.5 }) : (themeLid[theme] || woodDark);
    const sc = ancient ? 1.28 : 1;
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.4, 0.52), bodyM); base.position.y = 0.2; base.castShadow = true; base.receiveShadow = true; g.add(base);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.2, 0.56), lidM); lid.position.y = 0.5; lid.rotation.x = -0.12; lid.castShadow = true; g.add(lid);
    const band1 = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.07, 0.58), ancient ? basicMat(0xfff2b0) : goldM); band1.position.y = 0.37; g.add(band1);
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.08), goldM); lock.position.set(0, 0.42, 0.28); g.add(lock);
    if (ancient) {
      const gl = glowSprite(0xffe08a, 2.2, 0.42); gl.position.y = 0.55; g.add(gl);
      const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), basicMat(0xfff6cc)); crown.position.y = 0.74; g.add(crown);
    }
    g.scale.setScalar(sc);
    return g;
  }
  function addBreakable(x, z, kind, i, yOverride) {
    if (yOverride === undefined && pathDist(x, z) < 1.5) return;
    const y = yOverride === undefined ? floorY(x, z) : yOverride;
    const theme = Math.hypot(x - FROST.x, z - FROST.z) < FROST.r + 20 ? 'frost' : Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < VOLCANO.r + 20 ? 'volcano'
      : Math.hypot(x - CORAL.x, z - CORAL.z) < CORAL.r + 20 ? 'coral' : Math.hypot(x - DESERT.x, z - DESERT.z) < DESERT.r + 20 ? 'desert'
      : Math.hypot(x - MUSH.x, z - MUSH.z) < MUSH.r + 20 ? 'mushroom' : Math.hypot(x - CLOCK.x, z - CLOCK.z) < CLOCK.r + 20 ? 'clock' : null;
    let mesh;
    if (kind === 'chest' || kind === 'chest2') { mesh = makeChestMesh(kind === 'chest2', theme); mesh.position.set(x, y, z); mesh.rotation.y = (i % 4) * 0.5 - 0.7; }
    else { mesh = new THREE.Mesh(potGeo, i % 2 ? mat : mat2); mesh.position.set(x, y, z); mesh.rotation.y = i * 1.3; mesh.castShadow = true; mesh.receiveShadow = true; }
    parentForPoint(x, z).add(mesh);
    const c = addCollider(x, z, kind === 'chest2' ? 0.58 : kind === 'chest' ? 0.44 : 0.32, yOverride === undefined ? undefined : yOverride - 2, yOverride === undefined ? undefined : yOverride + 6);
    pots.push({ mesh: mesh, x: x, z: z, collider: c, alive: true, hp: 1, kind: kind, y: y });
  }
  const spots = [[-10.6, -4.3], [-15.8, -6.9], [-10.2, -12.4], [-13.6, -12.6], [-5.0, -9.8], [0.9, 13.2],
    [-53.5, 25.5], [-59.5, 34.0], [-50.5, 36.5, 'chest'], [-62.5, 31.0],
    [46.5, -41.0], [54.5, -42.0], [52.0, -48.5, 'chest'], [44.0, -49.2],
    /* v4: central island extra chests */
    [-17.5, 18.0, 'chest'], [24.0, -30.0, 'chest'],
    /* v4: frostpeak ruins */
    [-18.0, -252.0, 'chest2'], [16.0, -306.0, 'chest'], [-30.0, -318.0, 'chest'], [-8.5, -270.0], [9.0, -262.0],
    /* v4: ashfall volcano */
    [330.0, 96.0, 'chest2'], [262.0, 160.0, 'chest'], [346.0, 152.0, 'chest'], [308.0, 98.0],
    /* v4: sky highlands + floating temple platforms */
    [-330.0, 100.0, 'chest'], [-250.0, 152.0, 'chest2'],
    [-261.0, 112.0, 'chest2', SKY_TEMPLE_Y], [-292.0, 84.0, 'chest', SKY_TEMPLE_Y],
    /* v5: 심연 산호 해구 */
    [-190.0, 409.0, 'chest2'], [-216.0, 386.0, 'chest'], [-152.0, 396.0], [-161.0, 402.0],
    /* v5: 황금 사막·피라미드 */
    [190.0, 409.0, 'chest2'], [216.0, 386.0, 'chest'], [152.0, 396.0], [161.0, 402.0],
    /* v5: 형광 버섯 환상숲 */
    [-395.0, -206.0, 'chest2'], [-420.0, -190.0, 'chest'], [-350.0, -196.0], [-358.0, -203.0],
    /* v5: 고대 시계탑 유적 */
    [395.0, -206.0, 'chest2'], [420.0, -190.0, 'chest'], [350.0, -196.0], [358.0, -203.0],
    /* v5: 버섯 발판 정상 보너스 상자 · 이중 도약 전용 발판 상자 2 */
    [MUSH_PLATFORMS[4].x + 1.4, MUSH_PLATFORMS[4].z + 0.6, 'chest', MUSH_PLATFORMS[4].y],
    [LEDGE_PLATFORMS[0].x + 0.9, LEDGE_PLATFORMS[0].z + 0.5, 'chest', LEDGE_PLATFORMS[0].y],
    [LEDGE_PLATFORMS[1].x + 0.9, LEDGE_PLATFORMS[1].z + 0.5, 'chest', LEDGE_PLATFORMS[1].y]];
  spots.forEach((s, i) => { if (s[3] === undefined) { const _p = wmScale(s[0], s[1]); s[0] = _p[0]; s[1] = _p[1]; } addBreakable(s[0], s[1], s[2] || 'pot', i, s[3]); });
})();

/* ------- crystal ravine (expanded zone 1) ------- */
(function buildRavine() {
  const rockA = toonMat(0x7f88ab), rockB = toonMat(0x6c769c), rockC = toonMat(0x99a2c6);
  const rng = mulberry32(4242);
  const gapA = Math.atan2(SPAWN.z - RAVINE.z, SPAWN.x - RAVINE.x); // entrance gap faces the meadow path
  const N = 22;
  for (let i = 0; i < N; i++) {
    const a = i / N * TAU + 0.12;
    let da = a - gapA; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
    if (Math.abs(da) < 0.44) continue;
    const rr = RAVINE.r + 0.9 + rng() * 1.8;
    const x = RAVINE.x + Math.cos(a) * rr, z = RAVINE.z + Math.sin(a) * rr;
    const sc = 1.6 + rng() * 1.5;
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(sc, 0), i % 3 === 0 ? rockC : i % 3 === 1 ? rockA : rockB);
    m.position.set(x, floorY(x, z) + sc * 0.52, z);
    const tsx = 1.1 + rng() * 0.4, tsy = 1.3 + rng() * 0.9, tsz = 1.0 + rng() * 0.3;
    m.scale.set(tsx, tsy, tsz);
    m.rotation.set(rng() * TAU, rng() * TAU, rng() * TAU * 0.2);
    m.castShadow = true; m.receiveShadow = true;
    staticRoot.add(m);
    /* v13: the hero used to walk ~2 m into these boulders (collider sc*0.78 vs scaled mesh radius up to sc*2.2) */
    addCollider(x, z, sc * Math.max(tsx, tsz, tsy * 0.86) * 0.94);
  }
  // giant matrix crystal spires
  const spireMatA = toonMat(0x63cdf5, { emissive: 0x1185c4, emissiveIntensity: 0.5 });
  const spireMatB = toonMat(0xa683f0, { emissive: 0x5a36c0, emissiveIntensity: 0.5 });
  const spireGeo = new THREE.OctahedronGeometry(0.5, 0);
  [0.55, 1.45, 2.35, 3.35, 4.3, 5.2, 5.95].forEach((a, i) => {
    let da = a - gapA; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
    if (Math.abs(da) < 0.36) return;
    const rr = 8.6 + (i % 2) * 1.5;
    const x = RAVINE.x + Math.cos(a) * rr, z = RAVINE.z + Math.sin(a) * rr;
    const h = 3.2 + (i % 3) * 1.1;
    const m = new THREE.Mesh(spireGeo, i % 2 ? spireMatB : spireMatA);
    m.scale.set(1.5 + (i % 2) * 0.35, h, 1.5 + ((i + 1) % 2) * 0.35);
    m.position.set(x, floorY(x, z) + h * 0.5, z);
    m.rotation.set((i % 3 - 1) * 0.14, i * 0.9, (i % 2 ? 0.12 : -0.1));
    m.castShadow = true;
    staticRoot.add(m);
    addCollider(x, z, 0.95);
    const gl = glowSprite(i % 2 ? 0xc9a4ff : 0x7fe9ff, 2.8, 0.24); gl.position.set(x, floorY(x, z) + h * 0.9, z); staticRoot.add(gl);
    crystalAnim.push(function (t) { gl.scale.setScalar(2.8 + Math.sin(t * 2.2 + i * 1.3) * 0.5); });
  });
  // central crystal altar
  const cMat = toonMat(0x8fe6ff, { emissive: 0x20a8e8, emissiveIntensity: 0.8 });
  const bigC = new THREE.Mesh(new THREE.OctahedronGeometry(0.9, 0), cMat);
  bigC.scale.set(0.8, 2.1, 0.8); bigC.position.set(RAVINE.x, 2.9, RAVINE.z); bigC.castShadow = true; staticRoot.add(bigC);
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.1, 0.5, 10), rockC);
  pedestal.position.set(RAVINE.x, 0.22 + 0.25, RAVINE.z); pedestal.castShadow = true; pedestal.receiveShadow = true; staticRoot.add(pedestal);
  addCollider(RAVINE.x, RAVINE.z, 0.9);
  const bg = glowSprite(0x7fe9ff, 3.6, 0.3); bg.position.set(RAVINE.x, 2.9, RAVINE.z); staticRoot.add(bg);
  const bl = new THREE.PointLight(0x66e4ff, 0.7, 16, 2); bl.position.set(RAVINE.x, 3.2, RAVINE.z); staticRoot.add(bl);
  animators.push(function (t) { bigC.position.y = 2.9 + Math.sin(t * 1.6) * 0.18; bigC.rotation.y = t * 0.8; bg.position.y = bigC.position.y; const p = 0.9 + Math.sin(t * 3.0) * 0.12; bg.scale.setScalar(3.6 * p); bl.intensity = 0.62 + Math.sin(t * 3.0) * 0.12; });
  // floor shard clusters
  const shardGeo = new THREE.OctahedronGeometry(0.34, 0);
  for (let i = 0; i < 12; i++) {
    const a = rng() * TAU, rr = 3.6 + rng() * 6.5;
    const x = RAVINE.x + Math.cos(a) * rr, z = RAVINE.z + Math.sin(a) * rr;
    if (pathDist(x, z) < 2.0) continue;
    const m = new THREE.Mesh(shardGeo, i % 2 ? spireMatA : spireMatB);
    const h = 0.8 + rng() * 1.0;
    m.scale.set(0.9, h * 1.5, 0.9); m.position.set(x, floorY(x, z) + h * 0.45, z);
    m.rotation.set((rng() - 0.5) * 0.4, rng() * TAU, (rng() - 0.5) * 0.4); m.castShadow = true; staticRoot.add(m);
    addCollider(x, z, 0.36);   /* v13: floor crystal shards block like low rocks */
  }
})();

/* ------- lighthouse citadel (expanded zone 2) ------- */
(function buildCitadel() {
  const stone = toonTexMat(0xcfd8ee, 'marbleTile', 2), stoneDark = toonTexMat(0x95a4c8, 'stone', 2), stoneWarm = toonTexMat(0xbec9e4, 'marble', 2), wallM = toonTexMat(0xc4cfe8, 'stone', 2), roofM = toonTexMat(0xe0605a, 'wood', 2);
  const plat = new THREE.Mesh(new THREE.CylinderGeometry(CITADEL.r, CITADEL.r + 0.5, 0.62, 56), stoneDark);
  plat.position.set(CITADEL.x, 0.9 - 0.31, CITADEL.z); plat.receiveShadow = true; plat.castShadow = true; staticRoot.add(plat);
  /* v7: floor decals use polygon offset + no depth write at one height (was 5-8mm apart → z-fight shimmer) */
  const topRing = new THREE.Mesh(new THREE.RingGeometry(CITADEL.r - 0.9, CITADEL.r - 0.2, 64), decalMat(0xd9e2f5, { polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  topRing.rotation.x = -Math.PI / 2; topRing.position.set(CITADEL.x, 0.915, CITADEL.z); staticRoot.add(topRing);
  // compass-rose floor motif
  const emblemA = new THREE.Mesh(new THREE.RingGeometry(4.0, 4.5, 48), decalMat(0xafbde0, { polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  emblemA.rotation.x = -Math.PI / 2; emblemA.position.set(CITADEL.x, 0.916, CITADEL.z); staticRoot.add(emblemA);
  const emblemB = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.8, 36), decalMat(0xffd98a, { polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  emblemB.rotation.x = -Math.PI / 2; emblemB.position.set(CITADEL.x, 0.917, CITADEL.z); staticRoot.add(emblemB);
  const spokeGeo = new THREE.PlaneGeometry(0.32, 6.6); spokeGeo.rotateX(-Math.PI / 2);
  const spokeMat = decalMat(0xc2cee9, { polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
  for (let i = 0; i < 4; i++) {
    const sp = new THREE.Mesh(spokeGeo, spokeMat);
    sp.position.set(CITADEL.x, 0.918, CITADEL.z); sp.rotation.y = i * Math.PI / 4; staticRoot.add(sp);
  }
  const gapA = Math.atan2(SPAWN.z - CITADEL.z, SPAWN.x - CITADEL.x);
  const NW = 12;
  for (let i = 0; i < NW; i++) {
    const a = i / NW * TAU + 0.26;
    let da = a - gapA; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
    if (Math.abs(da) < 0.42) continue;
    const rr = CITADEL.r - 1.4;
    const x = CITADEL.x + Math.cos(a) * rr, z = CITADEL.z + Math.sin(a) * rr;
    const seg = new THREE.Mesh(new THREE.BoxGeometry(3.1, 1.9, 0.9), i % 2 ? wallM : stone);
    seg.position.set(x, 0.9 + 0.95, z); seg.rotation.y = -a + Math.PI / 2; seg.castShadow = true; seg.receiveShadow = true; staticRoot.add(seg);
    const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.9), stoneDark);
    merlon.position.set(x, 0.9 + 1.9 + 0.22, z); merlon.rotation.y = -a + Math.PI / 2; merlon.castShadow = true; staticRoot.add(merlon);
    addBoxCollider(x, z, 1.56, 0.46, -a + Math.PI / 2);   /* v8: rendered wall block 3.1×0.9 (was a r=1.35 circle → corners clipped) */
  }
  [-0.36, 0.36].forEach(off => {
    const a = gapA + off;
    const x = CITADEL.x + Math.cos(a) * (CITADEL.r - 1.2), z = CITADEL.z + Math.sin(a) * (CITADEL.r - 1.2);
    const p = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.0, 1.1), stone);
    p.position.set(x, 0.9 + 1.5, z); p.rotation.y = -a; p.castShadow = true; p.receiveShadow = true; staticRoot.add(p);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.3, 1.4), stoneDark); cap.position.set(x, 0.9 + 3.1, z); cap.rotation.y = -a; cap.castShadow = true; staticRoot.add(cap);
    addBoxCollider(x, z, 0.56, 0.56, -a);   /* v8: gate pillar box 1.1×1.1 */
  });
  // lighthouse tower
  /* v8: 등대 탑을 성채를 압도하는 높이(약 16u)로 증축 — 뒤편에 우뚝 솟은 랜드마크 */
  const lx = CITADEL.x + 5.8, lz = CITADEL.z - 3.4;
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.5, 13.4, 18), toonMat(0xd6deee));
  tower.position.set(lx, 0.9 + 6.7, lz); tower.castShadow = true; tower.receiveShadow = true; staticRoot.add(tower);
  addCollider(lx, lz, 2.55);        /* v8: tower base radius 2.5 */
  const band = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.2, 1.3, 18), roofM);
  band.position.set(lx, 0.9 + 6.0, lz); staticRoot.add(band);
  const band2 = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.05, 0.9, 18), toonMat(0x3f5fae));
  band2.position.set(lx, 0.9 + 10.6, lz); staticRoot.add(band2);
  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.3, 0.4, 18), stoneDark);
  gallery.position.set(lx, 0.9 + 13.5, lz); gallery.castShadow = true; staticRoot.add(gallery);
  const lampRoom = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 1.9, 12), toonMat(0xfff3c0, { emissive: 0xffd76a, emissiveIntensity: 1.35 }));
  lampRoom.position.set(lx, 0.9 + 14.6, lz); staticRoot.add(lampRoom);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.95, 2.0, 12), roofM);
  roof.position.set(lx, 0.9 + 16.4, lz); roof.castShadow = true; staticRoot.add(roof);
  const lGlow = glowSprite(0xffe08a, 6.5, 0.7); lGlow.position.set(lx, 0.9 + 14.6, lz); staticRoot.add(lGlow);
  const lLight = new THREE.PointLight(0xffd76a, 0.95, 26, 2); lLight.position.set(lx, 0.9 + 14.6, lz); staticRoot.add(lLight);
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.15, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const beamGeo = new THREE.PlaneGeometry(1.9, 24); beamGeo.rotateX(-Math.PI / 2); beamGeo.translate(0, 0, 12);
  const beam = new THREE.Group();
  for (let i = 0; i < 2; i++) { const holder = new THREE.Group(); holder.add(new THREE.Mesh(beamGeo, beamMat)); holder.rotation.y = i * Math.PI; beam.add(holder); }
  beam.position.set(lx, 0.9 + 14.6, lz); staticRoot.add(beam);
  animators.push(function (t) { beam.rotation.y = t * 0.55; const p = 0.82 + Math.sin(t * 2.6) * 0.18; lGlow.scale.setScalar(6.5 * p); lLight.intensity = 0.9 + Math.sin(t * 2.6) * 0.2; });
  // broken pillars on the terrace
  const pillarGeo = new THREE.CylinderGeometry(0.42, 0.5, 2.6, 10);
  [[-5.6, 4.2], [-3.4, -6.0], [1.2, 6.2], [-6.6, -1.6]].forEach((o, i) => {
    const x = CITADEL.x + o[0], z = CITADEL.z + o[1];
    const h = i % 2 ? 2.6 : 1.5;
    const p = new THREE.Mesh(pillarGeo, i % 2 ? stone : stoneWarm);
    p.scale.y = h / 2.6; p.position.set(x, 0.9 + h * 0.5, z); p.rotation.y = i * 0.7; p.castShadow = true; p.receiveShadow = true; staticRoot.add(p);
    addCollider(x, z, 0.65);
  });
})();

/* ------- healing springs (회복의 샘) ------- */
const springs = [];
const SPRING_PAL = {
  default: [0xaeb9d6, 0x8794b6, 0x6fcf82], frost: [0xb8d4ea, 0x7f9fc2, 0x6fcf82], volcano: [0x4a3f4e, 0x2c2432, 0xb05a32],
  coral: [0x9fd8d0, 0x3f8f96, 0x4fe8c8], desert: [0xe6cf9a, 0xb98f52, 0x6fb87a], mushroom: [0x8f7bd8, 0x4a3a7e, 0x6fe8c8], clock: [0xc9a25e, 0x6e5326, 0xffc65a]
};
function makeSpring(x, z, label, parent, theme) {
  const sp = SPRING_PAL[theme] || SPRING_PAL.default;
  const stone = toonMat(sp[0]), stoneDark = toonMat(sp[1]), moss = toonMat(sp[2]);
  const g = new THREE.Group();
  const y = floorY(x, z);
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.5, 0.34, 20), stoneDark); basin.position.y = 0.17; basin.castShadow = true; basin.receiveShadow = true; g.add(basin);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.26, 0.14, 8, 22), stone); rim.rotation.x = Math.PI / 2; rim.position.y = 0.38; rim.castShadow = true; g.add(rim);
  const waterMat = new THREE.MeshBasicMaterial({ color: 0x2fd884, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const water = new THREE.Mesh(new THREE.CircleGeometry(1.15, 24), waterMat); water.rotation.x = -Math.PI / 2; water.position.y = 0.4; g.add(water);
  const crystalMat = toonMat(0x9bffc4, { emissive: 0x2fe084, emissiveIntensity: 1.3 });
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 0), crystalMat); crystal.scale.set(0.9, 1.5, 0.9); crystal.position.y = 1.45; crystal.castShadow = true; g.add(crystal);
  const gl = glowSprite(0x7dffa8, 2.2, 0.34); gl.position.y = 1.35; g.add(gl);
  const pl = new THREE.PointLight(0x7dffa8, 0.6, 9, 2); pl.position.y = 1.8; g.add(pl);
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * TAU + 0.5;
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 0), i % 2 ? moss : stone);
    m.position.set(Math.cos(a) * 1.5, 0.1, Math.sin(a) * 1.5); m.scale.y = 0.7; m.castShadow = true; g.add(m);
  }
  g.position.set(x, y, z);
  (parent || staticRoot).add(g);
  addCollider(x, z, 1.52);          /* v8: basin bottom radius 1.5 (was 0.9 → the hero could stand inside the stone basin) */
  springs.push({ x: x, z: z, y: y, cd: 0, cdMax: 18, amount: 12, group: g, waterMat: waterMat, crystal: crystal, crystalMat: crystalMat, gl: gl, pl: pl, label: label, seed: springs.length * 1.7, sparkT: 0 });
}
makeSpring(-17.5, 32.5, '속삭임의 샘');   /* v8: 확장 광장 서쪽 바깥 */
makeSpring(-61.5, 25.5, '수정의 샘');
makeSpring(53.5, -38.5, '등대의 샘');
makeSpring(-18.0, -374.2, '서리의 샘', biomeGroups.frost, 'frost');
makeSpring(367.4, 158.4, '화산의 샘', biomeGroups.volcano, 'volcano');
makeSpring(-359.6, 174.7, '천공의 샘', biomeGroups.sky, 'sky');   /* v14: 천공 고원 길 위험 지대 밖으로 이동 */
makeSpring(-286.0, 545.2, '산호의 샘', biomeGroups.coral, 'coral');
makeSpring(286.0, 545.2, '오아시스의 샘', biomeGroups.desert, 'desert');
makeSpring(-578.2, -244.0, '포자의 샘', biomeGroups.mushroom, 'mushroom');
makeSpring(578.2, -244.0, '태엽의 샘', biomeGroups.clock, 'clock');

/* ============================================================================
   v6: 바람의 마을 「Windrest Village」 — 안전 허브 (반경 30)
   ============================================================================ */
const NPCS = [];
const VILLAGE_FX = { smoke: [], fires: [], lanterns: [], bubbles: [] };
const VILLAGE_HOUSES = [];
function makeBubbleTex(ch) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(255,252,235,0.96)'; g.strokeStyle = 'rgba(48,38,20,0.9)'; g.lineWidth = 4;
  g.beginPath(); g.roundRect ? g.roundRect(8, 8, 48, 34, 12) : g.rect(8, 8, 48, 34); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(26, 41); g.lineTo(32, 54); g.lineTo(38, 41); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#3a2c10'; g.font = 'bold 26px Pretendard, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(ch || '…', 32, 26);
  const t = new THREE.CanvasTexture(c); t.needsUpdate = true; return t;
}
const bubbleTexTalk = makeBubbleTex('…');
const bubbleTexQuest = makeBubbleTex('!');
function makeSignTex(lines, bg, fg, w) {
  w = w || 256;
  const c = document.createElement('canvas'); c.width = w; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = bg || '#9a6a3c'; g.fillRect(0, 0, w, 128);
  g.strokeStyle = 'rgba(60,34,12,0.85)'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, 120);
  g.strokeStyle = 'rgba(255,236,190,0.35)'; g.lineWidth = 2; g.strokeRect(11, 11, w - 22, 106);
  g.fillStyle = fg || '#fff4d8'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const arr = Array.isArray(lines) ? lines : [lines];
  g.font = 'bold ' + (arr.length > 1 ? 34 : 44) + 'px Pretendard, "Noto Sans CJK KR", sans-serif';
  arr.forEach(function (ln, i) { g.fillText(ln, w / 2, 128 / 2 + (i - (arr.length - 1) / 2) * 42); });
  const t = new THREE.CanvasTexture(c); t.needsUpdate = true; return t;
}
function makeVillager(o) {
  const y = floorY(o.x, o.z);
  const root = new THREE.Group(); root.position.set(o.x, y, o.z); root.rotation.y = o.yaw || 0;
  const vis = new THREE.Group(); root.add(vis);
  const matSkin = toonMat(0xffd9b8), matTunic = toonMat(o.body || 0x4f8fd0), matAccent = toonMat(o.accent || 0xf0c45c),
    matHair = toonMat(o.hair === undefined ? 0x5a3a22 : o.hair), matBoot = toonMat(0x6a4428), matDark = toonMat(0x2a2438);
  function add(parent, geo, mat, px, py, pz) { const m = new THREE.Mesh(geo, mat); m.position.set(px || 0, py || 0, pz || 0); m.castShadow = true; parent.add(m); return m; }
  [-1, 1].forEach(function (s) {
    add(vis, new THREE.CapsuleGeometry(0.1, 0.28, 4, 8), matDark, s * 0.14, 0.34, 0);
    add(vis, new THREE.SphereGeometry(0.125, 8, 6), matBoot, s * 0.14, 0.12, 0.04).scale.set(1, 0.7, 1.25);
  });
  add(vis, new THREE.CylinderGeometry(0.26, 0.36, 0.42, 12), matTunic, 0, 0.72, 0);
  add(vis, new THREE.CylinderGeometry(0.28, 0.29, 0.08, 14), matAccent, 0, 0.95, 0);
  add(vis, new THREE.CapsuleGeometry(0.26, 0.34, 5, 12), matTunic, 0, 1.2, 0);
  add(vis, new THREE.CylinderGeometry(0.15, 0.22, 0.12, 12), matAccent, 0, 1.46, 0);
  /* arms */
  const armL = new THREE.Group(); armL.position.set(-0.34, 1.32, 0); vis.add(armL);
  add(armL, new THREE.CapsuleGeometry(0.075, 0.26, 4, 8), matTunic, 0, -0.2, 0);
  add(armL, new THREE.SphereGeometry(0.085, 8, 6), matSkin, 0, -0.4, 0);
  const armR = new THREE.Group(); armR.position.set(0.34, 1.32, 0); vis.add(armR);
  add(armR, new THREE.CapsuleGeometry(0.075, 0.26, 4, 8), matTunic, 0, -0.2, 0);
  add(armR, new THREE.SphereGeometry(0.085, 8, 6), matSkin, 0, -0.4, 0);
  /* head */
  const head = new THREE.Group(); head.position.set(0, 1.72, 0); vis.add(head);
  add(head, new THREE.SphereGeometry(0.27, 16, 12), matSkin, 0, 0, 0);
  const hair = add(head, new THREE.SphereGeometry(0.285, 14, 10), matHair, 0, 0.07, -0.05); hair.scale.set(1.02, 0.9, 1.0);
  [-1, 1].forEach(function (s) { add(head, new THREE.SphereGeometry(0.038, 8, 6), matDark, s * 0.1, 0.0, 0.24).scale.set(0.85, 1.2, 0.6); });
  if (o.hat === 'cone') { const h = add(head, new THREE.ConeGeometry(0.36, 0.42, 12), matAccent, 0, 0.3, 0); h.rotation.z = 0.08; }
  else if (o.hat === 'circlet') { const b = add(head, new THREE.TorusGeometry(0.285, 0.035, 6, 18), matAccent, 0, 0.12, 0); b.rotation.x = Math.PI / 2; }
  else if (o.hat === 'hood') { const h = add(head, new THREE.SphereGeometry(0.33, 14, 10), matTunic, 0, 0.05, -0.05); h.scale.set(1, 1.02, 1); }
  else if (o.hat === 'band') { const b = add(head, new THREE.TorusGeometry(0.27, 0.04, 6, 16), matAccent, 0, 0.12, 0); b.rotation.x = Math.PI / 2; }
  /* role prop */
  if (o.prop === 'staff') {
    const st = add(armR, new THREE.CylinderGeometry(0.035, 0.045, 1.9, 6), toonMat(0x8a5a34), 0.02, -0.55, 0.1); st.rotation.x = 0.1;
    const orb = add(armR, new THREE.OctahedronGeometry(0.13, 0), toonMat(o.orbColor || 0xffe08a, { emissive: o.orbColor || 0xffb43c, emissiveIntensity: 1.5 }), 0.02, 0.45, 0.14);
    const gl = glowSprite(o.orbColor || 0xffe08a, 1.5, 0.55); gl.position.set(0.02, 0.45, 0.14); armR.add(gl);
  } else if (o.prop === 'hammer') {
    add(armR, new THREE.CylinderGeometry(0.03, 0.035, 0.8, 6), toonMat(0x8a5a34), 0, -0.55, 0.12).rotation.x = 0.35;
    add(armR, new THREE.BoxGeometry(0.34, 0.18, 0.2), toonMat(0x6a7288), 0, -0.92, 0.26);
  } else if (o.prop === 'sword') {
    add(vis, new THREE.BoxGeometry(0.09, 0.75, 0.05), toonMat(0xcfd6ea, { emissive: 0x4a6a9a, emissiveIntensity: 0.4 }), 0.42, 0.72, 0.1).rotation.z = -0.2;
  } else if (o.prop === 'basket') {
    add(armL, new THREE.CylinderGeometry(0.2, 0.15, 0.22, 10), toonMat(0xb88a50), -0.08, -0.42, 0.12);
    add(armL, new THREE.SphereGeometry(0.16, 8, 6), toonMat(0x7fd88a), -0.08, -0.3, 0.12);
  }
  /* interact bubble marker */
  const marker = new THREE.Sprite(new THREE.SpriteMaterial({ map: bubbleTexTalk, transparent: true, depthWrite: false, fog: false }));
  marker.scale.set(0.85, 0.85, 1); marker.position.set(0, 2.55, 0); root.add(marker);
  (o.parent || staticRoot).add(root);
  addCollider(o.x, o.z, 0.55);
  const npc = {
    id: o.id, name: o.name, role: o.role, x: o.x, z: o.z, y: y, yaw: o.yaw || 0,
    hint: o.hint || '', thanks: o.thanks || '', bossKey: o.bossKey || null, namedKey: o.namedKey || null,
    group: root, vis: vis, head: head, armR: armR, armL: armL, marker: marker, bubbleT: Math.random() * 3,
    first: true
  };
  NPCS.push(npc);
  return npc;
}
function buildHouse(o) {
  const G = new THREE.Group();
  const y = floorY(o.x, o.z);
  G.position.set(o.x, y, o.z); G.rotation.y = o.ry || 0;
  const wallM = toonTexMat(o.wall, o.wallTex || 'stone', 2), wallD = toonTexMat(o.trim || 0x8a6238, 'wood', 1.5);
  const roofM = toonTexMat(o.roof, o.roofTex || 'wood', 2);
  const glowM = basicMat(0xffe08a), dk = toonMat(0x4a3220);
  const EPS = 0.03;
  function box(w, h, d, mat, px, py, pz) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(px, py, pz); m.castShadow = true; m.receiveShadow = true; G.add(m); return m; }
  /* stone footing + walls */
  box(o.w + 0.3, 0.45, o.d + 0.3, wallD, 0, 0.22, 0);
  box(o.w, o.h, o.d, wallM, 0, 0.4 + o.h / 2, 0);
  /* timber frame: corner posts + beams */
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) {
    box(0.28, o.h + 0.1, 0.28, wallD, c[0] * (o.w / 2 - 0.06), 0.4 + o.h / 2, c[1] * (o.d / 2 - 0.06));
  });
  box(o.w + 0.16, 0.22, 0.26, wallD, 0, 0.4 + o.h - 0.05, o.d / 2 + 0.02);
  box(o.w + 0.16, 0.22, 0.26, wallD, 0, 0.4 + o.h - 0.05, -o.d / 2 - 0.02);
  box(0.26, 0.22, o.d + 0.16, wallD, o.w / 2 + 0.02, 0.4 + o.h - 0.05, 0);
  box(0.26, 0.22, o.d + 0.16, wallD, -o.w / 2 - 0.02, 0.4 + o.h - 0.05, 0);
  box(0.24, o.h, 0.22, wallD, -o.w / 2 + 0.04, 0.4 + o.h / 2, o.d / 2 + 0.01);
  box(0.24, o.h, 0.22, wallD, o.w / 2 - 0.04, 0.4 + o.h / 2, o.d / 2 + 0.01);
  /* roof (4-sided pyramid, eaves overhang) */
  const rf = new THREE.Mesh(new THREE.ConeGeometry(Math.max(o.w, o.d) * 0.78, o.roofH, 4), roofM);
  rf.position.set(0, 0.4 + o.h + o.roofH / 2 - 0.08, 0); rf.rotation.y = Math.PI / 4; rf.scale.set(o.w / Math.max(o.w, o.d) * 1.18, 1, o.d / Math.max(o.w, o.d) * 1.18); rf.castShadow = true; G.add(rf);
  const rfTop = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.5, 4), toonTexMat(0xffd86b, 'brass', 1, { emissive: 0x6b4a12, emissiveIntensity: 0.5 }));
  rfTop.position.set(0, 0.4 + o.h + o.roofH + 0.12, 0); rfTop.rotation.y = Math.PI / 4; G.add(rfTop);
  /* door + step */
  box(0.95, 1.65, 0.14, dk, 0, 0.4 + 0.82, o.d / 2 + 0.07);
  box(1.15, 0.14, 0.5, wallD, 0, 0.42 + 0.02, o.d / 2 + 0.32);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), toonMat(0xffd86b, { emissive: 0x6b4a12, emissiveIntensity: 0.6 })); knob.position.set(0.3, 1.25, o.d / 2 + 0.16); G.add(knob);
  /* glowing windows (front + sides) */
  const winGeo = new THREE.PlaneGeometry(0.78, 0.72);
  [[-o.w * 0.28, o.d / 2 + 0.085, 0], [o.w * 0.28, o.d / 2 + 0.085, 0]].forEach(function (p) {
    const w = new THREE.Mesh(winGeo, glowM); w.position.set(p[0], 0.4 + o.h * 0.58, p[1]); G.add(w);
    const gl = glowSprite(0xffd27a, 1.9, 0.42); gl.position.set(p[0], 0.4 + o.h * 0.58, p[1] + 0.1); G.add(gl);
    const mullV = box(0.06, 0.74, 0.05, dk, p[0], 0.4 + o.h * 0.58, p[1] + 0.02);
    box(0.8, 0.06, 0.05, dk, p[0], 0.4 + o.h * 0.58, p[1] + 0.02);
    VILLAGE_FX.lanterns.push({ mat: gl.material, base: 0.42, ph: Math.random() * 6 });
  });
  [-1, 1].forEach(function (s) {
    const w = new THREE.Mesh(winGeo, glowM); w.position.set(s * (o.w / 2 + 0.085), 0.4 + o.h * 0.58, 0); w.rotation.y = s * Math.PI / 2; G.add(w);
    const gl = glowSprite(0xffd27a, 1.6, 0.36); gl.position.set(s * (o.w / 2 + 0.16), 0.4 + o.h * 0.58, 0); G.add(gl);
    VILLAGE_FX.lanterns.push({ mat: gl.material, base: 0.36, ph: Math.random() * 6 });
  });
  /* door lantern */
  const dLan = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), toonMat(0xfff0b0, { emissive: 0xffc84a, emissiveIntensity: 1.5 })); dLan.position.set(0.85, 1.85, o.d / 2 + 0.28); G.add(dLan);
  const dGl = glowSprite(0xffd27a, 1.7, 0.5); dGl.position.copy(dLan.position); G.add(dGl);
  VILLAGE_FX.lanterns.push({ mat: dGl.material, base: 0.5, ph: Math.random() * 6 });
  /* chimney + smoke */
  if (o.chimney) {
    const cx = o.w * 0.3, cz = -o.d * 0.2;
    box(0.62, 1.5, 0.62, wallD, cx, 0.4 + o.h + o.roofH * 0.55, cz);
    box(0.8, 0.18, 0.8, wallM, cx, 0.4 + o.h + o.roofH * 0.55 + 0.82, cz);
    VILLAGE_FX.smoke.push({ x: o.x + Math.cos(o.ry || 0) * cx - Math.sin(o.ry || 0) * cz, y: y + 0.4 + o.h + o.roofH * 0.55 + 1.0, z: o.z + Math.sin(o.ry || 0) * cx + Math.cos(o.ry || 0) * cz, t: Math.random() * 0.4, big: o.forge ? 1 : 0 });
  }
  /* hanging sign with Korean text */
  if (o.sign) {
    const tx = makeSignTex(Array.isArray(o.sign) ? o.sign : [o.sign], o.signBg || '#7a5230', o.signFg || '#fff2d0', 256);
    const sm = new THREE.MeshBasicMaterial({ map: tx, transparent: false });
    const board = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.1), sm); board.position.set(0, 0.4 + o.h - 0.55, o.d / 2 + 0.5); G.add(board);
    const rod = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.1, 0.1), wallD); rod.position.set(0, 0.4 + o.h + 0.02, o.d / 2 + 0.5); G.add(rod);
  }
  staticRoot.add(G);
  /* v8: one oriented box collider matching the rendered walls + stone footing (w+0.3 × d+0.3) — two small circles used to leave
     the wall corners unguarded, so the hero could walk straight into a house corner */
  addBoxCollider(o.x, o.z, o.w / 2 + 0.16, o.d / 2 + 0.16, o.ry || 0);
  VILLAGE_HOUSES.push({ x: o.x, z: o.z, w: o.w, d: o.d, h: o.h, roofH: o.roofH });
  return G;
}
function makeLanternPost(x, z, color) {
  const y = floorY(x, z);
  const g = new THREE.Group(); g.position.set(x, y, z);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 2.3, 6), toonTexMat(0x8a5e38, 'wood', 1)); post.position.y = 1.15; post.castShadow = true; g.add(post);
  const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), toonMat(0xfff0b0, { emissive: color || 0xffc84a, emissiveIntensity: 1.6 })); head.position.y = 2.5; g.add(head);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.24, 4), toonMat(0x5a4630)); cap.position.y = 2.78; cap.rotation.y = Math.PI / 4; g.add(cap);
  const gl = glowSprite(color || 0xffc84a, 2.0, 0.5); gl.position.y = 2.5; g.add(gl);
  staticRoot.add(g);
  addCollider(x, z, 0.28);
  VILLAGE_FX.lanterns.push({ mat: gl.material, base: 0.5, ph: Math.random() * 6 });
  return g;
}
function makeSignPost(x, z, ry, lines, w) {
  const y = floorY(x, z);
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry || 0;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 2.1, 6), toonTexMat(0x8a5e38, 'wood', 1)); post.position.y = 1.05; post.castShadow = true; g.add(post);
  const tx = makeSignTex(lines, '#8a5c34', '#fff2d0', w || 320);
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.78, 0.1), [toonMat(0x8a5c34), toonMat(0x8a5c34), toonMat(0x8a5c34), toonMat(0x8a5c34), new THREE.MeshBasicMaterial({ map: tx }), new THREE.MeshBasicMaterial({ map: tx })]);
  board.position.y = 1.95; board.castShadow = true; g.add(board);
  staticRoot.add(g);
  /* v13: the board is 1.9 × 0.78 at head height — cover the whole post+board footprint (was a r=0.25 circle) */
  addBoxCollider(x, z, 0.99, 0.12, ry || 0);
  addCollider(x, z, 0.26);
  return g;
}
(function buildVillage() {
  const y0 = 0.045;
  /* --- 원형 대리석 광장 --- */
  const plazaMat = toonTexMat(0xf0f2ea, 'marbleTile', 5, { emissive: 0x1a2230, emissiveIntensity: 0.06 });
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(VILLAGE.plazaR, 48), plazaMat);
  plaza.rotation.x = -Math.PI / 2; plaza.position.set(VILLAGE.spawnX, y0, VILLAGE.spawnZ); plaza.receiveShadow = true; staticRoot.add(plaza);
  const border = new THREE.Mesh(new THREE.RingGeometry(VILLAGE.plazaR - 0.05, VILLAGE.plazaR + 0.55, 56), toonTexMat(0xd8c690, 'brass', 2, { emissive: 0x4a3608, emissiveIntensity: 0.35, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  border.rotation.x = -Math.PI / 2; border.position.set(VILLAGE.spawnX, y0 + 0.02, VILLAGE.spawnZ); staticRoot.add(border);
  /* v8: stone retaining skirt — the south rim of the plaza overhangs the creek; this closes the gap between the slab
     and the creek bed so the disc never floats and the creek never shows under the floor */
  {
    const skirtH = 1.95;
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(SLAB_PLAZA_OUTER, SLAB_PLAZA_OUTER + 0.12, skirtH, 64, 1, true), toonTexMat(0xaab4cc, 'stone', 2));
    skirt.position.set(VILLAGE.spawnX, y0 + 0.005 - skirtH / 2, VILLAGE.spawnZ);
    skirt.receiveShadow = true; staticRoot.add(skirt);
    const skirtTrim = new THREE.Mesh(new THREE.TorusGeometry(SLAB_PLAZA_OUTER + 0.01, 0.05, 6, 64), toonTexMat(0xcbb679, 'brass', 2, { emissive: 0x3a2a08, emissiveIntensity: 0.3 }));
    skirtTrim.rotation.x = Math.PI / 2; skirtTrim.position.set(VILLAGE.spawnX, y0 - 0.02, VILLAGE.spawnZ); staticRoot.add(skirtTrim);
  }
  /* v8: rim guard — where the plaza edge stands above lower ground (the creek), stop the hero right at the brass curb so they
     can stand on the ring but never step off into the water column / clip the skirt. Flush ground (north/east/west) stays open. */
  {
    const rimR = SLAB_PLAZA_OUTER;          /* 9.35 = outer edge of the brass ring */
    const NG = 200;
    for (let k = 0; k < NG; k++) {
      const a = k / NG * TAU;
      const ex = Math.cos(a), ez = Math.sin(a);
      const tx = VILLAGE.spawnX + ex * (rimR + 0.15), tz = VILLAGE.spawnZ + ez * (rimR + 0.15);
      if (terrainMeshH(tx, tz) > 0.065 - 0.30) continue;          /* ground nearly flush with the plaza → free to walk off */
      const gx = VILLAGE.spawnX + ex * (rimR + 0.17), gz = VILLAGE.spawnZ + ez * (rimR + 0.17);
      if (Math.abs(gx - VILLAGE.spawnX) < 2.05 && gz < VILLAGE.spawnZ) continue;   /* v13: south gap widened to fit the 남문 게이트 (pillars at ±2.35) */
      addCollider(gx, gz, 0.05, undefined, 0.9);      /* only at kerb height: a jump (apex > 0.9) can still hop over the rim, gliding above passes free */
    }
  }
  /* compass rose inlay */
  const roseM = new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, fog: false });
  const rose = new THREE.Mesh(new THREE.RingGeometry(2.5, 2.9, 40), roseM); rose.rotation.x = -Math.PI / 2; rose.position.set(VILLAGE.spawnX, y0 + 0.03, VILLAGE.spawnZ); staticRoot.add(rose);
  for (let k = 0; k < 8; k++) {
    const a = k / 8 * TAU;
    const ray = new THREE.Mesh(new THREE.PlaneGeometry(0.2, k % 2 ? 2.2 : 3.6), roseM);
    ray.rotation.x = -Math.PI / 2; ray.rotation.z = -a; ray.position.set(VILLAGE.spawnX + Math.cos(a) * (k % 2 ? 4.4 : 5.2), y0 + 0.03, VILLAGE.spawnZ + Math.sin(a) * (k % 2 ? 4.4 : 5.2));
    staticRoot.add(ray);
  }
  /* --- 중앙 수호 석상 (별빛 기사의 석상) --- */
  (function buildStatue() {
    const sx = -7.7, sz = 20.2, sy = floorY(sx, sz);
    const g = new THREE.Group(); g.position.set(sx, sy, sz); g.rotation.y = 0.55;
    const stM = toonTexMat(0xd4dcee, 'marble', 1.5), stD = toonTexMat(0x9aa6c4, 'stone', 1.5), gd = toonMat(0xffd86b, { emissive: 0x6b4a12, emissiveIntensity: 0.5 });
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.4, 1.1, 8), stD); ped.position.y = 0.55; ped.castShadow = true; ped.receiveShadow = true; g.add(ped);
    const ped2 = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.1, 0.24, 8), stM); ped2.position.y = 1.22; g.add(ped2);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.25, 0.62), stM); body.position.y = 1.95; body.castShadow = true; g.add(body);
    const chest = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), gd); chest.position.set(0, 2.15, 0.34); chest.scale.set(1, 1.25, 0.4); g.add(chest);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), stM); head.position.y = 2.86; head.castShadow = true; g.add(head);
    const helm = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.55, 6), stD); helm.position.y = 3.24; g.add(helm);
    [-1, 1].forEach(function (s) {
      const pd = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), stD); pd.position.set(s * 0.66, 2.42, 0); pd.scale.set(1.05, 0.75, 1); g.add(pd);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.95, 0.28), stM); arm.position.set(s * 0.62, 1.85, 0.12); arm.rotation.x = -0.5; g.add(arm);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.15, 0.36), stD); leg.position.set(s * 0.24, 1.5, 0); g.add(leg);
    });
    /* sword planted downward in front */
    const sw = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.7, 0.07), toonTexMat(0xdfe8f8, 'marble', 1)); sw.position.set(0, 1.75, 0.46); sw.rotation.x = 0.12; g.add(sw);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 0.14), gd); guard.position.set(0, 2.52, 0.56); g.add(guard);
    const gl = glowSprite(0xffe08a, 2.4, 0.4); gl.position.set(0, 2.2, 0.5); g.add(gl);
    staticRoot.add(g);
    addCollider(sx, sz, 1.42);        /* v8: stone pedestal base r 1.4 */
    VILLAGE_FX.lanterns.push({ mat: gl.material, base: 0.4, ph: 1.7 });
  })();
  /* --- 우물 (회복의 샘 옆) --- */
  (function buildWell() {
    const wx = 11.1, wz = 32.2, wy = floorY(wx, wz);
    const g = new THREE.Group(); g.position.set(wx, wy, wz);
    const stM = toonTexMat(0xb6c0d8, 'stone', 1.5), stD = toonTexMat(0x7f8aa8, 'stone', 1.5), wd = toonTexMat(0xa87848, 'wood', 1.2);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.28, 1.42, 0.95, 14), stM); ring.position.y = 0.475; ring.castShadow = true; ring.receiveShadow = true; g.add(ring);
    const water = new THREE.Mesh(new THREE.CircleGeometry(1.05, 20), new THREE.MeshBasicMaterial({ color: 0x4fc8f0, transparent: true, opacity: 0.75 })); water.rotation.x = -Math.PI / 2; water.position.y = 0.86; g.add(water);
    [-1, 1].forEach(function (s) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.3, 0.16), wd); p.position.set(s * 1.15, 1.6, 0); p.castShadow = true; g.add(p); });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.16, 0.2), wd); beam.position.y = 2.74; g.add(beam);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.1, 1.1, 4), toonTexMat(0xd06a52, 'wood', 1)); roof.position.y = 3.42; roof.rotation.y = Math.PI / 4; roof.castShadow = true; g.add(roof);
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 5), toonMat(0xe6d6ae)); rope.position.y = 2.15; g.add(rope);
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.28, 8), wd); bucket.position.y = 1.55; g.add(bucket);
    const gl = glowSprite(0x7fe0ff, 1.8, 0.36); gl.position.y = 0.95; g.add(gl);
    staticRoot.add(g);
    addCollider(wx, wz, 1.5);
  })();
  /* --- 모닥불 (campfire) --- */
  (function buildCampfire() {
    const fx = -9.9, fz = 31.9, fy = floorY(fx, fz);
    const g = new THREE.Group(); g.position.set(fx, fy, fz);
    for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 0), toonTexMat(0x8a8a96, 'stone', 1)); st.position.set(Math.cos(a) * 0.78, 0.14, Math.sin(a) * 0.78); st.scale.y = 0.7; g.add(st); }
    for (let k = 0; k < 3; k++) { const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.1, 6), toonTexMat(0x7a5634, 'wood', 1)); lg.rotation.z = Math.PI / 2 - 0.25; lg.rotation.y = k * 1.05; lg.position.y = 0.22; g.add(lg); }
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.9, 6), toonMat(0xffb04a, { emissive: 0xff7a1a, emissiveIntensity: 1.8 })); flame.position.y = 0.72; g.add(flame);
    const gl = glowSprite(0xffa63c, 3.2, 0.55); gl.position.y = 0.85; g.add(gl);
    const light = new THREE.PointLight(0xffb060, 0.9, 14, 2); light.position.y = 1.2; g.add(light);
    staticRoot.add(g);
    addCollider(fx, fz, 1.05);        /* v8: fire stones reach r 1.04 */
    VILLAGE_FX.fires.push({ x: fx, y: fy + 0.7, z: fz, flame: flame, gl: gl, light: light, t: 0 });
  })();
  /* --- 건물 4동 --- */
  buildHouse({ x: -26.1, z: 42.5, ry: 0.35, w: 5.8, d: 4.8, h: 3.1, roofH: 2.5, wall: 0xeee6d0, wallTex: 'marble', trim: 0x8a6238, roof: 0x3f8f8a, roofTex: 'wood', chimney: true, sign: ['촌장의 집'], signBg: '#3f6f6a' });
  buildHouse({ x: 22.5, z: 47.5, ry: -0.25, w: 7.0, d: 5.4, h: 3.7, roofH: 2.9, wall: 0xf0d6ac, wallTex: 'wood', trim: 0x7a5230, roof: 0xc65a48, roofTex: 'wood', chimney: true, sign: ['여관', '바람의 휴식처'], signBg: '#8a3a2c' });
  buildHouse({ x: 44.5, z: 20.5, ry: -0.75, w: 5.4, d: 4.6, h: 2.9, roofH: 2.1, wall: 0x9892a0, wallTex: 'stone', trim: 0x5a4638, roof: 0x4a4454, roofTex: 'wood', chimney: true, forge: true, sign: ['대장장이'], signBg: '#4a4454' });
  buildHouse({ x: -41.4, z: 18.2, ry: 0.95, w: 4.8, d: 4.2, h: 2.7, roofH: 2.0, wall: 0xe8d6b6, wallTex: 'stone', trim: 0x86603a, roof: 0x4f9a6a, roofTex: 'wood', chimney: true });
  /* v8: 확장 마을 신규 건물 2동 — 여행자의 상회(동쪽) · 별빛 서당(서북쪽) */
  buildHouse({ x: 33.5, z: 14.5, ry: -0.42, w: 6.2, d: 5.0, h: 3.2, roofH: 2.4, wall: 0xf0e2c0, wallTex: 'wood', trim: 0x7a5230, roof: 0x4a6ab0, roofTex: 'wood', chimney: true, sign: ['여행자의 상회'], signBg: '#35508a' });
  buildHouse({ x: -30.5, z: 38.8, ry: 0.62, w: 5.4, d: 4.8, h: 3.0, roofH: 2.3, wall: 0xe6dcc8, wallTex: 'stone', trim: 0x6a5a48, roof: 0x6a5ab8, roofTex: 'wood', chimney: true, sign: ['별빛 서당'], signBg: '#4a4088' });
  /* --- 대장간 소품: 화덕 · 모루 · 무기 거치대 --- */
  (function buildForgeProps() {
    const bx = 40.5, bz = 23.8, by = floorY(bx, bz);
    const g = new THREE.Group(); g.position.set(bx, by, bz);
    const stone = toonTexMat(0x7a7684, 'stone', 1.2);
    const forge = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.0, 1.1), stone); forge.position.y = 0.5; forge.castShadow = true; g.add(forge);
    const coal = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.18, 0.8), toonMat(0xff8a3c, { emissive: 0xff5a14, emissiveIntensity: 1.9 })); coal.position.y = 1.05; g.add(coal);
    const fgl = glowSprite(0xff8a3c, 2.4, 0.55); fgl.position.y = 1.2; g.add(fgl);
    const anvilB = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, 0.3), toonMat(0x3a3c48)); anvilB.position.set(1.5, 0.72, 0.3); g.add(anvilB);
    const anvilT = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.2, 0.34), toonMat(0x4a4c5a)); anvilT.position.set(1.5, 0.98, 0.3); g.add(anvilT);
    const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.36, 0.55, 8), toonTexMat(0x8a5e38, 'bark', 1)); stump.position.set(1.5, 0.27, 0.3); g.add(stump);
    const rack = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 0.16), toonTexMat(0x8a5e38, 'wood', 1)); rack.position.set(0.4, 1.7, -1.3); g.add(rack);
    [-0.4, 0.1, 0.6].forEach(function (ox) { const bl = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.25, 0.05), toonMat(0xd6dcec, { emissive: 0x4a6a9a, emissiveIntensity: 0.3 })); bl.position.set(0.4 + ox - 0.2, 1.15, -1.3); g.add(bl); });
    staticRoot.add(g);
    addCollider(bx, bz, 0.95);
  })();
  /* --- 소품: 수레 · 나무통 · 상자 · 벤치 --- */
  (function buildVillageProps() {
    const wood = toonTexMat(0xb07c4a, 'wood', 1), woodD = toonTexMat(0x8a5e38, 'wood', 1);
    function barrel(x, z) { const y = floorY(x, z); const m = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.44, 0.9, 10), wood); m.position.set(x, y + 0.45, z); m.castShadow = true; staticRoot.add(m); const rim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 5, 12), toonMat(0x5a5c6a)); rim.rotation.x = Math.PI / 2; rim.position.set(x, y + 0.68, z); staticRoot.add(rim); addCollider(x, z, 0.46); }
    function crate(x, z, s) { const y = floorY(x, z); const rot = (x * 7 % 1) * 0.6; const m = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), woodD); m.position.set(x, y + s / 2, z); m.rotation.y = rot; m.castShadow = true; staticRoot.add(m); addBoxCollider(x, z, s * 0.52, s * 0.52, rot); }
    barrel(26.5, 42.5); barrel(27.6, 43.4); crate(18.0, 43.6, 0.75); crate(16.9, 42.8, 0.6); crate(46.6, 18.6, 0.7); barrel(47.2, 16.4); crate(29.4, 12.0, 0.7); barrel(30.3, 12.8);
    /* cart near inn */
    const cx = 13.0, cz = 50.0, cy = floorY(cx, cz);
    const cart = new THREE.Group(); cart.position.set(cx, cy, cz); cart.rotation.y = 0.5;
    const bed = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.2, 1.15), wood); bed.position.y = 0.72; bed.castShadow = true; cart.add(bed);
    [-1, 1].forEach(function (s) { const side = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.42, 0.1), woodD); side.position.set(0, 0.98, s * 0.55); cart.add(side); const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.14, 14), woodD); wh.rotation.x = Math.PI / 2; wh.position.set(0.1, 0.44, s * 0.72); cart.add(wh); });
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.2), woodD); handle.position.set(1.35, 0.78, 0); cart.add(handle);
    staticRoot.add(cart); addBoxCollider(cx, cz, 1.42, 0.82, 0.5);   /* v8: bed 2.1×1.15 + wheels + handle */
    /* bench */
    const bx = -5.6, bz = 36.9, by = floorY(bx, bz);
    const bench = new THREE.Group(); bench.position.set(bx, by, bz); bench.rotation.y = -0.3;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 0.55), wood); seat.position.y = 0.48; seat.castShadow = true; bench.add(seat);
    [-0.78, 0.78].forEach(function (ox) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.48, 0.5), woodD); leg.position.set(ox, 0.24, 0); bench.add(leg); });
    staticRoot.add(bench); addBoxCollider(bx, bz, 0.98, 0.31, -0.3);   /* v8: seat 1.9×0.55 */
    /* wooden fence arcs along the village south rim with gaps */
    const postM = woodD;
    for (let k = 0; k < 46; k++) {
      const a = k / 46 * TAU;
      const da = ((a + Math.PI) % TAU) - Math.PI;
      /* gaps: north path (a≈ -90°), east/west roads (~ -15°, ~ -165°), south ~ +90° */
      const deg = a * 180 / Math.PI;
      if (Math.abs(deg - 270) < 16 || Math.abs(deg - 345) < 12 || Math.abs(deg - 195) < 12 || Math.abs(deg - 90) < 10) continue;
      const rr = VILLAGE.r - 0.8;
      const x = VILLAGE.x + Math.cos(a) * rr, z = VILLAGE.z + Math.sin(a) * rr;
      if (pathDist(x, z) < 3.4) continue;
      const y = floorY(x, z);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.0, 0.18), postM); post.position.set(x, y + 0.5, z); post.rotation.y = -a; post.castShadow = true; staticRoot.add(post);
      addCollider(x, z, 0.2);
      if (k % 2 === 0) {
        const a2 = (k + 1) / 46 * TAU, deg2 = a2 * 180 / Math.PI;
        if (Math.abs(deg2 - 270) < 16 || Math.abs(deg2 - 345) < 12 || Math.abs(deg2 - 195) < 12 || Math.abs(deg2 - 90) < 10) continue;
        const x2 = VILLAGE.x + Math.cos(a2) * rr, z2 = VILLAGE.z + Math.sin(a2) * rr;
        const len = Math.hypot(x2 - x, z2 - z);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.1, 0.08), postM); rail.position.set((x + x2) / 2, y + 0.72, (z + z2) / 2); rail.rotation.y = -Math.atan2(z2 - z, x2 - x); staticRoot.add(rail);
        /* v13: fence rail collider — the fence now truly encloses the village (only the 4 gaps are open) */
        addBoxCollider((x + x2) / 2, (z + z2) / 2, len / 2 + 0.05, 0.14, -Math.atan2(z2 - z, x2 - x), y - 0.3, y + 1.15);
      }
    }
    /* flower beds around plaza rim */
    const flCols = [0xff8fb0, 0xffe27a, 0xb69bff, 0xffa66a, 0x8fe8ff];
    for (let k = 0; k < 30; k++) {
      const a = k / 30 * TAU + 0.17;
      const rr = VILLAGE.plazaR + 1.1;
      const x = VILLAGE.spawnX + Math.cos(a) * rr, z = VILLAGE.spawnZ + Math.sin(a) * rr;
      if (pathDist(x, z) < 2.2) continue;
      const y = floorY(x, z);
      for (let q = 0; q < 3; q++) {
        const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 0), toonMat(flCols[(k + q) % flCols.length], { emissive: 0x221110, emissiveIntensity: 0.2 }));
        f.position.set(x + Math.cos(k + q * 2.1) * 0.3, y + 0.3, z + Math.sin(k + q * 2.1) * 0.3); staticRoot.add(f);
      }
    }
  })();
  /* --- 안내 표지판 & 유도 등불 (v7: 다리 건너 남동쪽 등대 성채 · 남쪽 별빛 제단 길) --- */
  makeSignPost(16.4, 33.2, 0.15, ['🏰 등대 성채 ↓ 남쪽'], 320);
  makeSignPost(-16.4, 29.6, -0.15, ['← 수정 협곡'], 300);
  makeSignPost(6.6, 20.4, 0.4, ['↓ 성채 · 별빛 제단'], 320);
  makeSignPost(-4.8, 38.6, 0.1, ['🏹 훈련장 · 연병장 →'], 300);
  const eastPath = [[16.0, -8.2], [24.0, -13.8], [32.0, -21.2], [39.0, -28.5], [45.5, -35.2]];
  eastPath.forEach(function (p, i) {
    const px = 0.66, pz = 0.75;
    const s = i % 2 ? 2.6 : -2.6;
    makeLanternPost(p[0] + px * s, p[1] + pz * s, 0xffd27a);
  });
  /* stone road slabs from the creek bridge to the citadel (v7: flush with the ground so feet never sink) */
  (function stoneRoad() {
    const pts = [[1.6, 2.6], [6.5, -1.2], [11.0, -4.4], [14.4, -6.9], [20.5, -11.3], [26.5, -15.7], [32.5, -20.8], [38.5, -27.3], [44.0, -33.7], [48.5, -37.6]];
    const roadMat = toonTexMat(0xdcd8c8, 'stone', 1.4);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const sub = Math.max(1, Math.ceil(segLen / 0.95));   /* v7: short slabs follow the terrain so feet never sink */
      for (let k = 0; k < sub; k++) {
        const t0 = k / sub, t1 = (k + 1) / sub, tm = (t0 + t1) / 2;
        const mx = a[0] + (b[0] - a[0]) * tm, mz = a[1] + (b[1] - a[1]) * tm;
        const len = segLen / sub;
        const y = floorY(mx, mz);
        const slab = new THREE.Mesh(new THREE.BoxGeometry(len + 0.03, 0.08, 2.5), roadMat);
        slab.position.set(mx, y - 0.022, mz); slab.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]); slab.receiveShadow = true; staticRoot.add(slab);
      }
    }
  })();
  /* lanterns along north path to bridge & west road */
  [[-3.2, 18.2, 0xffd27a], [3.4, 6.6 - 3.4, 0xffd27a]].forEach(function (p) { if (pathDist(p[0], p[1]) > 1.6) makeLanternPost(p[0], p[1], p[2]); });
  makeLanternPost(-4.4, 27.4, 0xffd27a); makeLanternPost(4.4, 27.4, 0xffd27a);
  makeLanternPost(-17.5, 25.2, 0xffd27a); makeLanternPost(-27.5, 26.6, 0xffd27a);
  /* v8: 확장 마을 도로변 등불 — 남쪽 다리길 · 북쪽 주거가 · 동쪽 대장간길 · 서쪽 서당길 */
  [[-7.4, 14.6], [7.4, 14.6], [-20.5, 41.5], [20.5, 42.0], [34.0, 33.5], [38.5, 28.0], [-27.0, 31.5], [-44.0, 27.5], [39.0, 12.0], [-13.0, 52.0], [13.0, 54.5], [-45.0, 24.0]].forEach(function (q) { makeLanternPost(q[0], q[1], 0xffd27a); });
  /* --- 마을 출구 아치 (동쪽 · 등대 성채 길) + 꽃·덩굴 장식 --- */
  (function villageArch() {
    const ax = 17.6, az = 25.8, a = Math.atan2(0.225, 0.974);
    const px = -Math.sin(a), pz = Math.cos(a);
    const wd = toonTexMat(0xa87848, 'wood', 1.5), st = toonTexMat(0xd6d2c2, 'marbleTile', 1.5);
    [-3.1, 3.1].forEach(function (s) {
      const x = ax + px * s, z = az + pz * s, y = floorY(x, z);
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.55, 4.4, 0.55), st); pil.position.set(x, y + 2.2, z); pil.rotation.y = -a; pil.castShadow = true; staticRoot.add(pil);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.5, 0.72), wd); post.position.set(x, y + 0.25, z); post.rotation.y = -a; staticRoot.add(post);
      addCollider(x, z, 0.5);
      for (let q = 0; q < 4; q++) { const fl = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 0), toonMat([0xff8fb0, 0xffe27a, 0xb69bff, 0x8fe8ff][q], { emissive: 0x221111, emissiveIntensity: 0.2 })); fl.position.set(x + px * (s > 0 ? 0.2 : -0.2) * q * 0.5, y + 1.2 + q * 0.75, z + pz * (s > 0 ? 0.2 : -0.2) * q * 0.5); staticRoot.add(fl); }
      const lg = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), toonMat(0xfff0b0, { emissive: 0xffc84a, emissiveIntensity: 1.5 })); lg.position.set(x, y + 3.5, z); staticRoot.add(lg);
      const gg = glowSprite(0xffd27a, 2.2, 0.5); gg.position.set(x, y + 3.5, z); staticRoot.add(gg);
    });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.55, 0.6), wd); const ay = floorY(ax, az); beam.position.set(ax, ay + 4.6, az); beam.rotation.y = -a + Math.PI / 2; beam.castShadow = true; staticRoot.add(beam);
    const signTex = makeSignTex(['바람의 마을  ·  Windrest'], '#7a5230', '#fff2d0', 512);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.95, 0.14), [wd, wd, wd, wd, new THREE.MeshBasicMaterial({ map: signTex }), new THREE.MeshBasicMaterial({ map: signTex })]); sign.position.set(ax, ay + 5.35, az); sign.rotation.y = -a + Math.PI / 2; staticRoot.add(sign);
  })();
  /* --- v8: 훈련장 연병장 & 마을 연못 (확장된 마을 북동/서북) --- */
  (function buildDrillYard() {
    const dx = 25.5, dz = 56.5, dy = 0.05;
    const g = new THREE.Group(); g.position.set(dx, dy, dz); staticRoot.add(g);
    const dirtMat = toonTexMat(0xc9b48a, 'sand', 3);
    const yard = new THREE.Mesh(new THREE.CircleGeometry(8.4, 40), dirtMat); yard.rotation.x = -Math.PI / 2; yard.position.y = 0.012; yard.receiveShadow = true; g.add(yard);
    const rimM = new THREE.Mesh(new THREE.RingGeometry(8.2, 8.7, 48), toonTexMat(0xd8c690, 'brass', 2)); rimM.rotation.x = -Math.PI / 2; rimM.position.y = 0.02; g.add(rimM);
    /* wooden palisade posts & rails around the yard (gap on the south-west entrance) */
    const postM = toonTexMat(0x8a5e38, 'wood', 1), railM = toonTexMat(0xa87848, 'wood', 1);
    const NP = 22;
    for (let k = 0; k < NP; k++) {
      const a = k / NP * TAU;
      const deg = ((a * 180 / Math.PI) + 360) % 360;
      if (deg > 185 && deg < 262) continue;   /* entrance facing the plaza */
      const px = dx + Math.cos(a) * 8.45, pz = dz + Math.sin(a) * 8.45;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 1.15, 6), postM); post.position.set(px, dy + 0.55, pz); post.castShadow = true; staticRoot.add(post);
      addCollider(px, pz, 0.2);
      const a2 = (k + 1) / NP * TAU, deg2 = ((a2 * 180 / Math.PI) + 360) % 360;
      if (deg2 > 185 && deg2 < 262) continue;
      const px2 = dx + Math.cos(a2) * 8.45, pz2 = dz + Math.sin(a2) * 8.45;
      const len = Math.hypot(px2 - px, pz2 - pz);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.1, 0.09), railM); rail.position.set((px + px2) / 2, dy + 0.86, (pz + pz2) / 2); rail.rotation.y = -Math.atan2(pz2 - pz, px2 - px); staticRoot.add(rail);
      addBoxCollider((px + px2) / 2, (pz + pz2) / 2, len / 2 + 0.05, 0.14, -Math.atan2(pz2 - pz, px2 - px));   /* v13: palisade rail collider (posts alone left 2 m gaps) */
    }
    /* weapon rack + banners + camp brazier */
    const rack = new THREE.Group(); rack.position.set(dx, dy, dz - 5.6); staticRoot.add(rack);
    const rackBar = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 0.2), railM); rackBar.position.y = 1.7; rack.add(rackBar);
    [-1.5, 1.5].forEach(function (sx) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.8, 0.18), postM); p.position.set(sx, 0.9, 0); rack.add(p); });
    for (let i = 0; i < 4; i++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.5, 0.06), toonMat(0xd6dcec, { emissive: 0x4a6a9a, emissiveIntensity: 0.3 })); bl.position.set(-0.9 + i * 0.6, 1.0, 0.08); bl.rotation.z = 0.12 - i * 0.06; rack.add(bl); }
    addBoxCollider(dx, dz - 5.6, 1.85, 0.3, 0);
    const fl = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.9, 8), toonMat(0x7a7684)); fl.position.set(dx - 5.2, dy + 0.45, dz + 3.6); staticRoot.add(fl);
    const fb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 0), toonMat(0xffb04a, { emissive: 0xff7a1a, emissiveIntensity: 1.8 })); fb.position.set(dx - 5.2, dy + 1.1, dz + 3.6); staticRoot.add(fb);
    addCollider(dx - 5.2, dz + 3.6, 0.5);
    animators.push(function (t) { const s = 1 + Math.sin(t * 12) * 0.12; fb.scale.set(s, 1.2 + Math.sin(t * 17) * 0.2, s); });
    /* 훈련장 안내 표지판 (허수아비 상호작용은 makeDummy가 담당) */
  })();
  (function buildVillagePond() {
    const px = -35.5, pz = 57.0, py = floorY(px, pz);
    const g = new THREE.Group(); g.position.set(px, py, pz); staticRoot.add(g);
    const edging = new THREE.Mesh(new THREE.RingGeometry(5.0, 6.2, 44), toonTexMat(0xb9c2d6, 'stone', 2)); edging.rotation.x = -Math.PI / 2; edging.position.y = 0.03; edging.receiveShadow = true; g.add(edging);
    const water = new THREE.Mesh(new THREE.CircleGeometry(5.05, 40), makeWaterMat({ deep: 0x2f8fe0, shallow: 0x86d9ff, band: 1.3, spark: 0.8, foam: 0.2, fade: 0 }));
    water.rotation.x = -Math.PI / 2; water.position.y = 0.085; water.renderOrder = 2; g.add(water);
    /* rim stones + lily pads + reeds */
    const stoneM = toonMat(0x9aa6c2), stoneD = toonMat(0x7f8aa8), padM = toonMat(0x4fb86a);
    for (let k = 0; k < 14; k++) { const a = k / 14 * TAU + 0.2; const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38 + (k % 3) * 0.1, 0), k % 2 ? stoneM : stoneD); st.position.set(Math.cos(a) * 5.7, 0.2, Math.sin(a) * 5.7); st.scale.y = 0.6; st.rotation.y = a; st.castShadow = true; g.add(st); }
    for (let k = 0; k < 6; k++) { const a = k * 1.7 + 0.4, rr = 1.6 + (k % 3) * 1.1; const pad = new THREE.Mesh(new THREE.CircleGeometry(0.55 + (k % 2) * 0.2, 10), padM); pad.rotation.x = -Math.PI / 2; pad.position.set(Math.cos(a) * rr, 0.1, Math.sin(a) * rr); g.add(pad); }
    for (let k = 0; k < 5; k++) { const a = 2.2 + k * 0.35; const rd = new THREE.Mesh(new THREE.ConeGeometry(0.06, 1.1 + (k % 2) * 0.4, 5), toonMat(0x5a9a5a)); rd.position.set(Math.cos(a) * 5.5, 0.55, Math.sin(a) * 5.5); g.add(rd); }
  })();
  /* --- NPC 3명 (마을) --- */
  makeVillager({ id: 'aldric', name: '촌장 알드릭', role: '바람의 마을 촌장', x: -5.8, z: 31.0, yaw: 2.3, body: 0x3f6fb8, accent: 0xf0c45c, hair: 0xe2e4ec, hat: 'circlet', prop: 'staff', orbColor: 0xffe08a });
  makeVillager({ id: 'bron', name: '대장장이 브론', role: '무기 연마', x: 39.8, z: 27.4, yaw: -1.2, body: 0x9a4e2e, accent: 0x4a3a30, hair: 0x3a2a1e, hat: 'band', prop: 'hammer' });
  makeVillager({ id: 'ella', name: '치유사 엘라', role: '회복의 샘지기', x: 15.0, z: 34.6, yaw: 2.6, body: 0x5fc890, accent: 0xfff0c8, hair: 0xf0d070, hat: 'hood', prop: 'staff', orbColor: 0x8bf5a8 });
  /* --- NPC 5명 (필드 · 던전 입구) --- */
  makeVillager({ id: 'theo', name: '부상당한 경비병 테오', role: '등대 성채 수비대', x: 35.5, z: -23.5, yaw: -1.3, body: 0x4a6aa8, accent: 0xb8c4de, hair: 0x6a5a4a, prop: 'sword', parent: staticRoot,
    bossKey: 'citadel', namedKey: '등대 성채의 정예 기사 · 발드란',
    past: '나도 성문을 지키던 경비병인데… 발드란에게 패하고 나서야 그가 괴로워하는 걸 알았어.',
    hint: '성채의 정예 기사 발드란은 방패를 크게 휘두른 뒤 반드시 숨을 고른다. 그 틈을 노려라.',
    thanks: '고맙습니다, 여행자여. 등대에 다시 바람이 불어요.' });
  makeVillager({ id: 'mira', name: '탐험가 미라', role: '설산 · 산호 갈림길', x: 8.4, z: -214.6, yaw: 3.1, body: 0x6a5fb8, accent: 0xffd86b, hair: 0xc8563a, hat: 'cone', prop: 'basket', parent: biomeGroups.frost,
    bossKey: 'frost', namedKey: '동결 수호자 · 서리 파수꾼',
    past: '나는 평범한 탐험가지만, 언젠가 아우렐리아의 온전한 옛 지도를 다시 그리는 게 꿈이야.',
    hint: '북쪽 설산의 라그니르는 얼음 창을 쏘기 전에 눈이 붉게 빛나. 남서쪽 산호 해구에는 촉수를 휘두르는 크라켄이 잠들어 있고.',
    thanks: '서리와 심해의 노래가 잦아들었어. 이제 사막과 숲, 화산 길이 열려!' });
  makeVillager({ id: 'sera', name: '유물 학자 세라', role: '사막 오아시스', x: 224.2, z: 584.9, yaw: 0.6, body: 0xe6c36a, accent: 0x8a4a2e, hair: 0x3a2a1e, hat: 'hood', prop: 'basket', parent: biomeGroups.desert,
    bossKey: 'sunlord', namedKey: '고대 미라 제사장 · 케프리',
    past: '사막의 옛 기록에 따르면 태양 군주는 백성을 너무 사랑한 나머지 태양을 삼킨 파라오였다고 해요.',
    hint: '태양 군주는 내려찍은 뒤 잠시 굳어. 그리고 피라미드 위 제단의 상자엔 이중 도약이 필요하지.',
    thanks: '태양의 모래시계가 멈췄어요! 황금빛이 다시 별처럼 반짝입니다.' });
  makeVillager({ id: 'tomrin', name: '늙은 기공사 톰린', role: '시계탑 앞', x: 490.1, z: -233.4, yaw: -0.7, body: 0x8a7a5a, accent: 0xd2a044, hair: 0xd8d8de, hat: 'cone', prop: 'hammer', parent: biomeGroups.clock,
    bossKey: 'automaton', namedKey: '태엽 기사단장 · 크로노스',
    past: '젊은 날 나는 크로니우스와 함께 이 시계탑의 태엽을 만들었지. 녀석은 시계를 멈추지 않으려 스스로 기계가 되었어.',
    hint: '시계태엽 기사는 빠르지만 톱니가 멈추는 순간이 있지. 발코니 위 상자는 이중 도약으로만 닿아.',
    thanks: '크로니우스가 멈췄다니! 백 년 만에 시곗바늘이 다시 움직이는군.' });
  makeVillager({ id: 'ruon', name: '약초꾼 루온', role: '버섯숲 입구', x: -494.8, z: -221.5, yaw: 0.8, body: 0x5a8a6a, accent: 0xc59bff, hair: 0x2e4a3a, hat: 'hood', prop: 'basket', parent: biomeGroups.mushroom,
    bossKey: 'forestking', namedKey: '포자 정령 · 루미나',
    past: '실바누스는 나쁜 정령이 아니었어. 침식 포자가 뿌리를 물들여서 스스로를 못 이기게 된 거야.',
    hint: '정령왕은 포자를 크게 퍼뜨린 뒤 어둠 속에 몸을 숨겨. 연못가 버섯 발판 꼭대기에 보너스 상자가 숨어 있어.',
    thanks: '숲의 빛이 돌아왔어. 포자들이 평화롭게 춤추고 있구나.' });
  /* --- 마을 소리 없는 연출: 촛불/화덕 연기/등불 깜빡임/NPC 말풍선 --- */
  animators.push(function (t, dt) {
    const nearVillage = Math.hypot(P.pos.x - VILLAGE.x, P.pos.z - VILLAGE.z) < 96;
    for (let i = 0; i < VILLAGE_FX.smoke.length; i++) {
      const sm = VILLAGE_FX.smoke[i];
      sm.t -= dt;
      if (sm.t <= 0) {
        sm.t = sm.big ? 0.16 : 0.3;
        if (Math.hypot(P.pos.x - sm.x, P.pos.z - sm.z) < 90 && P.pos.y < 30) {
          const n = sm.big ? 2 : 1;
          for (let k = 0; k < n; k++) spawnP(sm.x + rand(-0.18, 0.18), sm.y, sm.z + rand(-0.18, 0.18), rand(0.1, 0.5), rand(0.8, 1.5), rand(-0.14, 0.14), rand(1.8, 3.0), sm.big ? rand(1.4, 2.2) : rand(0.9, 1.5), sm.big ? 0x8a8288 : 0xdcd8d4, -0.05, 0.25, sm.big ? 0.5 : 0.42);
        }
      }
    }
    for (let i = 0; i < VILLAGE_FX.fires.length; i++) {
      const f = VILLAGE_FX.fires[i];
      const fl = 0.5 + 0.5 * Math.sin(t * 13 + i);
      f.flame.scale.set(0.9 + fl * 0.22, 0.85 + fl * 0.4, 0.9 + fl * 0.22);
      f.gl.scale.setScalar(3.0 + fl * 0.6);
      if (f.light) f.light.intensity = 0.75 + fl * 0.35;
      f.t -= dt;
      if (f.t <= 0) { f.t = 0.12; if (nearVillage) spawnP(f.x + rand(-0.2, 0.2), f.y, f.z + rand(-0.2, 0.2), rand(-0.3, 0.3), rand(1.0, 2.2), rand(-0.3, 0.3), rand(0.5, 0.9), rand(0.6, 1.1), Math.random() < 0.5 ? 0xffb04a : 0xffe08a, -0.2, 0.4, 0.85); }
    }
    for (let i = 0; i < VILLAGE_FX.lanterns.length; i++) {
      const l = VILLAGE_FX.lanterns[i];
      l.mat.opacity = l.base * (0.82 + 0.18 * Math.sin(t * 5.2 + l.ph));
    }
    for (let i = 0; i < NPCS.length; i++) {
      const q = NPCS[i];
      const d = Math.hypot(P.pos.x - q.x, P.pos.z - q.z);
      const near = d < 9;
      q.marker.position.y = 2.55 + Math.sin(t * 2.2 + q.bubbleT) * 0.07;
      q.marker.material.opacity = near ? 1 : 0.72;
      q.vis.position.y = near ? Math.abs(Math.sin(t * 2.4 + q.bubbleT)) * 0.04 : 0;
      if (near) {
        const ty = Math.atan2(P.pos.x - q.x, P.pos.z - q.z);
        q.group.rotation.y += shortestAngle(ty - q.group.rotation.y) * Math.min(1, dt * 4);
        q.armR.rotation.x = -0.5 + Math.sin(t * 2.0 + q.bubbleT) * 0.08;
      } else {
        q.group.rotation.y += shortestAngle(q.yaw - q.group.rotation.y) * Math.min(1, dt * 2);
        q.armR.rotation.x *= 0.92;
      }
    }
    for (let i = 0; i < warpBeams.length; i++) {
      const b = warpBeams[i];
      const pulse = 0.86 + 0.14 * Math.sin(t * 1.8 + b.ph);
      b.beam.scale.set(pulse, 1, pulse); b.core.scale.set(pulse, 1, pulse);
    }
  });
})();

/* ============================================================================
   v13: 「바람의 길」 — 첫 출구(남문) · 갈림길 · 판석 대로 · 유도 랜턴/깃발/룬/빛기둥 + 바위·석벽·나무 장애물
   (1) 스폰 정면(남쪽)에 첫 목표(남문 → 다리 → 갈림길 → 별빛 제단 / 등대 성채)가 한눈에 들어오게
   (2) 열린 평원을 바위 군락 · 무너진 석벽 · 나무 군락 · 깃발로 회랑화해 "선택지 있는 갈림길"을 만들고
   (3) 새 장애물은 모두 mesh 와 1:1 로 맞는 collider 를 함께 등록한다 (v13Boulder / v13Wall / v13Tree). */
const WINDROAD = { runes: [], flags: [], beams: [] };
(function buildWindroad() {
  const rockMats = [toonMat(0x8e97b8), toonMat(0x7c86a8), toonMat(0xa3adc9)];
  function boulder(x, z, r, tint) {
    const y = floorY(x, z), t = tint || 0;
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), rockMats[t % rockMats.length]);
    m.position.set(x, y + r * 0.42, z);
    m.scale.set(1, 0.78 + (t % 3) * 0.12, 0.92 + (t % 2) * 0.12);
    m.rotation.set(0.22, (x * 1.7 + z * 0.9) % 6.28, 0.16);
    m.castShadow = true; m.receiveShadow = true; staticRoot.add(m);
    addCollider(x, z, r * 1.02);   /* 1:1 — covers the rendered dodecahedron at torso height */
    return m;
  }
  function wall(x1, z1, x2, z2, o) {
    o = o || {};
    const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz), ang = Math.atan2(dz, dx);
    const B = o.blocks || 3, hB = o.h || 1.3, thick = o.thick || 0.62;
    const segL = len / B;
    const mat = toonTexMat(o.color || 0xcfd6e6, 'stone', 1.6), matD = toonTexMat(o.dark || 0x9aa3bd, 'stone', 1.6);
    for (let i = 0; i < B; i++) {
      const t = (i + 0.5) / B, cx = x1 + dx * t, cz = z1 + dz * t;
      const broken = i === 1 || i === B - 1;
      const h = broken ? hB * 0.62 : hB + (i % 2 ? 0.12 : 0);
      const w = segL * 0.9;
      const y = floorY(cx, cz);
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, thick), i % 2 ? matD : mat);
      m.position.set(cx, y + h / 2 - 0.06, cz); m.rotation.y = -ang; m.rotation.z = (i ? 1 : -1) * 0.035;
      m.castShadow = true; m.receiveShadow = true; staticRoot.add(m);
      addBoxCollider(cx, cz, w / 2 + 0.02, thick / 2 + 0.02, -ang);
    }
  }
  function tree(x, z, type, sc) {
    const mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: GRAD });
    applyTreeWind(mat, 0.05);
    const m = new THREE.Mesh(treeGeoOf(type || 'round'), mat);
    m.position.set(x, floorY(x, z) - 0.05, z); m.rotation.y = (x * 2.3 + z) % 6.28; m.scale.setScalar(sc);
    m.castShadow = true; staticRoot.add(m);
    addCollider(x, z, 0.55 * sc);
  }
  /* ---------- ① 남문 출구 아치 (스폰 정면 · 플라자 남쪽 rim) ---------- */
  (function southGate() {
    const z0 = 10.66;
    const st = toonTexMat(0xe2e7f2, 'marbleTile', 1.5), stD = toonTexMat(0xaab2cc, 'stone', 1.5), wd = toonTexMat(0x8a5c34, 'wood', 1.5), gd = toonMat(0xffd86b, { emissive: 0x6b4a12, emissiveIntensity: 0.5 });
    const gy = floorY(0, z0);
    [-2.35, 2.35].forEach(function (x) {
      const y = floorY(x, z0);
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.66, 4.5, 0.66), st); pil.position.set(x, y + 2.25, z0); pil.castShadow = true; pil.receiveShadow = true; staticRoot.add(pil);
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.55, 1.0), stD); base.position.set(x, y + 0.27, z0); base.receiveShadow = true; staticRoot.add(base);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.3, 0.86), gd); cap.position.set(x, y + 4.62, z0); staticRoot.add(cap);
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), toonMat(0xfff0b0, { emissive: 0xffc84a, emissiveIntensity: 1.7 })); orb.position.set(x, y + 5.05, z0); staticRoot.add(orb);
      const gl = glowSprite(0xffd27a, 2.6, 0.55); gl.position.set(x, y + 5.05, z0); staticRoot.add(gl);
      VILLAGE_FX.lanterns.push({ mat: gl.material, base: 0.55, ph: x });
      addBoxCollider(x, z0, 0.5, 0.5, 0);
    });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.42, 0.5), wd); beam.position.set(0, gy + 4.3, z0); beam.castShadow = true; staticRoot.add(beam);
    const tx = makeSignTex(['남문', '등대 성채 · 별빛 제단'], '#7a4a2a', '#fff2d0', 512);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.0, 0.14), [wd, wd, wd, wd, new THREE.MeshBasicMaterial({ map: tx }), new THREE.MeshBasicMaterial({ map: tx })]);
    sign.position.set(0, gy + 5.1, z0); staticRoot.add(sign);
  })();
  /* ---------- ② 갈림길 원형 판석 광장 + 서쪽(고대 유적) 판석 대로 ---------- */
  {
    const fy = floorY(0, 2.2);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.38, 0.05, 30), toonTexMat(0xe4e6dc, 'marbleTile', 4));
    disc.position.set(0, fy, 2.2); disc.receiveShadow = true; staticRoot.add(disc);
    const ring = new THREE.Mesh(new THREE.RingGeometry(3.3, 3.62, 40), toonTexMat(0xd8c690, 'brass', 2, { emissive: 0x4a3608, emissiveIntensity: 0.3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(0, fy + 0.045, 2.2); staticRoot.add(ring);
    /* compass inlay pointing at the two branches */
    for (let k = 0; k < 2; k++) {
      const ray = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 2.1), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
      ray.rotation.x = -Math.PI / 2; ray.rotation.z = k ? 0.95 : -0.62;
      ray.position.set(k ? 0.8 : -0.72, fy + 0.05, 0.62 + 2.2); staticRoot.add(ray);
    }
  }
  function slabStrip(pts, width) {
    const roadMat = toonTexMat(0xd2cdbd, 'stone', 1.4), roadMat2 = toonTexMat(0xc4bda9, 'stone', 1.4);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const sub = Math.max(1, Math.ceil(segLen / 0.95));
      for (let k = 0; k < sub; k++) {
        const tm = (k + 0.5) / sub;
        const mx = a[0] + (b[0] - a[0]) * tm, mz = a[1] + (b[1] - a[1]) * tm;
        const y = floorY(mx, mz);
        const slab = new THREE.Mesh(new THREE.BoxGeometry(segLen / sub + 0.03, 0.08, width || 2.4), (i + k) % 2 ? roadMat : roadMat2);
        slab.position.set(mx, y - 0.022, mz); slab.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]); slab.receiveShadow = true; staticRoot.add(slab);
      }
    }
  }
  /* west branch to the old ruins — the only branch without paving in v12 */
  slabStrip([[0.4, 1.9], [-5.0, 1.5], [-11.3, -7.3]], 2.3);
  /* ---------- ③ 유도 표지판 (갈림길 · 남문) ---------- */
  makeSignPost(-4.3, 0.9, -0.55, ['← 고대 유적 · 수정 협곡'], 340);
  makeSignPost(4.6, 0.6, 0.42, ['별빛 제단 · 등대 성채 →'], 360);
  makeSignPost(-4.2, 11.6, -0.2, ['남문 · 등대 성채 가는 길'], 360);
  /* ---------- ④ 랜턴 · 깃발 · 빛기둥 · 길 위의 룬 ---------- */
  function flagPole(x, z, color, h) {
    h = h || 3.7;
    const y = floorY(x, z);
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = (x * 0.7 + z * 0.4) % 1.2 - 0.6;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, h, 6), toonTexMat(0x8a5e38, 'wood', 1)); pole.position.y = h / 2; pole.castShadow = true; g.add(pole);
    const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(1.45, -0.26); sh.lineTo(0, -0.62); sh.lineTo(0.14, -0.31); sh.closePath();
    const fm = new THREE.MeshBasicMaterial({ color: color || 0xffd86b, side: THREE.DoubleSide, transparent: true, opacity: 0.95, fog: false });
    const fl = new THREE.Mesh(new THREE.ShapeGeometry(sh), fm); fl.position.set(0.06, h - 0.1, 0); g.add(fl);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), toonMat(0xfff0b0, { emissive: 0xffc84a, emissiveIntensity: 1.4 })); orb.position.y = h + 0.06; g.add(orb);
    staticRoot.add(g);
    addCollider(x, z, 0.2);
    WINDROAD.flags.push({ mesh: fl, ph: x * 0.7 + z * 0.3 });
  }
  function lightBeam(x, z, color, h, r) {
    const y = floorY(x, z);
    const geo = new THREE.CylinderGeometry(r || 0.34, (r || 0.34) * 1.5, h || 10, 14, 1, true);
    const mat = new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y + (h || 10) / 2, z); m.renderOrder = 8; staticRoot.add(m);
    WINDROAD.beams.push({ mat: mat, ph: x + z, base: 0.12 });
    return m;
  }
  function rune(x, z, color) {
    const y = floorY(x, z) + 0.05;
    const m = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.56, 18), new THREE.MeshBasicMaterial({ color: color || 0xffe08a, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.renderOrder = 3; staticRoot.add(m);
    WINDROAD.runes.push({ mat: m.material, ph: x + z });
  }
  /* lanterns flanking the fork and along the road to the citadel / star altar */
  [[-4.4, 5.2, 0xffd27a], [4.6, 4.6, 0xffd27a], [30.6, -12.6, 0xffd27a], [17.0, -29.6, 0xffd27a], [16.9, -41.0, 0xffd27a], [17.2, -51.5, 0xffd27a], [12.0, -41.0, 0xffd27a], [11.4, -52.0, 0xffd27a]].forEach(function (q) { makeLanternPost(q[0], q[1], q[2]); });
  /* wind pennants (leading lines) */
  flagPole(-3.6, 10.0, 0xffd86b, 4.2); flagPole(3.9, 9.9, 0x7fe8ff, 4.2);
  flagPole(-5.4, 4.0, 0xffd86b); flagPole(5.4, 3.6, 0x7fe8ff);
  flagPole(17.0, -25.6, 0xffd86b); flagPole(12.9, -38.5, 0xffd86b); flagPole(34.9, -15.4, 0x7fe8ff);
  /* soft light pillars at the landmarks of the first route */
  lightBeam(0, 10.66, 0xffe08a, 12.5, 0.36);
  lightBeam(0, 2.2, 0xffe08a, 9.5, 0.32);
  lightBeam(42.5, -33.5, 0x9fe8ff, 17, 0.5);      /* 등대 성채 입구 */
  lightBeam(-12, -8, 0xc9b0ff, 12, 0.42);         /* 고대 유적 */
  lightBeam(14, -50.5, 0xffd86b, 12, 0.4);        /* 별빛 제단 길목 */
  /* flowing runes along the first route (glow travels from the gate to the goal) */
  (function () {
    let t0 = 0;
    const mains = [
      [[0, 9.0], [0, 4.6]],
      [[1.5, 2.4], [6.5, -1.2], [11.0, -4.4], [14.4, -6.9], [20.5, -11.3], [26.5, -15.7], [32.5, -20.8], [38.5, -27.3], [42.4, -33.0]],
      [[-1.4, 2.2], [-5.0, 1.5], [-11.0, -7.0]]
    ];
    const arenaP = [[14.6, -8.0], [15.0, -24.0], [14.3, -40.0], [14.0, -49.5]];
    function along(pts, step) {
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const n = Math.max(1, Math.round(L / step));
        for (let k = 0; k < n; k++) { const f = k / n; rune(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f); }
      }
    }
    mains.forEach(function (m, i) { along(m, i === 1 ? 3.4 : 2.6); });
    along(arenaP, 4.2);
  })();
  /* ---------- ⑤ 장애물: 바위 군락 · 무너진 석벽 · 나무 군락 (모두 1:1 collider) ---------- */
  const boulders = [
    /* 다리 양쪽 개울을 막는 바위들 — 개울로 우회하지 못하고 다리로만 건너게 */
    [-2.9, 6.6, 1.25], [-4.7, 7.0, 1.0], [-6.4, 7.5, 0.85], [2.9, 8.5, 1.3], [4.8, 8.8, 1.0], [6.5, 9.1, 0.85],
    /* 갈림길 Y자 쐐기 바위 */
    [0.9, -3.4, 1.0], [2.3, -5.6, 1.1], [-0.8, -6.2, 0.9],
    /* 서쪽 갈래(고대 유적) 길가 */
    [-1.8, -1.6, 1.0], [-9.2, 1.8, 1.0],
    /* 동쪽 대로(등대 성채·별빛 제단) 길가 */
    [7.4, -6.1, 1.05], [10.6, -8.6, 1.1], [21.4, -16.4, 1.1], [27.2, -21.0, 1.1], [34.2, -17.5, 1.05], [37.1, -31.6, 1.05],
    [11.2, -20.6, 1.05], [18.2, -16.6, 1.05], [10.9, -36.5, 1.05], [18.2, -36.7, 1.05], [10.8, -45.5, 1.05], [18.0, -45.7, 1.05],
    /* 광장 남동/남서 rim */
    [9.6, 19.6, 0.9], [-9.8, 18.2, 0.9]
  ];
  boulders.forEach(function (b, i) { boulder(b[0], b[1], b[2], i); });
  /* 무너진 석벽 — 길 양옆을 따라 회랑을 만드는 낮은 벽 (점프로 넘을 수는 있음) */
  wall(-4.6, 4.6, -7.4, 3.7, { blocks: 3 });
  wall(-1.0, -9.0, -3.6, -12.0, { blocks: 2, h: 1.15 });
  wall(21.4, -14.4, 23.6, -17.6, { blocks: 2, h: 1.2 });
  wall(9.2, -29.4, 9.8, -33.0, { blocks: 3 });
  wall(22.2, -19.6, 25.2, -22.8, { blocks: 3, h: 1.2 });
  /* 나무 군락 (4곳) */
  [['round', -21.5, -15.5, 0.95], ['pine', -23.4, -17.6, 0.9], ['blossom', -20.2, -18.4, 0.9],
   ['pine', 28.2, -28.4, 1.0], ['round', 30.6, -30.2, 0.95], ['round', 26.2, -30.8, 0.9],
   ['round', 3.0, -32.4, 0.95], ['pine', 5.4, -34.6, 0.95], ['blossom', 1.4, -35.4, 0.9],
   ['pine', -9.6, -22.6, 1.0], ['round', -7.4, -24.8, 0.95], ['round', -11.8, -24.6, 0.9]].forEach(function (t) { tree(t[1], t[2], t[0], t[3]); });
  /* animation: flags flutter, runes flow, light pillars breathe */
  animators.push(function (t) {
    for (let i = 0; i < WINDROAD.flags.length; i++) { const f = WINDROAD.flags[i]; f.mesh.rotation.y = Math.sin(t * 2.6 + f.ph) * 0.34 + 0.22; f.mesh.scale.x = 0.92 + Math.sin(t * 3.4 + f.ph) * 0.1; }
    for (let i = 0; i < WINDROAD.runes.length; i++) { const r = WINDROAD.runes[i]; r.mat.opacity = 0.12 + 0.36 * Math.max(0, Math.sin(t * 2.3 - (r.ph + i) * 0.28)); }
    for (let i = 0; i < WINDROAD.beams.length; i++) { const b = WINDROAD.beams[i]; b.mat.opacity = b.base * (0.82 + 0.3 * Math.sin(t * 1.8 + b.ph)); }
  });
})();

/* ============================================================================
   v13: 길잡이 요정 「루미」 — 왼쪽 어깨 옆을 맴돌며 다음 목표 쪽으로 앞서 날아 길을 안내한다
   · 평소: 어깨 뒤편에서 부드럽게 따라다니며 목표 방향으로 살짝 기울어짐 (청백 코어 + 황금 고리 + 날개 + 빛가루)
   · 길 잃음(7.5초 동안 목표에 가까워지지 않음 · 제자리) 또는 수동 호출(G · 🧚 버튼): 2.6초간 목표 방향으로
     앞서 날며 빛가루 궤적 + 한 줄 안내
   · 보스전 · NPC 대화 중: 뒤로 물러나 조용히 대기 (안내 없음)
   ============================================================================ */
const FAIRY = {
  group: null, core: null, shell: null, glow: null, wingL: null, wingR: null, ring: null,
  pos: new THREE.Vector3(), sm: new THREE.Vector3(), yaw: 0,
  leadT: 0, leadDur: 2.6, leadDir: new THREE.Vector3(0, 0, -1), leadKey: '',
  wanderT: 0, bestDist: 1e9, lastKey: '', cd: 0, trailT: 0, quiet: false
};
const _fairyTgt = new THREE.Vector3(0, 0, 0);
(function buildFairy() {
  const F = FAIRY;
  const g = new THREE.Group();
  /* v13: 밝은 낮 광장에서도 형태가 보이게 — 가산(Additive) 발광은 얇게, 날개·고리는 일반 블렌딩의 진한 하늘빛/금색으로 */
  F.core = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), new THREE.MeshBasicMaterial({ color: 0xfff2b8, fog: false }));
  g.add(F.core);
  F.shell = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 9), new THREE.MeshBasicMaterial({ color: 0x8fd8ff, transparent: true, opacity: 0.35, depthWrite: false, fog: false }));
  g.add(F.shell);
  F.glow = glowSprite(0x9fe8ff, 1.05, 0.4); g.add(F.glow);
  const ws = new THREE.Shape();
  ws.moveTo(0, 0); ws.bezierCurveTo(0.16, 0.24, 0.56, 0.42, 0.66, 0.16); ws.bezierCurveTo(0.7, -0.08, 0.34, -0.18, 0, -0.06); ws.closePath();
  const wg = new THREE.ShapeGeometry(ws);
  const wm = new THREE.MeshBasicMaterial({ color: 0x8fe0ff, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false, fog: false });
  F.wingL = new THREE.Mesh(wg, wm); F.wingL.position.set(0.05, 0.02, 0); F.wingL.scale.set(-1.15, 1.15, 1); g.add(F.wingL);
  F.wingR = new THREE.Mesh(wg, wm); F.wingR.position.set(-0.05, 0.02, 0); F.wingR.scale.set(1.15, 1.15, 1); g.add(F.wingR);
  F.ring = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.035, 5, 22), new THREE.MeshBasicMaterial({ color: 0xffc94a, transparent: true, opacity: 0.9, depthWrite: false, fog: false }));
  F.ring.rotation.x = Math.PI / 2.15; g.add(F.ring);
  g.visible = false; scene.add(g);
  F.group = g;
  F.pos.set(START.x, 2.2, START.z + 0.5); F.sm.copy(F.pos);
})();
const fairyHintEl = document.getElementById('fairyHint'), fairyHintTextEl = document.getElementById('fairyHintText'), gateBadgeEl = document.getElementById('gateBadge');
let fairyHintTimer = null;
function showFairyHint(text, dur) {
  if (!fairyHintEl) return;
  if (fairyHintTextEl) fairyHintTextEl.textContent = '🧚 ' + text;
  fairyHintEl.classList.add('show');
  if (fairyHintTimer) clearTimeout(fairyHintTimer);
  fairyHintTimer = setTimeout(function () { fairyHintEl.classList.remove('show'); }, (dur || 3.0) * 1000);
}
/* 다음 목표 후보 — 현재 봉인 단계(tier)에서 아직 정화하지 못한 보스들 (우선순위 순) */
const FAIRY_BOSSES = [
  { key: 'baldran', tier: 0, gate: 'citadel', x: 56, z: -50, guardHint: '남문 밖! 등대 성채로 가는 길목의 수호 몹부터 쓰러뜨려!', gateHint: '성채 결계가 열렸어 — 안으로 들어가!', bossHint: '성채 안의 정예 기사 발드란을 쓰러뜨려!', done: function () { return !!(progress.named['등대 성채의 정예 기사 · 발드란'] || progress.bosses.arkas); } },
  { key: 'arkas', tier: 0, gate: 'arena', x: ARENA.x, z: ARENA.z, guardHint: '별빛 제단으로 가는 길의 수호 몹부터!', gateHint: '별빛 제단 결계가 열렸어 — 제단으로!', bossHint: '별빛 제단의 고대 기사 아르카스를 깨워!', done: function () { return !!progress.bosses.arkas; } },
  { key: 'frost', tier: 1, gate: 'frost', x: FROST.x, z: FROST.z, guardHint: '서리봉 성소 입구! 수호 몹부터 쓰러뜨려!', gateHint: '서리봉 봉인이 풀렸어 — 성소 안으로!', bossHint: '서리봉 성소의 라그니르를 쓰러뜨려!', done: function () { return !!progress.bosses.frost; } },
  { key: 'kraken', tier: 1, gate: 'coral', x: CORAL.x, z: CORAL.z, guardHint: '심연 산호 해구 입구! 수호 몹부터!', gateHint: '해구 봉인이 풀렸어 — 안으로!', bossHint: '심연의 크라켄을 쓰러뜨려!', done: function () { return !!progress.bosses.kraken; } },
  { key: 'lava', tier: 2, gate: 'volcano', x: VOLCANO.x, z: VOLCANO.z, guardHint: '잿빛 화산 입구! 수호 몹부터!', gateHint: '화산 봉인이 풀렸어 — 안으로!', bossHint: '화산의 주인을 쓰러뜨려!', done: function () { return !!progress.bosses.lava; } },
  { key: 'sunlord', tier: 2, gate: 'desert', x: DESERT.x, z: DESERT.z, guardHint: '황금 사막 입구! 수호 몹부터!', gateHint: '사막 봉인이 풀렸어 — 안으로!', bossHint: '태양의 군주를 쓰러뜨려!', done: function () { return !!progress.bosses.sunlord; } },
  { key: 'forestking', tier: 2, gate: 'mushroom', x: MUSH.x, z: MUSH.z, guardHint: '버섯 환상숲 입구! 수호 몹부터!', gateHint: '숲의 봉인이 풀렸어 — 안으로!', bossHint: '숲의 왕을 쓰러뜨려!', done: function () { return !!progress.bosses.forestking; } },
  { key: 'sky', tier: 3, gate: 'sky', x: SKY.x, z: SKY.z, guardHint: '천공의 신전! 수호 몹부터!', gateHint: '천공 봉인이 풀렸어 — 신전으로!', bossHint: '천공의 주인을 쓰러뜨려!', done: function () { return !!progress.bosses.sky; } },
  { key: 'automaton', tier: 3, gate: 'clock', x: CLOCK.x, z: CLOCK.z, guardHint: '고대 시계탑 입구! 수호 몹부터!', gateHint: '시계탑 봉인이 풀렸어 — 안으로!', bossHint: '시계탑의 자동인형을 쓰러뜨려!', done: function () { return !!progress.bosses.automaton; } }
];
/* 현재 다음 목표: [가장 가까운 살아 있는 수호 몹] → [봉인 게이트] → [보스] */
function fairyGoal() {
  if (!state.started) return null;
  const tier = progress.sealTier | 0;
  for (let i = 0; i < FAIRY_BOSSES.length; i++) {
    const b = FAIRY_BOSSES[i];
    if (b.tier !== tier || b.done()) continue;
    const gz = gateZoneOf(b.gate);
    if (gz && !gateCleared(gz)) {
      let best = null, bd = 1e9;
      for (let q = 0; q < gz.guards.length; q++) {
        const e = gz.guards[q];
        if (!e || progress.guardKills[gz.key + ':' + q]) continue;
        const d = Math.hypot(P.pos.x - e.pos.x, P.pos.z - e.pos.z);
        if (d < bd) { bd = d; best = e; }
      }
      if (best) return { key: b.key + ':guard', x: best.pos.x, z: best.pos.z, hint: b.guardHint, kind: 'guard', zone: gz, guard: best };
      return { key: b.key + ':gate', x: gz.x, z: gz.z, hint: b.gateHint, kind: 'gate', zone: gz };
    }
    return { key: b.key + ':boss', x: b.x, z: b.z, hint: b.bossHint, kind: 'boss' };
  }
  return null;
}
function startFairyLead(g) {
  if (!g) return;
  const F = FAIRY;
  const dx = g.x - P.pos.x, dz = g.z - P.pos.z, d = Math.hypot(dx, dz) || 1;
  F.leadDir.set(dx / d, 0, dz / d);
  F.leadT = F.leadDur; F.leadKey = g.key; F.cd = 9;
  showFairyHint(g.hint, 3.2);
  sfx('fairy');
  spawnFxRing(new THREE.Vector3(F.pos.x, F.pos.y, F.pos.z), { color: 0xffe27a, r0: 0.25, r1: 2.1, dur: 0.34, yOff: 0, opacity: 0.85 });
  spawnBurst(new THREE.Vector3(F.pos.x, F.pos.y, F.pos.z), 0xffe27a, 8, 3.0, { grav: -0.4, size: 1.0 });
}
function callFairyGuide() {
  if (!state.started || P.state === 'dead' || isModalOpen()) return false;
  const g = fairyGoal();
  if (!g) { showFairyHint('지금은 모든 봉인이 열려 있어 — 자유롭게 다녀와!', 2.6); return false; }
  startFairyLead(g);
  return true;
}
function updateFairy(dt) {
  const F = FAIRY;
  if (!F.group) return;
  if (!state.started || P.state === 'dead') { F.group.visible = false; return; }
  F.group.visible = true;
  const t = state.realTime;
  if (F.cd > 0 && F.leadT <= 0) F.cd -= dt;
  const g = fairyGoal();
  const ab = state.activeBoss;
  const bossFight = !!(ab && ab.alive && ab.awakeOnce && Math.hypot(P.pos.x - ab.pos.x, P.pos.z - ab.pos.z) < 46);
  const quiet = bossFight || !!dialogOpen;
  F.quiet = quiet;
  /* --- 목표 추적 / 길 잃음 감지: 7.5초 동안 목표에 가까워지지 않거나 제자리면 자동으로 앞서 안내 --- */
  if (g && g.key !== F.lastKey) { F.lastKey = g.key; F.bestDist = 1e9; F.wanderT = 0; }
  if (g && !quiet) {
    const d = Math.hypot(g.x - P.pos.x, g.z - P.pos.z);
    const moving = Math.hypot(P.vel.x, P.vel.z) > 0.7 || !P.grounded || P.state === 'dash' || P.state === 'roll';
    if (d < 3.6) { F.bestDist = Math.min(F.bestDist, d); F.wanderT = 0; }
    else if (d < F.bestDist - 1.8) { F.bestDist = d; F.wanderT = 0; }
    else {
      F.wanderT += dt * (moving ? 1 : 1.4);
      if (F.wanderT > 7.5 && F.cd <= 0 && F.leadT <= 0) { startFairyLead(g); F.wanderT = 0; }
    }
  } else if (quiet) { F.wanderT = 0; }
  /* --- 목표 위치 --- */
  const yw = P.yaw, fx = Math.sin(yw), fz = Math.cos(yw), lx = Math.cos(yw), lz = -Math.sin(yw);
  let lead = false;
  if (F.leadT > 0 && !quiet) {
    lead = true;
    F.leadT -= dt;
    const k = clamp(1 - F.leadT / F.leadDur, 0, 1);
    const reach = 1.5 + 5.4 * Math.sin(Math.PI * Math.min(1, k * 1.04));
    _fairyTgt.set(P.pos.x + F.leadDir.x * reach, P.pos.y + 1.8 + Math.sin(k * Math.PI) * 0.85 + Math.sin(t * 5.2) * 0.07, P.pos.z + F.leadDir.z * reach);
    F.trailT -= dt;
    if (F.trailT <= 0) {
      F.trailT = 0.028;
      spawnP(F.pos.x + rand(-0.12, 0.12), F.pos.y + rand(-0.1, 0.1), F.pos.z + rand(-0.12, 0.12), rand(-0.3, 0.3), rand(0.05, 0.45), rand(-0.3, 0.3), rand(0.5, 0.95), rand(0.85, 1.55), Math.random() < 0.45 ? 0xffe27a : 0x9fe8ff, -0.02, 1.1, 0.92);
    }
    if (F.leadT <= 0) { F.leadT = 0; F.cd = 9; }
  } else if (quiet) {
    /* 보스전 · NPC 대화 중: 뒤로 물러나 조용히 대기 */
    _fairyTgt.set(P.pos.x - fx * 1.5 + lx * 1.35, P.pos.y + 2.55, P.pos.z - fz * 1.5 + lz * 1.35);
  } else {
    /* 평소: 왼쪽 어깨 근처 + 다음 목표 방향으로 살짝 기울어짐 */
    let ox = lx * 0.84 - fx * 0.2, oz = lz * 0.84 - fz * 0.2;
    if (g) {
      const gx = g.x - P.pos.x, gz = g.z - P.pos.z, gd = Math.hypot(gx, gz) || 1;
      if (gd > 6) { ox += gx / gd * 0.6; oz += gz / gd * 0.6; }
    }
    _fairyTgt.set(P.pos.x + ox, P.pos.y + 2.05 + Math.sin(t * 2.6) * 0.06, P.pos.z + oz);
    F.trailT -= dt;
    if (F.trailT <= 0) {
      F.trailT = 0.15;
      spawnP(F.pos.x, F.pos.y - 0.05, F.pos.z, rand(-0.15, 0.15), rand(-0.25, 0.05), rand(-0.15, 0.15), rand(0.35, 0.6), rand(0.5, 0.85), Math.random() < 0.3 ? 0xffe6a0 : 0x9fe8ff, 0, 1.4, 0.6);
    }
  }
  F.sm.lerp(_fairyTgt, 1 - Math.exp(-dt * (lead ? 7.2 : 4.2)));
  const wantYaw = lead ? Math.atan2(F.leadDir.x, F.leadDir.z) : (g ? Math.atan2(g.x - P.pos.x, g.z - P.pos.z) : yw);
  F.yaw += shortestAngle(wantYaw - F.yaw) * Math.min(1, dt * 5);
  F.group.position.set(F.sm.x, F.sm.y + Math.sin(t * 3.4) * 0.05, F.sm.z);
  F.group.rotation.y = F.yaw;
  const flap = 0.45 + Math.sin(t * 24) * 0.45;
  F.wingL.rotation.y = -flap; F.wingR.rotation.y = flap;
  F.ring.rotation.z = t * 2.4;
  const dim = quiet ? 0.3 : 1;
  F.glow.material.opacity = ((quiet ? 0.22 : 0.4) + (lead ? 0.22 : 0) + Math.sin(t * 4.2) * 0.05);
  F.glow.scale.setScalar(lead ? 1.55 : 1.05);
  F.core.scale.setScalar(lead ? 1.35 : 1);
  F.shell.material.opacity = (lead ? 0.45 : 0.35) * dim;
  F.wingL.material.opacity = (lead ? 0.98 : 0.9) * (quiet ? 0.7 : 1);
  F.group.scale.setScalar(quiet ? 0.9 : (lead ? 1.12 : 1));
  F.pos.copy(F.group.position);
}
/* 스폰 직후 첫 안내 — 잠시 뒤 남문 너머 성채로 가는 길을 알려준다 */
setTimeout(function () {
  try {
    if (state.started && progress.sealTier === 0 && !progress.bosses.arkas && !progress.named['등대 성채의 정예 기사 · 발드란']) {
      const g = fairyGoal();
      if (g) showFairyHint(g.hint + ' (길잡이 부르기: G · 🧚)', 5.5);
    }
  } catch (err) {}
}, 4200);

/* ============================================================================
   v6: 봉인 결계 (Zone Gating) — 반투명 마법 결계 + 잠긴 고대 관문
   ============================================================================ */
const SEALS = [];
(function buildSeals() {
  SEAL_DEFS.forEach(function (def) {
    const parent = parentForPoint(def.x, def.z);
    const G = new THREE.Group(); parent.add(G);
    const y0 = floorY(def.x, def.z);
    const px = -def.uz, pz = def.ux, ry = Math.atan2(-pz, px);
    const stoneM = toonTexMat(0x9aa8c8, 'stone', 1.5), stoneD = toonTexMat(0x64708f, 'stone', 1.5), goldM = toonTexMat(0xffd86b, 'brass', 1, { emissive: 0x6b4a12, emissiveIntensity: 0.45 });
    const runeMat = new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const runes = [];
    [-5.8, 5.8].forEach(function (s) {
      const x = def.x + px * s, z = def.z + pz * s, y = Math.min(floorY(x, z), y0 + 1.2);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.12, 6.8, 8), stoneM); col.position.set(x, y + 3.3, z); col.castShadow = true; G.add(col);
      const base = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.7, 2.3), stoneD); base.position.set(x, y + 0.35, z); base.rotation.y = ry; G.add(base);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.55, 2.2), goldM); cap.position.set(x, y + 7.0, z); cap.rotation.y = ry; G.add(cap);
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 3.4), runeMat); strip.position.set(x + def.ux * 0.95, y + 3.6, z + def.uz * 0.95); strip.rotation.y = Math.atan2(def.ux, def.uz); G.add(strip);
      runes.push(strip);
      addBoxCollider(x, z, 1.16, 1.16, ry);   /* v8: stone base 2.3×2.3 (+ column r 1.12) */
    });
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(13.2, 1.0, 1.6), stoneD); lintel.position.set(def.x, y0 + 7.55, def.z); lintel.rotation.y = ry; lintel.castShadow = true; G.add(lintel);
    const keystone = new THREE.Mesh(new THREE.OctahedronGeometry(0.7, 0), goldM); keystone.position.set(def.x, y0 + 8.4, def.z); G.add(keystone);
    /* magic barrier plane */
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: uTime, uCol: { value: new THREE.Color(def.color) }, uCol2: { value: new THREE.Color(def.col2) }, uOpen: { value: 0 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: [
        'uniform float uTime; uniform vec3 uCol; uniform vec3 uCol2; uniform float uOpen; varying vec2 vUv;',
        'void main(){',
        '  vec2 p = vUv * vec2(7.0, 4.0);',
        '  float wave = 0.5 + 0.5 * sin(p.y * 2.6 - uTime * 2.0 + sin(p.x * 1.6 + uTime * 0.8) * 1.4);',
        '  float lattice = smoothstep(0.84, 0.98, abs(sin(p.x * 1.6 + sin(p.y * 1.3 + uTime * 0.5) * 0.8))) + smoothstep(0.9, 0.99, abs(sin(p.y * 2.1 - uTime * 0.4)));',
        '  float rune = smoothstep(0.72, 0.98, sin(p.y * 3.4 + p.x * 1.1 + uTime * 1.3) * 0.5 + 0.5) * 0.5;',
        '  float edge = smoothstep(0.0, 0.10, vUv.y) * smoothstep(1.0, 0.90, vUv.y) * smoothstep(0.0, 0.05, vUv.x) * smoothstep(1.0, 0.95, vUv.x);',
        '  float a = (0.14 + wave * 0.20 + lattice * 0.26 + rune * 0.22) * edge * (1.0 - uOpen);',
        '  vec3 col = mix(uCol, uCol2, clamp(wave * 0.7 + lattice * 0.4, 0.0, 1.0));',
        '  gl_FragColor = vec4(col * (0.62 + wave * 0.38), a * 0.86);',
        '}'
      ].join('\n')
    });
    const barrier = new THREE.Mesh(new THREE.PlaneGeometry(11.4, 6.8), mat);
    barrier.position.set(def.x, y0 + 3.4, def.z); barrier.rotation.y = ry; barrier.renderOrder = 5; G.add(barrier);
    const borderGlow = glowSprite(def.color, 9.0, 0.35); borderGlow.position.set(def.x, y0 + 3.4, def.z); G.add(borderGlow);
    /* floating seal core with two spinning rings */
    const core = new THREE.Group(); core.position.set(def.x, y0 + 3.9, def.z); G.add(core);
    const oct = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), new THREE.MeshBasicMaterial({ color: def.col2 })); core.add(oct);
    const ringM = new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.06, 6, 26), ringM); core.add(r1);
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.045, 6, 30), ringM.clone()); core.add(r2);
    const cgl = glowSprite(def.color, 4.4, 0.55); core.add(cgl);
    const seal = { def: def, group: G, barrier: barrier, mat: mat, core: core, oct: oct, r1: r1, r2: r2, glow: cgl, runes: runes, stoneM: stoneM, keystone: keystone, open: false };
    SEALS.push(seal);
    animators.push(function (t) {
      const unlocked = progress.sealTier >= def.tier;
      seal.open = unlocked;
      const dist = Math.hypot(P.pos.x - def.x, P.pos.z - def.z);
      const vis = dist < 190;
      barrier.visible = !unlocked && vis;
      core.visible = vis;
      borderGlow.visible = !unlocked && vis;
      if (vis) {
        oct.rotation.y = t * (unlocked ? 2.2 : 0.9); oct.rotation.x = t * 0.6;
        r1.rotation.x = t * (unlocked ? 3.2 : 1.1); r1.rotation.y = t * 0.7;
        r2.rotation.y = t * (unlocked ? 2.6 : 0.8); r2.rotation.z = t * 0.5;
        core.position.y = y0 + 3.9 + Math.sin(t * 1.8 + def.x) * 0.22;
        cgl.material.color.setHex(unlocked ? 0xffe08a : def.color);
        r1.material.color.setHex(unlocked ? 0xffe08a : def.color);
        r2.material.color.setHex(unlocked ? 0xfff2c0 : def.col2);
        oct.material.color.setHex(unlocked ? 0xfff2d8 : def.col2);
        borderGlow.material.opacity = unlocked ? 0.0 : 0.2 + Math.sin(t * 2.4) * 0.06;
        for (let i = 0; i < runes.length; i++) runes[i].material.opacity = unlocked ? 0.28 : 0.62 + Math.sin(t * 3 + i * 1.7) * 0.25;
      }
    });
  });
})();

/* ============================================================================
   v6: 던전 — 성소 입구 아치 · 회랑 · 석실(벽·기둥·횃불) + 등대 성채 정문
   ============================================================================ */
const DUNGEONS = [];
function buildDungeon(def) {
  const parent = biomeGroups[def.id] || biomeGroups.frost;
  const G = new THREE.Group(); parent.add(G);
  const texKey = def.id === 'volcano' ? 'basalt' : (def.id === 'desert' ? 'sand' : (def.id === 'mushroom' ? 'moss' : (def.id === 'clock' ? 'stone' : (def.id === 'coral' ? 'marbleTile' : 'stone'))));
  const wallM = toonTexMat(def.wall, texKey, 2.2), wallD = toonTexMat(def.wallDark, texKey, 2.2);
  const goldM = toonTexMat(0xd2a044, 'brass', 1.5, { emissive: 0x4a3008, emissiveIntensity: 0.35 });
  const torchM = toonMat(0xfff0b0, { emissive: def.torch, emissiveIntensity: 1.8 });
  const cx = def.cx, cz = def.cz, r = def.r;
  const ang0 = Math.atan2(def.dz, def.dx);
  const yMin = def.platY !== undefined ? def.platY - 3 : undefined, yMax = def.platY !== undefined ? def.platY + 6 : undefined;
  const N = 40;
  const hBase = def.lowWall ? 2.1 : 4.5;
  for (let i = 0; i < N; i++) {
    const a = i / N * TAU;
    let da = a - ang0; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
    if (Math.abs(da) < 0.36) continue;
    const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
    const gy = def.platY !== undefined ? def.platY : floorY(x, z);
    const h = def.lowWall ? hBase : hBase + ((i % 3) === 0 ? 0.8 : 0);
    const blk = new THREE.Mesh(new THREE.BoxGeometry(1.5, h, 2.8), i % 4 === 0 ? wallD : wallM);
    blk.position.set(x, gy + h / 2 - 0.18, z); blk.rotation.y = -a + Math.PI / 2; blk.castShadow = true; blk.receiveShadow = true; G.add(blk);
    if (!def.lowWall && i % 4 === 0) {
      const mer = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.7, 0.95), wallD); mer.position.set(x, gy + h + 0.28, z); mer.rotation.y = blk.rotation.y; G.add(mer);
    }
    if (i % 5 === 2 && !def.lowWall) {
      const tx = x - Math.cos(a) * 0.95, tz = z - Math.sin(a) * 0.95;
      const tor = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), torchM); tor.position.set(tx, gy + h * 0.64, tz); G.add(tor);
      const gl = glowSprite(def.torch, 2.8, 0.5); gl.position.copy(tor.position); G.add(gl);
    }
    addCollider(x, z, 1.62, yMin, yMax);   /* v8: wall block 1.5×2.8 → half diagonal 1.59; chain stays continuous */
  }
  /* entrance arch (big torii-like stone gate) + braziers */
  const archD = r + 0.9;
  const ex = cx + def.dx * archD, ez = cz + def.dz * archD;
  const pxl = -def.dz, pzl = def.dx, ryA = Math.atan2(-pzl, pxl);
  const ey = def.platY !== undefined ? def.platY : Math.max(floorY(ex, ez), def.y - 0.2);
  const pilH = def.lowWall ? 5.4 : 7.4;
  [-5.2, 5.2].forEach(function (s) {
    const x = ex + pxl * s, z = ez + pzl * s, y = def.platY !== undefined ? def.platY : Math.max(floorY(x, z), def.y - 0.3);
    const pil = new THREE.Mesh(new THREE.BoxGeometry(1.8, pilH, 1.8), wallD); pil.position.set(x, y + pilH / 2, z); pil.rotation.y = ryA; pil.castShadow = true; pil.receiveShadow = true; G.add(pil);
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.7, 2.5), wallM); base.position.set(x, y + 0.35, z); base.rotation.y = ryA; G.add(base);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.5, 2.3), goldM); cap.position.set(x, y + pilH + 0.2, z); cap.rotation.y = ryA; G.add(cap);
    const br = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.8, 5), torchM); br.position.set(x, y + pilH + 0.9, z); G.add(br);
    const gl = glowSprite(def.torch, 3.6, 0.55); gl.position.set(x, y + pilH + 0.95, z); G.add(gl);
    addBoxCollider(x, z, 1.26, 1.26, ryA, yMin, yMax);   /* v8: arch pillar base 2.5×2.5 */
  });
  const lin = new THREE.Mesh(new THREE.BoxGeometry(13.2, 1.2, 2.0), wallD); lin.position.set(ex, ey + pilH + 0.6, ez); lin.rotation.y = ryA; lin.castShadow = true; G.add(lin);
  const lin2 = new THREE.Mesh(new THREE.BoxGeometry(14.4, 0.45, 2.4), goldM); lin2.position.set(ex, ey + pilH + 1.35, ez); lin2.rotation.y = ryA; G.add(lin2);
  const key = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), torchM); key.position.set(ex, ey + pilH + 0.6, ez + 0.0); key.position.y += 0.0; G.add(key);
  const keg = glowSprite(def.torch, 4.6, 0.65); keg.position.set(ex, ey + pilH + 0.6, ez); G.add(keg);
  const keyMesh = key; keyMesh.position.set(ex, ey + pilH + 0.6, ez);
  /* entrance sign board */
  const sTex = makeSignTex([def.name], '#3a3448', '#fff0d0', 384);
  const board = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.9, 0.16), [wallD, wallD, wallD, wallD, new THREE.MeshBasicMaterial({ map: sTex }), new THREE.MeshBasicMaterial({ map: sTex })]);
  board.position.set(ex, ey + pilH + 2.15, ez); board.rotation.y = Math.atan2(def.dx, def.dz); G.add(board);
  /* antechamber side walls flanking the approach (dungeon corridor feel) */
  if (!def.lowWall) {
    for (let k = 0; k < 6; k++) {
      const dd = r + 2.8 + k * 2.3;
      [-4.6, 4.6].forEach(function (s) {
        const x = cx + def.dx * dd + pxl * s, z = cz + def.dz * dd + pzl * s;
        const y = Math.max(floorY(x, z), def.y - 0.5);
        const h = k % 2 ? 2.4 : 3.2;
        const w = new THREE.Mesh(new THREE.BoxGeometry(1.0, h, 2.0), k % 2 ? wallM : wallD); w.position.set(x, y + h / 2, z); w.rotation.y = ryA; w.castShadow = true; G.add(w);
        if (k % 2 === 0) { const tl = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), torchM); tl.position.set(x, y + h + 0.3, z); G.add(tl); const tg = glowSprite(def.torch, 2.2, 0.5); tg.position.copy(tl.position); G.add(tg); }
        addBoxCollider(x, z, 0.52, 1.02, ryA);   /* v8: corridor wall 1.0×2.0 */
      });
    }
  }
  /* inner floor rune ring + four slim pillars with torches */
  const ringM = new THREE.MeshBasicMaterial({ color: def.torch, transparent: true, opacity: 0.42, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, fog: false });
  const ringY = def.platY !== undefined ? def.platY + 0.03 : def.y + ARENA_FLOOR_LIFT + 0.045;
  const ring = new THREE.Mesh(new THREE.RingGeometry(14.2, 15.0, 64), ringM); ring.rotation.x = -Math.PI / 2; ring.position.set(cx, ringY + 0.01, cz); G.add(ring);
  const ring2 = new THREE.Mesh(new THREE.RingGeometry(11.2, 11.5, 44), ringM); ring2.rotation.x = -Math.PI / 2; ring2.position.set(cx, ringY, cz); G.add(ring2);
  for (let k = 0; k < 4; k++) {
    const a = ang0 + Math.PI * 0.5 + k * Math.PI / 2 + 0.38;
    if (Math.abs(((a - ang0 + Math.PI) % TAU) - Math.PI) < 0.5) continue;
    const px2 = cx + Math.cos(a) * 12.4, pz2 = cz + Math.sin(a) * 12.4;
    const py = def.platY !== undefined ? def.platY : floorY(px2, pz2);
    const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 4.2, 8), wallM); pil.position.set(px2, py + 2.1, pz2); pil.castShadow = true; G.add(pil);
    const tcap = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), torchM); tcap.position.set(px2, py + 4.5, pz2); G.add(tcap);
    const tg = glowSprite(def.torch, 2.6, 0.5); tg.position.set(px2, py + 4.5, pz2); G.add(tg);
    addCollider(px2, pz2, 0.62, yMin, yMax);
  }
  DUNGEONS.push({ def: def, group: G, ring: ring, ring2: ring2 });
  return G;
}
DUNGEON_DEFS.forEach(function (d) { buildDungeon(d); });
/* 등대 성채 정문 아치 (첫 번째 던전 입구) */
(function buildCitadelGate() {
  const G = new THREE.Group(); staticRoot.add(G);
  /* v7: gate sits on the side facing the village (direction computed from CITADEL) */
  const _guL = Math.hypot(CITADEL.x - VILLAGE.x, CITADEL.z - VILLAGE.z);
  const _gux = (CITADEL.x - VILLAGE.x) / _guL, _guz = (CITADEL.z - VILLAGE.z) / _guL;
  const ax = CITADEL.x - _gux * 12.9, az = CITADEL.z - _guz * 12.9, a = Math.atan2(_guz, _gux);
  const pxl = -Math.sin(a), pzl = Math.cos(a);
  const stoneM = toonTexMat(0xcfd8ee, 'marbleTile', 2), stoneD = toonTexMat(0x8d9cc0, 'stone', 2), goldM = toonTexMat(0xffd86b, 'brass', 1.2, { emissive: 0x6b4a12, emissiveIntensity: 0.5 });
  const torchM = toonMat(0xfff0b0, { emissive: 0xffc84a, emissiveIntensity: 1.7 });
  const ay = floorY(ax, az);
  [-4.6, 4.6].forEach(function (s) {
    const x = ax + pxl * s, z = az + pzl * s, y = floorY(x, z);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.0, 6.4, 8), stoneM); col.position.set(x, y + 3.2, z); col.castShadow = true; G.add(col);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.55, 2.1), goldM); cap.position.set(x, y + 6.6, z); cap.rotation.y = -a; G.add(cap);
    const br = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.75, 5), torchM); br.position.set(x, y + 7.25, z); G.add(br);
    const gl = glowSprite(0xffd27a, 3.2, 0.55); gl.position.set(x, y + 7.3, z); G.add(gl);
    addCollider(x, z, 1.0);
  });
  const lin = new THREE.Mesh(new THREE.BoxGeometry(11.6, 1.1, 1.6), stoneD); lin.position.set(ax, ay + 7.3, az); lin.rotation.y = Math.atan2(-pzl, pxl); G.add(lin);
  const sTex = makeSignTex(['등대 성채'], '#2c3a5e', '#fff2d0', 320);
  const board = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.9, 0.16), [stoneD, stoneD, stoneD, stoneD, new THREE.MeshBasicMaterial({ map: sTex }), new THREE.MeshBasicMaterial({ map: sTex })]);
  board.position.set(ax, ay + 8.25, az); board.rotation.y = Math.atan2(_gux, _guz); G.add(board);
})();

/* ============================================================================
   v8: FIRST BOSS ROOMS — 등대 성채 「발드란」 아레나 & 별빛 제단 「아르카스」 테마 보강
   부서진 성채 아치 · 성기사단 배너 · 화로(청염/주황) · 룬 서클 · 등대 원뿔 광선 +
   조우 시 봉인 결계 폐쇄 & 폭풍/야간 분위기 전환(처치/리셋 시 해제)
   ============================================================================ */
const BOSS_ROOM = { mood: 0, moodTarget: 0, citadel: null, arena: null, baldr: null, arkas: null };
(function buildFirstBossRooms() {
  /* ---- canvas texture: 아우렐리아 성기사단 문장 배너 ---- */
  function makeBannerTex(kind) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 256;
    const g = c.getContext('2d');
    const blue = kind === 'citadel';
    g.fillStyle = blue ? '#1c2f5e' : '#3a2a5e'; g.fillRect(0, 0, 128, 256);
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, 'rgba(255,255,255,0.16)'); grad.addColorStop(0.4, 'rgba(255,255,255,0.02)'); grad.addColorStop(1, 'rgba(0,0,0,0.28)');
    g.fillStyle = grad; g.fillRect(0, 0, 128, 256);
    g.strokeStyle = blue ? '#ffd98a' : '#ffe2a0'; g.lineWidth = 7; g.strokeRect(6, 6, 116, 244);
    g.strokeStyle = blue ? '#8fd8ff' : '#d8b0ff'; g.lineWidth = 2; g.strokeRect(14, 14, 100, 228);
    /* 등대 / 바람 문양 */
    g.save(); g.translate(64, 104);
    g.fillStyle = blue ? '#ffd98a' : '#ffe8b0';
    g.beginPath(); g.moveTo(0, -54); g.lineTo(20, -14); g.lineTo(10, -14); g.lineTo(10, 34); g.lineTo(-10, 34); g.lineTo(-10, -14); g.lineTo(-20, -14); g.closePath(); g.fill();
    g.fillStyle = blue ? '#8fd8ff' : '#c8a8ff';
    g.fillRect(-30, 34, 60, 8); g.fillRect(-4, -66, 8, 10);
    g.beginPath(); g.arc(0, 12, 22, 0, Math.PI * 2); g.lineWidth = 4; g.strokeStyle = blue ? '#8fd8ff' : '#ffd0ff'; g.stroke();
    g.restore();
    /* 날개/바람 물결 */
    g.strokeStyle = blue ? '#bfe6ff' : '#e6d2ff'; g.lineWidth = 4; g.lineCap = 'round';
    for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(64, 178 + k * 16, 26 - k * 4, Math.PI * 0.15, Math.PI * 0.85); g.stroke(); }
    g.fillStyle = blue ? '#ffd98a' : '#ffe2a0'; g.font = 'bold 20px serif'; g.textAlign = 'center'; g.fillText(blue ? '✦' : '★', 64, 236);
    const t = new THREE.CanvasTexture(c); t.needsUpdate = true; return t;
  }
  const bannerMats = { citadel: new THREE.MeshBasicMaterial({ map: makeBannerTex('citadel'), side: THREE.DoubleSide }), arena: new THREE.MeshBasicMaterial({ map: makeBannerTex('arena'), side: THREE.DoubleSide }) };

  function buildRoom(cfg) {
    const cx = cfg.x, cz = cfg.z, topY = cfg.topY, R = cfg.r;
    const G = new THREE.Group(); staticRoot.add(G);
    const stoneM = toonTexMat(cfg.stone, 'marbleTile', 2), stoneD = toonTexMat(cfg.stoneDark, 'marble', 2);
    const goldM = toonTexMat(0xffd98a, 'brass', 1.5, { emissive: 0x6b4308, emissiveIntensity: 0.4 });
    const bl = [], braziers = [], banners = [], runeMats = [], runeGroups = [];
    /* ---- 1) 부서진 석조 아치 ---- */
    cfg.arches.forEach(function (a, ai) {
      const ar = cfg.archR, ry = -a - Math.PI / 2;
      const g = new THREE.Group();
      g.position.set(cx + Math.cos(a) * ar, topY, cz + Math.sin(a) * ar); g.rotation.y = ry;
      const half = 1.85;
      [-half, half].forEach(function (s, si) {
        const ph = si === 0 ? cfg.archH : cfg.archH * 0.82;
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.85, ph, 0.85), si ? stoneD : stoneM);
        pil.position.set(s, ph / 2, 0); pil.castShadow = true; pil.receiveShadow = true; g.add(pil);
        const base = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.42, 1.2), stoneD); base.position.set(s, 0.21, 0); base.castShadow = true; base.receiveShadow = true; g.add(base);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.3, 1.15), goldM); cap.position.set(s, ph + 0.1, 0); g.add(cap);
        addBoxCollider(cx + Math.cos(a) * ar + s * Math.cos(ry), cz + Math.sin(a) * ar - s * Math.sin(ry), 0.62, 0.62, ry);
      });
      /* lintel: partially broken (tilted slab + fallen chunk) */
      const lin = new THREE.Mesh(new THREE.BoxGeometry(cfg.archH > 5 ? 4.6 : 3.9, 0.55, 0.95), stoneM);
      const brokenAr = ai % 2 === 1;
      lin.position.set(brokenAr ? -0.45 : 0, cfg.archH * 0.9 + 0.45, 0); lin.rotation.z = brokenAr ? -0.16 : 0.05; lin.castShadow = true; g.add(lin);
      const key = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.72, 1.05), goldM); key.position.set(brokenAr ? 0.7 : 0, cfg.archH * 0.9 + 0.95, 0); key.rotation.z = brokenAr ? -0.16 : 0; g.add(key);
      if (brokenAr) { const chunk = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.6, 0.9), stoneD); chunk.position.set(half + 0.9, 0.3, 0.5); chunk.rotation.set(0.3, 0.7, 0.2); chunk.castShadow = true; g.add(chunk); }
      G.add(g);
      /* banner hung between the arch pillars */
      const bm = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 3.4), bannerMats[cfg.kind]);
      bm.position.set(0, cfg.archH * 0.78 - 0.9, 0.06); g.add(bm);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.4, 6), goldM); rod.rotation.z = Math.PI / 2; rod.position.set(0, cfg.archH * 0.78 + 0.82, 0.06); g.add(rod);
      banners.push({ mesh: bm, ph: ai * 1.7 });
    });
    /* ---- 2) 화로 (청염 · 주황 횃불) ---- */
    cfg.braziers.forEach(function (b, bi) {
      const x = cx + Math.cos(b[0]) * cfg.brazR, z = cz + Math.sin(b[0]) * cfg.brazR;
      const y = topY;
      const g = new THREE.Group(); g.position.set(x, y, z); G.add(g);
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.5, 1.0, 8), stoneD); ped.position.y = 0.5; ped.castShadow = true; ped.receiveShadow = true; g.add(ped);
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.36, 0.34, 10), goldM); bowl.position.y = 1.15; bowl.castShadow = true; g.add(bowl);
      const col = b[1] === 'blue' ? 0x5fc8ff : 0xff9a3d, colI = b[1] === 'blue' ? 0xbfeaff : 0xfff2b0, em = b[1] === 'blue' ? 0x2a8cff : 0xff6a1a;
      const flame = new THREE.Mesh(new THREE.IcosahedronGeometry(0.38, 0), toonMat(col, { emissive: em, emissiveIntensity: 1.7 })); flame.position.y = 1.62; flame.scale.set(1, 1.35, 1); g.add(flame);
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 0), basicMat(colI)); core.position.y = 1.58; g.add(core);
      const gl = glowSprite(col, 2.3, 0.42); gl.position.y = 1.68; g.add(gl);
      const light = new THREE.PointLight(col, 0.5, 9, 2); light.position.y = 1.9; g.add(light);
      addCollider(x, z, 0.55);
      braziers.push({ flame: flame, core: core, gl: gl, light: light, ph: bi * 1.37, baseY: 1.62 });
    });
    /* ---- 3) 성기사단 룬 서클 (바닥) ---- */
    function decal(color, opacity, factor) {
      const m = new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, polygonOffset: true, polygonOffsetFactor: factor, polygonOffsetUnits: factor });
      runeMats.push(m); return m;
    }
    const rg = new THREE.Group(); rg.position.set(cx, topY + 0.03, cz); G.add(rg); runeGroups.push(rg);
    const rr = cfg.runeR;
    [[rr * 0.86, rr * 0.88, 0xffd98a, -8], [rr * 0.99, rr * 1.005, 0xfff0b0, -8], [rr * 0.62, rr * 0.645, 0x8fd8ff, -7], [rr * 0.30, rr * 0.315, 0xffd98a, -7]].forEach(function (q) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(q[0], q[1], 96), decal(q[2], 0.8, q[3]));
      ring.rotation.x = -Math.PI / 2; rg.add(ring);
      ring.userData.spin = (q[0] % 2 > 0.5) ? 0.25 : -0.18;
    });
    /* radial rune ticks + small diamonds */
    const tickGeo = new THREE.PlaneGeometry(0.62, 0.14); tickGeo.rotateX(-Math.PI / 2);
    const tickMat = decal(0xffe6a8, 0.85, -8);
    const tickN = 24;
    for (let i = 0; i < tickN; i++) {
      const a = i / tickN * TAU;
      const tk = new THREE.Mesh(tickGeo, tickMat); tk.position.set(Math.cos(a) * rr * 0.93, 0, Math.sin(a) * rr * 0.93); tk.rotation.y = -a + Math.PI / 2; rg.add(tk);
      if (i % 3 === 0) {
        const dm = new THREE.PlaneGeometry(0.3, 0.3); dm.rotateX(-Math.PI / 2); dm.rotateY(Math.PI / 4);
        const d = new THREE.Mesh(dm, tickMat); d.position.set(Math.cos(a) * rr * 0.76, 0, Math.sin(a) * rr * 0.76); d.rotation.y = -a; rg.add(d);
      }
    }
    /* ---- 4) 거대 원뿔 광선 (등대) : 개별 방(cfg.beam)에서 생성 ---- */
    let beamCone = null;
    if (cfg.cone) {
      const cpos = cfg.cone;
      beamCone = new THREE.Group(); beamCone.position.set(cpos[0], cpos[1], cpos[2]);
      const coneGeo = new THREE.ConeGeometry(cpos[3], cpos[4], 26, 1, true);
      coneGeo.translate(0, -cpos[4] / 2, 0); coneGeo.rotateX(-Math.PI / 2);   /* apex at origin, spreading toward +z */
      const coneMat = new THREE.MeshBasicMaterial({ color: 0xfff0b8, transparent: true, opacity: 0.085, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
      for (let i = 0; i < 2; i++) {
        const holder = new THREE.Group();
        const cm = new THREE.Mesh(coneGeo, coneMat); cm.rotation.x = 0.16; holder.add(cm);
        const cm2 = new THREE.Mesh(coneGeo, new THREE.MeshBasicMaterial({ color: 0xbfe4ff, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); cm2.rotation.x = 0.16; cm2.scale.set(0.55, 0.55, 0.9); holder.add(cm2);
        holder.rotation.y = i * Math.PI; beamCone.add(holder);
      }
      G.add(beamCone);
      beamCone.userData.spin = 0.33;
    }
    /* ---- 5) 봉인 결계 / 철창 문 (보스 조우 시 닫힘) ---- */
    const ga = cfg.gapA, gR = cfg.gateR;
    const gx = cx + Math.cos(ga) * gR, gz = cz + Math.sin(ga) * gR;
    let gateG = new THREE.Group(); gateG.position.set(gx, topY, gz); gateG.rotation.y = Math.atan2(Math.cos(ga), Math.sin(ga)); G.add(gateG);
    const gw = cfg.gateW, gh = cfg.gateH;
    const gateMat = new THREE.MeshBasicMaterial({ color: 0xff6a3c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const gatePlane = new THREE.Mesh(new THREE.PlaneGeometry(gw, gh), gateMat); gatePlane.position.y = gh / 2; gatePlane.renderOrder = 6; gateG.add(gatePlane);
    const goldMat = new THREE.MeshBasicMaterial({ color: 0xffc24a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const bars = [];
    const nBars = 7;
    for (let i = 0; i < nBars; i++) {
      const bx = (i / (nBars - 1) - 0.5) * (gw - 0.4);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.12, gh, 0.12), goldMat); bar.position.set(bx, gh / 2, 0); bar.renderOrder = 7; gateG.add(bar); bars.push(bar);
    }
    const gateEdge = new THREE.Mesh(new THREE.BoxGeometry(gw, 0.3, 0.34), goldMat); gateEdge.position.y = gh; gateG.add(gateEdge);
    const gateGlow = glowSprite(0xff9a4a, 7.5, 0.0); gateGlow.position.set(0, gh * 0.5, 0); gateG.add(gateGlow);
    /* collider across the entrance (disabled while open) */
    let gateCol = null, gateCols = [];
    if (cfg.ringGate) {
      /* circular seal ring around the whole dais (star altar has no walls to close a gap) */
      gatePlane.visible = false; gateEdge.visible = false; gateGlow.visible = false;
      for (let i = 0; i < bars.length; i++) bars[i].visible = false;
      const ringM = new THREE.Mesh(new THREE.CylinderGeometry(cfg.ringR, cfg.ringR, cfg.ringH || 3.4, 56, 1, true), new THREE.MeshBasicMaterial({ color: 0xff6a3c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      ringM.position.set(cx, topY + (cfg.ringH || 3.4) / 2, cz); ringM.renderOrder = 6; G.add(ringM);
      const ringTop = new THREE.Mesh(new THREE.TorusGeometry(cfg.ringR, 0.12, 6, 64), new THREE.MeshBasicMaterial({ color: 0xffc24a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      ringTop.rotation.x = Math.PI / 2; ringTop.position.set(cx, topY + (cfg.ringH || 3.4), cz); G.add(ringTop);
      gateG.visible = false;
      for (let k = 0; k < 96; k++) { const a2 = k / 96 * TAU; const cc = addCollider(cx + Math.cos(a2) * (cfg.ringR + 0.15), cz + Math.sin(a2) * (cfg.ringR + 0.15), 0.06); cc.off = true; gateCols.push(cc); }
      gateG = new THREE.Group(); gateG.visible = false; gateG.userData.ringM = ringM; gateG.userData.ringTop = ringTop;
      return { cfg: cfg, group: G, braziers: braziers, banners: banners, runeMats: runeMats, runeGroups: runeGroups, beamCone: beamCone, gateG: gateG, gateMat: gateMat, goldMat: goldMat, gateGlow: gateGlow, gateCol: null, gateCols: gateCols, gatePos: [gx, gz], closeK: 0, engaged: false, cleared: false };
    }
    gateCol = addBoxCollider(gx, gz, gw * 0.5 + 0.2, 0.45, -ga - Math.PI / 2);
    gateCol.off = true;
    return { cfg: cfg, group: G, braziers: braziers, banners: banners, runeMats: runeMats, runeGroups: runeGroups, beamCone: beamCone, gateG: gateG, gateMat: gateMat, goldMat: goldMat, gateGlow: gateGlow, gateCol: gateCol, gateCols: gateCols, gatePos: [gx, gz], closeK: 0, engaged: false, cleared: false };
  }

  const gapA_cit = Math.atan2(SPAWN.z - CITADEL.z, SPAWN.x - CITADEL.x);
  BOSS_ROOM.citadel = buildRoom({
    kind: 'citadel', x: CITADEL.x, z: CITADEL.z, topY: 0.9, r: CITADEL.r, archR: 11.2, archH: 5.6, runeR: 9.6,
    stone: 0xcfd8ee, stoneDark: 0x95a4c8,
    arches: [0.35, 3.25, -1.25, -2.45],
    braziers: [[0.1, 'blue'], [0.95, 'orange'], [1.7, 'blue'], [3.0, 'orange'], [3.8, 'blue'], [4.55, 'orange'], [5.35, 'blue'], [6.1, 'orange']],
    brazR: 10.4, gapA: gapA_cit, gateR: 13.0, gateW: 6.2, gateH: 4.6,
    cone: [CITADEL.x + 5.8, 0.9 + 14.45, CITADEL.z - 3.4, 6.2, 30]
  });
  const gapA_ar = Math.PI / 2;   /* 별빛 제단 입구: 북쪽 길 */
  BOSS_ROOM.arena = buildRoom({
    kind: 'arena', x: ARENA.x, z: ARENA.z, topY: 0.26, r: ARENA.r, archR: 8.1, archH: 4.6, runeR: 6.9,
    stone: 0xbcc6e2, stoneDark: 0x7c8ab2,
    arches: [0.15, 3.05, 4.55],
    braziers: [[0.55, 'blue'], [1.62, 'orange'], [2.55, 'blue'], [3.55, 'orange'], [4.9, 'blue'], [5.85, 'orange']],
    brazR: 7.4, gapA: gapA_ar, gateR: 9.5, gateW: 5.2, gateH: 4.0, cone: null, ringGate: true, ringR: 9.9, ringH: 3.4
  });

  /* ---- 분위기 전환 + 결계 개폐 업데이트 (animator) ---- */
  animators.push(function (t, dt) {
    const rooms = [BOSS_ROOM.citadel, BOSS_ROOM.arena];
    /* 불꽃 · 배너 · 룬 · 광선 */
    for (let r = 0; r < rooms.length; r++) {
      const rm = rooms[r];
      for (let i = 0; i < rm.braziers.length; i++) {
        const b = rm.braziers[i]; const f = Math.sin(t * 12 + b.ph) * 0.5 + Math.sin(t * 19 + b.ph * 2) * 0.5;
        b.flame.scale.set(1 + f * 0.14, 1.35 + f * 0.24, 1 + f * 0.14); b.flame.rotation.y = t * 2.6 + b.ph;
        b.core.position.y = b.baseY - 0.04 + f * 0.05; b.light.intensity = (rm.engaged ? 0.78 : 0.5) + f * 0.12; b.gl.scale.setScalar(2.3 + f * 0.3);
      }
      for (let i = 0; i < rm.banners.length; i++) { const b = rm.banners[i]; b.mesh.rotation.x = Math.sin(t * 1.6 + b.ph) * 0.07 + (rm.engaged ? 0.04 : 0); b.mesh.rotation.y = Math.sin(t * 1.1 + b.ph) * 0.05; }
      for (let g = 0; g < rm.runeGroups.length; g++) rm.runeGroups[g].rotation.y = t * 0.08;
      for (let i = 0; i < rm.runeMats.length; i++) rm.runeMats[i].opacity = (rm.engaged ? 0.95 : 0.55) + Math.sin(t * 2.4 + i) * 0.15;
      if (rm.beamCone) rm.beamCone.rotation.y = t * rm.beamCone.userData.spin;
    }
    /* 보스 조우 감지 */
    if (!BOSS_ROOM.baldr) { for (let i = 0; i < enemies.length; i++) { const e = enemies[i]; if (e.kind === 'guardian' && e.named && e.named.indexOf('발드란') >= 0) { BOSS_ROOM.baldr = e; break; } } }
    if (!BOSS_ROOM.arkas) { for (let i = 0; i < enemies.length; i++) { const e = enemies[i]; if (e.kind === 'boss' && e.cfg && e.cfg.key === 'arkas') { BOSS_ROOM.arkas = e; break; } } }
    const be = BOSS_ROOM.baldr, ae = BOSS_ROOM.arkas;
    const beEng = !!be && be.alive && be.state !== 'dormant' && be.state !== 'return' && be.state !== 'wake' && Math.hypot(P.pos.x - CITADEL.x, P.pos.z - CITADEL.z) < 30;
    const aeEng = !!ae && ae.alive && ae.state !== 'dormant' && ae.state !== 'wake' && Math.hypot(P.pos.x - ARENA.x, P.pos.z - ARENA.z) < 26;
    BOSS_ROOM.citadel.engaged = beEng; BOSS_ROOM.arena.engaged = aeEng;
    BOSS_ROOM.moodTarget = (beEng || aeEng) ? 1 : 0;
    /* v13: 보스방 봉인 게이트 — 수호 몹을 다 잡기 전에는 gateLocked 로 닫혀 있다 (스폰 직후부터 닫힘) */
    const lockCit = (function () { const gz = gateZoneOf('citadel'); return !!(gz && !gateCleared(gz)); })();
    const lockAre = (function () { const gz = gateZoneOf('arena'); return !!(gz && !gateCleared(gz)); })();
    const rmLocks = [lockCit, lockAre];
    for (let r = 0; r < rooms.length; r++) {
      const rm = rooms[r];
      const locked = !!rmLocks[r];
      rm.locked = locked;
      rm.closeK += (((rm.engaged || locked) ? 1 : 0) - rm.closeK) * Math.min(1, (dt || 0.016) * 4.5);
      const k = rm.closeK;
      if (rm.gateCols && rm.gateCols.length) {
        const ringM = rm.gateG.userData.ringM, ringTop = rm.gateG.userData.ringTop;
        ringM.material.opacity = (locked ? 0.3 : 0.34) * k; ringTop.material.opacity = 0.9 * k;
        ringM.visible = k > 0.01; ringTop.visible = k > 0.01; rm.gateG.visible = k > 0.01;
        ringM.material.color.setHex(rm.engaged ? 0xff6a3c : (locked ? 0xff7a4a : 0xffc24a));
        const pd2 = Math.hypot(P.pos.x - rm.cfg.x, P.pos.z - rm.cfg.z);
        const shut = locked ? true : (k > 0.45 && Math.abs(pd2 - rm.cfg.ringR) > 1.2);
        for (let q = 0; q < rm.gateCols.length; q++) rm.gateCols[q].off = !shut;
      } else {
        rm.gateMat.opacity = (locked ? 0.3 : 0.5) * k; rm.goldMat.opacity = 0.95 * k; rm.gateGlow.material.opacity = (locked && !rm.engaged ? 0.16 : 0.5) * k;   /* v13: 봉인 대기 중엔 과한 백광을 줄여 결계 문양·등불이 잘 보이게 */
        rm.gateMat.color.setHex(rm.engaged ? 0xff6a3c : (locked ? 0xff7a4a : 0xffc24a));
        rm.gateG.visible = k > 0.01;
        /* collider closes once the barrier is mostly shut and the hero is not standing inside it (or always, while sealed) */
        const pd = Math.hypot(P.pos.x - rm.gatePos[0], P.pos.z - rm.gatePos[1]);
        rm.gateCol.off = !(locked ? true : (k > 0.45 && pd > 1.5));
      }
    }
  });
})();

/* ============================================================================
   v6: 원신풍 수집 요소 — 바람의 결정 (부유 결정, 수집 시 회복 + 카운트 + HP 성장)
   ============================================================================ */
const CRYSTALS = [];
(function buildCrystals() {
  const coreM = toonMat(0x9ff2ff, { emissive: 0x3fb8f0, emissiveIntensity: 1.5 });
  const goldM = toonMat(0xffe08a, { emissive: 0xffb43c, emissiveIntensity: 1.4 });
  CRYSTAL_DEFS.forEach(function (def, idx) {
    const g = new THREE.Group(); g.position.set(def.x, def.y, def.z);
    const mat = idx % 3 === 0 ? goldM : coreM;
    const c1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), mat); c1.scale.set(0.85, 1.5, 0.85); g.add(c1);
    const c2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), mat); c2.position.set(0.42, -0.25, 0.1); c2.scale.set(0.8, 1.3, 0.8); g.add(c2);
    const c3 = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), mat); c3.position.set(-0.36, -0.32, -0.12); c3.scale.set(0.8, 1.2, 0.8); g.add(c3);
    const gl = glowSprite(idx % 3 === 0 ? 0xffd86b : 0x7fe8ff, 2.6, 0.55); g.add(gl);
    const haloM = new THREE.MeshBasicMaterial({ color: idx % 3 === 0 ? 0xffe08a : 0x9ff2ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.035, 5, 22), haloM); halo.rotation.x = Math.PI / 2; g.add(halo);
    scene.add(g);
    const cr = { def: def, group: g, halo: halo, gl: gl, collected: !!progress.crystals[def.id], ph: idx * 1.7 };
    g.visible = !cr.collected;
    CRYSTALS.push(cr);
    animators.push(function (t) {
      if (cr.collected) return;
      const dist = Math.hypot(P.pos.x - def.x, P.pos.z - def.z);
      g.visible = dist < 130;
      if (!g.visible) return;
      g.position.y = def.y + Math.sin(t * 2.0 + cr.ph) * 0.22;
      c1.rotation.y = t * 1.4 + cr.ph; c2.rotation.y = -t * 1.8; c3.rotation.y = t * 2.1;
      halo.rotation.z = t * 0.9 + cr.ph; halo.scale.setScalar(0.9 + 0.12 * Math.sin(t * 3 + cr.ph));
      gl.material.opacity = 0.45 + 0.18 * Math.sin(t * 3.4 + cr.ph);
    });
  });
})();

/* ============================================================================
   v4: NEW OUTER BIOMES — 서리봉 설산 유적 · 잿빛 화산·흑요석 협곡 · 천공의 부유 신전
   ============================================================================ */
/* ------- shared: warp monoliths & ancient steles data ------- */
const WARP_DEFS = [
  { id: 'meadow', name: '속삭임의 초원', sub: 'Whispering Meadow', x: 3.4, z: 12.4 },
  { id: 'ravine', name: '수정 협곡', sub: 'Crystal Ravine', x: -52.5, z: 23.2 },
  { id: 'citadel', name: '등대 성채', sub: 'Lighthouse Citadel', x: 47.5, z: -48.0 },
  { id: 'frost', name: '서리봉 설산 유적', sub: 'Frostpeak Snowfield Ruins', x: 5.5, z: -236 },
  { id: 'volcano', name: '잿빛 화산', sub: 'Ashfall Volcano', x: 240, z: 104 },
  { id: 'sky', name: '천공의 고원', sub: 'Skyborne Highlands', x: -262, z: 120 },
  { id: 'coral', name: '심연 산호 해구', sub: 'Abyssal Coral Trench', x: -157, z: 335 },
  { id: 'desert', name: '황금 사막·피라미드', sub: 'Golden Desert · Pyramids', x: 157, z: 335 },
  { id: 'mushroom', name: '형광 버섯 환상숲', sub: 'Luminescent Mushroom Forest', x: -335, z: -157 },
  { id: 'clock', name: '고대 시계탑 유적', sub: 'Ancient Clocktower Ruins', x: 335, z: -157 }
];
const STELE_DEFS = [
  { id: 's_meadow', x: -8.6, z: 11.0, title: '고대 비석 · 바람의 맹세', text: '섬의 바람은 세 갈래 길을 기억한다. 북의 서리, 동의 불, 서의 하늘.' },
  { id: 's_ruins', x: -18.2, z: -3.0, title: '고대 비석 · 별빛 제단의 기록', text: '별빛 제단 아래 잠든 기사는 별이 지기를 기다린다.' },
  { id: 's_ravine', x: -64.5, z: 37.0, title: '고대 비석 · 수정의 노래', text: '수정은 빛을 삼키고, 삼킨 빛을 천 년 뒤에 돌려준다.' },
  { id: 's_citadel', x: 55.5, z: -40.5, title: '고대 비석 · 등대지기의 일지', text: '등대 불빛이 닿는 곳마다 뱃길이 열렸다.' },
  { id: 's_frost1', x: 11.5, z: -226.0, title: '고대 비석 · 서리봉의 비명', text: '하늘에 닿은 봉우리에 거신이 얼어붙어 잠들었다.' },
  { id: 's_frost2', x: -23.0, z: -262.0, title: '고대 비석 · 얼어붙은 맹세', text: '봄이 오지 않는 땅에서도 검은 녹슬지 않는다.' },
  { id: 's_volc1', x: 232.0, z: 104.0, title: '고대 비석 · 잿빛 예언', text: '불의 군주는 재 속에서 왕관을 벼린다.' },
  { id: 's_volc2', x: 322.0, z: 132.0, title: '고대 비석 · 흑요석 서약', text: '용암이 식은 자리에 검은 유리검이 자란다.' },
  { id: 's_sky1', x: -245.0, z: 118.0, title: '고대 비석 · 천공의 유적', text: '땅을 떠난 신전은 구름 위에서 바람을 다스린다.' },
  { id: 's_coral', x: -145.0, z: 341.0, title: '고대 비석 · 심연의 노래', text: '바다가 삼킨 신전 아래, 크라켄이 푸른 심장을 지킨다.' },
  { id: 's_desert', x: 145.0, z: 341.0, title: '고대 비석 · 태양의 모래시계', text: '모래 아래 잠든 왕은 태양이 기울 때 깨어난다.' },
  { id: 's_mushroom', x: -340.0, z: -146.0, title: '고대 비석 · 포자의 꿈', text: '버섯 숲의 빛은 밤마다 숲의 정령왕을 깨운다.' },
  { id: 's_clock', x: 330.0, z: -146.0, title: '고대 비석 · 멈춘 시계탑', text: '시계가 멈춘 밤, 오토마톤이 마지막 태엽을 감는다.' }
];

WARP_DEFS.forEach(function (w) { if (Math.hypot(w.x, w.z) >= 115) { const p = wmScale(w.x, w.z); w.x = +p[0].toFixed(1); w.z = +p[1].toFixed(1); } });
STELE_DEFS.forEach(function (d) { if (Math.hypot(d.x, d.z) >= 115) { const p = wmScale(d.x, d.z); d.x = +p[0].toFixed(1); d.z = +p[1].toFixed(1); } });
const WARPS = [];
function makeWarpStone(def, idx) {
  const y = floorY(def.x, def.z);
  const g = new THREE.Group();
  const stone = toonTexMat(0xacb8da, 'marble', 1), stoneDark = toonTexMat(0x7682a6, 'stone', 1);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.5, 0.5, 8), stoneDark); base.position.y = 0.25; base.castShadow = true; base.receiveShadow = true; g.add(base);
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.95, 4.1, 0.95), stone); shaft.position.y = 0.5 + 2.05; shaft.castShadow = true; g.add(shaft);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.88, 1.0, 4), stoneDark); cap.position.y = 0.5 + 4.1 + 0.5; cap.rotation.y = Math.PI / 4; cap.castShadow = true; g.add(cap);
  const coreMat = toonMat(0x9fe8ff, { emissive: 0x2fb8f0, emissiveIntensity: 1.2 });
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), coreMat); core.scale.set(0.8, 1.5, 0.8); core.position.set(0, 3.0, 0.58); g.add(core);
  const rune = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.0, 0.06), coreMat); rune.position.set(0, 0.5 + 1.6, 0.5); g.add(rune);
  const ringMat = basicMat(0x8fe6ff, { transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.06, 6, 22), ringMat); ring.rotation.x = Math.PI / 2; ring.position.y = 1.35; g.add(ring);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.045, 6, 20), ringMat.clone()); ring2.rotation.x = Math.PI / 2; ring2.position.y = 3.75; g.add(ring2);
  const glow = glowSprite(0x7fe6ff, 3.0, 0.4); glow.position.y = 3.0; g.add(glow);
  const light = new THREE.PointLight(0x6fe0ff, 0.8, 13, 2); light.position.y = 3.2; g.add(light);
  g.position.set(def.x, y, def.z);
  parentForPoint(def.x, def.z).add(g);
  addCollider(def.x, def.z, 0.95);
  const w = { idx: idx, id: def.id, name: def.name, sub: def.sub, x: def.x, z: def.z, y: y, unlocked: false, group: g, coreMat: coreMat, ringMat: ringMat, ringMat2: ring2.material, ring: ring, ring2: ring2, light: light, glow: glow, core: core };
  WARPS.push(w);
  const ph = idx * 1.37;
  animators.push(function (t) {
    const sp = w.unlocked ? 1.9 : 0.55;
    ring.rotation.z = t * sp + ph;
    ring2.rotation.z = -t * sp * 1.3 + ph;
    ring.position.y = 1.35 + Math.sin(t * 1.8 + ph) * 0.12;
    ring2.position.y = 3.75 + Math.cos(t * 1.6 + ph) * 0.14;
    core.rotation.y = t * (w.unlocked ? 2.4 : 0.7);
    core.position.y = 3.0 + Math.sin(t * 2.0 + ph) * 0.1;
    if (w.unlocked) { glow.scale.setScalar(3.0 + Math.sin(t * 3.0 + ph) * 0.45); light.intensity = 0.85 + Math.sin(t * 3.0 + ph) * 0.15; ringMat.opacity = 0.72 + Math.sin(t * 2.4 + ph) * 0.14; }
    else { glow.scale.setScalar(1.7); light.intensity = 0.22; ringMat.opacity = 0.2; }
  });
  return w;
}
function refreshWarpVisual(w) {
  applyWarpBeam(w);
  if (w.unlocked) {
    w.coreMat.color.setHex(0xffe08a); w.coreMat.emissive.setHex(0xffa62a); w.coreMat.emissiveIntensity = 1.5;
    w.ringMat.color.setHex(0xffd86b); w.ringMat.opacity = 0.75;
    w.ringMat2.color.setHex(0xffe9a8); w.ringMat2.opacity = 0.7;
    w.glow.material.color.setHex(0xffd27a);
    w.light.color.setHex(0xffd27a);
  } else {
    w.coreMat.color.setHex(0x7f8aa8); w.coreMat.emissive.setHex(0x22314e); w.coreMat.emissiveIntensity = 0.35;
    w.ringMat.color.setHex(0x7f93b8); w.ringMat2.color.setHex(0x7f93b8);
    w.glow.material.color.setHex(0x7f93b8);
    w.light.color.setHex(0x7f93b8);
  }
}
WARP_DEFS.forEach(function (d, i) { makeWarpStone(d, i); });
/* v6: 원신풍 워프 비석 빛기둥 — 멀리서도 보이는 하늘로 솟는 빛줄기 (비활성=붉은/흐린 빛, 활성=금빛/청록) */
const beamTex = (function () {
  const c = document.createElement('canvas'); c.width = 16; c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 128, 0, 0);
  gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  gr.addColorStop(0.65, 'rgba(255,255,255,0.16)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 16, 128);
  const t = new THREE.CanvasTexture(c); t.needsUpdate = true; return t;
})();
const warpBeams = [];
WARPS.forEach(function (w, i) {
  const mat = new THREE.MeshBasicMaterial({ map: beamTex, color: 0x7fe6ff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.98, 120, 10, 1, true), mat);
  beam.position.set(w.x, w.y + 60, w.z); beam.renderOrder = 3;
  scene.add(beam);
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 120, 6, 1, true), mat.clone());
  core.material.opacity = 0.7; core.position.copy(beam.position); scene.add(core);
  w.beam = beam; w.beamCore = core; w.beamMat = mat;
  warpBeams.push({ w: w, beam: beam, core: core, ph: i * 1.3 });
});
function applyWarpBeam(w) {
  if (!w.beamMat) return;
  if (w.unlocked) { w.beamMat.color.setHex(0xffd86b); w.beamMat.opacity = 0.42; w.beamCore.material.color.setHex(0xfff2c0); w.beamCore.material.opacity = 0.72; }
  else { w.beamMat.color.setHex(0xff7d6a); w.beamMat.opacity = 0.26; w.beamCore.material.color.setHex(0xffb0a0); w.beamCore.material.opacity = 0.38; }
}
WARPS.forEach(function (w) { applyWarpBeam(w); });

const STELES = [];
function makeStele(def, idx) {
  const y = floorY(def.x, def.z);
  const g = new THREE.Group();
  const stone = toonTexMat(0x9da8c8, 'stone', 1), stoneDark = toonTexMat(0x6f7a9c, 'stone', 1);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.9, 0.28, 8), stoneDark); base.position.y = 0.14; base.castShadow = true; base.receiveShadow = true; g.add(base);
  const slab = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.85, 0.34), stone); slab.position.y = 1.12; slab.rotation.x = -0.08; slab.castShadow = true; slab.receiveShadow = true; g.add(slab);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.72, 0.5, 4), stoneDark); cap.position.y = 2.25; cap.rotation.y = Math.PI / 4; cap.castShadow = true; g.add(cap);
  const glyphMat = basicMat(0x8fe8ff, { transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const glyph = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 1.05), glyphMat); glyph.position.set(0, 1.16, 0.185); glyph.rotation.x = -0.08; g.add(glyph);
  const glow = glowSprite(0x7fe6ff, 1.9, 0.34); glow.position.y = 1.3; g.add(glow);
  g.position.set(def.x, y, def.z);
  parentForPoint(def.x, def.z).add(g);
  addCollider(def.x, def.z, 0.62);
  const s = { idx: idx, id: def.id, x: def.x, z: def.z, y: y, title: def.title, text: def.text, read: false, group: g, glyphMat: glyphMat, glow: glow };
  STELES.push(s);
  const ph = idx * 0.9;
  animators.push(function (t) {
    glyphMat.opacity = (s.read ? 0.35 : 0.7) + Math.sin(t * 2.6 + ph) * 0.18;
    glow.material.opacity = (s.read ? 0.14 : 0.3) + Math.sin(t * 2.6 + ph) * 0.06;
  });
  return s;
}
STELE_DEFS.forEach(function (d, i) { makeStele(d, i); });
function refreshSteleVisual(s) {
  s.glyphMat.color.setHex(s.read ? 0xffe08a : 0x8fe8ff);
  s.glow.material.color.setHex(s.read ? 0xffd27a : 0x7fe6ff);
}

/* ------- 1) 서리봉 설산 유적 (Frostpeak Snowfield Ruins) ------- */
(function buildFrostBiome() {
  const G = biomeGroups.frost;
  const iceStone = toonTexMat(0xd6e8f8, 'snow', 2), iceStoneDark = toonTexMat(0x9bb8d8, 'ice', 2), iceWarm = toonTexMat(0xf2f8ff, 'snow', 1.5);
  const iceMat = toonMat(0x9fe0ff, { emissive: 0x3fb8f0, emissiveIntensity: 0.75 });
  const iceMat2 = toonMat(0xd6f4ff, { emissive: 0x7fd8ff, emissiveIntensity: 0.55 });
  const runeMat = basicMat(0x9fe8ff, { transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide, fog: false });
  const ax = FROST.x, az = FROST.z, ay = FROST.y;
  /* frozen arena dais */
  const fy = ay + ARENA_FLOOR_LIFT;
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(ARENA_FLOOR_R, ARENA_BEVEL_R, ARENA_SLAB_H, 72), iceStoneDark);
  disc.position.set(ax, fy - ARENA_SLAB_H / 2, az); disc.receiveShadow = true; G.add(disc);
  const topRing = new THREE.Mesh(new THREE.RingGeometry(13.6, 15.0, 56), decalMat(0xdcecfb, { polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  topRing.rotation.x = -Math.PI / 2; topRing.position.set(ax, fy + 0.035, az); G.add(topRing);
  const rune1 = new THREE.Mesh(new THREE.RingGeometry(5.6, 6.2, 56), runeMat); rune1.rotation.x = -Math.PI / 2; rune1.position.set(ax, fy + 0.055, az); G.add(rune1);
  const rune2 = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.6, 40), runeMat.clone()); rune2.rotation.x = -Math.PI / 2; rune2.position.set(ax, fy + 0.065, az); G.add(rune2);
  animators.push(function (t) { rune1.rotation.z = t * 0.25; rune2.rotation.z = -t * 0.5; runeMat.opacity = 0.6 + Math.sin(t * 2.3) * 0.2; rune2.material.opacity = 0.55 + Math.sin(t * 2.3 + 1) * 0.2; });
  /* broken icy colonnade around the dais (entrance gap faces south +z) */
  const colGeo = new THREE.CylinderGeometry(0.5, 0.58, 1, 10);
  const colCap = new THREE.BoxGeometry(1.25, 0.3, 1.25);
  const colBase = new THREE.BoxGeometry(1.3, 0.34, 1.3);
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * TAU + 0.35;
    let da = a - Math.PI / 2; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
    if (Math.abs(da) < 0.42) continue;
    const x = ax + Math.cos(a) * 13.4, z = az + Math.sin(a) * 13.4;
    const broken = i % 3 === 1;
    const h = broken ? 1.8 : 4.4 + (i % 2) * 0.5;
    const g = new THREE.Group();
    const b0 = new THREE.Mesh(colBase, iceStoneDark); b0.position.y = 0.17; b0.castShadow = true; b0.receiveShadow = true; g.add(b0);
    const sh = new THREE.Mesh(colGeo, i % 2 ? iceWarm : iceStone); sh.scale.y = h; sh.position.y = 0.34 + h / 2; sh.castShadow = true; sh.receiveShadow = true; g.add(sh);
    if (!broken) { const cp = new THREE.Mesh(colCap, iceWarm); cp.position.y = 0.34 + h + 0.15; cp.castShadow = true; g.add(cp); }
    else { const sn = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.6, 8), iceMat2); sn.position.y = 0.34 + h + 0.2; g.add(sn); }
    g.position.set(x, fy, z); g.rotation.y = -a; G.add(g);
    addCollider(x, z, 0.78);
  }
  /* tall glacier pillars (빙하 기둥) ringing the ruins */
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * TAU + 0.15;
    const rr = 24 + (i % 3) * 3.5;
    const x = ax + Math.cos(a) * rr, z = az + Math.sin(a) * rr;
    if (corridorDist(x, z) < 6) continue;
    const y = groundH(x, z);
    const h = 7 + (i % 3) * 2.6;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.35, h, 6), i % 2 ? iceMat : iceMat2);
    m.position.set(x, y + h / 2 - 0.3, z); m.rotation.y = i; m.rotation.z = (i % 2 ? 0.06 : -0.05); m.castShadow = true; G.add(m);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.5, 6), iceMat2); tip.position.set(x + (i % 2 ? 0.15 : -0.12), y + h + 0.4, z); tip.castShadow = true; G.add(tip);
    addCollider(x, z, 1.0);
    const gl = glowSprite(0x9fe8ff, 4.2, 0.26); gl.position.set(x, y + h * 0.8, z); G.add(gl);
  }
  /* frozen ruins walls: two broken arcs */
  const walls = [[-25, -266, 0.6, 7], [25, -301, 2.9, 6]];
  walls.forEach(function (w, wi) {
    const cx = ax + w[0], cz = az + (w[1] + 285), n = w[3];
    for (let k = 0; k < n; k++) {
      const a = w[2] + (k - (n - 1) / 2) * 0.21;
      const x = cx + Math.cos(a) * 4.2, z = cz + Math.sin(a) * 4.2;
      const y = groundH(x, z);
      const h = 1.1 + ((k + wi) % 3) * 0.65;
      const blk = new THREE.Mesh(new THREE.BoxGeometry(1.7, h, 0.7), (k + wi) % 2 ? iceStone : iceStoneDark);
      blk.position.set(x, y + h / 2 - 0.1, z); blk.rotation.y = -a + Math.PI / 2; blk.rotation.z = (k % 2 ? 0.03 : -0.04); blk.castShadow = true; blk.receiveShadow = true; G.add(blk);
      addCollider(x, z, 0.85);
    }
  });
  /* ice crystal clusters on the snowfield */
  for (let i = 0; i < 9; i++) {
    const a = i * 2.1 + 0.4, rr = 34 + (i % 4) * 13;
    const x = ax + Math.cos(a) * rr, z = az + Math.sin(a) * rr;
    if (corridorDist(x, z) < 5.5) continue;
    const y = groundH(x, z);
    const g = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const h = 1.6 + ((i + k) % 3) * 1.3;
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.4, 0), k === 1 ? iceMat2 : iceMat);
      m.scale.set(0.85, h * 0.75, 0.85); m.position.set((k - 1) * 0.45, h * 0.3, (k % 2) * 0.3); m.rotation.z = (k - 1) * 0.22;
      m.castShadow = true; g.add(m);
    }
    const gl = glowSprite(0x8fe6ff, 2.8, 0.3); gl.position.y = 1.2; g.add(gl);
    g.position.set(x, y, z); G.add(g);
    addCollider(x, z, 0.7);
  }
  /* gate pillars where the causeway enters the snowfield */
  [-4.8, 4.8].forEach(function (ox) {
    const x = ax + ox, z = -174;
    const y = floorY(x, z);
    const p = new THREE.Mesh(new THREE.BoxGeometry(1.3, 4.0, 1.3), iceStone); p.position.set(x, y + 2.0, z); p.castShadow = true; p.receiveShadow = true; G.add(p);
    const c = new THREE.Mesh(new THREE.ConeGeometry(1.05, 1.2, 4), iceMat2); c.position.set(x, y + 4.6, z); c.rotation.y = Math.PI / 4; c.castShadow = true; G.add(c);
    addCollider(x, z, 0.95);
    const gl = glowSprite(0x9fe8ff, 2.6, 0.35); gl.position.set(x, y + 4.6, z); G.add(gl);
  });
})();

/* ------- 2) 잿빛 화산·흑요석 협곡 (Ashfall Volcano · Obsidian Canyon) ------- */
const lavaMats = [];
(function buildVolcanoBiome() {
  const G = biomeGroups.volcano;
  const obsMat = toonTexMat(0x3a3040, 'basalt', 2), obsMat2 = toonTexMat(0x4a3c52, 'basalt', 1.5), obsEdge = toonTexMat(0x5a4458, 'basalt', 2, { emissive: 0x5a1608, emissiveIntensity: 0.35 });
  const emberMat = toonTexMat(0xff8a3a, 'lava', 1.5, { emissive: 0xff5a14, emissiveIntensity: 1.4 });
  const runeMat = basicMat(0xff8a3c, { transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide, fog: false });
  const ax = VOLCANO.x, az = VOLCANO.z, ay = VOLCANO.y;
  /* obsidian caldera dais */
  const fy = ay + ARENA_FLOOR_LIFT;
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(ARENA_FLOOR_R, ARENA_BEVEL_R, ARENA_SLAB_H, 72), obsMat);
  disc.position.set(ax, fy - ARENA_SLAB_H / 2, az); disc.receiveShadow = true; G.add(disc);
  const topRing = new THREE.Mesh(new THREE.RingGeometry(13.4, 15.0, 56), decalMat(0x513f58, { polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  topRing.rotation.x = -Math.PI / 2; topRing.position.set(ax, fy + 0.035, az); G.add(topRing);
  const rune1 = new THREE.Mesh(new THREE.RingGeometry(5.8, 6.4, 56), runeMat); rune1.rotation.x = -Math.PI / 2; rune1.position.set(ax, fy + 0.055, az); G.add(rune1);
  const rune2 = new THREE.Mesh(new THREE.RingGeometry(2.3, 2.7, 40), runeMat.clone()); rune2.rotation.x = -Math.PI / 2; rune2.position.set(ax, fy + 0.065, az); G.add(rune2);
  animators.push(function (t) { rune1.rotation.z = t * 0.3; rune2.rotation.z = -t * 0.55; runeMat.opacity = 0.65 + Math.sin(t * 2.8) * 0.22; rune2.material.opacity = 0.55 + Math.sin(t * 2.8 + 1) * 0.22; });
  /* obsidian spires ring around the caldera (entrance gaps) */
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * TAU + 0.2;
    let da = a - Math.atan2(88 - az, 220 - ax); while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
    if (Math.abs(da) < 0.5) continue;
    const x = ax + Math.cos(a) * 13.7, z = az + Math.sin(a) * 13.7;
    const h = 4.6 + (i % 3) * 1.8;
    const m = new THREE.Mesh(new THREE.ConeGeometry(1.0, h, 5), i % 2 ? obsMat : obsMat2);
    m.position.set(x, fy + h / 2 - 0.2, z); m.rotation.y = i * 0.7; m.rotation.z = (i % 2 ? 0.07 : -0.06); m.castShadow = true; G.add(m);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.09, 6, 12), emberMat); band.rotation.x = Math.PI / 2; band.position.set(x, fy + h * 0.55, z); G.add(band);
    addCollider(x, z, 0.9);
    const gl = glowSprite(0xff8a3c, 2.6, 0.3); gl.position.set(x, fy + h * 0.75, z); G.add(gl);
  }
  /* jagged obsidian spikes on the outer rim */
  for (let i = 0; i < 22; i++) {
    const a = i / 22 * TAU + 0.1;
    const rr = 21 + (i % 4) * 4.5;
    const x = ax + Math.cos(a) * rr, z = az + Math.sin(a) * rr;
    if (lavaDist(x, z) < 5.2 || corridorDist(x, z) < 5.5) continue;
    const y = groundH(x, z);
    const h = 4.2 + (i % 5) * 1.5;
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.75 + (i % 3) * 0.3, h, 5), i % 3 === 0 ? obsEdge : i % 2 ? obsMat : obsMat2);
    m.position.set(x, y + h / 2 - 0.4, z); m.rotation.y = i * 1.3; m.rotation.z = ((i % 3) - 1) * 0.14; m.castShadow = true; G.add(m);
    addCollider(x, z, 0.8);
  }
  /* flowing lava rivers (animated shader ribbons) */
  function buildLavaRibbon(pts, y, width) {
    const samples = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const steps = 14;
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        const x = lerp(pts[i][0], pts[i + 1][0], t), z = lerp(pts[i][1], pts[i + 1][1], t);
        const dx = pts[i + 1][0] - pts[i][0], dz = pts[i + 1][1] - pts[i][1], L = Math.hypot(dx, dz) || 1;
        samples.push({ x: x, z: z, nx: -dz / L, nz: dx / L, u: (i + t) / (pts.length - 1) });
      }
    }
    const last = pts[pts.length - 1];
    samples.push({ x: last[0], z: last[1], nx: samples[samples.length - 1].nx, nz: samples[samples.length - 1].nz, u: 1 });
    const pos = [], uv = [], idx = [];
    for (let i = 0; i < samples.length; i++) {
      const sm = samples[i];
      const w = width * 0.5 * (1 + 0.16 * Math.sin(sm.u * 22));
      pos.push(sm.x + sm.nx * w, y, sm.z + sm.nz * w, sm.x - sm.nx * w, y, sm.z - sm.nz * w);
      uv.push(sm.u * 26, 0, sm.u * 26, 1);
      if (i < samples.length - 1) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: uTime },
      vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }',
      fragmentShader: [
        'uniform float uTime; varying vec2 vUv;',
        'void main(){',
        '  float t = uTime;',
        '  float flow = sin(vUv.x * 3.2 - t * 4.2 + sin(vUv.y * 7.0 + t * 1.4) * 1.5);',
        '  float f = flow * 0.5 + 0.5;',
        '  vec3 deep = vec3(0.42, 0.05, 0.02); vec3 mid = vec3(1.0, 0.30, 0.04); vec3 hot = vec3(1.0, 0.88, 0.42);',
        '  vec3 col = mix(deep, mid, smoothstep(0.15, 0.75, f));',
        '  col = mix(col, hot, smoothstep(0.68, 0.97, f) * 0.9);',
        '  float edge = smoothstep(0.0, 0.16, vUv.y) * smoothstep(1.0, 0.84, vUv.y);',
        '  gl_FragColor = vec4(col * (0.62 + 0.5 * edge), 1.0);',
        '}'
      ].join('\n')
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 2;
    G.add(mesh);
    lavaMats.push(mat);
    return mesh;
  }
  LAVA_RIVERS.forEach(function (pts) { buildLavaRibbon(pts, 2.42, 5.8); });
  /* glowing lava pools at river mouths */
  const poolMat = new THREE.MeshBasicMaterial({ color: 0xff6a22, transparent: true, opacity: 0.92, fog: false });
  LAVA_RIVERS.forEach(function (pts, i) {
    const e = pts[pts.length - 1];
    const pool = new THREE.Mesh(new THREE.CircleGeometry(7.5 + i * 1.5, 26), poolMat);
    pool.rotation.x = -Math.PI / 2; pool.position.set(e[0], 2.4, e[1]); G.add(pool);
    const pl = new THREE.PointLight(0xff7a2a, 1.5, 34, 2); pl.position.set(e[0], 5.5, e[1]); G.add(pl);
  });
  const pl2 = new THREE.PointLight(0xff6a20, 1.6, 32, 2); pl2.position.set(ax, ay + 5, az); G.add(pl2);
  /* entrance gate pillars on the causeway */
  [-4.8, 4.8].forEach(function (ox) {
    const x = ax - 70 + ox * 0.7, z = 90 + ox * 0.7;
    const y = floorY(x, z);
    const p = new THREE.Mesh(new THREE.BoxGeometry(1.3, 4.4, 1.3), obsMat2); p.position.set(x, y + 2.2, z); p.castShadow = true; G.add(p);
    const c = new THREE.Mesh(new THREE.ConeGeometry(1.0, 1.4, 4), obsEdge); c.position.set(x, y + 5.0, z); c.rotation.y = Math.PI / 4; G.add(c);
    const em = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 0), emberMat); em.position.set(x, y + 4.6, z); G.add(em);
    addCollider(x, z, 0.95);
    const gl = glowSprite(0xff8a3c, 3.0, 0.4); gl.position.set(x, y + 4.8, z); G.add(gl);
  });
})();

/* ------- 3) 천공의 부유 신전 (Skyborne Floating Temple) ------- */
const skyAnim = [];
(function buildSkyBiome() {
  const G = biomeGroups.sky;
  const marble = toonTexMat(0xb6c4e2, 'marble', 2), marbleDark = toonTexMat(0x7f90ba, 'marble', 2), goldM = toonTexMat(0xffd56a, 'brass', 1.5, { emissive: 0x6b4a12, emissiveIntensity: 0.5 });
  const rockU = toonTexMat(0xa2b0ce, 'stone', 1.5), rockD = toonTexMat(0x8492ac, 'stone', 1.5);
  const glowCyan = toonMat(0xa8ecff, { emissive: 0x45c4ff, emissiveIntensity: 0.9 });
  const runeMat = basicMat(0xffe08a, { transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide, fog: false });
  const runeCyan = basicMat(0x8fe8ff, { transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide, fog: false });

  /* floating platforms */
  SKY_PLATFORMS.forEach(function (p, pi) {
    const g = new THREE.Group();
    const slab = new THREE.Mesh(new THREE.CylinderGeometry(p.r, p.r * 0.9, 1.4, 48), marble);
    slab.position.y = -0.7; slab.castShadow = true; slab.receiveShadow = true; g.add(slab);
    /* v7: inlays were protruding 7-11cm above the walk surface (physics p.y) and coplanar-fighting;
       now flat decals hugging the slab top with polygon offset (no z-fight, feet sit on the surface) */
    const inlayRingMat = decalMat(0x7f90ba, { polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const topInlay = new THREE.Mesh(new THREE.RingGeometry(p.r * 0.86, p.r * 0.97, 56), inlayRingMat); topInlay.rotation.x = -Math.PI / 2; topInlay.position.y = 0.012; g.add(topInlay);
    const inlayDiscMat = decalMat(0xc4cfe6, { polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    const topInlay2 = new THREE.Mesh(new THREE.CircleGeometry(p.r * 0.86, 56), inlayDiscMat); topInlay2.rotation.x = -Math.PI / 2; topInlay2.position.y = 0.02; g.add(topInlay2);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(p.r - 0.1, 0.26, 8, 48), goldM); rim.rotation.x = Math.PI / 2; rim.position.y = -0.25; g.add(rim);
    const under = new THREE.Mesh(new THREE.ConeGeometry(p.r * 0.86, p.r * 1.85, 16), pi % 2 ? rockD : rockU);
    under.rotation.x = Math.PI; under.position.y = -1.4 - p.r * 0.92; under.castShadow = true; g.add(under);
    const under2 = new THREE.Mesh(new THREE.ConeGeometry(p.r * 0.42, p.r * 0.9, 8), rockD);
    under2.rotation.x = Math.PI; under2.position.set(p.r * 0.28, -1.4 - p.r * 0.4, -p.r * 0.2); g.add(under2);
    g.position.set(p.x, p.y, p.z);
    G.add(g);
    if (p.main) {
      /* main temple arena: rune rings, columns, arch & floating storm crystal */
      const r1 = new THREE.Mesh(new THREE.RingGeometry(5.8, 6.4, 56), runeMat); r1.rotation.x = -Math.PI / 2; r1.position.set(p.x, p.y + 0.04, p.z); G.add(r1);
      const r2 = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.7, 40), runeCyan); r2.rotation.x = -Math.PI / 2; r2.position.set(p.x, p.y + 0.05, p.z); G.add(r2);
      const r3 = new THREE.Mesh(new THREE.RingGeometry(11.6, 12.2, 56), runeCyan.clone()); r3.rotation.x = -Math.PI / 2; r3.position.set(p.x, p.y + 0.045, p.z); G.add(r3);
      skyAnim.push(function (t) { r1.rotation.z = t * 0.3; r2.rotation.z = -t * 0.55; r3.rotation.z = t * 0.22; runeMat.opacity = 0.65 + Math.sin(t * 2.4) * 0.22; });
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * TAU + 0.39;
        if (Math.abs(Math.sin(a)) > 0.93) continue; /* gap at south & north stairs */
        const x = p.x + Math.cos(a) * 13.2, z = p.z + Math.sin(a) * 13.2;
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 5.2, 10), marble); col.position.set(x, p.y + 2.6, z); col.castShadow = true; G.add(col);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.34, 1.25), goldM); cap.position.set(x, p.y + 5.3, z); cap.castShadow = true; G.add(cap);
        const base = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.3, 1.3), marbleDark); base.position.set(x, p.y + 0.15, z); G.add(base);
        addCollider(x, z, 0.75, p.y - 1, p.y + 6);
      }
      /* storm crystal above the arena */
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.0, 0), glowCyan);
      crystal.scale.set(0.85, 2.2, 0.85); crystal.position.set(p.x, p.y + 10.5, p.z); G.add(crystal);
      const cg = glowSprite(0x8fe8ff, 4.6, 0.38); cg.position.set(p.x, p.y + 10.5, p.z); G.add(cg);
      const cl = new THREE.PointLight(0x8fe8ff, 0.55, 30, 2); cl.position.set(p.x, p.y + 9.5, p.z); G.add(cl);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.09, 8, 36), goldM); halo.rotation.x = Math.PI / 2; halo.position.set(p.x, p.y + 10.5, p.z); G.add(halo);
      const halo2 = new THREE.Mesh(new THREE.TorusGeometry(3.3, 0.07, 8, 36), goldM); halo2.position.set(p.x, p.y + 10.5, p.z); G.add(halo2);
      skyAnim.push(function (t) { crystal.rotation.y = t * 0.8; crystal.position.y = p.y + 10.5 + Math.sin(t * 1.5) * 0.25; cg.position.y = crystal.position.y; halo.rotation.z = t * 0.6; halo2.rotation.y = t * 0.5; halo2.rotation.x = Math.sin(t * 0.4) * 0.5; cl.intensity = 0.5 + Math.sin(t * 2.8) * 0.12; cg.scale.setScalar(4.6 + Math.sin(t * 2.8) * 0.6); });
    } else {
      /* satellite shrine: small pillar + brazier crystal */
      const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 3.2, 8), marble); sh.position.set(p.x + (pi % 2 ? 2.4 : -2.4), p.y + 1.6, p.z + 1.8); sh.castShadow = true; G.add(sh);
      const or = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), glowCyan); or.scale.set(0.8, 1.5, 0.8); or.position.set(p.x + (pi % 2 ? 2.4 : -2.4), p.y + 4.0, p.z + 1.8); G.add(or);
      const gg = glowSprite(0x8fe8ff, 2.8, 0.4); gg.position.copy(or.position); G.add(gg);
      addCollider(p.x + (pi % 2 ? 2.4 : -2.4), p.z + 1.8, 0.6, p.y - 1, p.y + 6);
      skyAnim.push(function (t) { or.rotation.y = t * 1.4; or.position.y = p.y + 4.0 + Math.sin(t * 2 + pi) * 0.15; });
    }
  });
  /* marble bridges with gold railings between platforms */
  SKY_BRIDGES.forEach(function (b) {
    const x1 = b.seg[0], z1 = b.seg[1], x2 = b.seg[2], z2 = b.seg[3];
    const dx = x2 - x1, dz = z2 - z1, L = Math.hypot(dx, dz) + 1.2, yaw = Math.atan2(dx, dz);
    const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(b.w, 0.5, L), marble); deck.position.set(cx, b.y - 0.25, cz); deck.rotation.y = yaw; deck.receiveShadow = true; deck.castShadow = true; G.add(deck);
    [-1, 1].forEach(function (side) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.62, L), goldM); rail.position.set(cx + Math.cos(yaw) * side * (b.w / 2 - 0.15), b.y + 0.35, cz - Math.sin(yaw) * side * (b.w / 2 - 0.15)); rail.rotation.y = yaw; G.add(rail);
    });
  });
  /* updraft geysers: glowing wind columns + rising rings */
  UPDRAFTS.forEach(function (u, ui) {
    const gy = groundH(u.x, u.z);
    const h = u.top - gy;
    const colGeo = new THREE.CylinderGeometry(u.r * 0.72, u.r * 0.95, h, 18, 1, true);
    const colMat = new THREE.MeshBasicMaterial({ color: 0xbff0ff, transparent: true, opacity: 0.075, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const col = new THREE.Mesh(colGeo, colMat); col.position.set(u.x, gy + h / 2, u.z); G.add(col);
    const baseRing = new THREE.Mesh(new THREE.RingGeometry(u.r * 0.72, u.r, 36), runeCyan.clone()); baseRing.rotation.x = -Math.PI / 2; baseRing.position.set(u.x, gy + 0.08, u.z); G.add(baseRing);
    const rings = [];
    for (let k = 0; k < 4; k++) {
      const rm = new THREE.Mesh(new THREE.TorusGeometry(u.r * (0.42 + k * 0.1), 0.08, 6, 26), basicMat(0xbff0ff, { transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      rm.rotation.x = Math.PI / 2; rm.position.set(u.x, gy + 1, u.z); G.add(rm); rings.push(rm);
    }
    skyAnim.push(function (t) {
      for (let k = 0; k < rings.length; k++) {
        const p = ((t * 0.32 + k / rings.length + ui * 0.17) % 1);
        rings[k].position.y = gy + 0.6 + p * (h - 1);
        rings[k].scale.setScalar(0.7 + p * 0.5);
        rings[k].material.opacity = Math.sin(p * Math.PI) * 0.6;
      }
      colMat.opacity = 0.06 + Math.sin(t * 2.2 + ui) * 0.02;
    });
  });
  /* highland plaza: sky-shrine ground ring under the floating temple */
  const pl = new THREE.Mesh(new THREE.RingGeometry(13.0, 15.2, 56), runeMat.clone()); pl.rotation.x = -Math.PI / 2; pl.position.set(SKY.x, SKY.y + 0.07, SKY.z); G.add(pl);
  const pl2 = new THREE.Mesh(new THREE.RingGeometry(5.5, 6.0, 48), runeCyan.clone()); pl2.rotation.x = -Math.PI / 2; pl2.position.set(SKY.x, SKY.y + 0.08, SKY.z); G.add(pl2);
  skyAnim.push(function (t) { pl.rotation.z = -t * 0.15; pl2.rotation.z = t * 0.3; });
  /* ancient white pillars on the highland around the plaza */
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * TAU + 0.5;
    const x = SKY.x + Math.cos(a) * 19, z = SKY.z + Math.sin(a) * 19;
    if (corridorDist(x, z) < 5) continue;
    const y = groundH(x, z);
    const h = i % 2 ? 5.2 : 2.8;
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.68, h, 10), i % 2 ? marble : marbleDark); p.position.set(x, y + h / 2 - 0.15, z); p.castShadow = true; G.add(p);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.3, 1.3), goldM); cap.position.set(x, y + h + 0.05, z); G.add(cap);
    addCollider(x, z, 0.8);
  }
})();

/* ============================================================================
   v5: FOUR THEMED BIOMES — 심연 산호 해구 · 황금 사막·피라미드 · 형광 버섯 환상숲 · 고대 시계탑 유적
   ============================================================================ */
function aimQuat(mesh, dx, dy, dz) {
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize());
}

/* ------- 1) 심연 산호 해구 (Abyssal Coral Trench) ------- */
(function buildCoralBiome() {
  const G = biomeGroups.coral;
  const marble = toonTexMat(0xd8f0ea, 'marbleTile', 2), marbleDark = toonTexMat(0x7fb8b6, 'stone', 2), reefStone = toonTexMat(0x9be0d6, 'stone', 2), reefDark = toonTexMat(0x4a9aa0, 'basalt', 2), sandM = toonTexMat(0xc8f6e8, 'sand', 2);
  const glowA = toonMat(0x7fffe0, { emissive: 0x2fe0c0, emissiveIntensity: 1.1 });
  const glowB = toonMat(0x9fdcff, { emissive: 0x3fa8ff, emissiveIntensity: 1.0 });
  const glowC = toonMat(0xff9fe0, { emissive: 0xff4fc0, emissiveIntensity: 0.9 });
  const runeMat = basicMat(0x7fffe0, { transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide, fog: false });
  const ax = CORAL.x, az = CORAL.z, ay = CORAL.y;
  const ux = 0.418, uz = -0.909;     /* toward the causeway entrance */
  const px = 0.909, pz = 0.418;      /* perpendicular to the approach */
  const yawU = Math.atan2(ux, uz);
  const gapA = Math.atan2(uz, ux);
  /* sunken temple dais */
  const fy = ay + ARENA_FLOOR_LIFT;
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(ARENA_FLOOR_R, ARENA_BEVEL_R, ARENA_SLAB_H, 72), reefDark);
  disc.position.set(ax, fy - ARENA_SLAB_H / 2, az); disc.receiveShadow = true; G.add(disc);
  const topRing = new THREE.Mesh(new THREE.RingGeometry(13.4, 15.0, 56), decalMat(0xbff6ea, { polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  topRing.rotation.x = -Math.PI / 2; topRing.position.set(ax, fy + 0.035, az); G.add(topRing);
  const rune1 = new THREE.Mesh(new THREE.RingGeometry(5.8, 6.4, 56), runeMat); rune1.rotation.x = -Math.PI / 2; rune1.position.set(ax, fy + 0.055, az); G.add(rune1);
  const rune2 = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.7, 40), runeMat.clone()); rune2.rotation.x = -Math.PI / 2; rune2.position.set(ax, fy + 0.065, az); G.add(rune2);
  animators.push(function (t) { rune1.rotation.z = t * 0.28; rune2.rotation.z = -t * 0.55; runeMat.opacity = 0.62 + Math.sin(t * 2.4) * 0.2; rune2.material.opacity = 0.55 + Math.sin(t * 2.4 + 1) * 0.2; });
  /* kraken vortex: rotating spiral arcs + centre whirl */
  const vortexArcs = [];
  for (let k = 0; k < 3; k++) {
    const arcGeo = new THREE.RingGeometry(3.0 + k * 3.4, 4.4 + k * 3.4, 40, 1, k * 2.1, 1.9);
    arcGeo.rotateX(-Math.PI / 2);
    const arc = new THREE.Mesh(arcGeo, basicMat(k % 2 ? 0x5fffe0 : 0x9fdcff, { transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, fog: false }));
    arc.position.set(ax, fy + 0.085 + k * 0.006, az); G.add(arc); vortexArcs.push(arc);
  }
  const whirlDisc = new THREE.Mesh(new THREE.CircleGeometry(3.4, 26), basicMat(0x7fffe0, { transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, fog: false }));
  whirlDisc.rotation.x = -Math.PI / 2; whirlDisc.position.set(ax, fy + 0.075, az); G.add(whirlDisc);
  animators.push(function (t) { for (let k = 0; k < 3; k++) vortexArcs[k].rotation.y = t * (0.42 - k * 0.07) * (k % 2 ? -1 : 1); whirlDisc.scale.setScalar(1 + Math.sin(t * 2.4) * 0.08); });
  /* sunken temple colonnade around the dais (entrance gap faces the causeway) */
  const colGeo = new THREE.CylinderGeometry(0.52, 0.62, 1, 10);
  const colCap = new THREE.BoxGeometry(1.3, 0.3, 1.3);
  const colBase = new THREE.BoxGeometry(1.34, 0.34, 1.34);
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * TAU + 0.3;
    let da = a - gapA; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
    if (Math.abs(da) < 0.42) continue;
    const x = ax + Math.cos(a) * 13.5, z = az + Math.sin(a) * 13.5;
    const broken = i % 3 === 1;
    const h = broken ? 2.0 : 4.6 + (i % 2) * 0.6;
    const g = new THREE.Group();
    const b0 = new THREE.Mesh(colBase, reefDark); b0.position.y = 0.17; b0.castShadow = true; b0.receiveShadow = true; g.add(b0);
    const sh = new THREE.Mesh(colGeo, i % 2 ? reefStone : sandM); sh.scale.y = h; sh.position.y = 0.34 + h / 2; sh.castShadow = true; sh.receiveShadow = true; g.add(sh);
    if (!broken) { const cp = new THREE.Mesh(colCap, sandM); cp.position.y = 0.34 + h + 0.15; cp.castShadow = true; g.add(cp); }
    else { const co = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), i % 2 ? glowA : glowC); co.scale.y = 0.6; co.position.y = 0.34 + h + 0.2; g.add(co); }
    for (let k = 0; k < 2; k++) { const co = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.7 + k * 0.3, 5), k ? glowA : glowC); co.position.set(0.5, 1.0 + k * 1.2, k ? 0.3 : -0.2); co.rotation.z = 0.7; g.add(co); }
    g.position.set(x, fy, z); g.rotation.y = -a; G.add(g);
    addCollider(x, z, 0.8);
  }
  /* arena rim: giant coral pillars + giant clams with glowing pearls */
  for (let i = 0; i < 6; i++) {
    const a = gapA + 0.78 + i * (TAU - 1.56) / 5;
    const rr = 18.2;
    const x = ax + Math.cos(a) * rr, z = az + Math.sin(a) * rr;
    const h = 4.6 + (i % 3) * 1.5;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.0, h, 7), i % 2 ? reefStone : reefDark);
    stem.position.set(x, fy + h / 2, z); stem.rotation.z = Math.cos(a) * 0.12; stem.rotation.x = -Math.sin(a) * 0.12; stem.castShadow = true; G.add(stem);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.85, 12, 9), i % 3 === 0 ? glowA : i % 3 === 1 ? glowB : glowC);
    bulb.position.set(x + Math.cos(a) * 0.3, fy + h + 0.15, z + Math.sin(a) * 0.3); bulb.scale.y = 0.65; G.add(bulb);
    const gl = glowSprite(i % 3 === 1 ? 0x8fd8ff : 0x6fffe0, 3.6, 0.32); gl.position.set(x, fy + h * 0.9, z); G.add(gl);
    addCollider(x, z, 1.0);
  }
  for (let i = 0; i < 5; i++) {
    const a = gapA + 1.15 + i * (TAU - 2.3) / 4;
    const rr = 20.8 + (i % 2) * 1.8;
    const x = ax + Math.cos(a) * rr, z = az + Math.sin(a) * rr;
    const y = floorY(x, z);
    const g = new THREE.Group();
    const shellM = toonMat(i % 2 ? 0xffb8dc : 0xbfe8ff, { emissive: 0x6a3a7a, emissiveIntensity: 0.25 });
    const lower = new THREE.Mesh(new THREE.SphereGeometry(1.05, 12, 8, 0, TAU, Math.PI / 2, Math.PI / 2), shellM); lower.scale.set(1, 0.55, 0.8); lower.castShadow = true; g.add(lower);
    const upper = new THREE.Mesh(new THREE.SphereGeometry(1.05, 12, 8, 0, TAU, 0, Math.PI / 2), shellM); upper.scale.set(1, 0.5, 0.8); upper.position.y = 0.52; upper.rotation.x = -0.55; upper.castShadow = true; g.add(upper);
    const pearlM = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), toonMat(0xfff4c8, { emissive: 0xffd76a, emissiveIntensity: 1.3 })); pearlM.position.set(0, 0.42, 0.2); g.add(pearlM);
    const gl = glowSprite(0xffe6a0, 2.2, 0.4); gl.position.set(0, 0.5, 0.2); g.add(gl);
    g.position.set(x, y, z); g.rotation.y = -a; G.add(g);
    addCollider(x, z, 1.0);
  }
  /* landmark: sunken marble arcade bridge (d 19 -> 51) */
  const br = CORAL_BRIDGES[0];
  {
    const cx = (br.x1 + br.x2) / 2, cz = (br.z1 + br.z2) / 2;
    const L = Math.hypot(br.x2 - br.x1, br.z2 - br.z1);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(br.w, 0.34, L + 1.0), marble); deck.position.set(cx, br.y - 0.17, cz); deck.rotation.y = yawU; deck.receiveShadow = true; deck.castShadow = true; G.add(deck);
    const inlay = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.05, L + 0.6), basicMat(0x7fffe0, { transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); inlay.position.set(cx, br.y + 0.02, cz); inlay.rotation.y = yawU; G.add(inlay);
    [-1, 1].forEach(function (s) {
      const rx = px * s * (br.w / 2 - 0.22), rz = pz * s * (br.w / 2 - 0.22);
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, L + 0.8), marbleDark); curb.position.set(cx + rx, br.y + 0.2, cz + rz); curb.rotation.y = yawU; curb.castShadow = true; G.add(curb);
      for (let q = 0; q < 8; q++) {
        const t = (q + 0.5) / 8;
        const gx = br.x1 + (br.x2 - br.x1) * t + rx, gz = br.z1 + (br.z2 - br.z1) * t + rz;
        const co = new THREE.Mesh(new THREE.SphereGeometry(0.2 + (q % 3) * 0.05, 7, 5), q % 3 === 0 ? glowA : q % 3 === 1 ? glowC : glowB);
        co.position.set(gx, br.y + 0.46, gz); G.add(co);
      }
    });
    for (let q = 0; q < 6; q++) {
      const t = (q + 0.5) / 6;
      const lx = br.x1 + (br.x2 - br.x1) * t, lz = br.z1 + (br.z2 - br.z1) * t;
      const gy = groundH(lx - px * 2.2, lz - pz * 2.2);
      const h = Math.max(0.4, br.y - gy);
      [-1, 1].forEach(function (s) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.7, h, 0.7), marbleDark);
        pier.position.set(lx + px * s * 2.1, gy + h / 2, lz + pz * s * 2.1); G.add(pier);
      });
    }
    /* arcade: 6 column pairs + arches with glowing keystones and hanging kelp */
    const colG = new THREE.CylinderGeometry(0.4, 0.48, 1, 10);
    const capG = new THREE.BoxGeometry(1.05, 0.26, 1.05);
    const baseG = new THREE.BoxGeometry(1.1, 0.3, 1.1);
    for (let i = 0; i < 6; i++) {
      const d = 22 + i * 5.6;
      const bx = ax + ux * d, bz = az + uz * d;
      [-1, 1].forEach(function (s) {
        const x = bx + px * s * 3.5, z = bz + pz * s * 3.5;
        const y = floorY(x, z);
        const broken = (i === 2 || i === 4) && s > 0;
        const h = broken ? 2.2 : 4.3 + ((i + (s > 0 ? 1 : 0)) % 2) * 0.4;
        const g = new THREE.Group();
        const b0 = new THREE.Mesh(baseG, marbleDark); b0.position.y = 0.15; b0.castShadow = true; b0.receiveShadow = true; g.add(b0);
        const sh = new THREE.Mesh(colG, (i + (s > 0 ? 1 : 0)) % 2 ? marble : marbleDark); sh.scale.y = h; sh.position.y = 0.3 + h / 2; sh.castShadow = true; sh.receiveShadow = true; g.add(sh);
        if (!broken) { const cp = new THREE.Mesh(capG, marble); cp.position.y = 0.3 + h + 0.13; cp.castShadow = true; g.add(cp); }
        else { const co = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), glowC); co.scale.y = 0.6; co.position.y = 0.3 + h + 0.15; g.add(co); }
        g.position.set(x, y - 0.05, z); g.rotation.y = i * 0.5; G.add(g);
        addCollider(x, z, 0.62);
      });
      const arch = new THREE.Mesh(new THREE.TorusGeometry(3.5, 0.34, 8, 20, Math.PI), (i % 2) ? marble : marbleDark);
      arch.position.set(bx, br.y + 4.35, bz); arch.rotation.y = yawU; arch.castShadow = true; G.add(arch);
      const key = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), i % 2 ? glowA : glowC); key.position.set(bx, br.y + 4.35 + 3.55, bz); key.scale.set(0.8, 1.4, 0.8); G.add(key);
      const kgl = glowSprite(i % 2 ? 0x7fffe0 : 0xff9fe0, 2.6, 0.42); kgl.position.set(bx, br.y + 4.35 + 3.55, bz); G.add(kgl);
      for (let q = 0; q < 3; q++) {
        const hx = bx + px * (q - 1) * 1.9, hz = bz + pz * (q - 1) * 1.9;
        const kp = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.4 + q * 0.35, 4), q % 2 ? glowA : toonMat(0x4fc8b0)); kp.position.set(hx, br.y + 5.0, hz); kp.rotation.x = Math.PI; G.add(kp);
      }
    }
  }
  /* entrance: underwater arch on the causeway gate (-145.3, 310.7) */
  {
    const gx = CORAL.x + 0.417 * 83.4, gz = CORAL.z - 0.909 * 83.4, gy = floorY(gx, gz);
    [-1, 1].forEach(function (s) {
      const x = gx + px * s * 4.6, z = gz + pz * s * 4.6;
      const y = floorY(x, z);
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 1.1, 6.2, 8), reefStone); p.position.set(x, y + 3.1, z); p.rotation.z = -px * s * 0.05; p.castShadow = true; G.add(p);
      const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.14, 6, 14), glowA); ringB.rotation.x = Math.PI / 2; ringB.position.set(x, y + 3.2, z); G.add(ringB);
      addCollider(x, z, 0.95);
    });
    const arch = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.5, 8, 22, Math.PI), marble);
    arch.position.set(gx, gy + 5.4, gz); arch.rotation.y = yawU; arch.castShadow = true; G.add(arch);
    const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), glowB); crest.scale.set(0.9, 1.5, 0.9); crest.position.set(gx, gy + 10.5, gz); G.add(crest);
    const cgl = glowSprite(0x8fd8ff, 4.4, 0.45); cgl.position.copy(crest.position); G.add(cgl);
    for (let q = 0; q < 5; q++) {
      const off = (q - 2) * 1.9;
      const hx = gx + px * off, hz = gz + pz * off;
      const hy = gy + 9.6;
      const hang = new THREE.Mesh(new THREE.ConeGeometry(0.2, 1.2 + (q % 3) * 0.5, 4), q % 2 ? glowA : glowC); hang.position.set(hx, hy - 0.5, hz); hang.rotation.x = Math.PI; G.add(hang);
      const hgl = glowSprite(q % 2 ? 0x7fffe0 : 0xff9fe0, 1.8, 0.42); hgl.position.set(hx, hy - 1.1, hz); G.add(hgl);
    }
    animators.push(function (t) { crest.rotation.y = t * 0.8; crest.position.y = gy + 10.5 + Math.sin(t * 1.8) * 0.2; cgl.position.y = crest.position.y; cgl.scale.setScalar(4.4 + Math.sin(t * 2.6) * 0.5); });
  }
  /* giant glowing coral pillars farther out */
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * TAU + 0.18;
    const rr = 30 + (i % 3) * 5;
    const x = ax + Math.cos(a) * rr, z = az + Math.sin(a) * rr;
    if (corridorDist(x, z) < 6 || floraBlocked(x, z, 1)) continue;
    const y = groundH(x, z);
    const h = 5.5 + (i % 3) * 2.2;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.95, h, 7), i % 2 ? reefStone : reefDark);
    stem.position.set(x, y + h / 2 - 0.2, z); stem.rotation.z = (i % 2 ? 0.07 : -0.06); stem.castShadow = true; G.add(stem);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 9), i % 3 === 0 ? glowA : i % 3 === 1 ? glowB : glowC);
    bulb.position.set(x + (i % 2 ? 0.45 : -0.4), y + h + 0.15, z); bulb.scale.y = 0.62; G.add(bulb);
    const gl = glowSprite(i % 3 === 1 ? 0x8fd8ff : 0x6fffe0, 4.2, 0.3); gl.position.set(x, y + h * 0.85, z); G.add(gl);
    addCollider(x, z, 0.95);
  }
  /* colossal coral spires on the arena backdrop side */
  [[-13.5, -18, 0], [-24, -9, 1], [-7, -26, 2]].forEach(function (o) {
    const x = ax + o[0], z = az + o[1];
    const y = groundH(x, z);
    const h = 7.5 + o[2] * 1.6;
    const st = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.1, h, 8), o[2] % 2 ? reefStone : reefDark); st.position.set(x, y + h / 2 - 0.3, z); st.rotation.z = 0.08 * (o[2] - 1); st.castShadow = true; G.add(st);
    const bl = new THREE.Mesh(new THREE.SphereGeometry(1.9, 14, 10), o[2] % 2 ? glowA : glowC); bl.position.set(x + 0.5, y + h + 0.4, z); bl.scale.y = 0.62; G.add(bl);
    const gl = glowSprite(o[2] % 2 ? 0x7fffe0 : 0xff9fe0, 7.5, 0.34); gl.position.set(x, y + h * 0.95, z); G.add(gl);
    addCollider(x, z, 1.9);
  });
  /* floating abyssal pearl above the arena */
  const pearl = new THREE.Mesh(new THREE.SphereGeometry(1.15, 18, 14), toonMat(0xbffcff, { emissive: 0x3fd8e8, emissiveIntensity: 1.2 }));
  pearl.position.set(ax, ay + 10.5, az); pearl.castShadow = true; G.add(pearl);
  const pearlRing = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.09, 8, 36), basicMat(0x7fffe0, { transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  pearlRing.rotation.x = Math.PI / 2; pearlRing.position.set(ax, ay + 10.5, az); G.add(pearlRing);
  const pearlGlow = glowSprite(0x7fffe0, 5.2, 0.36); pearlGlow.position.set(ax, ay + 10.5, az); G.add(pearlGlow);
  const pearlLight = new THREE.PointLight(0x6fffe0, 0.75, 32, 2); pearlLight.position.set(ax, ay + 9.5, az); G.add(pearlLight);
  const bubbleRing = [];
  for (let k = 0; k < 4; k++) {
    const b = new THREE.Mesh(new THREE.TorusGeometry(1.4 + k * 0.5, 0.05, 6, 24), basicMat(0x9ffff0, { transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    b.rotation.x = Math.PI / 2; b.position.set(ax, ay + 3, az); G.add(b); bubbleRing.push(b);
  }
  animators.push(function (t) {
    pearl.position.y = ay + 10.5 + Math.sin(t * 1.4) * 0.25; pearl.rotation.y = t * 0.5;
    pearlRing.rotation.z = t * 0.6; pearlGlow.position.y = pearl.position.y;
    pearlGlow.scale.setScalar(5.2 + Math.sin(t * 2.6) * 0.6); pearlLight.intensity = 0.68 + Math.sin(t * 2.6) * 0.14;
    for (let k = 0; k < bubbleRing.length; k++) { const p = (t * 0.3 + k / bubbleRing.length) % 1; bubbleRing[k].position.y = ay + 0.5 + p * 9.5; bubbleRing[k].scale.setScalar(0.6 + p * 0.7); bubbleRing[k].material.opacity = Math.sin(p * Math.PI) * 0.55; }
  });
  /* glowing sea-floor pools */
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * TAU + 0.7, rr = 24 + (i % 2) * 12;
    const x = ax + Math.cos(a) * rr, z = az + Math.sin(a) * rr;
    if (corridorDist(x, z) < 6) continue;
    const y = groundH(x, z);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(4.2, 22), basicMat(i % 2 ? 0x5fffe0 : 0x8fd8ff, { transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    pool.rotation.x = -Math.PI / 2; pool.position.set(x, y + 0.12, z); G.add(pool);
  }
})();

/* ------- 2) 황금 사막·피라미드 (Golden Desert · Pyramids) ------- */
(function buildDesertBiome() {
  const G = biomeGroups.desert;
  const sandStone = toonTexMat(0xf0d8a6, 'sand', 2), sandDark = toonTexMat(0xc49a5c, 'stone', 2), goldM = toonTexMat(0xffd56a, 'brass', 1.5, { emissive: 0x6b4a12, emissiveIntensity: 0.4 });
  const sunM = toonMat(0xffe08a, { emissive: 0xff9a1e, emissiveIntensity: 0.9 });
  const flameM = toonMat(0xff9a3d, { emissive: 0xff7b1c, emissiveIntensity: 1.5 });
  const runeMat = basicMat(0xffc24a, { transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide, fog: false });
  const ax = DESERT.x, az = DESERT.z, ay = DESERT.y;
  const ux = -0.418, uz = -0.909;    /* toward the causeway entrance */
  const px = 0.909, pz = -0.418;     /* perpendicular to the approach */
  const yawU = Math.atan2(ux, uz);
  const gapA = Math.atan2(uz, ux);
  /* sandstone dais + sun-ray floor */
  const fy = ay + ARENA_FLOOR_LIFT;
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(ARENA_FLOOR_R, ARENA_BEVEL_R, ARENA_SLAB_H, 72), sandDark);
  disc.position.set(ax, fy - ARENA_SLAB_H / 2, az); disc.receiveShadow = true; G.add(disc);
  const topRing = new THREE.Mesh(new THREE.RingGeometry(13.4, 15.0, 56), decalMat(0xf6e2b0, { polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  topRing.rotation.x = -Math.PI / 2; topRing.position.set(ax, fy + 0.035, az); G.add(topRing);
  const rune1 = new THREE.Mesh(new THREE.RingGeometry(5.8, 6.4, 56), runeMat); rune1.rotation.x = -Math.PI / 2; rune1.position.set(ax, fy + 0.055, az); G.add(rune1);
  const rune2 = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.7, 40), runeMat.clone()); rune2.rotation.x = -Math.PI / 2; rune2.position.set(ax, fy + 0.065, az); G.add(rune2);
  animators.push(function (t) { rune1.rotation.z = t * 0.24; rune2.rotation.z = -t * 0.5; runeMat.opacity = 0.66 + Math.sin(t * 2.6) * 0.22; rune2.material.opacity = 0.55 + Math.sin(t * 2.6 + 1) * 0.2; });
  for (let k = 0; k < 8; k++) {
    const a = k / 8 * TAU + 0.39;
    const ray = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 0.42), basicMat(0xffd86a, { transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, fog: false, side: THREE.DoubleSide }));
    ray.rotation.x = -Math.PI / 2; ray.rotation.z = -a;
    ray.position.set(ax + Math.cos(a) * 9.4, fy + 0.075, az + Math.sin(a) * 9.4);
    G.add(ray);
  }
  /* sun obelisks around the dais (entrance gap skipped) */
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * TAU + 0.52;
    let da = a - gapA; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
    if (Math.abs(da) < 0.45) continue;
    const x = ax + Math.cos(a) * 14.2, z = az + Math.sin(a) * 14.2;
    const ob = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.62, 4.2, 4), i % 2 ? sandStone : sandDark);
    ob.position.set(x, fy + 2.1, z); ob.rotation.y = -a + Math.PI / 4; ob.castShadow = true; G.add(ob);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.8, 4), goldM); tip.position.set(x, fy + 4.6, z); tip.rotation.y = -a + Math.PI / 4; G.add(tip);
    const gl = glowSprite(0xffd27a, 2.2, 0.3); gl.position.set(x, fy + 4.7, z); G.add(gl);
    addCollider(x, z, 0.6);
  }
  /* brazier helper (화톳불) */
  function addBrazier(x, z, sc, withLight) {
    const y = floorY(x, z);
    const g = new THREE.Group();
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.36 * sc, 0.5 * sc, 1.05 * sc, 8), sandDark); ped.position.y = 0.52 * sc; ped.castShadow = true; g.add(ped);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.62 * sc, 0.4 * sc, 0.34 * sc, 10), sandStone); bowl.position.y = 1.18 * sc; bowl.castShadow = true; g.add(bowl);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.34 * sc, 0.95 * sc, 6), flameM); flame.position.y = 1.78 * sc; g.add(flame);
    const core = new THREE.Mesh(new THREE.ConeGeometry(0.16 * sc, 0.55 * sc, 5), basicMat(0xfff2a8)); core.position.y = 1.68 * sc; g.add(core);
    const gl = glowSprite(0xffa63c, 3.0 * sc, 0.45); gl.position.y = 1.85 * sc; g.add(gl);
    let pl = null; if (withLight) { pl = new THREE.PointLight(0xffa54a, 0.85, 16, 2); pl.position.y = 2.0 * sc; g.add(pl); }
    g.position.set(x, y, z); G.add(g);
    addCollider(x, z, 0.55 * sc);
    const ph = x * 0.3 + z * 0.2;
    animators.push(function (t) { const f = Math.sin(t * 11 + ph) * 0.5 + Math.sin(t * 19 + ph * 1.7) * 0.5; flame.scale.set(1 + f * 0.14, 1 + f * 0.26, 1 + f * 0.14); flame.rotation.y = t * 2.4; core.scale.y = 1 + f * 0.2; gl.scale.setScalar((3.0 + f * 0.4) * sc); if (pl) pl.intensity = 0.8 + f * 0.18; });
  }
  /* landmark: stepped temple causeway — split by the sand ravine (d 17..26.5 | ravine 26.5..35 | d 35..50) */
  const cwY = DESERT_CAUSEWAY.y, cwW = DESERT_CAUSEWAY.w;
  [{ d0: 17, d1: 26.5 }, { d0: 35.0, d1: 50 }].forEach(function (seg, si) {
    const L = seg.d1 - seg.d0;
    const mx = ax + ux * (seg.d0 + L / 2), mz = az + uz * (seg.d0 + L / 2);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(cwW, 0.34, L), sandDark); deck.position.set(mx, cwY - 0.17, mz); deck.rotation.y = yawU; deck.receiveShadow = true; deck.castShadow = true; G.add(deck);
    const nStep = 3;
    for (let q = 0; q < nStep; q++) {
      const t = (q + 0.5) / nStep;
      const lx = ax + ux * (seg.d0 + L * t), lz = az + uz * (seg.d0 + L * t);
      const step = new THREE.Mesh(new THREE.BoxGeometry(cwW - 0.5, 0.1, L / nStep - 0.28), q % 2 ? sandStone : sandDark);
      step.position.set(lx, cwY + 0.05, lz); step.rotation.y = yawU; step.receiveShadow = true; G.add(step);
    }
    [-1, 1].forEach(function (s) {
      const rx = px * s * (cwW / 2 - 0.2), rz = pz * s * (cwW / 2 - 0.2);
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.85, L), sandDark); wall.position.set(mx + rx, cwY + 0.42, mz + rz); wall.rotation.y = yawU; wall.castShadow = true; G.add(wall);
      for (let q = 0; q < 3; q++) {
        const t = (q + 0.5) / 3;
        const gx = ax + ux * (seg.d0 + L * t), gz = az + uz * (seg.d0 + L * t);
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.78, 1.25, 0.78), sandStone); pillar.position.set(gx + rx, cwY + 0.62, gz + rz); pillar.rotation.y = yawU; pillar.castShadow = true; G.add(pillar);
      }
    });
    /* broken edge stones at the ravine rim */
    const edgeD = si === 0 ? seg.d1 : seg.d0;
    for (let q = -1; q <= 1; q++) {
      const ex = ax + ux * edgeD + px * q * 1.9, ez = az + uz * edgeD + pz * q * 1.9;
      const brk = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.8, 0.7), sandDark); brk.position.set(ex, cwY - 0.35 + (q === 0 ? -0.2 : 0), ez); brk.rotation.set(q * 0.25, yawU, q * 0.18); brk.castShadow = true; G.add(brk);
    }
  });
  /* the sand ravine: dark cliff walls & dust haze below (dash gate) */
  {
    const gx0 = ax + ux * 30.6, gz0 = az + uz * 30.6;
    const ravineHaze = glowSprite(0xffd9a0, 12, 0.22); ravineHaze.position.set(gx0, DESERT.y - 2.2, gz0); G.add(ravineHaze);
    /* warning totem + hint sign at the outer rim (d 36.5) */
    const wx = ax + ux * 36.6 + px * 3.4, wz = az + uz * 36.6 + pz * 3.4;
    const totem = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.9, 0.5), sandDark); totem.position.set(wx, cwY + 0.95, wz); totem.rotation.y = yawU; totem.castShadow = true; G.add(totem);
    const totemGl = glowSprite(0xffc24a, 2.4, 0.4); totemGl.position.set(wx, cwY + 2.0, wz); G.add(totemGl);
    addCollider(wx, wz, 0.35);
  }
  /* double-jump ledge: floating pyramid-top altar (LEDGE_PLATFORMS[0]) */
  {
    const L = LEDGE_PLATFORMS[0];
    const gy = groundH(L.x, L.z);
    const h = Math.max(1.0, L.y - gy);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.9, h, 8), sandDark); col.position.set(L.x, gy + h / 2 - 0.1, L.z); col.castShadow = true; G.add(col);
    const slab = new THREE.Mesh(new THREE.CylinderGeometry(L.r, L.r - 0.2, 0.36, 18), sandStone); slab.position.set(L.x, L.y - 0.18, L.z); slab.castShadow = true; slab.receiveShadow = true; G.add(slab);
    const ring = new THREE.Mesh(new THREE.RingGeometry(L.r - 0.5, L.r - 0.25, 26), basicMat(0xffd86a, { transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide, fog: false })); ring.rotation.x = -Math.PI / 2; ring.position.set(L.x, L.y + 0.02, L.z); G.add(ring);
    const gl = glowSprite(0xffd76a, 4.2, 0.35); gl.position.set(L.x, L.y + 1.2, L.z); G.add(gl);
  }
  /* sphinx statues guarding the causeway */
  function addSphinx(x, z, faceYaw) {
    const y = floorY(x, z);
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.25, 3.0), sandStone); body.position.y = 0.85; body.castShadow = true; body.receiveShadow = true; g.add(body);
    const paws = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.5, 1.1), sandDark); paws.position.set(0, 0.32, 1.75); paws.castShadow = true; g.add(paws);
    const chest = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.5, 0.9), sandStone); chest.position.set(0, 1.55, 0.95); chest.castShadow = true; g.add(chest);
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.95, 1.0), sandStone); head.position.set(0, 2.6, 1.15); head.castShadow = true; g.add(head);
    const crown = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.42, 1.2), goldM); crown.position.set(0, 3.02, 1.05); g.add(crown);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.34, 0.36), sandDark); snout.position.set(0, 2.45, 1.72); g.add(snout);
    [-1, 1].forEach(function (s) { const eye = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.06), basicMat(0xffe07a)); eye.position.set(s * 0.26, 2.68, 1.66); g.add(eye); });
    const gl = glowSprite(0xffd76a, 2.8, 0.28); gl.position.set(0, 3.2, 1.1); g.add(gl);
    g.position.set(x, y, z); g.rotation.y = faceYaw; G.add(g);
    addCollider(x, z, 1.45);
  }
  [[34, 5.3], [34, -5.3], [25, 5.3], [25, -5.3]].forEach(function (o) {
    const x = ax + ux * o[0] + px * o[1], z = az + uz * o[0] + pz * o[1];
    if (floraBlocked(x, z, 1)) return;
    addSphinx(x, z, yawU);
  });
  /* braziers along the causeway & arena entrance */
  [[21, 4.5, 1.0, false], [30, -4.6, 1.0, true], [39, 4.6, 1.0, false], [47, -4.5, 1.0, false], [17, 5.0, 1.1, false], [17, -5.0, 1.1, false]].forEach(function (o) {
    const x = ax + ux * o[0] + px * o[1], z = az + uz * o[0] + pz * o[1];
    if (floraBlocked(x, z, 1)) return;
    addBrazier(x, z, o[2], o[3]);
  });
  /* tilted ruined columns around the arena */
  for (let i = 0; i < 7; i++) {
    const a = gapA + 0.9 + i * (TAU - 1.8) / 6;
    const rr = 20.5 + (i % 3) * 2.6;
    const x = ax + Math.cos(a) * rr, z = az + Math.sin(a) * rr;
    if (floraBlocked(x, z, 1.5)) continue;
    const y = groundH(x, z);
    const h = 4.6 + (i % 3) * 1.6;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.68, h, 9), i % 2 ? sandStone : sandDark);
    col.position.set(x, y + h * 0.42, z); col.rotation.z = (i % 2 ? 1 : -1) * (0.1 + (i % 3) * 0.09); col.rotation.x = ((i % 3) - 1) * 0.12; col.castShadow = true; G.add(col);
    if (i % 2 === 0) { const cap = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.3, 1.25), sandStone); cap.position.set(x + col.rotation.z * h * 0.5, y + h * 0.92, z); cap.rotation.z = col.rotation.z; cap.castShadow = true; G.add(cap); }
    else { const brk = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.8, 7), sandDark); brk.position.set(x + col.rotation.z * h * 0.52, y + h * 0.98, z); brk.rotation.z = col.rotation.z; G.add(brk); }
    addCollider(x, z, 0.85);
  }
  /* stepped pyramids */
  function pyramid(pxx, pzz, base, tiers, h) {
    const gy = floorY(pxx, pzz);
    const g = new THREE.Group();
    for (let k = 0; k < tiers; k++) {
      const f = 1 - k / tiers;
      const w = base * f;
      const step = new THREE.Mesh(new THREE.BoxGeometry(w, h / tiers, w), k % 2 ? sandStone : sandDark);
      step.position.y = (h / tiers) * (k + 0.5); step.castShadow = true; step.receiveShadow = true; g.add(step);
    }
    const shrine = new THREE.Mesh(new THREE.BoxGeometry(base * 0.2, h * 0.12, base * 0.2), sandStone); shrine.position.y = h + h * 0.06; g.add(shrine);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(base * 0.14, 1.5, 4), goldM);
    cap.position.y = h + 0.7 + h * 0.12; cap.rotation.y = Math.PI / 4; cap.castShadow = true; g.add(cap);
    const gl = glowSprite(0xffd76a, base * 0.55, 0.42); gl.position.y = h + 1.0; g.add(gl);
    const door = new THREE.Mesh(new THREE.BoxGeometry(base * 0.16, h * 0.26, 0.2), basicMat(0xffd76a));
    door.position.set(0, h * 0.13, base * 0.5 + 0.06); g.add(door);
    g.position.set(pxx, gy - 0.3, pzz);
    g.rotation.y = Math.atan2(ax - pxx, az - pzz);
    G.add(g);
    addCollider(pxx, pzz, base * 0.62);
  }
  pyramid(ax - 52, az + 3, 20, 5, 12);
  pyramid(ax + 32, az - 35, 15, 4, 9);
  pyramid(ax + 48, az + 37, 13, 4, 7.5);
  /* oasis pool */
  const oasis = new THREE.Mesh(new THREE.CircleGeometry(OASIS.r, 30), makeWaterMat({ deep: 0x1f8fa8, shallow: 0x7fe8ff, band: 1.1, spark: 0.9, foam: 0.3, fade: 0 }));
  oasis.rotation.x = -Math.PI / 2; oasis.position.set(OASIS.x, DESERT.y - 0.2, OASIS.z); oasis.renderOrder = 2; G.add(oasis);
  const olight = new THREE.PointLight(0x6fe8ff, 0.6, 22, 2); olight.position.set(OASIS.x, DESERT.y + 2.4, OASIS.z); G.add(olight);
  /* floating sun disc above the arena */
  const sunGroup = new THREE.Group(); sunGroup.position.set(ax, ay + 10.8, az); G.add(sunGroup);
  const core = new THREE.Mesh(new THREE.SphereGeometry(1.15, 18, 14), sunM); sunGroup.add(core);
  const halo = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.16, 8, 36), goldM); halo.rotation.x = Math.PI / 2; sunGroup.add(halo);
  const halo2 = new THREE.Mesh(new THREE.TorusGeometry(2.9, 0.09, 8, 36), goldM); halo2.rotation.x = Math.PI / 2; sunGroup.add(halo2);
  for (let k = 0; k < 10; k++) {
    const a = k / 10 * TAU;
    const ray = new THREE.Mesh(new THREE.ConeGeometry(0.2, 1.2, 4), sunM);
    ray.position.set(Math.cos(a) * 3.35, 0, Math.sin(a) * 3.35);
    aimQuat(ray, Math.cos(a), 0, Math.sin(a));
    sunGroup.add(ray);
  }
  const sunGlow = glowSprite(0xffc24a, 5.4, 0.4); sunGroup.add(sunGlow);
  const sunLight = new THREE.PointLight(0xffc24a, 0.8, 32, 2); sunLight.position.set(0, -0.5, 0); sunGroup.add(sunLight);
  animators.push(function (t) { sunGroup.rotation.y = t * 0.32; sunGroup.position.y = ay + 10.8 + Math.sin(t * 1.5) * 0.25; sunGlow.scale.setScalar(5.4 + Math.sin(t * 2.8) * 0.6); });
  /* entrance: desert obelisk gate (145.7, 310.5) */
  {
    const gx = DESERT.x - 0.417 * 82.3, gz = DESERT.z - 0.909 * 82.3, gy = floorY(gx, gz);
    [-1, 1].forEach(function (s) {
      [0, 1].forEach(function (k) {
        const lat = s * (4.2 + k * 1.7);
        const x = gx + px * lat, z = gz + pz * lat;
        const y = floorY(x, z);
        const h = k === 0 ? 5.4 : 3.8;
        const ob = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.62, h, 4), k === 0 ? sandStone : sandDark); ob.position.set(x, y + h / 2, z); ob.rotation.y = yawU + Math.PI / 4; ob.castShadow = true; G.add(ob);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.44, 0.9, 4), goldM); tip.position.set(x, y + h + 0.42, z); tip.rotation.y = yawU + Math.PI / 4; G.add(tip);
        const gl = glowSprite(0xffd27a, k === 0 ? 2.6 : 2.0, 0.34); gl.position.set(x, y + h + 0.5, z); G.add(gl);
        addCollider(x, z, 0.7);
      });
    });
    const gateG = new THREE.Group(); gateG.position.set(gx, gy, gz); gateG.rotation.y = yawU; G.add(gateG);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.65, 0.9), sandStone); lintel.position.y = 5.5; lintel.castShadow = true; gateG.add(lintel);
    const emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.22, 16), goldM); emblem.position.y = 6.4; emblem.rotation.x = Math.PI / 2; gateG.add(emblem);
    for (let q = 0; q < 8; q++) { const a = q / 8 * TAU; const rr = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.5, 4), goldM); rr.position.set(Math.cos(a) * 1.15, 6.4 + Math.sin(a) * 1.15, 0); rr.rotation.z = a - Math.PI / 2; gateG.add(rr); }
    const emGl = glowSprite(0xffc24a, 4.6, 0.44); emGl.position.set(0, 6.4, 0.3); gateG.add(emGl);
  }
})();

/* ------- 3) 형광 버섯 환상숲 (Luminescent Mushroom Forest) ------- */
(function buildMushroomBiome() {
  const G = biomeGroups.mushroom;
  const soil = toonTexMat(0x5a48a0, 'moss', 2), bark = toonTexMat(0x7a68b8, 'bark', 2), mossStone = toonTexMat(0x7fa08a, 'moss', 2), mossDark = toonTexMat(0x4e7064, 'moss', 2);
  const capPurple = toonMat(0xa47bff, { emissive: 0x6a3ae0, emissiveIntensity: 0.75 });
  const capCyan = toonMat(0x7fe8ff, { emissive: 0x2fb8e0, emissiveIntensity: 0.75 });
  const capPink = toonMat(0xff8fe0, { emissive: 0xe04fb0, emissiveIntensity: 0.7 });
  const runeMat = basicMat(0x8fffe8, { transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide, fog: false });
  const ax = MUSH.x, az = MUSH.z, ay = MUSH.y;
  const ux = 0.909, uz = 0.418;
  const px = -0.418, pz = 0.909;
  const yawU = Math.atan2(ux, uz);
  const gapA = Math.atan2(uz, ux);
  /* glowing moss dais */
  const fy = ay + ARENA_FLOOR_LIFT;
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(ARENA_FLOOR_R, ARENA_BEVEL_R, ARENA_SLAB_H, 72), soil);
  disc.position.set(ax, fy - ARENA_SLAB_H / 2, az); disc.receiveShadow = true; G.add(disc);
  const topRing = new THREE.Mesh(new THREE.RingGeometry(13.4, 15.0, 56), decalMat(0x8f7bd8, { polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  topRing.rotation.x = -Math.PI / 2; topRing.position.set(ax, fy + 0.035, az); G.add(topRing);
  const rune1 = new THREE.Mesh(new THREE.RingGeometry(5.8, 6.4, 56), runeMat); rune1.rotation.x = -Math.PI / 2; rune1.position.set(ax, fy + 0.055, az); G.add(rune1);
  const rune2 = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.7, 40), runeMat.clone()); rune2.rotation.x = -Math.PI / 2; rune2.position.set(ax, fy + 0.065, az); G.add(rune2);
  animators.push(function (t) { rune1.rotation.z = t * 0.3; rune2.rotation.z = -t * 0.52; runeMat.opacity = 0.64 + Math.sin(t * 2.5) * 0.2; rune2.material.opacity = 0.55 + Math.sin(t * 2.5 + 1) * 0.2; });
  /* ring of giant ancient mushrooms around the arena (wide entrance gap) */
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * TAU + 0.3;
    let da = a - gapA; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
    if (Math.abs(da) < 0.66) continue;
    const rr = 28 + (i % 3) * 4.2;
    const x = ax + Math.cos(a) * rr, z = az + Math.sin(a) * rr;
    if (corridorDist(x, z) < 6 || floraBlocked(x, z, 2)) continue;
    const y = groundH(x, z);
    const h = 7.2 + (i % 3) * 2.2;
    const g = new THREE.Group();
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.45, h, 9), bark); stem.position.y = h / 2; stem.castShadow = true; g.add(stem);
    const capM = i % 3 === 0 ? capPurple : i % 3 === 1 ? capCyan : capPink;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(2.7 + (i % 2) * 0.6, 16, 10), capM); cap.position.y = h + 0.8; cap.scale.set(1, 0.5, 1); cap.castShadow = true; g.add(cap);
    const under = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 1.0, 0.6, 16), basicMat(0xf0e8ff, { transparent: true, opacity: 0.6 })); under.position.y = h + 0.45; g.add(under);
    for (let k = 0; k < 4; k++) { const sa = k / 4 * TAU; const dot = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), basicMat(0xffffff)); dot.position.set(Math.cos(sa) * 1.5, h + 1.35, Math.sin(sa) * 1.5); g.add(dot); }
    const gl = glowSprite(i % 3 === 1 ? 0x7fe8ff : i % 3 === 0 ? 0xa47bff : 0xff8fe0, 6.0, 0.3); gl.position.y = h + 1.1; g.add(gl);
    g.position.set(x, y - 0.2, z); G.add(g);
    addCollider(x, z, 1.3);
  }
  /* old-tree altar pillars around the dais (lantern stumps) */
  for (let i = 0; i < 4; i++) {
    const a = gapA + 0.95 + i * (TAU - 1.9) / 3;
    const rr = 17.6;
    const x = ax + Math.cos(a) * rr, z = az + Math.sin(a) * rr;
    const g = new THREE.Group();
    const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.25, 3.6, 9), bark); stump.position.y = 1.8; stump.castShadow = true; g.add(stump);
    const root1 = new THREE.Mesh(new THREE.ConeGeometry(0.38, 1.5, 5), bark); root1.position.set(0.7, 0.5, 0); root1.rotation.z = -0.8; g.add(root1);
    const root2 = new THREE.Mesh(new THREE.ConeGeometry(0.38, 1.5, 5), bark); root2.position.set(-0.7, 0.5, 0.1); root2.rotation.z = 0.8; g.add(root2);
    const capT = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 8), i % 2 ? capCyan : capPurple); capT.scale.set(1, 0.45, 1); capT.position.y = 3.7; g.add(capT);
    const lan = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), toonMat(0xfff0b0, { emissive: 0xffc84a, emissiveIntensity: 1.4 })); lan.position.set(0.9, 2.5, 0.3); g.add(lan);
    const lgl = glowSprite(0xffd27a, 2.6, 0.42); lgl.position.set(0.9, 2.5, 0.3); g.add(lgl);
    g.position.set(x, floorY(x, z), z); g.rotation.y = -a; G.add(g);
    addCollider(x, z, 1.05);
  }
  /* giant glowing spirit tree behind the arena */
  {
    const tx = ax - 25.6, tz = az - 20.4;
    const gy = floorY(tx, tz);
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.6, 11, 10), bark); trunk.position.y = 5.5; trunk.castShadow = true; g.add(trunk);
    for (let k = 0; k < 4; k++) { const ra = k / 4 * TAU + 0.4; const root = new THREE.Mesh(new THREE.ConeGeometry(0.7, 3.6, 6), bark); root.position.set(Math.cos(ra) * 2.2, 0.9, Math.sin(ra) * 2.2); root.rotation.z = -Math.cos(ra) * 0.9; root.rotation.x = Math.sin(ra) * 0.9; g.add(root); }
    const cap = new THREE.Mesh(new THREE.SphereGeometry(6.2, 18, 11), capPurple); cap.position.y = 12.2; cap.scale.set(1, 0.48, 1); cap.castShadow = true; g.add(cap);
    const cap2 = new THREE.Mesh(new THREE.SphereGeometry(4.0, 14, 9), capCyan); cap2.position.set(4.6, 10.4, 2.0); cap2.scale.set(1, 0.46, 1); g.add(cap2);
    const cap3 = new THREE.Mesh(new THREE.SphereGeometry(3.4, 14, 9), capPink); cap3.position.set(-4.2, 9.8, -2.4); cap3.scale.set(1, 0.46, 1); g.add(cap3);
    for (let k = 0; k < 7; k++) { const sa = k / 7 * TAU; const dot = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), basicMat(0xffffff)); dot.position.set(Math.cos(sa) * 3.6, 13.6, Math.sin(sa) * 3.6); g.add(dot); }
    const gl = glowSprite(0xa47bff, 12, 0.3); gl.position.y = 12; g.add(gl);
    const pl = new THREE.PointLight(0xa47bff, 0.8, 34, 2); pl.position.y = 11; g.add(pl);
    g.position.set(tx, gy - 0.4, tz); G.add(g);
    addCollider(tx, tz, 2.4);
  }
  /* crystal pond + glowing crystals + spore updraft */
  const pond = MUSH_POND;
  const pondWater = new THREE.Mesh(new THREE.CircleGeometry(pond.r, 32), makeWaterMat({ deep: 0x2a5f9f, shallow: 0x8fecff, band: 1.3, spark: 1.0, foam: 0.35, fade: 0 }));
  pondWater.rotation.x = -Math.PI / 2; pondWater.position.set(pond.x, MUSH.y - 0.16, pond.z); pondWater.renderOrder = 2; G.add(pondWater);
  const pondLight = new THREE.PointLight(0x8fecff, 0.6, 22, 2); pondLight.position.set(pond.x, MUSH.y + 2.2, pond.z); G.add(pondLight);
  const crysA = toonMat(0x8fe6ff, { emissive: 0x35b8f0, emissiveIntensity: 1.0 });
  const crysB = toonMat(0xc9a4ff, { emissive: 0x7a4ff0, emissiveIntensity: 1.0 });
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * TAU + 0.2;
    const rr = pond.r + 1.2 + (i % 3) * 1.4;
    const x = pond.x + Math.cos(a) * rr, z = pond.z + Math.sin(a) * rr;
    const y = floorY(x, z);
    const h = 1.5 + (i % 3) * 1.1;
    const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), i % 2 ? crysA : crysB); c.scale.set(0.9, h * 0.8, 0.9); c.position.set(x, y + h * 0.35, z); c.rotation.set((i % 3 - 1) * 0.18, i * 0.7, (i % 2 ? 0.16 : -0.14)); c.castShadow = true; G.add(c);
    const gl = glowSprite(i % 2 ? 0x8fe6ff : 0xc9a4ff, 2.6, 0.34); gl.position.set(x, y + h * 0.8, z); G.add(gl);
    if (i % 3 === 0) addCollider(x, z, 0.6);
  }
  UPDRAFTS.push({ x: pond.x, z: pond.z, r: 4.2, top: MUSH.y + 15 });
  {
    const gy = MUSH.y - 0.16, h = 15.5;
    const colMat = new THREE.MeshBasicMaterial({ color: 0xc8fff4, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const col = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 4.0, h, 16, 1, true), colMat); col.position.set(pond.x, gy + h / 2, pond.z); G.add(col);
    const baseRing = new THREE.Mesh(new THREE.RingGeometry(3.0, 4.1, 32), basicMat(0x9fffe8, { transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); baseRing.rotation.x = -Math.PI / 2; baseRing.position.set(pond.x, gy + 0.2, pond.z); G.add(baseRing);
    const rings = [];
    for (let k = 0; k < 4; k++) { const rm = new THREE.Mesh(new THREE.TorusGeometry(2.2 + k * 0.35, 0.08, 6, 24), basicMat(0xbfffe8, { transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); rm.rotation.x = Math.PI / 2; rm.position.set(pond.x, gy + 1, pond.z); G.add(rm); rings.push(rm); }
    animators.push(function (t) { for (let k = 0; k < rings.length; k++) { const p = ((t * 0.3 + k / rings.length) % 1); rings[k].position.y = gy + 0.6 + p * (h - 1); rings[k].scale.setScalar(0.7 + p * 0.5); rings[k].material.opacity = Math.sin(p * Math.PI) * 0.55; } colMat.opacity = 0.06 + Math.sin(t * 2.2) * 0.025; });
  }
  /* multi-level giant mushroom platforms (walkable caps: climb by jump + updraft, descend by glider) */
  const capCols = [capPurple, capCyan, capPink];
  MUSH_PLATFORMS.forEach(function (q, qi) {
    const gy = groundH(q.x, q.z);
    const capM = capCols[qi % 3];
    const g = new THREE.Group();
    const stemH = Math.max(0.8, q.y - gy - 0.42);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(q.r * 0.32, q.r * 0.46, stemH, 9), bark); stem.position.y = stemH / 2; stem.castShadow = true; g.add(stem);
    const capBody = new THREE.Mesh(new THREE.CylinderGeometry(q.r - 0.08, q.r * 0.86, 0.42, 22), capM); capBody.position.y = stemH + 0.21; capBody.castShadow = true; capBody.receiveShadow = true; g.add(capBody);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(q.r - 0.14, 0.11, 6, 26), basicMat(0xffffff, { transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); rim.rotation.x = Math.PI / 2; rim.position.y = stemH + 0.42; g.add(rim);
    for (let k = 0; k < 5; k++) { const sa = k / 5 * TAU + qi; const dot = new THREE.Mesh(new THREE.SphereGeometry(0.16, 7, 5), basicMat(0xffffff)); dot.position.set(Math.cos(sa) * (q.r - 0.7), stemH + 0.44, Math.sin(sa) * (q.r - 0.7)); g.add(dot); }
    g.position.set(q.x, gy, q.z); G.add(g);
    if (qi === MUSH_PLATFORMS.length - 1) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 1.6, 6), bark); post.position.set(q.x - 1.2, q.y + 0.8, q.z - 0.9); G.add(post);
      const lan = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), toonMat(0xfff0b0, { emissive: 0xffc84a, emissiveIntensity: 1.5 })); lan.position.set(q.x - 1.2, q.y + 1.85, q.z - 0.9); G.add(lan);
      const lgl = glowSprite(0xffd27a, 3.0, 0.45); lgl.position.copy(lan.position); G.add(lgl);
    }
  });
  /* floating forest spirit orb above the arena */
  const orb = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), toonMat(0xc8fff4, { emissive: 0x6fe8d8, emissiveIntensity: 1.2 }));
  orb.scale.set(0.9, 1.7, 0.9); orb.position.set(ax, ay + 10.6, az); G.add(orb);
  const orbHalo = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.09, 8, 36), basicMat(0x9fffe8, { transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  orbHalo.rotation.x = Math.PI / 2; orbHalo.position.set(ax, ay + 10.6, az); G.add(orbHalo);
  const orbGlow = glowSprite(0x8fffe0, 5.6, 0.36); orbGlow.position.set(ax, ay + 10.6, az); G.add(orbGlow);
  const orbLight = new THREE.PointLight(0x8fffe0, 0.7, 32, 2); orbLight.position.set(ax, ay + 9.6, az); G.add(orbLight);
  const sporeRings = [];
  for (let k = 0; k < 4; k++) {
    const b = new THREE.Mesh(new THREE.TorusGeometry(1.5 + k * 0.55, 0.05, 6, 24), basicMat(0xc59bff, { transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    b.rotation.x = Math.PI / 2; b.position.set(ax, ay + 3, az); G.add(b); sporeRings.push(b);
  }
  animators.push(function (t) {
    orb.position.y = ay + 10.6 + Math.sin(t * 1.6) * 0.24; orb.rotation.y = t * 0.7;
    orbHalo.rotation.z = -t * 0.5; orbGlow.position.y = orb.position.y;
    orbGlow.scale.setScalar(5.6 + Math.sin(t * 2.7) * 0.6); orbLight.intensity = 0.64 + Math.sin(t * 2.7) * 0.14;
    for (let k = 0; k < sporeRings.length; k++) { const p = (t * 0.26 + k / sporeRings.length) % 1; sporeRings[k].position.y = ay + 0.5 + p * 9.6; sporeRings[k].scale.setScalar(0.6 + p * 0.7); sporeRings[k].material.opacity = Math.sin(p * Math.PI) * 0.5; }
  });
  /* bioluminescent pools */
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * TAU + 1.1, rr = 26 + (i % 2) * 10;
    const x = ax + Math.cos(a) * rr, z = az + Math.sin(a) * rr;
    if (corridorDist(x, z) < 6 || floraBlocked(x, z, 2)) continue;
    const y = groundH(x, z);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(4.6, 22), basicMat(i % 2 ? 0x7fe8ff : 0xc59bff, { transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    pool.rotation.x = -Math.PI / 2; pool.position.set(x, y + 0.12, z); G.add(pool);
  }
  /* lantern posts along the approach */
  for (let i = 0; i < 4; i++) {
    const d = 22 + i * 8;
    const s = i % 2 ? 1 : -1;
    const x = ax + ux * d + px * s * 4.0, z = az + uz * d + pz * s * 4.0;
    if (floraBlocked(x, z, 1)) continue;
    const y = floorY(x, z);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.2, 2.6, 6), bark); post.position.set(x, y + 1.3, z); post.castShadow = true; G.add(post);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.1, 0.1), bark); arm.position.set(x - px * s * 0.4, y + 2.5, z - pz * s * 0.4); arm.rotation.y = yawU; G.add(arm);
    const lan = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 0), toonMat(0xfff0b0, { emissive: i % 2 ? 0x7fe8ff : 0xffc84a, emissiveIntensity: 1.4 })); lan.position.set(x - px * s * 0.7, y + 2.15, z - pz * s * 0.7); G.add(lan);
    const lgl = glowSprite(i % 2 ? 0x7fe8ff : 0xffd27a, 2.8, 0.45); lgl.position.copy(lan.position); G.add(lgl);
    addCollider(x, z, 0.3);
  }
  /* entrance: mossy forest gate arch (-310.5, -145.7) */
  {
    const gx = MUSH.x + 0.909 * 82.0, gz = MUSH.z + 0.418 * 82.0, gy = floorY(gx, gz);
    [-1, 1].forEach(function (s) {
      const x = gx + px * s * 4.6, z = gz + pz * s * 4.6;
      const y = floorY(x, z);
      const p = new THREE.Mesh(new THREE.BoxGeometry(1.4, 5.2, 1.4), mossStone); p.position.set(x, y + 2.6, z); p.castShadow = true; G.add(p);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(1.25, 12, 8), s > 0 ? capPurple : capCyan); cap.position.set(x, y + 5.35, z); cap.scale.set(1, 0.55, 1); G.add(cap);
      const moss = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.3, 1.5), mossDark); moss.position.set(x, y + 0.15, z); G.add(moss);
      const gl = glowSprite(s > 0 ? 0xa47bff : 0x7fe8ff, 3.6, 0.4); gl.position.set(x, y + 5.4, z); G.add(gl);
      addCollider(x, z, 1.0);
    });
    const arch = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.55, 8, 22, Math.PI), mossStone); arch.position.set(gx, gy + 5.2, gz); arch.rotation.y = yawU; arch.castShadow = true; G.add(arch);
    const lan = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), toonMat(0xfff0b0, { emissive: 0xffc84a, emissiveIntensity: 1.5 })); lan.position.set(gx, gy + 9.9, gz); G.add(lan);
    const lgl = glowSprite(0xffd27a, 3.4, 0.45); lgl.position.copy(lan.position); G.add(lgl);
    animators.push(function (t) { lan.rotation.y = t * 0.9; lan.position.y = gy + 9.9 + Math.sin(t * 1.7) * 0.18; lgl.position.y = lan.position.y; });
  }
})();

/* ------- 4) 고대 시계탑 유적 (Ancient Clocktower Ruins) ------- */
(function buildClockBiome() {
  const G = biomeGroups.clock;
  const brass = toonTexMat(0xe2b252, 'brass', 2, { emissive: 0x5a3a08, emissiveIntensity: 0.35 });
  const brassDark = toonTexMat(0x9a7836, 'brass', 1.5, { emissive: 0x2a1a04, emissiveIntensity: 0.3 });
  const stoneM = toonTexMat(0xb6a98e, 'stone', 2), stoneD = toonTexMat(0x7f7668, 'stone', 1.5);
  const emberM = toonMat(0xffc65a, { emissive: 0xff9a1e, emissiveIntensity: 1.1 });
  const runeMat = basicMat(0xffc24a, { transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide, fog: false });
  const ax = CLOCK.x, az = CLOCK.z, ay = CLOCK.y;
  const ux = -0.909, uz = 0.418;          /* toward the causeway entrance */
  const bx = -ux, bz = -uz;                /* behind the arena */
  const px = 0.418, pz = 0.909;            /* perpendicular */
  const yawToEntry = Math.atan2(ux, uz);
  const gapA = Math.atan2(uz, ux);
  const _zAxis = new THREE.Vector3(0, 0, 1), _dirV = new THREE.Vector3();
  function aimZ(mesh, dx, dy, dz) { mesh.quaternion.setFromUnitVectors(_zAxis, _dirV.set(dx, dy, dz).normalize()); }
  /* brass-trimmed dais */
  const fy = ay + ARENA_FLOOR_LIFT;
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(ARENA_FLOOR_R, ARENA_BEVEL_R, ARENA_SLAB_H, 72), stoneD);
  disc.position.set(ax, fy - ARENA_SLAB_H / 2, az); disc.receiveShadow = true; G.add(disc);
  const topRing = new THREE.Mesh(new THREE.RingGeometry(13.4, 15.0, 56), decalMat(0xc9b488, { polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  topRing.rotation.x = -Math.PI / 2; topRing.position.set(ax, fy + 0.035, az); G.add(topRing);
  const rune1 = new THREE.Mesh(new THREE.RingGeometry(5.8, 6.4, 56), runeMat); rune1.rotation.x = -Math.PI / 2; rune1.position.set(ax, fy + 0.055, az); G.add(rune1);
  const rune2 = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.7, 40), runeMat.clone()); rune2.rotation.x = -Math.PI / 2; rune2.position.set(ax, fy + 0.065, az); G.add(rune2);
  animators.push(function (t) { rune1.rotation.z = t * 0.3; rune2.rotation.z = -t * 0.55; runeMat.opacity = 0.6 + Math.sin(t * 2.6) * 0.2; rune2.material.opacity = 0.5 + Math.sin(t * 2.6 + 1) * 0.2; });
  /* giant clock dial painted on the arena floor (roman numerals I..XII, 60 ticks) */
  let dialTex = null;
  try {
    const cc = document.createElement('canvas'); cc.width = cc.height = 512;
    const g2 = cc.getContext('2d');
    g2.translate(256, 256);
    g2.strokeStyle = 'rgba(255,214,120,0.95)'; g2.lineWidth = 9;
    g2.beginPath(); g2.arc(0, 0, 242, 0, TAU); g2.stroke();
    g2.lineWidth = 3; g2.beginPath(); g2.arc(0, 0, 230, 0, TAU); g2.stroke();
    g2.beginPath(); g2.arc(0, 0, 148, 0, TAU); g2.stroke();
    for (let k = 0; k < 60; k++) {
      const a = k / 60 * TAU;
      const l = k % 5 === 0 ? 28 : 12;
      g2.lineWidth = k % 5 === 0 ? 8 : 3; g2.strokeStyle = 'rgba(255,222,146,0.95)';
      g2.beginPath(); g2.moveTo(Math.cos(a) * 226, Math.sin(a) * 226); g2.lineTo(Math.cos(a) * (226 - l), Math.sin(a) * (226 - l)); g2.stroke();
    }
    g2.fillStyle = 'rgba(255,234,176,0.96)'; g2.font = 'bold 36px Georgia, serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle';
    const RN = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    for (let k = 0; k < 12; k++) { const a = k / 12 * TAU - Math.PI / 2; g2.fillText(RN[k], Math.cos(a) * 188, Math.sin(a) * 188); }
    dialTex = new THREE.CanvasTexture(cc);
    dialTex.generateMipmaps = true; dialTex.minFilter = THREE.LinearMipmapLinearFilter; dialTex.magFilter = THREE.LinearFilter; dialTex.anisotropy = PT_ANISO; dialTex.needsUpdate = true;
  } catch (e) { dialTex = null; }
  if (dialTex) {
    const dialMat = new THREE.MeshBasicMaterial({ map: dialTex, transparent: true, opacity: 0.94, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide, fog: false });
    const dial = new THREE.Mesh(new THREE.PlaneGeometry(29.8, 29.8), dialMat);
    dial.rotation.x = -Math.PI / 2; dial.rotation.z = yawToEntry + Math.PI; dial.position.set(ax, fy + 0.045, az); dial.renderOrder = 3; G.add(dial);
  }
  /* rotating clock hands & hub on the arena floor */
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.25, 0.22, 16), brass); hub.position.set(ax, fy + 0.1, az); G.add(hub);
  const hourHand = new THREE.Group(); hourHand.position.set(ax, fy + 0.075, az); G.add(hourHand);
  const hMesh = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.07, 6.4), brassDark); hMesh.position.z = -3.2; hourHand.add(hMesh);
  const hourTip = new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.1, 4), brassDark); hourTip.position.z = -6.7; hourTip.rotation.x = -Math.PI / 2; hourHand.add(hourTip);
  const minuteHand = new THREE.Group(); minuteHand.position.set(ax, fy + 0.085, az); G.add(minuteHand);
  const mMesh = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.07, 9.6), brassDark); mMesh.position.z = -4.8; minuteHand.add(mMesh);
  const minuteTip = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.0, 4), brassDark); minuteTip.position.z = -9.9; minuteTip.rotation.x = -Math.PI / 2; minuteHand.add(minuteTip);
  const secondHand = new THREE.Group(); secondHand.position.set(ax, fy + 0.095, az); G.add(secondHand);
  const sMesh = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 11.4), basicMat(0xffd86b)); sMesh.position.z = -5.4; secondHand.add(sMesh);
  const secondGlow = new THREE.Mesh(new THREE.RingGeometry(12.9, 13.2, 48), basicMat(0xffd86b, { transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide, fog: false })); secondGlow.rotation.x = -Math.PI / 2; secondGlow.position.set(ax, fy + 0.055, az); G.add(secondGlow);
  animators.push(function (t) { hourHand.rotation.y = -t * 0.11; minuteHand.rotation.y = -t * 0.68; secondHand.rotation.y = -t * 2.4; secondGlow.rotation.z = t * 0.2; secondGlow.material.opacity = 0.4 + Math.sin(t * 3.2) * 0.18; });
  /* brass pillars around the dais (entrance gap skipped) */
  for (let i = 0; i < 8; i++) {
    const a = gapA + 0.5 + i * (TAU - 1.0) / 7;
    const x = ax + Math.cos(a) * 13.7, z = az + Math.sin(a) * 13.7;
    const g = new THREE.Group();
    const pbase = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.34, 1.15), stoneD); pbase.position.y = 0.17; pbase.castShadow = true; g.add(pbase);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.46, 4.4, 10), brass); shaft.position.y = 2.54; shaft.castShadow = true; g.add(shaft);
    const bandM = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.08, 6, 14), emberM); bandM.rotation.x = Math.PI / 2; bandM.position.y = 3.4; g.add(bandM);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.28, 1.0), brassDark); cap.position.y = 4.9; cap.castShadow = true; g.add(cap);
    const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), emberM); lamp.position.y = 5.4; g.add(lamp);
    const gl = glowSprite(0xffc65a, 2.4, 0.36); gl.position.y = 5.4; g.add(gl);
    g.position.set(x, fy, z); g.rotation.y = -a; G.add(g);
    addCollider(x, z, 0.72);
  }
  /* gear geometry factory: toothed disc in the XY plane (axis +Z) */
  function gearGeo(radius, teeth, thick) {
    const parts = [{ geo: new THREE.CylinderGeometry(radius * 0.84, radius * 0.84, thick, Math.max(14, teeth * 2)), m: Mx(0, 0, 0, Math.PI / 2, 0, 0) }];
    parts.push({ geo: new THREE.CylinderGeometry(radius * 0.28, radius * 0.28, thick * 1.3, 10), m: Mx(0, 0, 0, Math.PI / 2, 0, 0) });
    for (let k = 0; k < teeth; k++) {
      const a = k / teeth * TAU;
      parts.push({ geo: new THREE.BoxGeometry(radius * 0.2, radius * 0.16, thick), m: Mx(Math.cos(a) * radius * 0.92, Math.sin(a) * radius * 0.92, 0, 0, 0, a + Math.PI / 2) });
    }
    for (let k = 0; k < 4; k++) {
      const a = k / 4 * TAU;
      parts.push({ geo: new THREE.BoxGeometry(radius * 0.6, radius * 0.13, thick * 0.7), m: Mx(Math.cos(a) * radius * 0.46, Math.sin(a) * radius * 0.46, 0, 0, 0, a) });
    }
    return mergeGeos(parts);
  }
  function addGear(x, y, z, radius, teeth, mat, spin, faceYaw, thick) {
    const m = new THREE.Mesh(gearGeo(radius, teeth, thick || 0.5), mat);
    m.position.set(x, y, z); m.rotation.y = faceYaw;
    m.castShadow = true; G.add(m);
    animators.push(function (t) { m.rotation.z = spin * t; });
    return m;
  }
  /* rotating giant brass gears hugging the clocktower + backdrop + sides */
  addGear(ax + bx * 27 + px * 8.4, groundH(ax + bx * 27 + px * 8.4, az + bz * 27 + pz * 8.4) + 5.4, az + bz * 27 + pz * 8.4, 6.2, 16, brass, 0.28, yawToEntry, 0.62);
  addGear(ax + bx * 27 - px * 8.2, groundH(ax + bx * 27 - px * 8.2, az + bz * 27 - pz * 8.2) + 4.0, az + bz * 27 - pz * 8.2, 4.5, 12, brassDark, -0.4, yawToEntry, 0.55);
  addGear(ax + bx * 18.5 - px * 18, groundH(ax + bx * 18.5 - px * 18, az + bz * 18.5 - pz * 18) + 3.4, az + bz * 18.5 - pz * 18, 3.7, 11, brass, 0.5, yawToEntry, 0.5);
  addGear(ax + px * 34, groundH(ax + px * 34, az + pz * 34) + 4.6, az + pz * 34, 4.9, 13, brass, 0.34, Math.atan2(px, pz), 0.55);
  addGear(ax - px * 34, groundH(ax - px * 34, az - pz * 34) + 4.2, az - pz * 34, 4.4, 12, brassDark, -0.38, Math.atan2(px, pz), 0.55);
  addGear(372, groundH(372, -193) + 4.8, -193, 5.2, 14, brass, -0.3, yawToEntry, 0.6);
  /* small wall gears orbiting the arena */
  for (let k = 0; k < 4; k++) {
    const a = gapA + Math.PI * 0.42 + k * Math.PI * 0.46;
    const gx = ax + Math.cos(a) * 18.4, gz = az + Math.sin(a) * 18.4;
    const gy = floorY(gx, gz);
    addGear(gx, gy + 2.3, gz, 2.15, 10, k % 2 ? brass : brassDark, (k % 2 ? 1 : -1) * 0.7, Math.atan2(ax - gx, az - gz), 0.42);
    addCollider(gx, gz, 0.9);
  }
  /* the clocktower behind the arena */
  const tx = ax + bx * 25, tz = az + bz * 25;
  const ty = floorY(tx, tz);
  const tower = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 5.0, 2.4, 12), stoneD); base.position.y = 1.2; base.castShadow = true; base.receiveShadow = true; tower.add(base);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 3.5, 12.4, 12), stoneM); shaft.position.y = 2.4 + 6.2; shaft.castShadow = true; shaft.receiveShadow = true; tower.add(shaft);
  const band1 = new THREE.Mesh(new THREE.CylinderGeometry(3.15, 3.15, 0.6, 12), brass); band1.position.y = 8.2; tower.add(band1);
  const band2 = new THREE.Mesh(new THREE.CylinderGeometry(2.95, 2.95, 0.5, 12), brass); band2.position.y = 14.9; tower.add(band2);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.4, 4.4, 12), brassDark); roof.position.y = 15.15 + 2.2; roof.castShadow = true; tower.add(roof);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.4, 8), brass); spire.position.y = 19.9; tower.add(spire);
  const handGroups = [];
  for (let k = 0; k < 4; k++) {
    const fa = Math.atan2(ux, uz) + k * Math.PI / 2;
    const face = new THREE.Group();
    face.position.set(Math.sin(fa) * 2.75, 11.6, Math.cos(fa) * 2.75);
    face.rotation.y = fa;
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 0.24, 26), toonMat(0xfff2cc, { emissive: 0xffc860, emissiveIntensity: 0.8 }));
    dial.rotation.x = Math.PI / 2; face.add(dial);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.95, 0.2, 8, 28), brass); rim.position.z = 0.06; face.add(rim);
    for (let q = 0; q < 12; q++) {
      const ta = q / 12 * TAU;
      const tick = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.34, 0.08), brassDark);
      tick.position.set(Math.cos(ta) * 1.55, Math.sin(ta) * 1.55, 0.16); tick.rotation.z = ta + Math.PI / 2; face.add(tick);
    }
    const hh = new THREE.Group(); hh.position.z = 0.2; face.add(hh);
    const hm = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.95, 0.07), brassDark); hm.position.y = 0.4; hh.add(hm);
    const mh = new THREE.Group(); mh.position.z = 0.27; face.add(mh);
    const mm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.4, 0.07), brassDark); mm.position.y = 0.6; mh.add(mm);
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.22, 10), brass); pin.rotation.x = Math.PI / 2; pin.position.z = 0.32; face.add(pin);
    if (k === 0) handGroups.push({ hh: hh, mh: mh });
    else { hh.rotation.z = -0.7 + k * 0.9; mh.rotation.z = -1.4 + k * 1.7; }
    tower.add(face);
  }
  tower.position.set(tx, ty, tz); G.add(tower);
  addCollider(tx, tz, 4.6);
  const towerGlow = glowSprite(0xffc65a, 7.2, 0.34); towerGlow.position.set(tx, ty + 11.6, tz); G.add(towerGlow);
  const towerLight = new THREE.PointLight(0xffc65a, 0.8, 34, 2); towerLight.position.set(tx, ty + 11.6, tz); G.add(towerLight);
  animators.push(function (t) {
    for (let i = 0; i < handGroups.length; i++) { handGroups[i].mh.rotation.z = -t * 0.9; handGroups[i].hh.rotation.z = -t * 0.075; }
    towerGlow.scale.setScalar(7.2 + Math.sin(t * 2.4) * 0.6); towerLight.intensity = 0.74 + Math.sin(t * 2.4) * 0.16;
  });
  /* landmark: clock bridge with rotating gear tiles — broken by the chasm (d 19.5..24.5 | chasm 24.5..32 | d 32..42) */
  const br = CLOCK_BRIDGES[0];
  {
    [{ d0: 19.5, d1: 24.5 }, { d0: 32.0, d1: 42.0 }].forEach(function (seg, si) {
      const L = seg.d1 - seg.d0;
      const mx = ax + ux * (seg.d0 + L / 2), mz = az + uz * (seg.d0 + L / 2);
      const yaw = yawToEntry;
      const deck = new THREE.Mesh(new THREE.BoxGeometry(br.w, 0.34, L), brass); deck.position.set(mx, br.y - 0.17, mz); deck.rotation.y = yaw; deck.receiveShadow = true; deck.castShadow = true; G.add(deck);
      const inlay = new THREE.Mesh(new THREE.BoxGeometry(br.w - 0.9, 0.05, L - 0.2), brassDark); inlay.position.set(mx, br.y + 0.012, mz); inlay.rotation.y = yaw; G.add(inlay);
      for (let q = 0; q < 3; q++) {
        const t = (q + 0.5) / 3;
        const sl = new THREE.Mesh(new THREE.BoxGeometry(br.w - 1.0, 0.06, 0.3), stoneD); sl.position.set(ax + ux * (seg.d0 + L * t), br.y + 0.03, az + uz * (seg.d0 + L * t)); sl.rotation.y = yaw; G.add(sl);
      }
      [-1, 1].forEach(function (side) {
        const rx = px * side * (br.w / 2 - 0.18), rz = pz * side * (br.w / 2 - 0.18);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.62, L), brass); rail.position.set(mx + rx, br.y + 0.3, mz + rz); rail.rotation.y = yaw; G.add(rail);
        for (let q = 0; q < 3; q++) {
          const tt = q / 2;
          const lx = ax + ux * (seg.d0 + L * tt), lz = az + uz * (seg.d0 + L * tt);
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.9, 6), brass); post.position.set(lx + rx, br.y + 0.6, lz + rz); G.add(post);
          const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), emberM); lantern.position.set(lx + rx, br.y + 1.2, lz + rz); G.add(lantern);
        }
        /* dangling broken struts at the chasm rim */
        const edgeD = si === 0 ? seg.d1 : seg.d0;
        const ex = ax + ux * edgeD + rx, ez = az + uz * edgeD + rz;
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.6, 0.16), brassDark); strut.position.set(ex + ux * (si === 0 ? 0.5 : -0.5), br.y - 0.8, ez + uz * (si === 0 ? 0.5 : -0.5)); strut.rotation.x = (si === 0 ? 0.35 : -0.35); strut.rotation.z = 0.25; G.add(strut);
      });
      for (let q = 0; q < 2; q++) {
        const tt = (q + 0.5) / 2;
        const lx = ax + ux * (seg.d0 + L * tt), lz = az + uz * (seg.d0 + L * tt);
        const gy = groundH(lx, lz);
        const h = Math.max(0.5, br.y - gy);
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.9, h, 0.9), stoneD); pier.position.set(lx, gy + h / 2, lz); G.add(pier);
      }
    });
    /* rotating gear tiles flush with the deck — the player literally walks across spinning cogs */
    const gd = [22.2, 35.6, 39.4];
    gd.forEach(function (dd, qi) {
      const gx = ax + ux * dd, gz = az + uz * dd;
      const rad = qi % 2 ? 1.86 : 2.06;
      const gm = new THREE.Mesh(gearGeo(rad, 12, 0.16), qi % 2 ? brassDark : brass);
      gm.rotation.x = -Math.PI / 2; gm.rotation.order = 'XYZ';
      gm.position.set(gx, br.y - 0.1, gz); G.add(gm);
      animators.push(function (t) { gm.rotation.z = t * (qi % 2 ? -0.95 : 0.85); });
    });
    /* upright turning gears flanking the bridge (outer section + inner rim) */
    addGear(ax + ux * 37.5 + px * 3.7, br.y + 1.5, az + uz * 37.5 + pz * 3.7, 1.9, 10, brass, 1.05, yawToEntry, 0.34);
    addGear(ax + ux * 21.5 - px * 3.7, br.y + 1.5, az + uz * 21.5 - pz * 3.7, 1.9, 10, brassDark, -1.05, yawToEntry, 0.34);
    addCollider(ax + ux * 37.5 + px * 3.7, az + uz * 37.5 + pz * 3.7, 0.8);
    addCollider(ax + ux * 21.5 - px * 3.7, az + uz * 21.5 - pz * 3.7, 0.8);
    /* chasm haze & warning sign at the outer rim (d 33.5) */
    const hz = glowSprite(0xffc65a, 11, 0.2); hz.position.set(ax + ux * 28.2, br.y - 3.2, az + uz * 28.2); G.add(hz);
    const wxs = ax + ux * 33.4 + px * 3.2, wzs = az + uz * 33.4 + pz * 3.2;
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.8, 0.5), brassDark); sign.position.set(wxs, br.y + 0.9, wzs); sign.rotation.y = yawToEntry; sign.castShadow = true; G.add(sign);
    const sgl = glowSprite(0xffc65a, 2.4, 0.4); sgl.position.set(wxs, br.y + 1.95, wzs); G.add(sgl);
    addCollider(wxs, wzs, 0.35);
  }
  /* double-jump ledge: brass clocktower balcony (LEDGE_PLATFORMS[1]) */
  {
    const L = LEDGE_PLATFORMS[1];
    const gy = groundH(L.x, L.z);
    const h = Math.max(1.0, L.y - gy);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.6, h, 8), stoneD); col.position.set(L.x, gy + h / 2 - 0.1, L.z); col.castShadow = true; G.add(col);
    const slab = new THREE.Mesh(new THREE.CylinderGeometry(L.r, L.r - 0.2, 0.34, 18), brassDark); slab.position.set(L.x, L.y - 0.17, L.z); slab.castShadow = true; slab.receiveShadow = true; G.add(slab);
    const ringB = new THREE.Mesh(new THREE.TorusGeometry(L.r - 0.1, 0.12, 6, 26), brass); ringB.rotation.x = Math.PI / 2; ringB.position.set(L.x, L.y + 0.28, L.z); G.add(ringB);
    addGear(L.x + 0.2, L.y + 1.35, L.z - 2.9, 1.15, 9, brass, 0.9, yawToEntry, 0.3);
    const gl = glowSprite(0xffc65a, 4.2, 0.35); gl.position.set(L.x, L.y + 1.2, L.z); G.add(gl);
  }
  /* steam pipe corridor along both sides of the approach (d 20 -> 52) */
  {
    const q0 = new THREE.Quaternion();
    for (let s = -1; s <= 1; s += 2) {
      for (let i = 0; i < 4; i++) {
        const d0 = 20.5 + i * 8.2, d1 = d0 + 8.2;
        const sx = ax + ux * d0 + px * s * 3.6, sz = az + uz * d0 + pz * s * 3.6;
        const ex = ax + ux * d1 + px * s * 3.6, ez = az + uz * d1 + pz * s * 3.6;
        const mmx = (sx + ex) / 2, mmz = (sz + ez) / 2;
        const gy0 = floorY(sx, sz), gy1 = floorY(ex, ez);
        const pipeY = Math.max(gy0, gy1) + 1.1;
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 8.2, 8), i % 2 ? brass : brassDark);
        aimQuat(pipe, ux, 0, uz); pipe.position.set(mmx, pipeY, mmz); pipe.castShadow = true; G.add(pipe);
        const fl1 = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.08, 6, 12), brass); aimZ(fl1, ux, 0, uz); fl1.position.set(sx, pipeY, sz); G.add(fl1);
        const fl2 = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.08, 6, 12), brass); aimZ(fl2, ux, 0, uz); fl2.position.set(ex, pipeY, ez); G.add(fl2);
        const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), brass); elbow.position.set(sx, pipeY, sz); G.add(elbow);
        const rh = pipeY - gy0;
        const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.24, rh, 7), brassDark); riser.position.set(sx, gy0 + rh / 2, sz); riser.castShadow = true; G.add(riser);
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.22, 8), stoneD); foot.position.set(sx, gy0 + 0.1, sz); G.add(foot);
        addCollider(sx, sz, 0.45);
        if (i % 2 === 0) {
          const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.14, 14), toonMat(0xfff2cc, { emissive: 0xffc860, emissiveIntensity: 0.7 })); gauge.rotation.x = Math.PI / 2; gauge.position.set(mmx, pipeY + 0.52, mmz); gauge.rotation.y = yawToEntry; G.add(gauge);
          const needle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 0.04), brassDark); needle.position.set(mmx, pipeY + 0.54, mmz + 0.06); needle.rotation.y = yawToEntry; needle.rotation.z = 0.6 + i; G.add(needle);
        }
      }
    }
  }
  /* steam vents: translucent steam columns with rising rings */
  const vents = [
    { x: ax + px * 27, z: az + pz * 27, h: 13, r: 1.9 },
    { x: ax - px * 27, z: az - pz * 27, h: 13, r: 1.9 },
    { x: ax + bx * 22 + px * 12, z: az + bz * 22 + pz * 12, h: 13, r: 1.9 },
    { x: ax + ux * 27 + px * 5.6, z: az + uz * 27 + pz * 5.6, h: 6.5, r: 0.9 },
    { x: ax + ux * 37 - px * 5.6, z: az + uz * 37 - pz * 5.6, h: 6.5, r: 0.9 }
  ];
  vents.forEach(function (v, vi) {
    const gy = groundH(v.x, v.z);
    const h = v.h, rr = v.r;
    const colMat = new THREE.MeshBasicMaterial({ color: 0xe8e2da, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const col = new THREE.Mesh(new THREE.CylinderGeometry(rr * 0.68, rr, h, 14, 1, true), colMat); col.position.set(v.x, gy + h / 2, v.z); G.add(col);
    const baseRing = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.16, 8, 22), brass); baseRing.rotation.x = Math.PI / 2; baseRing.position.set(v.x, gy + 0.18, v.z); G.add(baseRing);
    const rocks = new THREE.Mesh(new THREE.CylinderGeometry(rr * 0.45, rr * 0.78, 0.45, 10), stoneD); rocks.position.set(v.x, gy + 0.2, v.z); G.add(rocks);
    const rings = [];
    for (let k = 0; k < 3; k++) {
      const rm = new THREE.Mesh(new THREE.TorusGeometry(rr * 0.8, 0.12 * rr, 6, 20), basicMat(0xf6f2ec, { transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      rm.rotation.x = Math.PI / 2; rm.position.set(v.x, gy + 1, v.z); G.add(rm); rings.push(rm);
    }
    const gl = glowSprite(0xffc65a, 3.2 * rr, 0.28); gl.position.set(v.x, gy + 1.4, v.z); G.add(gl);
    animators.push(function (t) {
      for (let k = 0; k < rings.length; k++) { const p = ((t * 0.3 + k / rings.length + vi * 0.2) % 1); rings[k].position.y = gy + 0.6 + p * (h - 1); rings[k].scale.setScalar(0.7 + p * 0.7); rings[k].material.opacity = Math.sin(p * Math.PI) * 0.45; }
      colMat.opacity = 0.08 + Math.sin(t * 2.0 + vi) * 0.03; gl.scale.setScalar((3.2 + Math.sin(t * 3 + vi) * 0.4) * rr);
    });
    addCollider(v.x, v.z, rr * 0.7);
  });
  /* entrance: brass gear gate (310.5, -145.7) */
  {
    const gx = CLOCK.x - 0.909 * 82.0, gz = CLOCK.z + 0.418 * 82.0, gy = floorY(gx, gz);
    [-1, 1].forEach(function (s) {
      const x = gx + px * s * 4.6, z = gz + pz * s * 4.6;
      const y = floorY(x, z);
      const p = new THREE.Mesh(new THREE.BoxGeometry(1.3, 6.0, 1.3), brassDark); p.position.set(x, y + 3.0, z); p.castShadow = true; G.add(p);
      const band = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.4, 1.5), brass); band.position.set(x, y + 4.9, z); G.add(band);
      const orbL = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), emberM); orbL.position.set(x, y + 6.4, z); G.add(orbL);
      const gl = glowSprite(0xffc65a, 3.2, 0.42); gl.position.set(x, y + 6.4, z); G.add(gl);
      addCollider(x, z, 0.95);
    });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.6, 0.9), brass); beam.position.set(gx, gy + 6.05, gz); beam.rotation.y = yawToEntry; beam.castShadow = true; G.add(beam);
    addGear(gx, gy + 7.8, gz, 2.1, 12, brass, 0.55, yawToEntry, 0.42);
    addGear(gx + px * 2.5, gy + 7.5, gz + pz * 2.5, 1.2, 9, brassDark, -0.95, yawToEntry, 0.36);
    addGear(gx - px * 2.5, gy + 7.5, gz - pz * 2.5, 1.2, 9, brassDark, -0.95, yawToEntry, 0.36);
  }
})();

/* ------------------------------ particle system ------------------------------ */
const PMAX = 480;
const pGeo = new THREE.BufferGeometry();
const pPosArr = new Float32Array(PMAX * 3);
const pColArr = new Float32Array(PMAX * 4);
const pSizeArr = new Float32Array(PMAX);
pGeo.setAttribute('position', new THREE.BufferAttribute(pPosArr, 3));
pGeo.setAttribute('pcolor', new THREE.BufferAttribute(pColArr, 4));
pGeo.setAttribute('size', new THREE.BufferAttribute(pSizeArr, 1));
const pMat = new THREE.ShaderMaterial({
  uniforms: { uScale: { value: 1 } },
  vertexShader: [
    'attribute float size; attribute vec4 pcolor; varying vec4 vC; uniform float uScale;',
    'void main(){ vC = pcolor; vec4 mv = modelViewMatrix * vec4(position, 1.0);',
    '  gl_PointSize = clamp(size * uScale * (250.0 / max(1.0, -mv.z)), 0.0, 110.0);',
    '  gl_Position = projectionMatrix * mv; }'
  ].join('\n'),
  fragmentShader: [
    'varying vec4 vC;',
    'void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard;',
    '  float a = smoothstep(0.5, 0.05, d); gl_FragColor = vec4(vC.rgb, vC.a * a); }'
  ].join('\n'),
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
});
const pPoints = new THREE.Points(pGeo, pMat);
pPoints.frustumCulled = false;
pPoints.renderOrder = 8;
scene.add(pPoints);
const parts = [];
for (let i = 0; i < PMAX; i++) parts.push({ life: 0, maxLife: 1, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, size: 1, r: 1, g: 1, b: 1, a: 1, grav: 0, drag: 0, grow: 0 });
let pCursor = 0;
const _pc = new THREE.Color();
function colorOf(c, target) {
  if (c && c.isColor) return c;
  _pc.setHex(c === undefined ? 0xffffff : c);
  return _pc;
}
function spawnP(x, y, z, vx, vy, vz, life, size, color, gravity, drag, alpha) {
  let p = null;
  for (let k = 0; k < PMAX; k++) {
    const i = (pCursor + k) % PMAX;
    if (parts[i].life <= 0) { pCursor = (i + 1) % PMAX; p = parts[i]; break; }
  }
  if (!p) return null;
  const c = colorOf(color);
  p.life = p.maxLife = life; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz;
  p.size = size; p.r = c.r; p.g = c.g; p.b = c.b; p.a = alpha === undefined ? 1 : alpha;
  p.grav = gravity || 0; p.drag = drag || 0;
  return p;
}
function updateParticles(dt) {
  for (let i = 0; i < PMAX; i++) {
    const p = parts[i];
    const i3 = i * 3, i4 = i * 4;
    if (p.life <= 0) { pPosArr[i3] = 0; pPosArr[i3 + 1] = -999; pPosArr[i3 + 2] = 0; pColArr[i4 + 3] = 0; pSizeArr[i] = 0; continue; }
    p.life -= dt;
    if (p.life <= 0) { pPosArr[i3 + 1] = -999; pColArr[i4 + 3] = 0; pSizeArr[i] = 0; continue; }
    const dr = Math.exp(-p.drag * dt);
    p.vx *= dr; p.vz *= dr; p.vy = p.vy * dr - p.grav * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    const k = clamp(p.life / p.maxLife, 0, 1);
    pPosArr[i3] = p.x; pPosArr[i3 + 1] = p.y; pPosArr[i3 + 2] = p.z;
    pColArr[i4] = p.r; pColArr[i4 + 1] = p.g; pColArr[i4 + 2] = p.b;
    pColArr[i4 + 3] = p.a * Math.min(1, k * 1.6);
    pSizeArr[i] = p.size * (0.55 + 0.45 * k);
  }
  pGeo.attributes.position.needsUpdate = true;
  pGeo.attributes.pcolor.needsUpdate = true;
  pGeo.attributes.size.needsUpdate = true;
}

/* particle helper functions */
function spawnBurst(pos, color, count, speed, opts) {
  opts = opts || {};
  const oy = opts.y || 0;
  const c = colorOf(color);
  for (let i = 0; i < count; i++) {
    const a = Math.random() * TAU, el = rand(-0.5, 1.2);
    const sp = speed * rand(0.35, 1);
    spawnP(pos.x + rand(-0.15, 0.15), pos.y + oy + rand(-0.1, 0.25), pos.z + rand(-0.15, 0.15),
      Math.cos(a) * Math.cos(el) * sp, Math.sin(el) * sp + speed * 0.35, Math.sin(a) * Math.cos(el) * sp,
      rand(0.28, 0.62), opts.size || rand(0.8, 1.6), c, opts.grav === undefined ? 7 : opts.grav, 1.8, 1);
  }
}
function spawnHitSparks(pos, dir, color, count) {
  const c = colorOf(color || 0xfff3b0);
  const n = count || 12;
  for (let i = 0; i < n; i++) {
    const sp = rand(3, 8.5);
    const up = rand(0.5, 3.4);
    spawnP(pos.x + rand(-0.1, 0.1), pos.y + rand(-0.2, 0.2), pos.z + rand(-0.1, 0.1),
      dir.x * sp * rand(0.4, 1) + rand(-2.6, 2.6), up, dir.z * sp * rand(0.4, 1) + rand(-2.6, 2.6),
      rand(0.18, 0.42), rand(0.7, 1.5), i % 4 === 0 ? 0xffffff : c, 9, 2.2, 1);
  }
  spawnP(pos.x, pos.y, pos.z, 0, 0.4, 0, 0.14, 4.6, 0xffffff, 0, 0, 0.65);
}
function spawnDust(pos, count, sc) {
  sc = sc || 1;
  for (let i = 0; i < (count || 6); i++) {
    const a = Math.random() * TAU, sp = rand(0.4, 1.6) * sc;
    spawnP(pos.x + rand(-0.25, 0.25) * sc, pos.y + rand(0.05, 0.25), pos.z + rand(-0.25, 0.25) * sc,
      Math.cos(a) * sp, rand(0.4, 1.2) * sc, Math.sin(a) * sp,
      rand(0.35, 0.6), rand(1.4, 2.5) * sc, 0xfff4de, -0.6, 2.2, 0.32);
  }
}
function spawnSplash(pos) {
  for (let i = 0; i < 6; i++) {
    spawnP(pos.x + rand(-0.35, 0.35), pos.y - 0.4, pos.z + rand(-0.35, 0.35),
      rand(-1.6, 1.6), rand(1.8, 4.2), rand(-1.6, 1.6), rand(0.25, 0.45), rand(0.7, 1.3), i % 3 === 0 ? 0xffffff : 0x9fe6ff, 9, 1.2, 0.9);
  }
}

/* ------- expanding impact / parry shockwave rings ------- */
const fxRings = [];
function spawnFxRing(pos, opts) {
  opts = opts || {};
  const color = opts.color === undefined ? 0xffe27a : opts.color;
  const geo = new THREE.RingGeometry(0.8, 1.0, 48);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: opts.opacity === undefined ? 0.95 : opts.opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const mesh = new THREE.Mesh(geo, mat);
  const y = (pos.y || 0) + (opts.yOff === undefined ? 0.08 : opts.yOff);
  mesh.position.set(pos.x, y, pos.z);
  mesh.renderOrder = 7;
  mesh.visible = !(opts.delay > 0);
  scene.add(mesh);
  fxRings.push({ mesh: mesh, mat: mat, age: 0, dur: opts.dur || 0.42, r0: opts.r0 || 0.4, r1: opts.r1 || 3.4, delay: opts.delay || 0, spin: opts.spin || 0 });
}
function updateFxRings(dt) {
  for (let i = fxRings.length - 1; i >= 0; i--) {
    const f = fxRings[i];
    if (f.delay > 0) { f.delay -= dt; if (f.delay <= 0) f.mesh.visible = true; continue; }
    f.age += dt;
    const p = clamp(f.age / f.dur, 0, 1);
    const rr = lerp(f.r0, f.r1, easeOutCubic(p));
    f.mesh.scale.set(rr, 1, rr);
    if (f.spin) f.mesh.rotation.y += f.spin * dt;
    f.mat.opacity = (1 - p) * (1 - p) * 0.95;
    if (p >= 1) { scene.remove(f.mesh); f.mesh.geometry.dispose(); f.mat.dispose(); fxRings.splice(i, 1); }
  }
}
function clearFxRings() {
  for (let i = 0; i < fxRings.length; i++) { scene.remove(fxRings[i].mesh); fxRings[i].mesh.geometry.dispose(); fxRings[i].mat.dispose(); }
  fxRings.length = 0;
}

/* ------- enemy attack telegraphs (red / gold warning rings & lanes) ------- */
const telegraphs = [];
function spawnTelegraph(opts) {
  const color = opts.color === undefined ? 0xff2d3c : opts.color;
  const dur = opts.dur || 0.6;
  let mesh, mat;
  mat = new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, fog: false });
  if (opts.type === 'lane') {
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    mesh = new THREE.Mesh(geo, mat);
    mesh.scale.set(opts.width || 2.4, 1, opts.length || 10);
    mesh.rotation.y = opts.yaw || 0;
    mesh.position.set(opts.x + Math.sin(opts.yaw || 0) * (opts.length || 10) * 0.5, (opts.y || 0) + 0.07, opts.z + Math.cos(opts.yaw || 0) * (opts.length || 10) * 0.5);
    mesh.renderOrder = 6;
  } else {
    const geo = new THREE.RingGeometry(opts.fill ? 0.0 : 0.82, 1.0, 56);
    if (opts.fill) { /* filled disc: use circle */ }
    geo.rotateX(-Math.PI / 2);
    mesh = new THREE.Mesh(opts.fill ? new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2) : geo, mat);
    if (opts.fill) geo.dispose();
    const r0 = opts.fill ? 0.35 : (opts.radius || 2.0);
    mesh.position.set(opts.x, (opts.y || 0) + 0.06, opts.z);
    mesh.scale.set(r0, 1, r0);
    mesh.renderOrder = 6;
  }
  scene.add(mesh);
  const tg = { mesh: mesh, mat: mat, age: 0, dur: dur, type: opts.type || 'ring', fill: !!opts.fill, radius: opts.radius || 2.0, color: color, sparkT: 0, y: opts.y || 0, x: opts.x, z: opts.z, width: opts.width || 2.4, length: opts.length || 10, yaw: opts.yaw || 0 };
  telegraphs.push(tg);
  return tg;
}
function updateTelegraphs(dt) {
  const t = state.realTime;
  for (let i = telegraphs.length - 1; i >= 0; i--) {
    const g = telegraphs[i];
    g.age += dt;
    const p = clamp(g.age / g.dur, 0, 1);
    const flick = 0.5 + 0.5 * Math.sin(t * 42);
    if (g.type === 'lane') {
      g.mat.opacity = (0.30 + 0.34 * flick) * (1 - p * 0.35);
    } else if (g.fill) {
      g.mat.opacity = (0.20 + 0.30 * flick) * (1 - p * 0.5);
      const rr = lerp(0.35, g.radius, easeOutCubic(p));
      g.mesh.scale.set(rr, 1, rr);
    } else {
      const pulse = 1 + Math.sin(t * 30) * 0.06;
      g.mesh.scale.set(g.radius * pulse, 1, g.radius * pulse);
      g.mat.opacity = (0.62 + 0.38 * flick) * (0.6 + 0.4 * (1 - p * 0.45));
    }
    // sparks along telegraph
    g.sparkT -= dt;
    if (g.sparkT <= 0) {
      g.sparkT = 0.07;
      if (g.type === 'lane') {
        const a = Math.random() * TAU, rr = rand(0.2, g.width * 0.5);
        const fx = Math.sin(g.yaw), fz = Math.cos(g.yaw);
        const along = rand(-g.length * 0.45, g.length * 0.45);
        spawnP(g.x + fx * (g.length * 0.5 + along) + fz * Math.cos(a) * rr, g.y + rand(0.1, 0.5), g.z + fz * (g.length * 0.5 + along) - fx * Math.cos(a) * rr,
          rand(-0.5, 0.5), rand(0.6, 1.8), rand(-0.5, 0.5), rand(0.2, 0.4), rand(0.9, 1.6), g.color, 1.5, 1.2, 0.95);
      } else {
        const a = Math.random() * TAU, rr = g.fill ? g.radius * rand(0.3, 0.95) : g.radius;
        spawnP(g.x + Math.cos(a) * rr, g.y + rand(0.1, 0.6), g.z + Math.sin(a) * rr,
          -Math.cos(a) * rand(0.5, 2.0), rand(0.8, 2.4), -Math.sin(a) * rand(0.5, 2.0), rand(0.2, 0.42), rand(0.9, 1.7), g.color, 2.0, 1.2, 0.95);
      }
    }
    if (p >= 1) {
      /* v6: 타격 직전 패링 타이밍 섬광 — 황금/백색 링이 번쩍인다 */
      const fr1 = g.type === 'lane' ? 1.9 : Math.min(3.6, (g.radius || 2) * 0.85 + 0.8);
      spawnFxRing(new THREE.Vector3(g.x, (g.y || 0) - 0.02, g.z), { color: 0xfff6c8, r0: 0.3, r1: fr1, dur: 0.26, yOff: 1.15, opacity: 0.95 });
      spawnFxRing(new THREE.Vector3(g.x, (g.y || 0) - 0.02, g.z), { color: 0xffd24a, r0: 0.2, r1: fr1 * 0.68, dur: 0.2, yOff: 1.22, opacity: 0.9 });
      spawnBurst(new THREE.Vector3(g.x, (g.y || 0) + 1.15, g.z), 0xfff2b0, 6, 2.8, { grav: 0, size: 1.05 });
      // short bright flash at the end
      scene.remove(g.mesh); g.mesh.geometry.dispose(); g.mat.dispose();
      telegraphs.splice(i, 1);
    }
  }
}
function clearTelegraphs() {
  for (let i = 0; i < telegraphs.length; i++) { scene.remove(telegraphs[i].mesh); telegraphs[i].mesh.geometry.dispose(); telegraphs[i].mat.dispose(); }
  telegraphs.length = 0;
}

/* ------- camera punch kick (direction-aware) ------- */
function cameraPunch(dir, amt) {
  let dx = 0, dz = 0;
  if (dir) { dx = dir.x || 0; dz = dir.z || 0; }
  const d = Math.hypot(dx, dz);
  if (d > 1e-4) { dx /= d; dz /= d; }
  state.camKickX = clamp(state.camKickX + dx * amt * 0.55, -0.7, 0.7);
  state.camKickZ = clamp(state.camKickZ + dz * amt * 0.55, -0.7, 0.7);
}

/* ------- roll afterimage ghosts ------- */
const ghostPool = [];
(function initGhosts() {
  const geo = new THREE.CapsuleGeometry(0.34, 0.72, 4, 10);
  for (let i = 0; i < 10; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x9fe9ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const m = new THREE.Mesh(geo, mat);
    m.visible = false; scene.add(m);
    ghostPool.push({ mesh: m, life: 0 });
  }
})();
let ghostIdx = 0;
function spawnGhost(pos, yaw, color) {
  const g = ghostPool[ghostIdx]; ghostIdx = (ghostIdx + 1) % ghostPool.length;
  g.mesh.position.set(pos.x, pos.y + 0.86, pos.z);
  g.mesh.rotation.y = yaw;
  g.mesh.visible = true; g.life = 0.26;
  g.mesh.material.color.setHex(color || 0x9fe9ff);
  g.mesh.material.opacity = 0.42; g.mesh.scale.set(1, 1, 1);
}
function updateGhosts(dt) {
  for (let i = 0; i < ghostPool.length; i++) {
    const g = ghostPool[i];
    if (g.life > 0) {
      g.life -= dt; const k = clamp(g.life / 0.26, 0, 1);
      g.mesh.material.opacity = k * 0.42;
      g.mesh.scale.setScalar(0.82 + k * 0.22);
      if (g.life <= 0) g.mesh.visible = false;
    }
  }
}

/* ------------------------------ audio ------------------------------ */
const bgm = $('#bgm');
bgm.volume = 0.5;
let audioCtx = null, sfxOn = true, bgmOn = true, noiseBuf = null;
/* ------- v5: 테마별 BGM — 바이올린 주선율의 7개 바이옴 트랙 + 부드러운 크로스페이드 ------- */
const BGM_TRACKS = {
  island: 'town-violin-theme.mp3',
  village: 'bgm-village.mp3',
  dungeon: 'bgm-dungeon.mp3',
  frost: 'bgm-frost.mp3',
  volcano: 'bgm-volcano.mp3',
  sky: 'bgm-sky.mp3',
  coral: 'bgm-coral.mp3',
  desert: 'bgm-desert.mp3',
  mushroom: 'bgm-mushroom.mp3',
  clock: 'bgm-clock.mp3'
};
const BGM_ZONE = { village: 'village', frost: 'frost', volcano: 'volcano', sky: 'sky', skyTemple: 'sky', coral: 'coral', desert: 'desert', mushroom: 'mushroom', clock: 'clock' };
/* v7: 3-tier BGM — village (평화) ↔ field (모험) ↔ dungeon sanctuary/boss arena (긴장·웅장) */
function inDungeonBgmZone(x, z, y) {
  for (let i = 0; i < DUNGEON_DEFS.length; i++) {
    const def = DUNGEON_DEFS[i];
    if (Math.hypot(x - def.cx, z - def.cz) < def.r + 1.2 && (def.platY === undefined || Math.abs((y || 0) - def.platY) < 8)) return true;
  }
  if (Math.hypot(x - ARENA.x, z - ARENA.z) < 13.2) return true;
  if (Math.hypot(x - CITADEL.x, z - CITADEL.z) < 16.0) return true;
  return false;
}
const BGM_VOL = 0.5, BGM_FADE = 1.25;     /* 초당 볼륨 변화량 → 약 0.4초 크로스페이드 */
const bgmPlayers = {};
let bgmCurKey = null, bgmCurVol = 0, bgmPrevKey = null, bgmPrevVol = 0;
function bgmPlayer(key) {
  if (!BGM_TRACKS[key]) key = 'island';
  if (bgmPlayers[key]) return bgmPlayers[key];
  let el;
  if (key === 'island' && bgm) el = bgm;
  else { el = new Audio(); el.src = BGM_TRACKS[key]; el.loop = true; el.preload = 'auto'; el.volume = 0; try { el.playsInline = true; } catch (e) {} }
  el.addEventListener('error', function () {
    const dead = { failed: true, el: el, play: function () {}, pause: function () {} };
    bgmPlayers[key] = dead;
    if (bgmCurKey === key) { bgmCurKey = null; switchBgm('island'); }   /* fallback: 바람의 섬 테마 */
  });
  el._bgmKey = key;
  bgmPlayers[key] = el;   /* (play/pause already native on <audio>) */
  return el;
}
function bgmKeyForZone(zone, x, z, y) {
  if (zone === 'village') return 'village';
  if (x !== undefined && inDungeonBgmZone(x, z, y)) return 'dungeon';
  return BGM_ZONE[zone] || 'island';
}
function switchBgm(key) {
  if (!BGM_TRACKS[key]) key = 'island';
  if (key === bgmCurKey) return;
  if (bgmCurKey && bgmPlayers[bgmCurKey] && !bgmPlayers[bgmCurKey].failed) { bgmPrevKey = bgmCurKey; bgmPrevVol = bgmCurVol; }
  bgmCurKey = key; bgmCurVol = 0;
  const el = bgmPlayer(key);
  if (el && !el.failed) {
    try { el.volume = 0; if (bgmOn) { el.currentTime = 0; const pr = el.play(); if (pr && pr.catch) pr.catch(function () {}); } } catch (e) {}
  }
}
function updateBgm(dt) {
  if (!bgmCurKey) return;
  const cur = bgmPlayers[bgmCurKey];
  if (cur && !cur.failed) {
    const target = bgmOn ? BGM_VOL : 0;
    const step = BGM_FADE * dt * 2.2;
    bgmCurVol += clamp(target - bgmCurVol, -step, step);
    try { cur.volume = clamp(bgmCurVol, 0, 1); } catch (e) {}
    if (!bgmOn && bgmCurVol <= 0.001 && !cur.paused) { try { cur.pause(); } catch (e) {} }
  }
  if (bgmPrevKey && bgmPrevKey !== bgmCurKey) {
    const prev = bgmPlayers[bgmPrevKey];
    if (prev && !prev.failed) {
      bgmPrevVol -= BGM_FADE * dt * 2.2;
      try { prev.volume = clamp(Math.max(0, bgmPrevVol), 0, 1); } catch (e) {}
      if (bgmPrevVol <= 0.001) { try { prev.pause(); prev.currentTime = 0; } catch (e) {} bgmPrevKey = null; bgmPrevVol = 0; }
    } else bgmPrevKey = null;
  }
}
function startBgmForCurrentZone(reset) {
  for (const k in BGM_TRACKS) bgmPlayer(k);     /* preload every theme */
  const key = bgmKeyForZone(zoneAt(P.pos.x, P.pos.z, P.pos.y), P.pos.x, P.pos.z, P.pos.y);
  if (reset) {
    for (const k in bgmPlayers) { const pl = bgmPlayers[k]; if (pl && !pl.failed) { try { if (!pl.paused) pl.pause(); pl.currentTime = 0; } catch (e) {} } }
    bgmCurKey = null; bgmPrevKey = null; bgmCurVol = 0; bgmPrevVol = 0;
    bgmCurKey = key; bgmCurVol = 0;
    const el = bgmPlayer(key);
    if (el && !el.failed && bgmOn) { try { el.volume = 0; const pr = el.play(); if (pr && pr.catch) pr.catch(function () {}); } catch (e) {} }
  } else switchBgm(key);
}
function ensureCtx() {
  if (audioCtx) { if (audioCtx.state === 'suspended') { audioCtx.resume().catch(function () {}); } return audioCtx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try { audioCtx = new AC(); } catch (e) { audioCtx = null; }
  return audioCtx;
}
function getNoise(ctx) {
  if (noiseBuf) return noiseBuf;
  const len = Math.floor(ctx.sampleRate * 0.5);
  noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}
function tone(f0, f1, dur, vol, wave, delay) {
  if (!sfxOn) return;
  const ctx = ensureCtx(); if (!ctx) return;
  const t0 = ctx.currentTime + (delay || 0);
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = wave || 'sine';
  o.frequency.setValueAtTime(Math.max(20, f0), t0);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(ctx.destination);
  o.start(t0); o.stop(t0 + dur + 0.04);
}
function noiseHit(dur, vol, f0, f1, type, q, delay) {
  if (!sfxOn) return;
  const ctx = ensureCtx(); if (!ctx) return;
  const t0 = ctx.currentTime + (delay || 0);
  const src = ctx.createBufferSource(); src.buffer = getNoise(ctx); src.loop = true;
  const flt = ctx.createBiquadFilter(); flt.type = type || 'bandpass'; flt.Q.value = q || 1;
  flt.frequency.setValueAtTime(Math.max(30, f0), t0);
  flt.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t0 + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(flt); flt.connect(g); g.connect(ctx.destination);
  src.start(t0); src.stop(t0 + dur + 0.04);
}
const _sfxLast = {};
function sfx(name) {
  if (!sfxOn) return;
  const now = performance.now();
  if (name === 'hit' && now - (_sfxLast.hit || 0) < 32) return;
  _sfxLast[name] = now;
  switch (name) {
    case 'slash': case 'slash1':
      noiseHit(0.12, 0.2, 3200, 1000, 'bandpass', 1.7); tone(980, 460, 0.07, 0.045, 'triangle'); break;
    case 'slash2':
      noiseHit(0.16, 0.25, 2400, 720, 'bandpass', 1.3); tone(720, 300, 0.1, 0.07, 'triangle'); tone(130, 62, 0.08, 0.12, 'sine'); break;
    case 'slash3':
      noiseHit(0.3, 0.33, 1900, 300, 'bandpass', 0.9); tone(520, 130, 0.2, 0.13, 'triangle'); tone(115, 40, 0.26, 0.28, 'sine'); tone(70, 38, 0.24, 0.16, 'square', 0.02); break;
    case 'hit': case 'hit1':
      tone(240, 68, 0.09, 0.3, 'square'); noiseHit(0.06, 0.17, 1400, 420); tone(92, 50, 0.1, 0.2, 'sine'); break;
    case 'hit2':
      tone(285, 60, 0.11, 0.34, 'square'); noiseHit(0.08, 0.22, 1650, 380); tone(108, 44, 0.14, 0.26, 'sine'); break;
    case 'hit3':
      tone(180, 40, 0.2, 0.42, 'sawtooth'); noiseHit(0.15, 0.3, 1900, 240, 'lowpass', 1.0); tone(82, 32, 0.3, 0.38, 'sine'); tone(1350, 520, 0.08, 0.13, 'square', 0.008); break;
    case 'counter':
      tone(230, 46, 0.18, 0.44, 'sawtooth'); noiseHit(0.16, 0.32, 2300, 280, 'bandpass', 1.1); tone(75, 30, 0.32, 0.42, 'sine'); tone(1320, 1720, 0.12, 0.15, 'triangle', 0.01); tone(660, 330, 0.1, 0.12, 'square', 0.02); break;
    case 'riposte_dash':
      noiseHit(0.16, 0.26, 1400, 3800, 'bandpass', 1.1); tone(520, 1180, 0.12, 0.12, 'sawtooth'); break;
    case 'riposte':
      noiseHit(0.2, 0.36, 3000, 260, 'bandpass', 1.0); tone(340, 44, 0.24, 0.46, 'sawtooth'); tone(68, 26, 0.38, 0.44, 'sine');
      tone(1480, 1980, 0.14, 0.17, 'triangle', 0.012); tone(1976, 2637, 0.32, 0.13, 'sine', 0.03); tone(2637, 3296, 0.38, 0.09, 'sine', 0.05); tone(880, 440, 0.12, 0.12, 'square', 0.02); break;
    case 'heal':
      tone(523, 523, 0.16, 0.14, 'sine'); tone(659, 659, 0.16, 0.13, 'sine', 0.07); tone(784, 784, 0.18, 0.13, 'sine', 0.14); tone(1047, 1047, 0.4, 0.14, 'triangle', 0.21); noiseHit(0.3, 0.05, 2600, 5200, 'bandpass', 0.6, 0.02); break;
    case 'healcharge':
      tone(392, 784, 0.28, 0.1, 'sine'); tone(523, 1047, 0.3, 0.07, 'triangle', 0.05); break;
    case 'spring':
      tone(659, 659, 0.16, 0.13, 'sine'); tone(880, 880, 0.16, 0.12, 'sine', 0.08); tone(1319, 1319, 0.42, 0.13, 'triangle', 0.16); noiseHit(0.28, 0.07, 2400, 4800, 'bandpass', 0.7, 0.02); break;
    case 'knock':
      tone(128, 44, 0.18, 0.26, 'sine'); noiseHit(0.14, 0.16, 720, 180, 'lowpass', 1.0); break;
    case 'clash':
      /* v9: 칼날 클래시 — 두 강철이 맞부딪히는 묵직한 "챙!" (패링 틴 소리보다 낮고 두껍다) */
      noiseHit(0.03, 0.5, 6200, 2600, 'highpass', 1.4);
      /* v13: 청량한 금속 '팅' 성분을 더 밝고 길게 — 백금 교차 스파크에 맞는 고음 배음 3겹 */
      tone(2349, 2349, 0.46, 0.2, 'sine', 0.004); tone(3520, 3520, 0.36, 0.14, 'sine', 0.008);
      tone(4698, 4698, 0.34, 0.09, 'sine', 0.012); tone(5274, 5274, 0.3, 0.07, 'sine', 0.016);
      tone(1568, 1568, 0.42, 0.24, 'triangle'); tone(1175, 1100, 0.46, 0.18, 'square', 0.006); noiseHit(0.09, 0.3, 5200, 1600, 'bandpass', 2.0, 0.012);
      noiseHit(0.05, 0.2, 8200, 4200, 'highpass', 1.8, 0.01);
      tone(130, 42, 0.22, 0.3, 'sine'); tone(740, 1180, 0.12, 0.09, 'triangle', 0.02); break;
    case 'parry':
      /* v7: bright, clean metallic "TING!" — sharp inharmonic bell partials over a tiny click transient + warm thump */
      noiseHit(0.028, 0.42, 7200, 3200, 'highpass', 1.6);
      tone(2093, 2093, 0.46, 0.27, 'sine'); tone(3136, 3136, 0.40, 0.17, 'sine', 0.004); tone(4186, 4186, 0.32, 0.12, 'sine', 0.008);
      tone(5274, 5274, 0.24, 0.075, 'sine', 0.012); tone(1672, 1580, 0.5, 0.16, 'triangle', 0.006);
      noiseHit(0.07, 0.24, 6200, 2400, 'bandpass', 2.6, 0.01);
      tone(172, 56, 0.2, 0.34, 'sine'); tone(990, 1480, 0.14, 0.1, 'triangle', 0.02); break;
    case 'guardup': tone(260, 440, 0.07, 0.1, 'triangle'); noiseHit(0.06, 0.08, 1900, 1200, 'bandpass', 1.5); break;
    case 'guardhit': tone(420, 150, 0.12, 0.26, 'square'); noiseHit(0.12, 0.22, 1400, 380, 'bandpass', 1.2); tone(90, 48, 0.14, 0.2, 'sine'); break;
    case 'guardbreak': tone(320, 58, 0.4, 0.38, 'sawtooth'); noiseHit(0.32, 0.26, 900, 170, 'lowpass'); tone(92, 40, 0.3, 0.3, 'square'); break;
    case 'tele': tone(920, 1380, 0.1, 0.07, 'square'); break;
    case 'stun': tone(1250, 560, 0.22, 0.08, 'sine'); tone(1660, 800, 0.18, 0.05, 'triangle', 0.05); break;
    case 'pop': tone(520, 900, 0.09, 0.16, 'triangle'); noiseHit(0.08, 0.14, 1600, 600); break;
    case 'hurt': tone(300, 76, 0.24, 0.3, 'sawtooth'); noiseHit(0.12, 0.16, 700, 200); break;
    case 'roll': noiseHit(0.22, 0.18, 480, 1500, 'bandpass', 0.8); break;
    case 'magic': tone(600, 1250, 0.26, 0.18, 'sine'); tone(1250, 1900, 0.24, 0.1, 'sine', 0.05); noiseHit(0.2, 0.08, 2000, 4200, 'bandpass', 0.7); break;
    case 'wavehit': tone(860, 420, 0.12, 0.18, 'triangle'); noiseHit(0.1, 0.14, 2000, 700); break;
    case 'pickup': tone(880, 1320, 0.11, 0.16, 'sine'); tone(1320, 1760, 0.13, 0.12, 'sine', 0.09); break;
    case 'brake': noiseHit(0.18, 0.28, 950, 280, 'lowpass', 1.0); tone(180, 70, 0.1, 0.15, 'square'); break;
    case 'slam': tone(125, 40, 0.34, 0.42, 'sine'); noiseHit(0.3, 0.32, 520, 110, 'lowpass', 1.0); break;
    case 'stone': noiseHit(0.4, 0.2, 300, 120, 'lowpass', 1.0); tone(90, 54, 0.35, 0.2, 'square'); break;
    case 'chargeup': tone(180, 620, 0.45, 0.1, 'sawtooth'); break;
    case 'roar': tone(140, 58, 0.85, 0.42, 'sawtooth'); tone(92, 50, 0.95, 0.28, 'square', 0.05); noiseHit(0.85, 0.18, 420, 130, 'lowpass', 1.0); break;
    case 'bossdie': tone(320, 46, 1.2, 0.32, 'sawtooth'); noiseHit(1.0, 0.28, 700, 90, 'lowpass', 1.0); tone(523, 523, 0.14, 0.16, 'triangle', 0.9); tone(659, 659, 0.14, 0.16, 'triangle', 1.05); tone(784, 784, 0.14, 0.16, 'triangle', 1.2); tone(1047, 1047, 0.4, 0.18, 'triangle', 1.35); break;
    case 'deny': tone(190, 130, 0.12, 0.14, 'square'); break;
    case 'dodge': tone(1200, 1800, 0.1, 0.12, 'sine'); break;
    case 'jump': tone(300, 540, 0.12, 0.12, 'triangle'); noiseHit(0.08, 0.05, 700, 1400, 'bandpass', 0.8); break;
    case 'glide_open': noiseHit(0.3, 0.18, 900, 2200, 'bandpass', 0.6); tone(520, 780, 0.2, 0.08, 'sine'); break;
    case 'sp': tone(880, 880, 0.1, 0.13, 'triangle'); tone(1175, 1175, 0.12, 0.12, 'triangle', 0.06); tone(1568, 1568, 0.2, 0.12, 'sine', 0.12); break;
    case 'open': tone(640, 880, 0.08, 0.08, 'triangle'); break;
    case 'unlock': [523, 784, 1047, 1568].forEach(function (f, i) { tone(f, f, 0.18, 0.13, 'triangle', i * 0.07); }); noiseHit(0.3, 0.08, 2000, 5000, 'bandpass', 0.7); break;
    case 'fairy': tone(1318, 1568, 0.1, 0.07, 'sine'); tone(1760, 2093, 0.14, 0.06, 'triangle', 0.05); tone(2637, 2637, 0.22, 0.04, 'sine', 0.11); break;
    case 'bless': [523, 659, 784, 1047, 1319, 1568].forEach(function (f, i) { tone(f, f, 0.2, 0.13, 'triangle', i * 0.07); }); break;
    case 'warp': tone(260, 1200, 0.42, 0.16, 'sine'); noiseHit(0.5, 0.2, 600, 3200, 'bandpass', 0.6); [659, 880, 1319].forEach(function (f, i) { tone(f, f, 0.24, 0.12, 'triangle', 0.28 + i * 0.07); }); break;
    case 'bladewave': noiseHit(0.35, 0.28, 3200, 4200, 'bandpass', 1.0); tone(360, 980, 0.22, 0.16, 'sawtooth'); tone(1400, 2200, 0.2, 0.08, 'triangle', 0.03); break;
    case 'wavecut': tone(980, 420, 0.14, 0.2, 'triangle'); noiseHit(0.14, 0.2, 2600, 600, 'bandpass', 1.0); tone(120, 60, 0.16, 0.2, 'sine'); break;
    case 'whirlwind': noiseHit(0.62, 0.3, 500, 2600, 'bandpass', 0.7); tone(220, 760, 0.4, 0.14, 'sawtooth'); tone(1320, 1980, 0.3, 0.1, 'triangle', 0.06); break;
    case 'skybreaker': tone(120, 34, 0.5, 0.5, 'sine'); noiseHit(0.45, 0.36, 3800, 120, 'lowpass', 1.0); [523, 784, 1047, 1568].forEach(function (f, i) { tone(f, f * 0.5, 0.5, 0.14, 'triangle', 0.02 + i * 0.02); }); break;
    case 'starfall': tone(140, 40, 0.55, 0.48, 'sine'); noiseHit(0.5, 0.32, 3200, 140, 'lowpass', 1.0); [523, 659, 784, 1047, 1319, 1568].forEach(function (f, i) { tone(f, f, 0.34, 0.12, 'triangle', 0.03 + i * 0.025); }); break;
    case 'burn': tone(180, 70, 0.18, 0.22, 'sawtooth'); noiseHit(0.16, 0.18, 1800, 500, 'bandpass', 0.8); break;
    case 'start': [523, 659, 784, 1047].forEach(function (f, i) { tone(f, f, 0.16, 0.14, 'triangle', i * 0.09); }); break;
    case 'win': [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, f, 0.22, 0.14, 'triangle', i * 0.12); }); break;
  }
}

/* ------------------------------ UI refs ------------------------------ */
const heartsEl = $('#hearts');
const staminaBar = $('#staminaBar'), staminaFill = $('#staminaFill');
const manaBar = $('#manaBar'), manaFill = $('#manaFill');
const zonePillEl = $('#zonePill');
const bossBar = $('#bossBar'), bossFill = $('#bossFill'), bossNameEl = $('#bossName');
const popupsEl = $('#popups');
const bannerEl = $('#banner'), bannerTitleEl = $('#bannerTitle'), bannerSubEl = $('#bannerSub');
const hurtFlashEl = $('#hurtFlash');
const parryFlashEl = $('#parryFlash');
const healFlashEl = $('#healFlash');
const riposteHintEl = $('#riposteHint');
const btnHealEl = $('#btnHeal');
const parryBadgeEl = $('#parryBadge'), parryCountEl = $('#parryCount'), parryStreakEl = $('#parryStreak');
/* v14: 방어 쿨다운 게이지 · 탐험 발견 배지 */
const guardCdEl = $('#guardCd'), guardCdFillEl = $('#guardCdFill'), guardCdTxtEl = $('#guardCdTxt'), btnGuardEl = $('#btnGuard');
const exploreBadgeEl = $('#exploreBadge'), exploreCountEl = $('#exploreCount'), exploreTotalEl = $('#exploreTotal');
let _guardCdShown = false, _guardCdPct = -1, _exploreShown = -1;
const winOverlay = $('#winOverlay'), defeatOverlay = $('#defeatOverlay');
const winStatsEl = $('#winStats');
const soundBtn = $('#soundBtn');
/* v4 refs */
const spBadgeEl = $('#spBadge'), spCountEl = $('#spCount'), skillDotEl = $('#skillDot');
const mapModal = $('#mapModal'), skillModal = $('#skillModal'), mapBtnEl = $('#mapBtn'), skillBtnEl = $('#skillBtn');
const journalModal = $('#journalModal'), journalBtnEl = $('#journalBtn'), journalCloseEl = $('#journalClose'), journalListEl = $('#journalList'), journalCountEl = $('#journalCount'), journalTotalEl = $('#journalTotal');
const mapCloseEl = $('#mapClose'), skillCloseEl = $('#skillClose'), warpListEl = $('#warpList'), worldMapCanvas = $('#worldMapCanvas');
const skillTreesEl = $('#skillTrees'), skillSpEl = $('#skillSp'), skillTotalsEl = $('#skillTotals');
const interactHintEl = $('#interactHint'), interactTextEl = $('#interactText');
const sdWaveEl = $('#sdWave'), sdWhirlEl = $('#sdWhirl'), sdSlamEl = $('#sdSlam'), sdStarEl = $('#sdStar'), sdDashEl = $('#sdDash'), sdJumpEl = $('#sdJump');
const btnWaveEl = $('#btnWave'), btnWhirlEl = $('#btnWhirl'), btnSlamEl = $('#btnSlam'), btnStarEl = $('#btnStar'), btnDashEl = $('#btnDash'), btnJumpEl = $('#btnJump');
const exploreHintEl = $('#exploreHint'), exploreHintTextEl = $('#exploreHintText');

/* ============================================================================
   v6 SYSTEMS: 봉인 결계 해금 · 유물 각성 · NPC 대화 · 바람의 결정 · 던전 보상 · 스토리 · HUD
   ============================================================================ */
const npcDialogEl = $('#npcDialog'), dialogNameEl = $('#dialogName'), dialogRoleEl = $('#dialogRole'), dialogTextEl = $('#dialogText'), dialogBtnEl = $('#dialogBtn');
const awakenEl = $('#awakenModal'), awakeIconEl = $('#awakenIcon'), awakeNameEl = $('#awakenName'), awakeDescEl = $('#awakenDesc'), awakeSrcEl = $('#awakenSrc'), awakeBtnEl = $('#awakenBtn');
const cineSubEl = $('#cineSub'), goalPillEl = $('#goalPill');
const BOSS_LORE = {
  arkas: { intro: '별이 지기 전, 잠든 기사가 검을 든다.', purify: '별빛이 제단을 감싸며 잠든 영혼이 눈을 감는다.',
    who: '아우렐리아 성기사단의 초대 기사장. 몰락의 밤 별빛 제단을 끝까지 지키다 성소와 하나가 되었다. 침식이 성검에 스며들자, 영원히 성소를 지키겠다는 맹세가 끝나지 않는 파수로 뒤틀렸다.' },
  frost: { intro: '얼어붙은 맹세가 다시 깨어난다.', purify: '서리 거신의 숨이 잦아들고, 봄의 기척이 스민다.',
    who: '북부 설산의 수호 거신 라그니르. 무너진 봉인을 막으려 스스로 빙하가 되어 설산을 끌어안았지만, 침식이 그 동결의 맹세를 얼음 폭군의 분노로 바꾸어 놓았다.' },
  lava: { intro: '재 속의 왕관이 불꽃을 뿜는다.', purify: '검은 재가 가라앉고 잿빛 성소에 푸른 불씨가 남는다.',
    who: '화산 지하의 옛 대장장이 왕 볼카르. 성기사단의 무기를 불에 담그던 그는 봉인을 지키려 화산의 불을 삼켰다. 삼킨 불이 침식과 만나 그를 영원한 분노로 태워 버렸다.' },
  sky: { intro: '구름 위에서 폭풍의 창이 번쩍인다.', purify: '폭풍이 걷히고 천공 신전에 별빛이 쏟아진다.',
    who: '천공 신전을 지키던 폭풍 성기사단장 젠. 하늘을 가르는 창으로 바람의 균형을 지켰으나, 부러진 서약의 조각이 심장에 박히며 폭풍 그 자체가 되었다.' },
  kraken: { intro: '심해의 푸른 심장이 고동친다.', purify: '크라켄의 소용돌이가 잦아들고 해저 신전이 빛을 되찾는다.',
    who: '심연 해구의 옛 신전 수호자 아비소스. 가라앉는 신전을 붙잡고 있던 그는 바다에 잠긴 채 백 년을 버텼다. 침식은 그리움을 소용돌이로 키워 거대한 크라켄을 만들었다.' },
  sunlord: { intro: '모래 아래 잠든 태양이 눈을 뜬다.', purify: '모래 폭풍이 멎고 피라미드 위로 저녁 별이 빛난다.',
    who: '황금 사막의 파라오 라호르. 백성에게 영원한 낮을 주기 위해 태양을 삼켰던 그는 모래 아래 잠들었다. 침식이 그 햇빛을 태양의 갑옷으로 굳히자, 잠든 군주는 모래 폭풍으로 깨어났다.' },
  forestking: { intro: '천 년 고목의 포자가 흔들린다.', purify: '숲의 정령이 잠들며 환상숲에 평화로운 빛이 퍼진다.',
    who: '환상숲의 영원한 수호자 실바누스. 천 년 고목에 깃들어 숲의 생명을 나누어 주던 정령왕은, 침식의 포자가 뿌리에 닿자 숲을 지키려 할수록 숲을 집어삼키게 되었다.' },
  automaton: { intro: '멈춰 있던 태엽이 다시 감긴다.', purify: '시계탑의 종이 울리고, 멈추지 않던 시간이 제자리를 찾는다.',
    who: '고대 시계탑의 태엽 기사단장 크로니우스. 시간이 멈추지 않도록 마지막 태엽을 감던 기계 기사는, 침식이 시계를 거꾸로 돌리자 끝나지 않는 폭주 속에 갇혀 버렸다.' }
};
/* ============================================================
   v7: 📖 탐험 일지(Lore Journal) — 주인공 · NPC · 보스 · 지역의 사연
   ============================================================ */
const HERO_LORE = {
  id: 'hero', icon: '⚔️', title: '기억 잃은 여행자 — 봉인의 계승자', sub: '주인공',
  text: '폭풍이 몰아치던 밤, 바람의 마을 해안에 떠밀려온 여행자. 남은 기억은 하나도 없지만, 손에 쥔 옛 문양의 검만은 은은하게 빛난다.\n그것은 몰락한 아우렐리아 성기사단의 마지막 후계자이자, 여덟 성소의 봉인을 이어받은 계승자의 증표. 검은 침식에 잠든 수호자들을 다시 깨워, 섬에 빛을 돌려놓아야 한다.\n\n✦ 전투의 가르침 — 땅을 따라 낮게 퍼지는 충격파는 점프({jump})로 넘어간다. 검으로 막기({guard} / ⚔️)는 검을 몸 앞에 대각선으로 세워 적 공격 1회를 피해 없이 막아내는 순수 가드(길게 누르면 피해 65% 경감 · 발동 후 1.0초 쿨다운 · 기본은 상대 경직 0초, p4 수호자의 분노 해금 시 짧은 경직). 공격({attack} / ⚔️)을 칼을 휘두르는 초반 순간(약 0.1초)에 적 공격과 정면으로 맞부딪치면 「칼날 클래시」 — 적 공격을 한 번 깔끔하게 씹어내고 적을 짧게 경직시킨다(보스는 아주 짧게 튕겨낼 뿐, 연달아 쓰면 0.8초 쿨다운). 공격은 한 번 치면 후딜이 끝나기 전까지 다음 입력을 받지 않는 묵직한 한 방이다. 방어·클래시는 지상은 물론 점프 중 공중에서도 그대로 쓸 수 있다(공중 방어·점프 패링). 스킬 트리 방어·클래시 p2 이상 또는 후반 기동·수호 유물(이중 도약 ✨ · 별빛의 맹세 🌟 · 심해의 가호 🌊 · 폭풍의 가호 🌩️)을 얻으면 공중 방어·클래시 성공 시 짧은 히트스톱 + 체공 + 소폭 재도약(vy 6.5 · 이중 도약 리셋) 보너스가 붙는다.'
};
const NPC_LORE = {
  aldric: { icon: '🛡️', title: '촌장 알드릭', sub: '옛 성기사단 부관', text: '아우렐리아 성기사단의 부관이었던 노장. 몰락의 밤, 동료들을 지키기 위해 성소에 봉인할 수밖에 없었던 자다. 지금은 촌장으로 바람의 마을을 지키며, 후계자의 귀환을 조용히 기다려 왔다.' },
  bron: { icon: '🔨', title: '대장장이 브론', sub: '성기사단의 옛 대장장이', text: '여덟 수호자의 무기를 직접 벼렸던 장인. 라그니르의 빙창, 볼카르의 화검, 크로니우스의 톱니검까지 모두 그의 손에서 태어났다. 무뚝뚝하지만 자기 아이들과 다시 마주칠 날을 누구보다 기다린다.' },
  ella: { icon: '🌿', title: '치유사 엘라', sub: '성소의 마지막 사제', text: '성소에서 마지막까지 기도를 올렸던 사제. 침식이 번지던 밤, 샘물과 함께 마을로 피신한 뒤 회복의 샘을 돌보고 있다. 그녀의 손끝에는 아직 성소의 빛이 남아 있다.' },
  theo: { icon: '🏰', title: '부상당한 경비병 테오', sub: '등대 성채 수비대', text: '성채를 지키다 정예 기사 발드란에게 패하고 동료에게까지 칼을 겨둔 부상병. 자신을 이긴 자가 발드란의 약점을 알리려 마을 변두리에 머물고 있다.' },
  mira: { icon: '🧭', title: '탐험가 미라', sub: '설산·산호 갈림길의 길잡이', text: '섬의 갈림길마다 표식을 남기고 다니는 탐험가. 설산 라그니르와 산호 크라켄의 소문을 누구보다 잘 안다. 실은 아우렐리아의 옛 지도를 복원하려는 꿈을 품고 있다.' },
  sera: { icon: '📜', title: '유물 학자 세라', sub: '태양의 모래·피라미드 연구가', text: '고대 사막 문명을 연구하던 학자. 태양 군주 라호르의 모래저주와 피라미드의 이중 도약 제단에 대한 단서를 쥐고 있다.' },
  tomrin: { icon: '⚙️', title: '늙은 기공사 톰린', sub: '시계탑을 감시하는 기공사', text: '크로니우스와 같은 시대에 태엽을 함께 만들었던 전설의 기공사. 태엽이 멈추는 순간을 알고 있는 유일한 생존자다.' },
  ruon: { icon: '🍄', title: '약초꾼 루온', sub: '버섯숲의 지기', text: '환상숲의 포자를 연구하던 약초꾼. 침식으로 폭주하는 포자와 영령왕 실바누스의 슬픔을 누구보다 가까이서 지켜봤다.' }
};
const REGION_LORE = {
  village: { icon: '🏘️', title: '바람의 마을 Windrest', sub: '안전 지대', text: '성기사단이 무너진 뒤 남은 사람들이 바람을 등지고 세운 마을. 안개가 걷히면 언덕 위에서 설산과 화산, 하늘에 뜬 천공 신전이 한눈에 보인다.' },
  frost: { icon: '❄️', title: '서리봉 설산 유적', sub: 'Frostpeak Snowfield', text: '성기사단의 첫 번째 봉인이 잠든 북부 설산. 거신 라그니르가 스스로 빙하가 되어 성소를 덮고 있다고 전해진다.' },
  volcano: { icon: '🌋', title: '잿빛 화산 · 흑요석 협곡', sub: 'Ashfall Volcano', text: '대장장이 왕 볼카르가 불을 삼킨 화산. 용암강 너머 흑요석 성소에서 잿빛 군주가 깨어나기를 기다린다.' },
  sky: { icon: '☁️', title: '천공의 부유 신전', sub: 'Skyborne Temple', text: '땅을 떠난 성기사단의 하늘 신전. 상승 기류를 타고 부유 대리석 섬에 오르면 폭풍 성기사단장 젠이 성소를 지킨다.' },
  coral: { icon: '🪸', title: '심연 산호 해구', sub: 'Abyssal Coral Trench', text: '바다가 삼킨 신전이 산호와 함께 가라앉은 해구. 백 년을 버틴 수호자 아비소스가 거대한 크라켄으로 변해 소용돌이를 일으킨다.' },
  desert: { icon: '🏜️', title: '황금 사막 · 피라미드', sub: 'Golden Desert', text: '영원한 낮을 꿈꾼 파라오 라호르의 사막. 모래 아래 잠든 태양 제단과 세 개의 피라미드가 고대의 봉인을 지키고 있다.' },
  mushroom: { icon: '🍄', title: '형광 버섯 환상숲', sub: 'Luminescent Mushroom Forest', text: '천 년 고목과 발광 버섯이 밤을 밝히는 숲. 정령왕 실바누스가 포자 속에 잠들어 숲의 리듬을 떠받치고 있다.' },
  clock: { icon: '⏳', title: '고대 시계탑 유적', sub: 'Ancient Clocktower Ruins', text: '멈추지 않는 태엽이 도는 황동의 유적. 마지막 태엽을 감던 태엽 기사단장 크로니우스가 시계탑 안에서 시간의 폭주에 갇혀 있다.' },
  citadel: { icon: '🗼', title: '등대 성채', sub: 'Lighthouse Citadel', text: '바람의 마을 남동쪽 해안을 지키던 빛의 요새. 다리를 건너 길목의 몹들을 지나면 성채 문 너머에서 정예 기사 발드란이 기다린다. 그가 침식되어 성채를 장악했지만, 등대 불빛만은 아직 꺼지지 않았다.' },
  ravine: { icon: '💎', title: '수정 협곡', sub: 'Crystal Ravine', text: '해자 남쪽의 거대한 수정들이 솟은 협곡. 고대 비석이 바람의 망토(질주 도약)의 비밀을 전한다.' }
};
function journalUnlock(id, silent) {
  if (!progress.journal) progress.journal = {};
  if (progress.journal[id]) return false;
  progress.journal[id] = true; saveProgressSoon();
  const meta = journalMeta(id);
  if (meta) {
    if (!silent) { popup('📖 ' + meta.title, P.pos.clone().add(new THREE.Vector3(0, 2.7, 0)), 'sp'); }
    showExploreHint('📖 탐험 일지에 기록됨 — ' + meta.title + ' (B)', 1.8);
  }
  return true;
}
function journalMeta(id) {
  if (id === 'hero') return HERO_LORE;
  if (id.indexOf('npc_') === 0) { const n = NPC_LORE[id.slice(4)]; return n ? { icon: n.icon, title: n.title, sub: n.sub } : null; }
  if (id.indexOf('boss_') === 0) { const k = id.slice(5), l = BOSS_LORE[k], c = BOSS_CFG[k]; return l ? { icon: '👑', title: (c ? c.title : k), sub: c ? c.sub : '' } : null; }
  if (id.indexOf('region_') === 0) { const r = REGION_LORE[id.slice(7)]; return r ? { icon: r.icon, title: r.title, sub: r.sub } : null; }
  /* v14: 전망대 · 숨겨진 이야기 · 필드 도전 기록 */
  if (id.indexOf('vista_') === 0) { const v = V14.vistaLore && V14.vistaLore[id.slice(6)]; return v ? { icon: '🌄', title: v.title, sub: '전망대' } : null; }
  if (id.indexOf('lore_') === 0) { const v = V14.lore && V14.lore[id.slice(5)]; return v ? { icon: '📜', title: v.title, sub: '숨겨진 이야기' } : null; }
  if (id.indexOf('challenge_') === 0) { const v = V14.challengeMeta && V14.challengeMeta[id.slice(10)]; return v ? { icon: '⚡', title: v.title, sub: '필드 도전' } : null; }
  return null;
}
function journalCount() { let n = 0; Object.keys(progress.journal || {}).forEach(function (k) { if (progress.journal[k]) n++; }); return n; }
function journalTotal() { return 1 + Object.keys(NPC_LORE).length + Object.keys(BOSS_LORE).length + Object.keys(REGION_LORE).length + Object.keys(V14.vistaLore || {}).length + Object.keys(V14.lore || {}).length + Object.keys(V14.challengeMeta || {}).length; }
function showCineSub(html, dur) {
  if (!cineSubEl) return;
  cineSubEl.innerHTML = html; cineSubEl.classList.add('show');
  if (showCineSub._t) clearTimeout(showCineSub._t);
  showCineSub._t = setTimeout(function () { cineSubEl.classList.remove('show'); }, (dur || 4.2) * 1000);
}
function hideCineSub() { if (cineSubEl) cineSubEl.classList.remove('show'); if (showCineSub._t) { clearTimeout(showCineSub._t); showCineSub._t = null; } }
function showPrologueLine() {
  if (progress.seenPrologue) return;
  progress.seenPrologue = true; saveProgressSoon();
  showCineSub('<b>폭풍이 떠밀려온 기억 잃은 여행자</b>여. 손에 쥔 옛 문양의 검만이 그대가 몰락한 아우렐리아 성기사단의 <b>마지막 후계자 — 봉인의 계승자</b>임을 속삭인다.<br>검은 침식이 여덟 수호자를 삼킨 지금, <b>봉인을 풀어 섬에 다시 빛을</b>.', 5.6);
}
if (cineSubEl) cineSubEl.addEventListener('click', hideCineSub);

/* ------- 봉인 결계 ------- */
function resolveSealBlock(pos) {
  for (let i = 0; i < SEALS.length; i++) {
    const sl = SEALS[i];
    if (progress.sealTier >= sl.def.tier) continue;
    const dx = pos.x - sl.def.x, dz = pos.z - sl.def.z;
    const s0 = dx * sl.def.ux + dz * sl.def.uz;
    const lat = dx * (-sl.def.uz) + dz * sl.def.ux;
    if (Math.abs(lat) > sl.def.halfW) continue;
    if (s0 > -0.75 && s0 < 2.6) {
      const ns = -0.75;
      pos.x = sl.def.x + sl.def.ux * ns + (-sl.def.uz) * lat;
      pos.z = sl.def.z + sl.def.uz * ns + sl.def.ux * lat;
      P.vel.set(0, 0, 0);
    }
  }
}
function unlockSealTier(tier) {
  if (!tier || progress.sealTier >= tier) return false;
  progress.sealTier = tier;
  saveProgressSoon();
  const info = SEAL_TIERS[tier];
  if (info.ability) unlockAbility(info.ability);
  showBanner(info.icon + ' ' + info.title + ' — ' + info.name, info.desc, 3.6);
  sfx('unlock');
  spawnFxRing(new THREE.Vector3(P.pos.x, P.pos.y + 0.08, P.pos.z), { color: info.color, r0: 0.6, r1: 12, dur: 0.9, yOff: 0.15, opacity: 0.9 });
  spawnBurst(new THREE.Vector3(P.pos.x, P.pos.y + 1.4, P.pos.z), info.color, 34, 9, { grav: -2, size: 1.6 });
  state.camShake = Math.max(state.camShake, 0.5); state.camZoom = Math.min(0.3, state.camZoom + 0.2);
  return true;
}
function checkSealProgress() {
  if (progress.sealTier < 1 && (progress.named['등대 성채의 정예 기사 · 발드란'] || progress.bosses.arkas)) unlockSealTier(1);
  if (progress.sealTier < 2 && (progress.bosses.frost || progress.bosses.kraken)) unlockSealTier(2);
  if (progress.sealTier < 3 && (progress.bosses.lava || progress.bosses.sunlord || progress.bosses.forestking)) unlockSealTier(3);
  refreshRelicPanel();
}
let sealHintT = 0;
function updateSeals(dt) {
  sealHintT -= dt;
  if (sealHintT > 0) return;
  for (let i = 0; i < SEALS.length; i++) {
    const sl = SEALS[i];
    if (progress.sealTier >= sl.def.tier) continue;
    if (Math.hypot(P.pos.x - sl.def.x, P.pos.z - sl.def.z) < 11.5) {
      const info = SEAL_TIERS[sl.def.tier];
      showExploreHint('🔒 ' + sl.def.biome + ' 봉인 결계 — 필요 조건: ' + info.condText + ' (' + info.icon + ' ' + info.name + ')', 1.5);
      sealHintT = 0.9;
      break;
    }
  }
}

/* ------- 유물 각성 (Hollow-Knight style) ------- */
const awakenQueue = [];
let awakenShowing = null, awakenTimer = null;
function pumpAwaken() {
  if (!awakenEl) { const r = awakenQueue.shift(); if (r) showBanner(r.icon + ' ' + r.name + ' 각성!', r.desc, 3.4); return; }
  if (awakenShowing) return;
  if (!awakenQueue.length) { awakenEl.classList.add('hidden'); return; }
  const r = awakenQueue.shift();
  awakenShowing = r;
  if (awakeIconEl) awakeIconEl.textContent = r.icon;
  if (awakeNameEl) awakeNameEl.textContent = (r.name.indexOf('각성') >= 0 ? r.name + '!' : r.name + ' 각성!');
  if (awakeDescEl) awakeDescEl.textContent = fmtKeys(r.desc);
  if (awakeSrcEl) awakeSrcEl.textContent = r.kind === 'ability' ? '새로운 탐험 능력' : (r.src + ' 정화 보상');
  awakenEl.classList.remove('hidden'); awakenEl.classList.remove('pop'); void awakenEl.offsetWidth; awakenEl.classList.add('pop');
  sfx('unlock'); flashParry();
  if (awakenTimer) clearTimeout(awakenTimer);
  awakenTimer = setTimeout(closeAwaken, 4200);
}
function closeAwaken() {
  if (awakenTimer) { clearTimeout(awakenTimer); awakenTimer = null; }
  awakenShowing = null;
  if (awakenEl) awakenEl.classList.add('hidden');
  if (awakenQueue.length) setTimeout(pumpAwaken, 240);
}
if (awakeBtnEl) awakeBtnEl.addEventListener('click', function (e) { e.stopPropagation(); closeAwaken(); });
function awakenRelic(id) {
  const r = RELIC_MAP[id];
  if (!r) return false;
  if (r.kind === 'relic') { if (progress.relics[id]) return false; progress.relics[id] = true; }
  else if (!progress.abilities[r.id.slice(3)]) return false;
  saveProgressSoon();
  recalcStats();
  refreshRelicPanel(); updateGoalPill();
  awakenQueue.push(r);
  pumpAwaken();
  return true;
}
function renderRelicPanel() {
  const el = document.getElementById('relicPanel');
  if (!el) return;
  const ownCnt = RELICS.filter(function (r) { return relicOwned(r.id); }).length;
  let html = '<div class="relicHead">🏺 유물 · 각성 현황 <span>' + ownCnt + ' / ' + RELICS.length + '</span></div><div class="relicGrid">';
  RELICS.forEach(function (r) {
    const own = relicOwned(r.id);
    html += '<div class="relic ' + (own ? 'own' : 'lock') + '"><span class="rIcon">' + (own ? r.icon : '🔒') + '</span><div><b>' + r.icon + ' ' + r.name + '</b><small>' + fmtKeys(r.desc) + '</small><em>' + r.src + '</em></div></div>';
  });
  html += '</div><div class="relicFoot">💠 태고의 결정 ' + (progress.crystalCount || 0) + ' / ' + CRYSTAL_DEFS.length + ' · 💎 바람의 결정 ' + (progress.shards || 0) + ' · 🏆 정화한 수호자 ' + Object.keys(progress.bosses).length + ' / 8</div>';
  el.innerHTML = html;
}
function refreshRelicPanel() { if (!skillModal || skillModal.classList.contains('hidden')) return; renderRelicPanel(); }

/* ------- 목표 HUD ------- */
let lastGoalTxt = '';
function goalText() {
  const keys = Object.keys(BOSS_CFG);
  const dead = keys.filter(function (k) { return !!progress.bosses[k]; }).length;
  if (dead >= keys.length) return '🏆 모든 수호자 정화 완료 · 바람의 마을에서 쉬어 가세요';
  if (progress.sealTier === 0) return '🎯 첫 목표: 등대 성채 정예 기사 격파 → ⚡ 바람의 망토';
  if (progress.sealTier === 1) return '🎯 설산 라그니르 또는 산호 크라켄 격파 → 🕊️ 창공의 날개';
  if (progress.sealTier === 2) return '🎯 사막 · 버섯숲 · 화산 성소 정화 → ✨ 영혼의 이중 도약';
  return '🎯 천공 신전 · 시계탑 유적의 마지막 수호자 격파';
}
function updateGoalPill() {
  if (!goalPillEl) return;
  const txt = goalText();
  if (txt !== lastGoalTxt) { lastGoalTxt = txt; goalPillEl.textContent = txt; }
}

/* ------- NPC 대화 (비차단 · 1~2문장) ------- */
let dialogOpen = false, dialogNpc = null, dialogAutoT = null;
function nextGoalText() {
  if (Object.keys(BOSS_CFG).every(function (k) { return !!progress.bosses[k]; })) return '모든 수호자가 잠들었네. 아우렐리아에 영원한 빛이 돌아왔어.';
  if (progress.sealTier === 0) return '남쪽 다리 너머 남동쪽 등대 성채, 성문 너머의 정예 기사 발드란을 쓰러뜨리면 ⚡ 바람의 망토가 깨어나지.';
  if (progress.sealTier === 1) return '설산의 라그니르나 산호 해구의 크라켄을 잠재우면 🕊️ 창공의 날개가 깨어난다.';
  if (progress.sealTier === 2) return '사막 · 버섯숲 · 화산의 성소를 정화하면 ✨ 영혼의 이중 도약이 깨어나지.';
  return '천공 신전과 시계탑 유적의 수호자가 마지막으로 남았네.';
}
function npcDialogData(npc) {
  const done = (npc.bossKey && (progress.bosses[npc.bossKey] || (npc.namedKey && progress.named[npc.namedKey]))) || (npc.id === 'theo' && progress.sealTier >= 1);
  if (npc.id === 'aldric') {
    if (Object.keys(BOSS_CFG).every(function (k) { return !!progress.bosses[k]; })) return { text: '여덟 성소의 빛이 모두 돌아왔군. 고맙네, 계승자여 — 이제 이 마을은 자네의 집일세. 그 옛 문양의 검을 다시 보니… 그 시절이 떠오르는군.' };
    if (!progress.journal || !progress.journal['npc_aldric']) return { text: '…기억이 없나? 나는 옛 성기사단의 부관이었던 알드릭이네. 왕도가 무너지던 밤, 동료들을 지키려 내 손으로 성소에 봉인할 수밖에 없었지. 그대 손의 검은… 사단장의 문양이군. 계승자여, ' + nextGoalText() };
    return { text: '검은 침식이 여덟 수호자를 잠재웠네. 동료들을 다시 제 손으로 지키려면 성소를 정화해야 하네. ' + nextGoalText() };
  }
  if (npc.id === 'bron') {
    /* v12: 검 연마 — 바람의 결정을 묵직하게 지불하고 공격력 +6% (최대 3회). 이제 레벨로는 강해지지 않는다 */
    const costs = [25, 45, 70];
    const lv = progress.swordLv || 0;
    if (lv < costs.length) {
      const cost = costs[lv];
      if (progress.shards >= cost) {
        progress.shards -= cost; progress.swordLv = lv + 1; recalcStats(); saveProgressSoon(); refreshSPHud(); sfx('unlock');
        popup('⚔️ 검 연마 — 공격력 +6% (' + (lv + 1) + '/' + costs.length + ')', P.pos.clone().add(new THREE.Vector3(0, 2.4, 0)), 'sp');
        const next = lv + 1 < costs.length ? ' 다음 벼림에는 바람의 결정 ' + costs[lv + 1] + '개가 더 필요하네.' : ' 이제 이 검은 다시 제 빛을 찾았어.';
        return { text: '여덟 수호자의 무기는 모두 내 손에서 벼려졌다네 — 저 아이들이 침식에 물들었다니. 자네 검에 불을 한 번 더 지폈어. (공격력 +6%)' + next };
      }
      return { text: '검을 벼리려면 바람의 결정이 ' + (cost - progress.shards) + '개 더 필요하네. 지금은 ' + progress.shards + '개 — 몹을 쓰러뜨리거나 필드에 숨은 태고의 결정을 찾아 모아 오게.' };
    }
    return { text: '무기는 이미 최고로 벼려졌네. 스킬 트리({skillTree})도 들여다보게 — 바람의 결정은 묵직하게 모아야 하네. 유물은 성소를 정화할수록 깨어나지.' };
  }
  if (npc.id === 'ella') {
    if (P.hp < P.maxHp) { const g = healPlayer(P.maxHp - P.hp, {}); sfx('spring'); updateHearts(); return { text: '성소의 마지막 사제인 내가 지금 해 드릴 수 있는 건 이 물과 기도뿐이에요. 상처를 씻어 드릴게요. (' + Math.round(g) + ' HP 회복)' }; }
    return { text: '성소의 마지막 사제로 살아남은 게 부끄러울 때도 있어요. 그래도 지치면 도망쳐 오세요 — 이 마을은 안전하니까.' };
  }
  if (done) return { text: npc.thanks || '고마워요, 여행자여.' };
  const pre = (npc.id === 'mira' && progress.sealTier < 1) ? '먼저 남동쪽 등대 성채(성문 너머)의 정예 기사를 쓰러뜨려야 북쪽·남서쪽 길이 열려. ' : '';
  return { text: (npc.past ? npc.past + ' ' : '') + pre + (npc.hint || '...') };
}
function npcTalk(npc) {
  dialogNpc = npc; dialogOpen = true;
  const d = npcDialogData(npc);
  if (dialogNameEl) dialogNameEl.textContent = npc.name;
  if (dialogRoleEl) dialogRoleEl.textContent = npc.role;
  if (dialogTextEl) dialogTextEl.textContent = fmtKeys(d.text);
  if (npcDialogEl) { npcDialogEl.classList.remove('hidden'); npcDialogEl.classList.remove('pop'); void npcDialogEl.offsetWidth; npcDialogEl.classList.add('pop'); }
  sfx('open');
  journalUnlock('npc_' + npc.id, true);
  if (dialogAutoT) clearTimeout(dialogAutoT);
  dialogAutoT = setTimeout(closeNpcDialog, 7500);
  updateGoalPill();
}
function closeNpcDialog() {
  dialogOpen = false; dialogNpc = null;
  if (npcDialogEl) npcDialogEl.classList.add('hidden');
  if (dialogAutoT) { clearTimeout(dialogAutoT); dialogAutoT = null; }
}
if (dialogBtnEl) dialogBtnEl.addEventListener('click', function (e) { e.stopPropagation(); closeNpcDialog(); });

/* ------- 바람의 결정 수집 ------- */
function collectCrystal(cr) {
  if (cr.collected) return;
  cr.collected = true; cr.group.visible = false;
  progress.crystals[cr.def.id] = true; progress.crystalCount = (progress.crystalCount || 0) + 1;
  saveProgressSoon();
  const p = new THREE.Vector3(cr.def.x, cr.def.y, cr.def.z);
  spawnBurst(p, 0x9ff2ff, 18, 4.5, { grav: -1, size: 1.4 });
  spawnFxRing(p, { color: 0x9ff2ff, r0: 0.3, r1: 2.6, dur: 0.35, yOff: 0.2, opacity: 0.9 });
  sfx('sp'); tone(1040, 1560, 0.16, 0.07, 'triangle');
  const gained = P.hp < P.maxHp ? healPlayer(2, {}) : 0;
  popup('💠 태고의 결정 ' + progress.crystalCount + '/' + CRYSTAL_DEFS.length + (gained ? ' · HP +' + Math.round(gained) : ''), P.pos.clone().add(new THREE.Vector3(0, 2.5, 0)), 'sp');
  grantCrystal(2, p, '태고의 결정');   /* v12: 탐험 중 찾는 결정은 성장의 축 — 바람의 결정 +2 */
  if (progress.crystalCount % 4 === 0) {
    progress.maxHpBonus = (progress.maxHpBonus || 0) + 2; recalcStats(); saveProgressSoon();
    popup('💠 태고의 결정 4개 — 최대 체력 +2!', P.pos.clone().add(new THREE.Vector3(0, 2.9, 0)), 'heal');
    spawnFxRing(new THREE.Vector3(P.pos.x, P.pos.y + 0.08, P.pos.z), { color: 0x9ff2ff, r0: 0.5, r1: 4.2, dur: 0.5, yOff: 0.12, opacity: 0.9 });
  }
  refreshRelicPanel(); updateGoalPill();
}
function updateCrystals(dt) {
  for (let i = 0; i < CRYSTALS.length; i++) {
    const cr = CRYSTALS[i];
    if (cr.collected) continue;
    if (Math.hypot(P.pos.x - cr.def.x, P.pos.z - cr.def.z) < 4.0 && Math.abs((P.pos.y + 1.0) - cr.def.y) < 3.4) collectCrystal(cr);
  }
}

/* ------- 던전 보상 상자 + 마을 귀환 ------- */
const DUNGEON_CHESTS = [];
function spawnDungeonChest(bossKey) {
  const dd = DUNGEON_DEFS.filter(function (d) { return d.boss === bossKey; })[0];
  if (!dd) return null;
  const id = 'dc_' + bossKey;
  if (DUNGEON_CHESTS.some(function (c) { return c.id === id; })) return null;
  const x = dd.cx + dd.dx * 9.5, z = dd.cz + dd.dz * 9.5, y = dd.y + (dd.platY !== undefined ? 0 : ARENA_FLOOR_LIFT);
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = Math.atan2(dd.dx, dd.dz);
  const woodM = toonTexMat(0xc08a50, 'wood', 1), goldM = toonTexMat(0xffd86b, 'brass', 1.2, { emissive: 0x6b4a12, emissiveIntensity: 0.55 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.72, 0.92), woodM); base.position.y = 0.36; base.castShadow = true; g.add(base);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.14, 0.98), goldM); trim.position.y = 0.66; g.add(trim);
  const lid = new THREE.Group(); lid.position.set(0, 0.72, -0.46); g.add(lid);
  const lidBox = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.34, 0.92), goldM); lidBox.position.set(0, 0.15, 0.46); lid.add(lidBox);
  const lock = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), goldM); lock.position.set(0, 0.8, 0.5); g.add(lock);
  const gl = glowSprite(0xffe08a, 3.4, 0.6); gl.position.y = 1.1; g.add(gl);
  scene.add(g);
  addCollider(x, z, 0.72);
  const claimed = !!progress.dchests[bossKey];
  if (claimed) { lid.rotation.x = -1.15; gl.material.opacity = 0.12; }
  const c = { id: id, bossKey: bossKey, x: x, z: z, y: y, group: g, lid: lid, glow: gl, claimed: claimed };
  DUNGEON_CHESTS.push(c);
  return c;
}
Object.keys(progress.bosses).forEach(function (k) { spawnDungeonChest(k); });
function returnToVillage(c) {
  const gx = VILLAGE.spawnX, gz = VILLAGE.spawnZ;
  spawnFxRing(new THREE.Vector3(P.pos.x, P.pos.y + 0.1, P.pos.z), { color: 0xffe08a, r0: 0.5, r1: 4.2, dur: 0.4, yOff: 1.0, opacity: 0.9 });
  P.pos.set(gx, floorY(gx, gz), gz); P.vel.set(0, 0, 0); P.vy = 0; P.grounded = true; P.invuln = Math.max(P.invuln, 1.6);
  { _collFromX = gx; _collFromZ = gz; resolveColliders(P.pos, P.radius); if (colliderPenetration(P.pos, P.radius) > COLL_EPS) ejectFromColliders(P.pos, P.radius); }
  P.state = 'move'; P.stateT = 0; P.hazardT = 0;
  state.zone = null;
  updateWorldCullNow();
  updateCamBasis(); camera.position.set(P.pos.x + camOffRot.x, P.pos.y + camOffRot.y, P.pos.z + camOffRot.z);
  camLook.set(P.pos.x, P.pos.y + 1.15, P.pos.z);
  spawnFxRing(new THREE.Vector3(gx, P.pos.y + 0.1, gz), { color: 0x8fe8ff, r0: 0.4, r1: 4.0, dur: 0.45, yOff: 1.0, opacity: 0.9 });
  showBanner('🏠 바람의 마을로 귀환', '성소를 정화했습니다 — 다음 관문이 열렸는지 M 월드맵에서 확인하세요', 3.0);
  sfx('unlock');
}

/* ------- 미니맵/월드맵 락 아이콘 ------- */
function drawLockGlyph(c, x, y, s, col, bodyCol) {
  c.save();
  c.strokeStyle = col; c.lineWidth = Math.max(1.6, s * 0.24);
  c.beginPath(); c.arc(x, y - s * 0.15, s * 0.55, Math.PI, 0); c.stroke();
  c.fillStyle = bodyCol || col; c.strokeStyle = 'rgba(20,10,10,.9)'; c.lineWidth = 1.4;
  const w = s * 1.5, h = s * 1.15;
  c.beginPath(); c.rect(x - w / 2, y - s * 0.15, w, h); c.fill(); c.stroke();
  c.fillStyle = '#fff2e6'; c.beginPath(); c.arc(x, y + s * 0.28, s * 0.2, 0, TAU); c.fill();
  c.restore();
}

/* ------- 엔딩 (8/8 정화) ------- */
function showEnding(cfg) {
  progress.endingShown = true; saveProgressSoon();
  const el = document.getElementById('endingOverlay');
  if (!el) { return false; }
  const secs = Math.floor(state.playTime || 0), mm = String(Math.floor(secs / 60)).padStart(2, '0'), ss = String(secs % 60).padStart(2, '0');
  const owned = RELICS.filter(function (r) { return relicOwned(r.id); });
  const tEl = document.getElementById('endTime'), kEl = document.getElementById('endKills'), rEl = document.getElementById('endRelics'), pEl = document.getElementById('endParry');
  if (tEl) tEl.textContent = mm + ':' + ss;
  if (kEl) kEl.textContent = String(stats.kills || 0);
  if (pEl) pEl.textContent = '방어 ' + stats.parries + '회 · 칼날 클래시 ' + (stats.clashes || 0) + '회 · 반격 ' + stats.counters + '회 · 태고의 결정 ' + (progress.crystalCount || 0) + '/' + CRYSTAL_DEFS.length;
  if (rEl) rEl.innerHTML = owned.map(function (r) { return '<span class="endRelic">' + r.icon + ' ' + r.name + '</span>'; }).join('') || '<span class="endRelic">—</span>';
  el.classList.remove('hidden');
  sfx('win');
  return true;
}
const contEndBtn = document.getElementById('continueEndBtn');
if (contEndBtn) contEndBtn.addEventListener('click', function () { const el = document.getElementById('endingOverlay'); if (el) el.classList.add('hidden'); });

/* ------- 새 게임(초기화) 버튼 — 확인 1회 ------- */
let resetArmedT = 0, resetArmedEls = [];
function bindResetButton(el) {
  if (!el) return;
  const orig = el.textContent;
  el.addEventListener('click', function (e) {
    e.preventDefault(); e.stopPropagation();
    const now = performance.now();
    if (now < resetArmedT) { resetGameProgress(); return; }
    resetArmedT = now + 3200; el.textContent = '⚠️ 정말 초기화? 한 번 더 누르세요';
    setTimeout(function () { if (performance.now() >= resetArmedT) el.textContent = orig; }, 3300);
  });
}
bindResetButton(document.getElementById('resetBtn'));
bindResetButton(document.getElementById('startResetBtn'));
const winTitleEl = $('#winTitle'), winTextEl = $('#winText');

const HEART_PATH = 'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z';
let HEART_N = 3;
const HEART_UNIT = 4;
const heartFills = [];
let lastHeartHp = -1;
function refreshHeartsDom() {
  if (!window.__aureliaPReady) return;
  const n = Math.max(3, Math.ceil(P.maxHp / HEART_UNIT));
  if (n === HEART_N && heartFills.length === n) return;
  HEART_N = n; heartFills.length = 0; heartsEl.innerHTML = '';
  for (let i = 0; i < HEART_N; i++) {
    const span = document.createElement('span');
    span.className = 'heart';
    span.innerHTML = '<svg viewBox="0 0 24 24"><path class="hb" d="' + HEART_PATH + '"/><path class="hf" d="' + HEART_PATH + '"/></svg>';
    heartsEl.appendChild(span);
    heartFills.push(span.querySelector('.hf'));
  }
  lastHeartHp = -1;
}
refreshHeartsDom();
function updateHearts() {
  if (P.hp === lastHeartHp) return;
  const lost = P.hp < lastHeartHp;
  lastHeartHp = P.hp;
  for (let i = 0; i < HEART_N; i++) {
    const fill = clamp((P.hp - i * HEART_UNIT) / HEART_UNIT, 0, 1);
    heartFills[i].style.clipPath = 'inset(0 ' + ((1 - fill) * 100).toFixed(1) + '% 0 0)';
  }
  if (lost) { heartsEl.classList.remove('lose'); void heartsEl.offsetWidth; heartsEl.classList.add('lose'); }
}
/* ------- v4: SP badge, skill tree modal, world map modal ------- */
function isModalOpen() { return !skillModal.classList.contains('hidden') || !mapModal.classList.contains('hidden') || !!(journalModal && !journalModal.classList.contains('hidden')); }
function refreshSPHud() {
  if (!spCountEl) return;
  spCountEl.textContent = progress.shards;
  spBadgeEl.classList.toggle('hasSp', progress.shards > 0);
  let canAny = false;
  SKILL_TREES.forEach(function (t) { t.nodes.forEach(function (n) { if (!hasSkill(n.id) && (!n.req || hasSkill(n.req)) && progress.shards >= n.cost) canAny = true; }); });
  skillDotEl.classList.toggle('show', canAny);
  if (typeof refreshSkillDock === 'function') refreshSkillDock();
}
function burstSPBadge() { if (!spBadgeEl) return; spBadgeEl.classList.remove('pop'); void spBadgeEl.offsetWidth; spBadgeEl.classList.add('pop'); }
function treeMaxOf(treeId) {
  let m = 0;
  SKILL_TREES.forEach(function (t) { if (t.id === treeId) t.nodes.forEach(function (nd) { m += nd.cost; }); });
  return m;
}
function renderSkillTree() {
  if (!skillTreesEl) return;
  skillSpEl.textContent = progress.shards;
  const ownRel = RELICS.filter(function (r) { return relicOwned(r.id); }).length;
  skillTotalsEl.innerHTML = '<span>💎 누적 바람의 결정 ' + (progress.totalShards || 0) + '</span><span>🏺 유물·각성 ' + ownRel + '/' + RELICS.length + '</span><span>⚔️ 검술 ' + treePointsOf('blade') + '/' + treeMaxOf('blade') + '</span><span>⚔️ 수호 ' + treePointsOf('ward') + '/' + treeMaxOf('ward') + '</span><span>🌬️ 기동 ' + treePointsOf('wind') + '/' + treeMaxOf('wind') + '</span>';
  let html = '';
  SKILL_TREES.forEach(function (tree) {
    html += '<div class="treeCol"><div class="treeHead">' + tree.icon + ' ' + tree.name + ' <small>' + treePointsOf(tree.id) + '/' + treeMaxOf(tree.id) + '</small></div>';
    tree.nodes.forEach(function (n) {
      const owned = hasSkill(n.id), reqOk = !n.req || hasSkill(n.req), can = !owned && reqOk && progress.shards >= n.cost;
      const cls = owned ? 'owned' : can ? 'avail' : 'locked';
      const costTxt = owned ? '획득 완료' : '💎 ' + n.cost + (!reqOk ? ' · 선행 필요' : '');
      html += '<div class="node ' + cls + '" data-node="' + n.id + '"><div class="nTop"><span class="nIcon">' + n.icon + '</span><span class="nName">' + n.name + '</span></div><div class="nDesc">' + fmtKeys(n.desc) + '</div><span class="nCost">' + costTxt + '</span></div>';
    });
    html += '</div>';
  });
  skillTreesEl.innerHTML = html;
  skillTreesEl.querySelectorAll('.node').forEach(function (el) { el.addEventListener('click', function () { tryBuySkill(el.getAttribute('data-node')); }); });
  renderRelicPanel();
}
function tryBuySkill(id) {
  const node = SKILL_NODES[id]; if (!node) return false;
  if (hasSkill(id) || (node.req && !hasSkill(node.req)) || progress.shards < node.cost) { sfx('deny'); return false; }
  progress.shards -= node.cost; progress.skills[id] = 1;
  recalcStats(); saveProgressSoon(); refreshSPHud(); renderSkillTree(); sfx('unlock');
  const el = skillTreesEl.querySelector('[data-node="' + id + '"]'); if (el) el.classList.add('pop');
  if (id === 'b3') showBanner('초승달 검기 해금!', '[{skill1Long}] 키로 거대한 초승달 검기를 날려보세요', 2.6);
  else if (id === 'p2') showBanner('✈️ 공중 패링 보강!', '공중 방어({guard})·칼날 클래시({attack}) 성공 시 히트스톱 + 체공 + 소폭 재도약(vy 6.5 · 이중 도약 리셋) — 공중 방어·점프 패링 자체는 처음부터 가능', 3.0);
  else if (id === 'm4') showBanner('폭풍 회전 참격 · 천공 낙하 강타 해금!', '[{skill2Long}] 회전 참격 · [{skill3Long}] 낙하 강타', 2.6);
  else if (id === 'b4') showBanner('만월의 검기!', '초승달 검기 3갈래 + 폭발', 2.2);
  else if (id === 'b5') showBanner('성광 메테오 해금!', '[{skill4Long}] 키로 하늘에서 성광 운석을 소환해 광역 폭발', 2.6);
  if (id === 'm5') unlockAbility('doubleJump');
  return true;
}
function closeJournalModal() { if (journalModal) journalModal.classList.add('hidden'); }
function openJournalModal() { closeMapModal(); closeSkillModal(); if (!journalModal) return; journalModal.classList.remove('hidden'); renderJournal(); sfx('open'); }
function toggleJournalModal() { if (!journalModal) return; if (journalModal.classList.contains('hidden')) openJournalModal(); else closeJournalModal(); }
function renderJournal() {
  if (!journalListEl) return;
  const J = progress.journal || {};
  let html = '<div id="v14Summary">' + v14SummaryHtml() + '</div>';   /* v14: 상자/모닥불/도전/전망대/퍼즐 발견 수 */
  function entry(id, icon, title, sub, text, locked) {
    return '<div class="jEntry' + (locked ? ' locked' : '') + '"><div class="jHead"><span>' + icon + '</span><span>' + title + '</span><span class="jSub">' + sub + '</span></div><div class="jText">' + fmtKeys(text) + '</div></div>';
  }
  html += '<div class="jGroup">⚔️ 주인공</div>';
  html += entry('hero', HERO_LORE.icon, HERO_LORE.title, HERO_LORE.sub, J.hero ? HERO_LORE.text : '아직 기록되지 않았다 — 여정을 시작하면 열린다.', !J.hero);
  html += '<div class="jGroup">🧑‍🌾 바람의 사람들</div>';
  Object.keys(NPC_LORE).forEach(function (k) {
    const n = NPC_LORE[k]; const un = !!J['npc_' + k];
    html += entry('npc_' + k, un ? n.icon : '❓', un ? n.title : '???', n.sub, un ? n.text : '아직 만나지 못한 사람 — 직접 찾아가 이야기를 나누면 기록된다.', !un);
  });
  html += '<div class="jGroup">👑 여덟 수호자</div>';
  Object.keys(BOSS_LORE).forEach(function (k) {
    const b = BOSS_LORE[k], c = BOSS_CFG[k] || {}; const un = !!J['boss_' + k]; const done2 = !!progress.bosses[k];
    let txt = '아직 마주하지 못한 수호자 — 성소 깊은 곳에서 잠들어 있다.';
    if (un) txt = b.who + (done2 ? '\n✦ 정화 완료 — ' + b.purify : '\n✦ 아직 침식에 잠겨 있다.');
    html += entry('boss_' + k, un ? (done2 ? '🕊️' : '👑') : '❓', un ? (c.title || k) : '???', done2 ? '정화 완료' : (un ? '조우' : '미발견'), txt, !un);
    if (done2) { /* mark purified */ }
  });
  html += '<div class="jGroup">🗺️ 아우렐리아의 땅</div>';
  Object.keys(REGION_LORE).forEach(function (k) {
    const r = REGION_LORE[k]; const un = !!J['region_' + k] || (k === 'village' && J.hero);
    html += entry('region_' + k, un ? r.icon : '❓', un ? r.title : '???', r.sub, un ? r.text : '아직 발자취를 남기지 않은 땅 — 직접 걸어가면 지도와 함께 기록된다.', !un);
  });
  /* v14: 전망대 · 숨겨진 이야기 · 필드 도전 */
  html += '<div class="jGroup">🌄 전망대</div>';
  Object.keys(V14.vistaLore || {}).forEach(function (k) {
    const v = V14.vistaLore[k], un = !!J['vista_' + k];
    html += entry('vista_' + k, un ? '🌄' : '❓', un ? v.title : '???', v.sub || 'Vista', un ? v.text : '아직 오르지 못한 전망대 — 던전 가는 길의 높은 발판 위에 있다.', !un);
  });
  html += '<div class="jGroup">📜 숨겨진 이야기</div>';
  Object.keys(V14.lore || {}).forEach(function (k) {
    const v = V14.lore[k], un = !!J['lore_' + k];
    html += entry('lore_' + k, un ? '📜' : '❓', un ? v.title : '???', '보물상자', un ? v.text : '아직 열지 못한 숨겨진 보물상자에 담긴 이야기.', !un);
  });
  html += '<div class="jGroup">⚡ 필드 도전</div>';
  Object.keys(V14.challengeMeta || {}).forEach(function (k) {
    const v = V14.challengeMeta[k], un = !!J['challenge_' + k];
    html += entry('challenge_' + k, un ? '⚡' : '❓', un ? v.title : '???', '필드 도전', un ? v.text : '아직 성공하지 못한 룬 링 도전 — 시작 발판에 서면 시작된다.', !un);
  });
  journalListEl.innerHTML = html;
  if (journalCountEl) journalCountEl.textContent = journalCount();
  if (journalTotalEl) journalTotalEl.textContent = journalTotal();
}
function openSkillModal() { closeMapModal(); closeJournalModal(); skillModal.classList.remove('hidden'); renderSkillTree(); sfx('open'); }
function closeSkillModal() { skillModal.classList.add('hidden'); }
function toggleSkillModal() { if (skillModal.classList.contains('hidden')) openSkillModal(); else closeSkillModal(); }
function openMapModal() { closeSkillModal(); closeJournalModal(); mapModal.classList.remove('hidden'); renderWarpList(); drawWorldMap(); sfx('open'); }
function closeMapModal() { mapModal.classList.add('hidden'); }
function toggleMapModal() { if (mapModal.classList.contains('hidden')) openMapModal(); else closeMapModal(); }
function renderWarpList() {
  if (!warpListEl) return;
  let html = '';
  WARPS.forEach(function (w) {
    const un = !!progress.warps[w.id];
    const cur = Math.hypot(P.pos.x - w.x, P.pos.z - w.z) < 8;
    html += '<button class="warpBtn' + (un ? '' : ' locked') + (cur ? ' current' : '') + '" data-warp="' + w.idx + '"><span>' + (un ? '⛩️' : '🔒') + '</span><span><b>' + w.name + '</b><small>' + (un ? (cur ? '현재 위치' : '눌러서 즉시 워프') : '비석에 다가가 {interact}로 해금') + '</small></span></button>';
  });
  warpListEl.innerHTML = fmtKeys(html);
  warpListEl.querySelectorAll('.warpBtn').forEach(function (el) {
    el.addEventListener('click', function () {
      const i = +el.getAttribute('data-warp');
      if (progress.warps[WARPS[i].id]) warpTo(i);
      else { sfx('deny'); showToastWarpLocked(WARPS[i]); }
    });
  });
}
function showToastWarpLocked(w) {
  const b = warpListEl; if (!b) return;
  const d = document.createElement('div'); d.textContent = fmtKeys(w.name + ' 비석에 다가가 {interact}(또는 안내 버튼)로 해금하세요');
  d.style.cssText = 'grid-column:1/-1;font-size:12px;color:#ffe9a8;text-align:center;padding:4px;';
  const old = b.querySelector('.warpHintMsg'); if (old) old.remove();
  d.className = 'warpHintMsg'; b.appendChild(d);
}
function warpTo(idx) {
  const w = WARPS[idx]; if (!w || !progress.warps[w.id]) return;
  spawnFxRing(new THREE.Vector3(P.pos.x, P.pos.y, P.pos.z), { color: 0xffe08a, r0: 0.4, r1: 3.6, dur: 0.4, yOff: 0.1 });
  spawnBurst(new THREE.Vector3(P.pos.x, P.pos.y + 1.1, P.pos.z), 0xffe08a, 22, 6, { grav: 0, size: 1.4 });
  const gy = Math.max(floorAt(w.x + 1.9, w.z + 1.9, 999), -1.42);
  P.pos.set(w.x + 1.9, gy, w.z + 1.9); P.vel.set(0, 0, 0); P.vy = 0; P.grounded = true; P.gliding = false; P.airTime = 0;
  { _collFromX = w.x + 1.9; _collFromZ = w.z + 1.9; resolveColliders(P.pos, P.radius); if (colliderPenetration(P.pos, P.radius) > COLL_EPS) ejectFromColliders(P.pos, P.radius); }
  P.state = 'move'; P.stateT = 0; P.invuln = Math.max(P.invuln, 1.0);
  updateCamBasis(); camera.position.set(P.pos.x + camOffRot.x, P.pos.y + camOffRot.y, P.pos.z + camOffRot.z);
  camLook.set(P.pos.x, P.pos.y + 1.15, P.pos.z);
  closeMapModal();
  sfx('warp');
  spawnBurst(new THREE.Vector3(P.pos.x, P.pos.y + 1.1, P.pos.z), 0x8fe8ff, 24, 6, { grav: 0, size: 1.4 });
  spawnFxRing(new THREE.Vector3(P.pos.x, P.pos.y, P.pos.z), { color: 0x8fe8ff, r0: 0.4, r1: 4.2, dur: 0.5, yOff: 0.12 });
  showBanner(w.name, '워프 완료', 1.6);
  if (typeof updateWorldCullNow === 'function') updateWorldCullNow();
}
function flashBar(el) {
  el.classList.remove('deny'); void el.offsetWidth; el.classList.add('deny');
  setTimeout(function () { el.classList.remove('deny'); }, 340);
}
let hurtFlashTimer = null;
function flashHurt() {
  hurtFlashEl.classList.add('on');
  if (hurtFlashTimer) clearTimeout(hurtFlashTimer);
  hurtFlashTimer = setTimeout(function () { hurtFlashEl.classList.remove('on'); }, 120);
}
let parryFlashTimer = null;
function flashParry() {
  if (!parryFlashEl) return;
  parryFlashEl.classList.add('on');
  if (parryFlashTimer) clearTimeout(parryFlashTimer);
  parryFlashTimer = setTimeout(function () { parryFlashEl.classList.remove('on'); }, 150);
}
let healFlashTimer = null;
function flashHeal() {
  if (!healFlashEl) return;
  healFlashEl.classList.add('on');
  if (healFlashTimer) clearTimeout(healFlashTimer);
  healFlashTimer = setTimeout(function () { healFlashEl.classList.remove('on'); }, 180);
}
function updateParryHUD(pop) {
  if (!parryBadgeEl) return;
  if (stats.parries <= 0 && !(stats.clashes > 0)) { parryBadgeEl.classList.remove('show'); return; }
  parryBadgeEl.classList.add('show');
  parryCountEl.textContent = '방어 ×' + stats.parries + (stats.clashes > 0 ? ' · 클래시 ×' + stats.clashes : '');
  parryStreakEl.textContent = stats.counters > 0 ? '반격 ' + stats.counters : '';
  parryBadgeEl.classList.toggle('streak', stats.clashes > 0);
  if (pop) { parryBadgeEl.classList.remove('pop'); void parryBadgeEl.offsetWidth; parryBadgeEl.classList.add('pop'); }
}
const popupVec = new THREE.Vector3();
function popup(text, worldPos, cls) {
  camera.updateMatrixWorld();
  popupVec.copy(worldPos).project(camera);
  const sx = (popupVec.x * 0.5 + 0.5) * window.innerWidth;
  const sy = (-popupVec.y * 0.5 + 0.5) * window.innerHeight;
  const d = document.createElement('div');
  d.className = 'dmg' + (cls ? ' ' + cls : '');
  d.textContent = text;
  d.style.left = sx.toFixed(1) + 'px'; d.style.top = sy.toFixed(1) + 'px';
  popupsEl.appendChild(d);
  setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 820);
  while (popupsEl.childNodes.length > 26) popupsEl.removeChild(popupsEl.firstChild);
}
let bannerTimer = null;
function showBanner(title, sub, dur) {
  title = fmtKeys(title || ''); sub = fmtKeys(sub || '');
  bannerTitleEl.textContent = title;
  bannerSubEl.textContent = sub;
  bannerSubEl.classList.toggle('lore', (sub || '').length > 26);
  bannerEl.classList.add('show');
  if (bannerTimer) clearTimeout(bannerTimer);
  bannerTimer = setTimeout(function () { bannerEl.classList.remove('show'); }, (dur || 2.2) * 1000);
}

const ZONES = {
  altar: { name: '별빛 제단', sub: 'Altar of Starlight' },
  ruins: { name: '잊혀진 유적', sub: 'Forgotten Ruins' },
  ravine: { name: '수정 협곡', sub: 'Crystal Ravine' },
  citadel: { name: '등대 성채', sub: 'Lighthouse Citadel' },
  village: { name: '바람의 마을', sub: 'Windrest Village' },
  meadow: { name: '속삭임의 초원', sub: 'Whispering Meadow' },
  path: { name: '바람의 숲길', sub: 'Windy Path' },
  frost: { name: '서리봉 설산 유적', sub: 'Frostpeak Snowfield Ruins' },
  volcano: { name: '잿빛 화산·흑요석 협곡', sub: 'Ashfall Volcano · Obsidian Canyon' },
  sky: { name: '천공의 고원', sub: 'Skyborne Highlands' },
  skyTemple: { name: '천공의 부유 신전', sub: 'Skyborne Floating Temple' },
  coral: { name: '심연 산호 해구', sub: 'Abyssal Coral Trench' },
  desert: { name: '황금 사막·피라미드', sub: 'Golden Desert · Pyramids' },
  mushroom: { name: '형광 버섯 환상숲', sub: 'Luminescent Mushroom Forest' },
  clock: { name: '고대 시계탑 유적', sub: 'Ancient Clocktower Ruins' },
  wilds: { name: '아우렐리아 황야', sub: 'Wilds of Aurelia' }
};
function zoneAt(x, z, y) {
  if (Math.hypot(x - FROST.x, z - FROST.z) < FROST.r + 8) return 'frost';
  if (Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < VOLCANO.r + 8) return 'volcano';
  if (Math.hypot(x - SKY.x, z - SKY.z) < SKY.r + 8) return (y || 0) > 30 ? 'skyTemple' : 'sky';
  if (Math.hypot(x - CORAL.x, z - CORAL.z) < CORAL.r + 8) return 'coral';
  if (Math.hypot(x - DESERT.x, z - DESERT.z) < DESERT.r + 8) return 'desert';
  if (Math.hypot(x - MUSH.x, z - MUSH.z) < MUSH.r + 8) return 'mushroom';
  if (Math.hypot(x - CLOCK.x, z - CLOCK.z) < CLOCK.r + 8) return 'clock';
  if (Math.hypot(x - ARENA.x, z - ARENA.z) < 13.0) return 'altar';
  if (Math.hypot(x - RUINS.x, z - RUINS.z) < 11.0) return 'ruins';
  if (Math.hypot(x - RAVINE.x, z - RAVINE.z) < 16.0) return 'ravine';
  if (Math.hypot(x - CITADEL.x, z - CITADEL.z) < 17.0) return 'citadel';
  if (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < VILLAGE.r + 4) return 'village';
  const r = Math.hypot(x, z);
  if (r < ISLAND.R + 4) { if (z > VILLAGE.spawnZ - 9) return 'meadow'; return 'path'; }
  return 'wilds';
}

/* ------------------------------ minimap (local radar) + world map ------------------------------ */
const mmCanvas = $('#minimap');
const mctx = mmCanvas.getContext('2d');
const MM_RANGE = 112;          // world units from center to edge
const MM_S = 116 / MM_RANGE;   // canvas px per world unit
function w2m(x, z) { return [128 + (x - P.pos.x) * MM_S, 128 + (z - P.pos.z) * MM_S]; }

/* pre-rendered whole-world colour map (also used as minimap radar texture) */
var mapImage = null;
const MAP_RES = 288;
const mapCanvas = document.createElement('canvas'); mapCanvas.width = mapCanvas.height = MAP_RES;
const MAP_K = MAP_RES / (WORLD.half * 2);
(function buildWorldMapCanvas() {
  const ctx = mapCanvas.getContext('2d');
  const img = ctx.createImageData(MAP_RES, MAP_RES);
  const col = new THREE.Color();
  const step = (WORLD.half * 2) / MAP_RES;
  for (let j = 0; j < MAP_RES; j++) for (let i = 0; i < MAP_RES; i++) {
    const x = -WORLD.half + (i + 0.5) * step, z = -WORLD.half + (j + 0.5) * step;
    const r = Math.hypot(x, z);
    const o = (j * MAP_RES + i) * 4;
    if (r > WORLD.R + 26) {
      img.data[o] = 38; img.data[o + 1] = 104; img.data[o + 2] = 186; img.data[o + 3] = 255;
      continue;
    }
    const y = groundH(x, z);
    if (y < -0.55) {
      const d = clamp((-0.55 - y) / 5, 0, 1);
      img.data[o] = 44 + (1 - d) * 52; img.data[o + 1] = 112 + (1 - d) * 62; img.data[o + 2] = 190 + (1 - d) * 46;
    } else {
      terrainColor(x, z, y, col);
      const sh = clamp(0.88 + y * 0.018, 0.74, 1.22);
      img.data[o] = clamp(col.r * 255 * sh, 0, 255);
      img.data[o + 1] = clamp(col.g * 255 * sh, 0, 255);
      img.data[o + 2] = clamp(col.b * 255 * sh, 0, 255);
    }
    img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  /* keep the offscreen map alive in Chromium & decode a stable Image copy */
  mapCanvas.style.cssText = 'position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0;pointer-events:none';
  document.body.appendChild(mapCanvas);
  try { mapImage = new Image(); mapImage.src = mapCanvas.toDataURL('image/png'); } catch (e) {}
})();
function mapSource() { return (mapImage && mapImage.complete && mapImage.naturalWidth > 0) ? mapImage : mapCanvas; }

/* ============================================================
   v7: Cartography — Hollow-Knight style fog of war.
   The map is charted only by walking: a ~42u sight radius inks the parchment in real time.
   Uncharted land stays dark parchment; markers (bosses, springs, seals...) only appear once charted.
   ============================================================ */
const FOG_RES = 144;
const FOG_CELL = (WORLD.half * 2) / FOG_RES;       /* ≈ 7.92u per cell */
const FOG_SAVE_KEY = 'aurelia_v6_explored';
const fogMap = new Uint8Array(FOG_RES * FOG_RES);  /* 0 = uncharted … 255 = fully charted */
let fogCanvasDirty = true, fogDirtySave = false, fogTickT = 0, fogSaveT = 0, fogPctCache = 0, fogPctT = 0;
const fogCanvas = document.createElement('canvas'); fogCanvas.width = fogCanvas.height = FOG_RES;
const fogCtx = fogCanvas.getContext('2d');
const fogImg = fogCtx.createImageData(FOG_RES, FOG_RES);
function fogCellIndex(x, z) {
  const i = Math.max(0, Math.min(FOG_RES - 1, Math.floor((x + WORLD.half) / FOG_CELL)));
  const j = Math.max(0, Math.min(FOG_RES - 1, Math.floor((z + WORLD.half) / FOG_CELL)));
  return j * FOG_RES + i;
}
function fogAt(x, z) { return fogMap[fogCellIndex(x, z)]; }
function isCharted(x, z, thr) { return fogMap[fogCellIndex(x, z)] >= (thr === undefined ? 95 : thr); }
function revealFog(x, z, radius, step) {
  const R = radius === undefined ? 42 : radius, st = step === undefined ? 1 : step;
  const i0 = Math.max(0, Math.floor((x - R + WORLD.half) / FOG_CELL)), i1 = Math.min(FOG_RES - 1, Math.floor((x + R + WORLD.half) / FOG_CELL));
  const j0 = Math.max(0, Math.floor((z - R + WORLD.half) / FOG_CELL)), j1 = Math.min(FOG_RES - 1, Math.floor((z + R + WORLD.half) / FOG_CELL));
  let changed = false;
  const inner = R - 7;
  for (let j = j0; j <= j1; j++) {
    const cz = -WORLD.half + (j + 0.5) * FOG_CELL;
    for (let i = i0; i <= i1; i++) {
      const cx = -WORLD.half + (i + 0.5) * FOG_CELL;
      const d = Math.hypot(cx - x, cz - z);
      if (d > R) continue;
      const target = d <= inner ? 255 : Math.round(255 * (1 - (d - inner) / (R - inner)));
      const idx = j * FOG_RES + i, cur = fogMap[idx];
      if (cur < target) {
        fogMap[idx] = Math.min(target, cur + Math.max(14 * st, Math.ceil((target - cur) * 0.5 * st)));
        changed = true;
      }
    }
  }
  if (changed) { fogCanvasDirty = true; fogDirtySave = true; fogPctT = 0; }
  return changed;
}
function fogResetVillage() {
  fogMap.fill(0);
  for (let k = 0; k < 4; k++) revealFog(VILLAGE.x, VILLAGE.z, 38 + 4, 99);   /* start: only Windrest is known */
  fogCanvasDirty = true; fogDirtySave = true; fogPctT = 0;
}
function fogSave() {
  if (!fogDirtySave) return;
  fogDirtySave = false;
  try {
    let bin = '';
    for (let i = 0; i < fogMap.length; i += 4096) bin += String.fromCharCode.apply(null, fogMap.subarray(i, Math.min(fogMap.length, i + 4096)));
    localStorage.setItem(FOG_SAVE_KEY, btoa(bin));
  } catch (e) {}
}
function fogLoad() {
  let ok = false;
  try {
    const raw = localStorage.getItem(FOG_SAVE_KEY);
    if (raw) { const bin = atob(raw); if (bin.length === fogMap.length) { for (let i = 0; i < fogMap.length; i++) fogMap[i] = bin.charCodeAt(i); ok = true; } }
  } catch (e) {}
  if (!ok) fogResetVillage();
  fogCanvasDirty = true;
}
function fogPercent() {
  if (state.realTime - fogPctT < 0.5 && fogPctCache > 0) return fogPctCache;
  fogPctT = state.realTime;
  let seen = 0, total = 0;
  for (let j = 0; j < FOG_RES; j++) for (let i = 0; i < FOG_RES; i++) {
    const x = -WORLD.half + (i + 0.5) * FOG_CELL, z = -WORLD.half + (j + 0.5) * FOG_CELL;
    if (Math.hypot(x, z) > WORLD.R + 2) continue;
    total++;
    if (fogMap[j * FOG_RES + i] >= 95) seen++;
  }
  fogPctCache = total ? Math.round((seen / total) * 1000) / 10 : 0;
  return fogPctCache;
}
function fogUpdateCanvas() {
  if (!fogCanvasDirty) return;
  fogCanvasDirty = false;
  const d = fogImg.data;
  for (let i = 0; i < FOG_RES * FOG_RES; i++) {
    const a = fogMap[i];
    d[i * 4] = 34; d[i * 4 + 1] = 27; d[i * 4 + 2] = 21;
    d[i * 4 + 3] = Math.round(255 * Math.max(0, 1 - a / 170));   /* charted → transparent, uncharted → dark parchment */
  }
  fogCtx.putImageData(fogImg, 0, 0);
}
function drawFogRegion(c, wx0, wz0, spanW, dx, dy, dw, dh) {
  fogUpdateCanvas();
  const sx0 = (wx0 + WORLD.half) / FOG_CELL, sy0 = (wz0 + WORLD.half) / FOG_CELL, sw = spanW / FOG_CELL;
  const cx0 = Math.max(0, sx0), cy0 = Math.max(0, sy0), cx1 = Math.min(FOG_RES, sx0 + sw), cy1 = Math.min(FOG_RES, sy0 + sw);
  if (cx1 <= cx0 || cy1 <= cy0) return;
  const kx = dw / sw, ky = dh / (spanW / FOG_CELL);
  c.drawImage(fogCanvas, cx0, cy0, cx1 - cx0, cy1 - cy0, dx + (cx0 - sx0) * kx, dy + (cy0 - sy0) * ky, (cx1 - cx0) * kx, (cy1 - cy0) * ky);
}
fogLoad();

function drawMinimap() {
  const c = mctx;
  c.clearRect(0, 0, 256, 256);
  c.save();
  c.beginPath(); c.arc(128, 128, 124, 0, TAU); c.clip();
  const srcW = MM_RANGE * 2 * MAP_K;
  const sx = (P.pos.x - MM_RANGE + WORLD.half) * MAP_K, sz = (P.pos.z - MM_RANGE + WORLD.half) * MAP_K;
  c.fillStyle = '#2e7fc4'; c.fillRect(0, 0, 256, 256);
  c.imageSmoothingEnabled = true;
  c.drawImage(mapSource(), sx, sz, srcW, srcW, 0, 0, 256, 256);
  c.fillStyle = 'rgba(8,18,44,.14)'; c.fillRect(0, 0, 256, 256);
  /* v7: uncharted land stays covered in dark parchment on the radar too */
  drawFogRegion(c, P.pos.x - MM_RANGE, P.pos.z - MM_RANGE, MM_RANGE * 2, 0, 0, 256, 256);
  function inRange(p) { return p[0] > -16 && p[0] < 272 && p[1] > -16 && p[1] < 272; }
  /* springs */
  for (let i = 0; i < springs.length; i++) {
    if (!isCharted(springs[i].x, springs[i].z, 95)) continue;
    const sp = w2m(springs[i].x, springs[i].z); if (!inRange(sp)) continue;
    c.beginPath(); c.arc(sp[0], sp[1], 4.2, 0, TAU); c.fillStyle = springs[i].cd > 0 ? 'rgba(120,200,150,.55)' : '#5ff0a4'; c.fill();
    c.strokeStyle = 'rgba(20,70,40,.8)'; c.lineWidth = 1.4; c.stroke();
  }
  /* warp stones */
  for (let i = 0; i < WARPS.length; i++) {
    const w = WARPS[i]; if (!isCharted(w.x, w.z, 95)) continue; const p = w2m(w.x, w.z); if (!inRange(p)) continue;
    const un = !!progress.warps[w.id];
    c.beginPath(); c.moveTo(p[0], p[1] - 9); c.lineTo(p[0] + 7, p[1]); c.lineTo(p[0], p[1] + 9); c.lineTo(p[0] - 7, p[1]); c.closePath();
    c.fillStyle = un ? '#ffd86b' : 'rgba(150,165,190,.8)'; c.fill(); c.strokeStyle = 'rgba(30,24,4,.9)'; c.lineWidth = 2; c.stroke();
  }
  /* steles */
  for (let i = 0; i < STELES.length; i++) {
    const s = STELES[i]; if (!isCharted(s.x, s.z, 95)) continue; const p = w2m(s.x, s.z); if (!inRange(p)) continue;
    c.fillStyle = progress.steles[s.id] ? 'rgba(255,224,138,.75)' : '#bfe4ff';
    c.beginPath(); c.arc(p[0], p[1], 3.2, 0, TAU); c.fill();
  }
  /* updrafts */
  for (let i = 0; i < UPDRAFTS.length; i++) {
    const u = UPDRAFTS[i]; if (!isCharted(u.x, u.z, 95)) continue; const p = w2m(u.x, u.z); if (!inRange(p)) continue;
    c.strokeStyle = 'rgba(180,240,255,.9)'; c.lineWidth = 2; c.beginPath(); c.arc(p[0], p[1], 5, 0.3, Math.PI * 1.6); c.stroke();
  }
  /* bosses */
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i]; if (e.kind !== 'boss') continue;
    if (!isCharted(e.home.x, e.home.z, 95)) continue;
    const p = w2m(e.home.x, e.home.z); if (!inRange(p)) continue;
    const dead = !!progress.bosses[e.cfg.key];
    c.beginPath(); c.arc(p[0], p[1], 8.5, 0, TAU); c.fillStyle = dead ? 'rgba(90,100,120,.85)' : 'rgba(70,10,46,.9)'; c.fill();
    c.strokeStyle = dead ? 'rgba(190,200,220,.9)' : '#ff6fd8'; c.lineWidth = 2; c.stroke();
    c.fillStyle = dead ? '#c9d2e4' : '#ffe4ff'; c.font = 'bold 10px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(dead ? '✕' : '!', p[0], p[1] + 0.5);
  }
  /* v6: 안전 지대(바람의 마을) & 봉인 결계 🔒 / 열린 관문 */
  {
    const vp = w2m(VILLAGE.x, VILLAGE.z), vr = VILLAGE.r * MM_S;
    c.beginPath(); c.arc(vp[0], vp[1], vr, 0, TAU); c.fillStyle = 'rgba(120,255,190,.10)'; c.fill();
    c.setLineDash([5, 5]); c.strokeStyle = 'rgba(150,255,200,.7)'; c.lineWidth = 2; c.stroke(); c.setLineDash([]);
    const bdefs = [[FROST, 1], [CORAL, 1], [VOLCANO, 2], [DESERT, 2], [MUSH, 2], [SKY, 3], [CLOCK, 3]];
    for (let i = 0; i < bdefs.length; i++) {
      if (progress.sealTier >= bdefs[i][1]) continue;
      if (!isCharted(bdefs[i][0].x, bdefs[i][0].z, 60)) continue;
      const bp = w2m(bdefs[i][0].x, bdefs[i][0].z), br = bdefs[i][0].r * MM_S;
      if (bp[0] + br < 0 || bp[0] - br > 256 || bp[1] + br < 0 || bp[1] - br > 256) continue;
      c.beginPath(); c.arc(bp[0], bp[1], br, 0, TAU); c.fillStyle = 'rgba(8,10,30,.36)'; c.fill();
    }
    for (let i = 0; i < SEALS.length; i++) {
      const sl = SEALS[i]; if (!isCharted(sl.def.x, sl.def.z, 95)) continue;
      const sp = w2m(sl.def.x, sl.def.z); if (!inRange(sp)) continue;
      if (progress.sealTier < sl.def.tier) drawLockGlyph(c, sp[0], sp[1], 8.5, '#ffe0d8', '#c8322c');
      else { c.beginPath(); c.arc(sp[0], sp[1], 5, 0, TAU); c.fillStyle = 'rgba(140,255,190,.92)'; c.fill(); c.strokeStyle = 'rgba(10,50,30,.9)'; c.lineWidth = 1.5; c.stroke(); }
    }
  }
  /* pickups */
  c.fillStyle = '#ffe066';
  for (let i = 0; i < pickups.length; i++) { const p = w2m(pickups[i].pos.x, pickups[i].pos.z); if (inRange(p)) { c.beginPath(); c.arc(p[0], p[1], 2.2, 0, TAU); c.fill(); } }
  /* enemies */
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i]; if (!e.alive || e.kind === 'boss') continue;
    if (!isCharted(e.pos.x, e.pos.z, 60)) continue;
    const p = w2m(e.pos.x, e.pos.z); if (!inRange(p)) continue;
    if (e.kind === 'slime') { c.fillStyle = '#ff7043'; c.beginPath(); c.arc(p[0], p[1], 3.0, 0, TAU); c.fill(); }
    else if (e.kind === 'wolf') { c.fillStyle = '#bfe8ff'; c.beginPath(); c.moveTo(p[0], p[1] - 4); c.lineTo(p[0] + 3.4, p[1] + 2.4); c.lineTo(p[0] - 3.4, p[1] + 2.4); c.closePath(); c.fill(); }
    else if (e.kind === 'guardian') {
      const gv = { frost: '#8fe0ff', sky: '#ffe08a', lava: '#ff8a4c', flame: '#ffb74d', deep: '#4fe8d8', fishman: '#6fb8ff', mummy: '#e8cf9a', scarab: '#ffd05a', spore: '#c59bff', mushgolem: '#8fd88a', gear: '#e0b05a', clockknight: '#ffd27a' };
      c.fillStyle = e.named ? '#ff3b8a' : e.elite ? '#ff3b3b' : (gv[e.variant] || '#ffb74d'); c.fillRect(p[0] - 3.4, p[1] - 3.4, 6.8, 6.8);
    }
  }
  /* player arrow */
  c.save(); c.translate(128, 128); c.rotate(Math.PI - P.yaw);
  c.beginPath(); c.moveTo(0, -9.5); c.lineTo(6, 7); c.lineTo(0, 3.4); c.lineTo(-6, 7); c.closePath();
  c.fillStyle = '#ffffff'; c.fill(); c.strokeStyle = 'rgba(20,40,90,.9)'; c.lineWidth = 2.2; c.stroke();
  c.restore();
  c.restore();
  /* outer ring + N */
  c.beginPath(); c.arc(128, 128, 122, 0, TAU); c.strokeStyle = 'rgba(20,44,84,.55)'; c.lineWidth = 5; c.stroke();
  c.beginPath(); c.arc(128, 16, 12, 0, TAU); c.fillStyle = 'rgba(14,28,54,.85)'; c.fill();
  c.fillStyle = '#fff'; c.font = 'bold 15px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('N', 128, 17);
  /* M hint */
  c.beginPath(); c.arc(128, 240, 11, 0, TAU); c.fillStyle = 'rgba(14,28,54,.8)'; c.fill();
  c.fillStyle = '#ffe27a'; c.font = 'bold 12px sans-serif'; c.fillText('M', 128, 241);
}

function drawWorldMap() {
  const cv = worldMapCanvas; if (!cv) return;
  const c = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  const k = W / (WORLD.half * 2);
  function w2w(x, z) { return [(x + WORLD.half) * k, (z + WORLD.half) * k]; }
  c.clearRect(0, 0, W, H);
  c.fillStyle = '#1e5fa8'; c.fillRect(0, 0, W, H);
  c.imageSmoothingEnabled = true;
  c.drawImage(mapSource(), 0, 0, W, H);
  /* subtle rings */
  c.strokeStyle = 'rgba(255,255,255,.08)'; c.lineWidth = 1.5;
  for (let r = 100; r < 500; r += 100) { c.beginPath(); c.arc(W / 2, H / 2, r * k, 0, TAU); c.stroke(); }
  /* biome boundary rings */
  c.setLineDash([9, 8]); c.lineWidth = 2.5;
  [[FROST, 'rgba(180,232,255,.85)'], [VOLCANO, 'rgba(255,176,128,.85)'], [SKY, 'rgba(255,233,168,.85)'],
   [CORAL, 'rgba(120,255,224,.85)'], [DESERT, 'rgba(255,220,140,.9)'], [MUSH, 'rgba(200,160,255,.85)'], [CLOCK, 'rgba(255,190,110,.85)']].forEach(function (it) {
    const p = w2w(it[0].x, it[0].z); c.strokeStyle = it[1]; c.beginPath(); c.arc(p[0], p[1], it[0].r * k, 0, TAU); c.stroke();
  });
  c.setLineDash([]);
  /* causeway lines */
  c.strokeStyle = 'rgba(240,224,170,.55)'; c.lineWidth = 2.5; c.setLineDash([4, 6]);
  CORRIDORS.forEach(function (poly) { c.beginPath(); poly.forEach(function (pt, i) { const p = w2w(pt[0], pt[1]); if (i === 0) c.moveTo(p[0], p[1]); else c.lineTo(p[0], p[1]); }); c.stroke(); });
  c.setLineDash([]);
  function label(text, x, z, size, col, dy) {
    const p = w2w(x, z); const py = p[1] + (dy || 0);
    c.font = '800 ' + size + 'px Pretendard, "Noto Sans CJK KR", "Apple SD Gothic Neo", sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = Math.max(3, size * 0.22); c.strokeStyle = 'rgba(6,14,32,.9)'; c.lineJoin = 'round';
    c.strokeText(text, p[0], py); c.fillStyle = col || '#fff'; c.fillText(text, p[0], py);
  }
  label('서리봉 설산 유적', FROST.x, FROST.z - FROST.r - 18, 21, '#e6f4ff');
  label('잿빛 화산 · 흑요석 협곡', VOLCANO.x - 20, VOLCANO.z - VOLCANO.r - 18, 20, '#ffd6b0');
  label('천공의 부유 신전', SKY.x + 26, SKY.z - SKY.r - 18, 21, '#fff2c0');
  label('심연 산호 해구', CORAL.x, CORAL.z - CORAL.r - 16, 20, '#c8fff2');
  label('황금 사막 · 피라미드', DESERT.x, DESERT.z - DESERT.r - 16, 20, '#ffe9b0');
  label('형광 버섯 환상숲', MUSH.x + 20, MUSH.z - MUSH.r - 12, 20, '#e6d4ff');
  label('고대 시계탑 유적', CLOCK.x - 20, CLOCK.z - CLOCK.r - 12, 20, '#ffe0b8');
  label('바람의 섬', 0, 66, 20, '#ffffff');
  label('수정 협곡', RAVINE.x - 14, RAVINE.z + 24, 13, '#e0d4ff');
  label('등대 성채', CITADEL.x + 16, CITADEL.z + 24, 13, '#ffe9b8');
  label('별빛 제단', ARENA.x, ARENA.z - 26, 12, '#e8ccff');
  /* v7: fog of war — everything above is ink drawn so far; uncharted land covered by dark parchment */
  c.save(); c.globalAlpha = 1; drawFogRegion(c, -WORLD.half, -WORLD.half, WORLD.half * 2, 0, 0, W, H); c.restore();
  /* springs */
  springs.forEach(function (s) { if (!isCharted(s.x, s.z, 95)) return; const p = w2w(s.x, s.z); c.beginPath(); c.arc(p[0], p[1], 4.4, 0, TAU); c.fillStyle = s.cd > 0 ? 'rgba(110,200,150,.55)' : '#5ff0a4'; c.fill(); c.strokeStyle = 'rgba(10,50,30,.9)'; c.lineWidth = 1.6; c.stroke(); });
  /* steles */
  STELES.forEach(function (s) { if (!isCharted(s.x, s.z, 95)) return; const p = w2w(s.x, s.z); c.fillStyle = progress.steles[s.id] ? '#ffe08a' : '#bfe4ff'; c.beginPath(); c.moveTo(p[0], p[1] - 6); c.lineTo(p[0] + 5, p[1]); c.lineTo(p[0], p[1] + 6); c.lineTo(p[0] - 5, p[1]); c.closePath(); c.fill(); c.strokeStyle = 'rgba(10,24,50,.9)'; c.lineWidth = 1.4; c.stroke(); });
  /* updrafts */
  UPDRAFTS.forEach(function (u) { if (!isCharted(u.x, u.z, 95)) return; const p = w2w(u.x, u.z); c.strokeStyle = 'rgba(180,240,255,.95)'; c.lineWidth = 2.4; c.beginPath(); c.arc(p[0], p[1], 6, 0.3, Math.PI * 1.65); c.stroke(); });
  /* warps */
  WARPS.forEach(function (w) {
    if (!isCharted(w.x, w.z, 95)) return;
    const p = w2w(w.x, w.z); const un = !!progress.warps[w.id];
    c.save(); c.translate(p[0], p[1]);
    if (un) { c.shadowColor = 'rgba(255,214,90,.95)'; c.shadowBlur = 12; }
    c.fillStyle = un ? '#ffd86b' : 'rgba(150,165,190,.85)'; c.strokeStyle = un ? '#4a3000' : 'rgba(20,30,50,.95)'; c.lineWidth = 2.2;
    c.beginPath(); c.moveTo(0, -10); c.lineTo(7.5, -4); c.lineTo(7.5, 5); c.lineTo(-7.5, 5); c.lineTo(-7.5, -4); c.closePath(); c.fill(); c.stroke();
    c.restore();
  });
  /* bosses */
  enemies.forEach(function (e) {
    if (e.kind !== 'boss') return;
    if (!isCharted(e.home.x, e.home.z, 95)) return;
    const p = w2w(e.home.x, e.home.z); const dead = !!progress.bosses[e.cfg.key];
    c.save(); c.translate(p[0], p[1]);
    c.beginPath(); c.arc(0, 0, 12, 0, TAU);
    c.fillStyle = dead ? 'rgba(90,100,120,.85)' : 'rgba(56,10,40,.92)'; c.fill();
    c.strokeStyle = dead ? 'rgba(180,190,210,.9)' : '#ff6fd8'; c.lineWidth = 2.4; c.stroke();
    c.fillStyle = dead ? '#c9d2e4' : '#ffe4ff'; c.font = '800 13px Pretendard, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(dead ? '✕' : '!', 0, 0.5);
    c.restore();
  });
  /* v6: 봉인 결계(🔒) · 열린 관문(●) · 다음 목표 · 안전 지대 */
  {
    const bmap = [[FROST, 1], [CORAL, 1], [VOLCANO, 2], [DESERT, 2], [MUSH, 2], [SKY, 3], [CLOCK, 3]];
    bmap.forEach(function (it) {
      const b = it[0], need = it[1];
      if (!isCharted(b.x, b.z, 55)) return;
      const p = w2w(b.x, b.z), rr = b.r * k;
      if (progress.sealTier < need) {
        c.beginPath(); c.arc(p[0], p[1], rr, 0, TAU); c.fillStyle = 'rgba(6,8,24,.44)'; c.fill();
        c.setLineDash([7, 7]); c.strokeStyle = 'rgba(255,150,130,.7)'; c.lineWidth = 2.4; c.stroke(); c.setLineDash([]);
      } else {
        c.beginPath(); c.arc(p[0], p[1], rr, 0, TAU); c.strokeStyle = 'rgba(160,255,200,.6)'; c.lineWidth = 2.6; c.stroke();
      }
    });
    SEALS.forEach(function (sl) {
      if (!isCharted(sl.def.x, sl.def.z, 95)) return;
      const p = w2w(sl.def.x, sl.def.z), locked = progress.sealTier < sl.def.tier;
      if (locked) drawLockGlyph(c, p[0], p[1], 12, '#ffe0d8', '#c8322c');
      else { c.beginPath(); c.arc(p[0], p[1], 7.5, 0, TAU); c.fillStyle = 'rgba(140,255,190,.95)'; c.fill(); c.strokeStyle = 'rgba(10,50,30,.95)'; c.lineWidth = 2.2; c.stroke(); }
    });
    const pulse = 0.55 + 0.45 * Math.sin(state.realTime * 4);
    const targets = progress.sealTier === 0 ? [[CITADEL.x, CITADEL.z, 20]]
      : progress.sealTier === 1 ? [[FROST.x, FROST.z, FROST.r], [CORAL.x, CORAL.z, CORAL.r]]
      : progress.sealTier === 2 ? [[DESERT.x, DESERT.z, DESERT.r], [MUSH.x, MUSH.z, MUSH.r], [VOLCANO.x, VOLCANO.z, VOLCANO.r]]
      : [[SKY.x, SKY.z, SKY.r], [CLOCK.x, CLOCK.z, CLOCK.r]];
    targets.forEach(function (t) {
      if (!isCharted(t[0], t[1], 80)) return;
      const p = w2w(t[0], t[1]);
      c.beginPath(); c.arc(p[0], p[1], t[2] * k + 7 + pulse * 5, 0, TAU);
      c.setLineDash([11, 8]); c.strokeStyle = 'rgba(255,226,122,' + (0.55 + pulse * 0.4) + ')'; c.lineWidth = 4; c.stroke(); c.setLineDash([]);
    });
    const vp = w2w(VILLAGE.x, VILLAGE.z);
    c.beginPath(); c.arc(vp[0], vp[1], VILLAGE.r * k, 0, TAU); c.fillStyle = 'rgba(120,255,190,.14)'; c.fill(); c.strokeStyle = 'rgba(150,255,200,.8)'; c.lineWidth = 2.4; c.stroke();
    /* v7: 탐험률 % (지도 제작 진행도) */
    {
      const pc = fogPercent();
      const tx = W - 18, ty = 18;
      c.font = '800 20px Pretendard, "Noto Sans CJK KR", sans-serif'; c.textAlign = 'right'; c.textBaseline = 'top';
      c.lineWidth = 6; c.strokeStyle = 'rgba(6,14,32,.94)'; c.lineJoin = 'round';
      const sTxt = '탐험률 ' + pc.toFixed(1) + '%';
      c.strokeText(sTxt, tx, ty); c.fillStyle = '#ffe9a8'; c.fillText(sTxt, tx, ty);
      c.font = '700 13px Pretendard, sans-serif';
      const sub = '발자취로 그려지는 지도 — 안개 너머는 아직 모른다';
      c.strokeText(sub, tx, ty + 25); c.fillStyle = '#cfe6ff'; c.fillText(sub, tx, ty + 25);
      /* mini tape */
      const tw = 150, th = 8, tx0 = tx - tw, ty0 = ty + 48;
      c.fillStyle = 'rgba(6,14,32,.7)'; c.fillRect(tx0 - 2, ty0 - 2, tw + 4, th + 4);
      c.fillStyle = '#ffd86b'; c.fillRect(tx0, ty0, Math.round(tw * Math.min(1, pc / 100)), th);
    }
    /* 상단 다음 목표 문구 */
    const gt = goalText();
    c.font = '800 20px Pretendard, "Noto Sans CJK KR", sans-serif'; c.textAlign = 'left'; c.textBaseline = 'top';
    c.lineWidth = 6; c.strokeStyle = 'rgba(6,14,32,.94)'; c.strokeText(gt, 16, 14); c.fillStyle = '#ffe9a8'; c.fillText(gt, 16, 14);
    /* 범례 */
    c.font = '700 14px Pretendard, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'bottom';
    c.lineWidth = 4; c.strokeStyle = 'rgba(6,14,32,.94)';
    const lx = 18, ly = H - 16;
    drawLockGlyph(c, lx, ly - 5, 8, '#ffe0d8', '#c8322c');
    c.strokeText('잠긴 결계', lx + 14, ly); c.fillStyle = '#ffe6dc'; c.fillText('잠긴 결계', lx + 14, ly);
    c.beginPath(); c.arc(lx + 102, ly - 5, 5, 0, TAU); c.fillStyle = 'rgba(140,255,190,.95)'; c.fill();
    c.strokeText('열린 관문', lx + 112, ly); c.fillStyle = '#dcffe9'; c.fillText('열린 관문', lx + 112, ly);
    c.strokeText('◌ 다음 목표  ▢ 안전 지대(바람의 마을)', lx + 200, ly); c.fillStyle = '#ffe9a8'; c.fillText('◌ 다음 목표  ▢ 안전 지대(바람의 마을)', lx + 200, ly);
  }
  /* player arrow */
  const pp = w2w(P.pos.x, P.pos.z);
  c.save(); c.translate(pp[0], pp[1]); c.rotate(Math.PI - P.yaw);
  c.beginPath(); c.moveTo(0, -13); c.lineTo(8.5, 9.5); c.lineTo(0, 4.5); c.lineTo(-8.5, 9.5); c.closePath();
  c.fillStyle = '#ffffff'; c.fill(); c.strokeStyle = 'rgba(10,24,60,.95)'; c.lineWidth = 2.8; c.stroke();
  c.restore();
  /* border */
  c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 3; c.strokeRect(1.5, 1.5, W - 3, H - 3);
}

/* ------------------------------ input ------------------------------ */
const keys = {};

/* ============================================================
   v10: 조작 프리셋 2종 — 할로우 나이트 식(기본값) / 표준 (WASD)
   · localStorage 'aurelia_key_preset' 에 저장
   · 타이틀 화면 버튼 + 인게임 상단 ⌨️ 토글 버튼으로 언제든 전환
   · HUD 스킬 슬롯 라벨 · 하단 도움말 · 타이틀 범례 · 비석/허수아비 안내가 즉시 동기화
   ============================================================ */
const KEY_PRESET_KEY = 'aurelia_key_preset';
const KEY_PRESETS = {
  hollow: {
    id: 'hollow', name: '할로우 나이트 식', badge: '방향키',
    desc: '방향키 이동 · Z 점프/활공 · X 공격·클래시 · C 구르기·대시 · V 방어 · A 힐 · S 마법 · D 상호작용 · Q/W/E/R 스킬',
    move: { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'] },
    jump: ['KeyZ', 'Space'], attack: ['KeyX'], roll: ['KeyC'], guard: ['KeyV'],
    magic: ['KeyS'], heal: ['KeyA'], interact: ['KeyD'],
    skills: [['KeyQ', 'Digit1'], ['KeyW', 'Digit2'], ['KeyE', 'Digit3'], ['KeyR', 'Digit4']],
    skillTree: ['KeyT', 'Tab'], map: ['KeyM'], journal: ['KeyB'],
    labels: {
      move: '↑↓←→', jump: 'Z · Space', attack: 'X', guard: 'V', roll: 'C', magic: 'S', heal: 'A', interact: 'D',
      skill1: 'Q', skill2: 'W', skill3: 'E', skill4: 'R',
      skill1Long: 'Q · 1', skill2Long: 'W · 2', skill3Long: 'E · 3', skill4Long: 'R · 4',
      skills: 'Q / W / E / R (1~4)', skillTree: 'T · Tab', map: 'M', journal: 'B',
      dashDock: 'C', jumpDock: 'Z', interactKey: 'D',
      camLeft: 'I · [', camRight: 'O · ]', camReset: 'P'
    },
    hintLine: '이동 ↑↓←→ · 점프·활공 Z·Space · 공격·클래시 X · 구르기·대시 C · 방어 V · 힐 A · 마법 S · 상호작용 D · 스킬 Q·W·E·R (1~4) · 스킬트리 T·Tab · 지도 M · 일지 B · 카메라 I·O·P'
  },
  standard: {
    id: 'standard', name: '표준 (WASD)', badge: 'WASD',
    desc: 'WASD·방향키 이동 · Space 점프/활공 · J/Z 공격·클래시 · K/L/F 방어 · Shift 구르기·대시 · U 마법 · H/R 힐 · E 상호작용 · 1~4 스킬',
    move: { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'] },
    jump: ['Space'], attack: ['KeyJ', 'KeyZ'], roll: ['ShiftLeft', 'ShiftRight'], guard: ['KeyK', 'KeyL', 'KeyF'],
    magic: ['KeyU'], heal: ['KeyH', 'KeyR'], interact: ['KeyE'],
    skills: [['Digit1'], ['Digit2'], ['Digit3'], ['Digit4']],
    skillTree: ['KeyT', 'Tab'], map: ['KeyM'], journal: ['KeyB'],
    labels: {
      move: 'WASD · ↑↓←→', jump: 'Space', attack: 'J · Z', guard: 'K · L · F', roll: 'Shift', magic: 'U', heal: 'H · R', interact: 'E',
      skill1: '1', skill2: '2', skill3: '3', skill4: '4',
      skill1Long: '1', skill2Long: '2', skill3Long: '3', skill4Long: '4',
      skills: '1 / 2 / 3 / 4', skillTree: 'T · Tab', map: 'M', journal: 'B',
      dashDock: 'Shift', jumpDock: 'Space', interactKey: 'E',
      camLeft: 'I · [', camRight: 'O · ]', camReset: 'P'
    },
    hintLine: '이동 WASD·↑↓←→ · 공격·맞받아치기 J·Z · 방어 K·L·F · 점프·활공 Space · 대시·구르기 Shift · 마법 U · 힐 H·R · 상호작용 E · 스킬 1~4 · 스킬트리 T·Tab · 지도 M · 일지 B · 카메라 I·O·P'
  }
};
/* 저장된 설정이 없을 때의 기본값 = 할로우 나이트 식 (방향키 + Z/X/C/V + A/S/D + Q/W/E/R) */
function loadKeyPresetId() {
  try { const s = localStorage.getItem(KEY_PRESET_KEY); if (s === 'hollow' || s === 'standard') return s; } catch (err) {}
  return 'hollow';
}
let currentKeyPreset = loadKeyPresetId();
let keyActionMap = {};
let keyGuardCodes = [];
function keyPreset() { return KEY_PRESETS[currentKeyPreset] || KEY_PRESETS.hollow; }
function anyKeyDown(codes) { for (let i = 0; i < codes.length; i++) { if (keys[codes[i]]) return true; } return false; }
function rebuildKeyMap() {
  const p = keyPreset(), m = {};
  const bind = function (codes, action) { for (let i = 0; i < codes.length; i++) m[codes[i]] = action; };
  bind(p.jump, 'jump'); bind(p.attack, 'attack'); bind(p.roll, 'roll'); bind(p.guard, 'guard');
  bind(p.magic, 'magic'); bind(p.heal, 'heal'); bind(p.interact, 'interact');
  for (let i = 0; i < p.skills.length; i++) bind(p.skills[i], 'skill' + (i + 1));
  bind(p.skillTree, 'skillTree'); bind(p.map, 'map'); bind(p.journal, 'journal');
  keyActionMap = m; keyGuardCodes = p.guard.slice();
}
function fmtKeys(text) {
  if (!text) return text;
  const L = keyPreset().labels;
  return String(text).replace(/\{(\w+)\}/g, function (m, k) { return Object.prototype.hasOwnProperty.call(L, k) ? L[k] : m; });
}
const TITLE_LEGEND_TPL = '' +
  '<span>이동 <b>{move} / 조이스틱</b></span>' +
  '<span>공격·점공·맞받아치기 <b>{attack} / ⚔️</b></span>' +
  '<span>검으로 막기(가드) <b>{guard} / ⚔️</b></span>' +
  '<span>점프·활공 <b>{jump} (길게) / 🪶</b></span>' +
  '<span>대시·구르기 <b>{roll} / 🌀</b></span>' +
  '<span>마법 <b>{magic} / ✨</b></span>' +
  '<span>힐 <b>{heal} / 💚</b></span>' +
  '<span>상호작용 <b>{interact} / 안내 버튼</b></span>' +
  '<span style="grid-column:1/-1">액티브 스킬 <b>{skills} / 🌙 🌪️ ☄️ 🌠</b></span>' +
  '<span>스킬 트리 <b>{skillTree} / 🌟</b></span>' +
  '<span>월드맵 <b>{map} / 🗺️</b></span>' +
  '<span>탐험 일지 <b>{journal} / 📖</b></span>' +
  '<span>카메라 회전 <b>{camLeft} · {camRight} / 📷</b> · 초기화 <b>{camReset}</b></span>' +
  '<span>가상 패드 <b>🎮 버튼</b></span>' +
  '<span style="grid-column:1 / -1; justify-content:center; gap:6px; border-color:rgba(255,221,120,.55); background:rgba(255,214,90,.12);"><em style="font-style:normal; white-space:nowrap;">방어 · 클래시 진화</em><b style="white-space:nowrap;">p1 마나 회수 → p2 공중 패링 → p3 반사·충격파 → p4 분노</b><i style="font-style:normal; opacity:.85; font-size:11px; line-height:1.3;">기본은 ⚔️ 검으로 막기({guard})=공격 1회 무피해 가드 · ⚔️ 칼날 클래시({attack})=휘두르는 초반 0.1초에 정면으로 맞받아쳐 무피해 + 짧은 경직(보스는 0.12초 튕김만 · 쿨다운 0.8초) · 공격은 묵직하게 한 방씩(기본 간격 0.44초~) · 점프 중에도 공중 방어·패링 가능 · 워프 비석은 {interact}로 상호작용</i></span>' +
  '<span style="grid-column:1 / -1; justify-content:center; gap:6px; border-color:rgba(150,230,255,.5); background:rgba(120,200,255,.1);"><em style="font-style:normal; white-space:nowrap;">각성</em><b style="white-space:nowrap;">⚡ 바람의 망토 → 🕊️ 창공의 날개 → ✨ 영혼의 이중 도약</b><i style="font-style:normal; opacity:.82; font-size:11px; line-height:1.3;">바람의 마을(안전 지대)에서 준비하고, 성채 정예 → 설산/산호 수호자 → 사막·버섯·화산 보스를 정화해 봉인을 풀어요</i></span>';
function refreshKeyPresetUI() {
  const p = keyPreset(), L = p.labels;
  document.querySelectorAll('[data-kp-preset]').forEach(function (el) {
    const on = el.getAttribute('data-kp-preset') === p.id;
    el.classList.toggle('active', on);
    el.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  const legendEl = document.getElementById('titleLegend');
  if (legendEl) legendEl.innerHTML = fmtKeys(TITLE_LEGEND_TPL);
  const kh = document.getElementById('keyHints');
  if (kh) kh.textContent = p.hintLine;
  const ik = document.querySelector('#interactHint b');
  if (ik) ik.textContent = L.interactKey;
  if (dialogBtnEl) dialogBtnEl.textContent = '계속 (' + L.interactKey + ')';
  const sd = [['#sdWave .sdKey', L.skill1], ['#sdWhirl .sdKey', L.skill2], ['#sdSlam .sdKey', L.skill3], ['#sdStar .sdKey', L.skill4], ['#sdDash .sdKey', L.dashDock], ['#sdJump .sdKey', L.jumpDock]];
  sd.forEach(function (q) { const el = document.querySelector(q[0]); if (el) el.textContent = q[1]; });
  const pb = document.getElementById('presetBtn'), pl = document.getElementById('presetBtnLabel');
  if (pl) pl.textContent = p.badge;
  if (pb) { pb.title = '조작 프리셋: ' + p.name + ' (눌러서 전환)'; pb.setAttribute('aria-label', '조작 프리셋 전환 (현재: ' + p.name + ')'); }
  if (skillModal && !skillModal.classList.contains('hidden')) renderSkillTree();
  if (mapModal && !mapModal.classList.contains('hidden')) renderWarpList();
  if (journalModal && !journalModal.classList.contains('hidden')) renderJournal();
  if (dialogOpen && dialogNpc) { try { if (dialogTextEl) dialogTextEl.textContent = fmtKeys(npcDialogData(dialogNpc).text); } catch (err) {} }
  if (awakenShowing && awakeDescEl) awakeDescEl.textContent = fmtKeys(awakenShowing.desc);
}
function setKeyPreset(id, opts) {
  if (id !== 'hollow' && id !== 'standard') return false;
  const changed = id !== currentKeyPreset;
  currentKeyPreset = id;
  try { localStorage.setItem(KEY_PRESET_KEY, id); } catch (err) {}
  rebuildKeyMap();
  try { releaseGuard(); } catch (err) {}
  refreshKeyPresetUI();
  if (changed && state.started && !(opts && opts.silent)) {
    const p = keyPreset();
    showBanner('⌨️ 조작 프리셋: ' + p.name, p.desc, 2.8);
  }
  return true;
}
function toggleKeyPreset(opts) { return setKeyPreset(currentKeyPreset === 'hollow' ? 'standard' : 'hollow', opts); }
function initKeyPreset() {
  currentKeyPreset = loadKeyPresetId();
  rebuildKeyMap();
  refreshKeyPresetUI();
  document.querySelectorAll('[data-kp-preset]').forEach(function (el) {
    el.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); setKeyPreset(el.getAttribute('data-kp-preset')); });
  });
  const pb = document.getElementById('presetBtn');
  if (pb) pb.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); toggleKeyPreset(); });
}
const joy = { active: false, id: null, x: 0, y: 0, bx: 0, by: 0 };
const joyZone = $('#joyZone'), joyBase = $('#joyBase'), joyKnob = $('#joyKnob');
function moveJoy(e) {
  const dx = e.clientX - joy.bx, dy = e.clientY - joy.by;
  const R = 52, len = Math.hypot(dx, dy);
  const k = Math.min(1, len / R);
  const ang = Math.atan2(dy, dx);
  const on = len > 5 ? 1 : 0;
  joy.x = Math.cos(ang) * k * on; joy.y = -Math.sin(ang) * k * on;
  const ox = Math.cos(ang) * k * R * on, oy = Math.sin(ang) * k * R * on;
  joyKnob.style.transform = 'translate(calc(-50% + ' + ox.toFixed(1) + 'px), calc(-50% + ' + oy.toFixed(1) + 'px))';
}
joyZone.addEventListener('pointerdown', function (e) {
  if (joy.active) return;
  e.preventDefault();
  joy.active = true; joy.id = e.pointerId;
  try { joyZone.setPointerCapture(e.pointerId); } catch (err) {}
  joy.bx = e.clientX; joy.by = e.clientY;
  joyBase.style.left = joy.bx + 'px'; joyBase.style.top = joy.by + 'px';
  joyBase.classList.add('on');
  moveJoy(e);
});
joyZone.addEventListener('pointermove', function (e) { if (joy.active && e.pointerId === joy.id) { e.preventDefault(); moveJoy(e); } });
function endJoy(e) {
  if (!joy.active || e.pointerId !== joy.id) return;
  joy.active = false; joy.id = null; joy.x = 0; joy.y = 0;
  joyKnob.style.transform = 'translate(-50%,-50%)';
  joyBase.classList.remove('on');
}
joyZone.addEventListener('pointerup', endJoy);
joyZone.addEventListener('pointercancel', endJoy);
joyZone.addEventListener('lostpointercapture', endJoy);

function bindTouchBtn(el, fn) {
  el.addEventListener('pointerdown', function (e) {
    e.preventDefault(); e.stopPropagation();
    fn();
    el.classList.add('pressed');
    setTimeout(function () { el.classList.remove('pressed'); }, 130);
  });
}
function bindHoldBtn(el, onDown, onUp) {
  let held = false;
  el.addEventListener('pointerdown', function (e) {
    e.preventDefault(); e.stopPropagation();
    held = true;
    try { el.setPointerCapture(e.pointerId); } catch (err) {}
    el.classList.add('pressed', 'held');
    onDown();
  });
  function end(e) {
    if (!held) return;
    held = false;
    el.classList.remove('held');
    setTimeout(function () { el.classList.remove('pressed'); }, 110);
    onUp();
  }
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('lostpointercapture', end);
}
let touchGlideHeld = false, desktopGlideHeld = false;
bindTouchBtn($('#btnAtk'), function () { doAttack(); });
bindTouchBtn($('#btnRoll'), function () { doRoll(); });
bindTouchBtn($('#btnMagic'), function () { doMagic(); });
bindTouchBtn($('#btnHeal'), function () { doHeal(); });
bindHoldBtn($('#btnGuard'), function () { doGuard(); }, function () { releaseGuard(); });
bindTouchBtn(btnWaveEl, function () { useActiveSkill(1); });
bindTouchBtn(btnWhirlEl, function () { useActiveSkill(2); });
bindTouchBtn(btnSlamEl, function () { useActiveSkill(3); });
bindTouchBtn(btnStarEl, function () { useActiveSkill(4); });
bindTouchBtn(btnDashEl, function () { doDash(); });
bindHoldBtn(btnJumpEl, function () { doJump(); touchGlideHeld = true; }, function () { touchGlideHeld = false; });
bindHoldBtn(sdJumpEl, function () { doJump(); desktopGlideHeld = true; }, function () { desktopGlideHeld = false; });
sdWaveEl.addEventListener('click', function () { useActiveSkill(1); });
sdWhirlEl.addEventListener('click', function () { useActiveSkill(2); });
sdSlamEl.addEventListener('click', function () { useActiveSkill(3); });
sdStarEl.addEventListener('click', function () { useActiveSkill(4); });
sdDashEl.addEventListener('click', function () { doDash(); });
spBadgeEl.addEventListener('click', function () { toggleSkillModal(); });
mapBtnEl.addEventListener('click', function (e) { e.stopPropagation(); toggleMapModal(); });
(function () { const fb = document.getElementById('fairyBtn'); if (fb) fb.addEventListener('click', function (e) { e.stopPropagation(); callFairyGuide(); }); })();
skillBtnEl.addEventListener('click', function (e) { e.stopPropagation(); toggleSkillModal(); });
mapCloseEl.addEventListener('click', function () { closeMapModal(); });
skillCloseEl.addEventListener('click', function () { closeSkillModal(); });
if (journalBtnEl) journalBtnEl.addEventListener('click', function (e) { e.stopPropagation(); toggleJournalModal(); });
if (document.getElementById('exploreBadge')) document.getElementById('exploreBadge').addEventListener('click', function (e) { e.stopPropagation(); toggleJournalModal(); });
if (document.getElementById('camBtn')) document.getElementById('camBtn').addEventListener('click', function (e) { e.stopPropagation(); rotateCamera(1); });
if (journalCloseEl) journalCloseEl.addEventListener('click', function () { closeJournalModal(); });
if (journalModal) journalModal.addEventListener('pointerdown', function (e) { if (e.target === journalModal) closeJournalModal(); });
mapModal.addEventListener('pointerdown', function (e) { if (e.target === mapModal) closeMapModal(); });
skillModal.addEventListener('pointerdown', function (e) { if (e.target === skillModal) closeSkillModal(); });
mmCanvas.addEventListener('click', function () { toggleMapModal(); });
interactHintEl.addEventListener('pointerdown', function (e) { e.preventDefault(); e.stopPropagation(); interact(); });

window.addEventListener('keydown', function (e) {
  if (e.code === 'Space' || e.code === 'Tab' || e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') e.preventDefault();
  if (e.code === 'Enter' && !state.started) { startGame(); return; }
  if (e.code === 'Space' && !state.started) { startGame(); return; }
  keys[e.code] = true;
  if (e.repeat) return;
  if (!state.started) return;
  if (e.code === 'Escape') { closeMapModal(); closeSkillModal(); closeJournalModal(); return; }
  /* v10: 조작 프리셋(keyActionMap) 기반 — 할로우 나이트 식(기본): 방향키 이동 · Z 점프 · X 공격/클래시 · C 구르기/대시 · V 방어 · A 힐 · S 마법 · D 상호작용 · Q/W/E/R(및 1~4) 스킬
     표준(WASD): WASD·방향키 이동 · Space 점프 · J/Z 공격 · K/L/F 방어 · Shift 구르기/대시 · U 마법 · H/R 힐 · E 상호작용 · 1~4 스킬. UI: T/Tab·M·B 공통 */
  const act = keyActionMap[e.code];
  if (act === 'skillTree') { e.preventDefault(); toggleSkillModal(); return; }
  if (act === 'map') { toggleMapModal(); return; }
  if (act === 'journal') { toggleJournalModal(); return; }
  if (isModalOpen()) return;
  if (e.code === 'KeyG') { callFairyGuide(); return; }   /* v13: 길잡이 요정 호출 (양 프리셋 공통 여유 키 G) */
  /* v14: 카메라 수평 회전 — 양 조작 프리셋과 충돌 없는 여유 키 (I·[ 왼쪽, O·] 오른쪽, P 기본 시점) */
  if (e.code === 'KeyI' || e.code === 'BracketLeft') { rotateCamera(-1); return; }
  if (e.code === 'KeyO' || e.code === 'BracketRight') { rotateCamera(1); return; }
  if (e.code === 'KeyP') { resetCamera(); return; }
  if (act === 'attack') doAttack();
  else if (act === 'guard') doGuard();
  else if (act === 'jump') doJump();
  else if (act === 'roll') { if (!P.grounded) { if (!doDash()) doRoll(); } else doRoll(); }
  else if (act === 'magic') doMagic();
  else if (act === 'interact') { if (nearInteract) interact(); }
  else if (act === 'heal') doHeal();
  else if (act === 'skill1') useActiveSkill(1);
  else if (act === 'skill2') useActiveSkill(2);
  else if (act === 'skill3') useActiveSkill(3);
  else if (act === 'skill4') useActiveSkill(4);
});
window.addEventListener('keyup', function (e) {
  keys[e.code] = false;
  if (keyGuardCodes.indexOf(e.code) >= 0) releaseGuard();
});
window.addEventListener('blur', function () { for (const k in keys) keys[k] = false; releaseGuard(); touchGlideHeld = false; desktopGlideHeld = false; });
initKeyPreset();
document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
canvas.addEventListener('pointerdown', function (e) {
  if (isModalOpen()) return;
  if (e.pointerType === 'mouse' && e.button === 0 && state.started) doAttack();
  else if (e.pointerType === 'mouse' && e.button === 2 && state.started) { e.preventDefault(); doGuard(); }
});
window.addEventListener('pointerup', function (e) {
  if (e.pointerType === 'mouse' && e.button === 2) releaseGuard();
});

/* ------------------------------ hero ------------------------------ */
const hero = (function buildHero() {
  const skin = toonMat(0xffd8b0), tunic = toonMat(0x2fb8a0), tunicDark = toonMat(0x1f9587),
    hairM = toonMat(0x6b4226), capeM = toonMat(0xff6f59, { side: THREE.DoubleSide }),
    bootM = toonMat(0x7a4a2b), gold = toonMat(0xffcf5a), eyeM = toonMat(0x1c2334),
    bladeM = toonMat(0xeaf6ff, { emissive: 0x2c6f9e, emissiveIntensity: 0.35 }),
    gripM = toonMat(0x5a3a22), whiteM = basicMat(0xffffff);
  const root = new THREE.Group();
  const spin = new THREE.Group(); spin.position.y = 0.85; root.add(spin);
  const body = new THREE.Group(); body.position.y = -0.85; spin.add(body);
  function add(parent, geo, mat, px, py, pz) { const m = new THREE.Mesh(geo, mat); m.position.set(px || 0, py || 0, pz || 0); m.castShadow = true; parent.add(m); return m; }

  // legs
  const legGeo = new THREE.CapsuleGeometry(0.105, 0.3, 4, 10);
  const bootGeo = new THREE.SphereGeometry(0.135, 10, 8);
  const legL = new THREE.Group(); legL.position.set(-0.155, 0.68, 0); body.add(legL);
  add(legL, legGeo, tunicDark, 0, -0.2, 0);
  const bootL = add(legL, bootGeo, bootM, 0, -0.45, 0.045); bootL.scale.set(1, 0.72, 1.3);
  const legR = new THREE.Group(); legR.position.set(0.155, 0.68, 0); body.add(legR);
  add(legR, legGeo, tunicDark, 0, -0.2, 0);
  const bootR = add(legR, bootGeo, bootM, 0, -0.45, 0.045); bootR.scale.set(1, 0.72, 1.3);

  // skirt + belt + torso
  add(body, new THREE.CylinderGeometry(0.27, 0.42, 0.34, 12), tunic, 0, 0.76, 0);
  add(body, new THREE.CylinderGeometry(0.305, 0.315, 0.085, 14), gripM, 0, 0.9, 0);
  add(body, new THREE.BoxGeometry(0.12, 0.11, 0.06), gold, 0, 0.9, 0.3);
  const torso = add(body, new THREE.CapsuleGeometry(0.295, 0.32, 5, 14), tunic, 0, 1.12, 0);
  torso.scale.set(1, 1, 0.88);
  add(body, new THREE.CylinderGeometry(0.19, 0.27, 0.13, 12), capeM, 0, 1.36, 0);
  // cape
  const capePivot = new THREE.Group(); capePivot.position.set(0, 1.32, -0.17); body.add(capePivot);
  const capeGeo = new THREE.PlaneGeometry(0.84, 1.06, 4, 6);
  (function () {
    const p = capeGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const f = 1 + (0.53 - y) * 0.62;
      p.setX(i, p.getX(i) * f);
      p.setZ(i, Math.sin(y * 4.2) * 0.06 + (0.53 - y) * 0.07);
    }
    capeGeo.translate(0, -0.53, 0);
    capeGeo.computeVertexNormals();
  })();
  const cape = new THREE.Mesh(capeGeo, capeM); cape.castShadow = true; capePivot.add(cape);

  // head
  const head = new THREE.Group(); head.position.set(0, 1.5, 0); body.add(head);
  add(head, new THREE.SphereGeometry(0.3, 18, 14), skin, 0, 0, 0);
  const hair = add(head, new THREE.SphereGeometry(0.315, 16, 12), hairM, 0, 0.085, -0.055); hair.scale.set(1.03, 0.92, 1.02);
  const bangGeo = new THREE.ConeGeometry(0.1, 0.26, 6);
  const bangs = [[-0.16, 0.15, 0.23, 0.5], [0.02, 0.19, 0.25, 0.0], [0.18, 0.14, 0.22, -0.5]];
  bangs.forEach(function (b) { const m = add(head, bangGeo, hairM, b[0], b[1], b[2]); m.rotation.x = Math.PI - 0.28; m.rotation.z = b[3]; });
  const sideGeo = new THREE.BoxGeometry(0.09, 0.26, 0.14);
  add(head, sideGeo, hairM, -0.27, -0.02, 0.05); add(head, sideGeo, hairM, 0.27, -0.02, 0.05);
  const earGeo = new THREE.ConeGeometry(0.075, 0.24, 6);
  const earL = add(head, earGeo, skin, -0.34, 0.0, -0.02); earL.rotation.z = Math.PI / 2 + 0.35;
  const earR = add(head, earGeo, skin, 0.34, 0.0, -0.02); earR.rotation.z = -(Math.PI / 2 + 0.35);
  const eyeGeo = new THREE.SphereGeometry(0.048, 10, 8);
  const eyeL = add(head, eyeGeo, eyeM, -0.115, 0.0, 0.262); eyeL.castShadow = false; eyeL.scale.set(0.85, 1.25, 0.6);
  const eyeR = add(head, eyeGeo, eyeM, 0.115, 0.0, 0.262); eyeR.castShadow = false; eyeR.scale.set(0.85, 1.25, 0.6);
  const glintGeo = new THREE.SphereGeometry(0.017, 6, 5);
  add(head, glintGeo, whiteM, -0.1, 0.03, 0.29).castShadow = false;
  add(head, glintGeo, whiteM, 0.13, 0.03, 0.29).castShadow = false;
  const cheekGeo = new THREE.SphereGeometry(0.05, 8, 6); const cheekM = basicMat(0xffb7b0, { transparent: true, opacity: 0.55 });
  const chL = add(head, cheekGeo, cheekM, -0.19, -0.08, 0.235); chL.scale.set(1, 0.6, 0.4); chL.castShadow = false;
  const chR = add(head, cheekGeo, cheekM, 0.19, -0.08, 0.235); chR.scale.set(1, 0.6, 0.4); chR.castShadow = false;

  // left arm (v11: 방패 제거 — 검만 든 검사, 팔목에는 금장 팔찌만)
  const armGeo = new THREE.CapsuleGeometry(0.088, 0.28, 4, 10);
  const handGeo = new THREE.SphereGeometry(0.105, 10, 8);
  const armL = new THREE.Group(); armL.position.set(-0.37, 1.26, 0); body.add(armL);
  add(armL, armGeo, tunic, 0, -0.2, 0);
  add(armL, handGeo, skin, 0, -0.42, 0);
  add(armL, new THREE.TorusGeometry(0.1, 0.028, 6, 12), gold, 0, -0.3, 0).rotation.x = Math.PI / 2;

  // right arm + sword
  const swingR = new THREE.Group(); swingR.position.set(0.37, 1.26, 0); body.add(swingR);
  const armR = new THREE.Group(); swingR.add(armR);
  add(armR, armGeo, tunic, 0, -0.2, 0);
  add(armR, handGeo, skin, 0, -0.42, 0);
  const swordGroup = new THREE.Group(); swordGroup.position.set(0, -0.44, 0.03); armR.add(swordGroup);
  add(swordGroup, new THREE.CylinderGeometry(0.036, 0.04, 0.24, 8), gripM, 0, 0.03, 0);
  add(swordGroup, new THREE.SphereGeometry(0.055, 8, 6), gold, 0, 0.17, 0);
  add(swordGroup, new THREE.BoxGeometry(0.3, 0.065, 0.1), gold, 0, -0.09, 0);
  add(swordGroup, new THREE.BoxGeometry(0.125, 0.78, 0.045), bladeM, 0, -0.54, 0);
  const tip = add(swordGroup, new THREE.ConeGeometry(0.088, 0.2, 4), bladeM, 0, -1.02, 0);
  tip.rotation.z = Math.PI; tip.rotation.y = Math.PI / 4;
  const swordGlow = glowSprite(0x9fe9ff, 0.9, 0.28); swordGlow.position.set(0, -0.55, 0); swordGroup.add(swordGlow);
  const healAura = glowSprite(0x8bf5a8, 3.4, 0); healAura.position.set(0, 1.15, 0); root.add(healAura);
  /* v6 detail: 견갑(숄더 아머) · 금장 띠 · 바람에 나부끼는 스카프 꼬리 */
  const pauldL = add(body, new THREE.SphereGeometry(0.16, 12, 8), gold, -0.4, 1.36, 0); pauldL.scale.set(1.15, 0.72, 1.05);
  const pauldR = add(body, new THREE.SphereGeometry(0.16, 12, 8), gold, 0.4, 1.36, 0); pauldR.scale.set(1.15, 0.72, 1.05);
  add(body, new THREE.TorusGeometry(0.3, 0.032, 6, 18), gold, 0, 1.02, 0).rotation.x = Math.PI / 2;
  const scarf = new THREE.Group(); scarf.position.set(-0.16, 1.36, -0.1); body.add(scarf);
  const scarfMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.72, 2, 5), capeM); scarfMesh.position.set(0, -0.36, 0); scarfMesh.rotation.x = 0.35; scarf.add(scarfMesh);
  const charm = add(swordGroup, new THREE.OctahedronGeometry(0.05, 0), gold, 0, 0.05, 0);

  /* v4: glider (공중 활공 날개) */
  const glider = new THREE.Group();
  const wingMat = toonMat(0x35d6c0, { side: THREE.DoubleSide, emissive: 0x0c4a44, emissiveIntensity: 0.4 });
  const wingMat2 = toonMat(0xfff2cf, { side: THREE.DoubleSide });
  const wGeo = new THREE.BufferGeometry();
  wGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.25, 0, 0, 0.6, 1.95, 0.2, 0.05, 0, 0, -0.25, 1.95, 0.2, 0.05, 0.95, 0.06, -0.45], 3));
  wGeo.computeVertexNormals();
  const wL = new THREE.Mesh(wGeo, wingMat); wL.castShadow = true;
  const wR = new THREE.Mesh(wGeo, wingMat); wR.scale.x = -1; wR.castShadow = true;
  glider.add(wL); glider.add(wR);
  const spar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.95, 6), gripM); spar.rotation.x = Math.PI / 2; glider.add(spar);
  const stripeL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.035, 0.74), wingMat2); stripeL.position.set(0.92, 0.11, 0.05); stripeL.rotation.y = 0.28; glider.add(stripeL);
  const stripeR = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.035, 0.74), wingMat2); stripeR.position.set(-0.92, 0.11, 0.05); stripeR.rotation.y = -0.28; glider.add(stripeR);
  const tipGlowL = glowSprite(0x8ff5e6, 1.3, 0.45); tipGlowL.position.set(1.9, 0.2, 0.05); glider.add(tipGlowL);
  const tipGlowR = glowSprite(0x8ff5e6, 1.3, 0.45); tipGlowR.position.set(-1.9, 0.2, 0.05); glider.add(tipGlowR);
  glider.position.set(0, 2.42, 0);
  glider.visible = false;
  root.add(glider);

  scene.add(root);
  return { root, spin, body, legL, legR, armL, armR, swingR, swordGroup, capePivot, head, swordGlow, healAura, glider, scarf: scarf, charm: charm };
})();
const heroRoot = hero.root;
heroRoot.scale.setScalar(1.1);

/* ------------------------------ player state ------------------------------ */
const camForward = new THREE.Vector3(8, 0, -20).normalize();   /* v13: CAM_OFF(-8,20,20) 기준 화면 위 방향 */
const camRight = new THREE.Vector3(20, 0, 8).normalize();    /* v13: 화면 오른쪽 방향 */
const P = {
  pos: new THREE.Vector3(START.x, 0, START.z), vel: new THREE.Vector3(), yaw: Math.PI, targetYaw: Math.PI,
  hp: 12, maxHp: 12, mana: 100, maxMana: 100, stamina: 100, maxStamina: 100,
  state: 'move', stateT: 0, attackStep: 0, attackHitDone: false, attackQueued: false, attackCd: 0, clashLockT: 0, comboStep: -1, comboReset: 0,
  rollDir: new THREE.Vector3(0, 0, -1), rollGhostT: 0, lunge: new THREE.Vector3(), invuln: 0, staminaDelay: 0,
  hurtKb: new THREE.Vector3(), inputDir: new THREE.Vector3(), radius: 0.42, castDone: false, swimT: 0,
  guardStart: -99, parryUsed: false, parryFlash: 0, parryStreak: 0, guardReleaseAt: 0, guardBrokenT: 0, guardAir: false, airHangT: 0, guardReadyAt: 0, v14Ride: null,
  riposteReady: 0, riposteTarget: null, autoRiposteAt: 0, riposteDir: new THREE.Vector3(), riposteHitDone: false, riposteFast: false, riposteGhostT: 0,
  healCd: 0, healDone: false,
  vy: 0, grounded: true, gliding: false, airTime: 0, glideTrailT: 0, updraft: null, burnT: 0,
  cd1: 0, cd2: 0, cd3: 0, cd4: 0, whirlHit1: false, whirlHit2: false, slamDiving: false, castKind: null,
  dashCd: 0, dashDir: new THREE.Vector3(0, 0, 1), dashTrailT: 0, usedDoubleJump: false,
  safeX: 0, safeZ: 15.5
};
window.__aureliaPReady = true;
recalcStats(true);
P.hp = P.maxHp; P.mana = P.maxMana; P.stamina = P.maxStamina;
P.pos.y = floorY(P.pos.x, P.pos.z);
heroRoot.position.copy(P.pos);
heroRoot.rotation.y = P.yaw;

/* v12: 묵직한 기본 공속(할로우 나이트 초반 느낌) — 해금한 전투 스킬·유물에 따라 단계적으로 빨라진다.
   기본 공격 간격 = 지속(0.32/0.34/0.48) + 후딜(0.12) = 0.44~0.46s(1·2타), 3타 0.60s. 최대 강화 시 0.68배까지 단축. */
const ATTACK_BASE_DUR = [0.32, 0.34, 0.48];
const ATTACK_RECOVER = 0.12;
const ATTACK_HIT = [0.10, 0.10, 0.14];
function attackSpeedMult() {
  let m = 1;
  m -= combatUpgradeLevel() * 0.05;
  if (hasSkill('b2')) m -= 0.05;
  if (hasSkill('b4')) m -= 0.06;
  if (hasSkill('m4')) m -= 0.04;
  if (progress.relics && progress.relics.automaton) m -= 0.05;
  return Math.max(0.68, m);
}
function attackDurOf(step) { return ATTACK_BASE_DUR[step] * attackSpeedMult(); }
function attackRecoverOf() { return ATTACK_RECOVER * attackSpeedMult(); }
const ATTACK_DUR = ATTACK_BASE_DUR;   /* v12: 호환용 별칭 — 실제 지속 시간은 attackDurOf(step) */
const ATTACK_DMG = [7, 7, 12];   /* v5: lowered early base (was 9/9/15) — grows via skills, boss relics & sword sharpening */
const ATTACK_KB = [13, 14, 21];
const COUNTER_KB = 19;
const ROLL_DUR = 0.42;
const PARRY_WINDOW = 0.26;   // seconds after raising the sword (guard window)
const GUARD_DMG_MULT = 0.35; // normal guard: 65% damage reduction
const RIPOSTE_WINDOW = 1.4;  // seconds after a perfect parry to launch the riposte
const RIPOSTE_DASH_T = 0.14; // dash-to-target time
const RIPOSTE_END_T = 0.50;
const RIPOSTE_DASH_SPEED = 36;
const RIPOSTE_KB = 22;
const RIPOSTE_DMG_FAST = 32, RIPOSTE_DMG_SLOW = 24, RIPOSTE_FAST_WIN = 0.55;
const LIFESTEAL_RIPOSTE = 2, LIFESTEAL_KILL = 1; // HP units (4 = 1 heart)
const HEAL_COST = 35, HEAL_AMT = 10, HEAL_CAST = 0.42, HEAL_CD = 0.9;
const SPRING_AMOUNT = 12, SPRING_CD = 18;
const SLASH_COLORS = [0xcff8ff, 0x8fe0ff, 0xffd86b];
const SLASH_CORE_COLORS = [0xffffff, 0xe6f8ff, 0xfff6d0];

/* slash arc meshes (attached to hero root) */
const slashMeshes = [], slashCores = [];
(function buildSlashes() {
  function mk(inner, outer, arc, color) {
    const g = new THREE.RingGeometry(inner, outer, 34, 1, Math.PI * 1.5 - arc / 2, arc);
    g.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const m = new THREE.Mesh(g, mat);
    m.visible = false; m.position.y = 1.02; m.renderOrder = 6;
    heroRoot.add(m);
    return m;
  }
  const specs = [
    { inner: 0.85, outer: 2.15, arc: 2.3, dur: 0.24, coreIn: 1.72, coreOut: 2.22 },
    { inner: 0.85, outer: 2.3, arc: 2.42, dur: 0.25, coreIn: 1.84, coreOut: 2.38 },
    { inner: 0.9, outer: 3.0, arc: TAU - 0.25, dur: 0.36, coreIn: 2.35, coreOut: 3.1 }
  ];
  specs.forEach(function (sp, i) {
    const main = mk(sp.inner, sp.outer, sp.arc, SLASH_COLORS[i]);
    main.userData = { t: 0, dur: sp.dur, durBase: sp.dur, sc: 1, op: 0.95 };
    const core = mk(sp.coreIn, sp.coreOut, sp.arc, SLASH_CORE_COLORS[i]);
    core.material.opacity = 0; core.position.y = 1.035; core.renderOrder = 7;
    core.userData = { t: 0, dur: sp.dur * 0.88, durBase: sp.dur * 0.88, sc: 1, op: 1.0 };
    slashMeshes.push(main); slashCores.push(core);
  });
})();
function hideSlashes() {
  for (let i = 0; i < slashMeshes.length; i++) { slashMeshes[i].visible = false; slashCores[i].visible = false; }
}
/* v5: 공중 베기(점공) 전용 검흔 — 살짝 기울어진 창백한 청백색 초승달 아크 */
const airSlash = (function () {
  function mk(inner, outer, arc, color) {
    const g = new THREE.RingGeometry(inner, outer, 34, 1, Math.PI * 1.5 - arc / 2, arc);
    g.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const m = new THREE.Mesh(g, mat); m.visible = false; m.position.y = 1.16; m.renderOrder = 6; heroRoot.add(m); return m;
  }
  const main = mk(0.72, 2.6, 2.55, 0xd8f8ff); main.userData = { t: 0, dur: 0.26, durBase: 0.26, sc: 1, op: 0.95 };
  const core = mk(2.08, 2.68, 2.45, 0xffffff); core.position.y = 1.18; core.renderOrder = 7; core.userData = { t: 0, dur: 0.22, durBase: 0.22, sc: 1, op: 0.95 };
  return { main: main, core: core };
})();
const AIR_DUR = 0.30, AIR_HIT = 0.07, AIR_DMG_MULT = 1.08, AIR_RANGE = 3.0, AIR_LUNGE = 6.8;
function airDurOf() { return AIR_DUR * attackSpeedMult(); }
function startAirAttack() {
  P.state = 'airattack'; P.stateT = 0; P.attackHitDone = false; P.attackQueued = false; P.attackStep = 0;
  P.gliding = false; P.guardReleaseAt = 0;
  if (P.inputDir.lengthSq() > 0.001) { P.targetYaw = Math.atan2(P.inputDir.x, P.inputDir.z); P.yaw = P.targetYaw; }
  P.lunge.set(Math.sin(P.yaw), 0, Math.cos(P.yaw));
  /* 미세한 체공 보정 — 점공 중 살짝 떠오르며 전진 */
  P.vy = Math.min(Math.max(P.vy, 0) * 0.35 + 1.4, 2.8);
  const u = combatUpgradeLevel();
  const sc0 = 0.7 + u * 0.115, op0 = 0.6 + u * 0.12, durMul = 0.85 + u * 0.06;
  const s = airSlash.main, c = airSlash.core;
  s.visible = true; c.visible = true; s.userData.t = 0; c.userData.t = 0;
  s.userData.sc = sc0; c.userData.sc = sc0; s.userData.op = op0; c.userData.op = Math.min(1, op0 + 0.05);
  s.userData.dur = s.userData.durBase * durMul; c.userData.dur = c.userData.durBase * durMul;
  s.material.opacity = op0; c.material.opacity = c.userData.op; s.scale.set(sc0, 1, sc0); c.scale.set(sc0, 1, sc0);
  s.rotation.set(-0.46, 0, -2.1); c.rotation.set(-0.46, 0, -2.1);
  sfx('bladewave'); tone(880, 1320, 0.1, 0.06, 'triangle');
  spawnFxRing(new THREE.Vector3(P.pos.x, P.pos.y + 0.3, P.pos.z), { color: 0xd8f8ff, r0: 0.3, r1: 0.9 + u * 0.3, dur: 0.2, yOff: 0, opacity: 0.4 + u * 0.1 });
  return true;
}
function doAirHit() {
  const dmgBase = ATTACK_DMG[0] * SK.atkMult * AIR_DMG_MULT;
  const range = AIR_RANGE * SK.rangeMult;
  const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
  let hitAny = false, hitStopSet = false, clashed = false;
  const dirN = new THREE.Vector3();
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i]; if (!e.alive) continue;
    if (e.kind === 'boss' && (e.state === 'dormant' || e.state === 'wake')) continue;
    if (Math.abs(e.pos.y - P.pos.y) > 3.4) continue;
    const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, d = Math.hypot(dx, dz) || 1e-4;
    if (d > range + e.radius) continue;
    const dot = (dx * fx + dz * fz) / d;
    if (dot < 0.05) continue;
    /* v9: 공중 베기로도 적 공격 텔레그래프 막바지를 맞받아치면 칼날 클래시 */
    if (state.realTime >= (P.clashLockT || 0) && enemySlashClashReady(e)) {
      dirN.set(dx / d, 0, dz / d);
      swordClash(e.pos, e, { src: e, atk: 'slash-clash' });
      hitAny = true; clashed = true;
      continue;
    }
    const isCounter = (e.stunT || 0) > 0;
    const crit = isCounter || Math.random() < 0.16;
    const dmg = Math.round(dmgBase * (isCounter ? 2.0 * SK.stunDmgMult : crit ? 1.6 : 1));
    if (isCounter) { endStun(e); stats.counters++; updateParryHUD(false); }
    dirN.set(dx / d, 0, dz / d);
    const kb = isCounter ? COUNTER_KB : 11;
    const applied = hitEnemy(e, dmg, dirN, kb, crit, { counter: isCounter, step: 0, air: true });
    if (applied) {
      hitAny = true;
      if (!hitStopSet) {
        hitStopSet = true;
        state.hitstop = Math.max(state.hitstop, isCounter ? 0.09 : 0.05);
        state.camShake = Math.max(state.camShake, isCounter ? 0.55 : 0.24);
        cameraPunch(dirN, isCounter ? 0.55 : 0.24);
        sfx(isCounter ? 'counter' : 'hit1');
        if (isCounter) sfx('knock');
        state.lastHit = { step: 0, air: true, counter: isCounter, crit: crit, dmg: dmg, hitstop: state.hitstop, camShake: state.camShake, camZoom: state.camZoom, kb: kb, target: e.kind, t: state.realTime };
      }
      const hy = e.kind === 'boss' ? 2.0 : e.kind === 'guardian' ? 1.4 : 0.6;
      spawnFxRing(new THREE.Vector3(e.pos.x, e.pos.y + hy - 0.5, e.pos.z), { color: isCounter ? 0xffb43c : 0xd8f6ff, r0: 0.25, r1: isCounter ? 2.4 : 1.6, dur: 0.24, yOff: 0.6, opacity: 0.85 });
    }
  }
  for (let i = 0; i < pots.length; i++) {
    const pot = pots[i]; if (!pot.alive) continue;
    const dx = pot.x - P.pos.x, dz = pot.z - P.pos.z, d = Math.hypot(dx, dz) || 1e-4;
    if (d > range + 0.4) continue;
    const dot = (dx * fx + dz * fz) / d; if (dot < 0.05) continue;
    if (Math.abs((pot.y || 0) - P.pos.y) > 3.4) continue;
    breakPot(pot, dirN.set(dx / d, 0, dz / d)); hitAny = true;
  }
  for (let i = 0; i < hazards.length; i++) {
    const h = hazards[i]; if (h.type !== 'orb' || !h.alive) continue;
    const dx = h.pos.x - P.pos.x, dz = h.pos.z - P.pos.z, d = Math.hypot(dx, dz) || 1e-4;
    if (d > range + 0.5) continue;
    const dot = (dx * fx + dz * fz) / d; if (dot < 0.05) continue;
    destroyOrb(h); hitAny = true;
  }
  if (hitAny && !hitStopSet && !clashed) { state.hitstop = Math.max(state.hitstop, 0.04); state.camShake = Math.max(state.camShake, 0.2); sfx('hit1'); }
  return hitAny;
}
/* riposte (반격 일섬) VFX — crimson/gold sweep + forward thrust streak attached to the hero */
const riposteFx = (function () {
  function mkArc(color, inner, outer, arc, y) {
    const g = new THREE.RingGeometry(inner, outer, 44, 1, Math.PI * 1.5 - arc / 2, arc);
    g.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const m = new THREE.Mesh(g, mat); m.visible = false; m.position.y = y; m.renderOrder = 7;
    heroRoot.add(m); return m;
  }
  const arc = mkArc(0xff3a14, 0.8, 3.3, 3.0, 1.02);
  const core = mkArc(0xffe9a0, 2.92, 3.42, 3.0, 1.05);
  function mkStreak(color, w, l, y) {
    const g = new THREE.PlaneGeometry(w, l);
    g.rotateX(-Math.PI / 2); g.translate(0, 0, l * 0.5 + 0.25);
    const mat = new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const m = new THREE.Mesh(g, mat); m.visible = false; m.position.y = y; m.renderOrder = 7;
    heroRoot.add(m); return m;
  }
  const streak = mkStreak(0xff6a3c, 0.36, 3.6, 1.04);
  const streakCore = mkStreak(0xfff6d0, 0.13, 3.8, 1.07);
  return { arc: arc, core: core, streak: streak, streakCore: streakCore, t: 0, active: false };
})();
function sweepAngle(step, e) {
  const e2 = easeOutCubic(clamp(e, 0, 1));
  if (step === 0) return lerp(-1.35, 1.45, e2);
  if (step === 1) return lerp(1.45, -1.35, e2);
  return lerp(-3.05, 3.05, e2);
}

/* ------------------------------ player actions ------------------------------ */
function readInput() {
  let ix = 0, iy = 0;
  /* v10: movement keys follow the active key preset (hollow: arrows only · standard: WASD + arrows) */
  { const km = keyPreset().move;
    if (anyKeyDown(km.up)) iy += 1;
    if (anyKeyDown(km.down)) iy -= 1;
    if (anyKeyDown(km.left)) ix -= 1;
    if (anyKeyDown(km.right)) ix += 1; }
  if (joy.active) { ix += joy.x; iy += joy.y; }
  const len = Math.hypot(ix, iy);
  if (len > 1) { ix /= len; iy /= len; }
  return { ix: ix, iy: iy };
}
function startAttack(step) {
  P.state = 'attack'; P.stateT = 0; P.attackStep = step; P.attackHitDone = false; P.attackQueued = false;
  P.comboStep = step; P.comboReset = 0; P.guardReleaseAt = 0;
  const hasIn = P.inputDir.lengthSq() > 0.001;
  const dir = hasIn ? P.inputDir.clone() : new THREE.Vector3(Math.sin(P.yaw), 0, Math.cos(P.yaw));
  dir.normalize(); P.lunge.copy(dir);
  P.targetYaw = Math.atan2(dir.x, dir.z); P.yaw = P.targetYaw;
  hideSlashes();
  /* v11: 연출 성장 곡선 — 기본(투자 0)은 짧고 작고 담백하게, 스킬·유물 투자에 따라 궤적이 길고 밝고 오래 남는다 */
  const u = combatUpgradeLevel();
  const sc0 = 0.68 + u * 0.12, op0 = 0.58 + u * 0.125, durMul = 0.84 + u * 0.055;
  const s = slashMeshes[step];
  s.material.color.setHex(SLASH_COLORS[step]);
  s.visible = true; s.userData.t = 0; s.userData.sc = sc0; s.userData.op = op0; s.userData.dur = s.userData.durBase * durMul; s.material.opacity = op0; s.scale.set(sc0, 1, sc0);
  s.rotation.y = sweepAngle(step, 0);
  const c = slashCores[step];
  c.material.color.setHex(SLASH_CORE_COLORS[step]);
  c.visible = true; c.userData.t = 0; c.userData.sc = sc0; c.userData.op = Math.min(1, op0 + 0.06); c.userData.dur = s.userData.dur * 0.88; c.material.opacity = c.userData.op; c.scale.set(sc0, 1, sc0);
  c.rotation.y = s.rotation.y;
  sfx(step === 2 ? 'slash3' : step === 1 ? 'slash2' : 'slash1');
  if (step === 2 && u >= 1) {
    spawnDust(P.pos, 4 + u, 0.9);
    spawnFxRing(new THREE.Vector3(P.pos.x, floorY(P.pos.x, P.pos.z), P.pos.z), { color: 0xffe6a0, r0: 0.4, r1: 1.6 + u * 0.5, dur: 0.28, yOff: 0.1, opacity: 0.42 + u * 0.1 });
  }
  /* 투자 단계가 높으면(2+) 발도마다 검기 파동(잔상 링)이 붙는다 */
  if (u >= 2) {
    const rr = step === 2 ? 2.2 : 1.7;
    spawnFxRing(new THREE.Vector3(P.pos.x + Math.sin(P.yaw) * 0.5, P.pos.y + 0.9, P.pos.z + Math.cos(P.yaw) * 0.5), { color: SLASH_COLORS[step], r0: 0.45, r1: rr + (u - 2) * 0.35, dur: 0.2, yOff: 0.05, opacity: 0.35 + (u - 2) * 0.1 });
  }
}
function doAttack() {
  if (!state.started || P.state === 'dead') return false;
  if (P.attackCd > 0) return false;   /* v12: 후딜·쿨다운이 끝나기 전에는 다음 공격 입력을 받지 않는다 (지상·공중 모두) */
  if (!P.grounded) { if (P.state === 'move') return startAirAttack(); return false; }
  if (P.state === 'roll' || P.state === 'riposte' || P.state === 'heal' || P.state === 'whirl' || P.state === 'slam') return false;
  if (P.state === 'attack' || P.state === 'airattack') return false;   /* v12: 입력 버퍼링·연속 콤보 남발 차단 — 한 방 한 방 끊어서 */
  if (P.state === 'cast' || P.state === 'hurt') return false;
  // (v9: 자동 반격 일섬은 비활성 — riposteReady는 항상 0. 경직된 적에게는 직접 후속타를 넣는다)
  if (P.riposteReady > 0 && P.riposteTarget && P.riposteTarget.alive) { startRiposte(); return true; }
  let step = 0;
  if (P.comboReset > 0 && P.comboStep >= 0) step = (P.comboStep + 1) % 3;
  startAttack(step);
  return true;
}
function doRoll() {
  if (!state.started || P.state === 'dead') return;
  if (!P.grounded) return;
  if (P.state === 'roll' || P.state === 'riposte' || P.state === 'heal' || P.state === 'whirl' || P.state === 'slam') return;
  if (P.state === 'attack' && P.stateT < 0.14) return;
  if (P.state === 'hurt' && P.stateT < 0.12) return;
  if (P.stamina < 26) { flashBar(staminaBar); sfx('deny'); return; }
  P.stamina -= 26; P.staminaDelay = 0.5; P.guardReleaseAt = 0;
  const dir = P.inputDir.lengthSq() > 0.001 ? P.inputDir.clone() : new THREE.Vector3(Math.sin(P.yaw), 0, Math.cos(P.yaw));
  dir.normalize(); P.rollDir.copy(dir);
  P.targetYaw = Math.atan2(dir.x, dir.z); P.yaw = P.targetYaw;
  P.state = 'roll'; P.stateT = 0; P.rollGhostT = 0;
  hideSlashes();
  sfx('roll'); spawnDust(P.pos, 9, 0.9);
}
function doMagic() {
  if (!state.started || P.state === 'dead') return;
  if (!P.grounded) return;
  if (P.state === 'roll' || P.state === 'cast' || P.state === 'hurt' || P.state === 'riposte' || P.state === 'heal' || P.state === 'whirl' || P.state === 'slam') return;
  if (P.state === 'attack' && P.stateT < 0.2) return;
  if (P.mana < 30) { flashBar(manaBar); sfx('deny'); return; }
  P.mana -= 30; P.state = 'cast'; P.stateT = 0; P.castDone = false; P.guardReleaseAt = 0; P.castKind = 'magic';
  hideSlashes();
  if (P.inputDir.lengthSq() > 0.001) { P.targetYaw = Math.atan2(P.inputDir.x, P.inputDir.z); P.yaw = P.targetYaw; }
  sfx('magic');
  const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
  for (let i = 0; i < 12; i++) {
    const a = Math.random() * TAU, r = rand(0.5, 1.4);
    spawnP(P.pos.x + fx * 0.5 + Math.cos(a) * r, P.pos.y + rand(0.5, 2.0), P.pos.z + fz * 0.5 + Math.sin(a) * r,
      -Math.cos(a) * r * 2.2, 1.6, -Math.sin(a) * r * 2.2, 0.26, 1.0, 0x9feeff, 0, 0.5, 0.9);
  }
}

/* ------------------------------ heal skill (마나 소모 체력 회복) ------------------------------ */
function doHeal() {
  if (!state.started || P.state === 'dead') return false;
  if (!P.grounded) return false;
  if (P.state === 'roll' || P.state === 'cast' || P.state === 'hurt' || P.state === 'riposte' || P.state === 'heal' || P.state === 'whirl' || P.state === 'slam') return false;
  if (P.state === 'attack' && P.stateT < 0.2) return false;
  if (P.healCd > 0) { flashBar(manaBar); sfx('deny'); return false; }
  if (P.hp >= P.maxHp) { sfx('deny'); return false; }
  if (P.mana < SK.healCost) { flashBar(manaBar); sfx('deny'); return false; }
  P.mana -= SK.healCost; P.state = 'heal'; P.stateT = 0; P.healDone = false; P.guardReleaseAt = 0;
  hideSlashes();
  P.vel.set(0, 0, 0);
  sfx('healcharge');
  for (let i = 0; i < 18; i++) {
    const a = Math.random() * TAU, r = rand(1.0, 2.3);
    spawnP(P.pos.x + Math.cos(a) * r, P.pos.y + rand(0.2, 2.2), P.pos.z + Math.sin(a) * r,
      -Math.cos(a) * r * 2.8, rand(0.3, 1.7), -Math.sin(a) * r * 2.8, 0.3, 1.2, i % 2 ? 0x8bf5a8 : 0xd6ffb0, 0, 0.6, 0.95);
  }
  return true;
}
function healPlayer(amount, opts) {
  opts = opts || {};
  if (!state.started || P.state === 'dead') return 0;
  const before = P.hp;
  P.hp = Math.min(P.maxHp, P.hp + amount);
  const gained = P.hp - before;
  if (gained > 0) {
    stats.healed = (stats.healed || 0) + gained;
    updateHearts();
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * TAU, r = rand(0.2, 0.95);
      spawnP(P.pos.x + Math.cos(a) * r, P.pos.y + rand(0.25, 1.7), P.pos.z + Math.sin(a) * r,
        -Math.cos(a) * r * 1.4, rand(1.5, 3.6), -Math.sin(a) * r * 1.4, rand(0.36, 0.62), rand(0.9, 1.8), i % 3 === 0 ? 0xffe27a : 0x7dff9a, -0.6, 1.3, 0.95);
    }
    spawnFxRing(new THREE.Vector3(P.pos.x, floorY(P.pos.x, P.pos.z), P.pos.z), { color: 0x7dff9a, r0: 0.3, r1: 2.5, dur: 0.38, yOff: 0.1, opacity: 0.9 });
    spawnFxRing(new THREE.Vector3(P.pos.x, floorY(P.pos.x, P.pos.z), P.pos.z), { color: 0xffe27a, r0: 0.2, r1: 1.7, dur: 0.3, yOff: 0.14, opacity: 0.8, delay: 0.05 });
  }
  return gained;
}
function lifesteal(amount, label) {
  if (!state.started || P.state === 'dead' || P.hp >= P.maxHp) return 0;
  const gained = healPlayer(amount, {});
  if (gained > 0) {
    stats.lifesteal = (stats.lifesteal || 0) + 1;
    if (label) popup(label, P.pos.clone().add(new THREE.Vector3(0, 2.55, 0)), 'lifesteal');
    popup('+' + gained + ' HP', P.pos.clone().add(new THREE.Vector3(0, 2.1, 0)), 'lifesteal');
  }
  return gained;
}
function lifestealKill(e) {
  if (!state.started || P.state === 'dead' || P.hp >= P.maxHp) return 0;
  const gained = healPlayer(SK.lifestealKill, {});
  if (gained > 0) {
    stats.lifesteal = (stats.lifesteal || 0) + 1;
    popup('+' + gained + ' HP', new THREE.Vector3(P.pos.x, P.pos.y + 2.1, P.pos.z), 'lifesteal');
  }
  return gained;
}

/* ------------------------------ riposte (패링 반격 일섬) ------------------------------ */
function startRiposte() {
  const tgt = P.riposteTarget;
  let dir;
  if (tgt && tgt.alive) {
    const dx = tgt.pos.x - P.pos.x, dz = tgt.pos.z - P.pos.z, d = Math.hypot(dx, dz) || 1;
    dir = new THREE.Vector3(dx / d, 0, dz / d);
  } else {
    dir = new THREE.Vector3(Math.sin(P.yaw), 0, Math.cos(P.yaw));
  }
  P.riposteFast = P.riposteReady >= (RIPOSTE_WINDOW - RIPOSTE_FAST_WIN);
  P.state = 'riposte'; P.stateT = 0; P.riposteHitDone = false; P.riposteGhostT = 0;
  P.riposteDir.copy(dir);
  P.targetYaw = Math.atan2(dir.x, dir.z); P.yaw = P.targetYaw;
  P.comboStep = -1; P.comboReset = 0; P.guardReleaseAt = 0; P.guardBrokenT = 0;
  P.riposteReady = 0; P.autoRiposteAt = 0;
  hideSlashes();
  riposteFx.t = 0; riposteFx.active = true;
  riposteFx.arc.visible = false; riposteFx.core.visible = false; riposteFx.streak.visible = false; riposteFx.streakCore.visible = false;
  sfx('riposte_dash');
  state.camZoom = Math.min(0.26, state.camZoom + 0.07);
  spawnBurst(new THREE.Vector3(P.pos.x, P.pos.y + 1.05, P.pos.z), 0xffd27a, 10, 3.6, { grav: 0, size: 1.2 });
  spawnFxRing(new THREE.Vector3(P.pos.x, floorY(P.pos.x, P.pos.z), P.pos.z), { color: 0xff6a3c, r0: 0.4, r1: 2.2, dur: 0.24, yOff: 0.1, opacity: 0.8 });
}
function doRiposteHit() {
  const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
  const range = 3.1 + (SK.rangeMult - 1) * 2.0;
  const dmgBase = Math.round((P.riposteFast ? RIPOSTE_DMG_FAST : RIPOSTE_DMG_SLOW) * SK.atkMult * SK.riposteMult);
  let hitAny = false, hitStopSet = false;
  const dirN = new THREE.Vector3();
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!e.alive) continue;
    if (e.kind === 'boss' && (e.state === 'dormant' || e.state === 'wake')) continue;
    if (Math.abs(e.pos.y - P.pos.y) > 4.5) continue;
    const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, d = Math.hypot(dx, dz) || 1e-4;
    if (d > range + e.radius) continue;
    const dot = (dx * fx + dz * fz) / d;
    if (dot < 0.05 && e !== P.riposteTarget) continue;
    if ((e.stunT || 0) > 0) endStun(e);
    dirN.set(dx / d, 0, dz / d);
    const applied = hitEnemy(e, dmgBase, dirN, RIPOSTE_KB, true, { counter: true, riposte: true, step: 3 });
    if (applied) {
      hitAny = true;
      stats.counters++; stats.ripostes++;
      if (!hitStopSet) {
        hitStopSet = true;
        state.hitstop = Math.max(state.hitstop, 0.11);
        state.camShake = Math.max(state.camShake, 0.85);
        cameraPunch(dirN, 0.82);
        state.camZoom = Math.min(0.3, state.camZoom + 0.22);
        sfx('riposte');
        state.lastHit = { step: 3, riposte: true, counter: true, crit: true, fast: P.riposteFast, dmg: dmgBase, hitstop: 0.11, camShake: state.camShake, camZoom: state.camZoom, kb: RIPOSTE_KB, target: e.kind, t: state.realTime };
      }
      const hy = e.kind === 'boss' ? 2.0 : e.kind === 'guardian' ? 1.4 : 0.6;
      spawnFxRing(new THREE.Vector3(e.pos.x, e.pos.y + hy - 0.6, e.pos.z), { color: 0xff5a2e, r0: 0.3, r1: 3.6, dur: 0.4, yOff: 0.6, opacity: 0.95 });
      spawnFxRing(new THREE.Vector3(e.pos.x, e.pos.y + hy - 0.6, e.pos.z), { color: 0xffe9a0, r0: 0.2, r1: 2.4, dur: 0.3, yOff: 0.62, opacity: 0.9, delay: 0.03 });
      spawnBurst(new THREE.Vector3(e.pos.x, e.pos.y + hy, e.pos.z), 0xffd27a, 18, 7, { grav: 2, size: 1.5 });
      spawnDust(e.pos, 10, 1.4);
    }
  }
  for (let i = 0; i < pots.length; i++) {
    const pot = pots[i]; if (!pot.alive) continue;
    const dx = pot.x - P.pos.x, dz = pot.z - P.pos.z, d = Math.hypot(dx, dz) || 1e-4;
    if (d > range + 0.4) continue;
    if ((dx * fx + dz * fz) / d < 0.05) continue;
    breakPot(pot, dirN.set(dx / d, 0, dz / d));
  }
  for (let i = 0; i < hazards.length; i++) {
    const h = hazards[i]; if (h.type !== 'orb' || !h.alive) continue;
    const dx = h.pos.x - P.pos.x, dz = h.pos.z - P.pos.z, d = Math.hypot(dx, dz) || 1e-4;
    if (d > range + 0.5) continue;
    if ((dx * fx + dz * fz) / d < 0.05) continue;
    destroyOrb(h);
  }
  if (hitAny) {
    lifesteal(SK.lifestealRiposte, P.riposteFast ? '흡혈! 일섬 반격!' : '흡혈! 반격 일섬!');
  } else {
    popup('허공 반격…', P.pos.clone().add(new THREE.Vector3(0, 2.2, 0)), 'dodge');
  }
  P.riposteTarget = null;
  updateParryHUD(true);
}

/* ------------------------------ sword guard & parry ------------------------------ */
/* v13: 등급별 넉백 저항 배율 — 일반 잡몹은 크게 밀리고, 강한 상대일수록 덜 밀린다 (원거리 공격은 force=0 별도) */
function getKbScale(e) {
  if (!e) return 1;
  if (e.kind === 'slime') return 1.0;
  if (e.kind === 'wolf') return 0.65;
  if (e.kind === 'boss') return 0.16;
  if (e.kind === 'guardian') return e.named ? 0.4 : (e.elite ? 0.45 : 0.65);
  return 0.65;
}
/* v11: 패링·칼날 클래시 공통 강한 넉백 — 맞아낸 몬스터(근접 몹·보스)를 뒤로 확 밀어내고 충격파 링·스파크를 터뜨린다 */
function parryKnockback(e, power, fxColor) {
  if (!e || !e.alive || e.kind === 'dummy') return 0;
  const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, d = Math.hypot(dx, dz) || 1e-4;
  const nx = dx / d, nz = dz / d;
  const kf = power * getKbScale(e);   /* v13: 등급별 저항 배율 (보스 0.16 · 네임드 0.40 · 일반 0.65 · 슬라임 1.0) */
  e.kb.x += nx * kf; e.kb.z += nz * kf;
  /* v11: 충격파·파편 연출은 투자 단계(0~3)에 따라 커진다(은색·청백만, 불꽃 스파크 없음) */
  const u = combatUpgradeLevel();
  const big = e.kind === 'boss' ? 1.5 : e.kind === 'guardian' ? 1.15 : 1;
  const cy = e.kind === 'boss' ? 2.2 : e.kind === 'guardian' ? 1.5 : e.kind === 'wolf' ? 0.9 : 0.7;
  const col = fxColor || 0xdff2ff;
  spawnFxRing(new THREE.Vector3(e.pos.x, e.pos.y + 0.08, e.pos.z), { color: col, r0: 0.3, r1: (1.7 + u * 0.5) * big, dur: 0.26 + u * 0.02, yOff: 0.1, opacity: 0.68 + u * 0.09 });
  if (u >= 1) spawnFxRing(new THREE.Vector3(e.pos.x, e.pos.y + 0.1, e.pos.z), { color: 0xffffff, r0: 0.2, r1: (1.05 + u * 0.42) * big, dur: 0.2, yOff: 0.12, opacity: 0.65 + u * 0.07, delay: 0.03 });
  spawnBurst(new THREE.Vector3(e.pos.x, e.pos.y + cy, e.pos.z), col, 5 + u * 3, 3.8 + u * 0.9, { grav: 0.4, size: 1.0 + u * 0.12 });
  spawnHitSparks(new THREE.Vector3(e.pos.x, e.pos.y + cy, e.pos.z), new THREE.Vector3(nx, 0, nz), col, 4 + u * 2);
  if (u >= 1) spawnDust(e.pos, 3 + u * 2, (e.kind === 'boss' ? 1.6 : 1.0) * (0.8 + u * 0.08));
  return kf;
}
const PARRY_CD = 1.0;   /* v14: 방어 패링 재사용 대기 1.0초 — 성공·실패(빈 패링·칩 가드) 모두 적용, 연타로 무한 패링 불가 */
function guardDenied() {
  sfx('deny');
  const el = (typeof guardCdEl !== 'undefined') ? guardCdEl : null;
  if (el) { el.classList.remove('deny'); void el.offsetWidth; el.classList.add('deny'); }
}
function doGuard() {
  if (!state.started || P.state === 'dead') return;
  /* v9/v11: 전용 방어(가드) — 지상·공중(점프 중) 모두 기본 해금. 공중 방어/패링 성공 시 체공·재도약 보너스는 p2+ (SK.airParry) */
  if (!P.grounded) {
    if (P.state !== 'move' && P.state !== 'guard') return;
  }
  if (P.state === 'roll' || P.state === 'cast' || P.state === 'hurt' || P.state === 'riposte' || P.state === 'heal' || P.state === 'whirl' || P.state === 'slam') return;
  /* v14: 쿨다운 중에는 방어 패링 발동 불가 — 입력을 무시하고 짧은 불가 피드백만 낸다 */
  if (state.realTime < P.guardReadyAt) { guardDenied(); return; }
  if (P.state === 'guard') {
    // re-press refreshes the parry window (쿨다운이 끝난 뒤에만)
    P.guardStart = state.realTime; P.parryUsed = false; P.guardReleaseAt = 0; P.parryFlash = 0.16;
    P.guardAir = !P.grounded;
    P.guardReadyAt = state.realTime + PARRY_CD;
    sfx('guardup');
    return;
  }
  if (P.state === 'attack' && P.stateT < 0.08) return;
  P.state = 'guard'; P.stateT = 0; P.guardStart = state.realTime; P.parryUsed = false; P.guardReleaseAt = 0; P.parryFlash = 0.2;
  P.guardAir = !P.grounded;
  P.guardReadyAt = state.realTime + PARRY_CD;
  P.comboReset = 0.42; P.comboStep = -1;
  hideSlashes();
  if (P.grounded) P.vel.set(0, 0, 0);
  sfx('guardup');
  spawnBurst(new THREE.Vector3(P.pos.x, P.pos.y + 1.15, P.pos.z), 0xbfe6ff, 5, 2.0, { grav: 0, size: 0.9 });
  if (P.guardAir) spawnFxRing(new THREE.Vector3(P.pos.x, P.pos.y + 0.9, P.pos.z), { color: 0x9fe8ff, r0: 0.3, r1: 1.7, dur: 0.22, yOff: 0.0, opacity: 0.75 });
}
function releaseGuard() {
  if (state.started && P.state === 'guard') {
    // quick tap keeps the guard up a moment so a tapped parry still has its window
    if (state.realTime - P.guardStart < 0.2) { P.guardReleaseAt = P.guardStart + 0.32; return; }
    P.state = 'move'; P.stateT = 0; P.guardReleaseAt = 0;
  }
}
function guardBreak() {
  P.state = 'hurt'; P.stateT = 0; P.guardReleaseAt = 0; P.guardBrokenT = 0.9;
  P.stamina = 0; P.staminaDelay = 1.0; P.invuln = 0.55;
  sfx('guardbreak'); flashBar(staminaBar);
  popup('가드 브레이크!', P.pos.clone().add(new THREE.Vector3(0, 2.15, 0)), 'hurt');
  state.camShake = Math.max(state.camShake, 0.5);
  spawnBurst(new THREE.Vector3(P.pos.x, P.pos.y + 1.2, P.pos.z), 0xffd27a, 16, 5, { size: 1.3 });
}

/* ------------------------------ combat: player ------------------------------ */
function doMeleeHit(step) {
  const dmgBase = ATTACK_DMG[step] * SK.atkMult;
  const range = (step === 2 ? 2.75 : 2.25) * SK.rangeMult;
  const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
  const arcDot = step === 2 ? -2 : 0.2 - (SK.rangeMult - 1) * 1.2;
  let hitAny = false, hitStopSet = false, countered = false, clashed = false;
  const dirN = new THREE.Vector3();
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!e.alive) continue;
    if (e.kind === 'boss' && (e.state === 'dormant' || e.state === 'wake')) continue;
    if (Math.abs(e.pos.y - P.pos.y) > 4.5) continue;
    const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, d = Math.hypot(dx, dz) || 1e-4;
    if (d > range + e.radius) continue;
    const dot = (dx * fx + dz * fz) / d;
    if (step !== 2 && dot < arcDot) continue;
    /* v9: 적 공격 텔레그래프 막바지에 칼이 맞부딪치면 칼날 클래시 (보너스 대미지 없음 — 무피해로 씹고 짧은 경직) */
    if (state.realTime >= (P.clashLockT || 0) && enemySlashClashReady(e)) {
      dirN.set(dx / d, 0, dz / d);
      swordClash(e.pos, e, { src: e, atk: 'slash-clash' });
      hitAny = true; clashed = true;
      continue;
    }
    const isCounter = (e.stunT || 0) > 0;
    const crit = isCounter || Math.random() < 0.16;
    const dmg = Math.round(dmgBase * (isCounter ? 2.0 * SK.stunDmgMult : crit ? 1.6 : 1));
    if (isCounter) { endStun(e); stats.counters++; updateParryHUD(false); }
    dirN.set(dx / d, 0, dz / d);
    const kbForce = isCounter ? COUNTER_KB : ATTACK_KB[step];
    const applied = hitEnemy(e, dmg, dirN, kbForce, crit, { counter: isCounter, step: step });
    if (applied) {
      hitAny = true;
      if (isCounter) countered = true;
      if (!hitStopSet) {
        hitStopSet = true;
        state.hitstop = Math.max(state.hitstop, isCounter || step === 2 ? 0.095 : 0.045);
        state.camShake = Math.max(state.camShake, isCounter ? 0.62 : step === 2 ? 0.52 : 0.32);
        cameraPunch(dirN, isCounter ? 0.62 : step === 2 ? 0.52 : 0.3);
        if (isCounter || step === 2) state.camZoom = Math.min(0.22, state.camZoom + (isCounter ? 0.16 : 0.10));
        sfx(isCounter ? 'counter' : step === 2 ? 'hit3' : step === 1 ? 'hit2' : 'hit1');
        if (isCounter || step === 2) sfx('knock');
        state.lastHit = { step: step, counter: isCounter, crit: crit, dmg: dmg, hitstop: state.hitstop, camShake: state.camShake, camZoom: state.camZoom, kb: kbForce, target: e.kind, t: state.realTime };
      }
      // impact ring flash at the point of contact
      const hy = e.kind === 'boss' ? 2.0 : e.kind === 'guardian' ? 1.4 : 0.6;
      spawnFxRing(new THREE.Vector3(e.pos.x, e.pos.y + hy - 0.6, e.pos.z), { color: isCounter ? 0xffb43c : step === 2 ? 0xffe9a0 : 0xd8f6ff, r0: 0.25, r1: isCounter ? 2.6 : step === 2 ? 2.3 : 1.5, dur: isCounter ? 0.36 : 0.26, yOff: 0.6, opacity: 0.85 });
      // ground shock ring for heavy knockback hits
      if (step === 2 || isCounter) {
        spawnFxRing(new THREE.Vector3(e.pos.x, e.pos.y, e.pos.z), { color: 0xffe6a0, r0: 0.3, r1: 2.6, dur: 0.3, yOff: 0.12, opacity: 0.7 });
        spawnDust(e.pos, 8, 1.2);
      }
    }
  }
  if (countered) {
    const s = slashMeshes[P.attackStep], c = slashCores[P.attackStep];
    if (s && s.visible) { s.material.color.setHex(0xffb43c); s.userData.sc = 1.2; }
    if (c && c.visible) { c.material.color.setHex(0xfff2c8); c.userData.sc = 1.22; }
  }
  for (let i = 0; i < pots.length; i++) {
    const pot = pots[i]; if (!pot.alive) continue;
    const dx = pot.x - P.pos.x, dz = pot.z - P.pos.z, d = Math.hypot(dx, dz) || 1e-4;
    if (d > range + 0.4) continue;
    const dot = (dx * fx + dz * fz) / d;
    if (step !== 2 && dot < arcDot) continue;
    breakPot(pot, dirN.set(dx / d, 0, dz / d)); hitAny = true;
  }
  /* v14: 부서지는 수정 군락 · 항아리 — 공격으로 부수면 바람의 결정이 떨어진다 */
  for (let i = 0; i < V14.breakables.length; i++) {
    const b = V14.breakables[i]; if (!b.alive) continue;
    if (Math.abs(b.y - P.pos.y) > 2.8) continue;
    const dx = b.x - P.pos.x, dz = b.z - P.pos.z, d = Math.hypot(dx, dz) || 1e-4;
    if (d > range + 0.55) continue;
    const dot = (dx * fx + dz * fz) / d;
    if (step !== 2 && dot < arcDot) continue;
    v14Break(b); hitAny = true;
  }
  for (let i = 0; i < hazards.length; i++) {
    const h = hazards[i]; if (h.type !== 'orb' || !h.alive) continue;
    const dx = h.pos.x - P.pos.x, dz = h.pos.z - P.pos.z, d = Math.hypot(dx, dz) || 1e-4;
    if (d > range + 0.5) continue;
    const dot = (dx * fx + dz * fz) / d;
    if (step !== 2 && dot < arcDot) continue;
    destroyOrb(h); hitAny = true;
  }
  if (hitAny && !hitStopSet && !clashed) {
    state.hitstop = Math.max(state.hitstop, 0.04);
    state.camShake = Math.max(state.camShake, step === 2 ? 0.3 : 0.18);
    if (!hitStopSet) sfx(step === 2 ? 'hit3' : step === 1 ? 'hit2' : 'hit1');
  }
}

function nearestEnemy(pos) {
  let best = null, bd = 1e9;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i]; if (!e.alive) continue;
    if (e.kind === 'boss' && (e.state === 'dormant' || e.state === 'wake')) continue;
    if (Math.abs(e.pos.y - pos.y) > 4.5) continue;
    const d = Math.hypot(e.pos.x - pos.x, e.pos.z - pos.z);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

function spawnGuardSpark(hitPos) {
  /* v9/v11: 검으로 막기(가드) 전용 — 은색·청백 금속 충격(불꽃 스파크 없음). 투자 단계(0~3)에 따라 파동·파편이 커진다 */
  const u = combatUpgradeLevel();
  spawnFxRing(hitPos, { color: 0xbfe4ff, r0: 0.15, r1: 1.0 + u * 0.3, dur: 0.24 + u * 0.015, yOff: 0.0, opacity: 0.62 + u * 0.1 });
  spawnBurst(hitPos, 0xcfe8ff, 5 + u * 3, 3.8 + u * 1.0, { grav: 0, size: 1.0 + u * 0.1 });
  spawnHitSparks(hitPos, new THREE.Vector3(Math.sin(P.yaw), 0, Math.cos(P.yaw)), 0xbfe4ff, 4 + u * 2);
  if (u >= 1) spawnFxRing(hitPos, { color: 0xffffff, r0: 0.1, r1: 0.65 + u * 0.25, dur: 0.18, yOff: 0.02, delay: 0.02, opacity: 0.5 + u * 0.08 });
  if (u >= 1) spawnP(hitPos.x, hitPos.y, hitPos.z, 0, 0, 0, 0.15, 4.5 + u * 0.8, 0xffffff, 0, 0, 0.7 + u * 0.07);
}

function perfectParry(srcPos, dmg, kb, opts) {
  /* v9/v11: 전용 키(K·L·F / ⚔️) = 검으로 막기(가드).
     타이밍 창 안에서 적 공격 1회를 무피해로 막아낸다. 기본 보상은 없다(마나·긴 경직·자동 반격·충격파 없음).
     공중 방어(점프 중)도 처음부터 가능하고, p1~p4 성장으로 방어 마나 회수(+4) · 공중 방어 체공/재도약 보너스 · 반사 피해 강화가 단계적으로 열린다. */
  opts = opts || {};
  const airGuard = (!P.grounded || P.guardAir);       /* v11: 공중 방어 - 기본 해금 */
  const airBonus = airGuard && SK.airParry;          /* p2+/유물: 히트스톱 + 체공 + 소폭 재도약(vy 6.5) + 이중 도약 리셋 */
  /* v14: 방어 패링 성공 — 들어온 이 1타만 무피해로 막는다. 잔여 무적(i-frame)은 남기지 않는다(0.00초).
     쿨다운은 성공 시점부터 다시 1.0초. */
  P.parryUsed = true; P.parryFlash = 0.42;
  P.guardReadyAt = Math.max(P.guardReadyAt, state.realTime + PARRY_CD);
  P.parryStreak = (state.realTime - stats.lastParryT < 3.5) ? P.parryStreak + 1 : 1;
  stats.lastParryT = state.realTime;
  stats.parries++; stats.streak = P.parryStreak; stats.bestStreak = Math.max(stats.bestStreak, P.parryStreak);
  const hitPos = new THREE.Vector3(P.pos.x + Math.sin(P.yaw) * 0.85, P.pos.y + 1.2, P.pos.z + Math.cos(P.yaw) * 0.85);
  spawnGuardSpark(hitPos);
  /* 담백한 피드백: 짧은 히트스톱 + 작은 카메라 펀치 + '챙' 사운드 */
  state.hitstop = Math.max(state.hitstop, 0.06);
  state.camShake = Math.max(state.camShake, 0.34);
  cameraPunch(srcPos ? new THREE.Vector3(P.pos.x - srcPos.x, 0, P.pos.z - srcPos.z) : new THREE.Vector3(Math.sin(P.yaw), 0, Math.cos(P.yaw)), 0.34);
  sfx('parry'); flashParry();
  popup(airGuard ? '공중 방어!' : '방어!', P.pos.clone().add(new THREE.Vector3(0, 2.2, 0)), 'parry');
  /* p1 성장 보상: 방어 성공 시 마나 +4 (기본 0) */
  if (SK.guardManaGain > 0) {
    P.mana = Math.min(P.maxMana, P.mana + SK.guardManaGain);
    popup('+' + SK.guardManaGain + ' 마나', P.pos.clone().add(new THREE.Vector3(0, 2.6, 0)), 'mana');
  }
  /* v11: 타이밍 칼 막기 성공 — 근접 공격자(몹·보스)를 뚜렷하게 뒤로 밀어내고 짧게 경직시킨다. 투사체(opts.orb)는 아래에서 반사만. */
  {
    const srcE = opts.src && opts.src.alive ? opts.src : null;
    if (srcE && !opts.orb && srcE.kind !== 'dummy') {
      const sd = Math.hypot(srcE.pos.x - P.pos.x, srcE.pos.z - P.pos.z);
      const reach = srcE.kind === 'boss' ? 8.5 : 6.5;
      if (sd <= reach) {
        /* v14: 기본 방어 패링은 상대 기절/경직 0.00초 — 약한 넉백 · 팅 소리 · 스파크만.
           후반 스킬(p4 수호자의 분노)을 해금하면 그때만 짧은 경직(+0.15초)이 붙는다. */
        if (SK.parryStun > 0) { const pst = srcE.kind === 'boss' ? Math.min(SK.parryStun, 0.08) : SK.parryStun; stunEnemy(srcE, pst, P.pos); }
        parryKnockback(srcE, 6.5, 0xbfe4ff);   /* v13: 가드 패링 넉백 16 → 6.5 (약 40%) — 연출은 유지, 밀려나는 거리만 축소 */
        sfx('knock'); state.camShake = Math.max(state.camShake, 0.45);
        stats.parryKnockbacks = (stats.parryKnockbacks || 0) + 1;
      }
    }
  }
  updateParryHUD(true);
  if (airGuard) {
    stats.airParries = (stats.airParries || 0) + 1;
    if (airBonus) {
      /* v11: p2+/유물 해금 보너스 — 짧은 히트스톱 + 체공(air hang) + 소폭 재도약(vy 6.5, 이중 도약 리셋) */
      P.guardAir = false;
      P.state = 'move'; P.stateT = 0;
      P.grounded = false; P.gliding = false; P.airTime = 0; P.usedDoubleJump = false;
      P.vy = Math.max(P.vy, 6.5);
      P.airHangT = 0.34;
      P.vel.multiplyScalar(0.2);
      state.hitstop = Math.max(state.hitstop, 0.14);
      spawnFxRing(new THREE.Vector3(P.pos.x, P.pos.y + 0.1, P.pos.z), { color: 0x9fe8ff, r0: 0.4, r1: 3.2, dur: 0.34, yOff: 0.05, opacity: 0.85 });
      spawnBurst(new THREE.Vector3(P.pos.x, P.pos.y + 0.9, P.pos.z), 0xbfe8ff, 12, 5.2, { grav: 0.3, size: 1.25 });
    } else {
      /* v11: 기본 공중 방어 — 무피해만, 반등·체공 보너스 없음 (v14: 잔여 무적 없음) */
      P.guardAir = false;
    }
  }
  /* 투사체(마력구)는 튕겨낸다 — 기본 반사, p2~p4에서 반사 피해가 커진다 */
  if (opts.orb && opts.orb.alive) reflectOrb(opts.orb, opts.src && opts.src.alive ? opts.src : null);
  P.riposteReady = 0; P.riposteTarget = null; P.autoRiposteAt = 0;
  /* v14: 방어 패링은 이 1타로 끝 — 가드 자세를 내리고(후딜 없음) 잔여 무적 0. 후속 타격은 그대로 피격된다 */
  if (!airGuard) { P.state = 'move'; P.stateT = 0; P.guardReleaseAt = 0; }
  P.hurtKb.set(0, 0, 0);
  return false;
}

/* ------------------------------ v9: 칼날 클래시 (Hollow Knight 식 공격 맞받아치기) ------------------------------ */
const CLASH_HITSTOP = 0.16;    /* v13: 짧지만 묵직하게 느껴지는 히트스톱 (연출 강화) */
const CLASH_LOCK = 0.8;        /* v12: 클래시 성공 직후 내부 쿨다운 0.8초 — X 연타로 연속 공격을 모두 무효화하는 꼼수 방지 */
const CLASH_WINDOW = 0.10;     /* v12: 칼날 클래시 판정은 칼을 휘두르는 초반 핵심 프레임(약 0.10초)만 */
const CLASH_AIR_WINDOW = 0.09;
const CLASH_BOSS_STAGGER = 0.03;   /* v13: 보스는 사실상 경직 없이 공격 1회만 무피해로 튕겨낸다 */

function spawnClashBurst(hitPos) {
  /* v9/v11: 칼날 클래시 — 백금/황금 십자 스파크(불꽃 스파크는 클래시 전용).
     기본(투자 0)은 절제된 소규모 섬광, 스킬·유물 투자(combatUpgradeLevel 0~3)에 따라 광선·불꽃·링이 단계적으로 커지고 화려해진다. */
  const u = combatUpgradeLevel();
  const yaw = P.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw), cx = Math.cos(yaw), cz = -Math.sin(yaw);
  /* 십자 축(전후 · 좌우 · 상하)으로 곧게 뻗는 백금 광선 */
  const rays = 4 + u * 2;                       /* v13: 4 → 6 → 8 → 10 (기본부터 화려하게) */
  for (let k = 0; k < rays; k++) {
    const s = (k % 2 ? 1 : -1) * (0.42 + k * 0.085 + u * 0.02);
    const col = (k % 3 === 0 && u >= 1) ? 0xffe27a : 0xf2f8ff;
    const pw = 15 + u * 4;
    spawnP(hitPos.x, hitPos.y, hitPos.z, fx * s * pw, 0, fz * s * pw, 0.22 + u * 0.015, 1.15 + u * 0.14, col, 0, 3.4, 1);
    spawnP(hitPos.x, hitPos.y, hitPos.z, cx * s * pw, 0, cz * s * pw, 0.22 + u * 0.015, 1.15 + u * 0.14, col, 0, 3.4, 1);
    if (u >= 2) spawnP(hitPos.x, hitPos.y, hitPos.z, 0, s * (14 + u * 3), 0, 0.2 + u * 0.02, 1.05 + u * 0.13, col, 0, 3.4, 1);
  }
  /* 대각선 황금 불꽃 + 백금 파편 (클래시 전용 불꽃 스파크) */
  const diag = 8 + u * 4;                       /* v13: 8 → 12 → 16 → 20 */
  for (let i = 0; i < diag; i++) {
    const a = (i / diag) * TAU + 0.2;
    const sp = rand(3.5 + u * 1.2, 6.5 + u * 2.6);
    spawnP(hitPos.x, hitPos.y, hitPos.z, Math.cos(a) * sp, rand(-2.0, 2.6 + u * 0.6), Math.sin(a) * sp, rand(0.18 + u * 0.01, 0.32 + u * 0.04), rand(0.75 + u * 0.05, 1.25 + u * 0.12), i % 3 === 0 ? 0xffd45a : 0x9fdcff, 4.0, 3.0, 1);
  }
  spawnBurst(hitPos, 0xffe27a, 5 + u * 4, 4.6 + u * 1.5, { grav: 0, size: 1.05 + u * 0.14 });
  spawnBurst(hitPos, 0xffffff, 4 + u * 2, 3.4 + u * 0.9, { grav: 0, size: 1.0 + u * 0.1 });
  /* 팽창 링 + 중앙 섬광 */
  spawnFxRing(hitPos, { color: 0xffe27a, r0: 0.16, r1: 1.8 + u * 0.7, dur: 0.26 + u * 0.02, yOff: 0.0, opacity: 0.7 + u * 0.1 });
  spawnFxRing(hitPos, { color: 0xf4fbff, r0: 0.12, r1: 1.25 + u * 0.35, dur: 0.22, yOff: 0.02, delay: 0.02, opacity: 0.9 });
  spawnP(hitPos.x, hitPos.y, hitPos.z, 0, 0, 0, 0.16 + u * 0.012, 5.2 + u * 1.6, 0xffffff, 0, 0, 0.75 + u * 0.08);
  spawnP(hitPos.x, hitPos.y, hitPos.z, 0, 0, 0, 0.18, 5.6 + u * 1.2, 0xffe9a8, 0, 0, 0.7 + u * 0.06);
}

function playerSlashActive() {
  /* v12: 칼날이 살아 있는 클래시 판정 창 — 휘두르는 초반 핵심 프레임만(0.10s 내외).
     예전처럼 공격 모션 거의 전체(0.27~0.40s)를 덮지 않으므로 대층 휘둘러도 다 씹히지 않는다. */
  if (P.state === 'attack') return P.stateT <= (P.attackStep === 2 ? CLASH_WINDOW + 0.01 : CLASH_WINDOW);
  if (P.state === 'airattack') return P.stateT <= CLASH_AIR_WINDOW;
  return false;
}

function slashFacesSource(srcPos) {
  if (P.state === 'attack' && P.attackStep === 2) return true;   /* 3타 회전 베기는 사방을 친다 */
  const dx = srcPos.x - P.pos.x, dz = srcPos.z - P.pos.z, d = Math.hypot(dx, dz);
  if (d < 1e-4) return true;
  return (dx * Math.sin(P.yaw) + dz * Math.cos(P.yaw)) / d > 0.1;   /* 정면(±84°) 충돌만 */
}

function clashReachOf(src) {
  const base = P.state === 'airattack' ? AIR_RANGE : (P.state === 'attack' && P.attackStep === 2 ? 3.05 : 2.45);
  const rad = src && src.radius ? Math.min(1.6, src.radius) * 0.65 : 0.45;
  return base * SK.rangeMult + rad + 0.9;
}

function enemySlashClashReady(e) {
  /* 적 공격의 텔레그래프 막바지 — 이때 칼을 맞부딪치면 칼날 클래시. v12: 마지막 약 0.10초의 핵심 프레임으로 축소 */
  if (!e || !e.alive) return false;
  const k = e.kind;
  if (k === 'slime') return e.dashState === 1 && e.dashT <= 0.10;        /* 돌진 직전 막바지 */
  if (k === 'wolf') return e.state === 'windup' && e.stateT >= e.windupDur - 0.10;
  if (k === 'guardian') return e.state === 'windup' && e.stateT >= e.windupDur - 0.10;
  if (k === 'boss') {
    if (e.state === 'sweep') return e.stateT >= 0.46 && e.stateT <= 0.62;    /* 첫 타격 순간(0.56) 전후 */
    if (e.state === 'slam') return e.stateT >= 0.62 && e.stateT <= 0.80;     /* 충격파 발생 순간(0.72) 전후 */
    if (e.state === 'charge') return e.stateT >= 0.48 && e.stateT <= 0.64;   /* 돌진 개시 순간(0.58) 전후 */
    if (e.state === 'orbs') return e.stateT >= 0.47 && e.stateT <= 0.63;     /* 마력구 발사 순간(0.55) 전후 */
  }
  return false;
}

function canSwordClash(srcPos, opts) {
  /* 피격 직전 판정: 공격 모션 중 + 정면 + 사거리 안이면 칼날 클래시로 전환 */
  opts = opts || {};
  if (!state.started || P.state === 'dead') return false;
  if (opts.atk === 'touch') return false;                 /* 몸통 접촉은 쳐낼 수 없다 — 진짜 '공격'만 맞받아친다 */
  if (state.realTime < (P.clashLockT || 0)) return false;
  if (!playerSlashActive()) return false;
  if (!slashFacesSource(srcPos)) return false;
  const wave = opts.atk === 'shock' || opts.atk === 'slam';   /* 충격파는 링 접촉 시점에 이미 사거리 안 */
  if (!wave) {
    const d = Math.hypot(srcPos.x - P.pos.x, srcPos.z - P.pos.z);
    if (d > clashReachOf(opts.src)) return false;
  }
  return true;
}

function swordClash(srcPos, srcEnemy, opts) {
  /* v9/v12: 할로우 나이트 식 칼날 클래시 — 적 공격 1회를 무피해로 씹어내고 '챙!' 튕겨낸다.
     기본: 보너스 대미지 없음 · 일반 몹 경직 0.22s · 보스는 0.12s 튕김만 · 투사체 반사.
     성공 후 0.8초 내부 쿨다운(연타 무효화 방지). 성장 시: 마나 회수(p1) · 공중 체공/재도약(p2) · 충격파(p3) */
  opts = opts || {};
  P.clashLockT = state.realTime + CLASH_LOCK;
  const airborne = P.state === 'airattack' || !P.grounded;
  const airClash = airborne;                      /* v11: 공중 칼날 클래시(점프 패링) - 기본 해금 */
  const airBonus = airborne && SK.airParry;       /* p2+/유물 보너스: 체공·소폭 재도약(vy 6.4)·이중 도약 리셋 */
  P.invuln = Math.max(P.invuln, 0.5);
  P.parryFlash = 0.42;
  stats.clashes = (stats.clashes || 0) + 1;
  const hitPos = new THREE.Vector3(P.pos.x + Math.sin(P.yaw) * 0.95, P.pos.y + 1.25, P.pos.z + Math.cos(P.yaw) * 0.95);
  if (opts.orb && opts.orb.alive) hitPos.set(opts.orb.pos.x, opts.orb.pos.y, opts.orb.pos.z);
  spawnClashBurst(hitPos);
  state.hitstop = Math.max(state.hitstop, CLASH_HITSTOP);
  state.camShake = Math.max(state.camShake, 0.8);
  state.camZoom = Math.min(0.3, state.camZoom + 0.16);
  cameraPunch(srcPos ? new THREE.Vector3(P.pos.x - srcPos.x, 0, P.pos.z - srcPos.z) : new THREE.Vector3(Math.sin(P.yaw), 0, Math.cos(P.yaw)), 0.85);
  sfx('clash'); flashParry();
  /* v13: 클래시 전용 백금 십자 섬광 — 짧게 번쩍이는 2겹 스타 플래시 (원호 이펙트와 별개로 화면에서 확 터진다) */
  spawnFxRing(new THREE.Vector3(hitPos.x, hitPos.y + 0.05, hitPos.z), { color: 0xf2f8ff, r0: 0.15, r1: 2.6, dur: 0.22, yOff: 0, opacity: 0.95 });
  spawnFxRing(new THREE.Vector3(hitPos.x, hitPos.y + 0.05, hitPos.z), { color: 0xffe27a, r0: 0.1, r1: 1.7, dur: 0.28, yOff: 0.03, delay: 0.03, opacity: 0.9 });
  popup(airClash ? '공중 칼날 클래시!' : '칼날 클래시!', P.pos.clone().add(new THREE.Vector3(0, 2.25, 0)), 'parry');
  /* p1 성장 보상: 클래시 성공 시 마나 +8 (기본 0) */
  if (SK.clashManaGain > 0) {
    P.mana = Math.min(P.maxMana, P.mana + SK.clashManaGain);
    popup('+' + SK.clashManaGain + ' 마나', P.pos.clone().add(new THREE.Vector3(0, 2.62, 0)), 'mana');
  }
  updateParryHUD(true);
  if (airClash) stats.airClashes = (stats.airClashes || 0) + 1;
  if (airBonus) {
    /* v11: p2+/유물 보너스 — 짧은 히트스톱 + 체공 + 소폭 재도약(이중 도약 리셋) */
    P.state = 'move'; P.stateT = 0;
    P.grounded = false; P.gliding = false; P.airTime = 0; P.usedDoubleJump = false;
    P.vy = Math.max(P.vy, 4.6);   /* v13: 공중 클래시 보강은 소폭만 (6.4 → 4.6) */
    P.airHangT = 0.2;
    P.vel.multiplyScalar(0.2);
    state.hitstop = Math.max(state.hitstop, 0.16);
    P.invuln = Math.max(P.invuln, 0.55);
    spawnFxRing(new THREE.Vector3(P.pos.x, P.pos.y + 0.1, P.pos.z), { color: 0xbfe8ff, r0: 0.4, r1: 3.2, dur: 0.34, yOff: 0.05, opacity: 0.85 });
    spawnFxRing(new THREE.Vector3(P.pos.x, P.pos.y + 1.0, P.pos.z), { color: 0xffe27a, r0: 0.2, r1: 2.0, dur: 0.24, yOff: 0.0, opacity: 0.9 });
    spawnBurst(new THREE.Vector3(P.pos.x, P.pos.y + 0.9, P.pos.z), 0xdff2ff, 12, 5.2, { grav: 0.3, size: 1.25 });
  }
  if (srcEnemy && srcEnemy.alive && srcEnemy.kind !== 'dummy' && !opts.orb) {
    const d = Math.hypot(srcEnemy.pos.x - P.pos.x, srcEnemy.pos.z - P.pos.z);
    if (d <= clashReachOf(srcEnemy) + 0.15) {
      /* 짧은 경직 + 반동 (자동 보너스 대미지 없음 — 후속타는 플레이어가 직접). v12: 일반 몹 0.22s(스킬로 소폭 상승), 보스는 0.12s 튕김만 — 공격 1회만 겨우 튕겨낸다. 적을 밀어내지 않는다 */
      const stagger = srcEnemy.kind === 'boss' ? CLASH_BOSS_STAGGER : (SK.clashStagger || 0.04);
      stunEnemy(srcEnemy, stagger, P.pos);
      if (progress.relics.frost) {
        /* ❄️ 서리 심장(유물): 클래시 시 적을 냉기로 조금 더 묶는다 (보스는 아주 짧게) */
        srcEnemy.stunT += srcEnemy.kind === 'boss' ? 0.02 : 0.10;   /* v13: 유물 동결 경직도 소폭만 */
        spawnFxRing(new THREE.Vector3(srcEnemy.pos.x, srcEnemy.pos.y + 0.1, srcEnemy.pos.z), { color: 0x9fe0ff, r0: 0.4, r1: 3.0, dur: 0.32, yOff: 1.0, opacity: 0.9 });
        popup('❄️ 동결!', new THREE.Vector3(srcEnemy.pos.x, srcEnemy.pos.y + (srcEnemy.kind === 'boss' ? 4.2 : 2.6), srcEnemy.pos.z), 'parry');
      }
    }
  }
  /* 투사체(마력구) 반사 — p2~p4에서 피해가 커진다 */
  if (opts.orb && opts.orb.alive) reflectOrb(opts.orb, srcEnemy && srcEnemy.alive ? srcEnemy : null);
  /* p3 성장 보상: 클래시 성공 시 주변 황금 충격파 */
  if (SK.clashShock) parryShockwave();
  P.riposteReady = 0; P.riposteTarget = null; P.autoRiposteAt = 0;
  P.hurtKb.set(0, 0, 0);
  return false;
}

function guardedHit(dmg, srcPos, kb, opts) {
  opts = opts || {};
  const reduced = Math.max(1, Math.round(dmg * GUARD_DMG_MULT * (progress.relics.kraken ? 0.7 : 1)));
  const cost = (18 + dmg * 2.5) * SK.guardCostMult;
  P.stamina = Math.max(0, P.stamina - cost); P.staminaDelay = 0.9;
  const dx = P.pos.x - srcPos.x, dz = P.pos.z - srcPos.z, d = Math.hypot(dx, dz) || 1;
  const nx = dx / d, nz = dz / d;
  P.hurtKb.set(nx * kb * 0.5, 0, nz * kb * 0.5);
  moveEntity(P.pos, nx * 0.32, nz * 0.32, P.radius);
  const guardPos = new THREE.Vector3(P.pos.x + nx * -0.55, P.pos.y + 1.15, P.pos.z + nz * -0.55);
  if (P.stamina <= 0) {
    // guard break: sword knocked aside, heavy damage + stagger
    P.stamina = 0;
    const heavy = Math.max(1, Math.round(dmg * 0.75));
    P.hp = Math.max(0, P.hp - heavy);
    updateHearts(); flashHurt();
    popup('-' + heavy, P.pos.clone().add(new THREE.Vector3(0, 1.95, 0)), 'hurt');
    P.state = 'hurt'; P.stateT = 0; P.guardBrokenT = 0.9; P.guardReleaseAt = 0;
    P.invuln = 0.65; P.staminaDelay = 1.0;
    sfx('guardbreak'); flashBar(staminaBar);
    popup('가드 브레이크!', P.pos.clone().add(new THREE.Vector3(0, 2.4, 0)), 'hurt');
    state.camShake = Math.max(state.camShake, 0.55); state.hitstop = Math.max(state.hitstop, 0.06);
    spawnBurst(guardPos, 0xffd27a, 18, 5.5, { size: 1.35 });
    spawnHitSparks(guardPos, new THREE.Vector3(-nx, 0, -nz), 0xffd27a, 10);
    hideSlashes();
    if (P.hp <= 0) die();
    return true;
  }
  P.hp = Math.max(0, P.hp - reduced);
  P.invuln = 0.55;
  stats.guards++;
  state.camShake = Math.max(state.camShake, 0.32);
  state.hitstop = Math.max(state.hitstop, 0.045);
  cameraPunch(new THREE.Vector3(-nx, 0, -nz), 0.3);
  sfx('guardhit');
  popup('-' + reduced, P.pos.clone().add(new THREE.Vector3(0, 1.95, 0)), 'hurt');
  spawnBurst(guardPos, 0x9fd8ff, 12, 4.0, { size: 1.15 });
  spawnHitSparks(guardPos, new THREE.Vector3(-nx, 0, -nz), 0xbfe4ff, 9);
  spawnFxRing(new THREE.Vector3(P.pos.x, floorY(P.pos.x, P.pos.z), P.pos.z), { color: 0x9fd8ff, r0: 0.3, r1: 2.0, dur: 0.25, yOff: 0.12, opacity: 0.7 });
  updateHearts();
  if (P.hp <= 0) { P.hp = 0; updateHearts(); die(); }
  return true;
}

function damagePlayer(dmg, srcPos, kb, opts) {
  opts = opts || {};
  if (!state.started || P.state === 'dead') return false;
  if (P.state === 'roll' && P.stateT > 0.03 && P.stateT < 0.35) {
    if (!P.dodgeShown || state.realTime - P.dodgeShown > 0.5) {
      P.dodgeShown = state.realTime;
      popup('회피!', P.pos.clone().add(new THREE.Vector3(0, 1.9, 0)), 'dodge');
      spawnBurst(P.pos, 0xbff4ff, 8, 3.0, { grav: 0, size: 1.1 });
      sfx('dodge');
      P.stamina = Math.min(P.maxStamina, P.stamina + 14);
    }
    return false;
  }
  if (P.invuln > 0) return false;
  // ---- v9: 칼날 클래시 — 공격(J·Z/⚔️) 휘두르는 중 적 공격/마력구와 정면 충돌하면 피해를 씹어내고 '챙!' 튕겨낸다 ----
  if (canSwordClash(srcPos, opts)) return swordClash(srcPos, opts.src && opts.src.alive ? opts.src : null, opts);
  // ---- sword guard: guard window -> pure guard block (no reward), otherwise chip guard ----
  if (P.state === 'guard') {
    const sinceRaise = state.realTime - P.guardStart;
    if (sinceRaise <= parryWindowNow(P.pos.x, P.pos.z) && !P.parryUsed) return perfectParry(srcPos, dmg, kb, opts);
    return guardedHit(dmg, srcPos, kb, opts);
  }
  P.hp = Math.max(0, P.hp - dmg);
  P.invuln = 1.0;
  const dx = P.pos.x - srcPos.x, dz = P.pos.z - srcPos.z, d = Math.hypot(dx, dz) || 1;
  P.hurtKb.set(dx / d * kb, 0, dz / d * kb);
  if (P.state !== 'roll') { P.state = 'hurt'; P.stateT = 0; }
  state.camShake = Math.max(state.camShake, 0.5);
  cameraPunch(new THREE.Vector3(-dx / d, 0, -dz / d), 0.5);
  state.hitstop = Math.max(state.hitstop, 0.06);
  sfx('hurt'); flashHurt(); updateHearts();
  popup('-' + dmg, P.pos.clone().add(new THREE.Vector3(0, 1.95, 0)), 'hurt');
  spawnBurst(new THREE.Vector3(P.pos.x, P.pos.y + 1.0, P.pos.z), 0xff6b81, 12, 4.5, { size: 1.2 });
  if (progress.relics.sky) {
    /* 🌩️ 폭풍의 가호: 피격 시 폭풍 충격파로 주변 적 반격 */
    spawnFxRing(new THREE.Vector3(P.pos.x, P.pos.y + 0.1, P.pos.z), { color: 0xffe08a, r0: 0.5, r1: 5.2, dur: 0.34, yOff: 1.0, opacity: 0.9 });
    spawnBurst(new THREE.Vector3(P.pos.x, P.pos.y + 1.0, P.pos.z), 0xffe08a, 14, 6, { grav: 0, size: 1.3 });
    for (let i = 0; i < enemies.length; i++) {
      const en = enemies[i]; if (!en.alive || en.kind === 'dummy') continue;
      if (en.kind === 'boss' && (en.state === 'dormant' || en.state === 'wake')) continue;
      const dd = Math.hypot(en.pos.x - P.pos.x, en.pos.z - P.pos.z);
      if (dd < 5.2) { const dn = new THREE.Vector3((en.pos.x - P.pos.x) / (dd || 1), 0, (en.pos.z - P.pos.z) / (dd || 1)); hitEnemy(en, Math.round(6 + (progress.atkBonus || 0) * 20 + (progress.swordLv || 0) * 2), dn, 0, false, {});   /* v13: 원거리 넉백 0 */ }
    }
  }
  hideSlashes();
  if (P.hp <= 0) die();
  return true;
}
function die() {
  if (P.state === 'dead') return;
  P.state = 'dead'; P.stateT = 0;
  state.slowmo = 0.8; state.camShake = 0.6;
  setTimeout(function () { if (P.state === 'dead') defeatOverlay.classList.remove('hidden'); }, 900);
}

/* ------------------------------ v4: active skills — 초승달 검기 · 폭풍 회전 참격 · 천공 낙하 강타 ------------------------------ */
const bladeWaves = [];
const skillFx = { light1: null, light2: null, pillar: null, pillarT: 0, pillarDur: 0, pillarR: 1 };
(function initSkillFx() {
  skillFx.light1 = new THREE.PointLight(0x9ff2ff, 0, 15, 2); scene.add(skillFx.light1);
  skillFx.light2 = new THREE.PointLight(0xffe27a, 0, 18, 2); scene.add(skillFx.light2);
  const pg = new THREE.CylinderGeometry(1, 1.5, 1, 22, 1, true);
  const pm = new THREE.MeshBasicMaterial({ color: 0xffdc7a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  skillFx.pillar = new THREE.Mesh(pg, pm); skillFx.pillar.visible = false; skillFx.pillar.renderOrder = 8; scene.add(skillFx.pillar);
})();

function parryShockwave() {
  /* v9: p3 '반사 충격파' 스킬 해금 시 칼날 클래시 성공에만 발동 */
  const radius = 4.8;
  spawnFxRing(new THREE.Vector3(P.pos.x, P.pos.y, P.pos.z), { color: 0xffd86b, r0: 0.5, r1: radius, dur: 0.45, yOff: 0.12, opacity: 0.62 });
  spawnFxRing(new THREE.Vector3(P.pos.x, P.pos.y, P.pos.z), { color: 0xfff6d8, r0: 0.3, r1: radius * 0.7, dur: 0.32, yOff: 0.16, opacity: 0.55, delay: 0.04 });
  spawnBurst(new THREE.Vector3(P.pos.x, P.pos.y + 1.2, P.pos.z), 0xffd86b, 10, 6.0, { grav: 0, size: 1.1 });
  const dmg = Math.round(10 * SK.atkMult * (hasSkill('p4') ? 1.5 : 1));
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i]; if (!e.alive) continue;
    if (e.kind === 'boss' && (e.state === 'dormant' || e.state === 'wake')) continue;
    const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, d = Math.hypot(dx, dz);
    if (d > radius + e.radius || Math.abs(e.pos.y - P.pos.y) > 4.5) continue;
    const dir = new THREE.Vector3(dx / (d || 1), 0, dz / (d || 1));
    hitEnemy(e, dmg, dir, 0, false, {});   /* v13: 반사 충격파(원거리) 넉백 0 */
    spawnHitSparks(new THREE.Vector3(e.pos.x, e.pos.y + 1.2, e.pos.z), dir, 0xffd86b, 8);
  }
  for (let i = 0; i < pots.length; i++) { const pot = pots[i]; if (!pot.alive) continue; if (Math.hypot(pot.x - P.pos.x, pot.z - P.pos.z) < radius) breakPot(pot, new THREE.Vector3(Math.sin(P.yaw), 0, Math.cos(P.yaw))); }
  for (let i = 0; i < hazards.length; i++) { const h = hazards[i]; if (h.type === 'orb' && h.alive && Math.hypot(h.pos.x - P.pos.x, h.pos.z - P.pos.z) < radius) destroyOrb(h); }
  state.camShake = Math.max(state.camShake, 0.45);
}
function useActiveSkill(n) {
  if (!state.started || P.state === 'dead' || isModalOpen()) return false;
  if (n === 1) return doBladeWave();
  if (n === 2) return doWhirlwind();
  if (n === 3) return doSkybreaker();
  if (n === 4) return doStarfall();
  return false;
}
function doBladeWave() {
  if (!SK.waveUnlocked) { sfx('deny'); popup('스킬 트리에서 해금 (T)', P.pos.clone().add(new THREE.Vector3(0, 2.3, 0)), 'dodge'); return false; }
  if (!P.grounded || P.state !== 'move') return false;
  if (P.cd1 > 0.05) { sfx('deny'); return false; }
  if (P.stamina < 15) { flashBar(staminaBar); sfx('deny'); return false; }
  P.stamina -= 15; P.staminaDelay = 0.45;
  P.state = 'cast'; P.stateT = 0; P.castDone = false; P.castKind = 'wave'; P.guardReleaseAt = 0;
  hideSlashes();
  if (P.inputDir.lengthSq() > 0.001) { P.targetYaw = Math.atan2(P.inputDir.x, P.inputDir.z); P.yaw = P.targetYaw; }
  return true;
}
function fireBladeWave() {
  const tp = SK.bladePts;
  const sc = 0.86 + 0.11 * tp;
  const speed = 27 + tp * 0.9;
  const dmgBase = Math.round((26 + 4 * tp) * SK.atkMult * SK.waveMult);
  const maxPierce = SK.waveTriple ? 8 : 6;
  const dirs = [0];
  if (SK.waveTriple) dirs.push(-0.27, 0.27);
  for (let k = 0; k < dirs.length; k++) {
    const yaw = P.yaw + dirs[k];
    const dir = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const g = new THREE.Group();
    const matMain = new THREE.MeshBasicMaterial({ color: k === 0 ? 0x6fe2ff : 0x52c8f2, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const matCore = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const matHalo = new THREE.MeshBasicMaterial({ color: 0x2fa8e8, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const mainG = new THREE.RingGeometry(0.62, 1.5, 28, 1, Math.PI * 0.5 - 1.1, 2.2);
    const coreG = new THREE.RingGeometry(1.28, 1.62, 28, 1, Math.PI * 0.5 - 1.02, 2.04);
    const haloG = new THREE.RingGeometry(1.5, 2.25, 28, 1, Math.PI * 0.5 - 1.2, 2.4);
    g.add(new THREE.Mesh(haloG, matHalo));
    g.add(new THREE.Mesh(mainG, matMain));
    g.add(new THREE.Mesh(coreG, matCore));
    const gl = glowSprite(k === 0 ? 0x8fe6ff : 0x6fd0ff, 1.9, 0.26); g.add(gl);
    g.position.set(P.pos.x + dir.x * 1.0, P.pos.y + 1.05, P.pos.z + dir.z * 1.0);
    g.rotation.y = yaw;
    g.scale.setScalar(sc);
    scene.add(g);
    bladeWaves.push({ group: g, dir: dir, speed: speed, life: 0, maxLife: 1.18, hitSet: new Set(), pierce: 0, maxPierce: maxPierce, dmg: dmgBase, explode: SK.waveTriple, sc: sc, mats: [matMain, matCore, matHalo], glow: gl, geos: [mainG, coreG, haloG], tp: tp, slot: k });
  }
  sfx('bladewave');
  state.camShake = Math.max(state.camShake, 0.32);
  cameraPunch(new THREE.Vector3(Math.sin(P.yaw), 0, Math.cos(P.yaw)), 0.42);
  state.camZoom = Math.min(0.2, state.camZoom + 0.08);
  P.cd1 = 1.15 * SK.activeCdMult;
  spawnBurst(new THREE.Vector3(P.pos.x + Math.sin(P.yaw) * 1.1, P.pos.y + 1.05, P.pos.z + Math.cos(P.yaw) * 1.1), 0x7fe4ff, 9 + tp, 4.0, { grav: 0, size: 1.05 });
  skillFx.light1.position.set(P.pos.x + Math.sin(P.yaw) * 1.6, P.pos.y + 1.4, P.pos.z + Math.cos(P.yaw) * 1.6);
  skillFx.light1.color.setHex(0x7fe4ff); skillFx.light1.intensity = 0.45 + 0.05 * tp;
}
function spawnBladeExplosion(pos, tp, exclude) {
  const rad = 2.6 + 0.22 * tp;
  spawnFxRing(new THREE.Vector3(pos.x, pos.y + 0.05, pos.z), { color: 0xffd86a, r0: 0.3, r1: rad * 1.25, dur: 0.34, yOff: 0.12, opacity: 0.62 });
  spawnFxRing(new THREE.Vector3(pos.x, pos.y + 0.05, pos.z), { color: 0x6fe2ff, r0: 0.2, r1: rad * 0.85, dur: 0.28, yOff: 0.16, opacity: 0.55, delay: 0.03 });
  spawnBurst(new THREE.Vector3(pos.x, pos.y + 1.0, pos.z), 0xffd86a, 8 + tp, 5.5, { grav: 2, size: 1.15 });
  spawnBurst(new THREE.Vector3(pos.x, pos.y + 1.0, pos.z), 0x6fe2ff, 5 + tp, 4.2, { grav: 0, size: 1.0 });
  state.camShake = Math.max(state.camShake, 0.3);
  const dmg = Math.round(12 * SK.atkMult);
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i]; if (!e.alive || e === exclude) continue;
    if (e.kind === 'boss' && (e.state === 'dormant' || e.state === 'wake')) continue;
    if (Math.abs(e.pos.y - pos.y) > 4.5) continue;
    const dx = e.pos.x - pos.x, dz = e.pos.z - pos.z, d = Math.hypot(dx, dz);
    if (d < rad + e.radius) hitEnemy(e, dmg, new THREE.Vector3(dx / (d || 1), 0, dz / (d || 1)), 0, false, {});   /* v13: 검기 폭발 넉백 0 */
  }
}
function updateBladeWaves(dt) {
  let lead = null;
  for (let i = bladeWaves.length - 1; i >= 0; i--) {
    const w = bladeWaves[i];
    w.life += dt;
    w.group.position.addScaledVector(w.dir, w.speed * dt);
    const pulse = 1 + Math.sin(w.life * 34 + w.slot) * 0.06;
    const grow = w.sc * (1 + w.life * 0.22) * pulse;
    w.group.scale.setScalar(grow);
    const k = clamp(1 - w.life / w.maxLife, 0, 1);
    w.mats[0].opacity = 0.72 * k; w.mats[1].opacity = 0.85 * Math.pow(k, 0.7); w.mats[2].opacity = 0.22 * k;
    w.glow.material.opacity = 0.26 * k;
    if (!lead) lead = w;
    const fx = w.dir.x, fz = w.dir.z, rx = fz, rz = -fx;
    const nP = 1 + (w.tp >= 3 ? 1 : 0);
    for (let q = 0; q < nP; q++) {
      const side = rand(-1.7, 1.7) * w.sc;
      spawnP(w.group.position.x + rx * side - fx * 0.5, w.group.position.y + rand(-1.25, 1.25) * w.sc, w.group.position.z + rz * side - fz * 0.5,
        -fx * rand(1, 4) + rand(-1, 1), rand(-0.4, 1.0), -fz * rand(1, 4) + rand(-1, 1), rand(0.22, 0.42), rand(0.8, 1.5), q % 3 === 0 ? 0xffffff : 0x8feaff, 0, 1.6, 0.9);
    }
    let dead = false;
    for (let j = 0; j < enemies.length; j++) {
      const e = enemies[j];
      if (!e.alive || w.hitSet.has(e)) continue;
      if (e.kind === 'boss' && (e.state === 'dormant' || e.state === 'wake')) continue;
      if (Math.abs(e.pos.y - (w.group.position.y - 1.05)) > 4.5) continue;
      const dx = e.pos.x - w.group.position.x, dz = e.pos.z - w.group.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 1.55 * w.sc + e.radius) {
        w.hitSet.add(e);
        const crit = Math.random() < 0.16;
        const dmg = Math.round(w.dmg * (crit ? 1.6 : 1));
        const dirN = w.dir.clone().normalize();
        hitEnemy(e, dmg, dirN, 0, crit, {});   /* v13: 초승달 검기(원거리) 넉백 0 */
        w.pierce++;
        const hy = e.kind === 'boss' ? 2.2 : e.kind === 'guardian' ? 1.5 : e.kind === 'wolf' ? 0.9 : 0.8;
        spawnHitSparks(new THREE.Vector3(e.pos.x, e.pos.y + hy, e.pos.z), dirN, 0x9ff2ff, 14 + w.tp * 2);
        spawnFxRing(new THREE.Vector3(e.pos.x, e.pos.y + 0.05, e.pos.z), { color: 0x9ff2ff, r0: 0.3, r1: 2.2, dur: 0.28, yOff: 0.1, opacity: 0.85 });
        state.hitstop = Math.max(state.hitstop, 0.04);
        state.camShake = Math.max(state.camShake, 0.22);
        sfx('wavecut');
        if (w.explode) spawnBladeExplosion(e.pos, w.tp + 2, e);
        if (w.pierce >= w.maxPierce) { dead = true; break; }
      }
    }
    if (!dead) {
      for (let j = 0; j < pots.length; j++) {
        const pot = pots[j]; if (!pot.alive) continue;
        if (Math.abs((pot.y || 0) - (w.group.position.y - 1.05)) > 4) continue;
        if (Math.hypot(pot.x - w.group.position.x, pot.z - w.group.position.z) < 1.5 * w.sc) { breakPot(pot, w.dir); w.pierce++; }
      }
      for (let j = 0; j < hazards.length; j++) {
        const h = hazards[j]; if (h.type !== 'orb' || !h.alive) continue;
        if (Math.hypot(h.pos.x - w.group.position.x, h.pos.z - w.group.position.z) < 1.6 * w.sc) { destroyOrb(h); w.pierce++; }
      }
    }
    if (w.life >= w.maxLife || dead) {
      spawnBurst(w.group.position, 0x8feaff, 8 + w.tp * 2, 4, { grav: 0, size: 1.1 });
      scene.remove(w.group);
      w.geos.forEach(function (g) { g.dispose(); });
      w.mats.forEach(function (m) { m.dispose(); });
      bladeWaves.splice(i, 1);
    }
  }
  if (lead) { skillFx.light1.position.set(lead.group.position.x, lead.group.position.y + 0.4, lead.group.position.z); skillFx.light1.intensity = Math.max(0, skillFx.light1.intensity - dt * 2.2); }
  else if (P.state !== 'whirl') skillFx.light1.intensity = Math.max(0, skillFx.light1.intensity - dt * 4);
}
function whirlRadius() { return 4.0 + 0.24 * SK.windPts; }
function doWhirlwind() {
  if (!SK.whirlUnlocked) { sfx('deny'); popup('스킬 트리에서 해금 (T)', P.pos.clone().add(new THREE.Vector3(0, 2.3, 0)), 'dodge'); return false; }
  if (!P.grounded || P.state !== 'move') return false;
  if (P.cd2 > 0.05) { sfx('deny'); return false; }
  if (P.stamina < 22) { flashBar(staminaBar); sfx('deny'); return false; }
  P.stamina -= 22; P.staminaDelay = 0.6;
  P.cd2 = 4.6 * SK.activeCdMult;
  P.state = 'whirl'; P.stateT = 0; P.whirlHit1 = false; P.whirlHit2 = false;
  P.vel.set(0, 0, 0);
  hideSlashes();
  const tp = SK.windPts;
  const R = whirlRadius();
  sfx('whirlwind');
  state.camZoom = Math.min(0.24, state.camZoom + 0.12);
  state.camShake = Math.max(state.camShake, 0.42);
  const rings = Math.min(5, 2 + tp);
  for (let i = 0; i < rings; i++) {
    spawnFxRing(new THREE.Vector3(P.pos.x, P.pos.y, P.pos.z), { color: i % 2 ? 0x35c4ff : 0x9fe8ff, r0: 0.6, r1: R * (0.85 + i * 0.1), dur: 0.42 + i * 0.04, yOff: 0.1 + (i % 3) * 0.3, opacity: 0.5 - i * 0.03, delay: i * 0.05 });
  }
  spawnFxRing(new THREE.Vector3(P.pos.x, P.pos.y, P.pos.z), { color: 0xffd86a, r0: 0.4, r1: R * 0.7, dur: 0.36, yOff: 0.16, opacity: 0.42, delay: 0.1 });
  spawnBurst(new THREE.Vector3(P.pos.x, P.pos.y + 1.1, P.pos.z), 0x6fe2ff, 9 + tp * 2, 5.8, { grav: 0, size: 1.1 });
  spawnBurst(new THREE.Vector3(P.pos.x, P.pos.y + 1.1, P.pos.z), 0xffd86a, 4 + tp, 4.2, { grav: 0, size: 0.95 });
  const n = 14 + tp * 3;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rand(-0.2, 0.2), rr = R * rand(0.35, 0.98);
    spawnP(P.pos.x + Math.cos(a) * rr, P.pos.y + rand(0.3, 1.8), P.pos.z + Math.sin(a) * rr, Math.cos(a + 1.5) * rand(4, 9), rand(-0.5, 1.5), Math.sin(a + 1.5) * rand(4, 9), rand(0.3, 0.6), rand(0.7, 1.2), i % 3 === 0 ? 0xd6fbff : i % 3 === 1 ? 0x5fd8ff : 0x4fc4ff, 0, 2.4, 0.85);
  }
  skillFx.light1.position.set(P.pos.x, P.pos.y + 1.6, P.pos.z); skillFx.light1.color.setHex(0x5fd8ff); skillFx.light1.intensity = 0.5 + 0.05 * tp;
  return true;
}
function doWhirlHit(phase) {
  const tp = SK.windPts;
  const R = whirlRadius();
  const dmgBase = Math.round((16 + 2.6 * tp) * SK.atkMult) * (phase === 2 ? 1.25 : 1);
  let hitAny = false;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i]; if (!e.alive) continue;
    if (e.kind === 'boss' && (e.state === 'dormant' || e.state === 'wake')) continue;
    const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, d = Math.hypot(dx, dz);
    if (d > R + e.radius || Math.abs(e.pos.y - P.pos.y) > 4.5) continue;
    const dir = new THREE.Vector3(dx / (d || 1), 0, dz / (d || 1));
    const crit = Math.random() < 0.16;
    const dmg = Math.round(dmgBase * (crit ? 1.6 : 1));
    hitEnemy(e, dmg, dir, phase === 2 ? 22 : 15, crit, {});
    hitAny = true;
    const hy = e.kind === 'boss' ? 2.2 : e.kind === 'guardian' ? 1.5 : e.kind === 'wolf' ? 0.9 : 0.8;
    spawnHitSparks(new THREE.Vector3(e.pos.x, e.pos.y + hy, e.pos.z), dir, 0x8fe8ff, 12 + tp * 2);
    spawnFxRing(new THREE.Vector3(e.pos.x, e.pos.y + 0.05, e.pos.z), { color: 0x8fe8ff, r0: 0.3, r1: 2.0, dur: 0.26, yOff: 0.1, opacity: 0.8 });
  }
  for (let i = 0; i < pots.length; i++) {
    const pot = pots[i]; if (!pot.alive) continue;
    if (Math.hypot(pot.x - P.pos.x, pot.z - P.pos.z) < R && Math.abs((pot.y || 0) - P.pos.y) < 4) {
      const a = Math.atan2(pot.x - P.pos.x, pot.z - P.pos.z);
      breakPot(pot, new THREE.Vector3(Math.sin(a), 0, Math.cos(a))); hitAny = true;
    }
  }
  for (let i = 0; i < hazards.length; i++) { const h = hazards[i]; if (h.type === 'orb' && h.alive && Math.hypot(h.pos.x - P.pos.x, h.pos.z - P.pos.z) < R) { destroyOrb(h); hitAny = true; } }
  if (hitAny) {
    state.hitstop = Math.max(state.hitstop, phase === 2 ? 0.08 : 0.05);
    state.camShake = Math.max(state.camShake, phase === 2 ? 0.55 : 0.38);
    sfx(phase === 2 ? 'hit3' : 'hit2');
    state.camZoom = Math.min(0.24, state.camZoom + 0.05);
  }
  spawnBurst(new THREE.Vector3(P.pos.x, P.pos.y + 1.0, P.pos.z), 0x8fe8ff, 10 + tp * 2, 6.5, { grav: 0.5, size: 1.2 });
}
function doSkybreaker() {
  if (!SK.slamUnlocked) { sfx('deny'); popup('스킬 트리에서 해금 (T)', P.pos.clone().add(new THREE.Vector3(0, 2.3, 0)), 'dodge'); return false; }
  if (P.cd3 > 0.05) { sfx('deny'); return false; }
  if (P.state !== 'move' && !(P.state === 'cast' && P.castKind === null)) return false;
  if (P.stamina < 26) { flashBar(staminaBar); sfx('deny'); return false; }
  P.stamina -= 26; P.staminaDelay = 0.7;
  P.cd3 = 7.0 * SK.activeCdMult;
  hideSlashes();
  P.state = 'slam'; P.stateT = 0;
  P.slamDiving = !P.grounded;
  if (P.grounded) { P.grounded = false; P.vy = 11.5; }
  else { P.vy = Math.min(P.vy, -4); }
  sfx('glide_open'); tone(640, 1280, 0.25, 0.12, 'triangle');
  spawnFxRing(new THREE.Vector3(P.pos.x, P.pos.y, P.pos.z), { color: 0xffd86a, r0: 0.4, r1: 2.6, dur: 0.3, yOff: 0.1, opacity: 0.55 });
  skillFx.light2.position.set(P.pos.x, P.pos.y + 2, P.pos.z); skillFx.light2.intensity = 0.6;
  return true;
}
function doSlamImpact() {
  const tp = SK.windPts;
  const R = 5.2 + 0.26 * tp;
  const dmgBase = Math.round((40 + 5 * tp) * SK.atkMult);
  const gy = P.pos.y;
  state.hitstop = Math.max(state.hitstop, 0.11);
  state.camShake = Math.max(state.camShake, 0.95);
  state.camZoom = Math.min(0.3, state.camZoom + 0.18);
  sfx('skybreaker');
  spawnFxRing(new THREE.Vector3(P.pos.x, gy, P.pos.z), { color: 0xffd86a, r0: 0.6, r1: R * 1.25, dur: 0.5, yOff: 0.1, opacity: 0.68 });
  spawnFxRing(new THREE.Vector3(P.pos.x, gy, P.pos.z), { color: 0xfff6d8, r0: 0.4, r1: R * 0.9, dur: 0.38, yOff: 0.16, opacity: 0.62, delay: 0.03 });
  spawnFxRing(new THREE.Vector3(P.pos.x, gy, P.pos.z), { color: 0x5fd8ff, r0: 0.3, r1: R * 0.6, dur: 0.3, yOff: 0.22, opacity: 0.55, delay: 0.07 });
  spawnDust(P.pos, 14 + tp * 2, 1.8);
  const nP = 18 + tp * 4;
  for (let i = 0; i < nP; i++) {
    const a = (i / nP) * TAU, rr = R * rand(0.3, 1.05);
    spawnP(P.pos.x + Math.cos(a) * rr, gy + rand(0.1, 0.8), P.pos.z + Math.sin(a) * rr, Math.cos(a) * rand(2, 8), rand(2, 7), Math.sin(a) * rand(2, 8), rand(0.35, 0.7), rand(0.9, 1.6), i % 3 === 0 ? 0xfff6d8 : 0xffd05a, 6, 1.6, 0.9);
  }
  spawnBurst(new THREE.Vector3(P.pos.x, gy + 1.0, P.pos.z), 0xffd05a, 16 + tp * 2, 7, { grav: 3, size: 1.3 });
  skillFx.pillarT = 0; skillFx.pillarDur = 0.55 + 0.05 * tp; skillFx.pillarR = 1.35 + 0.22 * tp;
  skillFx.pillar.visible = true;
  skillFx.pillar.position.set(P.pos.x, gy + 6, P.pos.z);
  skillFx.pillar.scale.set(skillFx.pillarR, 12 + tp * 1.5, skillFx.pillarR);
  skillFx.light2.position.set(P.pos.x, gy + 2.2, P.pos.z); skillFx.light2.intensity = 0.85 + 0.08 * tp;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i]; if (!e.alive) continue;
    if (e.kind === 'boss' && (e.state === 'dormant' || e.state === 'wake')) continue;
    const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, d = Math.hypot(dx, dz);
    if (d > R + e.radius || Math.abs(e.pos.y - gy) > 4.5) continue;
    const dir = new THREE.Vector3(dx / (d || 1), 0, dz / (d || 1));
    const crit = Math.random() < 0.2;
    const dmg = Math.round(dmgBase * (crit ? 1.6 : 1));
    hitEnemy(e, dmg, dir, 26, crit, {});
    if (e.alive && e.kind !== 'boss') stunEnemy(e, 1.3 + SK.stunBonus, P.pos);
    const hy = e.kind === 'boss' ? 2.2 : e.kind === 'guardian' ? 1.5 : e.kind === 'wolf' ? 0.9 : 0.8;
    spawnHitSparks(new THREE.Vector3(e.pos.x, e.pos.y + hy, e.pos.z), dir, 0xffe27a, 16);
  }
  for (let i = 0; i < pots.length; i++) { const pot = pots[i]; if (!pot.alive) continue; if (Math.hypot(pot.x - P.pos.x, pot.z - P.pos.z) < R && Math.abs((pot.y || 0) - gy) < 4) breakPot(pot, new THREE.Vector3(1, 0, 0)); }
  for (let i = 0; i < hazards.length; i++) { const h = hazards[i]; if (h.type === 'orb' && h.alive && Math.hypot(h.pos.x - P.pos.x, h.pos.z - P.pos.z) < R) destroyOrb(h); }
}
/* ------- v5: active skill 4 — 성광 메테오 (Starfall Meteor) ------- */
const meteors = [];
(function initMeteorFx() {
  skillFx.meteorLight = new THREE.PointLight(0xffe27a, 0, 26, 2); scene.add(skillFx.meteorLight);
})();
function doStarfall() {
  if (!SK.starUnlocked) { sfx('deny'); popup('스킬 트리에서 해금 (T)', P.pos.clone().add(new THREE.Vector3(0, 2.3, 0)), 'dodge'); return false; }
  if (!P.grounded || P.state !== 'move') return false;
  if (P.cd4 > 0.05) { sfx('deny'); return false; }
  if (P.stamina < 28) { flashBar(staminaBar); sfx('deny'); return false; }
  P.stamina -= 28; P.staminaDelay = 0.6;
  P.state = 'cast'; P.stateT = 0; P.castDone = false; P.castKind = 'star'; P.guardReleaseAt = 0;
  hideSlashes();
  if (P.inputDir.lengthSq() > 0.001) { P.targetYaw = Math.atan2(P.inputDir.x, P.inputDir.z); P.yaw = P.targetYaw; }
  P.cd4 = 8.5 * SK.activeCdMult;
  return true;
}
function fireStarfall() {
  const tp = SK.bladePts;
  let tx = P.pos.x + Math.sin(P.yaw) * 7.5, tz = P.pos.z + Math.cos(P.yaw) * 7.5;
  let best = null, bd = 1e9;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i]; if (!e.alive) continue;
    if (e.kind === 'boss' && (e.state === 'dormant' || e.state === 'wake')) continue;
    if (Math.abs(e.pos.y - P.pos.y) > 4.5) continue;
    const d = Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z);
    if (d < 18 && d < bd) { bd = d; best = e; }
  }
  if (best) { tx = best.pos.x; tz = best.pos.z; }
  const gy = Math.max(floorY(tx, tz), -1.42);
  const radius = 6.2 + 0.22 * tp;
  const dmgBase = Math.round((52 + 6 * tp) * SK.atkMult);
  const g = new THREE.Group();
  const matCore = new THREE.MeshBasicMaterial({ color: 0xfff6c8, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const matShell = new THREE.MeshBasicMaterial({ color: 0xffb43c, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.05, 0), matCore);
  const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(1.65, 0), matShell);
  g.add(core); g.add(shell);
  const gl = glowSprite(0xffd86b, 6.5, 0.6); g.add(gl);
  g.position.set(tx, gy + 26, tz);
  scene.add(g);
  spawnTelegraph({ x: tx, z: tz, y: gy + 0.12, radius: radius, dur: 0.52, color: 0xffb21e, fill: true });
  spawnTelegraph({ x: tx, z: tz, y: gy + 0.15, radius: radius * 0.96, dur: 0.52, color: 0xffe27a });
  meteors.push({ group: g, core: core, shell: shell, glow: gl, mats: [matCore, matShell], x: tx, z: tz, gy: gy, y0: gy + 26, t: 0, fall: 0.52, radius: radius, dmgBase: dmgBase, tp: tp, done: false, impactT: 0 });
  sfx('starfall');
  state.camShake = Math.max(state.camShake, 0.3);
  spawnFxRing(new THREE.Vector3(P.pos.x, P.pos.y + 0.05, P.pos.z), { color: 0xffe27a, r0: 0.4, r1: 2.6, dur: 0.3, yOff: 0.12, opacity: 0.6 });
  skillFx.light2.position.set(tx, gy + 6, tz); skillFx.light2.intensity = 0.85;
}
function updateMeteors(dt) {
  for (let i = meteors.length - 1; i >= 0; i--) {
    const m = meteors[i];
    if (!m.done) {
      m.t += dt;
      const p = clamp(m.t / m.fall, 0, 1);
      const pe = p * p;
      m.group.position.y = lerp(m.y0, m.gy + 1.0, pe);
      m.group.rotation.x += dt * 6; m.group.rotation.y += dt * 4;
      m.group.scale.setScalar(1.1 - p * 0.3);
      if (Math.random() < 0.9) {
        for (let q = 0; q < 2; q++) spawnP(m.x + rand(-1, 1), m.group.position.y + rand(0, 2.5), m.z + rand(-1, 1), rand(-1.2, 1.2), rand(1, 3), rand(-1.2, 1.2), rand(0.3, 0.6), rand(1.2, 2.4), q ? 0xffd86b : 0x9ff2ff, 0, 1.2, 0.95);
      }
      if (p >= 1) {
        m.done = true; m.impactT = 0;
        state.hitstop = Math.max(state.hitstop, 0.1);
        state.camShake = Math.max(state.camShake, 1.0);
        state.camZoom = Math.min(0.3, state.camZoom + 0.16);
        spawnFxRing(new THREE.Vector3(m.x, m.gy, m.z), { color: 0xffd86a, r0: 0.6, r1: m.radius * 1.3, dur: 0.52, yOff: 0.12, opacity: 0.72 });
        spawnFxRing(new THREE.Vector3(m.x, m.gy, m.z), { color: 0xfff6d8, r0: 0.4, r1: m.radius * 0.95, dur: 0.4, yOff: 0.18, opacity: 0.65, delay: 0.03 });
        spawnFxRing(new THREE.Vector3(m.x, m.gy, m.z), { color: 0x8fe6ff, r0: 0.3, r1: m.radius * 0.65, dur: 0.32, yOff: 0.24, opacity: 0.6, delay: 0.06 });
        spawnBurst(new THREE.Vector3(m.x, m.gy + 1.0, m.z), 0xffd05a, 26 + m.tp * 3, 9, { grav: 3, size: 1.6 });
        spawnBurst(new THREE.Vector3(m.x, m.gy + 1.0, m.z), 0x9ff2ff, 14 + m.tp * 2, 6, { grav: 0, size: 1.3 });
        spawnBurst(new THREE.Vector3(m.x, m.gy + 1.0, m.z), 0xffffff, 10, 4.5, { grav: -1, size: 1.1 });
        skillFx.pillarT = 0; skillFx.pillarDur = 0.6 + 0.05 * m.tp; skillFx.pillarR = 1.6 + 0.26 * m.tp;
        skillFx.pillar.visible = true;
        skillFx.pillar.position.set(m.x, m.gy + 7, m.z);
        skillFx.pillar.scale.set(skillFx.pillarR, 14 + m.tp * 1.6, skillFx.pillarR);
        skillFx.light2.position.set(m.x, m.gy + 2.6, m.z); skillFx.light2.intensity = 1.1 + 0.08 * m.tp;
        for (let j = 0; j < enemies.length; j++) {
          const e = enemies[j]; if (!e.alive) continue;
          if (e.kind === 'boss' && (e.state === 'dormant' || e.state === 'wake')) continue;
          const dx = e.pos.x - m.x, dz = e.pos.z - m.z, d = Math.hypot(dx, dz);
          if (d > m.radius + e.radius || Math.abs(e.pos.y - m.gy) > 5) continue;
          const dir = new THREE.Vector3(dx / (d || 1), 0, dz / (d || 1));
          const crit = Math.random() < 0.2;
          const dmg = Math.round(m.dmgBase * (crit ? 1.5 : 1));
          hitEnemy(e, dmg, dir, 0, crit, {});   /* v13: 성광 메테오(원거리) 넉백 0 */
          if (e.alive && e.kind !== 'boss') stunEnemy(e, 1.25 + SK.stunBonus, P.pos);
          const hy = e.kind === 'boss' ? 2.2 : e.kind === 'guardian' ? 1.5 : e.kind === 'wolf' ? 0.9 : 0.8;
          spawnHitSparks(new THREE.Vector3(e.pos.x, e.pos.y + hy, e.pos.z), dir, 0xffe27a, 16);
        }
        for (let j = 0; j < pots.length; j++) { const pot = pots[j]; if (!pot.alive) continue; if (Math.hypot(pot.x - m.x, pot.z - m.z) < m.radius && Math.abs((pot.y || 0) - m.gy) < 4) breakPot(pot, new THREE.Vector3(1, 0, 0)); }
        for (let j = 0; j < hazards.length; j++) { const h = hazards[j]; if (h.type === 'orb' && h.alive && Math.hypot(h.pos.x - m.x, h.pos.z - m.z) < m.radius) destroyOrb(h); }
        m.group.visible = false;
      }
    } else {
      m.impactT += dt;
      m.mats[0].opacity = Math.max(0, 0.95 - m.impactT * 4);
      m.mats[1].opacity = Math.max(0, 0.75 - m.impactT * 3);
      m.glow.material.opacity = Math.max(0, 0.6 - m.impactT * 2.5);
      if (m.impactT >= 0.4) {
        scene.remove(m.group);
        m.group.children.forEach(function (c) { if (c.geometry) c.geometry.dispose(); });
        m.mats.forEach(function (mt) { mt.dispose(); });
        meteors.splice(i, 1);
      }
    }
  }
}
function updateActiveFx(dt) {
  updateBladeWaves(dt);
  updateMeteors(dt);
  skillFx.light2.intensity = Math.max(0, skillFx.light2.intensity - dt * 2.6);
  if (skillFx.pillar.visible) {
    skillFx.pillarT += dt;
    const p = clamp(skillFx.pillarT / skillFx.pillarDur, 0, 1);
    skillFx.pillar.material.opacity = (1 - p) * (1 - p) * 0.55;
    skillFx.pillar.scale.x = skillFx.pillarR * (1 + p * 0.6);
    skillFx.pillar.scale.z = skillFx.pillarR * (1 + p * 0.6);
    skillFx.pillar.rotation.y += dt * 3;
    if (p >= 1) { skillFx.pillar.visible = false; skillFx.pillar.material.opacity = 0; }
  }
  if (P.state === 'whirl') {
    const R = whirlRadius();
    for (let q = 0; q < 3; q++) {
      const a = rand(0, TAU), rr = R * rand(0.3, 1.0);
      spawnP(P.pos.x + Math.cos(a) * rr, P.pos.y + rand(0.3, 1.9), P.pos.z + Math.sin(a) * rr, Math.cos(a + 1.57) * rand(3, 8), rand(-0.3, 1.4), Math.sin(a + 1.57) * rand(3, 8), rand(0.22, 0.4), rand(0.6, 1.05), q % 2 ? 0x5fd8ff : 0xd6fbff, 0, 2.2, 0.85);
    }
  }
}

/* ------------------------------ sword wave (magic) ------------------------------ */
const waves = [];
function fireWave() {
  const g = new THREE.Group();
  const arcG = new THREE.RingGeometry(0.46, 1.02, 20, 1, Math.PI * 0.5 - 1.0, 2.0);
  const m = new THREE.Mesh(arcG, new THREE.MeshBasicMaterial({ color: 0xa8f4ff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  const m2 = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.86, 16, 1, Math.PI * 0.5 - 0.8, 1.6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  g.add(m); g.add(m2);
  const gl = glowSprite(0x6fe6ff, 2.6, 0.7); g.add(gl);
  const dir = new THREE.Vector3(Math.sin(P.yaw), 0, Math.cos(P.yaw));
  g.position.set(P.pos.x + dir.x * 0.9, P.pos.y + 1.05, P.pos.z + dir.z * 0.9);
  g.rotation.y = P.yaw;
  g.renderOrder = 7;
  scene.add(g);
  waves.push({ group: g, dir: dir, speed: 23.5, life: 0, maxLife: 1.05, hitSet: new Set(), pierce: 0 });
  spawnBurst(g.position, 0x9ff2ff, 10, 3.5, { grav: 0, size: 1.2 });
}
function updateWaves(dt) {
  for (let i = waves.length - 1; i >= 0; i--) {
    const w = waves[i];
    w.life += dt;
    w.group.position.addScaledVector(w.dir, w.speed * dt);
    const sc = 1 + Math.sin(w.life * 32) * 0.07 + w.life * 0.25;
    w.group.scale.setScalar(sc);
    spawnP(w.group.position.x + rand(-0.5, 0.5), w.group.position.y + rand(-0.5, 0.6), w.group.position.z + rand(-0.3, 0.3),
      -w.dir.x * 2 + rand(-1, 1), rand(-0.3, 1.2), -w.dir.z * 2 + rand(-1, 1), rand(0.2, 0.4), rand(0.6, 1.3), 0x8feaff, 0, 1.5, 0.85);
    let dead = false;
    for (let k = 0; k < enemies.length; k++) {
      const e = enemies[k];
      if (!e.alive || w.hitSet.has(e)) continue;
      if (e.kind === 'boss' && (e.state === 'dormant' || e.state === 'wake')) continue;
      if (Math.abs(e.pos.y - (w.group.position.y - 1.05)) > 4.5) continue;
      const dx = e.pos.x - w.group.position.x, dz = e.pos.z - w.group.position.z;
      if (Math.hypot(dx, dz) < 1.35 + e.radius) {
        w.hitSet.add(e);
        const crit = Math.random() < 0.16;
        const dmg = Math.round(18 * SK.atkMult * (crit ? 1.6 : 1));
        hitEnemy(e, dmg, w.dir, 0, crit, {});   /* v13: 마법 검기(원거리) 넉백 0 */
        w.pierce++;
        const hy = e.kind === 'boss' ? 2.2 : e.kind === 'guardian' ? 1.5 : 0.8;
        spawnHitSparks(new THREE.Vector3(e.pos.x, e.pos.y + hy, e.pos.z), w.dir, 0x9feaff, 10);
        state.hitstop = Math.max(state.hitstop, 0.04);
        state.camShake = Math.max(state.camShake, 0.18);
        sfx('wavehit');
        if (w.pierce >= 5) { dead = true; break; }
      }
    }
    if (!dead) {
      for (let k = 0; k < pots.length; k++) {
        const pot = pots[k]; if (!pot.alive) continue;
        if (Math.hypot(pot.x - w.group.position.x, pot.z - w.group.position.z) < 1.3) { breakPot(pot, w.dir); w.pierce++; }
      }
      for (let k = 0; k < hazards.length; k++) {
        const h = hazards[k]; if (h.type !== 'orb' || !h.alive) continue;
        if (Math.hypot(h.pos.x - w.group.position.x, h.pos.z - w.group.position.z) < 1.4) { destroyOrb(h); w.pierce++; }
      }
    }
    if (w.life >= w.maxLife || dead) {
      spawnBurst(w.group.position, 0x8feaff, 8, 3, { grav: 0, size: 1.0 });
      scene.remove(w.group);
      waves.splice(i, 1);
    }
  }
}

/* ------------------------------ hazards: shockwaves & boss orbs ------------------------------ */
const hazards = [];
function spawnShockwave(x, z, o) {
  const y = (o.y !== undefined ? o.y : floorY(x, z) + 0.1);
  const geo = new THREE.RingGeometry(0.88, 1.0, 64);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ color: o.color || 0xcff6ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y + 0.05, z);
  const r0 = o.startR || 0.5;
  mesh.scale.set(r0, 1, r0);
  mesh.renderOrder = 5;
  scene.add(mesh);
  const h = { type: 'shock', mesh: mesh, mat: mat, x: x, z: z, y: y, r: r0, startR: r0, maxR: o.maxR, speed: o.speed, dmg: o.dmg, kb: o.kb || 6, hit: false, alive: true, src: o.src || null, waveH: o.waveH };
  /* v8: low ground-hugging sweep ring (jumpable): a translucent wall band of height waveH + a range-warning outer line */
  if (o.waveH !== undefined) {
    const wgeo = new THREE.CylinderGeometry(1, 1, 1, 64, 1, true);
    const wmat = new THREE.MeshBasicMaterial({ color: o.color || 0xffd27a, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const wall = new THREE.Mesh(wgeo, wmat);
    wall.position.set(x, y + o.waveH / 2 + 0.02, z); wall.scale.set(r0, o.waveH, r0); wall.renderOrder = 4;
    scene.add(wall);
    const egeo = new THREE.RingGeometry(0.93, 1.0, 64); egeo.rotateX(-Math.PI / 2);
    const emat = new THREE.MeshBasicMaterial({ color: o.color || 0xffd27a, transparent: true, opacity: 0.55, depthWrite: false, fog: false, side: THREE.DoubleSide });
    const edge = new THREE.Mesh(egeo, emat);
    edge.position.set(x, y + 0.07, z); edge.scale.set(o.maxR, 1, o.maxR); edge.renderOrder = 3;
    scene.add(edge);
    h.wall = wall; h.wallMat = wmat; h.edge = edge; h.edgeMat = emat;
  }
  hazards.push(h);
  return h;
}
function spawnOrb(x, y, z, dir, o) {
  o = o || {};
  const color = o.color || 0xff5fd6;
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 10), toonMat(color, { emissive: color, emissiveIntensity: 2.0 }));
  g.add(core);
  const glow = glowSprite(color, 2.4, 0.85); g.add(glow);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.055, 6, 18), basicMat(0xffd0f4, { fog: false }));
  ring.rotation.x = Math.PI / 2;
  g.add(ring);
  g.position.set(x, y, z);
  g.renderOrder = 7;
  scene.add(g);
  const h = { type: 'orb', group: g, core: core, glow: glow, ring: ring, pos: g.position, dir: dir.clone().normalize(), speed: o.speed || 8.2, dmg: o.dmg || 3, homing: o.homing === undefined ? 1.4 : o.homing, life: o.life || 4.6, radius: 0.5, alive: true, color: color, reflected: false, src: o.src || null };
  hazards.push(h);
  return h;
}
function reflectOrb(h, srcEnemy) {
  if (!h.alive) return;
  const target = (srcEnemy && srcEnemy.alive) ? srcEnemy : nearestEnemy(h.pos);
  let dx = -h.dir.x, dz = -h.dir.z;
  if (target) { dx = target.pos.x - h.pos.x; dz = target.pos.z - h.pos.z; }
  const d = Math.hypot(dx, dz) || 1;
  h.dir.set(dx / d, 0, dz / d);
  h.reflected = true; h.homing = 0; h.speed = 17.5; h.dmg = Math.round(14 * SK.reflectMult); h.life = Math.max(h.life, 2.8); h.target = target;
  h.color = 0xffd86b;
  if (h.core) { h.core.material.color.setHex(0xffd86b); h.core.material.emissive.setHex(0xffa61e); h.core.material.emissiveIntensity = 2.4; }
  if (h.glow) h.glow.material.color.setHex(0xffd86b);
  if (h.ring) h.ring.material.color.setHex(0xfff2b0);
  spawnBurst(h.pos, 0xffd86b, 16, 5.5, { grav: 0, size: 1.2 });
  spawnFxRing(new THREE.Vector3(h.pos.x, floorY(h.pos.x, h.pos.z), h.pos.z), { color: 0xffd86b, r0: 0.3, r1: 2.6, dur: 0.3, yOff: 0.12, opacity: 0.85 });
}
function destroyOrb(h, silent) {
  if (!h.alive) return;
  h.alive = false;
  scene.remove(h.group);
  if (!silent) {
    spawnBurst(h.pos, h.color || 0xff5fd6, 12, 4.5, { grav: 2, size: 1.2 });
    sfx('pop');
  }
}
function clearHazards() {
  for (let i = 0; i < hazards.length; i++) {
    const h = hazards[i];
    if (h.type === 'orb') scene.remove(h.group); else {
      scene.remove(h.mesh); h.mat.dispose();
      if (h.wall) { scene.remove(h.wall); h.wallMat.dispose(); }
      if (h.edge) { scene.remove(h.edge); h.edgeMat.dispose(); }
    }
  }
  hazards.length = 0;
}
function updateHazards(dt) {
  for (let i = hazards.length - 1; i >= 0; i--) {
    const h = hazards[i];
    if (h.type === 'orb') {
      if (!h.alive) { hazards.splice(i, 1); continue; }
      h.life -= dt;
      h.group.rotation.y += dt * 3;
      if (h.reflected) {
        // deflected back at the enemy: flies straight, damages the first enemy it touches
        h.pos.x += h.dir.x * h.speed * dt; h.pos.z += h.dir.z * h.speed * dt;
        const gy = floorY(h.pos.x, h.pos.z) + 1.45;
        h.pos.y += (gy - h.pos.y) * Math.min(1, dt * 6);
        spawnP(h.pos.x, h.pos.y, h.pos.z, rand(-0.6, 0.6), rand(-0.2, 0.6), rand(-0.6, 0.6), 0.3, 1.2, h.color, 0, 1, 0.85);
        let hitDone = false;
        for (let k = 0; k < enemies.length; k++) {
          const e = enemies[k];
          if (!e.alive) continue;
          if (e.kind === 'boss' && (e.state === 'dormant' || e.state === 'wake')) continue;
          if (e.kind === 'slime' || e.kind === 'guardian' || e.kind === 'boss' || e.kind === 'wolf') {
            if (Math.hypot(e.pos.x - h.pos.x, e.pos.z - h.pos.z) < e.radius + 0.7 && Math.abs(e.pos.y - h.pos.y) < 4.5) {
              const hy = e.kind === 'boss' ? 2.2 : e.kind === 'guardian' ? 1.5 : 0.7;
              spawnHitSparks(new THREE.Vector3(e.pos.x, e.pos.y + hy, e.pos.z), h.dir, 0xffd86b, 14);
              hitEnemy(e, h.dmg, h.dir, 0, true, { counter: true, reflected: true });   /* v13: 반사된 마력구(원거리) 넉백 0 */
              stats.reflects++;
              state.hitstop = Math.max(state.hitstop, 0.09); state.camShake = Math.max(state.camShake, 0.5);
              cameraPunch(h.dir, 0.5); state.camZoom = Math.min(0.22, state.camZoom + 0.1);
              sfx('counter');
              destroyOrb(h, true);
              hitDone = true;
              break;
            }
          }
        }
        if (!hitDone && (h.life <= 0 || Math.hypot(h.pos.x - WORLD.cx, h.pos.z - WORLD.cz) > WORLD.walkR + 6)) destroyOrb(h, true);
        continue;
      }
      if (h.homing > 0) {
        h.homing -= dt;
        const dx = P.pos.x - h.pos.x, dz = P.pos.z - h.pos.z;
        const cur = Math.atan2(h.dir.x, h.dir.z), tgt = Math.atan2(dx, dz);
        const diff = shortestAngle(tgt - cur);
        const maxTurn = 1.45 * dt;
        const na = cur + clamp(diff, -maxTurn, maxTurn);
        h.dir.set(Math.sin(na), 0, Math.cos(na));
      }
      h.pos.x += h.dir.x * h.speed * dt; h.pos.z += h.dir.z * h.speed * dt;
      const gy = floorY(h.pos.x, h.pos.z) + 1.25;
      h.pos.y += (gy - h.pos.y) * Math.min(1, dt * 5);
      spawnP(h.pos.x, h.pos.y, h.pos.z, rand(-0.4, 0.4), rand(-0.2, 0.5), rand(-0.4, 0.4), 0.3, 1.0, h.color, 0, 1, 0.7);
      if (state.started && P.state !== 'dead' && Math.hypot(P.pos.x - h.pos.x, P.pos.z - h.pos.z) < 0.88 && Math.abs(P.pos.y + 1.1 - h.pos.y) < 4.5) {
        const res = damagePlayer(h.dmg, h.pos, 5, { orb: h, src: h.src && h.src.alive ? h.src : null, atk: 'orb' });
        if (res || (P.state === 'roll' && P.stateT > 0.03 && P.stateT < 0.35)) destroyOrb(h);
      }
      if (h.life <= 0 || Math.hypot(h.pos.x - WORLD.cx, h.pos.z - WORLD.cz) > WORLD.walkR + 6) destroyOrb(h, true);
    } else {
      // shockwave ring
      h.r += h.speed * dt;
      h.mesh.scale.set(h.r, 1, h.r);
      const k = clamp(1 - h.r / h.maxR, 0, 1);
      h.mat.opacity = 0.92 * Math.pow(k, 0.55);
      if (h.wall) { h.wall.scale.set(h.r, h.waveH, h.r); h.wallMat.opacity = 0.5 * Math.pow(k, 0.5); }
      if (h.edge) h.edgeMat.opacity = 0.55 * Math.pow(k, 0.7);
      if (Math.random() < 0.75) {
        const a = Math.random() * TAU;
        spawnDust(new THREE.Vector3(h.x + Math.cos(a) * h.r, h.y, h.z + Math.sin(a) * h.r), 1, 1.0);
      }
      if (!h.hit && state.started && P.state !== 'dead' && Math.abs(P.pos.y - h.y) < 4.5) {
        const d = Math.hypot(P.pos.x - h.x, P.pos.z - h.z);
        const band = Math.max(0.78, h.r * 0.08);
        if (Math.abs(d - h.r) < band) {
          /* v8: low sweep — the hero clears it when their feet are above the wave height (1-step jump) */
          const overWave = h.waveH !== undefined && (P.pos.y - Math.max(floorY(P.pos.x, P.pos.z), h.y)) > h.waveH;
          if (overWave) {
            if (!h.jumpedOver) {
              h.jumpedOver = true;
              if (state.realTime - (P.lastJumpEvadeT || -9) > 0.5) {
                P.lastJumpEvadeT = state.realTime;
                popup('점프 회피!', P.pos.clone().add(new THREE.Vector3(0, 2.1, 0)), 'dodge');
                sfx('dodge');
              }
            }
          } else {
            h.hit = true;
            damagePlayer(h.dmg, new THREE.Vector3(h.x, 0, h.z), h.kb, { src: h.src && h.src.alive ? h.src : null, atk: h.src && h.src.kind === 'guardian' ? 'slam' : 'shock' });
          }
        }
      }
      if (h.r >= h.maxR) {
        h.alive = false;
        scene.remove(h.mesh); h.mat.dispose();
        if (h.wall) { scene.remove(h.wall); h.wallMat.dispose(); }
        if (h.edge) { scene.remove(h.edge); h.edgeMat.dispose(); }
        hazards.splice(i, 1);
      }
    }
  }
}

/* ------- pickups ------- */
const pickups = [];
const heartGeo = (function () {
  const s = new THREE.Shape();
  s.moveTo(0, 0.35);
  s.bezierCurveTo(0.02, 0.62, 0.36, 0.78, 0.56, 0.48);
  s.bezierCurveTo(0.8, 0.12, 0.42, -0.26, 0, -0.62);
  s.bezierCurveTo(-0.42, -0.26, -0.8, 0.12, -0.56, 0.48);
  s.bezierCurveTo(-0.36, 0.78, -0.02, 0.62, 0, 0.35);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: false, curveSegments: 10 });
  g.translate(0, 0, -0.1);
  g.scale(0.62, 0.62, 0.62);
  return g;
})();
function spawnPickup(pos, type) {
  const g = new THREE.Group();
  let mesh;
  if (type === 'heart') {
    mesh = new THREE.Mesh(heartGeo, toonMat(0xff5c7a, { emissive: 0xff2d55, emissiveIntensity: 0.55 }));
  } else {
    mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), toonMat(0x74e8ff, { emissive: 0x2fc4ff, emissiveIntensity: 1.0 }));
    mesh.scale.set(0.85, 1.25, 0.85);
  }
  mesh.castShadow = true;
  g.add(mesh);
  g.add(glowSprite(type === 'heart' ? 0xff6b8a : 0x6fe6ff, 1.8, 0.55));
  g.position.set(pos.x, floorY(pos.x, pos.z) + 0.75, pos.z);
  scene.add(g);
  const p = { type: type, group: g, mesh: mesh, pos: g.position, vel: new THREE.Vector3(rand(-1.6, 1.6), 3.4, rand(-1.6, 1.6)), life: 22, age: 0, seed: Math.random() * 6, settled: false };
  pickups.push(p);
  return p;
}
function dropLoot(pos, kind) {
  const r = Math.random();
  if (kind === 'slime') {
    if (r < 0.32) spawnPickup(pos, 'heart');
    else if (r < 0.64) spawnPickup(pos, 'mana');
  } else if (kind === 'guardian') {
    spawnPickup(pos, 'mana');
    if (r < 0.4) spawnPickup(pos, 'heart');
  }
}
function updatePickups(dt) {
  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i];
    p.age += dt; p.life -= dt;
    if (p.age < 0.55 && !p.settled) {
      p.vel.y -= 15 * dt;
      p.pos.x += p.vel.x * dt; p.pos.z += p.vel.z * dt; p.pos.y += p.vel.y * dt;
      clampIsland(p.pos, ISLAND.R + 0.3);
      const gy = floorY(p.pos.x, p.pos.z) + 0.62;
      if (p.pos.y <= gy) { p.pos.y = gy; p.settled = true; p.vel.set(0, 0, 0); }
    } else {
      const gy = floorY(p.pos.x, p.pos.z) + 0.62;
      p.pos.y += (gy + Math.sin(state.realTime * 3 + p.seed) * 0.12 - p.pos.y) * Math.min(1, dt * 8);
      const dx = P.pos.x - p.pos.x, dz = P.pos.z - p.pos.z, d = Math.hypot(dx, dz);
      if (state.started && P.state !== 'dead' && d < 3.0 && p.age > 0.3) {
        const pull = 11 * dt;
        p.pos.x += dx / (d || 1) * Math.min(pull, d * 0.5);
        p.pos.z += dz / (d || 1) * Math.min(pull, d * 0.5);
      }
      if (state.started && P.state !== 'dead' && Math.hypot(P.pos.x - p.pos.x, P.pos.z - p.pos.z) < 0.95 && Math.abs(P.pos.y + 0.8 - p.pos.y) < 1.8) {
        if (p.type === 'heart') {
          P.hp = Math.min(P.maxHp, P.hp + 4);
          popup('+♥', p.pos.clone().add(new THREE.Vector3(0, 0.5, 0)), 'heal');
        } else {
          P.mana = Math.min(P.maxMana, P.mana + 35);
          popup('+마나', p.pos.clone().add(new THREE.Vector3(0, 0.5, 0)), 'mana');
        }
        sfx('pickup');
        spawnBurst(p.pos, p.type === 'heart' ? 0xff6b8a : 0x6fe6ff, 10, 3, { grav: 0 });
        updateHearts();
        scene.remove(p.group);
        pickups.splice(i, 1);
        continue;
      }
    }
    p.mesh.rotation.y += dt * 2.6;
    p.mesh.rotation.z = Math.sin(state.realTime * 2 + p.seed) * 0.15;
    p.group.visible = p.life > 3 || Math.floor(p.life * 12) % 2 === 0;
    if (p.life <= 0) { scene.remove(p.group); pickups.splice(i, 1); }
  }
}
function breakPot(pot, dir) {
  if (!pot.alive) return;
  const isChest = pot.kind === 'chest' || pot.kind === 'chest2';
  pot.alive = false; pot.mesh.visible = false; pot.collider.off = true;
  const pos = new THREE.Vector3(pot.x, floorY(pot.x, pot.z) + 0.3, pot.z);
  spawnBurst(pos, isChest ? 0xc9a25a : 0xd98c5f, isChest ? 24 : 16, isChest ? 6.0 : 4.8, { size: isChest ? 1.35 : 1.15 });
  spawnBurst(pos, 0xfff0d8, isChest ? 10 : 5, 2.5, { grav: -1, size: 1.6 });
  sfx('brake');
  state.camShake = Math.max(state.camShake, isChest ? 0.3 : 0.15);
  if (isChest) {
    spawnPickup(pos, 'heart');
    spawnPickup(pos, 'mana');
    state.hitstop = Math.max(state.hitstop, 0.05);
    const ancient = pot.kind === 'chest2';
    spawnFxRing(new THREE.Vector3(pot.x, pos.y - 0.2, pot.z), { color: ancient ? 0xfff0a0 : 0xffe08a, r0: 0.3, r1: ancient ? 3.6 : 2.2, dur: 0.32, yOff: 0.1, opacity: 0.85 });
    if (ancient) {
      spawnFxRing(new THREE.Vector3(pot.x, pos.y - 0.2, pot.z), { color: 0xffffff, r0: 0.2, r1: 2.6, dur: 0.28, yOff: 0.14, opacity: 0.9, delay: 0.05 });
      spawnBurst(pos, 0xfff0a0, 22, 6.5, { grav: 1, size: 1.6 });
      grantCrystal(6, pos, '고대 보물상자');
      grantMaxHp(4, '최대 체력 +4');
    } else {
      grantCrystal(3, pos, '보물상자');
    }
  } else if (Math.random() < 0.62) spawnPickup(pos, Math.random() < 0.5 ? 'heart' : 'mana');
}

/* ------------------------------ enemies ------------------------------ */
const enemies = [];

function entFloor(e, x, z) { return e.plat ? e.plat.y : floorY(x, z); }
function enemyMove(e, mx, mz, rad) {
  e.pos.x += mx; e.pos.z += mz;
  resolveColliders(e.pos, rad);
  /* v6: 바람의 마을 안전 구역 안쪽으로는 몬스터가 들어오지 못한다 */
  {
    const sdx = e.pos.x - SAFE_ZONE.x, sdz = e.pos.z - SAFE_ZONE.z, sd = Math.hypot(sdx, sdz);
    const sMax = SAFE_ZONE.r + (rad || 0) + 0.4;
    if (sd < sMax) {
      let ux = sd > 1e-3 ? sdx / sd : (e.home ? e.home.x - SAFE_ZONE.x : 0), uz = sd > 1e-3 ? sdz / sd : (e.home ? e.home.z - SAFE_ZONE.z : -1);
      const ul = Math.hypot(ux, uz) || 1;
      e.pos.x = SAFE_ZONE.x + ux / ul * sMax; e.pos.z = SAFE_ZONE.z + uz / ul * sMax;
    }
  }
  if (e.plat) {
    const dx = e.pos.x - e.plat.x, dz = e.pos.z - e.plat.z, d = Math.hypot(dx, dz), maxR = e.plat.r - rad - 0.2;
    if (d > maxR) { e.pos.x = e.plat.x + dx / d * maxR; e.pos.z = e.plat.z + dz / d * maxR; }
  } else clampWorld(e.pos, WORLD.walkR);
}

/* ============================================================
   v6: 지역별 난이도 곡선 · 안전 구역 · 어그로 '!' 경고 헬퍼
   ============================================================ */
const DIFF = {
  /* v11: 모든 적 공격 100% 사전 예고 — 초반 0.86s(0.75~0.95 범위), 중반 0.62s, 후반 0.50s */
  early: { key: 'early', label: '초반', windup: 0.86, parry: 0.12, dmg: 1.0 },
  mid: { key: 'mid', label: '중반', windup: 0.62, parry: 0.05, dmg: 1.1 },
  late: { key: 'late', label: '후반', windup: 0.50, parry: -0.02, dmg: 1.2 }
};
function zoneDiffAt(x, z) {
  if (Math.hypot(x, z) < 112) return DIFF.early;
  if (Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < VOLCANO.r + 34 || Math.hypot(x - CLOCK.x, z - CLOCK.z) < CLOCK.r + 34 || Math.hypot(x - SKY.x, z - SKY.z) < SKY.r + 34) return DIFF.late;
  return DIFF.mid;
}
function parryWindowNow(x, z) {
  return Math.max(0.12, SK.parryWindow + zoneDiffAt(x === undefined ? P.pos.x : x, z === undefined ? P.pos.z : z).parry);
}
let _alertTex = null;
function alertTexture() {
  if (_alertTex) return _alertTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.beginPath(); g.arc(32, 30, 24, 0, Math.PI * 2); g.fillStyle = 'rgba(255,70,50,0.96)'; g.fill();
  g.lineWidth = 5; g.strokeStyle = 'rgba(255,248,220,0.98)'; g.stroke();
  g.fillStyle = '#fffbe8'; g.font = 'bold 42px Pretendard, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('!', 32, 31);
  _alertTex = new THREE.CanvasTexture(c); _alertTex.needsUpdate = true; return _alertTex;
}
function showAlertMark(e, dur, y) {
  e.alertT = dur; e.alertMax = dur;
  if (!e.alertMark) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: alertTexture(), transparent: true, depthWrite: false, fog: false }));
    m.scale.set(1.05, 1.05, 1); m.position.y = y || 2.0; e.group.add(m); e.alertMark = m; e.alertY = y || 2.0;
  }
  e.alertY = y || e.alertY || 2.0;
  e.alertMark.visible = true;
}
function hideAlertMark(e) { if (e.alertMark) e.alertMark.visible = false; }
function updateAlertMarkAnim(e, t) {
  if (e.alertMark && e.alertMark.visible) {
    const k = 1 + Math.sin(t * 26) * 0.14;
    e.alertMark.scale.set(1.05 * k, 1.05 * k, 1);
    e.alertMark.position.y = (e.alertY || 2.0) + Math.abs(Math.sin(t * 9)) * 0.12;
  }
}
function safeSpawnPos(x, z) {
  if (!inSafeZone(x, z, 3)) return [x, z];
  const dx = x - SAFE_ZONE.x, dz = z - SAFE_ZONE.z, d = Math.hypot(dx, dz) || 1, R = SAFE_ZONE.r + 7;
  return [SAFE_ZONE.x + dx / d * R, SAFE_ZONE.z + dz / d * R];
}

/* ------- frost wolf (서리 늑대) ------- */
function makeWolf(x, z, opts) {
  opts = opts || {};
  const named = opts.named || null;
  const _sp = safeSpawnPos(x, z); x = _sp[0]; z = _sp[1];
  const group = new THREE.Group();
  const vis = new THREE.Group(); group.add(vis);
  const matFur = toonMat(0xbfd9ef, { emissive: 0x16304a, emissiveIntensity: 0.25 });
  const matBelly = toonMat(0xeef7ff, { emissive: 0x2a4e6a, emissiveIntensity: 0.2 });
  const matDark = toonMat(0x4f6d8c);
  const matIce = toonMat(0x9fe8ff, { emissive: 0x3fb8f0, emissiveIntensity: 1.0 });
  const eyeMat = toonMat(0xdff8ff, { emissive: 0x55d0ff, emissiveIntensity: 2.2 });
  function add(parent, geo, mat, px, py, pz) { const m = new THREE.Mesh(geo, mat); m.position.set(px || 0, py || 0, pz || 0); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; }
  const body = add(vis, new THREE.CapsuleGeometry(0.34, 0.78, 5, 10), matFur, 0, 0.86, 0); body.rotation.x = Math.PI / 2;
  add(vis, new THREE.SphereGeometry(0.26, 10, 8), matBelly, 0, 0.74, 0.38).scale.set(1, 0.8, 1.1);
  const head = new THREE.Group(); head.position.set(0, 1.02, 0.72); vis.add(head);
  add(head, new THREE.SphereGeometry(0.27, 12, 10), matFur, 0, 0, 0);
  add(head, new THREE.BoxGeometry(0.2, 0.15, 0.3), matBelly, 0, -0.07, 0.26);
  add(head, new THREE.SphereGeometry(0.05, 6, 5), matDark, 0, -0.02, 0.42);
  add(head, new THREE.SphereGeometry(0.045, 8, 6), eyeMat, -0.13, 0.06, 0.2).scale.set(1, 0.8, 0.6);
  add(head, new THREE.SphereGeometry(0.045, 8, 6), eyeMat, 0.13, 0.06, 0.2).scale.set(1, 0.8, 0.6);
  [-1, 1].forEach(function (s) {
    const ear = add(head, new THREE.ConeGeometry(0.09, 0.26, 5), matFur, s * 0.15, 0.26, -0.02); ear.rotation.z = -s * 0.2;
    add(head, new THREE.ConeGeometry(0.05, 0.16, 5), matIce, s * 0.15, 0.28, -0.02);
  });
  for (let i = 0; i < 4; i++) { const sp = add(vis, new THREE.ConeGeometry(0.07, 0.3 + (i % 2) * 0.12, 5), matIce, 0, 1.18, 0.42 - i * 0.28); sp.rotation.x = -0.35; }
  const legGeo = new THREE.CapsuleGeometry(0.075, 0.32, 4, 8);
  const legFL = new THREE.Group(); legFL.position.set(-0.2, 0.62, 0.36); vis.add(legFL); add(legFL, legGeo, matFur, 0, -0.24, 0);
  const legFR = new THREE.Group(); legFR.position.set(0.2, 0.62, 0.36); vis.add(legFR); add(legFR, legGeo, matFur, 0, -0.24, 0);
  const legBL = new THREE.Group(); legBL.position.set(-0.2, 0.62, -0.36); vis.add(legBL); add(legBL, legGeo, matDark, 0, -0.24, 0);
  const legBR = new THREE.Group(); legBR.position.set(0.2, 0.62, -0.36); vis.add(legBR); add(legBR, legGeo, matDark, 0, -0.24, 0);
  [-1, 1].forEach(function (s) { const eg = glowSprite(0x55d0ff, 0.42, 0.55); eg.position.set(s * 0.13, 0.07, 0.24); head.add(eg); });
  const tail = add(vis, new THREE.ConeGeometry(0.12, 0.62, 6), matFur, 0, 0.96, -0.72); tail.rotation.x = -2.1;
  const tailTip = add(vis, new THREE.ConeGeometry(0.07, 0.26, 5), matIce, 0, 1.12, -1.0); tailTip.rotation.x = -2.1;
  const sc = named ? 1.38 : 1.0;
  group.scale.setScalar(sc);
  const home = new THREE.Vector3(x, opts.plat ? opts.plat.y : floorY(x, z), z);
  group.position.copy(home);
  scene.add(group);
  const hp = named ? 130 : 36;
  const e = {
    kind: 'wolf', named: named, displayName: named, group: group, vis: vis, head: head, tail: tail,
    legs: [legFL, legFR, legBL, legBR], matFur: matFur, matBelly: matBelly, eyeMat: eyeMat, matIce: matIce,
    alive: true, hp: hp, maxHp: hp, radius: 0.62 * sc, home: home, pos: group.position, yaw: Math.random() * TAU,
    state: 'idle', stateT: 0, atkCd: rand(0.8, 2.0), lungeDir: new THREE.Vector3(), hitDone: false,
    kb: new THREE.Vector3(), hitFlash: 0, respawnT: 0, stunT: 0, stunFx: null, hitSquash: 0, walkT: 0, noRespawn: !!opts.noRespawn,
    aggro: false, alertT: 0, alertMark: null, alertY: 2.05, diff: zoneDiffAt(x, z), windupDur: zoneDiffAt(x, z).windup,
    scale: sc, dmg: named ? 5 : 3, speed: named ? 5.6 : 4.9,
    update: function (dt) { updateWolf(e, dt); }
  };
  enemies.push(e);
  return e;
}
function reviveWolf(e) {
  e.alive = true; e.hp = e.maxHp; e.group.visible = true; e.pos.copy(e.home);
  e.state = 'idle'; e.stateT = 0; e.kb.set(0, 0, 0); e.hitFlash = 0; e.atkCd = rand(0.8, 2.0); e.stunT = 0; e.hitSquash = 0;
  e.aggro = false; e.alertT = 0; hideAlertMark(e);
  if (e.stunFx) e.stunFx.group.visible = false;
  spawnBurst(e.home, 0xcfeaff, 8, 2.5, { grav: 0, size: 1.1 });
}
function killWolf(e) {
  e.alive = false; e.group.visible = false; e.respawnT = e.noRespawn ? 0 : 24; endStun(e);
  spawnBurst(new THREE.Vector3(e.pos.x, e.pos.y + 0.7, e.pos.z), 0xcfeaff, 16, 5.5, { size: 1.3 });
  spawnP(e.pos.x, e.pos.y + 0.8, e.pos.z, 0, 0.3, 0, 0.22, 5.5, 0xffffff, 0, 0, 0.7);
  sfx('pop');
  dropLoot(e.pos, 'slime');
  lifestealKill(e); relicOnKill(e); stats.kills = (stats.kills || 0) + 1;
  if (e.named && !progress.named[e.named]) {
    progress.named[e.named] = true; saveProgressSoon();
    showBanner(e.named + ' 격파!', '네임드 보상: 💎 바람의 결정 +8 · 최대 체력 +4', 2.8);
    grantCrystal(8, new THREE.Vector3(e.pos.x, e.pos.y + 2.4, e.pos.z), '네임드');
    grantMaxHp(4, '최대 체력 +4');
  } else { grantCrystal(1, e.pos); }
}
function damageWolf(e, dmg, dir, force, crit, opts) {
  if (!e.alive) return false;
  opts = opts || { noRelic: false };
  e.aggro = true; if (e.alertT > 0) { e.alertT = 0; hideAlertMark(e); }
  e.hp -= dmg; e.hitFlash = 0.095; e.hitSquash = 0.22;
  e.kb.addScaledVector(dir, force * getKbScale(e));   /* v13: 늑대 0.65 */
  const py = e.pos.y + 1.35 * e.scale;
  popup(String(dmg), new THREE.Vector3(e.pos.x, py, e.pos.z), crit ? 'crit' : '');
  if (opts.counter) popup(opts.riposte ? '일섬!' : '반격!', new THREE.Vector3(e.pos.x, py + 0.6, e.pos.z), opts.riposte ? 'riposte' : 'counter');
  if (e.hp <= 0) { killWolf(e); return true; }
  spawnHitSparks(new THREE.Vector3(e.pos.x, e.pos.y + 0.85, e.pos.z), dir, 0xcfeaff, opts.counter ? 18 : 13);
  spawnBurst(new THREE.Vector3(e.pos.x, e.pos.y + 0.8, e.pos.z), 0xffffff, opts.counter ? 9 : 5, 3.4, { size: 1.0, grav: 4 });
  spawnDust(e.pos, 5, 0.9 * e.scale);
  return true;
}
function updateWolf(e, dt) {
  const t = state.realTime;
  if (!e.alive) {
    if (e.noRespawn) return;
    e.respawnT -= dt;
    if (e.respawnT <= 0 && state.started && Math.hypot(P.pos.x - e.home.x, P.pos.z - e.home.z) > 10) reviveWolf(e);
    return;
  }
  const stunned = updateStun(e, dt, t);
  if (e.hitFlash > 0) { e.hitFlash -= dt; e.matFur.emissive.setHex(0xffffff); e.matFur.emissiveIntensity = 2.2; e.matFur.color.setHex(0xffffff); }
  else { e.matFur.emissive.setHex(0x16304a); e.matFur.emissiveIntensity = 0.25; e.matFur.color.setHex(0xbfd9ef); }
  if (e.hitSquash > 0) e.hitSquash -= dt;
  const dx = P.pos.x - e.pos.x, dz = P.pos.z - e.pos.z, dp = Math.hypot(dx, dz) || 1e-4;
  const dyOk = Math.abs(P.pos.y - e.pos.y) < 4.5;
  if (e.kb.lengthSq() > 0.01) {
    enemyMove(e, e.kb.x * dt, e.kb.z * dt, e.radius);
    e.kb.multiplyScalar(Math.exp(-dt * 3.6));
  }
  e.stateT += dt;
  let gallop = 0;
  if (stunned) {
    e.vis.rotation.z = Math.sin(t * 16) * 0.12;
  } else {
    e.vis.rotation.z *= 0.85;
    switch (e.state) {
      case 'idle': {
        e.vis.position.y *= 0.9;
        e.atkCd -= dt;
        const pSafe = inSafeZone(P.pos.x, P.pos.z);
        const homeD = Math.hypot(e.home.x - e.pos.x, e.home.z - e.pos.z);
        if (e.alertT > 0) {
          /* v6: 발견 경고 '!' — 0.8초 준비 동작 뒤에만 달려든다 */
          e.alertT -= dt;
          e.yaw += shortestAngle(Math.atan2(dx, dz) - e.yaw) * Math.min(1, dt * 6);
          e.vis.position.y = Math.sin(t * 30) * 0.03;
          if (e.alertT <= 0) { e.alertT = 0; e.aggro = true; hideAlertMark(e); }
        } else if (state.started && !e.aggro && !pSafe && dp < 15 && dyOk && P.state !== 'dead') {
          /* aggro 반경 15 (기존 26) — 멀리서는 먼저 알아채지 못한다 */
          e.yaw += shortestAngle(Math.atan2(dx, dz) - e.yaw) * Math.min(1, dt * 6);
          showAlertMark(e, 0.75, 2.05); sfx('tele');
        } else if (e.aggro && !pSafe && dp < 24 && dyOk && P.state !== 'dead') {
          e.yaw += shortestAngle(Math.atan2(dx, dz) - e.yaw) * Math.min(1, dt * 5.5);
          if (dp > 5.2) {
            enemyMove(e, Math.sin(e.yaw) * e.speed * dt, Math.cos(e.yaw) * e.speed * dt, e.radius);
            gallop = 1;
          } else if (dp <= 5.2 && dp > 1.5 && e.atkCd <= 0) {
            e.state = 'windup'; e.stateT = 0;
            spawnTelegraph({ x: e.pos.x, z: e.pos.z, y: e.pos.y + 0.07, radius: 1.5, dur: e.windupDur, color: 0xff2d3c });
            spawnTelegraph({ type: 'lane', x: e.pos.x, z: e.pos.z, y: e.pos.y + 0.08, yaw: e.yaw, width: 1.7, length: 6.4, dur: e.windupDur, color: 0xff2d3c });
            sfx('tele');
          }
        } else {
          e.aggro = false;
          if (homeD > 1.2) {
            const hy = Math.atan2(e.home.x - e.pos.x, e.home.z - e.pos.z);
            e.yaw += shortestAngle(hy - e.yaw) * Math.min(1, dt * 4);
            enemyMove(e, Math.sin(e.yaw) * e.speed * 0.7 * dt, Math.cos(e.yaw) * e.speed * 0.7 * dt, e.radius);
            gallop = 0.8;
          } else {
            e.yaw += Math.sin(t * 0.7 + e.home.x) * dt * 0.3;
          }
        }
        break; }
      case 'windup': {
        const p = clamp(e.stateT / e.windupDur, 0, 1);
        e.vis.position.y = -0.14 * p + Math.sin(t * 40) * 0.02;
        e.vis.rotation.x = 0.16 * p;
        e.yaw += shortestAngle(Math.atan2(dx, dz) - e.yaw) * Math.min(1, dt * 8);
        e.matIce.emissiveIntensity = 1.6 + Math.sin(t * 30) * 0.7;
        if (e.stateT >= e.windupDur) { e.vis.rotation.x = 0;
          e.state = 'lunge'; e.stateT = 0; e.hitDone = false;
          e.lungeDir.set(Math.sin(e.yaw), 0, Math.cos(e.yaw));
          sfx('slash2');
        }
        break; }
      case 'lunge': {
        enemyMove(e, e.lungeDir.x * 15.5 * dt, e.lungeDir.z * 15.5 * dt, e.radius);
        e.vis.position.y = 0.12 + Math.sin(clamp(e.stateT / 0.24, 0, 1) * Math.PI) * 0.28;
        e.vis.rotation.x = 0.18;
        if (Math.random() < 0.5) spawnP(e.pos.x, e.pos.y + 0.5, e.pos.z, rand(-0.6, 0.6), rand(0.3, 1.2), rand(-0.6, 0.6), 0.22, 1.1, 0xcfeaff, 0, 1.4, 0.8);
        if (!e.hitDone && state.started && dyOk && dp < e.radius + 0.95 && P.state !== 'dead') {
          const applied = damagePlayer(Math.round(e.dmg * e.diff.dmg), e.pos, 6.5, { src: e, atk: 'lunge' });
          if (applied) e.hitDone = true;
        }
        if (e.stateT >= 0.24) { e.state = 'recover'; e.stateT = 0; e.vis.rotation.x = 0; }
        break; }
      case 'recover': {
        e.vis.position.y *= 0.85;
        if (e.stateT >= 0.55) { e.state = 'idle'; e.stateT = 0; e.atkCd = rand(1.1, 2.2); }
        break; }
    }
    if (e.state !== 'lunge' && e.state !== 'windup') e.vis.position.y *= 0.85;
  }
  e.pos.y += ((e.plat ? e.plat.y : floorY(e.pos.x, e.pos.z)) - e.pos.y) * Math.min(1, dt * 12);
  e.group.position.copy(e.pos);
  e.group.rotation.y = e.yaw;
  e.walkT += dt * (gallop > 0 ? 13 : 3);
  const sw = Math.sin(e.walkT) * 0.55 * gallop;
  e.legs[0].rotation.x = sw; e.legs[3].rotation.x = sw; e.legs[1].rotation.x = -sw; e.legs[2].rotation.x = -sw;
  e.tail.rotation.y = Math.sin(t * 4 + e.home.x) * 0.35;
  e.head.rotation.x = e.state === 'windup' ? 0.25 : (e.state === 'lunge' ? -0.15 : Math.sin(t * 2.2) * 0.05);
  const sq = e.hitSquash > 0 ? Math.sin(clamp(e.hitSquash / 0.22, 0, 1) * Math.PI) * 0.22 : 0;
  const bark = e.state === 'windup' ? 1.04 : 1;
  e.vis.scale.set((1 + sq * 0.5) * bark, (1 - sq) * bark, (1 + sq * 0.5) * bark);
  updateAlertMarkAnim(e, t);
}

/* ------- boss configurations (4 bosses) ------- */
const BOSS_CFG = {
  arkas: { key: 'arkas', type: 'arkas', name: '아르카스', title: '고대 기사 · 아르카스', sub: '별빛 제단의 수호자', hp: 360, radius: 1.45, scale: 1,
    armor: [0x4c3f86, 0x312a5e], armorEm: [0x120e30, 0x4a0f3a], darkEm: [0x0c0a22, 0x3a0a2e], gold: 0xf0c45c, cloth: 0x9c2f55, bone: 0xf3e8d2,
    eye: 0xffd6ff, glow: 0xff4fd8, blade: 0xbfc4e8, bladeEm: 0x5a3aa8, bladeGlow: 0xff6fe0, slashColor: 0xff8ae6, orb: 0xff5fd6, orbCount: 3, orbSpread: 0.27, orbSpeed: 8.4, orbHoming: 1.5,
    shock: [0xd89bff, 0xff6fe0], burst: [0xcab0ff, 0xff6fe0], trail: [0xc59bff, 0xff5fd6], spark: 0xffc2f4, aura: 0xff4fd8, rage: '격노!', speed: [2.55, 3.25], deco: null },
  frost: { key: 'frost', type: 'frost', name: '서리 거신', title: '서리 거신 · 라그니르', sub: '서리봉 설산 유적의 주인', hp: 430, radius: 1.6, scale: 1.14,
    armor: [0x8fc4e8, 0x4f7ba8], armorEm: [0x123250, 0x2a6aa8], darkEm: [0x0c2238, 0x1e4c80], gold: 0xd6ecff, cloth: 0x3f7fc0, bone: 0xf3f8ff,
    eye: 0xe6fbff, glow: 0x4fc8ff, blade: 0xdff4ff, bladeEm: 0x3f9fe0, bladeGlow: 0x7fe0ff, slashColor: 0x8fe6ff, orb: 0x6fd0ff, orbCount: 5, orbSpread: 0.24, orbSpeed: 7.6, orbHoming: 1.1,
    shock: [0x9fe0ff, 0x4fb8ff], burst: [0xbfeeff, 0x4fc8ff], trail: [0x9fe0ff, 0x4fc8ff], spark: 0xdff6ff, aura: 0x4fc8ff, rage: '빙결 격노!', speed: [2.35, 3.0], deco: 'ice' },
  lava: { key: 'lava', type: 'lava', name: '잿빛 군주', title: '잿빛 군주 · 볼카르', sub: '잿빛 화산의 지배자', hp: 470, radius: 1.5, scale: 1.1,
    armor: [0x3a2c34, 0x1e161c], armorEm: [0x3a0e06, 0x7a1e08], darkEm: [0x240804, 0x5a1406], gold: 0xff8a3c, cloth: 0x7a1e14, bone: 0x2a2024,
    eye: 0xffe0b0, glow: 0xff6a1a, blade: 0x4a3a40, bladeEm: 0xff5a14, bladeGlow: 0xff8a3c, slashColor: 0xff8a3c, orb: 0xff6a24, orbCount: 5, orbSpread: 0.3, orbSpeed: 9.0, orbHoming: 1.7,
    shock: [0xff9a4a, 0xff5a1a], burst: [0xffb066, 0xff6a24], trail: [0xff8a3c, 0xff5a1a], spark: 0xffc896, aura: 0xff6a1a, rage: '용암 폭주!', speed: [2.7, 3.5], deco: 'lava' },
  sky: { key: 'sky', type: 'sky', name: '폭풍 성기사단장', title: '폭풍 성기사단장 · 젠', sub: '천공 신전의 마지막 수호자', hp: 500, radius: 1.45, scale: 1.08,
    armor: [0xe8eefb, 0x9fb0d6], armorEm: [0x1a2850, 0x3a5aa8], darkEm: [0x101a38, 0x2a4a90], gold: 0xffd56a, cloth: 0x2f5ac8, bone: 0xfff2c8,
    eye: 0xfff6d8, glow: 0xffc23c, blade: 0xfff2c0, bladeEm: 0xffb43c, bladeGlow: 0xffd86b, slashColor: 0xffe08a, orb: 0xffd86b, orbCount: 5, orbSpread: 0.22, orbSpeed: 9.6, orbHoming: 1.9,
    shock: [0xffe08a, 0xffc23c], burst: [0xfff2b0, 0xffd56a], trail: [0xffe08a, 0x8fe8ff], spark: 0xfff2c0, aura: 0xffc23c, rage: '폭풍 격노!', speed: [2.8, 3.6], deco: 'sky' },
  kraken: { key: 'kraken', type: 'kraken', name: '심해 크라켄', title: '심해 크라켄 · 아비소스', sub: '심연 산호 해구의 지배자', hp: 540, radius: 1.55, scale: 1.15,
    armor: [0x1f7a96, 0x0f3a55], armorEm: [0x083448, 0x0f6f8a], darkEm: [0x061e2e, 0x0b4a6a], gold: 0x7ff0e0, cloth: 0x0e4a6e, bone: 0xd8fbff,
    eye: 0x9ffff0, glow: 0x2fe0d8, blade: 0xaef8ff, bladeEm: 0x1fb8e8, bladeGlow: 0x5ff0e8, slashColor: 0x5ff0e8, orb: 0x4fe8e0, orbCount: 6, orbSpread: 0.28, orbSpeed: 8.6, orbHoming: 1.6,
    shock: [0x8ff8f0, 0x2fd8d0], burst: [0xbffcf6, 0x3fe0d8], trail: [0x8ff8f0, 0x2fd8d0], spark: 0xd8fffb, aura: 0x2fe0d8, rage: '심연 폭풍!', speed: [2.6, 3.4], deco: 'kraken', spReward: 26, hpReward: 10, atkReward: 0.10 },
  sunlord: { key: 'sunlord', type: 'sunlord', name: '태양 모래 군주', title: '태양 모래 군주 · 라호르', sub: '황금 사막의 파라오', hp: 570, radius: 1.5, scale: 1.12,
    armor: [0xe6bd62, 0xa8742a], armorEm: [0x4a2e08, 0x8a5a12], darkEm: [0x3a2206, 0x7a4a10], gold: 0xffe08a, cloth: 0xb8352a, bone: 0xfff2c8,
    eye: 0xfff4c8, glow: 0xffb02e, blade: 0xffe9a8, bladeEm: 0xff9a1e, bladeGlow: 0xffd05a, slashColor: 0xffd05a, orb: 0xffc23c, orbCount: 5, orbSpread: 0.3, orbSpeed: 9.2, orbHoming: 1.8,
    shock: [0xffe08a, 0xffb02e], burst: [0xfff2c0, 0xffc040], trail: [0xffe08a, 0xffa62e], spark: 0xfff0c0, aura: 0xffb02e, rage: '모래 폭풍!', speed: [2.7, 3.5], deco: 'sun', spReward: 26, hpReward: 10, atkReward: 0.10 },
  forestking: { key: 'forestking', type: 'forestking', name: '고대 숲 정령왕', title: '고대 숲 정령왕 · 실바누스', sub: '환상숲의 영원한 수호자', hp: 600, radius: 1.5, scale: 1.14,
    armor: [0x5a48a0, 0x2a1f5e], armorEm: [0x1a1040, 0x5a3ab8], darkEm: [0x120c30, 0x452c90], gold: 0x7fe8d0, cloth: 0x4fb89e, bone: 0xd8c8ff,
    eye: 0xd8fff4, glow: 0x8f7bff, blade: 0xbfb0ff, bladeEm: 0x7a4fe0, bladeGlow: 0xb79bff, slashColor: 0xb79bff, orb: 0x9f8bff, orbCount: 6, orbSpread: 0.26, orbSpeed: 8.8, orbHoming: 1.9,
    shock: [0xb79bff, 0x6fe8d8], burst: [0xd8c8ff, 0x8f7bff], trail: [0xb79bff, 0x6fe8d8], spark: 0xe6d8ff, aura: 0x8f7bff, rage: '환상의 포자 폭발!', speed: [2.5, 3.3], deco: 'forest', spReward: 28, hpReward: 10, atkReward: 0.12 },
  automaton: { key: 'automaton', type: 'automaton', name: '오토마톤 로드', title: '오토마톤 로드 · 크로니우스', sub: '멈추지 않는 시계탑의 주인', hp: 630, radius: 1.5, scale: 1.1,
    armor: [0xc59a4a, 0x6e5326], armorEm: [0x3a2608, 0x8a5a12], darkEm: [0x2c1e06, 0x6e440e], gold: 0xffd27a, cloth: 0x3a2c1a, bone: 0xf0e0b8,
    eye: 0xfff0b8, glow: 0xffb43c, blade: 0xffe2a0, bladeEm: 0xff8a1e, bladeGlow: 0xffc860, slashColor: 0xffc860, orb: 0xffb43c, orbCount: 6, orbSpread: 0.3, orbSpeed: 9.6, orbHoming: 2.0,
    shock: [0xffe08a, 0xff9a2e], burst: [0xfff0b0, 0xffb43c], trail: [0xffd27a, 0xff8a1e], spark: 0xfff2c0, aura: 0xffa030, rage: '태엽 폭주!', speed: [2.8, 3.6], deco: 'clock', spReward: 28, hpReward: 12, atkReward: 0.12 }
};

/* ------- stun (parry stagger) helpers ------- */
function makeStunFx(e) {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0xffe27a, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 6, 24), mat);
  ring.rotation.x = Math.PI / 2;
  g.add(ring);
  const stars = [];
  const starGeo = new THREE.OctahedronGeometry(0.085, 0);
  for (let i = 0; i < 4; i++) { const s = new THREE.Mesh(starGeo, mat); g.add(s); stars.push(s); }
  g.position.y = e.kind === 'boss' ? 4.05 : e.kind === 'guardian' ? 2.9 : e.kind === 'wolf' ? 1.45 : 1.3;
  g.visible = false;
  e.group.add(g);
  return { group: g, ring: ring, stars: stars, mat: mat };
}
function updateStun(e, dt, t) {
  if (!e.stunT || e.stunT <= 0) return false;
  e.stunT -= dt;
  if (e.stunFx) {
    const fx = e.stunFx;
    fx.group.visible = e.stunT > 0.35 ? true : (Math.floor(t * 18) % 2 === 0);
    fx.group.rotation.y = t * 5.5;
    fx.ring.scale.setScalar(1 + Math.sin(t * 15) * 0.14);
    for (let i = 0; i < fx.stars.length; i++) {
      const s = fx.stars[i]; const a = t * 5.2 + i * (TAU / 4);
      s.position.set(Math.cos(a) * 0.34, Math.sin(a * 2 + i) * 0.08, Math.sin(a) * 0.34);
      s.rotation.y = t * 4 + i; s.rotation.x = t * 3;
    }
    fx.group.visible = fx.group.visible || (e.stunT > 0.35);
  }
  if (e.stunT <= 0) {
    e.stunT = 0;
    if (e.stunFx) e.stunFx.group.visible = false;
    return false;
  }
  return true;
}
function endStun(e) {
  e.stunT = 0;
  if (e.stunFx) e.stunFx.group.visible = false;
}
function stunEnemy(e, dur, fromPos) {
  if (!e.alive) return;
  if (e.kind === 'boss' && (e.state === 'dormant' || e.state === 'wake')) return;
  e.stunT = Math.max(e.stunT || 0, dur);
  const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, d = Math.hypot(dx, dz) || 1;
  const kf = e.kind === 'boss' ? 2.4 : 6.0;
  e.kb.x += dx / d * kf; e.kb.z += dz / d * kf;
  if (e.kind === 'slime') { e.hopT = 0; e.dashState = 0; e.dashT = 0; }
  else if (e.kind === 'wolf') { if (e.state !== 'idle') { e.state = 'recover'; e.stateT = 0; } e.atkCd = Math.max(e.atkCd, 1.0); }
  else if (e.kind === 'guardian') { if (e.state !== 'dormant' && e.state !== 'wake') { e.state = 'stunned'; e.stateT = 0; } }
  else if (e.kind === 'boss') {
    if (e.state !== 'wake' && e.state !== 'roar') {
      e.state = 'stunned'; e.stateT = 0; e.slash.visible = false;
      e.hitDone = true; e.hitDone2 = true; e.slamDone = true; e.orbFired = true;
    }
  }
  if (!e.stunFx) e.stunFx = makeStunFx(e);
  e.stunFx.group.visible = true;
  sfx('stun');
}

/* ------- slime ------- */
function makeSlime(x, z, opts) {
  opts = opts || {};
  const sc = opts.scale || 1;
  const _sp = safeSpawnPos(x, z); x = _sp[0]; z = _sp[1];
  const group = new THREE.Group();
  const vis = new THREE.Group(); group.add(vis);
  const baseColor = opts.color || 0x4fdcae;
  const matBody = toonMat(baseColor, { emissive: 0x0a3a2e, emissiveIntensity: 0.35 });
  const matBelly = toonMat(0x9bf5d9, { emissive: 0x1a6e5a, emissiveIntensity: 0.2 });
  const matEye = toonMat(0x1b2233);
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.52, 20, 14), matBody);
  body.scale.set(1, 0.82, 1); body.position.y = 0.42; body.castShadow = true; vis.add(body);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), matBelly);
  belly.scale.set(1, 0.7, 0.5); belly.position.set(0, 0.34, 0.31); vis.add(belly);
  const eyeGeo = new THREE.SphereGeometry(0.07, 10, 8);
  const eyeL = new THREE.Mesh(eyeGeo, matEye); eyeL.position.set(-0.165, 0.52, 0.42); eyeL.scale.set(0.85, 1.25, 0.6); vis.add(eyeL);
  const eyeR = new THREE.Mesh(eyeGeo, matEye); eyeR.position.set(0.165, 0.52, 0.42); eyeR.scale.set(0.85, 1.25, 0.6); vis.add(eyeR);
  const glintGeo = new THREE.SphereGeometry(0.022, 6, 5); const glintM = basicMat(0xffffff);
  const gL = new THREE.Mesh(glintGeo, glintM); gL.position.set(-0.15, 0.55, 0.455); vis.add(gL);
  const gR = new THREE.Mesh(glintGeo, glintM); gR.position.set(0.182, 0.55, 0.455); vis.add(gR);
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), matEye); mouth.scale.set(1.1, 0.55, 0.4); mouth.position.set(0, 0.39, 0.47); vis.add(mouth);
  const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.3, 5), toonMat(0x59c96a)); leaf.position.set(0.1, 0.95, -0.02); leaf.rotation.z = -0.55; vis.add(leaf);
  group.scale.setScalar(sc);
  const home = new THREE.Vector3(x, floorY(x, z), z);
  group.position.copy(home);
  scene.add(group);
  const e = {
    kind: 'slime', group: group, vis: vis, body: body, matBody: matBody, matBelly: matBelly, scale: sc, noRespawn: !!opts.noRespawn,
    baseColor: baseColor, baseEmissive: 0x0a3a2e, alive: true, hp: 26 * sc, maxHp: 26 * sc, radius: 0.55 * sc,
    diff: zoneDiffAt(x, z), windupDur: zoneDiffAt(x, z).windup, aggro: false, alertT: 0, alertMark: null, alertY: 1.6 * sc,
    home: home, pos: group.position, yaw: Math.random() * TAU, seed: Math.random() * 6,
    hopT: 0, hopDur: 0.55, hopDir: new THREE.Vector3(), hopSpeed: 0, hopCd: rand(0.3, 1.2), landSquash: 0,
    kb: new THREE.Vector3(), hitFlash: 0, touchCd: 0, respawnT: 0,
    stunT: 0, stunFx: null, hitSquash: 0, dashState: 0, dashT: 0, atkCd: rand(1.6, 3.2), dashDir: new THREE.Vector3(),
    update: function (dt) { updateSlime(e, dt); }
  };
  enemies.push(e);
  return e;
}
function reviveSlime(e) {
  e.alive = true; e.hp = e.maxHp; e.group.visible = true;
  e.pos.copy(e.home); e.hopT = 0; e.hopCd = rand(0.4, 1.1); e.landSquash = 0; e.kb.set(0, 0, 0); e.hitFlash = 0;
  e.stunT = 0; e.hitSquash = 0; e.dashState = 0; e.dashT = 0; e.atkCd = rand(1.6, 3.0);
  e.aggro = false; e.alertT = 0; hideAlertMark(e);
  if (e.stunFx) e.stunFx.group.visible = false;
  e.vis.scale.set(1, 1, 1); e.vis.rotation.z = 0; e.matBody.color.setHex(e.baseColor); e.matBelly.color.setHex(0x9bf5d9);
  spawnBurst(e.home, 0x9bf5d9, 8, 2.5, { grav: 0, size: 1.1 });
}
function killSlime(e) {
  e.alive = false; e.group.visible = false;
  e.respawnT = e.noRespawn ? 0 : 22;
  e.dashState = 0; endStun(e);
  spawnBurst(new THREE.Vector3(e.pos.x, e.pos.y + 0.4, e.pos.z), 0x6ff0c8, 16, 5.5, { size: 1.3 });
  spawnP(e.pos.x, e.pos.y + 0.5, e.pos.z, 0, 0.3, 0, 0.22, 5.5, 0xffffff, 0, 0, 0.7);
  sfx('pop');
  dropLoot(e.pos, 'slime');
  lifestealKill(e); relicOnKill(e); stats.kills = (stats.kills || 0) + 1;
  grantCrystal(1, e.pos);   /* v12: 잡몹은 소량의 바람의 결정만 — 레벨·경험치 없음 */
  gateGuardKilled(e);       /* v13: 보스방 수호 몹이면 → 결계 등불 점등 */
}
function damageSlime(e, dmg, dir, force, crit, opts) {
  if (!e.alive) return false;
  opts = opts || { noRelic: false };
  e.aggro = true; if (e.alertT > 0) { e.alertT = 0; hideAlertMark(e); }
  e.hp -= dmg; e.hitFlash = 0.095; e.hitSquash = 0.24;
  e.kb.addScaledVector(dir, force * getKbScale(e));   /* v13: 슬라임 1.0 */
  if (e.dashState === 2) { e.dashState = 0; e.dashT = 0; e.atkCd = rand(1.8, 2.8); }
  const py = e.pos.y + 1.12 * e.scale;
  popup(String(dmg), new THREE.Vector3(e.pos.x, py, e.pos.z), crit ? 'crit' : '');
  if (opts.counter) popup(opts.riposte ? '일섬!' : '반격!', new THREE.Vector3(e.pos.x, py + 0.6, e.pos.z), opts.riposte ? 'riposte' : 'counter');
  if (e.hp <= 0) { killSlime(e); return true; }
  spawnHitSparks(new THREE.Vector3(e.pos.x, e.pos.y + 0.55, e.pos.z), dir, 0x9bf5d9, opts.counter ? 18 : 13);
  spawnBurst(new THREE.Vector3(e.pos.x, e.pos.y + 0.45, e.pos.z), 0xfff6d8, opts.counter ? 9 : 5, 3.2, { size: 1.0, grav: 4 });
  spawnDust(e.pos, opts.riposte ? 8 : 5, (opts.riposte ? 1.2 : 0.8) * e.scale);
  spawnP(e.pos.x + dir.x * 0.35, e.pos.y + 0.55, e.pos.z + dir.z * 0.35, 0, 0.5, 0, 0.14, 5.2, 0xffffff, 0, 0, 0.85);
  return true;
}
function updateSlime(e, dt) {
  const t = state.realTime;
  if (!e.alive) {
    if (e.noRespawn) return;
    e.respawnT -= dt;
    if (e.respawnT <= 0 && state.started && Math.hypot(P.pos.x - e.home.x, P.pos.z - e.home.z) > 8) reviveSlime(e);
    return;
  }
  const stunned = updateStun(e, dt, t);
  if (e.hitFlash > 0) {
    e.hitFlash -= dt;
    e.matBody.emissive.setHex(0xffffff); e.matBody.emissiveIntensity = 2.4;
    e.matBody.color.setHex(0xffffff); e.matBelly.color.setHex(0xffffff);
  } else {
    e.matBody.emissive.setHex(e.baseEmissive); e.matBody.emissiveIntensity = 0.35;
    e.matBody.color.setHex(e.baseColor); e.matBelly.color.setHex(0x9bf5d9);
  }
  if (e.hitSquash > 0) e.hitSquash -= dt;
  const dx = P.pos.x - e.pos.x, dz = P.pos.z - e.pos.z;
  const dp = Math.hypot(dx, dz) || 1e-4;
  if (e.kb.lengthSq() > 0.01) {
    const kbs = Math.hypot(e.kb.x, e.kb.z);
    enemyMove(e, e.kb.x * dt, e.kb.z * dt, e.radius);
    e.kb.multiplyScalar(Math.exp(-dt * 3.4));
    if (kbs > 4.5) {
      e.kbTrail = (e.kbTrail || 0) - dt;
      if (e.kbTrail <= 0) {
        e.kbTrail = 0.04;
        spawnDust(e.pos, 2, 0.85 * e.scale);
        spawnP(e.pos.x, e.pos.y + 0.4 * e.scale, e.pos.z, rand(-1.2, 1.2), rand(0.4, 1.6), rand(-1.2, 1.2), 0.24, 1.1, 0xfff4de, 1.5, 1.6, 0.8);
      }
    }
  }
  let jump = 0;
  const pSafe = inSafeZone(P.pos.x, P.pos.z);
  if (!stunned && e.alertT > 0) {
    /* v6: 슬라임 경고 '!' — 발견 직후 웅크리며 준비 (0.8s → 0.34s) */
    e.alertT -= dt; e.hopT = 0;
    e.yaw += shortestAngle(Math.atan2(dx, dz) - e.yaw) * Math.min(1, dt * 9);
    if (e.alertT <= 0) { e.alertT = 0; e.aggro = true; hideAlertMark(e); }
  } else if (!stunned && e.dashState === 1) {
    // dash telegraph: crouch, flash red, face the player
    e.dashT -= dt; e.hopT = 0;
    const ty = Math.atan2(dx, dz);
    e.yaw += shortestAngle(ty - e.yaw) * Math.min(1, dt * 12);
    const fl = 0.5 + 0.5 * Math.sin(t * 34);
    e.matBody.emissive.setHex(0xff1626); e.matBody.emissiveIntensity = 0.55 + fl * 0.9;
    e.matBody.color.setHex(fl > 0.5 ? 0xff4a3c : 0xc8282c);
    /* v6: 차지 모션 — 뒤로 웅크렸다가(스쿼시) 통통 부풀며 목표를 조준 */
    e.vis.position.z = -0.18 * clamp(1 - e.dashT / Math.max(0.1, e.windupDur), 0, 1);
    if (Math.random() < 0.55) spawnP(e.pos.x + rand(-0.4, 0.4), e.pos.y + rand(0.15, 0.9), e.pos.z + rand(-0.4, 0.4), rand(-0.6, 0.6), rand(0.6, 1.7), rand(-0.6, 0.6), 0.22, 1.0, 0xff4a52, 0, 1.5, 0.9);
    if (e.dashT <= 0) {
      e.dashState = 2; e.dashT = 0.32; e.vis.position.z = 0;
      e.dashDir.set(Math.sin(e.yaw), 0, Math.cos(e.yaw));
      sfx('slash2'); spawnDust(e.pos, 6, 0.9);
      spawnBurst(new THREE.Vector3(e.pos.x, e.pos.y + 0.5, e.pos.z), 0xffd24a, 8, 3.0, { grav: 0, size: 1.1 });
    }
  } else if (!stunned && e.dashState === 2) {
    e.dashT -= dt;
    enemyMove(e, e.dashDir.x * 11.5 * dt, e.dashDir.z * 11.5 * dt, e.radius);
    if (Math.random() < 0.6) spawnDust(e.pos, 1, 0.85);
    spawnP(e.pos.x, e.pos.y + 0.45, e.pos.z, rand(-0.5, 0.5), rand(0.2, 1.0), rand(-0.5, 0.5), 0.2, 1.2, 0xff6a5a, 0, 1.5, 0.8);
    if (e.touchCd <= 0 && state.started && dp < e.radius + 0.72 && P.state !== 'dead') {
      const hit = damagePlayer(Math.round(3 * e.diff.dmg), e.pos, 6, { src: e, atk: 'dash' });
      e.touchCd = hit ? 0.9 : 0.35;
      if (hit) { e.dashState = 0; e.dashT = 0; e.atkCd = rand(2.0, 3.2); e.kb.set(-e.dashDir.x * 3.4, 0, -e.dashDir.z * 3.4); e.landSquash = 0.18; }
    }
    if (e.dashT <= 0) { e.dashState = 0; e.atkCd = rand(2.0, 3.2); }
  } else if (!stunned && e.hopT > 0) {
    e.hopT -= dt;
    const prog = 1 - clamp(e.hopT / e.hopDur, 0, 1);
    jump = Math.sin(prog * Math.PI);
    enemyMove(e, e.hopDir.x * e.hopSpeed * dt, e.hopDir.z * e.hopSpeed * dt, e.radius);
    if (e.hopT <= 0) { e.landSquash = 0.22; spawnDust(e.pos, 4, 0.5); }
  } else if (e.landSquash > 0) {
    e.landSquash -= dt;
  }
  const squash = e.landSquash > 0 ? Math.sin(clamp(e.landSquash / 0.22, 0, 1) * Math.PI) : 0;
  const near = state.started && !pSafe && dp < (e.aggro ? 15 : 11.5);
  if (stunned) {
    e.yaw += dt * 4.5;
    if (e.hopT > 0) e.hopT = 0;
  } else if (near) {
    const ty = Math.atan2(dx, dz);
    if (!e.aggro && e.alertT <= 0 && e.dashState === 0 && e.hopT <= 0) {
      /* v6: 첫 발견 — '!' 경고 + 0.8초(후반 0.34초) 준비 자세 */
      showAlertMark(e, e.windupDur, 1.6 * e.scale); sfx('tele');
      e.yaw += shortestAngle(ty - e.yaw) * Math.min(1, dt * 9);
    }
    if (e.aggro && e.dashState === 0) e.yaw += shortestAngle(ty - e.yaw) * Math.min(1, dt * 9);
    if (e.hopT <= 0 && e.dashState === 0 && e.alertT <= 0) {
      e.hopCd -= dt;
      e.atkCd -= dt;
      if (e.aggro && e.atkCd <= 0 && dp < 7.2 && dp > 0.95 && e.touchCd <= 0 && P.state !== 'dead') {
        // wind up a dash attack: crouch + red ground ring + dash LANE telegraph
        e.dashState = 1; e.dashT = e.windupDur;
        const fy0 = entFloor(e, e.pos.x, e.pos.z);
        spawnTelegraph({ x: e.pos.x, z: e.pos.z, y: fy0 + 0.06, radius: 1.55, dur: e.windupDur, color: 0xff2d3c });
        spawnTelegraph({ type: 'lane', x: e.pos.x, z: e.pos.z, y: fy0 + 0.08, yaw: ty, width: 1.9, length: 6.6, dur: e.windupDur, color: 0xff4a22 });
        spawnBurst(new THREE.Vector3(e.pos.x, e.pos.y + 0.5, e.pos.z), 0xff5a5a, 8, 2.6, { grav: 0, size: 0.9 });
        sfx('tele');
      } else if (e.atkCd <= 0) { e.atkCd = 0.3; }
      if (e.aggro && e.hopCd <= 0 && e.dashState === 0) {
        const homeD = Math.hypot(e.home.x - e.pos.x, e.home.z - e.pos.z);
        const goHome = dp > 14 || homeD > 9;
        const tx = goHome ? e.home.x : P.pos.x, tz = goHome ? e.home.z : P.pos.z;
        const ddx = tx - e.pos.x, ddz = tz - e.pos.z; const dd = Math.hypot(ddx, ddz) || 1;
        e.hopDir.set(ddx / dd, 0, ddz / dd);
        e.hopSpeed = clamp(dd * 1.6, 1.0, 5.8) / 0.55;
        e.hopDur = 0.55; e.hopT = 0.55;
        e.hopCd = rand(0.5, 1.05);
      }
    }
  }
  if (e.touchCd > 0) e.touchCd -= dt;
  /* v11: 몸통 접촉(touch) 피해 제거 — 슬라임의 유일한 공격은 예고(0.86s 움츠림 + 붉은 링·돌진 궤적) 후 돌진뿐이다 */
  e.pos.y += (entFloor(e, e.pos.x, e.pos.z) - e.pos.y) * Math.min(1, dt * 12);
  e.group.position.copy(e.pos);
  e.group.rotation.y = e.yaw;
  e.vis.position.y = jump * 0.62;
  let sy = 1 + 0.16 * jump - 0.26 * squash;
  let sxz = 1 - 0.11 * jump + 0.17 * squash;
  if (e.hitSquash > 0) {
    const q = clamp(e.hitSquash / 0.24, 0, 1);
    const sq = Math.sin(q * Math.PI) * 0.42;
    sy *= 1 - sq; sxz *= 1 + sq * 0.55;
  }
  if (!stunned && e.dashState === 1) { sy *= 0.7 + Math.sin(t * 26) * 0.05; sxz *= 1.24; }
  e.vis.scale.set(sxz, sy, sxz);
  e.vis.rotation.z = stunned ? Math.sin(t * 16) * 0.18 : (e.dashState === 1 ? Math.sin(t * 30) * 0.06 : 0);
  if (!near && e.hopT <= 0 && e.landSquash <= 0 && e.hitSquash <= 0 && !stunned && e.dashState === 0) {
    const b = Math.sin(t * 2.4 + e.seed);
    e.vis.scale.set(1 + b * 0.025, 1 - b * 0.035, 1 + b * 0.025);
    e.vis.position.y = 0;
  }
  updateAlertMarkAnim(e, t);
}

/* ------- stone guardian (and elemental variants) ------- */
const GUARDIAN_PAL = {
  stone: { stone: 0xa6b0c8, dark: 0x7e8aa8, moss: 0x78b76a, blade: 0xcfd6ea, bladeEm: 0x66f0ff, eye: 0x9ff8ff, eyeEm: 0x66f0ff, rune: 0x9ff8ff, runeEm: 0x55e8ff, em: 0x101830,
    hp: 72, rad: 0.85, speed: 1.95, windup: 0.62, slamR: 3.7, slamDmg: 4, recover: 0.85, atkRange: 4.3, shockColor: 0xbdf6ff, scale: 1.12 },
  elite: { stone: 0x6b7aa6, dark: 0x46517a, moss: 0xd9574f, blade: 0xffd9cf, bladeEm: 0xff4a2e, eye: 0xffd6c8, eyeEm: 0xff4a2e, rune: 0xffd08a, runeEm: 0xff7a2a, em: 0x2a0e14,
    hp: 110, rad: 0.95, speed: 2.75, windup: 0.5, slamR: 4.6, slamDmg: 5, recover: 0.72, atkRange: 4.6, shockColor: 0xffcf7a, scale: 1.3, eliteFlags: true },
  frost: { stone: 0xcfe6f6, dark: 0x8fb0cf, moss: 0xe8f6ff, blade: 0xdff6ff, bladeEm: 0x66d8ff, eye: 0xcff4ff, eyeEm: 0x55d0ff, rune: 0xcff4ff, runeEm: 0x55d0ff, em: 0x16304a,
    hp: 88, rad: 0.9, speed: 2.05, windup: 0.62, slamR: 4.0, slamDmg: 4, recover: 0.85, atkRange: 4.4, shockColor: 0xcff4ff, scale: 1.14 },
  lava: { stone: 0x3a2e3a, dark: 0x241c28, moss: 0xff7a2a, blade: 0xffb066, bladeEm: 0xff5a14, eye: 0xffd0a0, eyeEm: 0xff6a1a, rune: 0xffb04a, runeEm: 0xff6a1a, em: 0x3a0c04,
    hp: 132, rad: 1.08, speed: 1.8, windup: 0.7, slamR: 4.5, slamDmg: 5, recover: 0.95, atkRange: 4.6, shockColor: 0xffb066, scale: 1.28, eliteFlags: true },
  flame: { stone: 0x7a2a2a, dark: 0x3a1a1e, moss: 0xffd05a, blade: 0xffe0b0, bladeEm: 0xff7a2a, eye: 0xfff0c0, eyeEm: 0xff8a2a, rune: 0xffd08a, runeEm: 0xff7a2a, em: 0x3a120a,
    hp: 120, rad: 0.95, speed: 2.7, windup: 0.5, slamR: 4.6, slamDmg: 5, recover: 0.72, atkRange: 4.6, shockColor: 0xffcf7a, scale: 1.3, eliteFlags: true },
  sky: { stone: 0xe6ecfb, dark: 0xb6c2de, moss: 0xffd56a, blade: 0xfff2c0, bladeEm: 0xffc23c, eye: 0xcff4ff, eyeEm: 0x55c8ff, rune: 0xffe08a, runeEm: 0xffb43c, em: 0x1a2a4a,
    hp: 96, rad: 0.95, speed: 2.1, windup: 0.58, slamR: 4.1, slamDmg: 4, recover: 0.8, atkRange: 4.4, shockColor: 0xffe08a, scale: 1.2, eliteFlags: true },
  /* v5: 심연 산호 해구 — 심해 전사 · 어인 / 황금 사막 — 미라 · 스카라브 / 버섯숲 — 포자 정령 · 버섯 골렘 / 시계탑 — 기계 골렘 · 시계태엽 기사 */
  deep: { stone: 0x3f8f9f, dark: 0x1f5568, moss: 0x7fffe0, blade: 0xbff8ff, bladeEm: 0x2fd8f0, eye: 0xd8ffff, eyeEm: 0x3fe8ff, rune: 0x7fffe0, runeEm: 0x2fe0c8, em: 0x08303c,
    hp: 94, rad: 0.9, speed: 2.25, windup: 0.58, slamR: 4.1, slamDmg: 4, recover: 0.8, atkRange: 4.4, shockColor: 0x8ff8f0, scale: 1.16 },
  fishman: { stone: 0x4f7fc0, dark: 0x2c4a7e, moss: 0x9fe8ff, blade: 0xdff6ff, bladeEm: 0x4fb8ff, eye: 0xe6fbff, eyeEm: 0x5fc8ff, rune: 0x9fe8ff, runeEm: 0x3fb0ff, em: 0x0c2040,
    hp: 82, rad: 0.86, speed: 2.75, windup: 0.5, slamR: 3.9, slamDmg: 4, recover: 0.72, atkRange: 4.2, shockColor: 0xaee4ff, scale: 1.1 },
  mummy: { stone: 0xded0ae, dark: 0x9c8b66, moss: 0xf4e8c8, blade: 0xffe9a8, bladeEm: 0xffb43c, eye: 0xffe9b0, eyeEm: 0xffb02e, rune: 0xffd27a, runeEm: 0xffa22e, em: 0x3a2e14,
    hp: 100, rad: 0.92, speed: 1.95, windup: 0.64, slamR: 4.0, slamDmg: 5, recover: 0.88, atkRange: 4.4, shockColor: 0xffe0a0, scale: 1.16 },
  scarab: { stone: 0x2f6f9f, dark: 0x1a4668, moss: 0xffd05a, blade: 0xffe9a8, bladeEm: 0xffb43c, eye: 0xfff0b8, eyeEm: 0xffc23c, rune: 0xffd86a, runeEm: 0xffa62e, em: 0x1a2444,
    hp: 112, rad: 0.95, speed: 2.55, windup: 0.54, slamR: 4.3, slamDmg: 5, recover: 0.76, atkRange: 4.5, shockColor: 0xffe08a, scale: 1.2, eliteFlags: true },
  spore: { stone: 0x7a5ab8, dark: 0x4a347e, moss: 0x7fffe0, blade: 0xd8c8ff, bladeEm: 0xa47bff, eye: 0xe6fffb, eyeEm: 0x6fe8ff, rune: 0x9fffe8, runeEm: 0x5fe0d8, em: 0x1e1240,
    hp: 86, rad: 0.88, speed: 2.4, windup: 0.56, slamR: 4.0, slamDmg: 4, recover: 0.78, atkRange: 4.3, shockColor: 0xb79bff, scale: 1.12 },
  mushgolem: { stone: 0x5f8f7e, dark: 0x3a5a52, moss: 0xc59bff, blade: 0x9fffe0, bladeEm: 0x5fe8d0, eye: 0xfff0b0, eyeEm: 0xffd05a, rune: 0x7fffe0, runeEm: 0x4fd8c8, em: 0x102c34,
    hp: 140, rad: 1.08, speed: 1.75, windup: 0.72, slamR: 4.6, slamDmg: 5, recover: 0.98, atkRange: 4.6, shockColor: 0x9fe8ff, scale: 1.3, eliteFlags: true },
  gear: { stone: 0xc9a24e, dark: 0x6e5326, moss: 0xffd27a, blade: 0xffe8a8, bladeEm: 0xffa22e, eye: 0xfff0b8, eyeEm: 0xffb43c, rune: 0xffd27a, runeEm: 0xff9a2e, em: 0x30240c,
    hp: 136, rad: 1.06, speed: 1.85, windup: 0.7, slamR: 4.5, slamDmg: 5, recover: 0.95, atkRange: 4.6, shockColor: 0xffd27a, scale: 1.28, eliteFlags: true },
  clockknight: { stone: 0xd9b46a, dark: 0x7a5a2e, moss: 0xffe2a0, blade: 0xfff0c8, bladeEm: 0xffc23c, eye: 0xfff6d0, eyeEm: 0xffc84a, rune: 0xffe08a, runeEm: 0xffaa2e, em: 0x30240c,
    hp: 118, rad: 0.94, speed: 2.85, windup: 0.48, slamR: 4.2, slamDmg: 5, recover: 0.7, atkRange: 4.4, shockColor: 0xffe08a, scale: 1.2, eliteFlags: true }
};
function makeGuardian(x, z, opts) {
  opts = opts || {};
  const variant = opts.variant || (opts.elite ? 'elite' : 'stone');
  const _sp = safeSpawnPos(x, z); x = _sp[0]; z = _sp[1];
  const _gdiff = zoneDiffAt(x, z);
  const pl = GUARDIAN_PAL[variant] || GUARDIAN_PAL.stone;
  const elite = pl.eliteFlags;
  const named = opts.named || null;
  const group = new THREE.Group();
  const vis = new THREE.Group(); group.add(vis);
  const matStone = toonMat(pl.stone, { emissive: pl.em, emissiveIntensity: 0.15 });
  const matDark = toonMat(pl.dark, { emissive: pl.em, emissiveIntensity: 0.15 });
  const matMoss = toonMat(pl.moss);
  const matGold = toonMat(0xf0c45c, { emissive: 0x6b4a10, emissiveIntensity: 0.3 });
  const matBlade = toonMat(pl.blade, { emissive: pl.bladeEm, emissiveIntensity: 0.55 });
  const eyeMat = toonMat(pl.eye, { emissive: pl.eyeEm, emissiveIntensity: 0.25 });
  const runeMat = toonMat(pl.rune, { emissive: pl.runeEm, emissiveIntensity: 0.15 });
  function add(parent, geo, mat, px, py, pz) { const m = new THREE.Mesh(geo, mat); m.position.set(px || 0, py || 0, pz || 0); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; }
  add(vis, new THREE.BoxGeometry(0.44, 0.55, 0.48), matDark, -0.32, 0.28, 0);
  add(vis, new THREE.BoxGeometry(0.44, 0.55, 0.48), matDark, 0.32, 0.28, 0);
  add(vis, new THREE.BoxGeometry(1.06, 1.0, 0.74), matStone, 0, 1.05, 0);
  add(vis, new THREE.BoxGeometry(1.16, 0.22, 0.82), matDark, 0, 1.5, 0);
  const rune = add(vis, new THREE.OctahedronGeometry(0.18, 0), runeMat, 0, 1.1, 0.39); rune.scale.set(1, 1.25, 0.35);
  add(vis, new THREE.BoxGeometry(0.5, 0.4, 0.58), matStone, -0.72, 1.46, 0);
  add(vis, new THREE.BoxGeometry(0.5, 0.4, 0.58), matStone, 0.72, 1.46, 0);
  add(vis, new THREE.BoxGeometry(0.56, 0.07, 0.56), matMoss, 0.72, 1.69, 0);
  add(vis, new THREE.BoxGeometry(0.3, 0.06, 0.4), matMoss, -0.5, 1.05, 0.36).rotation.z = 0.3;
  add(vis, new THREE.BoxGeometry(0.54, 0.48, 0.5), matStone, 0, 1.82, 0);
  add(vis, new THREE.BoxGeometry(0.34, 0.09, 0.05), eyeMat, 0, 1.84, 0.26);
  add(vis, new THREE.BoxGeometry(0.6, 0.1, 0.55), matDark, 0, 2.09, 0);
  if (elite) {
    add(vis, new THREE.BoxGeometry(0.16, 0.46, 0.44), matGold, 0, 2.35, -0.02);
    const hL = add(vis, new THREE.ConeGeometry(0.11, 0.46, 5), matGold, -0.34, 2.32, 0); hL.rotation.z = 0.55;
    const hR = add(vis, new THREE.ConeGeometry(0.11, 0.46, 5), matGold, 0.34, 2.32, 0); hR.rotation.z = -0.55;
    add(vis, new THREE.BoxGeometry(1.3, 0.16, 0.86), matGold, 0, 1.62, 0);
  }
  if (variant === 'frost') {
    /* ice crystalfall crown & frozen shoulder shards */
    for (let k = 0; k < 3; k++) add(vis, new THREE.ConeGeometry(0.09, 0.42 + k * 0.08, 5), matBlade, (k - 1) * 0.2, 2.34, -0.02);
    [-1, 1].forEach(function (s) { const sh = add(vis, new THREE.OctahedronGeometry(0.16, 0), runeMat, s * 0.8, 1.86, 0); sh.scale.set(0.7, 1.6, 0.7); });
  } else if (variant === 'lava') {
    add(vis, new THREE.BoxGeometry(0.22, 0.7, 0.08), runeMat, 0, 1.05, 0.38);
    add(vis, new THREE.BoxGeometry(0.7, 0.12, 0.08), runeMat, 0, 1.4, 0.39);
    [-1, 1].forEach(function (s) { const sh = add(vis, new THREE.ConeGeometry(0.14, 0.4, 5), runeMat, s * 0.72, 1.86, 0); sh.rotation.z = -s * 0.3; });
  } else if (variant === 'sky') {
    const halo = add(vis, new THREE.TorusGeometry(0.34, 0.045, 6, 20), matGold, 0, 2.42, 0); halo.rotation.x = Math.PI / 2;
    [-1, 1].forEach(function (s) {
      const wing = add(vis, new THREE.BoxGeometry(0.5, 0.08, 0.22), matGold, s * 0.82, 1.9, -0.26); wing.rotation.z = s * 0.5;
      const wing2 = add(vis, new THREE.BoxGeometry(0.36, 0.07, 0.18), matBlade, s * 0.98, 2.12, -0.3); wing2.rotation.z = s * 0.7;
    });
  } else if (variant === 'deep' || variant === 'fishman') {
    /* sea crest fins, gill slits & shoulder fins */
    for (let k = 0; k < 3; k++) add(vis, new THREE.ConeGeometry(0.1, 0.5 + k * 0.1, 5), matBlade, (k - 1) * 0.18, 2.34 + (k === 1 ? 0.08 : 0), -0.04).rotation.x = -0.25;
    [-1, 1].forEach(function (s) {
      const fin = add(vis, new THREE.ConeGeometry(0.16, 0.62, 4), matBlade, s * 0.86, 1.95, -0.12); fin.rotation.z = s * 0.9; fin.scale.z = 0.5;
      add(vis, new THREE.BoxGeometry(0.3, 0.06, 0.04), runeMat, s * 0.32, 1.6, 0.38);
    });
    const tailFin = add(vis, new THREE.ConeGeometry(0.12, 0.55, 4), matBlade, 0, 2.5, -0.24); tailFin.rotation.x = -0.6;
  } else if (variant === 'mummy') {
    /* bandage wraps & ceremonial headpiece */
    for (let k = 0; k < 4; k++) { const wrap = add(vis, new THREE.BoxGeometry(1.1 - k * 0.04, 0.09, 0.8), matMoss, 0, 0.82 + k * 0.34, 0); wrap.rotation.z = (k % 2 ? 0.08 : -0.08); }
    const brow = add(vis, new THREE.BoxGeometry(0.58, 0.1, 0.54), matMoss, 0, 1.95, 0.02); brow.rotation.z = 0.12;
    add(vis, new THREE.ConeGeometry(0.1, 0.4, 4), matGold, 0, 2.34, 0.06);
  } else if (variant === 'scarab') {
    /* wing casings, horn & mandibles */
    const wing = add(vis, new THREE.SphereGeometry(0.62, 10, 8), matBlade, 0, 1.55, -0.5); wing.scale.set(1.1, 1.2, 0.45);
    add(vis, new THREE.BoxGeometry(0.12, 0.72, 0.1), matDark, 0, 1.55, -0.52);
    const horn = add(vis, new THREE.ConeGeometry(0.13, 0.62, 6), matGold, 0, 2.3, 0.28); horn.rotation.x = 0.9;
    [-1, 1].forEach(function (s) { const md = add(vis, new THREE.ConeGeometry(0.1, 0.4, 5), matGold, s * 0.3, 2.26, 0.04); md.rotation.z = -s * 0.5; });
  } else if (variant === 'spore') {
    /* glowing mushroom cap + drifting spore orbs */
    const cap = add(vis, new THREE.SphereGeometry(0.62, 12, 8), matBlade, 0, 2.26, 0); cap.scale.set(1, 0.55, 1);
    add(vis, new THREE.ConeGeometry(0.56, 0.4, 12), runeMat, 0, 2.56, 0);
    add(vis, new THREE.CylinderGeometry(0.14, 0.2, 0.3, 8), matMoss, 0, 2.05, 0);
    add(vis, new THREE.IcosahedronGeometry(0.2, 0), runeMat, 0.8, 2.12, 0.2);
    add(vis, new THREE.IcosahedronGeometry(0.15, 0), runeMat, -0.74, 1.96, -0.1);
  } else if (variant === 'mushgolem') {
    /* mushroom caps on shoulders and head */
    const capL = add(vis, new THREE.SphereGeometry(0.52, 10, 8), matMoss, -0.78, 1.98, 0); capL.scale.set(1.2, 0.6, 1.2);
    const capR = add(vis, new THREE.SphereGeometry(0.52, 10, 8), matMoss, 0.78, 1.98, 0); capR.scale.set(1.2, 0.6, 1.2);
    const capH = add(vis, new THREE.SphereGeometry(0.42, 10, 8), matBlade, 0, 2.34, 0); capH.scale.set(1.2, 0.62, 1.2);
    add(vis, new THREE.CylinderGeometry(0.16, 0.24, 0.3, 8), runeMat, 0, 2.14, 0);
  } else if (variant === 'gear') {
    /* brass cog shoulders, chest dial & exhaust stack */
    [-1, 1].forEach(function (s) {
      const gd = add(vis, new THREE.CylinderGeometry(0.4, 0.4, 0.16, 10), matGold, s * 0.86, 1.9, 0); gd.rotation.z = Math.PI / 2;
      add(vis, new THREE.CylinderGeometry(0.16, 0.16, 0.2, 8), matDark, s * 0.9, 1.9, 0).rotation.z = Math.PI / 2;
    });
    const dial = add(vis, new THREE.CylinderGeometry(0.3, 0.3, 0.1, 12), matGold, 0, 1.05, 0.4); dial.rotation.x = Math.PI / 2;
    add(vis, new THREE.BoxGeometry(0.08, 0.5, 0.06), matBlade, 0, 1.05, 0.46);
    add(vis, new THREE.CylinderGeometry(0.12, 0.16, 0.5, 8), matDark, 0.36, 2.24, -0.1);
    add(vis, new THREE.ConeGeometry(0.14, 0.42, 6), matGold, 0, 2.34, 0);
  } else if (variant === 'clockknight') {
    /* clock-face halo & winding key */
    const halo = add(vis, new THREE.TorusGeometry(0.42, 0.07, 8, 20), matGold, 0, 2.32, -0.26);
    for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; add(vis, new THREE.BoxGeometry(0.12, 0.14, 0.08), matGold, Math.cos(a) * 0.48, 2.32 + Math.sin(a) * 0.48, -0.26); }
    add(vis, new THREE.BoxGeometry(0.14, 0.5, 0.08), matBlade, 0, 2.32, -0.26);
    const keyRing = add(vis, new THREE.TorusGeometry(0.22, 0.06, 6, 14), matGold, 0, 1.5, -0.62);
    add(vis, new THREE.BoxGeometry(0.1, 0.62, 0.1), matGold, 0, 1.5, -0.56);
    add(vis, new THREE.ConeGeometry(0.16, 0.5, 4), matBlade, 0, 2.9, 0.06);
  }
  /* v6 detail: guardian shoulder pauldrons + glowing eye aura */
  [-1, 1].forEach(function (s) {
    const pd = add(vis, new THREE.SphereGeometry(0.34, 12, 8), matDark, s * 0.82, 1.72, 0); pd.scale.set(1.1, 0.72, 1.05);
    add(vis, new THREE.BoxGeometry(0.44, 0.09, 0.5), matGold, s * 0.82, 1.9, 0);
  });
  const eyeGlow = glowSprite(pl.eyeEm, 0.85, 0.42); eyeGlow.position.set(0, 1.84, 0.32); vis.add(eyeGlow);
  const armL = new THREE.Group(); armL.position.set(-0.76, 1.42, 0); vis.add(armL);
  add(armL, new THREE.BoxGeometry(0.38, 0.92, 0.42), matStone, 0, -0.46, 0);
  add(armL, new THREE.BoxGeometry(0.48, 0.42, 0.5), matDark, 0, -1.0, 0);
  const armR = new THREE.Group(); armR.position.set(0.76, 1.42, 0); vis.add(armR);
  add(armR, new THREE.BoxGeometry(0.38, 0.92, 0.42), matStone, 0, -0.46, 0);
  add(armR, new THREE.BoxGeometry(0.48, 0.42, 0.5), matDark, 0, -1.0, 0);
  add(armR, new THREE.BoxGeometry(0.12, 0.5, 0.06), runeMat, 0, -0.5, 0.22);
  if (variant === 'deep' || variant === 'fishman') {
    /* trident */
    add(armR, new THREE.BoxGeometry(0.1, 1.5, 0.1), matBlade, 0.26, -1.15, 0.05);
    add(armR, new THREE.BoxGeometry(0.46, 0.1, 0.12), matBlade, 0.26, -1.86, 0.05);
    const pr1 = add(armR, new THREE.ConeGeometry(0.09, 0.32, 4), matBlade, 0.48, -1.98, 0.05); pr1.rotation.z = 0.5;
    const pr2 = add(armR, new THREE.ConeGeometry(0.09, 0.32, 4), matBlade, 0.04, -1.98, 0.05); pr2.rotation.z = -0.5;
  } else if (variant === 'mummy') {
    add(armR, new THREE.BoxGeometry(0.5, 0.72, 0.16), matBlade, 0.26, -1.05, 0.05);
  } else if (variant === 'scarab') {
    add(armR, new THREE.BoxGeometry(0.5, 0.22, 0.2), matGold, 0.26, -0.56, 0.05);
    add(armR, new THREE.BoxGeometry(0.14, 1.1, 0.1), matBlade, 0.26, -1.12, 0.05).rotation.z = 0.08;
  } else if (variant === 'spore') {
    add(armR, new THREE.OctahedronGeometry(0.18, 0), matBlade, 0.26, -1.26, 0.05);
  } else if (variant === 'gear' || variant === 'clockknight') {
    add(armR, new THREE.BoxGeometry(0.18, 1.35, 0.12), matBlade, 0.26, -1.08, 0.05);
    add(armR, new THREE.BoxGeometry(0.4, 0.14, 0.2), matGold, 0.26, -0.44, 0.05);
  }
  if (elite) {
    add(armR, new THREE.BoxGeometry(0.14, 1.35, 0.1), matBlade, 0.26, -1.05, 0.05);
    add(armR, new THREE.BoxGeometry(0.34, 0.1, 0.18), matGold, 0.26, -0.42, 0.05);
  }
  const namedMul = named ? 1.32 : 1;
  group.scale.setScalar((pl.scale || 1.12) * namedMul);
  const home = new THREE.Vector3(x, opts.plat ? opts.plat.y : floorY(x, z), z);
  group.position.copy(home); group.rotation.y = Math.PI;
  scene.add(group);
  const hpMax = Math.round(pl.hp * (named ? 1.7 : 1));
  const e = {
    kind: 'guardian', elite: elite, variant: variant, named: named, displayName: named, plat: opts.plat || null,
    group: group, vis: vis, armL: armL, armR: armR, matStone: matStone, matDark: matDark, eyeMat: eyeMat, runeMat: runeMat,
    alive: true, hp: hpMax, maxHp: hpMax, radius: pl.rad * (named ? 1.14 : 1), home: home, pos: group.position, yaw: Math.PI,
    state: 'dormant', stateT: 0, atkCd: 0.6, walkT: 0, kb: new THREE.Vector3(), hitFlash: 0, respawnT: 0, eyeBase: 1.7,
    speed: pl.speed, windupDur: _gdiff.windup * 1.05, slamR: pl.slamR, slamDmg: pl.slamDmg, recoverDur: pl.recover, atkRange: pl.atkRange, shockColor: pl.shockColor,
    diff: _gdiff, alertT: 0, alertMark: null, alertY: 3.1,
    colStone: pl.stone, colDark: pl.dark, colEm: pl.em,
    colEye: pl.eye, colEyeEm: pl.eyeEm, colRune: pl.rune, colRuneEm: pl.runeEm,
    stunT: 0, stunFx: null, hitSquash: 0,
    update: function (dt) { updateGuardian(e, dt); }
  };
  if (named) {
    const aura = glowSprite(pl.eyeEm, 3.4, 0.34); aura.position.y = 1.3; vis.add(aura);
    e.aura = aura;
  }
  enemies.push(e);
  return e;
}
function reviveGuardian(e) {
  e.alive = true; e.hp = e.maxHp; e.group.visible = true; e.pos.copy(e.home);
  e.state = 'dormant'; e.stateT = 0; e.atkCd = 0.6; e.walkT = 0; e.kb.set(0, 0, 0); e.hitFlash = 0;
  e.alertT = 0; hideAlertMark(e);
  e.stunT = 0; e.hitSquash = 0; if (e.stunFx) e.stunFx.group.visible = false;
  e.vis.position.set(0, 0, 0); e.vis.rotation.set(0, 0, 0); e.vis.scale.set(1, 1, 1); e.armR.rotation.x = 0; e.eyeMat.emissiveIntensity = 0.25; e.runeMat.emissiveIntensity = 0.15;
  e.matStone.color.setHex(e.colStone); e.matDark.color.setHex(e.colDark);
  e.eyeMat.color.setHex(e.colEye); e.eyeMat.emissive.setHex(e.colEyeEm); e.runeMat.color.setHex(e.colRune); e.runeMat.emissive.setHex(e.colRuneEm);
  spawnBurst(new THREE.Vector3(e.home.x, e.home.y + 1.2, e.home.z), 0xb9c4d6, 10, 3, { grav: 1, size: 1.3 });
}
function killGuardian(e) {
  e.alive = false; e.group.visible = false; e.respawnT = 28; endStun(e);
  const p = new THREE.Vector3(e.pos.x, e.pos.y + 1.2, e.pos.z);
  spawnBurst(p, 0xb9c4d6, 24, 6.5, { size: 1.7, grav: 9 });
  spawnBurst(p, 0x7bf0ff, 12, 4.5, { size: 1.4, grav: 2 });
  sfx('brake');
  dropLoot(e.pos, 'guardian');
  lifestealKill(e); relicOnKill(e); stats.kills = (stats.kills || 0) + 1;
  if (e.named && !progress.named[e.named]) {
    progress.named[e.named] = true; saveProgressSoon();
    showBanner(e.named + ' 격파!', '네임드 보상: 💎 바람의 결정 +8 · 최대 체력 +4', 2.8);
    grantCrystal(8, new THREE.Vector3(e.pos.x, e.pos.y + 2.8, e.pos.z), '네임드');
    grantMaxHp(4, '최대 체력 +4');
  } else { grantCrystal(2, e.pos); }
  checkGuardianAbility(e);
  checkSealProgress();
  gateGuardKilled(e);   /* v13: 보스방 수호 몹이면 → 영혼이 결계로 날아가 등불 점등 / 마지막이면 봉인 해제 */
}
function damageGuardian(e, dmg, dir, force, crit, opts) {
  if (!e.alive) return false;
  opts = opts || {};
  e.hp -= dmg; e.hitFlash = 0.095; e.hitSquash = 0.24;
  e.kb.addScaledVector(dir, force * getKbScale(e));   /* v13: 일반 0.65 / 엘리트 0.45 / 네임드 0.40 */
  popup(String(dmg), new THREE.Vector3(e.pos.x, e.pos.y + 2.85, e.pos.z), crit ? 'crit' : '');
  if (opts.counter) popup(opts.riposte ? '일섬!' : '반격!', new THREE.Vector3(e.pos.x, e.pos.y + 3.4, e.pos.z), opts.riposte ? 'riposte' : 'counter');
  spawnHitSparks(new THREE.Vector3(e.pos.x, e.pos.y + 1.4, e.pos.z), dir, 0xbff4ff, opts.counter ? 20 : 14);
  spawnBurst(new THREE.Vector3(e.pos.x, e.pos.y + 1.1, e.pos.z), 0xfff4d8, opts.counter ? 10 : 6, 4.2, { size: 1.2, grav: 6 });
  spawnDust(e.pos, opts.riposte ? 10 : 5, 1.15);
  spawnP(e.pos.x + dir.x * 0.5, e.pos.y + 1.35, e.pos.z + dir.z * 0.5, 0, 0.6, 0, 0.15, 6.0, 0xffffff, 0, 0, 0.9);
  if (e.state === 'dormant') { e.state = 'wake'; e.stateT = 0; sfx('stone'); }
  if (e.alertT > 0) { e.alertT = 0; hideAlertMark(e); e.state = 'chase'; }
  if (e.hp <= 0) killGuardian(e);
  return true;
}
function updateGuardian(e, dt) {
  const t = state.realTime;
  if (!e.alive) {
    if (e.gateGuardId) return;   /* v13: 보스방 수호 몹은 한 번 쓰러뜨리면 다시 일어나지 않는다 */
    e.respawnT -= dt;
    if (e.respawnT <= 0 && state.started && Math.hypot(P.pos.x - e.home.x, P.pos.z - e.home.z) > 9) reviveGuardian(e);
    return;
  }
  const stunned = updateStun(e, dt, t);
  if (e.hitFlash > 0) {
    e.hitFlash -= dt;
    e.matStone.emissive.setHex(0xffffff); e.matStone.emissiveIntensity = 2.3; e.matStone.color.setHex(0xffffff);
    e.matDark.emissive.setHex(0xffffff); e.matDark.emissiveIntensity = 2.0; e.matDark.color.setHex(0xffffff);
  } else {
    e.matStone.emissive.setHex(e.colEm); e.matStone.emissiveIntensity = 0.15; e.matStone.color.setHex(e.colStone);
    e.matDark.emissive.setHex(e.colEm); e.matDark.emissiveIntensity = 0.15; e.matDark.color.setHex(e.colDark);
  }
  if (e.hitSquash > 0) e.hitSquash -= dt;
  const dx = P.pos.x - e.pos.x, dz = P.pos.z - e.pos.z;
  const dp = Math.hypot(dx, dz) || 1;
  const toYaw = Math.atan2(dx, dz);
  e.stateT += dt;
  if (e.kb.lengthSq() > 0.01) {
    const kbs = Math.hypot(e.kb.x, e.kb.z);
    enemyMove(e, e.kb.x * dt, e.kb.z * dt, e.radius);
    e.kb.multiplyScalar(Math.exp(-dt * 3.2));
    if (kbs > 2.0) {
      e.kbTrail = (e.kbTrail || 0) - dt;
      if (e.kbTrail <= 0) { e.kbTrail = 0.05; spawnDust(e.pos, 2, 1.25); spawnP(e.pos.x, e.pos.y + 1.0, e.pos.z, rand(-1.2, 1.2), rand(0.6, 2.0), rand(-1.2, 1.2), 0.26, 1.3, 0xfff0c8, 2, 1.4, 0.85); }
    }
  }
  let armTarget = 0.05;
  switch (e.state) {
    case 'dormant':
      armTarget = 0.02;
      e.eyeMat.color.setHex(e.colEye); e.eyeMat.emissive.setHex(e.colEyeEm); e.runeMat.color.setHex(e.colRune); e.runeMat.emissive.setHex(e.colRuneEm);
      e.eyeMat.emissiveIntensity = 0.22 + Math.sin(t * 2 + e.home.x) * 0.08;
      e.runeMat.emissiveIntensity = 0.15;
      e.vis.position.y = 0; e.vis.rotation.z = 0; e.vis.rotation.x = 0;
      if (state.started && !inSafeZone(P.pos.x, P.pos.z) && dp < 5.4 && Math.abs(P.pos.y - e.pos.y) < 5) {
        e.state = 'wake'; e.stateT = 0;
        sfx('stone'); state.camShake = Math.max(state.camShake, 0.28);
        spawnDust(e.pos, 10, 1.1);
      }
      break;
    case 'wake': {
      const p = clamp(e.stateT / 0.62, 0, 1);
      armTarget = -0.5;
      e.eyeMat.emissiveIntensity = lerp(0.25, 1.9, p);
      e.runeMat.emissiveIntensity = lerp(0.15, 1.1, p);
      e.vis.rotation.z = Math.sin(e.stateT * 34) * 0.02 * (1 - p);
      if (e.stateT >= 0.66) { e.state = 'alert'; e.stateT = 0; e.eyeBase = 1.7; showAlertMark(e, 0.72, 3.1); }
      break; }
    case 'alert': {
      /* v6: 깨어난 뒤 '!' 경고 0.72초 — 플레이어가 먼저 자세를 잡을 여유 */
      armTarget = -0.35;
      e.yaw += shortestAngle(toYaw - e.yaw) * Math.min(1, dt * 5);
      e.eyeMat.emissiveIntensity = 2.0 + Math.sin(t * 26) * 0.9;
      e.runeMat.emissiveIntensity = 1.2 + Math.sin(t * 22) * 0.5;
      if (e.stateT >= 0.72) { e.state = 'chase'; e.stateT = 0; e.atkCd = 0.55; hideAlertMark(e); }
      break; }
    case 'return': {
      /* 리쉬: 안전 구역/멀리 도망간 플레이어를 쫓지 않고 제자리로 돌아가 잠든다 */
      const hy = Math.atan2(e.home.x - e.pos.x, e.home.z - e.pos.z);
      const hd = Math.hypot(e.home.x - e.pos.x, e.home.z - e.pos.z);
      armTarget = -0.3; e.walkT += dt * 6;
      e.yaw += shortestAngle(hy - e.yaw) * Math.min(1, dt * 6);
      if (hd > 0.6) { enemyMove(e, Math.sin(e.yaw) * e.speed * 1.15 * dt, Math.cos(e.yaw) * e.speed * 1.15 * dt, e.radius); e.vis.position.y = Math.abs(Math.sin(e.walkT)) * 0.08; }
      else { e.state = 'dormant'; e.stateT = 0; e.hp = e.maxHp; e.atkCd = 0.6; e.eyeMat.emissiveIntensity = 0.25; e.runeMat.emissiveIntensity = 0.15; }
      break; }
    case 'chase': {
      if (inSafeZone(P.pos.x, P.pos.z) || Math.hypot(P.pos.x - e.home.x, P.pos.z - e.home.z) > 26) { e.state = 'return'; e.stateT = 0; hideAlertMark(e); break; }
      e.yaw += shortestAngle(toYaw - e.yaw) * Math.min(1, dt * 4);
      e.walkT += dt * 6;
      if (dp > 2.55) {
        enemyMove(e, Math.sin(e.yaw) * e.speed * dt, Math.cos(e.yaw) * e.speed * dt, e.radius);
        e.vis.position.y = Math.abs(Math.sin(e.walkT)) * 0.08;
        e.vis.rotation.z = Math.sin(e.walkT) * 0.05;
      } else { e.vis.position.y *= 0.9; e.vis.rotation.z *= 0.9; }
      e.vis.rotation.x *= 0.9;
      e.atkCd -= dt;
      armTarget = -0.3 + Math.sin(e.walkT) * 0.25;
      e.eyeMat.color.setHex(e.colEye); e.eyeMat.emissive.setHex(e.colEyeEm); e.runeMat.color.setHex(e.colRune); e.runeMat.emissive.setHex(e.colRuneEm);
      e.eyeMat.emissiveIntensity = 1.7 + Math.sin(t * 5) * 0.25;
      e.runeMat.emissiveIntensity = 1.0 + Math.sin(t * 4) * 0.2;
      if (e.atkCd <= 0 && dp < e.atkRange) {
        e.state = 'windup'; e.stateT = 0; sfx('chargeup'); sfx('tele');
        const fx0 = Math.sin(e.yaw), fz0 = Math.cos(e.yaw);
        const sx0 = e.pos.x + fx0 * 1.5, sz0 = e.pos.z + fz0 * 1.5;
        spawnTelegraph({ x: sx0, z: sz0, y: e.pos.y + 0.08, radius: e.slamR + 0.3, dur: e.windupDur, color: 0xe0441a, fill: true });
        spawnTelegraph({ x: sx0, z: sz0, y: e.pos.y + 0.1, radius: e.slamR + 0.2, dur: e.windupDur, color: 0xffb21e });
      }
      break; }
    case 'windup': {
      const p = clamp(e.stateT / e.windupDur, 0, 1);
      armTarget = -2.9;
      e.vis.rotation.x = -0.13 * easeOut(p);
      const fl = 0.5 + 0.5 * Math.sin(t * 36);
      e.eyeMat.color.setHex(0xffe2a8); e.eyeMat.emissive.setHex(0xff5a2a);
      e.runeMat.color.setHex(0xffd27a); e.runeMat.emissive.setHex(0xff7a2a);
      e.eyeMat.emissiveIntensity = 2.2 + fl * 2.6; e.runeMat.emissiveIntensity = 1.8 + fl * 2.4;
      if (Math.random() < 0.5) {
        const fx0 = Math.sin(e.yaw), fz0 = Math.cos(e.yaw);
        spawnP(e.pos.x + fx0 * 1.2 + rand(-0.6, 0.6), e.pos.y + rand(1.2, 2.8), e.pos.z + fz0 * 1.2 + rand(-0.6, 0.6), rand(-0.6, 0.6), rand(0.8, 2.2), rand(-0.6, 0.6), 0.22, 1.1, 0xffb43c, 1.5, 1.2, 0.95);
      }
      if (e.stateT >= e.windupDur) {
        e.state = 'slam'; e.stateT = 0;
        const fx = Math.sin(e.yaw), fz = Math.cos(e.yaw);
        const sx = e.pos.x + fx * 1.5, sz = e.pos.z + fz * 1.5;
        spawnShockwave(sx, sz, { maxR: e.slamR, speed: e.elite ? 10.5 : 9.5, dmg: Math.round(e.slamDmg * e.diff.dmg), kb: 7.5, color: e.shockColor || 0xbdf6ff, y: e.pos.y + 0.1, src: e, waveH: 0.95 });
        if (!hintSeen.h_jump_wave) { hintSeen.h_jump_wave = true; showExploreHint('🌀 낮게 퍼지는 충격파 — 타이밍에 맞춰 점프({jump})로 넘어가세요!'); }
        sfx('slam');
        state.camShake = Math.max(state.camShake, Math.max(0, 0.62 - dp * 0.05));
        spawnDust(new THREE.Vector3(sx, e.pos.y, sz), 12, 1.5);
        spawnFxRing(new THREE.Vector3(sx, e.pos.y, sz), { color: (e.variant === 'lava' || e.variant === 'flame') ? 0xff8a3c : (e.variant === 'frost' ? 0x9fe0ff : 0xffcf7a), r0: 0.5, r1: e.slamR, dur: 0.3, yOff: 0.12 });
      }
      break; }
    case 'slam': {
      armTarget = -0.85; e.vis.rotation.x = 0.15;
      e.eyeMat.color.setHex(e.colEye); e.eyeMat.emissive.setHex(e.colEyeEm); e.runeMat.color.setHex(e.colRune); e.runeMat.emissive.setHex(e.colRuneEm);
      e.eyeMat.emissiveIntensity = 2.4; e.runeMat.emissiveIntensity = 1.6;
      if (e.stateT >= 0.18) { e.state = 'recover'; e.stateT = 0; }
      break; }
    case 'stunned': {
      armTarget = 0.14;
      e.vis.rotation.x = 0.17;
      e.eyeMat.color.setHex(e.colEye); e.eyeMat.emissive.setHex(e.colEyeEm); e.runeMat.color.setHex(e.colRune); e.runeMat.emissive.setHex(e.colRuneEm);
      e.eyeMat.emissiveIntensity = 0.45 + Math.abs(Math.sin(t * 9)) * 0.55;
      e.runeMat.emissiveIntensity = 0.25;
      if (!stunned) { e.state = 'chase'; e.stateT = 0; e.atkCd = 1.25; }
      break; }
    case 'recover': {
      const p = clamp(e.stateT / e.recoverDur, 0, 1);
      armTarget = lerp(-0.85, -0.3, p);
      e.vis.rotation.x *= 0.88;
      e.eyeMat.color.setHex(e.colEye); e.eyeMat.emissive.setHex(e.colEyeEm); e.runeMat.color.setHex(e.colRune); e.runeMat.emissive.setHex(e.colRuneEm);
      e.eyeMat.emissiveIntensity = 1.7; e.runeMat.emissiveIntensity = 1.0;
      if (e.stateT >= e.recoverDur) { e.state = 'chase'; e.stateT = 0; e.atkCd = 1.35; }
      break; }
  }
  e.armR.rotation.x += (armTarget - e.armR.rotation.x) * Math.min(1, dt * (e.state === 'slam' ? 34 : 10));
  e.armL.rotation.x += (Math.sin(t * 1.8 + e.home.z) * 0.06 - e.armL.rotation.x) * Math.min(1, dt * 6);
  const hq = e.hitSquash > 0 ? Math.sin(clamp(e.hitSquash / 0.24, 0, 1) * Math.PI) * 0.3 : 0;
  e.vis.scale.set(1 + hq * 0.4, 1 - hq * 0.75, 1 + hq * 0.4);
  if (stunned) e.vis.rotation.z = Math.sin(t * 15) * 0.1;
  updateAlertMarkAnim(e, t);
  e.pos.y += (entFloor(e, e.pos.x, e.pos.z) - e.pos.y) * Math.min(1, dt * 12);
  e.group.position.copy(e.pos);
  e.group.rotation.y = e.yaw;
}

/* ------- bosses: Arkas & the three outer guardians ------- */
function makeBoss(x, z, opts) {
  opts = opts || {};
  const cfg = BOSS_CFG[opts.type || 'arkas'];
  const plat = opts.plat || null;
  const group = new THREE.Group();
  const vis = new THREE.Group(); group.add(vis);
  const matArmor = toonMat(cfg.armor[0], { emissive: cfg.armorEm[0], emissiveIntensity: 0.25 });
  const matDark = toonMat(cfg.armor[1], { emissive: cfg.darkEm[0], emissiveIntensity: 0.25 });
  const matGold = toonMat(cfg.gold, { emissive: 0x6b4a10, emissiveIntensity: 0.25 });
  const matCloth = toonMat(cfg.cloth, { side: THREE.DoubleSide });
  const matBone = toonMat(cfg.bone);
  const eyeMat = toonMat(cfg.eye, { emissive: cfg.glow, emissiveIntensity: 2.2 });
  const emblemMat = toonMat(cfg.eye, { emissive: cfg.glow, emissiveIntensity: 1.2 });
  const bladeMat = toonMat(cfg.blade, { emissive: cfg.bladeEm, emissiveIntensity: 0.5 });
  const edgeMat = toonMat(cfg.eye, { emissive: cfg.glow, emissiveIntensity: 1.6 });
  function add(parent, geo, mat, px, py, pz) { const m = new THREE.Mesh(geo, mat); m.position.set(px || 0, py || 0, pz || 0); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; }
  // legs
  add(vis, new THREE.BoxGeometry(0.58, 1.05, 0.64), matDark, -0.44, 0.52, 0);
  add(vis, new THREE.BoxGeometry(0.58, 1.05, 0.64), matDark, 0.44, 0.52, 0);
  add(vis, new THREE.BoxGeometry(0.68, 0.2, 0.74), matGold, -0.44, 1.0, 0);
  add(vis, new THREE.BoxGeometry(0.68, 0.2, 0.74), matGold, 0.44, 1.0, 0);
  add(vis, new THREE.BoxGeometry(0.66, 0.3, 0.8), matArmor, -0.44, 0.16, 0.06);
  add(vis, new THREE.BoxGeometry(0.66, 0.3, 0.8), matArmor, 0.44, 0.16, 0.06);
  // tassets
  add(vis, new THREE.BoxGeometry(0.9, 0.55, 0.16), matDark, -0.36, 0.95, 0.42).rotation.z = 0.14;
  add(vis, new THREE.BoxGeometry(0.9, 0.55, 0.16), matDark, 0.36, 0.95, 0.42).rotation.z = -0.14;
  // torso
  add(vis, new THREE.BoxGeometry(1.6, 1.4, 0.95), matArmor, 0, 1.85, 0);
  add(vis, new THREE.BoxGeometry(1.72, 0.22, 1.02), matGold, 0, 1.22, 0);
  const emblem = add(vis, new THREE.OctahedronGeometry(0.3, 0), emblemMat, 0, 1.95, 0.5); emblem.scale.set(1, 1.3, 0.35);
  add(vis, new THREE.BoxGeometry(0.95, 0.35, 0.1), matGold, 0, 2.42, 0.47);
  // pauldrons
  const pL = add(vis, new THREE.SphereGeometry(0.52, 14, 10), matArmor, -1.02, 2.36, 0); pL.scale.set(1.1, 0.8, 1.05);
  const pR = add(vis, new THREE.SphereGeometry(0.52, 14, 10), matArmor, 1.02, 2.36, 0); pR.scale.set(1.1, 0.8, 1.05);
  add(vis, new THREE.ConeGeometry(0.14, 0.6, 8), matGold, -1.45, 2.72, 0).rotation.z = 0.75;
  add(vis, new THREE.ConeGeometry(0.14, 0.6, 8), matGold, 1.45, 2.72, 0).rotation.z = -0.75;
  add(vis, new THREE.TorusGeometry(0.44, 0.07, 8, 20), matGold, -1.02, 2.36, 0).rotation.x = Math.PI / 2;
  add(vis, new THREE.TorusGeometry(0.44, 0.07, 8, 20), matGold, 1.02, 2.36, 0).rotation.x = Math.PI / 2;
  // helmet
  const helm = add(vis, new THREE.SphereGeometry(0.42, 16, 12), matDark, 0, 2.9, 0); helm.scale.set(1, 1.05, 1);
  add(vis, new THREE.BoxGeometry(0.62, 0.26, 0.6), matArmor, 0, 2.72, 0.08);
  add(vis, new THREE.BoxGeometry(0.52, 0.09, 0.08), eyeMat, 0, 2.92, 0.39);
  add(vis, new THREE.CylinderGeometry(0.3, 0.36, 0.2, 8), matGold, 0, 3.3, 0);
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; add(vis, new THREE.ConeGeometry(0.08, 0.32, 4), matGold, Math.cos(a) * 0.28, 3.5, Math.sin(a) * 0.28); }
  const hornGeo = new THREE.ConeGeometry(0.12, 0.68, 6);
  add(vis, hornGeo, matBone, -0.4, 3.28, 0).rotation.z = 0.65;
  add(vis, hornGeo, matBone, 0.4, 3.28, 0).rotation.z = -0.65;
  if (cfg.deco === 'ice') {
    for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + 0.3; add(vis, new THREE.ConeGeometry(0.11, 0.9 + (k % 2) * 0.4, 5), matGold, Math.cos(a) * 0.34, 3.72, Math.sin(a) * 0.34).rotation.z = Math.sin(a) * 0.3; }
    [-1, 1].forEach(function (s) {
      add(vis, new THREE.OctahedronGeometry(0.24, 0), matGold, s * 1.08, 2.86, 0).scale.set(0.7, 1.8, 0.7);
      add(vis, new THREE.OctahedronGeometry(0.2, 0), matGold, s * 1.32, 2.5, -0.1).scale.set(0.7, 1.6, 0.7);
    });
    for (let k = 0; k < 3; k++) add(vis, new THREE.BoxGeometry(0.2, 0.9, 0.12), matGold, (k - 1) * 0.42, 1.95, 0.5);
  } else if (cfg.deco === 'lava') {
    const crack = toonMat(0xff8a3c, { emissive: 0xff5a14, emissiveIntensity: 1.6 });
    add(vis, new THREE.BoxGeometry(0.16, 1.1, 0.08), crack, 0.45, 1.8, 0.5).rotation.z = 0.25;
    add(vis, new THREE.BoxGeometry(0.16, 0.9, 0.08), crack, -0.5, 2.0, 0.5).rotation.z = -0.3;
    add(vis, new THREE.BoxGeometry(0.7, 0.13, 0.08), crack, 0, 1.45, 0.5);
    add(vis, new THREE.BoxGeometry(0.13, 0.7, 0.08), crack, 0, 1.05, 0.34);
    [-1, 1].forEach(function (s) { add(vis, new THREE.ConeGeometry(0.16, 0.8, 5), crack, s * 1.12, 2.95, 0).rotation.z = -s * 0.5; });
    const lavaHalo = glowSprite(0xff6a1a, 5.0, 0.4); lavaHalo.position.set(0, 2.0, 0); vis.add(lavaHalo);
  } else if (cfg.deco === 'sky') {
    const halo = add(vis, new THREE.TorusGeometry(0.62, 0.07, 8, 28), matGold, 0, 3.75, 0); halo.rotation.x = Math.PI / 2;
    [-1, 1].forEach(function (s) {
      for (let k = 0; k < 3; k++) { const w = add(vis, new THREE.BoxGeometry(0.75 - k * 0.14, 0.09, 0.3), k === 2 ? matGold : matArmor, s * (1.35 + k * 0.34), 2.72 - k * 0.22, -0.42); w.rotation.z = s * (0.35 + k * 0.3); }
    });
    add(vis, new THREE.ConeGeometry(0.2, 0.9, 4), matGold, 0, 3.5, 0);
  } else if (cfg.deco === 'kraken') {
    /* four coiled abyssal tentacles around the legs + crown of spines */
    for (let k = 0; k < 4; k++) {
      const a = k / 4 * TAU + 0.5;
      const tx = Math.cos(a) * 1.45, tz = Math.sin(a) * 1.45;
      const tent = add(vis, new THREE.ConeGeometry(0.26, 2.1, 6), matDark, tx, 0.7, tz); tent.rotation.z = Math.sin(a) * 0.85; tent.rotation.x = -Math.cos(a) * 0.85;
      add(vis, new THREE.SphereGeometry(0.17, 8, 6), matGold, tx * 1.36, 1.3, tz * 1.36);
      for (let q = 0; q < 3; q++) { const rg = add(vis, new THREE.TorusGeometry(0.24 + q * 0.03, 0.05, 6, 12), matGold, tx * (1.12 + q * 0.2), 0.66 + q * 0.2, tz * (1.12 + q * 0.2)); rg.rotation.x = Math.PI / 2; }
    }
    for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; const t = add(vis, new THREE.ConeGeometry(0.14, 1.05, 6), matGold, Math.cos(a) * 0.36, 3.7, Math.sin(a) * 0.36); t.rotation.z = Math.sin(a) * 0.35; t.rotation.x = -Math.cos(a) * 0.35; }
    const halo = glowSprite(cfg.glow, 4.6, 0.32); halo.position.set(0, 2.2, 0); vis.add(halo);
  } else if (cfg.deco === 'sun') {
    /* blazing sun disc halo with rays behind the helmet */
    const sun = add(vis, new THREE.CylinderGeometry(1.15, 1.15, 0.16, 24), matGold, 0, 3.7, -0.34); sun.rotation.x = Math.PI / 2;
    const sunCore = add(vis, new THREE.CylinderGeometry(0.62, 0.62, 0.2, 20), emblemMat, 0, 3.7, -0.3); sunCore.rotation.x = Math.PI / 2;
    for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; const ray = add(vis, new THREE.ConeGeometry(0.15, 0.62, 4), matGold, Math.cos(a) * 1.48, 3.7 + Math.sin(a) * 1.48, -0.34); ray.rotation.z = a - Math.PI / 2; ray.scale.z = 0.5; }
    const halo = glowSprite(cfg.glow, 5.0, 0.35); halo.position.set(0, 3.5, -0.2); vis.add(halo);
  } else if (cfg.deco === 'forest') {
    /* giant glowing mushroom cap crown + antlers */
    const cap = add(vis, new THREE.SphereGeometry(1.05, 16, 10), matCloth, 0, 3.95, 0); cap.scale.set(1.25, 0.5, 1.25);
    add(vis, new THREE.ConeGeometry(1.1, 0.7, 16), matArmor, 0, 4.36, 0);
    add(vis, new THREE.CylinderGeometry(0.34, 0.5, 0.36, 10), matBone, 0, 3.55, 0);
    for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; add(vis, new THREE.SphereGeometry(0.18, 8, 6), emblemMat, Math.cos(a) * 0.82, 3.86, Math.sin(a) * 0.82); }
    [-1, 1].forEach(function (s) {
      const ant = add(vis, new THREE.ConeGeometry(0.12, 1.1, 5), matBone, s * 0.72, 3.5, -0.1); ant.rotation.z = -s * 0.55;
      const ant2 = add(vis, new THREE.ConeGeometry(0.1, 0.7, 5), matBone, s * 1.05, 3.72, 0.05); ant2.rotation.z = -s * 1.0;
    });
    const halo = glowSprite(cfg.glow, 5.2, 0.34); halo.position.set(0, 3.8, 0); vis.add(halo);
  } else if (cfg.deco === 'clock') {
    /* rotating brass cog halo & winding key on the back */
    const gearGrp = new THREE.Group(); gearGrp.position.set(0, 3.78, -0.44); vis.add(gearGrp);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.16, 8, 24), matGold); gearGrp.add(ring);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 12), matDark); hub.rotation.x = Math.PI / 2; gearGrp.add(hub);
    for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.26), matGold); tooth.position.set(Math.cos(a) * 1.32, Math.sin(a) * 1.32, 0); tooth.rotation.z = a + Math.PI / 2; gearGrp.add(tooth); }
    for (let k = 0; k < 4; k++) { const a = k / 4 * TAU; const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.12, 0.14), matDark); spoke.position.set(Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0); spoke.rotation.z = a; gearGrp.add(spoke); }
    const keyRing = add(vis, new THREE.TorusGeometry(0.42, 0.1, 8, 20), matGold, 0, 2.95, -0.66);
    add(vis, new THREE.BoxGeometry(0.16, 0.95, 0.16), matGold, 0, 2.25, -0.62);
    add(vis, new THREE.ConeGeometry(0.18, 0.85, 4), matGold, 0, 3.5, 0);
    const waistHalo = add(vis, new THREE.TorusGeometry(0.52, 0.07, 8, 20), matGold, 0, 1.72, 0); waistHalo.rotation.x = Math.PI / 2;
    const halo = glowSprite(cfg.glow, 4.8, 0.32); halo.position.set(0, 2.2, 0); vis.add(halo);
  }
  // cape
  const capePivot = new THREE.Group(); capePivot.position.set(0, 2.5, -0.5); vis.add(capePivot);
  const capeGeo = new THREE.PlaneGeometry(1.6, 1.95, 4, 6);
  (function () {
    const p = capeGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const f = 1 + (0.97 - y) * 0.3;
      p.setX(i, p.getX(i) * f);
      p.setZ(i, Math.sin(y * 3.4) * 0.12 + (0.97 - y) * 0.1);
    }
    capeGeo.translate(0, -0.97, 0);
    capeGeo.computeVertexNormals();
  })();
  const cape = new THREE.Mesh(capeGeo, matCloth); cape.castShadow = true; capePivot.add(cape); capePivot.rotation.x = 0.25;

  // left arm + shield
  const armL = new THREE.Group(); armL.position.set(-1.05, 2.3, 0); vis.add(armL);
  add(armL, new THREE.BoxGeometry(0.44, 1.1, 0.48), matArmor, 0, -0.55, 0);
  add(armL, new THREE.BoxGeometry(0.52, 0.42, 0.54), matGold, 0, -1.15, 0);
  const shield = new THREE.Group(); shield.position.set(-0.25, -0.85, 0.45); armL.add(shield);
  const sd = add(shield, new THREE.CylinderGeometry(0.78, 0.78, 0.14, 20), matDark, 0, 0, 0); sd.rotation.x = Math.PI / 2;
  add(shield, new THREE.TorusGeometry(0.78, 0.09, 8, 24), matGold, 0, 0, 0.03);
  const se = add(shield, new THREE.OctahedronGeometry(0.25, 0), emblemMat, 0, 0, 0.1); se.scale.set(1, 1.2, 0.35);

  // right arm (swingR wraps armR)
  const swingR = new THREE.Group(); swingR.position.set(1.05, 2.3, 0); vis.add(swingR);
  const armR = new THREE.Group(); swingR.add(armR);
  add(armR, new THREE.BoxGeometry(0.44, 1.1, 0.48), matArmor, 0, -0.55, 0);
  add(armR, new THREE.BoxGeometry(0.52, 0.42, 0.54), matGold, 0, -1.15, 0);
  const swordGroup = new THREE.Group(); swordGroup.position.set(0, -1.15, 0.05); armR.add(swordGroup);
  add(swordGroup, new THREE.CylinderGeometry(0.06, 0.07, 0.42, 8), matGold, 0, 0.06, 0);
  add(swordGroup, new THREE.BoxGeometry(0.62, 0.16, 0.2), matGold, 0, -0.2, 0);
  add(swordGroup, new THREE.BoxGeometry(0.24, 2.5, 0.09), bladeMat, 0, -1.55, 0);
  add(swordGroup, new THREE.BoxGeometry(0.07, 2.42, 0.105), edgeMat, 0, -1.55, 0);
  const btip = add(swordGroup, new THREE.ConeGeometry(0.17, 0.42, 4), bladeMat, 0, -3.0, 0); btip.rotation.z = Math.PI; btip.rotation.y = Math.PI / 4;
  const btipE = add(swordGroup, new THREE.ConeGeometry(0.05, 0.4, 4), edgeMat, 0, -3.0, 0); btipE.rotation.z = Math.PI; btipE.rotation.y = Math.PI / 4;
  const swordGlow = glowSprite(cfg.bladeGlow, 2.0, 0.3); swordGlow.position.set(0, -1.6, 0); swordGroup.add(swordGlow);
  [-0.17, 0.17].forEach(function (sx) { const eg = glowSprite(cfg.glow, 0.9, 0.55); eg.position.set(sx, 2.92, 0.42); vis.add(eg); });

  // aura rings (phase 2)
  const auraMat = new THREE.MeshBasicMaterial({ color: cfg.aura, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const aura = new THREE.Mesh(new THREE.RingGeometry(1.5, 2.4, 40), auraMat);
  aura.rotation.x = -Math.PI / 2; aura.position.y = 0.08; group.add(aura);
  const aura2 = new THREE.Mesh(new THREE.RingGeometry(2.7, 3.1, 40), auraMat);
  aura2.rotation.x = -Math.PI / 2; aura2.position.y = 0.08; group.add(aura2);
  // sweep slash visual
  const slGeo = new THREE.RingGeometry(1.5, 4.4, 30, 1, Math.PI * 1.5 - 1.2, 2.4);
  slGeo.rotateX(-Math.PI / 2);
  const slMat = new THREE.MeshBasicMaterial({ color: cfg.slashColor, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const slash = new THREE.Mesh(slGeo, slMat); slash.position.y = 1.7; slash.visible = false; slash.renderOrder = 6; group.add(slash);

  const home = new THREE.Vector3(x, plat ? plat.y : floorY(x, z), z);
  group.position.copy(home); group.rotation.y = Math.PI;
  group.scale.setScalar(cfg.scale || 1);
  scene.add(group);
  const e = {
    kind: 'boss', cfg: cfg, bossType: cfg.type, plat: plat, group: group, vis: vis, armL: armL, armR: armR, swingR: swingR, capePivot: capePivot,
    eyeMat: eyeMat, emblemMat: emblemMat, matArmor: matArmor, matDark: matDark, auraMat: auraMat, slash: slash, slMat: slMat, edgeMat: edgeMat, swordGlow: swordGlow,
    alive: true, hp: cfg.hp, maxHp: cfg.hp, radius: cfg.radius, home: home, pos: group.position, yaw: Math.PI,
    state: 'dormant', stateT: 0, phase: 1, atkCd: 0.5, orbCd: 6.5, walkT: 0, kb: new THREE.Vector3(), hitFlash: 0,
    hitDone: false, hitDone2: false, slamDone: false, orbFired: false, recoverDur: 0.8, chargeDir: new THREE.Vector3(), deathT: 0, awakeOnce: false,
    stunT: 0, stunFx: null, hitSquash: 0, diff: zoneDiffAt(x, z), alertT: 0, alertMark: null, alertY: 4.4,
    update: function (dt) { updateBoss(e, dt); }
  };
  enemies.push(e);
  return e;
}
function bossArcHit(e, distMax, cosMin, dmg, kb) {
  const fx = Math.sin(e.yaw), fz = Math.cos(e.yaw);
  const dx = P.pos.x - e.pos.x, dz = P.pos.z - e.pos.z;
  const d = Math.hypot(dx, dz) || 1e-4;
  if (d < distMax + 0.4) {
    const dot = (dx * fx + dz * fz) / d;
    if (dot > cosMin) damagePlayer(dmg, e.pos, kb, { src: e, atk: 'sweep' });
  }
}
function fireBossOrbs(e) {
  const cfg = e.cfg;
  const dx = P.pos.x - e.pos.x, dz = P.pos.z - e.pos.z;
  const base = Math.atan2(dx, dz);
  const oy = e.pos.y + 2.2 * (cfg.scale || 1);
  const n = cfg.orbCount;
  for (let i = 0; i < n; i++) {
    const k = i - (n - 1) / 2;
    const a = base + k * cfg.orbSpread;
    const dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
    spawnOrb(e.pos.x + dir.x * 1.3, oy, e.pos.z + dir.z * 1.3, dir, { speed: cfg.orbSpeed, dmg: 3, homing: cfg.orbHoming, life: 5.0, color: cfg.orb, src: e });
  }
}
function killBoss(e) {
  e.alive = false; e.state = 'dead'; e.deathT = 0; e.hp = 0;
  e.slash.visible = false;
  clearHazards();
  sfx('bossdie');
  state.slowmo = 1.15; state.hitstop = 0.16; state.camShake = 1.15;
  const cfg = e.cfg;
  for (let k = 0; k < 5; k++) {
    const p = e.pos.clone();
    p.x += rand(-1.2, 1.2); p.y += rand(1, 3.4); p.z += rand(-1.2, 1.2);
    spawnBurst(p, k % 2 ? cfg.orb : 0xffd86b, 26, 9, { size: 1.8, grav: 5 });
  }
  spawnP(e.pos.x, e.pos.y + 2, e.pos.z, 0, 0.4, 0, 0.5, 14, 0xffffff, 0, 0, 0.85);
  lifestealKill(e); relicOnKill(e); stats.kills = (stats.kills || 0) + 1;
  setTimeout(function () { bossBar.classList.remove('show'); }, 1400);
  if (state.activeBoss === e) state.activeBoss = null;
  if (!progress.bosses[cfg.key]) {
    const spR = cfg.spReward || 24, hpR = cfg.hpReward || 8, atkR = cfg.atkReward || 0.10;
    progress.bosses[cfg.key] = true;
    showBanner(cfg.name + ' 격파!', '보스 보상: 💎 바람의 결정 +' + spR + ' · 최대 체력 +' + hpR + ' · 공격력 +' + Math.round(atkR * 100) + '%', 3.2);
    grantCrystal(spR, new THREE.Vector3(e.pos.x, e.pos.y + 4.4, e.pos.z), cfg.name + ' 격파');
    grantMaxHp(hpR, '최대 체력 +' + hpR);
    progress.atkBonus = (progress.atkBonus || 0) + atkR; recalcStats(); saveProgressSoon();
    popup('공격력 +' + Math.round(atkR * 100) + '%', new THREE.Vector3(e.pos.x, e.pos.y + 4.9, e.pos.z), 'crit');
    checkBossAbility(cfg.key);
    checkSealProgress();
    awakenRelic(cfg.key);
    spawnDungeonChest(cfg.key);
    const _lore = BOSS_LORE[cfg.key];
    if (_lore) setTimeout(function () { showBanner(cfg.name + ' 정화', _lore.purify, 3.2); }, 3400);
    spawnFxRing(new THREE.Vector3(e.pos.x, e.pos.y, e.pos.z), { color: 0xffe27a, r0: 0.6, r1: 9, dur: 0.8, yOff: 0.15, opacity: 0.9 });
  } else { grantCrystal(6, new THREE.Vector3(e.pos.x, e.pos.y + 3, e.pos.z), '보스 재격파'); }
  state.victoryShown = true;
  const wkey = cfg.key;
  setTimeout(function () { showWin(wkey); }, 1750);
}
function showWin(bkey) {
  if (P.state === 'dead') { setTimeout(function () { showWin(bkey); }, 700); return; }
  const cfg = BOSS_CFG[bkey || 'arkas'] || BOSS_CFG.arkas;
  if (winTitleEl) winTitleEl.textContent = '🏆 ' + cfg.name + ' 격파!';
  const defeated = Object.keys(BOSS_CFG).filter(function (k) { return !!progress.bosses[k]; }).length;
  const totalBosses = Object.keys(BOSS_CFG).length;
  if (defeated >= totalBosses && showEnding(cfg)) return;
  if (winTextEl) winTextEl.innerHTML = '아우렐리아의 수호자, <b>' + cfg.name + '</b>을(를) 물리쳤다.<br>' + (defeated >= totalBosses ? '여덟 수호자가 모두 잠들었다 — 아우렐리아에 영원한 평화가 찾아왔다!' : '아직 다른 바이옴에 잠든 수호자가 남아 있다.');
  if (winStatsEl) winStatsEl.textContent = '방어 ' + stats.parries + '회 · 칼날 클래시 ' + (stats.clashes || 0) + '회 · 반격 ' + stats.counters + '회' + (stats.heals ? ' · 힐 ' + stats.heals + '회' : '') + ' · 격파한 보스 ' + defeated + '/' + totalBosses;
  winOverlay.classList.remove('hidden');
  sfx('win');
}
function damageBoss(e, dmg, dir, force, crit, opts) {
  if (!e.alive) return false;
  if (e.state === 'dormant' || e.state === 'wake') return false;
  opts = opts || {};
  e.hp = Math.max(0, e.hp - dmg); e.hitFlash = 0.095; e.hitSquash = 0.22;
  e.kb.addScaledVector(dir, force * getKbScale(e));   /* v13: 보스 0.16 */
  popup(String(dmg), new THREE.Vector3(e.pos.x, e.pos.y + 4.0, e.pos.z), crit ? 'crit' : '');
  if (opts.counter) popup(opts.riposte ? '일섬!' : '반격!', new THREE.Vector3(e.pos.x, e.pos.y + 4.6, e.pos.z), opts.riposte ? 'riposte' : 'counter');
  spawnHitSparks(new THREE.Vector3(e.pos.x, e.pos.y + 1.9, e.pos.z), dir, e.cfg.spark, opts.counter ? 22 : 14);
  spawnBurst(new THREE.Vector3(e.pos.x, e.pos.y + 1.7, e.pos.z), 0xfff0e0, opts.counter ? 12 : 7, 5.0, { size: 1.4, grav: 6 });
  spawnDust(e.pos, opts.riposte ? 12 : 6, 1.45);
  spawnP(e.pos.x + dir.x * 0.8, e.pos.y + 1.9, e.pos.z + dir.z * 0.8, 0, 0.6, 0, 0.16, 7.5, 0xffffff, 0, 0, 0.9);
  if (e.hp <= 0) { killBoss(e); return true; }
  if (e.phase === 1 && e.hp <= e.maxHp * 0.5) {
    e.phase = 2; e.state = 'roar'; e.stateT = 0; e.orbCd = 1.2; e.slash.visible = false;
    sfx('roar'); state.camShake = Math.max(state.camShake, 0.7);
    spawnBurst(new THREE.Vector3(e.pos.x, e.pos.y + 2, e.pos.z), e.cfg.orb, 34, 8, { size: 1.5, grav: 3 });
    popup(e.cfg.rage, new THREE.Vector3(e.pos.x, e.pos.y + 4.5 * (e.cfg.scale || 1), e.pos.z), 'crit');
  }
  return true;
}
function updateBoss(e, dt) {
  const t = state.realTime;
  if (!e.alive) {
    e.deathT += dt;
    e.vis.rotation.x = Math.min(1.48, e.deathT * 2.0);
    e.vis.position.y = -Math.min(0.7, e.deathT * 0.42);
    if (e.deathT > 1.35) e.group.visible = false;
    e.eyeMat.emissiveIntensity = Math.max(0, 3 - e.deathT * 6);
    e.emblemMat.emissiveIntensity = Math.max(0, 2 - e.deathT * 5);
    e.auraMat.opacity = Math.max(0, 0.4 - e.deathT * 1.2);
    return;
  }
  const stunned = updateStun(e, dt, t);
  if (e.hitFlash > 0) {
    e.hitFlash -= dt;
    e.matArmor.emissive.setHex(0xffffff); e.matArmor.emissiveIntensity = 2.4; e.matArmor.color.setHex(0xffffff);
    e.matDark.emissive.setHex(0xffffff); e.matDark.emissiveIntensity = 2.0; e.matDark.color.setHex(0xffffff);
  } else {
    e.matArmor.color.setHex(e.cfg.armor[0]); e.matDark.color.setHex(e.cfg.armor[1]);
    e.matArmor.emissive.setHex(e.cfg.armorEm[e.phase === 2 ? 1 : 0]); e.matArmor.emissiveIntensity = e.phase === 2 ? 0.5 : 0.22;
    e.matDark.emissive.setHex(e.cfg.darkEm[e.phase === 2 ? 1 : 0]); e.matDark.emissiveIntensity = e.phase === 2 ? 0.45 : 0.2;
  }
  if (e.hitSquash > 0) e.hitSquash -= dt;
  // default glow colours (telegraph states override to gold/red)
  e.eyeMat.emissive.setHex(e.cfg.glow); e.emblemMat.emissive.setHex(e.cfg.glow); e.edgeMat.emissive.setHex(e.cfg.bladeEm);
  e.swordGlow.material.opacity = 0.3; e.swordGlow.scale.setScalar(2.0);
  const dx = P.pos.x - e.pos.x, dz = P.pos.z - e.pos.z; const dp = Math.hypot(dx, dz) || 1;
  const toYaw = Math.atan2(dx, dz);
  /* v6/v11: 지역 난이도 곡선 — 예고·텔레그래프 시간이 초반엔 넉넉(×~2.0), 후반엔 짧고 빠르게(×~1.2).
     v11 수정: stateT가 예고 중에 더 빠르게 흘러 예고가 짧아지던 역방향 버그를 고쳐(0.42/diff.windup),
     실제 예고 시간 = 예고 상태 길이 × diff.windup/0.42 (= _tgS)가 되고 링/궤적 지속 시간(dur × _tgS)과 정확히 일치한다. */
  const _tgS = e.diff ? (e.diff.windup / 0.42) : 1;
  {
    const _tele = (e.state === 'sweep' || e.state === 'slam' || e.state === 'charge' || e.state === 'orbs') && e.stateT < 0.74;
    e.stateT += dt * (_tele && e.diff ? (1 / _tgS) : 1);
  }
  /* leash: reset the boss when the player leaves the arena or falls */
  if (e.state !== 'dormant' && e.state !== 'wake' && (dp > 82 || Math.abs(P.pos.y - e.pos.y) > 20 || P.state === 'dead')) {
    e.state = 'dormant'; e.stateT = 0; e.hp = e.maxHp; e.phase = 1; e.pos.copy(e.home); e.kb.set(0, 0, 0);
    e.slash.visible = false; e.auraMat.opacity = 0; e.vis.position.set(0, 0, 0); e.vis.rotation.set(0, 0, 0);
    if (state.activeBoss === e) { state.activeBoss = null; bossBar.classList.remove('show', 'p2'); }
  }
  if (e.kb.lengthSq() > 0.01) {
    const kbs = Math.hypot(e.kb.x, e.kb.z);
    enemyMove(e, e.kb.x * dt, e.kb.z * dt, e.radius);
    e.kb.multiplyScalar(Math.exp(-dt * 5.4));
    if (kbs > 1.8) {
      e.kbTrail = (e.kbTrail || 0) - dt;
      if (e.kbTrail <= 0) { e.kbTrail = 0.05; spawnDust(e.pos, 3, 1.75); spawnP(e.pos.x, e.pos.y + 0.6, e.pos.z, rand(-1.6, 1.6), rand(0.6, 2.2), rand(-1.6, 1.6), 0.28, 1.5, 0xfff0c8, 2, 1.4, 0.85); }
    }
  }
  let armRx = -0.55, swingY = 0, bodyRotX = 0, slashOn = false, slashOp = 0;
  const eyeBase = e.phase === 2 ? 3.1 : 2.15;
  function telegraphGlow(colorHex) {
    const fl = 0.5 + 0.5 * Math.sin(t * 40);
    e.eyeMat.emissive.setHex(colorHex); e.emblemMat.emissive.setHex(colorHex); e.edgeMat.emissive.setHex(colorHex);
    e.eyeMat.emissiveIntensity = 2.5 + fl * 3.2; e.emblemMat.emissiveIntensity = 1.8 + fl * 2.4;
    e.edgeMat.emissiveIntensity = 2.2 + fl * 3.0;
    e.swordGlow.material.color.setHex(colorHex); e.swordGlow.material.opacity = 0.55 + fl * 0.4; e.swordGlow.scale.setScalar(2.4 + fl * 0.7);
  }
  switch (e.state) {
    case 'dormant':
      armRx = -0.22; bodyRotX = 0.26;
      e.eyeMat.emissiveIntensity = 0; e.emblemMat.emissiveIntensity = 0.18;
      if (state.started && !inSafeZone(P.pos.x, P.pos.z) && dp < 11.5 && Math.abs(P.pos.y - e.pos.y) < 8 && !bossGateLocked(e)) {
        e.state = 'wake'; e.stateT = 0; e.awakeOnce = true;
        state.activeBoss = e;
        bossNameEl.textContent = e.cfg.title;
        showBanner(e.cfg.title, (BOSS_LORE[e.cfg.key] && BOSS_LORE[e.cfg.key].intro) || e.cfg.sub, 2.8);
        journalUnlock('boss_' + e.cfg.key, true);
        if (BOSS_LORE[e.cfg.key] && BOSS_LORE[e.cfg.key].who) setTimeout(function () { showCineSub('<b>' + e.cfg.name + '</b> · ' + BOSS_LORE[e.cfg.key].who, 5.0); }, 1000);
        showAlertMark(e, 1.1, 4.4);
        bossBar.classList.add('show'); bossBar.classList.remove('p2');
        sfx('roar'); state.camShake = Math.max(state.camShake, 0.6);
        spawnDust(e.pos, 14, 1.8);
      }
      break;
    case 'wake': {
      const p = clamp(e.stateT / 1.0, 0, 1);
      armRx = lerp(-0.22, -0.75, p); bodyRotX = lerp(0.26, -0.06, Math.sin(p * Math.PI));
      e.eyeMat.emissiveIntensity = p * 2.6; e.emblemMat.emissiveIntensity = p * 1.5;
      if (e.stateT >= 1.25) { e.state = 'move'; e.stateT = 0; e.atkCd = 0.5; e.alertT = 0; hideAlertMark(e); }
      break; }
    case 'move': {
      e.yaw += shortestAngle(toYaw - e.yaw) * Math.min(1, dt * 3.2);
      const spd = e.phase === 2 ? e.cfg.speed[1] : e.cfg.speed[0];
      if (dp > 3.2) {
        enemyMove(e, Math.sin(e.yaw) * spd * dt, Math.cos(e.yaw) * spd * dt, e.radius);
        e.walkT += dt * 5.2; e.vis.position.y = Math.abs(Math.sin(e.walkT)) * 0.12; e.vis.rotation.z = Math.sin(e.walkT) * 0.035;
      } else { e.vis.position.y *= 0.9; e.vis.rotation.z *= 0.9; }
      armRx = -0.55 + Math.sin(e.walkT) * 0.12;
      e.atkCd -= dt;
      if (e.phase === 2) {
        e.orbCd -= dt;
        if (e.orbCd <= 0 && dp > 3.5) {
          e.state = 'orbs'; e.stateT = 0; e.orbFired = false; sfx('tele');
          spawnTelegraph({ x: e.pos.x, z: e.pos.z, y: e.pos.y + 0.1, radius: 2.1, dur: 0.55 * _tgS, color: 0xffb21e });
          break;
        }
      }
      if (e.atkCd <= 0) {
        if (dp < 4.4) {
          e.state = 'sweep'; e.stateT = 0; e.hitDone = false; e.hitDone2 = false; sfx('chargeup'); sfx('tele');
          spawnTelegraph({ x: e.pos.x, z: e.pos.z, y: e.pos.y + 0.1, radius: 4.9, dur: 0.5 * _tgS, color: 0xff2d3c });
        } else if (dp < 10.5) {
          e.state = 'slam'; e.stateT = 0; e.slamDone = false; sfx('chargeup'); sfx('tele');
          spawnTelegraph({ x: e.pos.x, z: e.pos.z, y: e.pos.y + 0.09, radius: 12.6, dur: 0.72 * _tgS, color: 0xe0441a, fill: true });
          spawnTelegraph({ x: e.pos.x, z: e.pos.z, y: e.pos.y + 0.11, radius: 12.4, dur: 0.72 * _tgS, color: 0xff2d3c });
        } else if (dp < 21) {
          e.state = 'charge'; e.stateT = 0; e.chargeDir.set(dx / dp, 0, dz / dp); e.hitDone = false; e.yaw = toYaw; sfx('chargeup'); sfx('tele');
          spawnTelegraph({ type: 'lane', x: e.pos.x, z: e.pos.z, y: e.pos.y + 0.1, yaw: toYaw, width: 2.9, length: 11.5, dur: 0.58 * _tgS, color: 0xff2d3c });
          spawnTelegraph({ x: e.pos.x, z: e.pos.z, y: e.pos.y + 0.1, radius: 2.3, dur: 0.58 * _tgS, color: 0xffb21e });
        }
      }
      break; }
    case 'sweep': {
      const TE = 0.5, T1 = 0.78, T2 = 1.06, T3 = 1.32;
      armRx = -1.42;
      if (e.stateT < TE) { swingY = -1.55; bodyRotX = 0.05; telegraphGlow(0xff3b4e); }
      else if (e.stateT < T1) {
        const p = clamp((e.stateT - TE) / (T1 - TE), 0, 1);
        swingY = lerp(-1.55, 1.7, easeOutCubic(p));
        slashOn = true; slashOp = (1 - p) * 0.8;
        if (!e.hitDone && e.stateT >= TE + 0.06) { e.hitDone = true; bossArcHit(e, 4.6, 0.16, 4, 8.5); }
      } else if (e.stateT < T2) { swingY = 1.7; }
      else if (e.stateT < T3) {
        const p = clamp((e.stateT - T2) / (T3 - T2), 0, 1);
        swingY = lerp(1.7, -1.55, easeOutCubic(p));
        slashOn = true; slashOp = (1 - p) * 0.8;
        if (!e.hitDone2 && e.stateT >= T2 + 0.06) { e.hitDone2 = true; bossArcHit(e, 4.6, 0.16, 4, 8.5); }
      } else { e.state = 'recover'; e.stateT = 0; e.recoverDur = e.phase === 2 ? 0.46 : 0.62; e.atkCd = e.phase === 2 ? 0.5 : 0.9; }
      break; }
    case 'slam': {
      const TE = 0.72;
      if (e.stateT < TE) {
        const p = easeOutCubic(clamp(e.stateT / TE, 0, 1));
        armRx = lerp(-0.55, -2.95, p); bodyRotX = -0.14 * Math.sin(clamp(e.stateT / TE, 0, 1) * Math.PI);
        telegraphGlow(0xffa030);
      } else {
        armRx = -0.85; bodyRotX = 0.12;
        if (!e.slamDone) {
          e.slamDone = true;
          spawnShockwave(e.pos.x, e.pos.z, { maxR: 12.5, speed: 13.5, dmg: 5, kb: 10.5, color: e.cfg.shock[e.phase === 2 ? 1 : 0], y: e.pos.y + 0.12, src: e, waveH: e.phase === 2 ? 1.05 : 1.0 });
          if (!hintSeen.h_jump_wave) { hintSeen.h_jump_wave = true; showExploreHint('🌀 낮게 퍼지는 충격파 — 타이밍에 맞춰 점프({jump})로 넘어가세요!'); }
          sfx('slam'); state.camShake = Math.max(state.camShake, 0.85);
          spawnDust(e.pos, 20, 2.2);
          spawnBurst(new THREE.Vector3(e.pos.x, e.pos.y + 0.4, e.pos.z), e.cfg.burst[e.phase === 2 ? 1 : 0], 24, 8, { grav: 5, size: 1.5 });
        }
        if (e.stateT >= TE + 0.25) { e.state = 'recover'; e.stateT = 0; e.recoverDur = e.phase === 2 ? 0.75 : 0.95; e.atkCd = e.phase === 2 ? 0.85 : 1.3; }
      }
      break; }
    case 'charge': {
      const TE = 0.58, TD = 0.5;
      if (e.stateT < TE) {
        bodyRotX = 0.15 * clamp(e.stateT / TE, 0, 1); armRx = -1.5; swingY = 0.22;
        telegraphGlow(0xff3b4e);
        if (e.stateT > TE - 0.25 && Math.random() < 0.7) {
          const a = Math.random() * TAU;
          spawnP(e.pos.x + Math.cos(a) * rand(0.6, 1.8), e.pos.y + rand(0.2, 3.2), e.pos.z + Math.sin(a) * rand(0.6, 1.8),
            -Math.cos(a) * 2.5, 0.6, -Math.sin(a) * 2.5, 0.3, 1.22, e.cfg.trail[e.phase === 2 ? 1 : 0], 0, 0.5, 0.85);
        }
      } else if (e.stateT < TE + TD) {
        armRx = -1.5; swingY = 0.22; bodyRotX = -0.22;
        const px0 = e.pos.x, pz0 = e.pos.z;
        enemyMove(e, e.chargeDir.x * 21 * dt, e.chargeDir.z * 21 * dt, e.radius);
        e.walkT += dt * 18; e.vis.position.y = Math.abs(Math.sin(e.walkT)) * 0.15;
        if (Math.random() < 0.8) spawnDust(e.pos, 2, 1.1);
        if (Math.random() < 0.6) spawnP(e.pos.x, e.pos.y + rand(0.6, 2.6), e.pos.z, -e.chargeDir.x * 4, rand(-0.3, 0.8), -e.chargeDir.z * 4, 0.26, 1.5, e.cfg.trail[e.phase === 2 ? 1 : 0], 0, 1, 0.5);
        if (!e.hitDone && dp < 2.15) { const applied = damagePlayer(5, e.pos, 10.5, { src: e, atk: 'charge' }); if (applied) e.hitDone = true; }
        const moved = Math.hypot(e.pos.x - px0, e.pos.z - pz0);
        const rr = e.plat ? (e.plat.r - 2.4 - Math.hypot(e.pos.x - e.plat.x, e.pos.z - e.plat.z)) : (WORLD.walkR - 1.6 - Math.hypot(e.pos.x - WORLD.cx, e.pos.z - WORLD.cz));
        if (rr < 0 || moved < 21 * dt * 0.35) {
          e.state = 'recover'; e.stateT = 0; e.recoverDur = 1.05; e.atkCd = 1.15;
          state.camShake = Math.max(state.camShake, 0.45); sfx('slam');
        }
      } else {
        armRx = -0.9; bodyRotX = 0.1;
        e.state = 'recover'; e.stateT = 0; e.recoverDur = e.phase === 2 ? 0.55 : 0.8; e.atkCd = e.phase === 2 ? 0.65 : 1.0;
      }
      break; }
    case 'orbs': {
      const TE = 0.55;
      const p = clamp(e.stateT / TE, 0, 1);
      armRx = lerp(-0.55, -2.9, easeOutCubic(p));
      bodyRotX = -0.05;
      if (e.stateT < TE) {
        telegraphGlow(0xffc24a);
        if (Math.random() < 0.7) {
          const a = Math.random() * TAU, rr = rand(0.4, 1.6);
          spawnP(e.pos.x + Math.cos(a) * rr, e.pos.y + 2.2 + rand(-0.6, 0.8), e.pos.z + Math.sin(a) * rr, -Math.cos(a) * rr * 2.2, 0.8, -Math.sin(a) * rr * 2.2, 0.24, 1.2, 0xffd86b, 0, 0.8, 0.9);
        }
      }
      if (!e.orbFired && e.stateT >= TE) { e.orbFired = true; fireBossOrbs(e); sfx('magic'); state.camShake = Math.max(state.camShake, 0.25); }
      if (e.stateT >= TE + 0.32) { e.state = 'recover'; e.stateT = 0; e.recoverDur = 0.4; e.atkCd = 0.75; e.orbCd = e.phase === 2 ? 7.0 : 9.0; }
      break; }
    case 'stunned': {
      armRx = -0.15; swingY = -0.25; bodyRotX = 0.2;
      e.eyeMat.emissiveIntensity = 0.7 + Math.abs(Math.sin(t * 9)) * 1.2;
      e.emblemMat.emissiveIntensity = 0.5;
      if (!stunned) { e.state = 'move'; e.stateT = 0; e.atkCd = 0.55; e.orbCd = Math.max(e.orbCd, 2.2); }
      break; }
    case 'roar': {
      armRx = -1.05; swingY = -0.85; bodyRotX = -0.22;
      e.eyeMat.emissiveIntensity = 4.2; e.emblemMat.emissiveIntensity = 3.0;
      if (e.stateT > 0.9) { e.state = 'move'; e.stateT = 0; e.atkCd = 0.25; e.orbCd = 1.2; }
      break; }
    case 'recover': {
      armRx = -0.85; bodyRotX = 0.08;
      if (e.stateT >= e.recoverDur) { e.state = 'move'; e.stateT = 0; }
      break; }
  }
  const snapRate = (e.state === 'slam' && e.stateT >= 0.72) || (e.state === 'charge' && e.stateT >= 0.58) ? 26 : 9;
  e.armR.rotation.x += (armRx - e.armR.rotation.x) * Math.min(1, dt * snapRate);
  e.swingR.rotation.y += (swingY - e.swingR.rotation.y) * Math.min(1, dt * 22);
  e.vis.rotation.x += (bodyRotX - e.vis.rotation.x) * Math.min(1, dt * 10);
  e.armL.rotation.x += (-0.35 - e.armL.rotation.x) * Math.min(1, dt * 8);
  e.capePivot.rotation.x = 0.25 + Math.sin(t * 3.2) * 0.07 + (e.state === 'charge' ? 0.5 : 0);
  e.capePivot.rotation.z = Math.sin(t * 2.1) * 0.05;
  const telePhase = (e.state === 'sweep' && e.stateT < 0.5) || (e.state === 'slam' && e.stateT < 0.72) || (e.state === 'charge' && e.stateT < 0.58) || (e.state === 'orbs' && e.stateT < 0.55);
  if (e.state !== 'wake' && e.state !== 'dormant' && e.state !== 'roar' && e.state !== 'stunned' && !telePhase) {
    e.eyeMat.emissiveIntensity = eyeBase + Math.sin(t * 6) * 0.35;
    e.emblemMat.emissiveIntensity = (e.phase === 2 ? 2.0 : 1.3) + Math.sin(t * 4) * 0.25;
  }
  if (e.phase === 2 && e.state !== 'dormant' && e.state !== 'wake') e.auraMat.opacity = 0.32 + Math.sin(t * 6) * 0.14;
  else e.auraMat.opacity = 0;
  e.slash.visible = slashOn;
  if (slashOn) { e.slash.rotation.y = swingY; e.slMat.opacity = slashOp; }
  if (!(e.state === 'move' || e.state === 'charge')) e.vis.position.y *= Math.exp(-dt * 8);
  if (stunned) e.vis.rotation.z = Math.sin(t * 18) * 0.05;
  const hq = e.hitSquash > 0 ? Math.sin(clamp(e.hitSquash / 0.22, 0, 1) * Math.PI) * 0.22 : 0;
  e.vis.scale.set(1 + hq * 0.3, 1 - hq * 0.5, 1 + hq * 0.3);
  e.pos.y += (entFloor(e, e.pos.x, e.pos.z) - e.pos.y) * Math.min(1, dt * 10);
  e.group.position.copy(e.pos);
  e.group.rotation.y = e.yaw;
  updateAlertMarkAnim(e, t);
}

/* ============================================================
   v6: 훈련용 목인(허수아비) · 유물 효과 · hitEnemy 래퍼
   ============================================================ */
function makeDummy(x, z, yaw, label) {
  const y = floorY(x, z);
  const group = new THREE.Group(); group.position.set(x, y, z); group.rotation.y = yaw || 0;
  const vis = new THREE.Group(); group.add(vis);
  const woodM = toonTexMat(0xc08a50, 'wood', 1), sackM = toonMat(0xd8c090), redM = toonMat(0xd85a4a), darkM = toonMat(0x4a3a2a);
  function add(parent, geo, mat, px, py, pz) { const m = new THREE.Mesh(geo, mat); m.position.set(px || 0, py || 0, pz || 0); m.castShadow = true; parent.add(m); return m; }
  add(vis, new THREE.CylinderGeometry(0.11, 0.15, 1.7, 7), woodM, 0, 0.85, 0);
  add(vis, new THREE.CylinderGeometry(0.42, 0.52, 0.14, 8), darkM, 0, 0.07, 0);
  const head = new THREE.Group(); head.position.y = 1.95; vis.add(head);
  add(head, new THREE.SphereGeometry(0.34, 12, 10), sackM, 0, 0, 0);
  add(head, new THREE.ConeGeometry(0.3, 0.42, 8), redM, 0, 0.32, 0);
  add(head, new THREE.BoxGeometry(0.52, 0.07, 0.06), darkM, 0, 0.03, 0.31);
  [-0.13, 0.13].forEach(function (sx) { add(head, new THREE.BoxGeometry(0.1, 0.1, 0.05), darkM, sx, 0.06, 0.33); });
  const arms = new THREE.Group(); arms.position.y = 1.45; vis.add(arms);
  add(arms, new THREE.BoxGeometry(1.5, 0.16, 0.16), woodM, 0, 0, 0);
  add(arms, new THREE.CylinderGeometry(0.26, 0.3, 0.75, 8), sackM, 0, -0.05, 0);
  add(arms, new THREE.BoxGeometry(0.9, 0.1, 0.12), redM, 0, -0.42, 0);
  add(arms, new THREE.TorusGeometry(0.26, 0.05, 6, 16), redM, 0, -0.05, 0.31);
  const glow = glowSprite(0xffe08a, 1.8, 0.3); glow.position.set(0, 1.9, 0); vis.add(glow);
  scene.add(group);
  addCollider(x, z, 0.5);
  const e = {
    kind: 'dummy', group: group, vis: vis, head: head, arms: arms, glow: glow,
    alive: true, hp: 9999, maxHp: 9999, radius: 0.55, home: new THREE.Vector3(x, y, z), pos: group.position,
    name: label || '훈련용 허수아비', yaw: yaw || 0, wobT: 0, wobDir: 1, hitFlash: 0, hitSquash: 0, hits: 0, lastDmg: 0,
    kb: new THREE.Vector3(), update: function (dt) { updateDummy(e, dt); }
  };
  enemies.push(e);
  return e;
}
function updateDummy(e, dt) {
  const t = state.realTime;
  if (e.wobT > 0) {
    e.wobT -= dt;
    const k = Math.max(0, e.wobT / 0.5);
    e.vis.rotation.z = Math.sin(k * Math.PI * 3) * 0.24 * k * (e.wobDir || 1);
    e.vis.rotation.x = Math.sin(k * Math.PI * 2) * 0.1 * k;
  } else { e.vis.rotation.z *= 0.85; e.vis.rotation.x *= 0.85; }
  if (e.hitFlash > 0) e.hitFlash -= dt;
  e.arms.rotation.x = Math.sin(t * 1.6 + e.home.x) * 0.04;
  e.head.rotation.y = Math.sin(t * 0.9 + e.home.z) * 0.18;
  e.glow.material.opacity = 0.22 + 0.1 * Math.sin(t * 2.2 + e.home.x);
}
function damageDummy(e, dmg, dir, force, crit, opts) {
  opts = opts || {};
  e.hits = (e.hits || 0) + 1; e.lastDmg = dmg; e.hitFlash = 0.12; e.wobT = 0.5; e.wobDir = dir && dir.x >= 0 ? 1 : -1; e.hitSquash = 0.2;
  const py = e.pos.y + 2.55;
  popup(String(dmg), new THREE.Vector3(e.pos.x, py, e.pos.z), crit ? 'crit' : '');
  if (opts.air) popup('점공!', new THREE.Vector3(e.pos.x, py + 0.55, e.pos.z), 'dodge');
  if (opts.counter) popup(opts.riposte ? '일섬!' : '반격!', new THREE.Vector3(e.pos.x, py + 0.6, e.pos.z), opts.riposte ? 'riposte' : 'counter');
  spawnHitSparks(new THREE.Vector3(e.pos.x, e.pos.y + 1.5, e.pos.z), dir || new THREE.Vector3(0, 0, 1), 0xffe6a0, opts.counter ? 18 : 12);
  spawnBurst(new THREE.Vector3(e.pos.x, e.pos.y + 1.45, e.pos.z), 0xfff0c0, opts.counter ? 10 : 6, 3.6, { size: 1.15, grav: 5 });
  spawnDust(e.pos, 4, 0.9);
  sfx(crit ? 'hit2' : 'hit1');
  return true;
}
const burnDots = [];
function relicOnKill(e) {
  if (!progress.relics.forestking) return;
  P.mana = Math.min(P.maxMana, P.mana + 4);
  if (P.hp < P.maxHp) { P.hp = Math.min(P.maxHp, P.hp + 1); updateHearts(); }
  spawnBurst(new THREE.Vector3(e.pos.x, e.pos.y + 1.0, e.pos.z), 0x9fffb0, 8, 3.2, { grav: -1.2, size: 1.15 });
}
function applyRelicOnHit(e, dmg, dir, opts) {
  if (!state.started || !e) return;
  if (progress.relics.forestking) {
    /* 🍄 포자 흡혈: 타격 시 마나·HP를 조금씩 흡수 */
    if (P.mana < P.maxMana) P.mana = Math.min(P.maxMana, P.mana + 1.1);
    if (P.hp < P.maxHp) P.hp = Math.min(P.maxHp, P.hp + 0.22);
    if (Math.random() < 0.45) spawnP(e.pos.x + rand(-0.4, 0.4), e.pos.y + 1.2, e.pos.z + rand(-0.4, 0.4), rand(-0.4, 0.4), rand(0.8, 1.8), rand(-0.4, 0.4), 0.4, rand(0.6, 1.0), 0x9fffb0, -0.4, 0.8, 0.85);
  }
  if (progress.relics.lava && !opts.dot && e.kind !== 'dummy') {
    /* 🔥 잿빛 검혼: 공격 적중 시 화염 폭발 + 화상 도트 */
    if (!e._fireCd || state.realTime - e._fireCd > 0.55) {
      e._fireCd = state.realTime;
      const burstDmg = Math.max(1, Math.round(dmg * 0.22));
      spawnBurst(new THREE.Vector3(e.pos.x, e.pos.y + 1.1, e.pos.z), 0xff8a3c, 12, 4.2, { grav: 1, size: 1.3 });
      spawnFxRing(new THREE.Vector3(e.pos.x, e.pos.y + 0.08, e.pos.z), { color: 0xff7a2a, r0: 0.4, r1: 2.2, dur: 0.26, yOff: 0.1, opacity: 0.85 });
      popup('🔥' + burstDmg, new THREE.Vector3(e.pos.x, e.pos.y + (e.kind === 'boss' ? 4.6 : e.kind === 'guardian' ? 3.3 : 2.2), e.pos.z), 'crit');
      burnDots.push({ e: e, t: 2.4, tick: 0.5, dmg: Math.max(1, Math.round(1 + SK.bladePts * 0.15)) });
      if (e.alive) hitEnemy(e, burstDmg, dir || new THREE.Vector3(0, 0, 1), 0, false, { noRelic: true, dot: true });
    }
  }
}
function updateBurnDots(dt) {
  for (let i = burnDots.length - 1; i >= 0; i--) {
    const b = burnDots[i];
    if (!b.e || !b.e.alive) { burnDots.splice(i, 1); continue; }
    b.t -= dt; b.tick -= dt;
    if (b.tick <= 0) {
      b.tick = 0.5;
      if (b.e.alive) {
        hitEnemy(b.e, b.dmg, new THREE.Vector3(0, 0, 1), 0, false, { noRelic: true, dot: true });
        spawnP(b.e.pos.x + rand(-0.3, 0.3), b.e.pos.y + 1.0, b.e.pos.z + rand(-0.3, 0.3), 0, rand(0.8, 1.6), 0, 0.35, 0.9, 0xff8a3c, -0.2, 0.4, 0.9);
      }
    }
    if (b.t <= 0) burnDots.splice(i, 1);
  }
}

function hitEnemy(e, dmg, dir, force, crit, opts) {
  if (!e.alive) return false;
  opts = opts || {};
  if (e.kind === 'dummy') { const okD = damageDummy(e, dmg, dir, force, crit, opts); if (okD && !opts.noRelic) applyRelicOnHit(e, dmg, dir, opts); return okD; }
  if (e.kind === 'boss' && (e.state === 'dormant' || e.state === 'wake')) return false;
  let applied = false;
  if (e.kind === 'slime') applied = damageSlime(e, dmg, dir, force, crit, opts);
  else if (e.kind === 'guardian') applied = damageGuardian(e, dmg, dir, force, crit, opts);
  else if (e.kind === 'wolf') applied = damageWolf(e, dmg, dir, force, crit, opts);
  else if (e.kind === 'boss') applied = damageBoss(e, dmg, dir, force, crit, opts);
  if (applied && !opts.noRelic) applyRelicOnHit(e, dmg, dir, opts);
  return applied;
}

function resolveEntityCollisions(pos, rad) {
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!e.alive || e.kind === 'slime') continue;
    const dx = pos.x - e.pos.x, dz = pos.z - e.pos.z;
    const min = rad + e.radius;
    const d = Math.hypot(dx, dz);
    if (d < min && d > 1e-4) { const push = min - d; pos.x += dx / d * push; pos.z += dz / d * push; }
  }
}

/* ------------------------------ player update & visuals ------------------------------ */
function doJump() {
  if (!state.started || P.state === 'dead') return false;
  const busy = (P.state === 'roll' || P.state === 'riposte' || P.state === 'hurt' || P.state === 'heal' || P.state === 'cast' || P.state === 'guard' || P.state === 'whirl' || P.state === 'slam' || P.state === 'dash');
  if (busy) return false;
  if (!P.grounded) {
    /* v5: 이중 도약 (unlocked via wind skill tree m5 or sky boss) */
    if (progress.abilities.doubleJump && !P.usedDoubleJump && P.state === 'move') {
      P.usedDoubleJump = true; P.vy = 9.9; P.airTime = Math.min(P.airTime, 0.3);
      sfx('jump'); tone(700, 1400, 0.16, 0.1, 'triangle');
      spawnFxRing(new THREE.Vector3(P.pos.x, P.pos.y + 0.08, P.pos.z), { color: 0x9fe8ff, r0: 0.3, r1: 2.3, dur: 0.3, yOff: 0.06, opacity: 0.8 });
      spawnBurst(new THREE.Vector3(P.pos.x, P.pos.y + 0.25, P.pos.z), 0xcff4ff, 10, 4.4, { grav: 0.6, size: 1.15 });
      return true;
    }
    return false;
  }
  P.grounded = false; P.vy = 10.6; P.airTime = 0; P.gliding = false; P.state = 'move'; P.stateT = 0;
  P.usedDoubleJump = false;
  P.vel.multiplyScalar(0.6);
  sfx('jump'); spawnDust(P.pos, 5, 0.7);
  return true;
}
/* ------- v5: 질주 도약 (dash) — mobility unlock 1 ------- */
const DASH_DUR = 0.24, DASH_SPEED = 26, DASH_CD = 0.8, DASH_COST = 16;
function doDash() {
  if (!state.started || P.state === 'dead' || isModalOpen()) return false;
  if (!progress.abilities.dash) {
    sfx('deny');
    popup('⚡ 질주 도약 미해금', P.pos.clone().add(new THREE.Vector3(0, 2.5, 0)), 'dodge');
    showExploreHint('⚡ 질주 도약은 바람의 섬 고대 비석(또는 등대 성채 정예)을 클리어하면 해금된다');
    return false;
  }
  if (P.dashCd > 0.05) { sfx('deny'); return false; }
  if (P.state === 'roll' || P.state === 'riposte' || P.state === 'hurt' || P.state === 'heal' || P.state === 'cast' || P.state === 'guard' || P.state === 'whirl' || P.state === 'slam' || P.state === 'dash') return false;
  if (P.stamina < DASH_COST) { flashBar(staminaBar); sfx('deny'); return false; }
  P.stamina -= DASH_COST; P.staminaDelay = 0.5;
  const dir = P.inputDir.lengthSq() > 0.001 ? P.inputDir.clone() : new THREE.Vector3(Math.sin(P.yaw), 0, Math.cos(P.yaw));
  dir.y = 0; dir.normalize(); P.dashDir.copy(dir);
  P.targetYaw = Math.atan2(dir.x, dir.z); P.yaw = P.targetYaw;
  P.state = 'dash'; P.stateT = 0; P.dashCd = DASH_CD * (progress.relics.automaton ? 0.65 : 1); P.dashTrailT = 0;
  P.invuln = Math.max(P.invuln, 0.2);
  if (P.vy < 0) P.vy = 0;
  hideSlashes();
  sfx('roll'); tone(520, 980, 0.14, 0.1, 'sawtooth');
  spawnFxRing(new THREE.Vector3(P.pos.x, P.pos.y + 0.08, P.pos.z), { color: 0x8fe8ff, r0: 0.3, r1: 2.0, dur: 0.24, yOff: 0.05, opacity: 0.75 });
  spawnBurst(new THREE.Vector3(P.pos.x, P.pos.y + 0.8, P.pos.z), 0x9fe8ff, 10, 5.0, { grav: 0, size: 1.1 });
  return true;
}
/* ------- v5: progressive mobility unlocks & exploration hints ------- */
const ABILITY_INFO = {
  dash: { icon: '⚡', name: '질주 도약', key: '{roll} · ⚡', desc: '공중에서도 가속 대시 — 모래 협곡과 끊긴 시계 다리를 건너뛴다' },
  glider: { icon: '🕊️', name: '글라이더', key: '{jump} (길게)', desc: '공중 활공 — 상승 기류로 천공 신전에 오르고 버섯 발판 너머로 활강한다' },
  doubleJump: { icon: '✨', name: '이중 도약', key: '{jump} (공중에서 한 번 더)', desc: '공중에서 한 번 더 도약 — 피라미드 상층 제단과 시계탑 발코니에 닿는다' }
};
function unlockAbility(key) {
  if (!progress.abilities) progress.abilities = { dash: false, glider: false, doubleJump: false };
  if (progress.abilities[key]) return false;
  progress.abilities[key] = true; saveProgressSoon();
  const inf = ABILITY_INFO[key];
  showBanner(inf.icon + ' ' + inf.name + ' 해금!', inf.desc, 3.6);
  popup(inf.icon + ' ' + inf.name + ' 해금!', new THREE.Vector3(P.pos.x, P.pos.y + 2.9, P.pos.z), 'sp');
  spawnFxRing(new THREE.Vector3(P.pos.x, P.pos.y + 0.05, P.pos.z), { color: 0xffe27a, r0: 0.5, r1: 5.2, dur: 0.6, yOff: 0.12, opacity: 0.85 });
  spawnBurst(new THREE.Vector3(P.pos.x, P.pos.y + 1.2, P.pos.z), 0xffe27a, 26, 7.5, { grav: -1.5, size: 1.5 });
  sfx('unlock');
  refreshSkillDock();
  awakenRelic('ab_' + key);
  return true;
}
function checkGuardianAbility(e) {
  if (e.elite && Math.hypot(e.home.x - CITADEL.x, e.home.z - CITADEL.z) < 45) unlockAbility('dash');
  if (e.named === '동결 수호자 · 서리 파수꾼' || e.named === '고대 미라 제사장 · 케프리') unlockAbility('glider');
  if (e.named === '천공 수호병 · 하늘의 간수') unlockAbility('doubleJump');
}
function checkBossAbility(key) {
  if (key === 'frost' || key === 'sunlord') unlockAbility('glider');
  if (key === 'sky' || key === 'forestking') unlockAbility('doubleJump');
}
const EXPLORE_HINTS = [
  { id: 'h_dash_desert', x: DESERT.x - 0.418 * 38.5, z: DESERT.z - 0.909 * 38.5, r: 10, need: 'dash', text: '⚡ 질주 도약이 있으면 저 모래 협곡 너머로 건너갈 수 있을 것 같다' },
  { id: 'h_dash_clock', x: CLOCK.x - 0.909 * 35.5, z: CLOCK.z + 0.418 * 35.5, r: 9, need: 'dash', text: '⚡ 질주 도약이 있으면 끊긴 시계 다리를 건너갈 수 있을 것 같다' },
  { id: 'h_glider_sky', x: SKY.x, z: SKY.z + 47, r: 13, need: 'glider', text: '🕊️ 글라이더가 있으면 상승 기류를 타고 저 천공 신전으로 날아오를 수 있을 것 같다' },
  { id: 'h_glider_mush', x: MUSH_POND.x, z: MUSH_POND.z, r: 10, need: 'glider', text: '🕊️ 글라이더가 있으면 상승 기류와 거대 버섯 발판 너머로 활강할 수 있을 것 같다' },
  { id: 'h_dj_desert', x: LEDGE_PLATFORMS[0].x, z: LEDGE_PLATFORMS[0].z, r: 7, need: 'doubleJump', text: '✨ 이중 도약이 있으면 피라미드 상층 제단 위에 오를 수 있을 것 같다' },
  { id: 'h_dj_clock', x: LEDGE_PLATFORMS[1].x, z: LEDGE_PLATFORMS[1].z, r: 7, need: 'doubleJump', text: '✨ 이중 도약이 있으면 저 시계탑 발코니에 오를 수 있을 것 같다' }
];
const hintSeen = {};
let exploreHintTimer = null;
function showExploreHint(text, dur) {
  if (!exploreHintEl) return;
  exploreHintTextEl.textContent = fmtKeys(text);
  exploreHintEl.classList.add('show');
  if (exploreHintTimer) clearTimeout(exploreHintTimer);
  exploreHintTimer = setTimeout(function () { exploreHintEl.classList.remove('show'); }, (dur || 4.2) * 1000);
}
function updateExploreHints() {
  if (!state.started || P.state === 'dead') return;
  for (let i = 0; i < EXPLORE_HINTS.length; i++) {
    const h = EXPLORE_HINTS[i];
    if (progress.abilities[h.need] || hintSeen[h.id]) continue;
    if (Math.hypot(P.pos.x - h.x, P.pos.z - h.z) < h.r) { hintSeen[h.id] = true; showExploreHint(h.text); }
  }
}
const WATER_FLOOR = -1.42;
const _gv = new THREE.Vector3();
let nearInteract = null;
function updateInteractions() {
  if (!state.started || P.state === 'dead') { interactHintEl.classList.remove('show'); nearInteract = null; return; }
  let best = null, bd = 1e9;
  for (let i = 0; i < WARPS.length; i++) { const w = WARPS[i]; const d = Math.hypot(P.pos.x - w.x, P.pos.z - w.z); if (d < 4.0 && d < bd) { bd = d; best = { type: 'warp', obj: w }; } }
  for (let i = 0; i < STELES.length; i++) { const s = STELES[i]; const d = Math.hypot(P.pos.x - s.x, P.pos.z - s.z); if (d < 2.8 && d < bd) { bd = d; best = { type: 'stele', obj: s }; } }
  for (let i = 0; i < NPCS.length; i++) { const q = NPCS[i]; const d = Math.hypot(P.pos.x - q.x, P.pos.z - q.z); if (d < 3.0 && d < bd) { bd = d; best = { type: 'npc', obj: q }; } }
  for (let i = 0; i < DUNGEON_CHESTS.length; i++) { const c = DUNGEON_CHESTS[i]; if (c.claimed) continue; const d = Math.hypot(P.pos.x - c.x, P.pos.z - c.z); if (d < 2.9 && d < bd) { bd = d; best = { type: 'chest', obj: c }; } }
  for (let i = 0; i < V14.chests.length; i++) { const c = V14.chests[i]; if (c.opened) continue; const d = Math.hypot(P.pos.x - c.x, P.pos.z - c.z); if (d < 2.8 && Math.abs(P.pos.y - c.y) < 2.5 && d < bd) { bd = d; best = { type: 'v14chest', obj: c }; } }
  for (let i = 0; i < TRAIN_DUMMIES.length; i++) { const dm = TRAIN_DUMMIES[i]; const d = Math.hypot(P.pos.x - dm.pos.x, P.pos.z - dm.pos.z); if (d < 3.2 && d < bd) { bd = d; best = { type: 'dummy', obj: dm }; } }
  nearInteract = best;
  if (best) {
    const w = best.obj;
    let txt;
    if (best.type === 'warp') txt = progress.warps[w.id] ? w.name + ' · 월드맵/워프 열기' : w.name + ' · 워프 비석 해금';
    else if (best.type === 'npc') txt = w.name + ' · 말 걸기';
    else if (best.type === 'chest') txt = '✨ 성소 보상 상자 · 열기';
    else if (best.type === 'v14chest') txt = (w.puzzle ? '🧩 퍼즐 보상 상자 · 열기' : '🎁 숨겨진 보물상자 · 열기');
    else if (best.type === 'dummy') txt = w.name + ' · 공격해 연습';
    else txt = w.title + (progress.steles[w.id] ? ' (읽음)' : ' · 비석 읽기');
    if (interactTextEl.textContent !== txt) interactTextEl.textContent = txt;
    interactHintEl.classList.add('show');
  } else interactHintEl.classList.remove('show');
}
function interact() {
  if (dialogOpen) { closeNpcDialog(); return true; }
  if (!nearInteract || !state.started) return false;
  const o = nearInteract.obj;
  if (nearInteract.type === 'npc') { npcTalk(o); return true; }
  if (nearInteract.type === 'dummy') { showExploreHint('⚔️ 공격({attack})·맞받아치기(칼날 클래시) · ⚔️ 검으로 막기({guard}) · 점프({jump})로 목표를 자유롭게 연습해 보세요', 2.8); return true; }
  if (nearInteract.type === 'chest') {
    const c = o;
    if (c.claimed) return false;
    c.claimed = true; progress.dchests[c.bossKey] = true; saveProgressSoon();
    c.lid.rotation.x = -1.15; c.glow.material.opacity = 0.12;
    grantCrystal(10, new THREE.Vector3(c.x, c.y + 1.6, c.z), '성소 보상 상자');
    grantMaxHp(2, '성소의 축복 · 최대 체력 +2');
    sfx('unlock'); flashParry();
    spawnFxRing(new THREE.Vector3(c.x, c.y + 0.1, c.z), { color: 0xffe08a, r0: 0.4, r1: 4.5, dur: 0.5, yOff: 1.0, opacity: 0.9 });
    spawnBurst(new THREE.Vector3(c.x, c.y + 1.2, c.z), 0xffe08a, 24, 6.5, { grav: -1.5, size: 1.5 });
    showBanner('✨ 성소 보상 획득!', '상자를 열고 바람의 마을로 귀환합니다…', 2.6);
    setTimeout(function () { returnToVillage(c); }, 1500);
    return true;
  }
  if (nearInteract.type === 'v14chest') {
    /* v14: 숨겨진 보물상자 — 바람의 결정 + 생명력/마나 파편 + 로어 일지 조각 */
    const c = o; if (c.opened) return false;
    c.opened = true; v14EnsurePr().chests[c.id] = true; saveProgressSoon();
    if (c.lid) c.lid.rotation.x = -1.15; if (c.glow) c.glow.material.opacity = 0.08; if (c.col) c.col.off = true;
    grantCrystal(c.reward === 'life' ? 8 : 10, new THREE.Vector3(c.x, c.y + 1.2, c.z), '숨겨진 보물상자');
    if (c.reward === 'life') grantMaxHp(2, '생명력 파편 · 최대 체력 +2');
    else { P.mana = P.maxMana; popup('✦ 마나 파편 — 마나 완전 회복', P.pos.clone().add(new THREE.Vector3(0, 2.5, 0)), 'mana'); }
    if (V14.lore[c.id]) journalUnlock('lore_' + c.id);
    sfx('unlock'); flashParry();
    spawnFxRing(new THREE.Vector3(c.x, c.y + 0.1, c.z), { color: 0xffe08a, r0: 0.4, r1: 4.2, dur: 0.5, yOff: 1.0, opacity: 0.9 });
    spawnBurst(new THREE.Vector3(c.x, c.y + 1.1, c.z), 0xffe08a, 22, 6.2, { grav: -1.4, size: 1.45 });
    const lore = V14.lore[c.id];
    if (lore) showBanner('🎁 ' + lore.title, lore.text, 3.4);
    return true;
  }
  if (nearInteract.type === 'warp') {
    if (!progress.warps[o.id]) {
      progress.warps[o.id] = true; refreshWarpVisual(o); saveProgressSoon();
      grantCrystal(2, new THREE.Vector3(o.x, o.y + 3.5, o.z), '워프 비석 해금');
      showBanner('워프 비석 해금 — ' + o.name, o.sub + ' · 월드맵(M)에서 즉시 워프', 2.6);
      sfx('unlock');
      spawnFxRing(new THREE.Vector3(o.x, o.y, o.z), { color: 0xffe08a, r0: 0.5, r1: 4.5, dur: 0.5, yOff: 0.14 });
      spawnBurst(new THREE.Vector3(o.x, o.y + 2.5, o.z), 0xffe08a, 26, 6.5, { grav: 0, size: 1.5 });
      flashParry();
    } else { openMapModal(); }
    return true;
  }
  if (nearInteract.type === 'stele') {
    const first = !progress.steles[o.id];
    progress.steles[o.id] = true; refreshSteleVisual(o); saveProgressSoon();
    showBanner(o.title, o.text, 3.4);
    if (first) { grantCrystal(3, new THREE.Vector3(o.x, o.y + 2.4, o.z), '고대 비석'); }
    if (o.id === 's_meadow' || o.id === 's_citadel') unlockAbility('dash');
    sfx('unlock');
    spawnBurst(new THREE.Vector3(o.x, o.y + 1.3, o.z), 0x8fe8ff, 14, 4, { grav: 0, size: 1.2 });
    return true;
  }
  return false;
}
function updatePlayerVertical(dt) {
  const px = P.pos.x, pz = P.pos.z;
  const prevY = P.pos.y;
  let inUp = null;
  for (let i = 0; i < UPDRAFTS.length; i++) {
    const u = UPDRAFTS[i];
    if (P.pos.y >= u.top) continue;
    if (P.gliding && P.pos.y > u.top - 3 && P.vy <= 0.5) continue;
    if (Math.hypot(px - u.x, pz - u.z) < u.r) { inUp = u; break; }
  }
  P.updraft = inUp;
  if (inUp && P.state !== 'slam') {
    P.grounded = false; P.airTime = 0;
    const lift = (30 + 16 * SK.glideLift) * dt;
    P.vy = Math.min(P.vy + lift, 10.5 + 4.5 * SK.glideLift);
    const gy0 = Math.max(floorAt(px, pz, P.pos.y + 0.5), WATER_FLOOR);
    if (P.pos.y < gy0) P.pos.y = gy0;
    P.pos.y += P.vy * dt;
    if (P.pos.y > inUp.top) { P.pos.y = inUp.top; P.vy = Math.min(P.vy, 0.5); }
    if (P.gliding && Math.random() < dt * 24) spawnP(px + rand(-inUp.r, inUp.r) * 0.6, P.pos.y + rand(-0.5, 1.5), pz + rand(-inUp.r, inUp.r) * 0.6, rand(-0.3, 0.3), rand(4, 8), rand(-0.3, 0.3), rand(0.5, 0.9), rand(0.7, 1.3), 0xcff2ff, 0, 0.2, 0.75);
    return;
  }
  if (P.state === 'slam') {
    P.pos.y += P.vy * dt;
    const gy2 = Math.max(floorAt(px, pz, Math.max(prevY, P.pos.y) + 0.6), WATER_FLOOR);
    if (P.pos.y <= gy2) {
      P.pos.y = gy2; P.vy = 0; P.grounded = true; P.airTime = 0; P.slamDiving = false;
      doSlamImpact();
      P.state = 'move'; P.stateT = 0; P.vel.set(0, 0, 0);
    }
    return;
  }
  if (P.grounded) {
    const gy = Math.max(floorAt(px, pz, prevY + 0.7), WATER_FLOOR);
    if (gy < P.pos.y - 0.95) {
      P.grounded = false; P.vy = 0; P.airTime = 0; P.gliding = false;
    } else {
      /* v14: 점프 패드(바람 상승기류) — 발을 디디면 위로 튕겨 오른다 */
      const vpL = (P.state !== 'roll' && P.state !== 'hurt' && P.state !== 'guard') ? v14PlatUnder(px, pz, gy) : null;
      if (vpL && vpL.launch) {
        P.pos.y = gy; P.vy = vpL.launch; P.grounded = false; P.airTime = 0; P.gliding = false; P.usedDoubleJump = false; P.safeX = px; P.safeZ = pz;
        sfx('jump'); spawnFxRing(new THREE.Vector3(px, gy + 0.1, pz), { color: 0xbfe8ff, r0: 0.4, r1: 2.6, dur: 0.32, yOff: 0.08, opacity: 0.85 });
        spawnBurst(new THREE.Vector3(px, gy + 0.5, pz), 0xcff4ff, 12, 5.0, { grav: 0.4, size: 1.15 });
        return;
      }
      P.pos.y += (gy - P.pos.y) * Math.min(1, dt * 18);
      if (Math.abs(gy - P.pos.y) > 2.2) P.pos.y = gy;
      P.vy = 0; P.gliding = false;
      return;
    }
  }
  /* airborne */
  P.airTime += dt;
  const holdGlide = (anyKeyDown(keyPreset().jump) || touchGlideHeld || desktopGlideHeld);
  const canGlide = progress.abilities.glider && P.state === 'move' && P.vy <= 1.5 && P.stamina > 0.5 && holdGlide;
  if (holdGlide && !progress.abilities.glider && P.state === 'move' && P.vy <= 1.5 && !hintSeen.h_glider_try) {
    hintSeen.h_glider_try = true;
    showExploreHint('🕊️ 글라이더는 설산 또는 사막의 수호자(보스·네임드)를 쓰러뜨리면 해금된다');
    refreshSkillDock();
  }
  if (canGlide) {
    if (!P.gliding) {
      P.gliding = true; P.vy = Math.min(P.vy, 0.2); sfx('glide_open');
      spawnBurst(new THREE.Vector3(px, P.pos.y + 1.4, pz), 0xcff4ff, 14, 4.2, { grav: 0, size: 1.3 });
      spawnFxRing(new THREE.Vector3(px, P.pos.y - 0.1, pz), { color: 0xcff4ff, r0: 0.4, r1: 2.6, dur: 0.3, yOff: 0.05, opacity: 0.7 });
    }
    P.stamina = Math.max(0, P.stamina - 4.2 * SK.glideStamina * dt);
    P.staminaDelay = Math.max(P.staminaDelay, 0.15);
    P.vy = Math.max(P.vy - 16 * dt, -1.55);
    const gs = SK.glideSpeed;
    if (P.inputDir.lengthSq() > 0.01) P.targetYaw = Math.atan2(P.inputDir.x, P.inputDir.z);
    const hd = P.inputDir.lengthSq() > 0.01 ? P.inputDir : _gv.set(Math.sin(P.yaw), 0, Math.cos(P.yaw));
    P.vel.set(hd.x * gs, 0, hd.z * gs);
    { const _gx0 = P.pos.x, _gz0 = P.pos.z; P.pos.x += P.vel.x * dt; P.pos.z += P.vel.z * dt; sweptColliders(P.pos, P.radius, _gx0, _gz0); clampWorld(P.pos, WORLD.walkR); }
    P.glideTrailT -= dt;
    if (P.glideTrailT <= 0) {
      P.glideTrailT = 0.035;
      const side = (Math.random() < 0.5 ? 1 : -1) * rand(0.9, 1.9);
      const rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
      spawnP(P.pos.x + rx * side, P.pos.y + 1.7 + rand(-0.15, 0.2), P.pos.z + rz * side, -P.vel.x * 0.15 + rand(-0.4, 0.4), rand(0.1, 0.8), -P.vel.z * 0.15 + rand(-0.4, 0.4), rand(0.3, 0.55), rand(0.8, 1.5), Math.random() < 0.5 ? 0xd6f6ff : 0xffffff, 0, 1.4, 0.75);
    }
  } else {
    if (P.gliding) P.gliding = false;
    if (P.airHangT > 0) {
      /* v8: 공중 패링 직후 체공 — 짧게 중력을 줄여 떠 있는 느낌 */
      P.airHangT -= dt;
      P.vy = Math.max(P.vy - 3.2 * dt, 0.25);
    } else if (P.state === 'dash') P.vy = Math.max(P.vy - 5 * dt, -1.0);
    else if (P.state === 'airattack') P.vy = Math.max(P.vy - 9 * dt, -2.4);
    else P.vy -= 24 * dt;
    if (P.vy < -28) P.vy = -28;
  }
  P.pos.y += P.vy * dt;
  const gy2 = Math.max(floorAt(P.pos.x, P.pos.z, Math.max(prevY, P.pos.y) + 0.6), WATER_FLOOR);
  if (P.pos.y <= gy2) {
    /* v5: pit / cliff wall — never snap straight up through a wall that is far above the player mid-air */
    if (gy2 - P.pos.y > 1.6 && !P.grounded) {
      P.pos.x = P.safeX; P.pos.z = P.safeZ; P.vel.set(0, 0, 0);
      const gyS = Math.max(floorAt(P.safeX, P.safeZ, prevY + 0.6), WATER_FLOOR);
      if (P.pos.y <= gyS) { P.pos.y = gyS; P.vy = 0; P.grounded = true; P.gliding = false; P.airTime = 0; P.usedDoubleJump = false; P.airHangT = 0; P.guardAir = false; }
      return;
    }
    if (P.airTime > 0.25) {
      spawnDust(P.pos, 6, 0.9);
      if (P.vy < -15) { state.camShake = Math.max(state.camShake, 0.28); sfx('slam'); }
    }
    P.pos.y = gy2; P.vy = 0; P.grounded = true; P.gliding = false; P.airTime = 0; P.usedDoubleJump = false; P.airHangT = 0; P.guardAir = false;
    /* v14: 탄성 버섯 갓 / 점프 패드 — 착지하면 위로 튕긴다 */
    const vpB = v14PlatUnder(P.pos.x, P.pos.z, gy2);
    if (vpB && (vpB.bounce || vpB.launch) && P.state !== 'roll' && P.state !== 'hurt') {
      P.vy = vpB.bounce || vpB.launch; P.grounded = false; P.airTime = 0; P.gliding = false; P.usedDoubleJump = false; P.airHangT = 0;
      vpB.squash = 1;
      sfx('spring'); spawnFxRing(new THREE.Vector3(P.pos.x, gy2 + 0.1, P.pos.z), { color: vpB.bounce ? 0xc59bff : 0xbfe8ff, r0: 0.4, r1: 2.4, dur: 0.3, yOff: 0.06, opacity: 0.85 });
      spawnBurst(new THREE.Vector3(P.pos.x, gy2 + 0.4, P.pos.z), vpB.bounce ? 0xd8c8ff : 0xcff4ff, 10, 4.6, { grav: 0.5, size: 1.1 });
      P.safeX = P.pos.x; P.safeZ = P.pos.z;
      return;
    }
  }
  if (P.grounded) { P.safeX = P.pos.x; P.safeZ = P.pos.z; }
}
function updatePlayer(dt) {
  const _prevPX = P.pos.x, _prevPZ = P.pos.z;   /* v8: start of frame — swept collider substeps below */
  P.stateT += dt;
  if (P.invuln > 0) P.invuln -= dt;
  if (P.attackCd > 0) P.attackCd = Math.max(0, P.attackCd - dt);
  if (P.comboReset > 0) P.comboReset -= dt;
  if (P.parryFlash > 0) P.parryFlash -= dt;
  if (P.healCd > 0) P.healCd -= dt;
  if (P.cd1 > 0) P.cd1 = Math.max(0, P.cd1 - dt);
  if (P.cd2 > 0) P.cd2 = Math.max(0, P.cd2 - dt);
  if (P.cd3 > 0) P.cd3 = Math.max(0, P.cd3 - dt);
  if (P.cd4 > 0) P.cd4 = Math.max(0, P.cd4 - dt);
  if (P.dashCd > 0) P.dashCd = Math.max(0, P.dashCd - dt);
  if (P.burnT > 0) P.burnT -= dt;
  if (P.riposteReady > 0) {
    P.riposteReady -= dt;
    if (P.riposteReady <= 0 || !P.riposteTarget || !P.riposteTarget.alive) { P.riposteReady = 0; P.riposteTarget = null; }
  }
  /* v7: 반격 일섬 해금(p2) 시, 완벽 패링 직후 자동으로 반격 일섬이 즉시 터진다 */
  if (P.autoRiposteAt && state.realTime >= P.autoRiposteAt) {
    P.autoRiposteAt = 0;
    if (SK.riposteUnlocked && P.riposteReady > 0 && P.riposteTarget && P.riposteTarget.alive && P.grounded && P.state !== 'dead' && P.state !== 'hurt' && P.state !== 'roll') startRiposte();
  }
  if (P.staminaDelay > 0) P.staminaDelay -= dt; else if (!P.gliding) P.stamina = Math.min(P.maxStamina, P.stamina + 34 * (progress.relics.sunlord ? 1.3 : 1) * dt);
  P.mana = Math.min(P.maxMana, P.mana + 7.5 * dt);
  const inp = readInput();
  P.inputDir.set(camRight.x * inp.ix + camForward.x * inp.iy, 0, camRight.z * inp.ix + camForward.z * inp.iy);
  if (P.inputDir.lengthSq() > 0.0001) P.inputDir.normalize(); else P.inputDir.set(0, 0, 0);
  switch (P.state) {
    case 'move': {
      let speed = 7.3;
      const onWater = terrainMeshH(P.pos.x, P.pos.z) < -0.85 && bridgeAt(P.pos.x, P.pos.z) === null && P.pos.y < -0.6;
      if (onWater && P.grounded) {
        speed *= (progress.relics.kraken ? 0.78 : 0.56); P.swimT -= dt;
        if (P.swimT <= 0 && P.inputDir.lengthSq() > 0.01) { P.swimT = 0.14; spawnSplash(P.pos); }
      }
      if (P.gliding) {
        P.vel.set(0, 0, 0);
        if (P.inputDir.lengthSq() > 0.01) P.targetYaw = Math.atan2(P.inputDir.x, P.inputDir.z);
      } else {
        P.vel.copy(P.inputDir).multiplyScalar(speed);
        if (P.inputDir.lengthSq() > 0.01) P.targetYaw = Math.atan2(P.inputDir.x, P.inputDir.z);
        P.pos.x += P.vel.x * dt; P.pos.z += P.vel.z * dt;
      }
      break;
    }
    case 'roll': {
      const p = clamp(P.stateT / ROLL_DUR, 0, 1);
      const sp = 16.5 * (1 - p * 0.74);
      P.vel.copy(P.rollDir).multiplyScalar(sp);
      P.pos.x += P.vel.x * dt; P.pos.z += P.vel.z * dt;
      P.rollGhostT -= dt;
      if (P.rollGhostT <= 0) { P.rollGhostT = 0.055; spawnGhost(P.pos, P.yaw); }
      if (P.stateT >= ROLL_DUR) { P.state = 'move'; P.stateT = 0; P.vel.multiplyScalar(0.35); }
      break;
    }
    case 'attack': {
      const dur = attackDurOf(P.attackStep);
      const lp = 1 - clamp(P.stateT / dur, 0, 1);
      P.pos.x += P.lunge.x * 5.4 * lp * lp * dt; P.pos.z += P.lunge.z * 5.4 * lp * lp * dt;
      P.vel.copy(P.lunge).multiplyScalar(5.4 * lp * lp);
      if (!P.attackHitDone && P.stateT >= ATTACK_HIT[P.attackStep]) { P.attackHitDone = true; doMeleeHit(P.attackStep); }
      if (P.stateT >= dur) {
        /* v12: 입력 버퍼링 없음 — 공격이 끝나면 후딜·쿨다운을 두고, 그 전에는 다음 입력을 받지 않는다 */
        P.state = 'move'; P.stateT = 0; P.attackCd = attackRecoverOf(); P.comboReset = 0.42; P.vel.set(0, 0, 0);
      }
      break;
    }
    case 'airattack': {
      const adur = airDurOf();
      const lp = 1 - clamp(P.stateT / adur, 0, 1);
      P.pos.x += P.lunge.x * AIR_LUNGE * lp * lp * dt; P.pos.z += P.lunge.z * AIR_LUNGE * lp * lp * dt;
      P.vel.copy(P.lunge).multiplyScalar(AIR_LUNGE * lp * lp);
      if (!P.attackHitDone && P.stateT >= AIR_HIT) { P.attackHitDone = true; doAirHit(); }
      if (P.stateT >= adur) { P.state = 'move'; P.stateT = 0; P.attackCd = attackRecoverOf() * 0.8; P.vel.multiplyScalar(0.5); }
      break;
    }
    case 'cast': {
      P.vel.set(0, 0, 0);
      const isWave = P.castKind === 'wave', isStar = P.castKind === 'star';
      if (!P.castDone && P.stateT >= (isWave ? 0.1 : isStar ? 0.2 : 0.14)) { P.castDone = true; if (isWave) fireBladeWave(); else if (isStar) fireStarfall(); else fireWave(); }
      if (P.stateT >= (isWave ? 0.34 : isStar ? 0.44 : 0.38)) { P.state = 'move'; P.stateT = 0; P.castKind = null; }
      break;
    }
    case 'dash': {
      const pp = clamp(P.stateT / DASH_DUR, 0, 1);
      const sp2 = DASH_SPEED * (1 - pp * 0.5);
      P.vel.copy(P.dashDir).multiplyScalar(sp2);
      P.pos.x += P.vel.x * dt; P.pos.z += P.vel.z * dt;
      P.dashTrailT -= dt;
      if (P.dashTrailT <= 0) { P.dashTrailT = 0.035; spawnGhost(P.pos, P.yaw, 0x8fe8ff); }
      if (P.stateT >= DASH_DUR) { P.state = 'move'; P.stateT = 0; P.vel.multiplyScalar(0.35); }
      break;
    }
    case 'hurt': {
      P.pos.x += P.hurtKb.x * dt; P.pos.z += P.hurtKb.z * dt;
      P.hurtKb.multiplyScalar(Math.exp(-dt * 9));
      P.vel.copy(P.hurtKb);
      if (P.guardBrokenT > 0) P.guardBrokenT -= dt;
      if (P.stateT >= (P.guardBrokenT > 0 ? 0.62 : 0.24)) { P.state = 'move'; P.stateT = 0; P.guardBrokenT = 0; }
      break;
    }
    case 'guard': {
      const speed = 2.35;
      P.vel.copy(P.inputDir).multiplyScalar(speed);
      if (P.inputDir.lengthSq() > 0.01) P.targetYaw = Math.atan2(P.inputDir.x, P.inputDir.z);
      P.pos.x += P.vel.x * dt; P.pos.z += P.vel.z * dt;
      P.staminaDelay = Math.max(P.staminaDelay, 0.2);
      P.stamina = Math.max(0, P.stamina - 3.2 * SK.guardCostMult * dt);
      if (P.stamina <= 0) { guardBreak(); break; }
      if (P.guardReleaseAt && state.realTime >= P.guardReleaseAt) { P.guardReleaseAt = 0; P.state = 'move'; P.stateT = 0; }
      break;
    }
    case 'heal': {
      P.vel.set(0, 0, 0);
      if (!P.healDone && P.stateT >= 0.2) {
        P.healDone = true;
        const gained = healPlayer(SK.healAmt, {});
        stats.heals = (stats.heals || 0) + 1;
        popup('+' + (gained || SK.healAmt) + ' HP', P.pos.clone().add(new THREE.Vector3(0, 2.15, 0)), 'heal');
        flashHeal(); sfx('heal');
        state.camZoom = Math.min(0.2, state.camZoom + 0.04);
      }
      if (P.stateT >= HEAL_CAST) { P.state = 'move'; P.stateT = 0; P.healCd = SK.healCd; }
      break;
    }
    case 'riposte': {
      if (P.stateT <= RIPOSTE_DASH_T) {
        const tgt = P.riposteTarget;
        if (tgt && tgt.alive) {
          const dx = tgt.pos.x - P.pos.x, dz = tgt.pos.z - P.pos.z, d = Math.hypot(dx, dz) || 1;
          P.riposteDir.set(dx / d, 0, dz / d);
          const stop = tgt.radius + 1.35;
          const stepLen = Math.min(RIPOSTE_DASH_SPEED * dt, Math.max(0, d - stop));
          P.pos.x += P.riposteDir.x * stepLen; P.pos.z += P.riposteDir.z * stepLen;
          P.targetYaw = Math.atan2(P.riposteDir.x, P.riposteDir.z);
        } else {
          P.pos.x += P.riposteDir.x * RIPOSTE_DASH_SPEED * dt; P.pos.z += P.riposteDir.z * RIPOSTE_DASH_SPEED * dt;
        }
        P.vel.copy(P.riposteDir).multiplyScalar(RIPOSTE_DASH_SPEED);
        P.riposteGhostT -= dt;
        if (P.riposteGhostT <= 0) { P.riposteGhostT = 0.022; spawnGhost(P.pos, P.yaw, 0xffd27a); }
      } else {
        P.vel.set(0, 0, 0);
        if (!P.riposteHitDone) { P.riposteHitDone = true; doRiposteHit(); }
        if (P.stateT >= RIPOSTE_END_T) { P.state = 'move'; P.stateT = 0; P.comboReset = 0.42; P.comboStep = -1; }
      }
      break;
    }
    case 'whirl': {
      P.vel.copy(P.inputDir).multiplyScalar(1.2);
      P.pos.x += P.vel.x * dt; P.pos.z += P.vel.z * dt;
      if (!P.whirlHit1 && P.stateT >= 0.12) { P.whirlHit1 = true; doWhirlHit(1); }
      if (!P.whirlHit2 && P.stateT >= 0.34) { P.whirlHit2 = true; doWhirlHit(2); }
      if (P.stateT >= 0.58) { P.state = 'move'; P.stateT = 0; P.vel.set(0, 0, 0); }
      break;
    }
    case 'slam': {
      if (!P.slamDiving) {
        P.vel.copy(P.inputDir).multiplyScalar(3.4);
        P.pos.x += P.vel.x * dt; P.pos.z += P.vel.z * dt;
        P.vy -= 20 * dt;
        if (P.stateT > 0.26 || P.vy <= 0.4) { P.slamDiving = true; P.vy = -8; }
      } else {
        P.vel.copy(P.inputDir).multiplyScalar(5.2);
        P.pos.x += P.vel.x * dt; P.pos.z += P.vel.z * dt;
        P.vy = Math.max(P.vy - 130 * dt, -46);
        if (Math.random() < 0.8) spawnP(P.pos.x + rand(-0.3, 0.3), P.pos.y + 1.0, P.pos.z + rand(-0.3, 0.3), rand(-0.6, 0.6), rand(1, 3), rand(-0.6, 0.6), 0.3, rand(1.0, 1.8), Math.random() < 0.5 ? 0xffe27a : 0x9ff2ff, 0, 1, 0.9);
      }
      break;
    }
    case 'dead': { P.vel.set(0, 0, 0); break; }
  }
  sweptColliders(P.pos, P.radius, _prevPX, _prevPZ);
  resolveEntityCollisions(P.pos, P.radius);
  clampWorld(P.pos, WORLD.walkR);
  resolveSealBlock(P.pos);
  resolveColliders(P.pos, P.radius);
  updatePlayerVertical(dt);
  /* v13: the vertical pass can change pos.y (landing / updraft), which can newly switch a height-gated collider on.
     Re-check so landing can never leave the hero inside a wall or a rim guard. */
  if (colliderPenetration(P.pos, P.radius) > COLL_EPS) { _collFromX = _prevPX; _collFromZ = _prevPZ; resolveColliders(P.pos, P.radius); clampWorld(P.pos, WORLD.walkR); }
  updateExploreHints();
  updateSeals(dt);
  updateCrystals(dt);
  if (state.started && P.state !== 'dead' && P.grounded && inLava(P.pos.x, P.pos.z, P.pos.y)) {
    if (P.burnT <= 0) {
      P.burnT = 0.55;
      const burnD = progress.relics.kraken ? 1 : 2;
      P.hp = Math.max(0, P.hp - burnD); updateHearts(); flashHurt();
      popup('-' + burnD + ' 화상!', P.pos.clone().add(new THREE.Vector3(0, 2.15, 0)), 'hurt');
      state.camShake = Math.max(state.camShake, 0.3); sfx('burn');
      spawnBurst(new THREE.Vector3(P.pos.x, P.pos.y + 0.8, P.pos.z), 0xff7a2a, 10, 4, { grav: -2, size: 1.2 });
      if (P.hp <= 0) die();
    }
  }
  P.yaw += shortestAngle(P.targetYaw - P.yaw) * Math.min(1, dt * 16);
  updateInteractions();
  /* v14: 현재 밟고 있는 v14 발판(승차 동기화 · 체크포인트 기록용) */
  P.v14Ride = (P.grounded && P.state !== 'dead') ? v14PlatUnder(P.pos.x, P.pos.z, P.pos.y) : null;
}

function updateHeroVisual(dt) {
  const H = hero, t = state.realTime;
  heroRoot.position.copy(P.pos);
  heroRoot.rotation.y = P.yaw;
  let legSwing = 0, bob = 0, armLx = -0.28, armRx = -0.5, capeX = 0.26 + Math.sin(t * 2.2) * 0.05, bodyRotX = 0, swingTarget = 0, headY = Math.sin(t * 1.4) * 0.08, spinX = 0, swordRx = 0, swordRz = 0;
  if (P.state === 'move') {
    const sp = Math.hypot(P.vel.x, P.vel.z);
    if (sp > 0.6) {
      const w = t * 11.5;
      legSwing = Math.sin(w) * 0.85; bob = Math.abs(Math.sin(w)) * 0.065;
      armLx = -0.3 + Math.sin(w) * 0.45; armRx = -0.5 + Math.sin(w) * 0.22;
      capeX = 0.55 + Math.sin(t * 10) * 0.08; headY = 0;
    } else { bob = Math.sin(t * 2.2) * 0.02; }
  } else if (P.state === 'roll') {
    const p = clamp(P.stateT / ROLL_DUR, 0, 1);
    spinX = -p * TAU;
    bob = Math.sin(p * Math.PI) * 0.28;
    armLx = -1.2; armRx = -1.35; capeX = 1.0;
  } else if (P.state === 'attack') {
    const step = P.attackStep, dur = attackDurOf(step);
    const p = clamp(P.stateT / dur, 0, 1);
    swingTarget = sweepAngle(step, Math.min(1, p / 0.72));
    armRx = -1.45; armLx = -0.55; capeX = 0.55; bodyRotX = 0.1;
  } else if (P.state === 'airattack') {
    const p = clamp(P.stateT / airDurOf(), 0, 1);
    swingTarget = lerp(-2.0, 2.1, easeOutCubic(Math.min(1, p / 0.7)));
    armRx = -1.62; armLx = -0.75; capeX = 0.95; bodyRotX = 0.34 - p * 0.2; legSwing = 0.55; bob = Math.sin(p * Math.PI) * 0.06;
  } else if (P.state === 'cast') {
    const p = clamp(P.stateT / 0.38, 0, 1);
    armRx = -2.6 - Math.sin(p * Math.PI) * 0.15; armLx = -0.8; capeX = 0.55;
    bob = Math.sin(p * Math.PI) * 0.1;
  } else if (P.state === 'guard') {
    /* v11: 검으로 막기 — 오른손의 검을 몸 앞 대각선으로 세워 칼날로 적 공격을 받아낸다 */
    const since = state.realTime - P.guardStart;
    const gwin0 = (since <= parryWindowNow(P.pos.x, P.pos.z) && !P.parryUsed);
    const brace = gwin0 ? 1 : 0.72;
    armRx = -1.22 - 0.06 * brace; swingTarget = -0.5; armLx = -1.05 - 0.14 * brace; capeX = 0.5; bodyRotX = 0.08 * brace;
    swordRx = -(1.30 + 0.06 * brace); swordRz = -(0.22 + 0.04 * brace);
    bob = Math.sin(t * 3.2) * 0.012; headY = 0;
  } else if (P.state === 'heal') {
    const p = clamp(P.stateT / HEAL_CAST, 0, 1);
    armRx = -2.55 - Math.sin(p * Math.PI) * 0.2; armLx = -2.1; capeX = 0.5; bodyRotX = -0.06;
    bob = Math.sin(p * Math.PI) * 0.12 + Math.sin(t * 14) * 0.008;
  } else if (P.state === 'riposte') {
    if (P.stateT <= RIPOSTE_DASH_T) {
      bodyRotX = 0.52; armRx = -1.68; armLx = -0.78; swingTarget = 0.18; capeX = 1.05; bob = 0.05; legSwing = 0.78;
    } else {
      const q = clamp((P.stateT - RIPOSTE_DASH_T) / 0.26, 0, 1);
      swingTarget = lerp(-1.95, 1.95, easeOutCubic(q));
      armRx = -1.52; armLx = -0.62; bodyRotX = 0.42 - q * 0.26; capeX = 0.88; bob = Math.sin(q * Math.PI) * 0.09; legSwing = 0.62;
    }
  } else if (P.state === 'hurt') {
    bodyRotX = -0.3; armRx = -0.9; armLx = -0.9; capeX = 0.75;
  } else if (P.state === 'whirl') {
    armRx = -1.55; armLx = -0.4; swingTarget = P.stateT * 34; capeX = 1.15; bodyRotX = 0.12; legSwing = 0.0;
    bob = 0.05 + Math.sin(P.stateT * 40) * 0.02;
  } else if (P.state === 'slam') {
    if (!P.slamDiving) { armRx = -3.0; armLx = -2.5; bodyRotX = -0.24; legSwing = 0.25; bob = 0.04; }
    else { armRx = -1.25; armLx = -0.95; bodyRotX = 0.55; swingTarget = 0.2; legSwing = 0.5; }
    capeX = 1.15;
  } else if (P.state === 'dead') {
    bodyRotX = -1.35; bob = 0.12;
  }
  if (P.state === 'move' && !P.grounded) {
    if (P.gliding) { armLx = -2.65; armRx = -2.65; capeX = 1.15; bodyRotX = 0.42; legSwing = 0.32 + Math.sin(t * 7) * 0.06; bob = 0.02; }
    else { legSwing = 0.42; armRx = -0.95; armLx = -0.95; capeX = 0.95; bodyRotX = 0.08; }
  }
  H.glider.visible = !!P.gliding;
  if (P.gliding) { H.glider.rotation.z = Math.sin(t * 5.5) * 0.08; H.glider.rotation.x = 0.14; H.glider.position.y = 2.42 + Math.sin(t * 4.2) * 0.04; }
  H.spin.rotation.x = spinX;
  H.spin.rotation.y = P.state === 'whirl' ? P.stateT * 26 : 0;
  H.body.rotation.x += (bodyRotX - H.body.rotation.x) * Math.min(1, dt * 18);
  H.armR.rotation.x += (armRx - H.armR.rotation.x) * Math.min(1, dt * (P.state === 'attack' || P.state === 'airattack' || P.state === 'roll' || P.state === 'riposte' ? 36 : 16));
  H.armL.rotation.x += (armLx - H.armL.rotation.x) * Math.min(1, dt * 16);
  H.swingR.rotation.y += (swingTarget - H.swingR.rotation.y) * Math.min(1, dt * (P.state === 'attack' || P.state === 'airattack' || P.state === 'riposte' ? 38 : 14));
  H.swordGroup.rotation.x += (swordRx - H.swordGroup.rotation.x) * Math.min(1, dt * (P.state === 'guard' ? 24 : 14));
  H.swordGroup.rotation.z += (swordRz - H.swordGroup.rotation.z) * Math.min(1, dt * (P.state === 'guard' ? 24 : 14));
  const legTarget = P.state === 'roll' ? 0.8 : legSwing;
  H.legL.rotation.x += (legTarget - H.legL.rotation.x) * Math.min(1, dt * 20);
  H.legR.rotation.x += ((P.state === 'roll' ? 0.8 : -legSwing) - H.legR.rotation.x) * Math.min(1, dt * 20);
  H.capePivot.rotation.x = capeX + Math.sin(t * 5.2) * 0.04;
  H.capePivot.rotation.z = Math.sin(t * 3.1) * 0.06;
  if (H.scarf) { const spd = Math.hypot(P.vel.x, P.vel.z); H.scarf.rotation.x = 0.5 + Math.min(0.9, spd * 0.09) + Math.sin(t * 6.5) * 0.14; H.scarf.rotation.z = Math.sin(t * 4.1) * 0.22; }
  if (H.charm) H.charm.rotation.y = t * 2.4;
  H.body.position.y = -0.85 + bob;
  H.head.rotation.y = headY;
  // v11: 방패 제거 — 순간 방어 창(inWindow)은 검날의 금빛 섬광으로 표시한다
  const inWindow = P.state === 'guard' && (state.realTime - P.guardStart) <= parryWindowNow(P.pos.x, P.pos.z) && !P.parryUsed;
  for (let i = 0; i < 3; i++) {
    const s = slashMeshes[i];
    if (s.visible) {
      s.userData.t += dt;
      const p = s.userData.t / s.userData.dur;
      if (p >= 1) s.visible = false;
      else {
        s.rotation.y = sweepAngle(i, Math.min(1, p / 0.72));
        s.material.opacity = Math.pow(1 - p, 1.2) * (s.userData.op !== undefined ? s.userData.op : 0.95);
        const sc = s.userData.sc * (0.9 + p * 0.24); s.scale.set(sc, 1, sc);
      }
    }
    const c = slashCores[i];
    if (c.visible) {
      c.userData.t += dt;
      const p = c.userData.t / c.userData.dur;
      if (p >= 1) c.visible = false;
      else {
        c.rotation.y = sweepAngle(i, Math.min(1, p / 0.66));
        c.material.opacity = (1 - p) * (1 - p) * (c.userData.op !== undefined ? c.userData.op : 1.0);
        const sc = c.userData.sc * (0.9 + p * 0.28); c.scale.set(sc, 1, sc);
      }
    }
  }
  [airSlash.main, airSlash.core].forEach(function (as, ai) {
    if (!as.visible) return;
    as.userData.t += dt;
    const p = as.userData.t / as.userData.dur;
    if (p >= 1) { as.visible = false; return; }
    as.rotation.z = -2.1 + p * 2.4;
    as.material.opacity = Math.pow(1 - p, 1.15) * (as.userData.op !== undefined ? as.userData.op : 0.95);
    const sc = (as.userData.sc || 1) * (0.86 + p * 0.32); as.scale.set(sc, 1, sc);
  });
  if (P.state === 'cast' || P.state === 'attack' || P.state === 'airattack' || P.state === 'whirl' || P.state === 'slam') { H.swordGlow.material.opacity = P.state === 'airattack' ? 0.9 : 0.75; H.swordGlow.scale.setScalar(P.state === 'airattack' ? 1.85 : 1.6); H.swordGlow.material.color.setHex(P.state === 'whirl' || P.state === 'slam' ? 0x8fe8ff : 0x9fe9ff); }
  else if (P.state === 'riposte') { H.swordGlow.material.opacity = 0.95; H.swordGlow.scale.setScalar(2.0); H.swordGlow.material.color.setHex(0xffb04a); }
  else if (P.state === 'heal') { H.swordGlow.material.opacity = 0.55; H.swordGlow.scale.setScalar(1.3); H.swordGlow.material.color.setHex(0x8bf5a8); }
  else if (P.state === 'guard') { const gwin = inWindow || P.parryFlash > 0; const gcool = state.realTime < P.guardReadyAt; H.swordGlow.material.opacity = P.parryFlash > 0 ? 1.0 : (gwin ? 0.9 : (gcool ? 0.28 : 0.5)); H.swordGlow.scale.setScalar(P.parryFlash > 0 ? 2.1 : (gwin ? 1.7 : 1.35)); H.swordGlow.material.color.setHex(gwin ? 0xffe27a : (gcool ? 0x6f8aa8 : 0x9fd8ff)); }
  else { H.swordGlow.material.opacity = 0.26; H.swordGlow.scale.setScalar(0.9); H.swordGlow.material.color.setHex(0x9fe9ff); }
  // heal aura
  const auraTarget = P.state === 'heal' ? (0.62 + Math.sin(t * 16) * 0.18) : 0;
  H.healAura.material.opacity += (auraTarget - H.healAura.material.opacity) * Math.min(1, dt * 18);
  H.healAura.scale.setScalar(P.state === 'heal' ? (3.4 + Math.sin(t * 12) * 0.35) : 1);
  // riposte fx: dash streak -> crimson-gold slash arc
  if (riposteFx.active) {
    riposteFx.t += dt;
    const tt = riposteFx.t;
    const arc = riposteFx.arc, core = riposteFx.core, streak = riposteFx.streak, streakCore = riposteFx.streakCore;
    if (tt <= RIPOSTE_DASH_T) {
      const dp = clamp(tt / RIPOSTE_DASH_T, 0, 1);
      streak.visible = true; streakCore.visible = true;
      streak.material.opacity = 0.85 * (1 - dp * 0.3);
      streakCore.material.opacity = 0.95 * (1 - dp * 0.2);
      streak.scale.set(1 + dp * 0.5, 1, 0.45 + dp * 0.85);
      streakCore.scale.set(1 + dp * 0.5, 1, 0.45 + dp * 0.85);
    } else {
      streak.visible = false; streakCore.visible = false;
      const q = clamp((tt - RIPOSTE_DASH_T) / 0.28, 0, 1);
      const ang = lerp(-1.9, 1.9, easeOutCubic(q));
      arc.visible = true; core.visible = true;
      arc.rotation.y = ang; core.rotation.y = ang;
      const sc = 0.9 + q * 0.24;
      arc.scale.set(sc, 1, sc); core.scale.set(sc, 1, sc);
      arc.material.opacity = Math.pow(1 - q, 1.1) * 0.98;
      core.material.opacity = Math.pow(1 - q, 1.5);
      if (q >= 1) { arc.visible = false; core.visible = false; riposteFx.active = false; }
    }
  }
  if (P.invuln > 0 && P.state !== 'roll' && P.state !== 'dead') H.body.visible = Math.floor(P.invuln * 22) % 2 === 0;
  else H.body.visible = true;
}

/* ------------------------------ camera ------------------------------ */
const camLook = new THREE.Vector3(START.x, 1.2, START.z);
const _camV = new THREE.Vector3();
function updateCamera(rawDt) {
  const t = state.realTime;
  if (!state.started) {
    const a = t * 0.1 + 0.9;
    const tx = P.pos.x + Math.sin(a) * 21, tz = P.pos.z + Math.cos(a) * 21;
    _camV.set(tx, 12.5 + Math.sin(t * 0.23) * 1.2, tz);
    camera.position.lerp(_camV, 1 - Math.exp(-rawDt * 1.5));
    _camV.set(P.pos.x, P.pos.y + 1.5, P.pos.z);
    camLook.lerp(_camV, 1 - Math.exp(-rawDt * 3));
    camera.lookAt(camLook);
  } else {
    _camV.set(P.pos.x + P.vel.x * 0.16, P.pos.y + 1.15, P.pos.z + P.vel.z * 0.16);
    camLook.lerp(_camV, 1 - Math.exp(-rawDt * 5.5));
    /* v14: 카메라 수평 회전(요) + 구조물 가림 자동 당김(occlusion) */
    camState.cur += shortestAngle(camState.target - camState.cur) * Math.min(1, rawDt * 9);
    updateCamBasis();
    const zoomF = 1 - clamp(state.camZoom, 0, 0.3);
    _camV.copy(camLook).addScaledVector(camOffRot, zoomF);
    const occT = camOccFactor(camLook, _camV);
    const targetOcc = occT < 0.985 ? Math.max(0.02, occT * 0.80) : 1;
    camState.occ += (targetOcc - camState.occ) * Math.min(1, rawDt * (targetOcc < camState.occ ? 13 : 4));
    if (camState.occ < 0.999) _camV.copy(camLook).addScaledVector(camOffRot, zoomF * camState.occ);
    camera.position.lerp(_camV, 1 - Math.exp(-rawDt * 4.2));
    const s = state.camShake;
    if (s > 0.002) {
      camera.position.x += (Math.random() - 0.5) * s * 0.9;
      camera.position.y += (Math.random() - 0.5) * s * 0.9;
      camera.position.z += (Math.random() - 0.5) * s * 0.9;
    }
    camera.position.x += state.camKickX; camera.position.z += state.camKickZ;
    camera.lookAt(camLook);
  }
  state.camShake = Math.max(0, state.camShake - rawDt * (1.8 + state.camShake * 3.5));
  state.camKickX *= Math.exp(-rawDt * 17); state.camKickZ *= Math.exp(-rawDt * 17);
  state.camZoom = Math.max(0, state.camZoom - rawDt * (0.7 + state.camZoom * 9));
}



/* ============================================================================
   v14: 카메라 수평 회전(요) + 구조물 가림 자동 당김(occlusion)
   - I / [ : 왼쪽 45° 회전, O / ] : 오른쪽 45° 회전, P : 기본 시점 리셋, HUD 📷 버튼 : 45°씩 순환
   - 회전해도 이동 방향은 카메라 기준(camForward / camRight)으로 자동 정렬된다
   - 플레이어와 카메라 사이에 큰 구조물이 들어오면 카메라를 그 앞으로 부드럽게 당긴다
   ============================================================================ */
const CAM_AZ_STEP = Math.PI / 4;
const CAM_F0 = new THREE.Vector3(8, 0, -20).normalize();
const CAM_R0 = new THREE.Vector3(20, 0, 8).normalize();
const camState = { target: 0, cur: 0, occ: 1 };
const camOffRot = new THREE.Vector3().copy(CAM_OFF);
function updateCamBasis() {
  const a = camState.cur, ca = Math.cos(a), sa = Math.sin(a);
  camOffRot.set(CAM_OFF.x * ca + CAM_OFF.z * sa, CAM_OFF.y, -CAM_OFF.x * sa + CAM_OFF.z * ca);
  camForward.set(CAM_F0.x * ca + CAM_F0.z * sa, 0, -CAM_F0.x * sa + CAM_F0.z * ca);
  camRight.set(CAM_R0.x * ca + CAM_R0.z * sa, 0, -CAM_R0.x * sa + CAM_R0.z * ca);
}
function camDegNow() { let d = Math.round(camState.target * 180 / Math.PI); if (d > 180) d -= 360; if (d <= -180) d += 360; return d; }
function rotateCamera(dir) {
  let t = camState.target + dir * CAM_AZ_STEP;
  while (t > Math.PI) t -= Math.PI * 2; while (t <= -Math.PI) t += Math.PI * 2;
  camState.target = t;
  const d = camDegNow();
  const b = document.getElementById('camBtn');
  if (b) { b.title = '카메라 회전 — 현재 ' + (d === 0 ? '기본' : d + '°') + ' (I · O 회전 / P 초기화 / 📷 버튼)'; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }
  if (state.started) { sfx('open'); showExploreHint('📷 카메라 시점 ' + (d === 0 ? '기본' : (d > 0 ? '+' : '') + d + '°') + ' — I·O 회전 · P 초기화', 1.3); }
}
function resetCamera() {
  camState.target = 0;
  const b = document.getElementById('camBtn'); if (b) b.title = '카메라 회전 — 현재 기본 (I · O 회전 / P 초기화 / 📷 버튼)';
  if (state.started) { sfx('open'); showExploreHint('📷 카메라 기본 시점', 1.1); }
}
/* 세그먼트 from→to 가 큰 구조물 콜라이더에 처음 가려지는 지점 t(0..1). 가려지지 않으면 1 */
function camOccFactor(from, to) {
  const ax = from.x, ay = from.y, az = from.z, bx = to.x, by = to.y, bz = to.z;
  const dx = bx - ax, dz = bz - az;
  let best = 1;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i]; if (c.off) continue;
    if (c.box) { if (c.hw < 1.1 && c.hd < 1.1) continue; } else { if (c.r < 0.9) continue; }
    const rr0 = c.box ? Math.hypot(c.hw, c.hd) : c.r;
    const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5, half = Math.hypot(dx, dz) * 0.5 + rr0 + 0.2;
    if (Math.abs(mx - c.x) > half || Math.abs(mz - c.z) > half) continue;
    let yLo = c.yMin, yHi = c.yMax;
    if (yLo === undefined || yHi === undefined) {
      const gy = floorY(c.x, c.z);
      if (yLo === undefined) yLo = gy - 1.0;
      if (yHi === undefined) yHi = c.box ? gy + (Math.min(c.hw, c.hd) < 0.4 ? 1.5 : 6.5) : gy + Math.max(2.0, c.r * 1.6);
    }
    let tHit = -1;
    if (!c.box) {
      const fx = ax - c.x, fz = az - c.z, rr = c.r + 0.12;
      const a2 = dx * dx + dz * dz;
      if (a2 < 1e-6) continue;
      const b2 = 2 * (fx * dx + fz * dz), c2 = fx * fx + fz * fz - rr * rr;
      if (c2 <= 0) continue;                       /* 시작점이 이미 콜라이더 안이면 무시 */
      const disc = b2 * b2 - 4 * a2 * c2;
      if (disc < 0) continue;
      const t = (-b2 - Math.sqrt(disc)) / (2 * a2);
      if (t < 0.02 || t > 1) continue;
      tHit = t;
    } else {
      const cs = c.cs, sn = c.sn;
      const lax = (ax - c.x) * cs - (az - c.z) * sn, laz = (ax - c.x) * sn + (az - c.z) * cs;
      const ldx = dx * cs - dz * sn, ldz = dx * sn + dz * cs;
      const hw = c.hw + 0.12, hd = c.hd + 0.12;
      let tmin = 0, tmax = 1;
      if (Math.abs(ldx) < 1e-6) { if (Math.abs(lax) > hw) continue; }
      else { let t1 = (-hw - lax) / ldx, t2 = (hw - lax) / ldx; if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; } tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2); if (tmin > tmax) continue; }
      if (Math.abs(ldz) < 1e-6) { if (Math.abs(laz) > hd) continue; }
      else { let t1 = (-hd - laz) / ldz, t2 = (hd - laz) / ldz; if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; } tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2); if (tmin > tmax) continue; }
      if (tmin < 0.02 || tmin > 1) continue;
      tHit = tmin;
    }
    if (tHit >= best) continue;
    const yAt = ay + (by - ay) * tHit;
    if (yAt < yLo || yAt > yHi) continue;
    best = tHit;
  }
  return best;
}
updateCamBasis();

/* ============================================================================
   v14: 던전 진입로 점프맵 · 랜드마크 · 시각 볼거리 · 사이드 컨텐츠
   ============================================================================ */
function v14PlatUnder(x, z, y) {
  for (let i = 0; i < V14_PLATS.length; i++) {
    const p = V14_PLATS[i];
    if (!p.active) continue;
    if (Math.abs(p.y - y) > 0.35) continue;
    const dx = x - p.x, dz = z - p.z;
    if (dx * dx + dz * dz <= (p.r + 0.04) * (p.r + 0.04)) return p;
  }
  return null;
}
function v14JumpReach(dy) {           /* 기본 점프(vy 10.6 · g 24 · 이동 7.3)로 높이 dy 에 닿는 수평 거리(하강 교차) */
  const disc = 10.6 * 10.6 - 48 * dy;
  if (disc < 0) return -1;
  return 7.3 * (10.6 + Math.sqrt(disc)) / 24;
}
function v14EnsurePr() {
  if (!progress.v14) progress.v14 = { chests: {}, vistas: {}, challenges: {}, puzzles: {}, bonfires: {}, lore: {}, broken: {} };
  const pr = progress.v14;
  if (!pr.chests) pr.chests = {}; if (!pr.vistas) pr.vistas = {}; if (!pr.challenges) pr.challenges = {};
  if (!pr.puzzles) pr.puzzles = {}; if (!pr.bonfires) pr.bonfires = {}; if (!pr.lore) pr.lore = {}; if (!pr.broken) pr.broken = {};
  return pr;
}
function v14Counts() {
  const pr = v14EnsurePr();
  const c = { chests: 0, vistas: 0, challenges: 0, puzzles: 0, bonfires: 0 };
  let total = 0, max = 0;
  const groups = [['chests', V14.chests], ['vistas', V14.vistas], ['challenges', V14.challenges], ['puzzles', V14.puzzles], ['bonfires', V14.bonfires]];
  for (let g = 0; g < groups.length; g++) {
    const key = groups[g][0], arr = groups[g][1];
    for (let i = 0; i < arr.length; i++) { if (pr[key][arr[i].id]) c[key]++; }
    max += arr.length; total += c[key];
  }
  c.total = total; c.max = max;
  return c;
}
function v14SummaryHtml() {
  const c = v14Counts();
  return '<span>🎁 상자 <b>' + c.chests + '/' + V14.chests.length + '</b></span><span>🔥 모닥불 <b>' + c.bonfires + '/' + V14.bonfires.length + '</b></span><span>⚡ 도전 <b>' + c.challenges + '/' + V14.challenges.length + '</b></span><span>🌄 전망대 <b>' + c.vistas + '/' + V14.vistas.length + '</b></span><span>🧩 퍼즐 <b>' + c.puzzles + '/' + V14.puzzles.length + '</b></span>';
}
function v14FallRespawn(zone) {
  const s = zone.lastSafe || zone.startSafe || { x: P.safeX, y: floorY(P.safeX, P.safeZ), z: P.safeZ };
  P.pos.set(s.x, s.y + 0.05, s.z); P.vel.set(0, 0, 0); P.vy = 0; P.grounded = true; P.gliding = false; P.airTime = 0; P.usedDoubleJump = false; P.airHangT = 0;
  if (P.state !== 'dead') { P.state = 'move'; P.stateT = 0; }
  P.hurtKb.set(0, 0, 0); P.invuln = Math.max(P.invuln, 0.7);
  sfx('dodge');
  popup('💨 바람이 떠받쳐 주었다 — 체크포인트 복귀!', new THREE.Vector3(s.x, s.y + 2.2, s.z), 'dodge');
  spawnFxRing(new THREE.Vector3(s.x, s.y + 0.1, s.z), { color: 0x9fe8ff, r0: 0.4, r1: 2.8, dur: 0.4, yOff: 0.1, opacity: 0.8 });
  spawnBurst(new THREE.Vector3(s.x, s.y + 1.0, s.z), 0xcff4ff, 14, 4.6, { grav: 0.4, size: 1.2 });
  state.camShake = Math.max(state.camShake, 0.18);
  zone.respawnFlash = 0.5;
}
function v14Break(b) {
  if (!b.alive) return;
  b.alive = false; if (b.mesh) b.mesh.visible = false; if (b.col) b.col.off = true;
  const pos = new THREE.Vector3(b.x, b.y + 0.3, b.z);
  spawnBurst(pos, b.kind === 'pot' ? 0xd98c5f : 0x9fe8ff, 16, 4.8, { size: 1.15 });
  spawnBurst(pos, 0xfff0d8, 6, 2.6, { grav: -1, size: 1.5 });
  sfx('brake'); state.camShake = Math.max(state.camShake, 0.15);
  const pr = v14EnsurePr();
  if (!pr.broken[b.id]) { pr.broken[b.id] = true; saveProgressSoon(); grantCrystal(2, new THREE.Vector3(b.x, b.y + 1.0, b.z), b.kind === 'pot' ? '항아리' : '수정 군락'); }
  else spawnPickup(pos, Math.random() < 0.5 ? 'heart' : 'mana');
}
let v14AmbT = 0;
function updateV14(dt) {
  const t = state.realTime;
  const pr = v14EnsurePr();
  /* 1) 움직이는 발판: 위치 갱신 → 승차 캐리 */
  for (let i = 0; i < V14.movers.length; i++) {
    const p = V14.movers[i];
    if (!p.move) continue;
    const px = p.x, py = p.y, pz = p.z;
    if (!p.frozen) {
      const m = p.move;
      if (m.type === 'v') p.y = p.baseY + m.amp * Math.sin(t * m.spd + p.ph);
      else if (m.type === 'h') { const o = m.amp * Math.sin(t * m.spd + p.ph); p.x = p.baseX + p.zone.lx * o; p.z = p.baseZ + p.zone.lz * o; }
      else if (m.type === 'circle') { const a = t * m.spd + p.ph; p.x = p.baseX + Math.cos(a) * m.amp; p.z = p.baseZ + Math.sin(a) * m.amp; }
    }
    p.dx = p.x - px; p.dy = p.y - py; p.dz = p.z - pz;
    if (p.group) p.group.position.set(p.x, p.y, p.z);
    if (p.kind === 'gear' && p.group) p.group.rotation.y += dt * 1.5;
    if (state.started && P.grounded && P.v14Ride === p && P.state !== 'dead') {
      P.pos.x += p.dx; P.pos.z += p.dz; if (p.dy > 0) P.pos.y += p.dy;
      if (p.dx || p.dz) sweptColliders(P.pos, P.radius, P.pos.x - p.dx, P.pos.z - p.dz);
    }
  }
  /* 2) 탄성 버섯 갓 스쿼시 애니메이션 */
  for (let i = 0; i < V14_PLATS.length; i++) {
    const p = V14_PLATS[i];
    if (p.bounce && p.group) {
      const s = p.squash || 0;
      if (s > 0.002) { p.squash = s - dt * 4.5; p.group.scale.set(1 + s * 0.22, 1 - s * 0.42, 1 + s * 0.22); } else if (p.group.scale.y !== 1) p.group.scale.set(1, 1, 1);
    }
  }
  /* 3) 모닥불 — 휴식/회복 + 체크포인트 */
  for (let i = 0; i < V14.bonfires.length; i++) {
    const b = V14.bonfires[i];
    if (b.cd > 0) b.cd = Math.max(0, b.cd - dt);
    const tx = Math.abs(P.pos.x - b.x), tz = Math.abs(P.pos.z - b.z);
    if (tx < 46 && tz < 46) {
      const fl = 0.72 + 0.28 * Math.sin(t * 11 + i * 2.1) * Math.sin(t * 5.3 + i);
      if (b.glow) { b.glow.material.opacity = (b.cd > 0 ? 0.3 : 0.62) * fl; b.glow.scale.setScalar(b.cd > 0 ? 1.9 : 2.5 + fl * 0.4); }
      if (b.flame) b.flame.scale.set(0.9 + fl * 0.2, 0.85 + fl * 0.32, 0.9 + fl * 0.2);
      if (state.started && P.state !== 'dead' && b.cd <= 0 && Math.hypot(P.pos.x - b.x, P.pos.z - b.z) < 2.7 && Math.abs(P.pos.y - b.y) < 2.4) {
        if (!pr.bonfires[b.id]) { pr.bonfires[b.id] = true; saveProgressSoon(); }
        if (P.hp < P.maxHp) {
          const gained = healPlayer(10, {}); stats.bonfires = (stats.bonfires || 0) + 1;
          sfx('heal'); popup('🔥 모닥불 휴식 +' + gained + ' HP', P.pos.clone().add(new THREE.Vector3(0, 2.25, 0)), 'heal');
          spawnFxRing(new THREE.Vector3(b.x, b.y, b.z), { color: 0xffb85a, r0: 0.4, r1: 3.2, dur: 0.5, yOff: 0.12, opacity: 0.85 });
          spawnBurst(new THREE.Vector3(b.x, b.y + 0.8, b.z), 0xffc46a, 14, 4.2, { grav: -1.2, size: 1.3 });
        }
        b.cd = 25;
        if (b.zone) b.zone.lastSafe = { x: b.x + 1.4, y: b.y, z: b.z + 1.2 };
      }
      if (Math.random() < dt * (LITE ? 3 : 7)) spawnP(b.x + rand(-0.35, 0.35), b.y + 0.5, b.z + rand(-0.35, 0.35), rand(-0.2, 0.2), rand(1.2, 2.6), rand(-0.2, 0.2), rand(0.5, 0.9), rand(0.5, 1.0), Math.random() < 0.5 ? 0xffc46a : 0xff8a3c, -0.4, 0.4, 0.85);
    }
  }
  /* 4) 룬 압력판 퍼즐 → 지름길 다리 + 보물문 개방 */
  for (let pi = 0; pi < V14.puzzles.length; pi++) {
    const pz = V14.puzzles[pi];
    if (pz.solved) continue;
    let nearAny = false;
    for (let k = 0; k < pz.plates.length; k++) {
      const pl = pz.plates[k];
      if (Math.abs(P.pos.x - pl.x) < 24 && Math.abs(P.pos.z - pl.z) < 24) nearAny = true;
      if (!pl.on && state.started && P.grounded && Math.abs(P.pos.y - pl.y) < 0.7 && Math.hypot(P.pos.x - pl.x, P.pos.z - pl.z) < 1.55) {
        pl.on = true; if (pl.ringMat) pl.ringMat.opacity = 0.95; if (pl.glow) pl.glow.material.opacity = 0.8;
        sfx('sp'); spawnFxRing(new THREE.Vector3(pl.x, pl.y + 0.04, pl.z), { color: 0x9fe8ff, r0: 0.3, r1: 2.0, dur: 0.36, yOff: 0.05, opacity: 0.9 });
        spawnBurst(new THREE.Vector3(pl.x, pl.y + 0.4, pl.z), 0x9fe8ff, 10, 3.4, { grav: -1.2, size: 1.1 });
        const done = pz.plates.filter(function (q) { return q.on; }).length;
        showExploreHint('🧩 룬 압력판 ' + done + ' / ' + pz.plates.length + ' — ' + pz.name, 2.2);
      }
    }
    if (nearAny) for (let k = 0; k < pz.plates.length; k++) { const pl = pz.plates[k]; if (pl.ringMat && !pl.on) pl.ringMat.opacity = 0.35 + 0.2 * Math.sin(t * 3 + k * 1.7); }
    const all = pz.plates.length > 0 && pz.plates.every(function (q) { return q.on; });
    if (all) {
      pz.solved = true; pr.puzzles[pz.id] = true; saveProgressSoon();
      for (let k = 0; k < pz.bridge.length; k++) { const bp = pz.bridge[k]; bp.active = true; if (bp.group) bp.group.visible = true; }
      if (pz.barrier) { if (pz.barrier.col) pz.barrier.col.off = true; if (pz.barrier.group) pz.barrier.group.visible = false; }
      sfx('unlock'); state.camShake = Math.max(state.camShake, 0.3);
      if (pz.bridge.length) spawnFxRing(new THREE.Vector3(pz.bridge[0].x, pz.bridge[0].y + 0.1, pz.bridge[0].z), { color: 0xffe27a, r0: 0.4, r1: 5.2, dur: 0.6, yOff: 0.1, opacity: 0.9 });
      showBanner('🧩 룬 퍼즐 해결 — ' + pz.name + '!', '지름길 다리와 보물문이 열렸다', 2.9);
      if (pz.treasurePlat) spawnBurst(new THREE.Vector3(pz.treasurePlat.x, pz.treasurePlat.y + 1.2, pz.treasurePlat.z), 0xffe27a, 18, 5.0, { grav: -1.2, size: 1.3 });
    }
  }
  /* 5) 필드 미니 챌린지 — 제한 시간 내 룬 링 연속 통과 */
  for (let ci = 0; ci < V14.challenges.length; ci++) {
    const ch = V14.challenges[ci];
    if (ch.cd > 0) ch.cd = Math.max(0, ch.cd - dt);
    if (ch.state === 'done') { if (ch.ringGroup && ch.ringGroup.visible) ch.ringGroup.visible = false; continue; }
    const sdx = P.pos.x - ch.start.x, sdz = P.pos.z - ch.start.z;
    const near = Math.abs(sdx) < 30 && Math.abs(sdz) < 30;
    if (ch.state === 'idle') {
      if (near && state.started && P.state !== 'dead' && ch.cd <= 0 && Math.hypot(sdx, sdz) < ch.start.r && Math.abs(P.pos.y - ch.start.y) < 2.4) {
        ch.state = 'active'; ch.t = ch.timeLimit; ch.idx = 0;
        if (ch.ringGroup) ch.ringGroup.visible = true;
        for (let r = 0; r < ch.rings.length; r++) { ch.rings[r].mesh.visible = true; ch.rings[r].mesh.material.opacity = 0.9; }
        sfx('chargeup'); showBanner('⚡ 필드 도전 — ' + ch.name, ch.timeLimit + '초 안에 빛나는 룬 링 ' + ch.rings.length + '개를 연속 통과하라!', 2.6);
      }
    } else if (ch.state === 'active') {
      ch.t -= dt;
      const rg = ch.rings[ch.idx];
      if (rg) {
        rg.mesh.rotation.z = t * 1.6;
        const sc = 1 + 0.06 * Math.sin(t * 6);
        rg.mesh.scale.setScalar(sc);
        const ddx = P.pos.x - rg.x, ddz = P.pos.z - rg.z;
        if (Math.hypot(ddx, ddz) < 2.0 && Math.abs((P.pos.y + 1.0) - rg.y) < 2.4) {
          rg.mesh.visible = false; spawnFxRing(new THREE.Vector3(rg.x, rg.y, rg.z), { color: ch.color, r0: 0.3, r1: 2.6, dur: 0.3, yOff: 0, opacity: 0.9 });
          spawnBurst(new THREE.Vector3(rg.x, rg.y, rg.z), ch.color, 10, 4.0, { grav: 0, size: 1.15 });
          sfx('sp'); ch.idx++;
          if (ch.idx >= ch.rings.length) {
            ch.state = 'done'; pr.challenges[ch.id] = true; saveProgressSoon();
            grantCrystal(10, new THREE.Vector3(P.pos.x, P.pos.y + 1.4, P.pos.z), '필드 도전');
            journalUnlock('challenge_' + ch.id);
            showBanner('⚡ 도전 성공!', ch.name + ' — 바람의 결정 +10', 2.8);
            if (ch.ringGroup) ch.ringGroup.visible = false;
          }
        }
      }
      if (ch.state === 'active' && ch.t <= 0) {
        ch.state = 'idle'; ch.cd = 4; ch.idx = 0; if (ch.ringGroup) ch.ringGroup.visible = false;
        for (let r = 0; r < ch.rings.length; r++) ch.rings[r].mesh.visible = false;
        sfx('deny'); popup('⏱️ 시간 초과!', P.pos.clone().add(new THREE.Vector3(0, 2.3, 0)), 'hurt');
        showExploreHint('⚡ 시간 초과 — 시작 발판에 다시 서면 재도전할 수 있다', 2.2);
      }
    }
  }
  /* 6) 전망대 발견 */
  for (let vi = 0; vi < V14.vistas.length; vi++) {
    const v = V14.vistas[vi];
    if (v.found) continue;
    if (state.started && P.state !== 'dead' && Math.hypot(P.pos.x - v.x, P.pos.z - v.z) < v.r && Math.abs(P.pos.y - v.y) < 2.6) {
      v.found = true; pr.vistas[v.id] = true; saveProgressSoon();
      grantCrystal(3, new THREE.Vector3(v.x, v.y + 1.4, v.z), '전망대');
      journalUnlock('vista_' + v.id);
      sfx('unlock'); flashParry();
      spawnFxRing(new THREE.Vector3(v.x, v.y + 0.1, v.z), { color: 0xffe08a, r0: 0.4, r1: 4.2, dur: 0.55, yOff: 0.12, opacity: 0.9 });
      const vl = V14.vistaLore[v.id];
      showBanner('🌄 전망대 — ' + (vl ? vl.title : v.id), (vl ? vl.text.slice(0, 44) : '') + '… (탐험 일지 B)', 3.2);
    }
  }
  /* 7) 위험 지대 낙하 → 체크포인트 복귀 + 안전 발판 기록 */
  if (state.started && P.state !== 'dead') {
    for (let zi = 0; zi < V14.zones.length; zi++) {
      const z = V14.zones[zi];
      if (Math.abs(P.pos.x - z.ox) > 150 || Math.abs(P.pos.z - z.oz) > 150) { continue; }
      const rx = P.pos.x - z.ox, rz = P.pos.z - z.oz;
      const d = rx * z.ux + rz * z.uz, l = rx * z.lx + rz * z.lz;
      if (d > z.hazD0 && d < z.hazD1 && Math.abs(l - z.hazL0) < z.hazHW && P.pos.y < z.failY) {
        let hole = false;
        for (let h = 0; h < z.holes.length; h++) if (Math.hypot(P.pos.x - z.holes[h][0], P.pos.z - z.holes[h][1]) < 2.9) hole = true;
        if (!hole) v14FallRespawn(z);
      }
      if (P.grounded && z.respawnFlash > 0) z.respawnFlash -= dt;
    }
  }
  /* 8) 로드 직후 1회 상태 복원 */
  if (!V14.restored) {
    V14.restored = true;
    for (let i = 0; i < V14.chests.length; i++) { const c = V14.chests[i]; if (!c.opened && pr.chests[c.id]) { c.opened = true; if (c.lid) c.lid.rotation.x = -1.15; if (c.glow) c.glow.material.opacity = 0.08; if (c.col) c.col.off = true; } }
    for (let i = 0; i < V14.puzzles.length; i++) {
      const pz = V14.puzzles[i];
      if (pr.puzzles[pz.id]) { pz.solved = true; for (let k = 0; k < pz.bridge.length; k++) { pz.bridge[k].active = true; if (pz.bridge[k].group) pz.bridge[k].group.visible = true; } if (pz.barrier && pz.barrier.col) pz.barrier.col.off = true; if (pz.barrier && pz.barrier.group) pz.barrier.group.visible = false; }
    }
    for (let i = 0; i < V14.challenges.length; i++) { if (pr.challenges[V14.challenges[i].id]) { V14.challenges[i].state = 'done'; if (V14.challenges[i].ringGroup) V14.challenges[i].ringGroup.visible = false; } }
    for (let i = 0; i < V14.vistas.length; i++) { if (pr.vistas[V14.vistas[i].id]) V14.vistas[i].found = true; }
    for (let i = 0; i < V14.breakables.length; i++) { const b = V14.breakables[i]; if (pr.broken[b.id]) { b.alive = false; if (b.mesh) b.mesh.visible = false; if (b.col) b.col.off = true; } }
  }
  /* 9) 테마 앰비언트 파티클 (플레이어 주변 · 가까운 길) */
  v14AmbT -= dt;
  if (v14AmbT <= 0 && state.started && P.state !== 'dead') {
    v14AmbT = LITE ? 0.16 : 0.07;
    let nz = null, nd = 1e9;
    for (let zi = 0; zi < V14.zones.length; zi++) { const z = V14.zones[zi]; const dd = Math.hypot(P.pos.x - z.ax, P.pos.z - z.az); if (dd < z.ambR && dd < nd) { nd = dd; nz = z; } }
    if (nz) {
      const col = nz.ambCols[(Math.random() * nz.ambCols.length) | 0];
      const a = Math.random() * TAU, r = rand(2.5, 13);
      const x = P.pos.x + Math.cos(a) * r, z = P.pos.z + Math.sin(a) * r;
      const y = Math.max(P.pos.y, nz.hazY) + rand(-0.4, 5.5);
      const th = nz.theme;
      if (th === 'volcano') spawnP(x, y, z, rand(-0.4, 0.4), rand(1.2, 3.0), rand(-0.4, 0.4), rand(1.0, 2.2), rand(0.5, 1.0), col, -0.3, 0.4, 0.85);
      else if (th === 'frost') spawnP(x, y + 2, z, rand(-0.8, 0.8), rand(-2.2, -1.0), rand(-0.8, 0.8), rand(1.4, 2.6), rand(0.45, 0.95), col, 0.2, 0.2, 0.9);
      else if (th === 'desert') spawnP(x - 3, y - 1, z, rand(4.5, 7.0), rand(-0.2, 0.5), rand(-0.8, 0.8), rand(0.8, 1.4), rand(0.5, 1.1), col, 0, 0.1, 0.55);
      else if (th === 'coral') spawnP(x, y - 1.5, z, rand(-0.2, 0.2), rand(1.0, 2.4), rand(-0.2, 0.2), rand(1.2, 2.4), rand(0.5, 1.0), col, -0.1, 0.3, 0.8);
      else if (th === 'mushroom') spawnP(x, y, z, rand(-0.5, 0.5), rand(0.05, 0.5), rand(-0.5, 0.5), rand(2.0, 3.6), rand(0.5, 1.0), col, 0, 0.3, 0.8);
      else if (th === 'sky') spawnP(x, y, z, rand(-3.4, 3.4), rand(0.1, 0.9), rand(-1.2, 1.2), rand(0.9, 1.7), rand(0.5, 1.1), col, 0, 0.2, 0.6);
      else if (th === 'clock') spawnP(x, y, z, rand(-0.3, 0.3), rand(0.6, 1.8), rand(-0.3, 0.3), rand(1.0, 2.0), rand(0.5, 1.0), col, 0, 0.3, 0.8);
      else spawnP(x, y, z, rand(-0.4, 0.4), rand(0.3, 1.2), rand(-0.4, 0.4), rand(1.6, 3.0), rand(0.5, 1.0), col, 0, 0.25, 0.8);
    }
  }
}

(function buildV14() {
  const V = V14;
  const TAU2 = Math.PI * 2;
  /* ---------- 테마 ---------- */
  const TH = {
    ruins:    { top: 0xdcd4be, tex: 'stone', rim: 0xffe08a, side: 0x8a8068, glow: 0xbfe8ff, haz: 0x5a45c8, hazOp: 0.34, hazAdd: true, amb: [0xbfe8ff, 0xc9b0ff, 0xffe9a8] },
    frost:    { top: 0xd8ecfa, tex: 'ice', rim: 0x9fe0ff, side: 0x7f9ec0, glow: 0x8fe0ff, haz: 0xbfe6ff, hazOp: 0.5, hazAdd: true, amb: [0xffffff, 0xcfe8ff, 0xbfe6ff] },
    volcano:  { top: 0x493f50, tex: 'basalt', rim: 0xff8a3c, side: 0x241c28, glow: 0xff9a3c, haz: 0xff5a1e, hazOp: 0.92, hazAdd: false, amb: [0xffb04a, 0xff7a2a, 0x8a8080] },
    sky:      { top: 0xe6ecfb, tex: 'marble', rim: 0xffe08a, side: 0xaebede, glow: 0xffe08a, haz: 0xcfe8ff, hazOp: 0.5, hazAdd: true, amb: [0xffffff, 0xdff2ff, 0xffe9b0] },
    coral:    { top: 0x6fd8c8, tex: 'moss', rim: 0x3fe0d8, side: 0x2f7f88, glow: 0x6fffe0, haz: 0x1fa8c8, hazOp: 0.6, hazAdd: true, amb: [0xbffcf6, 0x8fffe0, 0xffffff] },
    desert:   { top: 0xf0d9a2, tex: 'sand', rim: 0xffc24a, side: 0xb98f52, glow: 0xffd27a, haz: 0xe0a83a, hazOp: 0.82, hazAdd: false, amb: [0xffe3a0, 0xfff0c8, 0xe8c070] },
    mushroom: { top: 0xb79bff, tex: 'bark', rim: 0x8fffe0, side: 0x4a3a7e, glow: 0xc59bff, haz: 0x6a4fc8, hazOp: 0.42, hazAdd: true, amb: [0xc59bff, 0x8fffe0, 0xfff0b0] },
    clock:    { top: 0xc9a25e, tex: 'brass', rim: 0xffc860, side: 0x6e5326, glow: 0xffc860, haz: 0x3a352c, hazOp: 0.72, hazAdd: false, amb: [0xffc860, 0xd8d2cc, 0xffe9a8] }
  };
  V.theme = TH;
  /* ---------- 탐험 일지 기록 ---------- */
  V.vistaLore = {
    ruins: { title: '수정 협곡 전망대', sub: 'Vista', text: '무너진 석교를 건너온 언덕 너머로 수정 협곡의 푸른 빛이 한눈에 들어온다. 협곡 안쪽에는 아직 아무도 읽지 않은 비석이 서 있다.' },
    frost: { title: '서리봉의 빙벽 능선', sub: 'Vista', text: '발밑으로 설산 패스가 구비구비 이어지고, 그 끝에 서리봉 성소의 푸른 불빛이 아른거린다. 거신의 숨결처럼 차가운 바람이 능선을 스친다.' },
    volcano: { title: '흑요석 협곡 전망대', sub: 'Vista', text: '용암강이 검은 대지를 가르며 흐른다. 그 너머 칼데라의 성소에서 잿빛 왕관이 붉게 타오르는 것이 보인다.' },
    sky: { title: '구름 고원 전망대', sub: 'Vista', text: '구름 바다 위로 부유 신전의 대리석 섬들이 떠 있다. 상승 기류가 하늘로 이어지는 길을 숨 쉬듯 흔들고 있다.' },
    coral: { title: '산호 아치 전망대', sub: 'Vista', text: '물거품 너머로 거대한 산호 아치와 가라앉은 신전의 지붕이 보인다. 해파리들의 푸른 빛이 해구를 따라 흐른다.' },
    desert: { title: '사막 오벨리스크 전망대', sub: 'Vista', text: '황금 모래 언덕 사이로 피라미드의 그림자가 길게 드리워져 있다. 오아시스의 야자수가 먼 곳에서 손짓한다.' },
    mushroom: { title: '환상숲 캐노피 전망대', sub: 'Vista', text: '발광 버섯 캐노피가 밤하늘처럼 빛난다. 포자 연무 아래로 고목 제단으로 향하는 길이 은은하게 보인다.' },
    clock: { title: '시계탑 태엽 전망대', sub: 'Vista', text: '거대 톱니들이 천천히 맞물려 돌고, 시계추가 규칙적인 소리를 낸다. 시계탑 꼭대기의 종은 아직 멈춰 있다.' }
  };
  V.lore = {
    c_ruins: { title: '무너진 석상의 일지', text: '"석교가 무너진 날, 바람이 발판을 대신 만들어 주었다. 우리는 그 바람을 따라 협곡까지 걸어갔다."' },
    c_frost: { title: '얼어붙은 순례자의 메모', text: '"빙판이 움직여도 두려워 말라. 발을 멈추지 않으면 바람이 다음 발판을 데려다준다."' },
    c_volcano: { title: '대장장이의 재', text: '"현무암 발판은 숨을 쉰다. 가라앉는 순간을 세고, 떠오를 때 건너라."' },
    c_sky: { title: '천공 기사의 서신', text: '"바람 링에 몸을 맡기면 구름 위까지 이끌어 준다. 하늘은 걷는 자의 것이 아니라 떠오르는 자의 것이다."' },
    c_coral: { title: '해구의 노래', text: '"연잎 위에 서면 물결이 리듬을 가르쳐 준다. 파도가 멎는 박자에 맞춰 뛰어라."' },
    c_desert: { title: '오벨리스크의 명문', text: '"태양이 가장 높을 때 모래가 길을 삼킨다. 단차를 오르는 자만이 피라미드의 그림자에 닿으리라."' },
    c_mushroom: { title: '약초꾼의 포자 일지', text: '"거대 버섯 갓은 밟으면 되튀어 오른다. 탄성은 곧 숲의 숨결이다."' },
    c_clock: { title: '기공사의 설계도', text: '"톱니 발판은 시계의 심장 박동을 닮았다. 회전이 멎기 직전에 뛰어올라야 한다."' },
    p_frost: { title: '서리 봉인의 열쇠 조각', text: '"세 개의 룬 압력판이 함께 빛날 때 얼음 다리가 숨소리를 내며 나타난다."' },
    p_coral: { title: '산호 봉인의 열쇠 조각', text: '"조수처럼 밀려오는 세 개의 룬을 밟아야 물 위의 다리가 드러난다."' },
    p_desert: { title: '태양 봉인의 열쇠 조각', text: '"모래 아래 세 룬이 깨어나면 지름길 다리가 모래를 밀어낸다."' },
    p_clock: { title: '태엽 봉인의 열쇠 조각', text: '"세 톱니 룬이 맞물려 돌면 다리가 째깍거리며 뻗어 나온다."' }
  };
  V.challengeMeta = {
    frost: { title: '서리 패스 룬 링 질주', text: '제한 시간 안에 빛나는 룬 링을 연속으로 통과했다. 바람의 결정 +10.' },
    volcano: { title: '용암 위 룬 링 타이밍', text: '가라앉고 떠오르는 현무암 발판 위 룬 링을 모두 통과했다. 바람의 결정 +10.' },
    sky: { title: '천공 룬 링 활공', text: '구름 고원의 룬 링을 연달아 통과했다. 바람의 결정 +10.' },
    clock: { title: '태엽 룬 링 회전', text: '회전하는 톱니 발판 위 룬 링을 모두 통과했다. 바람의 결정 +10.' }
  };

  /* ---------- 재질 ---------- */
  const M = {};
  function texMat(theme, th) { const k = 'top_' + theme; if (!M[k]) M[k] = toonTexMat(th.top, th.tex, 1.2); return M[k]; }
  function sideMat(theme, th) { const k = 'side_' + theme; if (!M[k]) M[k] = toonMat(th.side); return M[k]; }
  function rimMat(theme, th) { const k = 'rim_' + theme; if (!M[k]) M[k] = toonMat(th.rim, { emissive: th.rim, emissiveIntensity: 0.45 }); return M[k]; }

  /* ---------- 배치 헬퍼 ---------- */
  function areaClear(x, z, r, y) {
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i]; if (c.off) continue;
      if (c.yMax !== undefined && y - 0.3 > c.yMax) continue;
      if (c.yMin !== undefined && y + 2.6 < c.yMin) continue;
      const rr = c.box ? Math.hypot(c.hw, c.hd) : c.r;
      if (Math.hypot(x - c.x, z - c.z) < r + rr + 0.55) return false;
    }
    /* 바람 상승기류 기둥 안에는 발판을 놓지 않는다 (올라탄 채 떠 있게 됨) */
    for (let i = 0; i < UPDRAFTS.length; i++) {
      const u = UPDRAFTS[i];
      if (Math.hypot(x - u.x, z - u.z) < u.r + r + 0.15) return false;
    }
    return true;
  }
  function platClear(x, z, r, y, skip) {
    for (let i = 0; i < V14_PLATS.length; i++) {
      const q = V14_PLATS[i];
      if (q === skip) continue;
      if (Math.abs(q.y - y) > 2.2) continue;                        /* 위아래로 2.2 이상 떨어지면 지나갈 수 있다 */
      if (Math.hypot(x - q.x, z - q.z) < r + q.r - 0.25) return false;
    }
    return true;
  }
  function placeOk(x, z, r, y, skip) { return areaClear(x, z, r, y) && platClear(x, z, r, y, skip); }

  /* ---------- 발판 메시 ---------- */
  function makePlatMesh(zone, th, r, kind) {
    const g = new THREE.Group();
    const tm = texMat(zone.theme, th), sm = sideMat(zone.theme, th), rm = rimMat(zone.theme, th);
    const addGlow = function (rr, yy, op) {
      const gm = basicMat(th.glow, { transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
      const ring = new THREE.Mesh(new THREE.RingGeometry(rr * 0.52, rr * 0.68, 26), gm); ring.rotation.x = -Math.PI / 2; ring.position.y = yy; g.add(ring);
      return ring;
    };
    if (kind === 'bounce') {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.24, r * 0.36, 1.6, 10), sm); stem.position.y = -0.95; stem.castShadow = true; g.add(stem);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 10, 0, TAU2, 0, Math.PI * 0.5), tm);
      cap.scale.set(1, 0.26, 1); cap.position.y = -r * 0.26 + 0.03; cap.castShadow = true; cap.receiveShadow = true; g.add(cap);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(r - 0.07, 0.1, 6, 26), rm); rim.rotation.x = Math.PI / 2; rim.position.y = -r * 0.26 + 0.04; g.add(rim);
      for (let i = 0; i < 5; i++) { const a = i / 5 * TAU2 + 0.4; const sp = new THREE.Mesh(new THREE.SphereGeometry(r * 0.12, 8, 6), basicMat(0xfff0c0, { fog: false })); sp.scale.y = 0.35; sp.position.set(Math.cos(a) * r * 0.55, -r * 0.26 + 0.14, Math.sin(a) * r * 0.55); g.add(sp); }
      addGlow(r, -0.01, 0.5);
    } else {
      const top = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.9, 0.32, 26), tm); top.position.y = -0.16; top.castShadow = true; top.receiveShadow = true; g.add(top);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(r - 0.05, 0.09, 6, 28), rm); rim.rotation.x = Math.PI / 2; rim.position.y = -0.04; g.add(rim);
      const depth = kind === 'gear' ? 0.9 : 1.5;
      const under = new THREE.Mesh(new THREE.ConeGeometry(r * 0.8, depth + r * 0.35, kind === 'gear' ? 12 : 10), sm); under.rotation.x = Math.PI; under.position.y = -0.32 - (depth + r * 0.35) * 0.5; under.castShadow = true; g.add(under);
      addGlow(r, 0.012, 0.34);
      if (kind === 'gear') {
        for (let i = 0; i < 8; i++) { const a = i / 8 * TAU2; const th2 = new THREE.Mesh(new THREE.BoxGeometry(r * 0.26, 0.3, r * 0.3), rm); th2.position.set(Math.cos(a) * (r - 0.02), -0.16, Math.sin(a) * (r - 0.02)); th2.rotation.y = -a; g.add(th2); }
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.22, r * 0.22, 0.36, 10), rm); hub.position.y = -0.14; g.add(hub);
      }
      if (kind === 'launch') {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(r * 0.55, 1.6, 12, 1, true), basicMat(th.glow, { transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide })); cone.position.y = 0.85; g.add(cone);
        const ring2 = new THREE.Mesh(new THREE.TorusGeometry(r * 0.7, 0.08, 6, 24), basicMat(0xffffff, { transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); ring2.rotation.x = Math.PI / 2; ring2.position.y = 0.1; g.add(ring2);
      }
    }
    return g;
  }

  /* ---------- 상자 메시 ---------- */
  function makeChestMesh(theme, glow) {
    const g = new THREE.Group();
    const bodyC = { ruins: 0xd9c690, frost: 0x8fb4d4, volcano: 0x3a2f3c, sky: 0xd8c690, coral: 0x3fa8a0, desert: 0xd9b06a, mushroom: 0x6b4fa8, clock: 0xa8843c }[theme] || 0xb8804a;
    const lidC = { ruins: 0xb09a5a, frost: 0x6288ad, volcano: 0x241c28, sky: 0xaebede, coral: 0x2f7f88, desert: 0xb98f52, mushroom: 0x4a3480, clock: 0x6e5326 }[theme] || 0x86582e;
    const goldM = toonTexMat(0xffd05a, 'brass', 1, { emissive: 0x6b4308, emissiveIntensity: 0.3 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.42, 0.56), toonMat(bodyC)); base.position.y = 0.21; base.castShadow = true; g.add(base);
    const lid = new THREE.Group();
    const lidM = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.2, 0.6), toonMat(lidC)); lidM.position.set(0, 0.1, 0); lid.add(lidM);
    lid.position.set(0, 0.42, -0.28); g.add(lid);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.08, 0.62), goldM); band.position.y = 0.4; g.add(band);
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.08), goldM); lock.position.set(0, 0.44, 0.31); g.add(lock);
    const gl = glowSprite(glow || 0xffe08a, 2.0, 0.4); gl.position.y = 0.6; g.add(gl);
    return { group: g, lid: lid, glow: gl };
  }

  /* ---------- 개별 존 정의 ---------- */
  const ZDEF = [
    { id: 'ruins', name: '유적 · 수정 협곡 길', ox: -34, oz: -22, ux: 0.0408, uz: 0.9992, D0: 0, D1: 49.2, rEnd: 3.0,
      lat: [0.0, 0.4, -0.4, -1.0, -1.6, -2.6, -3.2, -2.2, -1.0], steps: [0, 0.7, 0.5, 0.2, -0.4, 0.7, 0.4, -0.3, -0.2],
      kinds: ['static', 'static', 'moveH', 'static', 'static', 'moveH', 'static', 'static', 'static'],
      vistaType: 'launch', vistaFrom: 7, vistaSide: 1, chestFrom: 4, chestSide: -1,
      bonfire: false, challenge: false, puzzle: false, landmark: 'statue', landD: 22, landL: -10.5, ambR: 95 },
    { id: 'frost', name: '서리봉 설산 패스', D0: 61, D1: 35,
      lat: [2.6, 0.4, -2.4, -3.8, -0.4, 2.6, 3.8, 1.4, -0.8], steps: [0, 0.8, 0.6, 0.1, -0.6, 0.8, 0.5, -0.2, -0.6],
      kinds: ['static', 'static', 'moveH', 'static', 'moveV', 'static', 'moveH', 'static', 'static'],
      vistaType: 'steps', vistaFrom: 2, vistaSide: 1, chestFrom: 5, chestSide: -1,
      bonfire: true, challenge: true, puzzle: true, landmark: 'frozenArch', landD: 46, landL: 15.5, ambR: 96 },
    { id: 'volcano', name: '잿빛 화산 패스', D0: 61, D1: 35,
      lat: [3.0, 5.0, 2.0, -0.5, 1.0, 3.8, 6.0, 3.4, -2.0], steps: [0, 0.8, 0.5, 0.1, 0.7, 0.6, 0.3, -0.3, -0.5],
      kinds: ['static', 'moveV', 'static', 'moveV', 'static', 'moveV', 'static', 'static', 'static'],
      vistaType: 'steps', vistaFrom: 4, vistaSide: 1, chestFrom: 6, chestSide: 1,
      bonfire: true, challenge: true, puzzle: false, landmark: 'volcanoHorns', landD: 44, landL: -8.0, ambR: 96, holesNear: 'volcano' },
    { id: 'sky', name: '천공 고원 길', D0: 61, D1: 35,
      lat: [3.4, 1.0, -2.6, -4.2, -0.6, 2.8, 4.4, 1.8, -0.8], steps: [0, 0.8, 0.6, 0.2, -0.5, 0.8, 0.5, -0.2, -0.6],
      kinds: ['static', 'moveV', 'static', 'static', 'moveH', 'static', 'static', 'static', 'static'],
      vistaType: 'updraft', vistaFrom: 5, vistaSide: 1, chestFrom: 6, chestSide: -1,
      bonfire: false, challenge: true, puzzle: false, landmark: 'windmill', landD: 46, landL: -15.0, ambR: 100, holesNear: 'sky' },
    { id: 'coral', name: '심연 산호 해구 길', D0: 61, D1: 35,
      lat: [-3.6, -1.0, 2.0, 4.0, 1.0, -2.0, -4.0, -1.4, 1.6], steps: [0, 0.8, 0.6, 0.2, -0.4, 0.7, 0.6, -0.2, -0.5],
      kinds: ['static', 'bob', 'static', 'moveH', 'static', 'bob', 'moveH', 'static', 'static'],
      vistaType: 'steps', vistaFrom: 2, vistaSide: -1, chestFrom: 5, chestSide: 1,
      bonfire: true, challenge: false, puzzle: true, landmark: 'coralArch', landD: 47, landL: 15.0, ambR: 98 },
    { id: 'desert', name: '황금 사막 길', D0: 61, D1: 36.5,
      lat: [3.8, 1.6, -0.8, -3.0, 0.0, 3.0, 4.2, 1.4, -1.0], steps: [0, 0.8, 0.6, 0.2, -0.5, 0.8, 0.6, -0.2, -0.5],
      kinds: ['static', 'static', 'moveH', 'static', 'static', 'moveV', 'static', 'static', 'static'],
      vistaType: 'steps', vistaFrom: 3, vistaSide: -1, chestFrom: 6, chestSide: 1,
      bonfire: true, challenge: false, puzzle: true, landmark: 'obelisk', landD: 46, landL: 15.0, ambR: 98 },
    { id: 'mushroom', name: '형광 버섯 환상숲 길', D0: 61, D1: 35,
      lat: [-3.4, -1.0, 1.6, 3.6, 0.6, -2.4, -4.2, -1.6, 1.2], steps: [0, 0.8, 0.6, 0.2, -0.4, 0.7, 0.5, -0.2, -0.5],
      kinds: ['static', 'bounce', 'static', 'bounce', 'moveH', 'static', 'bounce', 'static', 'static'],
      vistaType: 'steps', vistaFrom: 2, vistaSide: -1, chestFrom: 7, chestSide: 1,
      bonfire: true, challenge: false, puzzle: false, landmark: 'giantMushroom', landD: 46, landL: -15.0, ambR: 98 },
    { id: 'clock', name: '고대 시계탑 유적 길', D0: 61, D1: 35,
      lat: [2.8, 0.6, -2.2, -3.8, -0.8, 2.4, 3.6, 1.2, -0.6], steps: [0, 0.8, 0.6, 0.2, -0.5, 0.8, 0.5, -0.2, -0.5],
      kinds: ['static', 'static', 'gear', 'static', 'gear', 'static', 'moveV', 'static', 'static'],
      vistaType: 'steps', vistaFrom: 5, vistaSide: -1, chestFrom: 3, chestSide: 1,
      bonfire: false, challenge: true, puzzle: true, landmark: 'clockGear', landD: 46, landL: -15.0, ambR: 98 }
  ];
  const SPRING_PT = { volcano: [367.4, 158.4], sky: [-377.4, 178.4] };

  for (let zi = 0; zi < ZDEF.length; zi++) {
    const zd = ZDEF[zi];
    const d = zd.id !== 'ruins' ? DUNGEON_DEFS.filter(function (q) { return q.id === zd.id; })[0] : null;
    const ox = d ? d.cx : zd.ox, oz = d ? d.cz : zd.oz, ux = d ? d.dx : zd.ux, uz = d ? d.dz : zd.uz;
    const lx = -uz, lz = ux;
    const th = TH[zd.id];
    const zone = { id: zd.id, name: zd.name, theme: zd.id, ox: ox, oz: oz, ux: ux, uz: uz, lx: lx, lz: lz, D0: zd.D0, D1: zd.D1,
      plats: [], lastSafe: null, startSafe: null, holes: [], hazD0: 0, hazD1: 0, hazL0: 0, hazHW: 8, hazY: 0, failY: 0, respawnFlash: 0,
      ambCols: th.amb, ambR: zd.ambR || 90 };
    zone.ax = ox + ux * ((zd.D0 + zd.D1) / 2); zone.az = oz + uz * ((zd.D0 + zd.D1) / 2);
    V.zones.push(zone);
    const P2 = function (D, L) { return [ox + ux * D + lx * L, oz + uz * D + lz * L]; };
    if (zd.holesNear && SPRING_PT[zd.holesNear]) zone.holes.push(SPRING_PT[zd.holesNear]);

    const n = zd.lat.length;
    const Ds = []; for (let i = 0; i < n; i++) Ds.push(zd.D0 + (zd.D1 - zd.D0) * i / (n - 1));
    const hazD0 = Math.min(Ds[1], Ds[n - 2]) - 1.6, hazD1 = Math.max(Ds[1], Ds[n - 2]) + 1.6;
    let latMin = 99, latMax = -99; for (let i = 0; i < n; i++) { if (zd.lat[i] < latMin) latMin = zd.lat[i]; if (zd.lat[i] > latMax) latMax = zd.lat[i]; }
    zone.hazD0 = hazD0; zone.hazD1 = hazD1; zone.hazL0 = (latMin + latMax) / 2; zone.hazHW = (latMax - latMin) / 2 + 4.2;
    /* 위험 지대 표면 높이: 발판 레인(계획 좌표 ±2.5)의 지형 최고점 + 0.14 */
    let hmax = -1e9;
    for (let D = hazD0; D <= hazD1 + 0.001; D += 2.2) {
      const f = clamp((D - zd.D0) / (zd.D1 - zd.D0), 0, 1) * (n - 1); const i0 = Math.min(n - 2, Math.floor(f)); const w = f - i0;
      const lat = zd.lat[i0] * (1 - w) + zd.lat[i0 + 1] * w;
      for (let dl = -2.5; dl <= 2.5; dl += 1.25) { const q = P2(D, lat + dl); const g = floorY(q[0], q[1]); if (g > hmax) hmax = g; }
    }
    const hzY = hmax + 0.14; zone.hazY = hzY; zone.failY = hzY + 0.42;

    /* 높이 계획: 기본 점프(상승 여유 2.34)만으로 100% 통과 가능한 치수 */
    const wob = function (kind) { return kind === 'moveV' ? 0.55 : kind === 'bob' ? 0.24 : 0; };
    const minClear = [], Y = [];
    for (let i = 0; i < n; i++) {
      const q = P2(Ds[i], zd.lat[i]); const g = floorY(q[0], q[1]);
      const mid = i > 0 && i < n - 1;
      minClear.push(mid ? Math.max(g + 1.25, hzY + 1.05) : g + 1.12);
    }
    const maxUp = []; for (let i = 1; i < n; i++) maxUp.push(Math.max(0.32, 1.34 - wob(zd.kinds[i]) - wob(zd.kinds[i - 1])));
    for (let i = n - 2; i >= 0; i--) minClear[i] = Math.max(minClear[i], minClear[i + 1] - maxUp[i]);
    Y[0] = minClear[0];
    for (let i = 1; i < n; i++) Y[i] = Math.max(minClear[i], Math.min(Y[i - 1] + Math.min(zd.steps[i], maxUp[i - 1]), Y[i - 1] + maxUp[i - 1]));

    /* 발판 배치 (충돌체 회피 + 도달 가능 거리) */
    const route = [];
    const offs = [];
    for (let dd = -3.0; dd <= 3.01; dd += 0.6) for (let dl = -5.6; dl <= 5.61; dl += 0.8) offs.push([+dd.toFixed(2), +dl.toFixed(2)]);
    offs.sort(function (a, b) { return (Math.abs(a[1]) * 1.0 + Math.abs(a[0]) * 0.7) - (Math.abs(b[1]) * 1.0 + Math.abs(b[0]) * 0.7); });
    for (let i = 0; i < n; i++) {
      const kind = zd.kinds[i];
      const r = (i === 0 || i === n - 1) ? (zd.rEnd || 2.35) : (kind === 'bounce' || kind === 'launch' ? 1.95 : 2.05);
      let pick = null, bestScore = 1e9;
      for (let pass = 0; pass < 2 && !pick; pass++) {
        const gapMax = pass === 0 ? 2.9 : 3.6;
        bestScore = 1e9;
        for (let k = 0; k < offs.length; k++) {
          const Df = Ds[i] + offs[k][0], Lf = zd.lat[i] + offs[k][1];
          const q = P2(Df, Lf); const g = floorY(q[0], q[1]);
          if (Y[i] < g + 0.92) continue;
          if (!areaClear(q[0], q[1], r + 0.2, Y[i])) continue;
          let dist = 0; const prev = route[i - 1];
          if (i > 0) {
            dist = Math.hypot(q[0] - prev.x, q[1] - prev.z);
            const maxD = prev.r + r + gapMax;
            if (dist > maxD || dist < prev.r + r - 0.75) continue;
            const dy = Y[i] - Y[i - 1] + wob(zd.kinds[i]) + wob(zd.kinds[i - 1]);
            const reach = v14JumpReach(Math.max(0, dy));
            if (reach > 0 && dist - prev.r - r > reach - 0.7) continue;
          }
          const sc = Math.abs(offs[k][1]) * 1.0 + Math.abs(offs[k][0]) * 0.7 + (i > 0 ? Math.max(0, dist - 4.3) * 1.2 : 0);
          if (sc < bestScore) { bestScore = sc; pick = { x: q[0], z: q[1], D: Df, L: Lf }; }
        }
      }
      if (!pick) { const q = P2(Ds[i], zd.lat[i]); pick = { x: q[0], z: q[1], D: Ds[i], L: zd.lat[i] }; zone.fallback = (zone.fallback || 0) + 1; (zone.fallbackAt = zone.fallbackAt || []).push(i); }
      let move = null; const ph = i * 1.37 + 0.4;
      if (kind === 'moveV') move = { type: 'v', amp: 0.55, spd: TAU2 / 4.6 };
      else if (kind === 'bob') move = { type: 'v', amp: 0.24, spd: TAU2 / 3.6 };
      else if (kind === 'moveH') move = { type: 'h', amp: 1.5, spd: TAU2 / 5.6 };
      else if (kind === 'gear') move = { type: 'circle', amp: 1.1, spd: TAU2 / 7.6 };
      const pl = { zone: zone, idx: i, x: pick.x, z: pick.z, y: Y[i], r: r, kind: kind, active: true, hidden: false,
        baseX: pick.x, baseZ: pick.z, baseY: Y[i], dx: 0, dy: 0, dz: 0, ph: ph, move: move, isStatic: !move,
        bounce: kind === 'bounce' ? 11.4 : 0, launch: kind === 'launch' ? 16.4 : 0, squash: 0,
        checkpoint: (i === 0 || i === n - 1 || i === 3 || i === 6), _D: pick.D, _L: pick.L };
      const gm = makePlatMesh(zone, th, r, kind);
      gm.position.set(pl.x, pl.y, pl.z); parentForPoint(pl.x, pl.z).add(gm); pl.group = gm;
      V14_PLATS.push(pl); zone.plats.push(pl); route.push(pl);
      if (move) V.movers.push(pl);
      if (i === 0) zone.startSafe = { x: pl.x, y: pl.y, z: pl.z };
    }
    zone.route = route;

    /* ---------- 위험 지대 시각(용암·물·안개) ---------- */
    (function () {
      const len = hazD1 - hazD0 + 1.0, wid = zone.hazHW * 2;
      const geo = new THREE.PlaneGeometry(len, wid); geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({ color: th.haz, transparent: true, opacity: th.hazOp, depthWrite: false, fog: true, blending: th.hazAdd ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat);
      const cD = (hazD0 + hazD1) / 2, cL = zone.hazL0;
      const cc = P2(cD, cL);
      mesh.position.set(cc[0], hzY, cc[1]);
      mesh.rotation.y = Math.atan2(-uz, ux);
      mesh.renderOrder = 2;
      parentForPoint(cc[0], cc[1]).add(mesh);
      zone.hazMesh = mesh;
      animators.push(function (t) { mat.opacity = th.hazOp * (0.86 + 0.14 * Math.sin(t * 1.7 + zi)); });
      const edgeMat = basicMat(th.glow, { transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
      for (let s = -1; s <= 1; s += 2) {
        const e = new THREE.Mesh(new THREE.BoxGeometry(len, 0.1, 0.22), edgeMat);
        const ee = P2(cD, zone.hazL0 + s * zone.hazHW);
        e.position.set(ee[0], hzY + 0.05, ee[1]); e.rotation.y = Math.atan2(-uz, ux); parentForPoint(ee[0], ee[1]).add(e);
      }
    })();

    /* ---------- 사이드 갈래 헬퍼 ---------- */
    function addPlatObj(spec) {
      const pl = { zone: zone, idx: zone.plats.length, x: spec.x, z: spec.z, y: spec.y, r: spec.r, kind: spec.kind || 'static',
        active: spec.active !== false, hidden: !!spec.hidden,
        baseX: spec.x, baseZ: spec.z, baseY: spec.y, dx: 0, dy: 0, dz: 0, ph: spec.ph || 0.7, move: null, isStatic: true,
        bounce: spec.kind === 'bounce' ? 11.4 : 0, launch: spec.kind === 'launch' ? 16.4 : 0, squash: 0, checkpoint: false,
        _D: spec.D, _L: spec.L, side: true, puzzlePlank: spec.puzzlePlank, linkFrom: spec.linkFrom };
      const gm = makePlatMesh(zone, th, pl.r, pl.kind);
      gm.position.set(pl.x, pl.y, pl.z); if (pl.hidden) gm.visible = false;
      parentForPoint(pl.x, pl.z).add(gm); pl.group = gm;
      V14_PLATS.push(pl); zone.plats.push(pl);
      return pl;
    }
    function addSideFrom(from, dD, dL, dy, r, opts) {
      opts = opts || {};
      let best = null, bestScore = 1e9;
      const y = from.baseY + dy;
      for (let ad = -3.2; ad <= 3.21; ad += 0.8) {
        for (let al = -6.4; al <= 6.41; al += 0.8) {
          const Df = from._D + dD + ad, Lf = from._L + dL + al;
          const q = P2(Df, Lf); const g = floorY(q[0], q[1]);
          if (y < g + 0.92) continue;
          if (!placeOk(q[0], q[1], r + 0.18, y, opts.kind === 'launch' ? from : null)) continue;
          const dist = Math.hypot(q[0] - from.baseX, q[1] - from.baseZ);
          if (dist > from.r + r + 2.6) continue;
          if (dist < from.r + r - (opts.kind === 'launch' ? 0.5 : 0.12)) continue;
          const sc = Math.abs(ad) * 1.6 + Math.abs(al) * 1.0 + Math.max(0, dist - (from.r + r + 1.9)) * 2;
          if (sc < bestScore) { bestScore = sc; best = { x: q[0], z: q[1], D: Df, L: Lf }; }
        }
      }
      if (!best) return null;
      return addPlatObj({ x: best.x, z: best.z, y: y, r: r, kind: opts.kind, active: opts.active, hidden: opts.hidden, D: best.D, L: best.L, ph: opts.ph, linkFrom: opts.noLink ? undefined : from.idx });
    }
    function placeFree(D, L, y, r, opts) {
      opts = opts || {};
      let best = null, bestScore = 1e9;
      for (let ad = -4.0; ad <= 4.01; ad += 0.8) {
        for (let al = -7.2; al <= 7.21; al += 0.8) {
          const Df = D + ad, Lf = L + al;
          const q = P2(Df, Lf); const g = floorY(q[0], q[1]);
          const y2 = y === 'auto' ? Math.max(g + 1.25, hzY + 1.05) : y;
          if (y2 < g + 0.92) continue;
          if (!placeOk(q[0], q[1], r + 0.18, y2)) continue;
          const sc = Math.abs(ad) + Math.abs(al);
          if (sc < bestScore) { bestScore = sc; best = { x: q[0], z: q[1], D: Df, L: Lf }; }
        }
      }
      if (!best) return null;
      return addPlatObj({ x: best.x, z: best.z, y: (y === 'auto' ? Math.max(floorY(best.x, best.z) + 1.25, hzY + 1.05) : y), r: r, kind: opts.kind, active: opts.active, hidden: opts.hidden, D: best.D, L: best.L, ph: opts.ph, linkFrom: opts.linkFrom });
    }

    /* --- 전망대 --- */
    let vistaPlat = null;
    const vFrom = route[Math.min(n - 1, zd.vistaFrom)];
    if (zd.vistaType === 'steps') {
      const st = addSideFrom(vFrom, 0.4, zd.vistaSide * 4.1, 1.0, 1.65, {});
      if (st) vistaPlat = addSideFrom(st, 0.4, zd.vistaSide * 5.0, 1.0, 2.7, {});
    } else if (zd.vistaType === 'launch') {
      const pad = addSideFrom(vFrom, -0.6, zd.vistaSide * 3.4, -0.25, 1.6, { kind: 'launch' });
      if (pad) vistaPlat = placeFree(pad._D + 1.6, pad._L + zd.vistaSide * 4.3, pad.baseY + 4.35, 2.75, { linkFrom: pad.idx });
    } else if (zd.vistaType === 'updraft') {
      const deckY = vFrom.baseY + 3.3;
      vistaPlat = placeFree(vFrom._D + 0.6, vFrom._L + zd.vistaSide * 9.6, deckY, 2.75, {});
      if (vistaPlat) {
        const rd = Math.hypot(vistaPlat.x - vFrom.baseX, vistaPlat.z - vFrom.baseZ) || 1;
        const uxr = (vistaPlat.x - vFrom.baseX) / rd, uzr = (vistaPlat.z - vFrom.baseZ) / rd;
        const ringOff = Math.max(1.0, rd - vistaPlat.r - 2.05);      /* 바람 링은 발판 가장자리에 닿되 발판 위에 겹치지 않게 */
        const ringX = vFrom.baseX + uxr * ringOff, ringZ = vFrom.baseZ + uzr * ringOff;
        const topY = vistaPlat.y + 1.3;
        UPDRAFTS.push({ x: ringX, z: ringZ, r: 2.1, top: topY });
        zone.windRing = { x: ringX, z: ringZ, r: 2.1, top: topY, y: vFrom.baseY + 1.0 };
        const rg = new THREE.Group(); rg.position.set(ringX, vFrom.baseY + 1.05, ringZ);
        for (let k = 0; k < 3; k++) {
          const tor = new THREE.Mesh(new THREE.TorusGeometry(1.25 - k * 0.22, 0.1, 6, 22), basicMat(th.glow, { transparent: true, opacity: 0.8 - k * 0.15, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
          tor.rotation.x = Math.PI / 2; tor.position.y = k * 0.75; rg.add(tor);
        }
        const gl = glowSprite(th.glow, 3.0, 0.35); gl.position.y = 0.8; rg.add(gl);
        parentForPoint(ringX, ringZ).add(rg);
        animators.push(function (t) { rg.children[0].rotation.z = t * 0.8; rg.children[1].rotation.z = -t * 1.1; rg.children[2].rotation.z = t * 1.4; });
      }
    }
    if (vistaPlat) {
      const vg = new THREE.Group(); vg.position.set(vistaPlat.x, vistaPlat.y, vistaPlat.z);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 3.2, 6), toonMat(0x8a5e38)); pole.position.set(vistaPlat.r - 0.45, 1.6, 0); vg.add(pole);
      const flag = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.05, 4), basicMat(0xffd86b, { fog: false })); flag.rotation.z = -Math.PI / 2; flag.scale.set(0.35, 1, 1); flag.position.set(vistaPlat.r - 0.45 + 0.55, 2.85, 0); vg.add(flag);
      const rmat = basicMat(0xffe08a, { transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
      const ring = new THREE.Mesh(new THREE.RingGeometry(vistaPlat.r * 0.55, vistaPlat.r * 0.72, 30), rmat); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; vg.add(ring);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.42, 9, 10, 1, true), basicMat(0xffe08a, { transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide })); beam.position.y = 4.5; vg.add(beam);
      const vgl = glowSprite(0xffe08a, 3.0, 0.4); vgl.position.y = 2.6; vg.add(vgl);
      parentForPoint(vistaPlat.x, vistaPlat.z).add(vg);
      animators.push(function (t) { rmat.opacity = 0.4 + 0.25 * Math.sin(t * 2.1 + zi); });
      const vista = { id: zone.id, zone: zone, x: vistaPlat.x, y: vistaPlat.y, z: vistaPlat.z, r: 3.5, found: !!(progress.v14.vistas && progress.v14.vistas[zone.id]), plat: vistaPlat, group: vg };
      V.vistas.push(vista); zone.vista = vista;
    }

    /* --- 보물 상자 갈래 (2단 사이드 발판) --- */
    const cFrom = route[Math.min(n - 1, zd.chestFrom)];
    let chestPlat = null;
    {
      const st2 = addSideFrom(cFrom, 0.4, zd.chestSide * 4.1, 1.0, 1.65, {});
      if (st2) chestPlat = addSideFrom(st2, 0.4, zd.chestSide * 5.0, 1.0, 2.05, {});
      if (chestPlat) {
        const ch = makeChestMesh(zone.theme, th.glow);
        ch.group.position.set(chestPlat.x + 0.35, chestPlat.y, chestPlat.z + 0.2); ch.group.rotation.y = 0.5; parentForPoint(chestPlat.x, chestPlat.z).add(ch.group);
        const ccol = addCollider(chestPlat.x + 0.35, chestPlat.z + 0.2, 0.5, chestPlat.y - 0.8, chestPlat.y + 3);
        const cid = 'c_' + zone.id;
        V.chests.push({ id: cid, zone: zone, x: chestPlat.x + 0.35, y: chestPlat.y, z: chestPlat.z + 0.2, group: ch.group, lid: ch.lid, glow: ch.glow, col: ccol, opened: false, plat: chestPlat, reward: (V.chests.length % 2 === 0) ? 'life' : 'mana' });
        zone.chestPlat = chestPlat;
      }
    }

    /* --- 모닥불 (회복 + 체크포인트) --- */
    if (zd.bonfire) {
      let bp = null;
      const bo = [[0, 0], [1.5, 1.5], [1.5, -1.5], [-1.5, 1.5], [-1.5, -1.5], [0, 3], [0, -3], [3, 0], [-3, 0], [3, 3], [-3, 3], [3, -3], [-3, -3]];
      for (let k = 0; k < bo.length; k++) {
        const Df = zd.D0 + 3.4 + bo[k][0], Lf = zd.lat[0] + (zd.chestSide * -4.8) + bo[k][1];
        const q = P2(Df, Lf); const g = floorY(q[0], q[1]);
        if (Df > hazD0 - 1.0 && Df < hazD1 + 1.0) continue;
        if (!placeOk(q[0], q[1], 1.05, g + 0.4)) continue;
        bp = { x: q[0], y: g, z: q[1] }; break;
      }
      if (bp) {
        const bg = new THREE.Group(); bg.position.set(bp.x, bp.y, bp.z);
        const stone = toonMat(0x8a8f9c), woodM = toonMat(0x6a4428);
        for (let k = 0; k < 7; k++) { const a = k / 7 * TAU2; const sm = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 0), stone); sm.position.set(Math.cos(a) * 0.72, 0.14, Math.sin(a) * 0.72); sm.scale.y = 0.7; bg.add(sm); }
        for (let k = 0; k < 3; k++) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.1, 6), woodM); w.rotation.z = Math.PI / 2; w.rotation.y = k / 3 * TAU2; w.position.y = 0.16; bg.add(w); }
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.9, 8), basicMat(0xff8a2a, { transparent: true, opacity: 0.92, fog: false })); flame.position.y = 0.62; bg.add(flame);
        const flame2 = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.55, 8), basicMat(0xffe08a, { transparent: true, opacity: 0.95, fog: false })); flame2.position.y = 0.52; bg.add(flame2);
        const bgl = glowSprite(0xffa83c, 2.4, 0.6); bgl.position.y = 0.7; bg.add(bgl);
        parentForPoint(bp.x, bp.z).add(bg);
        const bcol = addCollider(bp.x, bp.z, 0.72, bp.y - 1, bp.y + 2.6);
        V.bonfires.push({ id: 'bonfire_' + zone.id, zone: zone, x: bp.x, y: bp.y, z: bp.z, cd: 0, cdMax: 25, group: bg, flame: flame, glow: bgl, col: bcol });
      }
    }

    /* --- 룬 압력판 퍼즐 + 지름길 다리 + 보물문 --- */
    if (zd.puzzle) {
      const pz = { id: 'p_' + zone.id, zone: zone, name: zone.name + ' 룬 퍼즐', plates: [], bridge: [], barrier: null, treasurePlat: null, solved: false };
      const pSide = -zd.chestSide;
      const plateDefs = [[3.2, 5.8], [5.6, -4.6], [2.4, -9.8]];
      for (let k = 0; k < plateDefs.length; k++) {
        let chosen = null;
        const po = [[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2], [1.8, 1.2], [-1.8, 1.2], [1.8, -1.2], [-1.8, -1.2], [2.8, 0], [-2.8, 0], [0, 2.8], [0, -2.8], [4, 0], [-4, 0], [0, 4], [0, -4]];
        for (let j = 0; j < po.length; j++) {
          const Df = zd.D0 + plateDefs[k][0] + po[j][0], Lf = zd.lat[0] + pSide * plateDefs[k][1] * 0.55 + po[j][1];
          const q = P2(Df, Lf); const g = floorY(q[0], q[1]);
          if (Df > hazD0 - 1.2 && Df < hazD1 + 1.2) continue;
          if (Math.abs(g - (Y[0] - 1.12)) > 2.2) continue;      /* 시작 발판과 높이가 이어지는 평지에만 */
          if (!placeOk(q[0], q[1], 1.5, g + 0.3)) continue;
          chosen = { x: q[0], z: q[1], y: g }; break;
        }
        if (!chosen) { const q = P2(zd.D0 + plateDefs[k][0] + 2.5, zd.lat[0] + plateDefs[k][1] * 0.55); chosen = { x: q[0], z: q[1], y: floorY(q[0], q[1]) }; }
        const y = chosen.y;
        const pg = new THREE.Group(); pg.position.set(chosen.x, y, chosen.z);
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.45, 0.14, 22), toonTexMat(0xbfc6d6, 'stone', 1)); disc.position.y = 0.07; disc.receiveShadow = true; pg.add(disc);
        const ringMat = basicMat(th.glow, { transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
        const rr = new THREE.Mesh(new THREE.RingGeometry(0.72, 1.02, 22), ringMat); rr.rotation.x = -Math.PI / 2; rr.position.y = 0.15; pg.add(rr);
        const rune = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), basicMat(th.glow, { fog: false })); rune.position.y = 0.34; pg.add(rune);
        const gl = glowSprite(th.glow, 1.8, 0.3); gl.position.y = 0.4; pg.add(gl);
        parentForPoint(chosen.x, chosen.z).add(pg);
        pz.plates.push({ x: chosen.x, y: y + 0.14, z: chosen.z, on: false, group: pg, ringMat: ringMat, glow: gl, rune: rune });
      }
      /* 보물 플랫폼 + 다리 발판 3개(비활성) + 보물문 */
      const startPlat = route[0];
      const tD = zd.D0 + 0.5, tL = zd.lat[0] + pSide * 11.8;
      let ty = startPlat.baseY + 2.0, tp = null;
      for (let tt = 0; tt < 3 && !tp; tt++) { ty = startPlat.baseY + 2.0 + tt * 0.7; tp = placeFree(tD, tL, ty, 2.45, {}); }
      if (tp) {
        pz.treasurePlat = tp;
        let prevB = startPlat;
        for (let k = 0; k < 3; k++) {
          const f = (k + 1) / 4;
          const tx = startPlat.baseX + (tp.x - startPlat.baseX) * f, tz = startPlat.baseZ + (tp.z - startPlat.baseZ) * f;
          const by = startPlat.baseY + (tp.y - startPlat.baseY) * f + 0.15;
          let bp = null;
          const bo2 = [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8], [1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6], [1.2, 1.2], [1.2, -1.2], [-1.2, 1.2], [-1.2, -1.2], [2.4, 0], [-2.4, 0], [0, 2.4], [0, -2.4], [2.0, 1.6], [2.0, -1.6], [-2.0, 1.6], [-2.0, -1.6]];
          for (let j = 0; j < bo2.length; j++) {
            const cx2 = tx + bo2[j][0], cz2 = tz + bo2[j][1];
            const g2 = floorY(cx2, cz2);
            if (by < g2 + 0.9) continue;
            if (!placeOk(cx2, cz2, 1.35, by, prevB)) continue;
            const dd2 = Math.hypot(cx2 - prevB.baseX, cz2 - prevB.baseZ);
            if (dd2 > prevB.r + 1.35 + 2.3) continue;
            bp = addPlatObj({ x: cx2, z: cz2, y: by, r: 1.35, active: false, hidden: true, D: tD, L: tL, ph: 0.3 + k, puzzlePlank: pz.id });
            break;
          }
          if (!bp) bp = addPlatObj({ x: tx, z: tz, y: by, r: 1.35, active: false, hidden: true, D: tD, L: tL, ph: 0.3 + k, puzzlePlank: pz.id });
          prevB = bp;
          pz.bridge.push(bp);
        }
        const dirx = tp.x - startPlat.baseX, dirz = tp.z - startPlat.baseZ, dl = Math.hypot(dirx, dirz) || 1;
        const bxp = tp.x - (dirx / dl) * (tp.r - 0.15), bzp = tp.z - (dirz / dl) * (tp.r - 0.15);
        const brot = Math.atan2(dirx / dl, dirz / dl);
        const bgroup = new THREE.Group(); bgroup.position.set(bxp, tp.y, bzp); bgroup.rotation.y = brot;
        const bplane = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.6), basicMat(th.rim, { transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); bplane.position.y = 1.3; bgroup.add(bplane);
        parentForPoint(bxp, bzp).add(bgroup);
        const bcol = addBoxCollider(bxp, bzp, 1.75, 0.22, brot, tp.y - 0.5, tp.y + 3.2);
        pz.barrier = { group: bgroup, col: bcol };
        const ch = makeChestMesh(zone.theme, th.rim);
        ch.group.position.set(tp.x + 0.3, tp.y, tp.z + 0.2); ch.group.rotation.y = -0.4; parentForPoint(tp.x, tp.z).add(ch.group);
        const ccol = addCollider(tp.x + 0.3, tp.z + 0.2, 0.5, tp.y - 0.8, tp.y + 3);
        V.chests.push({ id: pz.id, zone: zone, x: tp.x + 0.3, y: tp.y, z: tp.z + 0.2, group: ch.group, lid: ch.lid, glow: ch.glow, col: ccol, opened: false, plat: tp, puzzle: pz.id, reward: 'life' });
      }
      V.puzzles.push(pz);
    }

    /* --- 필드 미니 챌린지 (룬 링 연속 통과) --- */
    if (zd.challenge) {
      const ch = { id: zone.id, zone: zone, name: (V.challengeMeta[zone.id] || {}).title || (zone.name + ' 룬 링'), start: { x: route[0].baseX, y: route[0].baseY, z: route[0].baseZ, r: 2.3 },
        rings: [], timeLimit: 22, state: (progress.v14.challenges && progress.v14.challenges[zone.id]) ? 'done' : 'idle', t: 0, idx: 0, cd: 0, color: th.glow };
      const ringIdxs = [1, 2, 3, 4, 5];
      const rg = new THREE.Group(); parentForPoint(route[3].baseX, route[3].baseZ).add(rg);
      for (let k = 0; k < ringIdxs.length; k++) {
        const pl = route[ringIdxs[k]];
        const rm = basicMat(th.glow, { transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
        const mesh = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.12, 8, 26), rm);
        mesh.position.set(pl.baseX, pl.baseY + 1.25, pl.baseZ);
        mesh.rotation.y = Math.atan2(ux, uz);
        mesh.visible = false;
        rg.add(mesh);
        ch.rings.push({ x: pl.baseX, y: pl.baseY + 1.25, z: pl.baseZ, mesh: mesh });
      }
      rg.visible = false; ch.ringGroup = rg;
      V.challenges.push(ch);
    }

    /* --- 부서지는 수정 군락(발판 위) · 항아리(땅) --- */
    {
      const pl = route[3];
      const off = -zd.chestSide * 1.15;
      const bx = pl.baseX + lx * off, bz = pl.baseZ + lz * off;
      if (pl.isStatic) {
        const g = new THREE.Group(); g.position.set(bx, pl.y, bz);
        const cm = toonMat(0x9fe8ff, { emissive: 0x3fb8f0, emissiveIntensity: 1.1 });
        const c1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.4, 0), cm); c1.scale.set(0.8, 1.7, 0.8); c1.position.y = 0.55; g.add(c1);
        const c2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), cm); c2.scale.set(0.8, 1.4, 0.8); c2.position.set(0.34, 0.3, 0.1); g.add(c2);
        const c3 = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), cm); c3.position.set(-0.3, 0.22, -0.12); g.add(c3);
        g.add(glowSprite(0x7fe8ff, 1.8, 0.4));
        parentForPoint(bx, bz).add(g);
        const col = addCollider(bx, bz, 0.42, pl.y - 0.6, pl.y + 2.4);
        V.breakables.push({ id: 'cr_' + zone.id, zoneObj: zone, zone: zone.id, kind: 'crystal', x: bx, y: pl.y, z: bz, mesh: g, col: col, alive: true });
      }
      /* 시작 지점 근처 땅 위 수정 군락 1개 */
      const go = [[2.8, 2.4], [-2.6, -2.2], [4.2, -2.6], [-4.0, 2.8], [5.4, 1.8], [-5.2, -1.8]];
      for (let k = 0; k < go.length; k++) {
        const Df = zd.D0 + 2.4 + go[k][0], Lf = zd.lat[0] + zd.chestSide * -1 * go[k][1] * 0.9;
        if (Df > hazD0 - 1.0 && Df < hazD1 + 1.0) continue;
        const q = P2(Df, Lf); const g = floorY(q[0], q[1]);
        if (!placeOk(q[0], q[1], 0.75, g + 0.4)) continue;
        const grp = new THREE.Group(); grp.position.set(q[0], g, q[1]);
        const cm = toonMat(0xb79bff, { emissive: 0x5a3fd0, emissiveIntensity: 1.0 });
        const c1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), cm); c1.scale.set(0.8, 1.8, 0.8); c1.position.y = 0.6; grp.add(c1);
        const c2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), cm); c2.scale.set(0.8, 1.4, 0.8); c2.position.set(0.36, 0.34, 0.08); grp.add(c2);
        grp.add(glowSprite(0xc59bff, 1.7, 0.35));
        parentForPoint(q[0], q[1]).add(grp);
        const col = addCollider(q[0], q[1], 0.4, g - 0.5, g + 2.2);
        V.breakables.push({ id: 'gc_' + zone.id, zoneObj: zone, zone: zone.id, kind: 'crystal', x: q[0], y: g, z: q[1], mesh: grp, col: col, alive: true });
        break;
      }
    }
    if (zd.bonfire) {
      const po = [[3.0, -2.2], [-2.4, 2.6], [4.6, 2.4], [-3.8, -2.8]];
      for (let k = 0; k < po.length; k++) {
        const Df = zd.D0 + 2.2 + po[k][0], Lf = zd.lat[0] + zd.chestSide * po[k][1];
        if (Df > hazD0 - 1.0 && Df < hazD1 + 1.0) continue;
        const q = P2(Df, Lf); const g = floorY(q[0], q[1]);
        if (!placeOk(q[0], q[1], 0.8, g + 0.4)) continue;
        const mesh = new THREE.Mesh(potGeo, toonTexMat(0xd9a074, 'wood', 1)); mesh.position.set(q[0], g, q[1]); mesh.castShadow = true; parentForPoint(q[0], q[1]).add(mesh);
        const col = addCollider(q[0], q[1], 0.34, g - 0.5, g + 2.2);
        V.breakables.push({ id: 'pot_' + zone.id, zoneObj: zone, zone: zone.id, kind: 'pot', x: q[0], y: g, z: q[1], mesh: mesh, col: col, alive: true });
        break;
      }
    }

    /* ---------- 랜드마크 ---------- */
    (function () {
      const lm = zd.landmark; if (!lm) return;
      let spot = null;
      const lo = [[0, 0], [0, 2.5], [0, -2.5], [3, 0], [-3, 0], [3, 2.5], [-3, 2.5], [3, -2.5], [-3, -2.5], [0, 5], [0, -5], [5, 0], [-5, 0], [5, 4], [-5, 4], [5, -4], [-5, -4], [0, 7.5], [0, -7.5], [7.5, 0], [-7.5, 0], [4, 6.2], [4, -6.2], [-4, 6.2], [-4, -6.2], [8, 6], [8, -6], [-8, 6], [-8, -6], [0, 10.5], [0, -10.5], [0, 14], [0, -14], [8, 10], [8, -10], [-8, 10], [-8, -10], [12, 8], [12, -8], [-12, 8], [-12, -8], [0, 18], [0, -18], [16, 0], [-16, 0]];
      for (let k = 0; k < lo.length; k++) {
        const Df = zd.landD + lo[k][0], Lf = zd.landL + lo[k][1];
        if (Df > hazD0 - 1.5 && Df < hazD1 + 1.5 && Math.abs(Lf - zone.hazL0) < zone.hazHW + 3.0) continue;   /* 위험 지대 안에는 세우지 않는다 */
        const q = P2(Df, Lf); const g = floorY(q[0], q[1]);
        if (!placeOk(q[0], q[1], 2.6, g + 1.6)) continue;
        spot = { x: q[0], z: q[1], y: g, D: Df, L: Lf }; break;
      }
      if (!spot) return;   /* 마땅한 자리가 없으면 세우지 않는다 */
      const G = new THREE.Group(); G.position.set(spot.x, spot.y, spot.z);
      const ry = Math.atan2(ux, uz) + 0.5; G.rotation.y = ry;
      const baseY = spot.y;
      const cR = Math.cos(ry), sR = Math.sin(ry);
      const addLmCol = function (lx2, lz2, r, h) { addCollider(spot.x + lx2 * cR + lz2 * sR, spot.z - lx2 * sR + lz2 * cR, r, baseY - 1.2, baseY + h); };
      if (lm === 'statue') {
        const st = toonTexMat(0xb9b3a2, 'stone', 2), stD = toonTexMat(0x8a846f, 'stone', 2), moss = toonMat(0x6fa87a);
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.3, 4.4), stD); plinth.position.y = 0.65; plinth.castShadow = true; G.add(plinth);
        const torso = new THREE.Mesh(new THREE.BoxGeometry(3.2, 6.4, 2.2), st); torso.position.set(-0.4, 4.2, 0); torso.rotation.z = 0.34; torso.castShadow = true; G.add(torso);
        const shoulder = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.5, 2.4), st); shoulder.position.set(-1.5, 6.9, 0); shoulder.rotation.z = 0.34; G.add(shoulder);
        const head = new THREE.Mesh(new THREE.SphereGeometry(1.35, 14, 10), st); head.position.set(-2.6, 8.0, 0); head.scale.set(1, 1.05, 0.9); G.add(head);
        const crownFrag = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 0.7, 6), toonMat(0xc9a25e)); crownFrag.position.set(-2.9, 9.2, 0); crownFrag.rotation.z = 0.4; G.add(crownFrag);
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.62, 4.2, 8), st); arm.position.set(2.3, 1.4, 1.4); arm.rotation.z = Math.PI / 2 - 0.2; arm.rotation.y = 0.4; G.add(arm);
        for (let k = 0; k < 5; k++) { const ms = new THREE.Mesh(new THREE.SphereGeometry(0.5 + (k % 2) * 0.2, 8, 6), moss); ms.position.set(-2 + k * 0.9, 1.35, 1.6 + (k % 3) * 0.3); ms.scale.y = 0.4; G.add(ms); }
        const gl = glowSprite(0x9fe8ff, 4.2, 0.36); gl.position.set(-0.4, 4.4, 1.3); G.add(gl);
        const rune = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.25, 20), basicMat(0x9fe8ff, { transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide })); rune.position.set(-0.4, 4.6, 1.35); G.add(rune);
        parentForPoint(spot.x, spot.z).add(G);
        addBoxCollider(spot.x, spot.z, 3.3, 2.3, ry, baseY - 1.2, baseY + 9);
        animators.push(function (t) { rune.material.opacity = 0.5 + 0.3 * Math.sin(t * 2.2); gl.material.opacity = 0.28 + 0.12 * Math.sin(t * 2.2); });
      } else if (lm === 'frozenArch') {
        const ice = toonMat(0xbfe6ff, { emissive: 0x5ab8f0, emissiveIntensity: 0.35 }), iceD = toonMat(0x8fc4e8);
        for (let s = -1; s <= 1; s += 2) {
          const pil = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.35, 9.5, 8), s < 0 ? ice : iceD); pil.position.set(s * 4.2, 4.75, 0); pil.castShadow = true; G.add(pil);
          const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.9, 0), ice); cap.scale.set(0.8, 1.8, 0.8); cap.position.set(s * 4.2, 10.3, 0); G.add(cap);
          addLmCol(s * 4.2, 0, 1.4, 10.5);
        }
        const arch = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.75, 8, 20, Math.PI), ice); arch.position.y = 9.5; arch.castShadow = true; G.add(arch);
        const gl = glowSprite(0x8fe0ff, 5.0, 0.32); gl.position.set(0, 11.2, 0); G.add(gl);
        for (let k = 0; k < 4; k++) { const sh = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), ice); sh.scale.set(0.7, 2.0, 0.7); sh.position.set(-2.2 + k * 1.45, 0.5, 1.9 - (k % 2) * 0.8); G.add(sh); }
        parentForPoint(spot.x, spot.z).add(G);
      } else if (lm === 'volcanoHorns') {
        const obs = toonTexMat(0x2a2034, 'obsidian', 1.5, { emissive: 0x3a1040, emissiveIntensity: 0.25 }), lavaM = basicMat(0xff7a2a, { fog: false });
        for (let s = -1; s <= 1; s += 2) {
          const horn = new THREE.Mesh(new THREE.ConeGeometry(1.5, 11, 7), obs); horn.position.set(s * 3.6, 5.5, 0); horn.rotation.z = -s * 0.24; horn.castShadow = true; G.add(horn);
          const crack = new THREE.Mesh(new THREE.BoxGeometry(0.35, 6.5, 0.2), lavaM); crack.position.set(s * 3.6, 3.6, 1.2); crack.rotation.z = -s * 0.24; G.add(crack);
          addLmCol(s * 3.6, 0, 1.55, 11);
        }
        const center = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), lavaM); center.scale.set(0.9, 1.6, 0.9); center.position.y = 4.4; G.add(center);
        const gl = glowSprite(0xff7a2a, 5.0, 0.4); gl.position.set(0, 4.4, 0); G.add(gl);
        parentForPoint(spot.x, spot.z).add(G);
        animators.push(function (t) { center.rotation.y = t * 0.7; center.position.y = 4.4 + Math.sin(t * 1.8) * 0.25; gl.material.opacity = 0.32 + 0.12 * Math.sin(t * 3.1); });
      } else if (lm === 'windmill') {
        const mar = toonTexMat(0xdfe6f5, 'marble', 1.5), goldM = toonMat(0xffd56a, { emissive: 0x6b4a12, emissiveIntensity: 0.4 });
        for (let s = -1; s <= 1; s += 2) { const p = new THREE.Mesh(new THREE.BoxGeometry(1.3, 8.4, 1.3), mar); p.position.set(s * 3.4, 4.2, 0); p.castShadow = true; G.add(p); const c = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.4, 1.7), goldM); c.position.set(s * 3.4, 8.5, 0); G.add(c); addLmCol(s * 3.4, 0, 1.05, 9); }
        const beam = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.7, 0.9), mar); beam.position.y = 8.6; G.add(beam);
        const hub = new THREE.Group(); hub.position.set(0, 8.6, 0.75);
        const hubC = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.6, 10), goldM); hubC.rotation.x = Math.PI / 2; hub.add(hubC);
        for (let k = 0; k < 4; k++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(0.55, 5.4, 0.12), basicMat(0xeaf4ff, { fog: false, transparent: true, opacity: 0.92 })); bl.position.y = 2.7; const holder = new THREE.Group(); holder.rotation.z = k * Math.PI / 2; holder.add(bl); hub.add(holder); }
        G.add(hub);
        const gl = glowSprite(0xffe08a, 4.0, 0.32); gl.position.set(0, 8.6, 0); G.add(gl);
        parentForPoint(spot.x, spot.z).add(G);
        animators.push(function (t) { hub.rotation.z = t * 0.9; });
      } else if (lm === 'coralArch') {
        const cr = toonMat(0xff8fb8, { emissive: 0x7a2a4a, emissiveIntensity: 0.35 }), cr2 = toonMat(0x3fe0d8, { emissive: 0x1a7a78, emissiveIntensity: 0.4 });
        for (let s = -1; s <= 1; s += 2) { const pil = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.5, 7.5, 8), s < 0 ? cr : cr2); pil.position.set(s * 4.2, 3.75, 0); pil.castShadow = true; G.add(pil); for (let b = 0; b < 3; b++) { const br = new THREE.Mesh(new THREE.ConeGeometry(0.4, 2.4, 6), s < 0 ? cr2 : cr); br.position.set(s * 4.2 + (b - 1) * 0.8, 6.6 + (b % 2) * 0.6, 0.4); br.rotation.z = (b - 1) * 0.5; G.add(br); } addLmCol(s * 4.2, 0, 1.55, 8); }
        const arch = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.85, 8, 20, Math.PI), cr); arch.position.y = 7.2; arch.castShadow = true; G.add(arch);
        const gl = glowSprite(0x6fffe0, 5.2, 0.34); gl.position.set(0, 10.2, 0); G.add(gl);
        for (let k = 0; k < 5; k++) {
          const jf = new THREE.Group();
          const cap = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 8, 0, TAU2, 0, Math.PI * 0.55), basicMat(0x8fffe8, { transparent: true, opacity: 0.85, fog: false })); jf.add(cap);
          for (let tt = 0; tt < 4; tt++) { const tn = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.03, 0.9, 5), basicMat(0xbffcf6, { transparent: true, opacity: 0.7, fog: false })); tn.position.set((tt - 1.5) * 0.18, -0.6, 0.1); jf.add(tn); }
          const jg = glowSprite(0x6fffe0, 2.2, 0.4); jf.add(jg);
          jf.position.set(-5 + k * 2.5, 11.5 + (k % 2) * 1.6, -1.2 + (k % 3) * 1.2);
          G.add(jf); const jb = jf.position.y, ph = k * 1.3;
          animators.push(function (t) { jf.position.y = jb + Math.sin(t * 1.4 + ph) * 0.55; jf.rotation.y = t * 0.5 + ph; });
        }
        parentForPoint(spot.x, spot.z).add(G);
      } else if (lm === 'obelisk') {
        const sd = toonTexMat(0xe0c68a, 'sand', 1.2), gd = toonMat(0xffd05a, { emissive: 0x6b4a12, emissiveIntensity: 0.45 });
        const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.0, 3.2), sd); base.position.y = 0.5; base.castShadow = true; G.add(base);
        const ob = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.3, 11.5, 4, 1), sd); ob.rotation.y = Math.PI / 4; ob.position.y = 6.6; ob.castShadow = true; G.add(ob);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.68, 1.5, 4), gd); tip.rotation.y = Math.PI / 4; tip.position.y = 13.1; G.add(tip);
        const gl = glowSprite(0xffd27a, 4.6, 0.4); gl.position.set(0, 13.4, 0); G.add(gl);
        const runeM = basicMat(0xffe08a, { transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
        for (let k = 0; k < 3; k++) { const rr = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 1.4), runeM); rr.position.set(0, 5.2 + k * 2.1, 0.92 - k * 0.075); G.add(rr); }
        const trunkM = toonMat(0x9a7a4a), leafM = toonMat(0x4fb86a, { side: THREE.DoubleSide });
        for (let k = 0; k < 3; k++) {
          const a = k * 2.2 + 0.6, px = Math.cos(a) * 5.4, pz = Math.sin(a) * 5.4;
          const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.32, 5.2, 6), trunkM); tr.position.set(px, 2.6, pz); tr.rotation.z = 0.12 * (k % 2 ? 1 : -1); tr.castShadow = true; G.add(tr);
          for (let l = 0; l < 5; l++) { const lf = new THREE.Mesh(new THREE.ConeGeometry(0.36, 2.4, 4), leafM); lf.position.set(px + Math.cos(l * 1.257) * 0.95, 5.3, pz + Math.sin(l * 1.257) * 0.95); lf.rotation.z = Math.cos(l * 1.257) * 1.15; lf.rotation.x = -Math.sin(l * 1.257) * 1.15; lf.scale.set(0.5, 1, 1); G.add(lf); }
          addLmCol(px, pz, 0.45, 5.5);
        }
        const pool = new THREE.Mesh(new THREE.CircleGeometry(3.2, 22), basicMat(0x3fb8d8, { transparent: true, opacity: 0.6, fog: false })); pool.rotation.x = -Math.PI / 2; pool.position.set(-0.5, 0.06, 0.5); G.add(pool);
        parentForPoint(spot.x, spot.z).add(G);
        addLmCol(0, 0, 1.55, 13.5);
        animators.push(function (t) { gl.material.opacity = 0.3 + 0.14 * Math.sin(t * 2.4); });
      } else if (lm === 'giantMushroom') {
        const trunkM = toonMat(0x6f5a8e), capM = toonMat(0xb79bff, { emissive: 0x6a3fe0, emissiveIntensity: 0.65 }), spM = basicMat(0x8fffe0, { fog: false });
        const tr = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.75, 8.2, 12), trunkM); tr.position.y = 4.1; tr.castShadow = true; G.add(tr);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(5.0, 22, 12, 0, TAU2, 0, Math.PI * 0.52), capM); cap.scale.set(1, 0.42, 1); cap.position.y = 7.7; cap.castShadow = true; G.add(cap);
        for (let k = 0; k < 7; k++) { const a = k / 7 * TAU2; const sp = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), spM); sp.scale.y = 0.3; sp.position.set(Math.cos(a) * 3.3, 9.0 + Math.sin(a * 2) * 0.16, Math.sin(a) * 3.3); G.add(sp); }
        const gl = glowSprite(0xc59bff, 6.5, 0.4); gl.position.y = 9.6; G.add(gl);
        for (let k = 0; k < 3; k++) { const a = k * 2.1 + 0.4; const sm = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 1.2, 8), trunkM); sm.position.set(Math.cos(a) * 4.4, 0.6, Math.sin(a) * 4.4); G.add(sm); const sc = new THREE.Mesh(new THREE.SphereGeometry(1.15, 12, 8, 0, TAU2, 0, Math.PI * 0.5), capM); sc.scale.set(1, 0.45, 1); sc.position.set(Math.cos(a) * 4.4, 1.1, Math.sin(a) * 4.4); G.add(sc); addLmCol(Math.cos(a) * 4.4, Math.sin(a) * 4.4, 0.4, 1.6); }
        parentForPoint(spot.x, spot.z).add(G);
        addLmCol(0, 0, 1.85, 9.5);
        animators.push(function (t) { cap.rotation.y = Math.sin(t * 0.4) * 0.08; gl.material.opacity = 0.3 + 0.14 * Math.sin(t * 1.9); });
      } else if (lm === 'clockGear') {
        const br = toonTexMat(0xc9a25e, 'brass', 1.5, { emissive: 0x4a3408, emissiveIntensity: 0.3 }), brD = toonMat(0x6e5326);
        for (let s = -1; s <= 1; s += 2) { const p = new THREE.Mesh(new THREE.BoxGeometry(1.2, 8.6, 1.2), br); p.position.set(s * 3.9, 4.3, 0); p.castShadow = true; G.add(p); addLmCol(s * 3.9, 0, 0.95, 9); }
        const top = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.8, 1.4), br); top.position.y = 8.6; G.add(top);
        const gearG = new THREE.Group(); gearG.position.set(0, 5.6, 0.2);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(2.7, 0.5, 8, 22), br); gearG.add(rim);
        for (let k = 0; k < 10; k++) { const a = k / 10 * TAU2; const th2 = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.55), br); th2.position.set(Math.cos(a) * 3.2, Math.sin(a) * 3.2, 0); th2.rotation.z = a; gearG.add(th2); }
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.8, 12), brD); hub.rotation.x = Math.PI / 2; gearG.add(hub);
        G.add(gearG);
        const pend = new THREE.Group(); pend.position.set(0, 8.1, 0.75);
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.6, 6), brD); rod.position.y = -1.8; pend.add(rod);
        const wt = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.35, 16), br); wt.rotation.x = Math.PI / 2; wt.position.y = -3.7; pend.add(wt);
        G.add(pend);
        const gl = glowSprite(0xffc860, 4.6, 0.34); gl.position.set(0, 5.6, 0); G.add(gl);
        parentForPoint(spot.x, spot.z).add(G);
        animators.push(function (t) { gearG.rotation.z = t * 0.55; pend.rotation.z = Math.sin(t * 1.7) * 0.32; });
      }
      zone.landmarkPos = spot;
    })();
  }

  /* 상자/퍼즐 초기 상태 동기화 */
  const pr0 = v14EnsurePr();
  V.chests.forEach(function (c) { if (pr0.chests[c.id]) { c.opened = true; if (c.lid) c.lid.rotation.x = -1.15; if (c.glow) c.glow.material.opacity = 0.08; if (c.col) c.col.off = true; } });
  V.breakables.forEach(function (b) { if (pr0.broken[b.id]) { b.alive = false; if (b.mesh) b.mesh.visible = false; if (b.col) b.col.off = true; } });
  V.puzzles.forEach(function (pz) { if (pr0.puzzles[pz.id]) { pz.solved = true; pz.bridge.forEach(function (bp) { bp.active = true; if (bp.group) bp.group.visible = true; }); if (pz.barrier) { if (pz.barrier.col) pz.barrier.col.off = true; if (pz.barrier.group) pz.barrier.group.visible = false; } } });
})();

/* ------------------------------ world population ------------------------------ */
const slimeDefs = [
  /* v11: 초반 구역(중앙 섬: 속삭임의 초원·길목·수정 협곡·등대 성채) 개체 수 19 → 9 (약 47%) · 서로 겹치지 않게 간격 확대 */
  // 속삭임의 초원 (마을 외곽 남쪽 — 4마리, 간격 24u 이상)
  [12.0, 92.0, 1.0, 0x4fdcae], [-30.0, 84.0, 1.0, 0x62e0c0], [42.0, 74.0, 1.1, 0x62e0c0], [-46.0, 66.0, 0.9, 0x7fd0ff],
  // 등대 성채로 가는 길목 (1마리)
  [44.0, -14.0, 1.0, 0x4fdcae],
  // 수정 협곡 (수정 슬라임 — 2마리)
  [-70.0, 28.0, 1.15, 0xa7e6ff], [-62.0, 12.0, 1.2, 0xc9b0ff],
  // 등대 성채 (해안 슬라임 — 2마리)
  [66.0, -40.0, 1.1, 0x7fd0ff], [44.0, -60.0, 1.05, 0x8ad8ff],
  // v4: 서리봉 설산 (눈 슬라임) · 잿빛 화산 (불꽃 슬라임) · 천공의 고원 (구름 슬라임)
  [-16, -238, 1.1, 0xcfefff], [14, -252, 1.15, 0x9fd8ff], [-10, -304, 1.05, 0xdff4ff],
  [248, 100, 1.1, 0xff8a4a], [318, 146, 1.15, 0xff6a3a], [302, 76, 1.05, 0xffa050],
  [SKY.x + 12, SKY.z + 22, 1.1, 0xdff2ff], [SKY.x - 14, SKY.z - 18, 1.05, 0xbfe6ff],
  /* v5: new themed biomes */
  [-168, 360, 1.1, 0x5fe6d8], [-198, 398, 1.15, 0x7fd8ff], [-162, 412, 1.05, 0x8fffe0],
  [168, 360, 1.1, 0xf0d27a], [198, 398, 1.15, 0xe4b45a], [162, 412, 1.05, 0xffe08a],
  [-360, -168, 1.1, 0xc79bff], [-398, -166, 1.15, 0x7de8c8], [-410, -196, 1.05, 0xb79bff],
  [360, -168, 1.1, 0xd9b36a], [398, -166, 1.15, 0xbfa070], [410, -196, 1.05, 0xe0b05a]
];
slimeDefs.forEach(function (d) { makeSlime(d[0], d[1], { scale: d[2], color: d[3] }); });
/* v6: 바람의 마을 훈련장 — 플레이어를 때리지 않는 훈련용 목인(허수아비) 2기 */
const TRAIN_DUMMIES = [makeDummy(22.5, 55.0, 0.5, '훈련용 허수아비 A'), makeDummy(28.5, 57.5, -0.4, '훈련용 허수아비 B')];

const guardianDefs = [
  /* v11: 초반 수호자 8 → 4 (50%) · 중앙 섬 1 + 수정 협곡 1 + 등대 성채 2(정예 발드란 포함), 간격 14u 이상 */
  { x: -30.0, z: -26.0 },                                                              // 중앙 섬 (별빛 제단 길목 서쪽)
  { x: -60.0, z: 38.0 },                                                              // 수정 협곡
  { x: 45.5, z: -37.0 }, { x: 56.0, z: -50.0, elite: true, named: '등대 성채의 정예 기사 · 발드란' },   // 등대 성채(남동쪽) + 정예 기사 (1차 봉인 수호자)
  /* v4: 서리봉 설산 유적 — 동결 수호자 */
  { x: -28.0, z: -272.0, variant: 'frost' }, { x: 28.0, z: -298.0, variant: 'frost' },
  { x: -34.0, z: -252.0, variant: 'frost', named: '동결 수호자 · 서리 파수꾼' },
  /* v4: 잿빛 화산 — 용암 골렘 · 화염 기사 */
  { x: 262.0, z: 90.0, variant: 'lava' }, { x: 326.0, z: 126.0, variant: 'lava' },
  { x: 330.0, z: 120.0, variant: 'lava', named: '용암 골렘 · 마그마 콜로서스' },
  { x: 256.0, z: 120.0, variant: 'flame' }, { x: 310.0, z: 74.0, variant: 'flame' },
  /* v4: 천공의 고원 & 부유 신전 — 천공 수호병 */
  { x: SKY.x + 18, z: SKY.z - 10, variant: 'sky' }, { x: SKY.x - 20, z: SKY.z + 16, variant: 'sky' },
  { x: SKY.x + 6, z: SKY.z - 6, variant: 'sky', plat: SKY_PLATFORMS[0] },
  { x: SKY.x - 31, z: SKY.z, variant: 'sky', plat: SKY_PLATFORMS[1] },
  { x: SKY.x + 31, z: SKY.z + 2, variant: 'sky', plat: SKY_PLATFORMS[2], named: '천공 수호병 · 하늘의 간수' },
  /* v5: 심연 산호 해구 — 심해 전사 · 어인 */
  { x: -204.0, z: 414.0, variant: 'deep' }, { x: -152.0, z: 374.0, variant: 'fishman' },
  { x: -224.0, z: 372.0, variant: 'deep', named: '심해 전사장 · 아비소스' },
  /* v5: 황금 사막 — 미라 · 스카라브 수호병 */
  { x: 204.0, z: 414.0, variant: 'mummy' }, { x: 152.0, z: 374.0, variant: 'scarab' },
  { x: 224.0, z: 372.0, variant: 'mummy', named: '고대 미라 제사장 · 케프리' },
  /* v5: 형광 버섯 환상숲 — 포자 정령 · 버섯 골렘 */
  { x: -409.0, z: -151.0, variant: 'spore' }, { x: -357.0, z: -189.0, variant: 'mushgolem' },
  { x: -429.0, z: -193.0, variant: 'spore', named: '포자 정령 · 루미나' },
  /* v5: 고대 시계탑 유적 — 기계 골렘 · 시계태엽 기사 */
  { x: 409.0, z: -151.0, variant: 'gear' }, { x: 357.0, z: -189.0, variant: 'clockknight' },
  { x: 429.0, z: -193.0, variant: 'clockknight', named: '태엽 기사단장 · 크로노스' }
];
guardianDefs.forEach(function (g) { if (Math.hypot(g.x - SKY.x, g.z - SKY.z) > 60) { const p = wmScale(g.x, g.z); g.x = p[0]; g.z = p[1]; } });
guardianDefs.forEach(function (g) { const sp = safeSpawnPos(g.x, g.z); makeGuardian(sp[0], sp[1], { elite: !!g.elite, variant: g.variant, named: g.named, plat: g.plat }); });

/* v4: 서리 늑대 (frost wolves) */
[[-26, -252], [24, -258], [-36, -270], [34, -276], [-20, -312], [22, -318], [-40, -300], [40, -304]].map(function (q) { return wmScale(q[0], q[1]); }).forEach(function (w) { const sp = safeSpawnPos(w[0], w[1]); makeWolf(sp[0], sp[1], {}); });
makeWolf(-44.0, -396.2, { named: '서리 늑대 우두머리 · 프로스트팽' });

/* v4: four bosses — Arkas (central) + the three new biome guardians */
const boss = makeBoss(ARENA.x, ARENA.z, { type: 'arkas' });
const bossFrost = makeBoss(FROST.x, FROST.z, { type: 'frost' });
const bossLava = makeBoss(VOLCANO.x, VOLCANO.z, { type: 'lava' });
const bossSky = makeBoss(SKY.x, SKY.z, { type: 'sky', plat: SKY_PLATFORMS[0] });
/* v5: four new themed bosses — Kraken, Sun Lord, Forest King, Automaton Lord */
const bossCoral = makeBoss(CORAL.x, CORAL.z, { type: 'kraken' });
const bossDesert = makeBoss(DESERT.x, DESERT.z, { type: 'sunlord' });
const bossShroom = makeBoss(MUSH.x, MUSH.z, { type: 'forestking' });
const bossClock = makeBoss(CLOCK.x, CLOCK.z, { type: 'automaton' });
const BOSSES = [boss, bossFrost, bossLava, bossSky, bossCoral, bossDesert, bossShroom, bossClock];

/* ============================================================================
   v13: 던전 진행형 보스 봉인 — 「수호 몹 3마리 → 봉인 등불 3개 → 보스방 결계 해제」 (포켓몬 체육관식)
   · 7개 성소 던전 + 등대 성채 + 별빛 제단: 보스방 입구에 결계 게이트(collider + 시각 배리어 + 룬 등불 3 + 개수 배지)
   · 각 게이트 앞 회랑/길목에 수호 몹 3마리 — 모두 처치해야 게이트가 열리고 보스가 깨어난다
   · 몹을 잡을 때마다 빛의 영혼이 게이트로 날아가 등불 하나가 켜지고, 마지막 처치 시 해제 연출 + 요정이 보스방을 가리킨다
   · 처치 기록은 progress.guardKills / progress.gates 에 저장되어 재접속·부활 후에도 유지된다 */
const GATE_ZONES = [];
const GATE_SOULS = [];
const GATE_OF_BOSS = { arkas: 'arena', frost: 'frost', lava: 'volcano', sky: 'sky', kraken: 'coral', sunlord: 'desert', forestking: 'mushroom', automaton: 'clock' };
function gateZoneOf(key) { for (let i = 0; i < GATE_ZONES.length; i++) if (GATE_ZONES[i].key === key) return GATE_ZONES[i]; return null; }
function gateRemaining(gz) { let n = 0; for (let i = 0; i < gz.guards.length; i++) { const e = gz.guards[i]; if (!progress.guardKills[e.gateGuardId]) n++; } return n; }
function gateCleared(gz) { return !!progress.gates[gz.key]; }
function bossGateLocked(e) { if (!e || !e.cfg) return false; const gz = gateZoneOf(GATE_OF_BOSS[e.cfg.key] || ''); return !!(gz && !gateCleared(gz)); }
function gateLanternWorld(gz, i) {
  const lx = (i - ((gz.vis ? gz.vis.lanterns.length : 3) - 1) / 2) * 1.9;
  return new THREE.Vector3(gz.x + Math.cos(gz.ry) * lx, gz.y + gz.h + 0.62, gz.z - Math.sin(gz.ry) * lx);
}
(function buildBossGates() {
  const VAR = { frost: ['frost', 'frost'], volcano: ['lava', 'flame'], coral: ['deep', 'fishman'], desert: ['mummy', 'scarab'], mushroom: ['spore', 'mushgolem'], clock: ['gear', 'clockknight'], sky: ['sky', 'sky'] };
  const SLIME_COL = { frost: 0xcfefff, volcano: 0xff8a4a, coral: 0x5fe6d8, desert: 0xf0d27a, mushroom: 0xc79bff, clock: 0xd9b36a };
  const ACCENT = { frost: 0x7fd8ff, volcano: 0xff8a4a, coral: 0x3fe0d8, desert: 0xffc24a, mushroom: 0xb79bff, clock: 0xffc860, sky: 0xffe08a, citadel: 0x9fc8ff, arena: 0xffd86b };

  function drawGateBadge(gz) {
    const v = gz.vis; if (!v) return;
    const tot = gz.guards.length, done = tot - gateRemaining(gz);
    const c = v.bcan, g = c.getContext('2d');
    g.clearRect(0, 0, 256, 88);
    g.fillStyle = gateCleared(gz) ? 'rgba(10,34,26,0.82)' : 'rgba(24,10,8,0.82)';
    g.strokeStyle = gateCleared(gz) ? 'rgba(130,255,190,0.95)' : 'rgba(255,170,95,0.95)'; g.lineWidth = 6;
    if (g.roundRect) { g.beginPath(); g.roundRect(5, 6, 246, 76, 34); g.fill(); g.stroke(); } else { g.fillRect(5, 6, 246, 76); g.strokeRect(5, 6, 246, 76); }
    g.fillStyle = gateCleared(gz) ? '#c8ffe2' : '#ffe3a6'; g.font = 'bold 38px Pretendard, "Noto Sans CJK KR", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(gateCleared(gz) ? '봉인 해제!' : ('수호 몹 ' + done + ' / ' + tot), 128, 46);
    v.btex.needsUpdate = true;
  }
  /* v13: 봉인 결계 문양 텍스처 (격자 다이아 + 룬 + 흐르는 기운) — 평면만으로도 '막힌 결계'임이 한눈에 보이게 */
  const sealTex = (function () {
    const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d');
    g.fillStyle = '#04070c'; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 12; i++) {
      g.strokeStyle = 'rgba(255,255,255,' + (0.10 + (i % 3) * 0.07) + ')'; g.lineWidth = 2 + (i % 2) * 2;
      g.beginPath(); for (let y = 0; y <= 128; y += 8) { const x = i * 11 + 5 + Math.sin(y * 0.08 + i) * 4; if (y === 0) g.moveTo(x, y); else g.lineTo(x, y); } g.stroke();
    }
    g.strokeStyle = 'rgba(255,255,255,0.42)'; g.lineWidth = 2;
    for (let k = -128; k <= 128; k += 32) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 128, 128); g.stroke(); g.beginPath(); g.moveTo(k, 128); g.lineTo(k + 128, 0); g.stroke(); }
    g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(64, 24); g.lineTo(98, 64); g.lineTo(64, 104); g.lineTo(30, 64); g.closePath(); g.stroke();
    g.beginPath(); g.arc(64, 64, 15, 0, Math.PI * 2); g.stroke();
    const tx = new THREE.CanvasTexture(c); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(4, 1.4); return tx;
  })();
  function makeGateVisual(gz, decoOnly) {
    /* v13: 던전(400u 밖)의 게이트는 바이옴 그룹에 넣어야 컬링되지 않는다 (staticRoot 는 원점 200u 밖에서 숨겨짐) */
    const G = new THREE.Group(); G.position.set(gz.x, gz.y, gz.z); G.rotation.y = gz.ry; parentForPoint(gz.x, gz.z).add(G);
    const w = gz.halfW * 2, h = gz.h;
    const matP = new THREE.MeshBasicMaterial({ color: gz.accent, map: sealTex, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), matP); plane.position.y = h / 2; plane.renderOrder = 5; G.add(plane);
    const matB = new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const bars = [];
    for (let i = 0; i < 5; i++) {
      const bx = (i / 4 - 0.5) * (w - 0.7);
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.15, h, 0.15), matB); b.position.set(bx, h / 2, 0); b.renderOrder = 6; G.add(b); bars.push(b);
    }
    for (let k = 0; k < 2; k++) { const hb = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, 0.14), matB); hb.position.set(0, h * (0.33 + k * 0.34), 0); hb.renderOrder = 6; G.add(hb); bars.push(hb); }
    const edge = new THREE.Mesh(new THREE.BoxGeometry(w, 0.3, 0.34), matB); edge.position.y = h; edge.renderOrder = 6; G.add(edge);
    if (decoOnly) { plane.visible = false; edge.visible = false; for (let i = 0; i < bars.length; i++) bars[i].visible = false; }
    /* 룬 등불 3개 — 게이트 상단 위에 떠 있다 (처치할 때마다 하나씩 점등) */
    const lanterns = [];
    for (let i = 0; i < 3; i++) {
      const lx = (i - 1) * 1.9;
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), new THREE.MeshBasicMaterial({ color: 0x3a3f52, fog: false }));
      m.position.set(lx, h + 0.62, 0); G.add(m);
      const gl = glowSprite(gz.accent, 2.1, 0.0); gl.position.copy(m.position); G.add(gl);
      lanterns.push({ mesh: m, glow: gl, lit: false });
    }
    const bcan = document.createElement('canvas'); bcan.width = 256; bcan.height = 88;
    const btex = new THREE.CanvasTexture(bcan); btex.needsUpdate = true;
    const badge = new THREE.Sprite(new THREE.SpriteMaterial({ map: btex, transparent: true, depthWrite: false, fog: false }));
    badge.scale.set(3.6, 1.24, 1); badge.position.set(0, h + 1.9, 0); G.add(badge);
    if (decoOnly) { plane.visible = false; edge.visible = false; for (let i = 0; i < bars.length; i++) bars[i].visible = false; }
    gz.vis = { group: G, plane: plane, matP: matP, bars: bars, matB: matB, edge: edge, lanterns: lanterns, badge: badge, bcan: bcan, btex: btex, fade: 1, clearedFx: false, decoOnly: !!decoOnly, barsOff: !!decoOnly, edgeOff: !!decoOnly };
    drawGateBadge(gz);
    return G;
  }
  function createGateZone(cfg) {
    const gz = { key: cfg.key, name: cfg.name, x: cfg.x, z: cfg.z, y: cfg.y, ry: cfg.ry, halfW: cfg.halfW, h: cfg.h, accent: cfg.accent, guards: [], col: cfg.col || null, vis: null };
    GATE_ZONES.push(gz);
    if (!cfg.noVisual) {
      if (cfg.visualPos) {
        /* 외부 게이트(등대 성채/별빛 제단)는 기존 문 위에 등불·배지 장식만 얹는다 */
        gz.x = cfg.visualPos[0]; gz.z = cfg.visualPos[1];
      }
      if (!cfg.noVisual) makeGateVisual(gz, cfg.decoOnly);
      if (cfg.visualPos) { gz.x = cfg.x; gz.z = cfg.z; }
    }
    cfg.guards.forEach(function (q, i) {
      let e;
      if (q.kind === 'slime') e = makeSlime(q.x, q.z, Object.assign({}, q.opts || {}, { noRespawn: true }));
      else e = makeGuardian(q.x, q.z, q.opts || {});
      e.gateZone = gz; e.gateGuardId = gz.key + ':' + i;
      gz.guards.push(e);
      if (progress.guardKills[e.gateGuardId]) { e.alive = false; e.group.visible = false; if (e.kind === 'slime') e.noRespawn = true; }
    });
    refreshGateZone(gz);
    return gz;
  }
  function refreshGateZone(gz) {
    const tot = gz.guards.length || 3, rem = gateRemaining(gz), done = tot - rem, cleared = gateCleared(gz);
    const killedVisual = cleared ? gz.vis ? gz.vis.lanterns.length : 0 : done;
    if (gz.vis) {
      for (let i = 0; i < gz.vis.lanterns.length; i++) {
        const L = gz.vis.lanterns[i];
        L.lit = i < Math.ceil(killedVisual / Math.max(1, tot) * gz.vis.lanterns.length) || cleared;
        if (L.lit) { L.mesh.material.color.setHex(0xfff0b0); L.glow.material.opacity = 0.8; }
        else { L.mesh.material.color.setHex(0x3a3f52); L.glow.material.opacity = 0; }
      }
      drawGateBadge(gz);
    }
  }
  window.__gateRefresh = refreshGateZone;

  /* --- ① 7개 성소 던전: 입구 결계 + 회랑 수호 몹 3마리 --- */
  DUNGEON_DEFS.forEach(function (d) {
    const isSky = d.id === 'sky';
    const gr = isSky ? d.r - 2.8 : d.r - 0.2;
    const ex = d.cx + d.dx * gr, ez = d.cz + d.dz * gr;
    const ry = Math.atan2(-d.dx, -d.dz);
    const gy = isSky ? d.platY : floorY(ex, ez);
    const lx = -d.dz, lz = d.dx;
    const yMin = isSky ? d.platY - 3 : undefined, yMax = isSky ? d.platY + 6 : undefined;
    const col = addBoxCollider(ex, ez, 4.6, 0.45, ry, yMin, yMax);
    const guards = [];
    if (isSky) {
      const plat = SKY_PLATFORMS[0];
      [[-3.0, 1.5], [0, 2.2], [3.0, 1.5]].forEach(function (q) {
        guards.push({ kind: 'guardian', x: ex + d.dx * q[1] + lx * q[0], z: ez + d.dz * q[1] + lz * q[0], opts: { variant: 'sky', plat: plat } });
      });
    } else {
      const v = VAR[d.id] || ['stone', 'stone'];
      /* 수호 몹 3마리: 입구 회랑(또는 길목)에서 발 높이가 게이트와 이어지는 자리를 골라 배치한다.
         (사막 피라미드·시계탑처럼 입구 앞에 구덩이/다리가 있는 던전은 자동으로 게이트 가까이로 당겨온다) */
      const want = [
        { kind: 'guardian', dd: 5.4, lat: -1.7, opts: { variant: v[0] } },
        { kind: 'slime', dd: 9.0, lat: 1.6, opts: { scale: 1.15, color: SLIME_COL[d.id] || 0x4fdcae } },
        { kind: 'guardian', dd: 12.6, lat: -1.3, opts: { variant: v[1] } }
      ];
      const placed = [];
      want.forEach(function (w, wi) {
        let chosen = null;
        const ddTries = [w.dd, w.dd - 1.6, w.dd - 3.2, w.dd - 4.6, w.dd - 6.0, 2.4, 3.8];
        const latTries = [w.lat, w.lat * 0.55, w.lat * 0.25, 0];
        outer: for (let a = 0; a < ddTries.length; a++) {
          for (let b = 0; b < latTries.length; b++) {
            const dd = ddTries[a], lat = latTries[b];
            if (dd < 1.6) continue;
            const qx = ex + d.dx * dd + lx * lat, qz = ez + d.dz * dd + lz * lat;
            const fy = floorY(qx, qz);
            if (Math.abs(fy - gy) > 0.9) continue;                     /* 구덩이/절벽/물 밖으로 떨어지는 자리는 제외 */
            if (colliderPenetration({ x: qx, y: fy + 0.5, z: qz }, w.kind === 'slime' ? 0.7 : 1.05) > 0) continue;
            let ok = true;
            for (let c = 0; c < placed.length; c++) if (Math.hypot(placed[c][0] - qx, placed[c][1] - qz) < 2.3) ok = false;
            if (!ok) continue;
            chosen = [qx, qz]; break outer;
          }
        }
        if (!chosen) chosen = [ex + d.dx * 2.4 + lx * (wi - 1) * 1.1, ez + d.dz * 2.4 + lz * (wi - 1) * 1.1];
        placed.push(chosen);
        guards.push({ kind: w.kind, x: chosen[0], z: chosen[1], opts: w.opts });
      });
    }
    createGateZone({ key: d.id, name: d.name, x: ex, z: ez, y: gy, ry: ry, halfW: 4.6, h: isSky ? 4.4 : 5.2, accent: ACCENT[d.id] || 0xffd86b, col: col, guards: guards });
  });

  /* --- ② 등대 성채(발드란) · 별빛 제단(아르카스): 기존 문/원형 결계를 잠금 상태로 사용 --- */
  (function roomGates() {
    /* 등대 성채: 문 위치 = BOSS_ROOM.citadel.gatePos, 접근 방향 = 성채 → 마을 */
    const cit = BOSS_ROOM.citadel, gp = cit.gatePos, gd = [VILLAGE.x - CITADEL.x, VILLAGE.z - CITADEL.z];
    const gdl = Math.hypot(gd[0], gd[1]) || 1, gdx = gd[0] / gdl, gdz = gd[1] / gdl, glx = -gdz, glz = gdx;
    const citRy = Math.atan2(-gdx, -gdz);
    const citGuards = [
      { kind: 'guardian', x: gp[0] + gdx * 4.6 + glx * 1.6, z: gp[1] + gdz * 4.6 + glz * 1.6, opts: { variant: 'stone' } },
      { kind: 'slime', x: gp[0] + gdx * 8.6 + glx * -1.8, z: gp[1] + gdz * 8.6 + glz * -1.8, opts: { scale: 1.1, color: 0x7fd0ff } },
      { kind: 'guardian', x: gp[0] + gdx * 12.4 + glx * 1.9, z: gp[1] + gdz * 12.4 + glz * 1.9, opts: { variant: 'stone' } }
    ];
    createGateZone({ key: 'citadel', name: '등대 성채', x: gp[0], z: gp[1], y: 0.9, ry: citRy, halfW: 3.3, h: 4.6, accent: ACCENT.citadel, guards: citGuards, decoOnly: true });
    /* 별빛 제단: 원형 결계 링(반지름 ringR) — 문 위치는 링의 북쪽(입구) 지점 */
    const ar = BOSS_ROOM.arena, ga = Math.PI / 2, gR = ar.cfg.gateR;
    const ax = ARENA.x + Math.cos(ga) * gR, az = ARENA.z + Math.sin(ga) * gR;
    const agx = Math.cos(ga), agz = Math.sin(ga), alx = -agz, alz = agx;
    const areGuards = [
      { kind: 'guardian', x: ax + agx * 4.4 + alx * 1.7, z: az + agz * 4.4 + alz * 1.7, opts: { variant: 'stone' } },
      { kind: 'slime', x: ax + agx * 8.4 + alx * -1.7, z: az + agz * 8.4 + alz * -1.7, opts: { scale: 1.1, color: 0x9fe8ff } },
      { kind: 'guardian', x: ax + agx * 12.2 + alx * 1.6, z: az + agz * 12.2 + alz * 1.6, opts: { variant: 'stone' } }
    ];
    createGateZone({ key: 'arena', name: '별빛 제단', x: ax, z: az, y: 0.26, ry: Math.atan2(-agx, -agz), halfW: 3.4, h: 4.0, accent: ACCENT.arena, guards: areGuards, decoOnly: true });
  })();
})();

/* v13: 보스방 수호 몹 처치 → 영혼이 게이트로 날아가 등불 점등 → 전멸 시 결계 해제 */
function gateGuardKilled(e) {
  if (!e || !e.gateGuardId) return;
  if (progress.guardKills[e.gateGuardId]) return;
  progress.guardKills[e.gateGuardId] = true; saveProgressSoon();
  const gz = e.gateZone; if (!gz) return;
  const idx = gz.guards.indexOf(e);
  const from = new THREE.Vector3(e.pos.x, e.pos.y + 1.0, e.pos.z);
  const to = gz.vis ? gateLanternWorld(gz, Math.max(0, Math.min(2, idx))) : new THREE.Vector3(gz.x, gz.y + 1.5, gz.z);
  /* 영혼의 빛 */
  const grp = new THREE.Group();
  const coreM = new THREE.MeshBasicMaterial({ color: 0xfff2c0, fog: false });
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), coreM); grp.add(core);
  const gl = glowSprite(0xffe08a, 2.0, 0.85); grp.add(gl);
  grp.position.copy(from); scene.add(grp);
  GATE_SOULS.push({ group: grp, from: from, to: to, t: 0, dur: 0.62, gz: gz, idx: idx, trailT: 0 });
  sfx('pop');
  showExploreHint('✨ 수호 몹 ' + (gz.guards.length - gateRemaining(gz)) + ' / ' + gz.guards.length + ' 처치 — 빛이 결계로 흘러든다', 2.2);
}
function updateGates(dt) {
  const t = state.realTime;
  /* 영혼 비행 → 등불 점등 → 전멸 확인 */
  for (let i = GATE_SOULS.length - 1; i >= 0; i--) {
    const s = GATE_SOULS[i];
    s.t += dt;
    const k = clamp(s.t / s.dur, 0, 1), e = k * k * (3 - 2 * k);
    const x = lerp(s.from.x, s.to.x, e), z = lerp(s.from.z, s.to.z, e);
    const y = lerp(s.from.y, s.to.y, e) + Math.sin(k * Math.PI) * 1.8;
    s.group.position.set(x, y, z);
    s.group.rotation.y += dt * 9;
    s.trailT -= dt;
    if (s.trailT <= 0) { s.trailT = 0.03; spawnP(x + rand(-0.1, 0.1), y + rand(-0.1, 0.1), z + rand(-0.1, 0.1), rand(-0.2, 0.2), rand(-0.1, 0.3), rand(-0.2, 0.2), rand(0.3, 0.55), rand(0.6, 1.1), Math.random() < 0.5 ? 0xffe08a : 0x9fe8ff, 0, 1.2, 0.85); }
    if (k >= 1) {
      scene.remove(s.group);
      GATE_SOULS.splice(i, 1);
      const gz = s.gz;
      if (gz.vis) { const L = gz.vis.lanterns[Math.max(0, Math.min(gz.vis.lanterns.length - 1, s.idx))]; L.lit = true; L.mesh.material.color.setHex(0xfff0b0); L.glow.material.opacity = 0.85; }
      spawnFxRing(new THREE.Vector3(s.to.x, s.to.y, s.to.z), { color: 0xffe27a, r0: 0.2, r1: 1.8, dur: 0.3, yOff: 0, opacity: 0.9 });
      spawnBurst(new THREE.Vector3(s.to.x, s.to.y, s.to.z), 0xffe27a, 10, 4.0, { grav: -0.5, size: 1.1 });
      sfx('sp');
      if (window.__gateRefresh) window.__gateRefresh(gz);
      if (gateRemaining(gz) === 0 && !gateCleared(gz)) unlockGateZone(gz);
    }
  }
  /* 게이트 시각 업데이트 (잠김: 맥동 / 해제: 페이드아웃) */
  for (let i = 0; i < GATE_ZONES.length; i++) {
    const gz = GATE_ZONES[i], v = gz.vis; if (!v) continue;
    const cleared = gateCleared(gz);
    if (cleared) {
      if (v.fade > 0) {
        v.fade = Math.max(0, v.fade - dt * 1.4); const f = v.fade;
        v.matP.opacity = 0.5 * f; v.matB.opacity = 0.9 * f; v.badge.material.opacity = f;
        if (f <= 0.01) { v.plane.visible = false; if (!v.barsOff) for (let q = 0; q < v.bars.length; q++) v.bars[q].visible = false; if (!v.edgeOff) v.edge.visible = false; v.badge.visible = false; }
      }
      if (v.badge.visible && !v.clearedFx) { v.clearedFx = true; if (window.__gateRefresh) window.__gateRefresh(gz); }
    } else {
      if (!v.decoOnly) { v.matP.opacity = 0.44 + 0.12 * Math.sin(t * 2.4 + i); v.matP.map.offset.y = (t * 0.06) % 1; v.matB.opacity = 0.78 + 0.18 * Math.sin(t * 5.0 + i * 1.7); v.matP.color.setHex(gz.accent); }
      for (let q = 0; q < v.lanterns.length; q++) { const L = v.lanterns[q]; if (L.lit) { L.mesh.rotation.y += dt * 2; L.glow.material.opacity = 0.72 + 0.16 * Math.sin(t * 4 + q); } }
      v.group.position.y = gz.y + 0.02 * Math.sin(t * 1.8 + i);
    }
  }
  updateGateHUD();
}
function unlockGateZone(gz) {
  if (progress.gates[gz.key]) return;
  progress.gates[gz.key] = true; saveProgressSoon();
  if (gz.col) gz.col.off = true;
  sfx('unlock'); state.camShake = Math.max(state.camShake, 0.4);
  spawnFxRing(new THREE.Vector3(gz.x, gz.y + 0.12, gz.z), { color: 0xffe27a, r0: 0.6, r1: 10, dur: 0.85, yOff: 0.14, opacity: 0.9 });
  spawnFxRing(new THREE.Vector3(gz.x, gz.y + 0.12, gz.z), { color: gz.accent, r0: 0.4, r1: 6, dur: 0.6, yOff: 0.2, opacity: 0.8, delay: 0.08 });
  spawnBurst(new THREE.Vector3(gz.x, gz.y + 2.4, gz.z), 0xffe27a, 28, 7.8, { grav: -1.2, size: 1.5 });
  spawnBurst(new THREE.Vector3(gz.x, gz.y + 1.4, gz.z), gz.accent, 18, 6.0, { grav: 0, size: 1.3 });
  showBanner('🔓 ' + gz.name + ' 봉인 해제!', '수호 몹을 모두 쓰러뜨렸다 — 보스방이 열린다', 2.8);
  showExploreHint('🔓 ' + gz.name + ' 봉인이 풀렸습니다 — 결계 너머로 들어가세요!', 3.4);
  if (gz.vis) { showFairyHint(gz.name + ' 봉인이 풀렸어! 이제 보스방으로!', 3.2); }
  /* 안내 요정이 보스방 쪽을 가리킨다 */
  const g = (typeof fairyGoal === 'function') ? fairyGoal() : null;
  if (g) startFairyLead(g);
  if (window.__gateRefresh) window.__gateRefresh(gz);
}
function updateGateHUD() {
  if (!gateBadgeEl) return;
  let best = null, bd = 1e9;
  if (state.started && P.state !== 'dead' && !dialogOpen) {
    for (let i = 0; i < GATE_ZONES.length; i++) {
      const gz = GATE_ZONES[i];
      if (gateCleared(gz)) continue;
      const d = Math.hypot(P.pos.x - gz.x, P.pos.z - gz.z);
      if (d < 30 && d < bd) { bd = d; best = gz; }
    }
  }
  if (best) {
    const tot = best.guards.length, done = tot - gateRemaining(best);
    const txt = '🔒 ' + best.name + ' 봉인 — 수호 몹 ' + done + ' / ' + tot + ' 처치';
    if (gateBadgeEl.textContent !== txt) gateBadgeEl.textContent = txt;
    gateBadgeEl.classList.add('show');
  } else gateBadgeEl.classList.remove('show');
}


/* ------------------------------ HUD / flow ------------------------------ */
let riposteHintShown = false;
function updateHUD() {
  updateHearts();
  updateGoalPill();
  staminaFill.style.width = clamp(P.stamina / P.maxStamina * 100, 0, 100).toFixed(1) + '%';
  staminaBar.classList.toggle('low', P.stamina < 26);
  manaFill.style.width = clamp(P.mana / P.maxMana * 100, 0, 100).toFixed(1) + '%';
  manaBar.classList.toggle('low', P.mana < 30);
  if (btnHealEl) btnHealEl.classList.toggle('dim', P.mana < SK.healCost || P.hp >= P.maxHp);
  updateSkillHud();
  if (riposteHintEl) {
    const show = P.riposteReady > 0 && !!P.riposteTarget && P.riposteTarget.alive && P.state !== 'dead';
    if (show !== riposteHintShown) { riposteHintShown = show; riposteHintEl.classList.toggle('show', show); }
  }
  const eb = state.activeBoss;
  if (eb && eb.awakeOnce) {
    bossFill.style.width = (clamp(eb.hp / eb.maxHp, 0, 1) * 100).toFixed(1) + '%';
    bossBar.classList.toggle('p2', eb.phase === 2);
    const nearBoss = Math.hypot(P.pos.x - eb.pos.x, P.pos.z - eb.pos.z) < 42 && Math.abs(P.pos.y - eb.pos.y) < 20;
    bossBar.classList.toggle('show', nearBoss);
  } else bossBar.classList.remove('show');
  /* v14: 방어 패링 쿨다운 게이지 · 탐험 발견 배지 */
  if (guardCdEl) {
    const rem = Math.max(0, P.guardReadyAt - state.realTime);
    const showCd = state.started && rem > 0.001;
    if (showCd !== _guardCdShown) { _guardCdShown = showCd; guardCdEl.classList.toggle('show', showCd); if (btnGuardEl) btnGuardEl.classList.toggle('cooling', showCd); }
    if (showCd) {
      const pct = Math.round(Math.min(1, rem / PARRY_CD) * 100);
      if (pct !== _guardCdPct) { _guardCdPct = pct; guardCdFillEl.style.width = pct + '%'; }
      setTxt(guardCdTxtEl, rem.toFixed(1) + '초');
      if (btnGuardEl) { const tc = btnGuardEl.querySelector('.tcd'); if (tc) setTxt(tc, rem.toFixed(1)); }
    }
  }
  if (exploreBadgeEl) {
    const ec = v14Counts();
    if (ec.total !== _exploreShown) { _exploreShown = ec.total; exploreCountEl.textContent = String(ec.total); exploreTotalEl.textContent = String(ec.max); }
  }
}
function refreshSkillDock() {
  if (!sdWaveEl) return;
  sdWaveEl.classList.toggle('locked', !SK.waveUnlocked);
  sdWhirlEl.classList.toggle('locked', !SK.whirlUnlocked);
  sdSlamEl.classList.toggle('locked', !SK.slamUnlocked);
  sdStarEl.classList.toggle('locked', !SK.starUnlocked);
  btnWaveEl.classList.toggle('locked', !SK.waveUnlocked);
  btnWhirlEl.classList.toggle('locked', !SK.whirlUnlocked);
  btnSlamEl.classList.toggle('locked', !SK.slamUnlocked);
  btnStarEl.classList.toggle('locked', !SK.starUnlocked);
  if (btnDashEl) {
    const dLock = !progress.abilities.dash;
    btnDashEl.classList.toggle('locked', dLock); sdDashEl.classList.toggle('locked', dLock);
  }
}
const _sdTxt = {};
function setTxt(el, v) { if (_sdTxt[el._k || (el._k = Math.random())] !== v) { _sdTxt[el._k] = v; el.textContent = v; } }
function updateSkillHud() {
  if (!sdWaveEl) return;
  const c1 = SK.waveUnlocked && P.cd1 > 0.05, c2 = SK.whirlUnlocked && P.cd2 > 0.05, c3 = SK.slamUnlocked && P.cd3 > 0.05, c4 = SK.starUnlocked && P.cd4 > 0.05;
  sdWaveEl.classList.toggle('cooling', c1); sdWhirlEl.classList.toggle('cooling', c2); sdSlamEl.classList.toggle('cooling', c3); sdStarEl.classList.toggle('cooling', c4);
  btnWaveEl.classList.toggle('cooling', c1); btnWhirlEl.classList.toggle('cooling', c2); btnSlamEl.classList.toggle('cooling', c3); btnStarEl.classList.toggle('cooling', c4);
  setTxt(sdWaveEl.querySelector('.sdCd'), c1 ? P.cd1.toFixed(1) : '');
  setTxt(sdWhirlEl.querySelector('.sdCd'), c2 ? P.cd2.toFixed(1) : '');
  setTxt(sdSlamEl.querySelector('.sdCd'), c3 ? P.cd3.toFixed(1) : '');
  setTxt(sdStarEl.querySelector('.sdCd'), c4 ? P.cd4.toFixed(1) : '');
  setTxt(btnWaveEl.querySelector('.tcd'), c1 ? String(Math.ceil(P.cd1)) : '');
  setTxt(btnWhirlEl.querySelector('.tcd'), c2 ? String(Math.ceil(P.cd2)) : '');
  setTxt(btnSlamEl.querySelector('.tcd'), c3 ? String(Math.ceil(P.cd3)) : '');
  setTxt(btnStarEl.querySelector('.tcd'), c4 ? String(Math.ceil(P.cd4)) : '');
  if (btnDashEl) {
    const cdD = P.dashCd > 0.05;
    btnDashEl.classList.toggle('cooling', cdD); sdDashEl.classList.toggle('cooling', cdD);
    btnDashEl.classList.toggle('ready', progress.abilities.dash && !cdD);
    sdDashEl.classList.toggle('ready', progress.abilities.dash && !cdD);
    setTxt(sdDashEl.querySelector('.sdCd'), cdD ? P.dashCd.toFixed(1) : '');
    setTxt(btnDashEl.querySelector('.tcd'), cdD ? String(Math.ceil(P.dashCd)) : '');
  }
  sdJumpEl.classList.toggle('ready', P.grounded);
  sdJumpEl.classList.toggle('cooling', P.gliding);
  setTxt(sdJumpEl.querySelector('.sdCd'), P.gliding ? '활공 중' : '');
}
function updateSprings(dt) {
  const t = state.realTime;
  for (let i = 0; i < springs.length; i++) {
    const s = springs[i];
    if (s.cd > 0) s.cd = Math.max(0, s.cd - dt);
    const ready = s.cd <= 0;
    const near = Math.hypot(P.pos.x - s.x, P.pos.z - s.z) < 42;
    if (near) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 3 + s.seed);
      s.crystal.position.y = 1.45 + Math.sin(t * 2 + s.seed) * 0.12;
      s.crystal.rotation.y = t * 1.4 + s.seed;
      s.gl.material.opacity = ready ? 0.26 + pulse * 0.16 : 0.06;
      s.gl.scale.setScalar(ready ? 2.2 + pulse * 0.35 : 1.5);
      s.pl.intensity = ready ? 0.5 + pulse * 0.28 : 0.1;
      s.waterMat.opacity = ready ? 0.48 + pulse * 0.14 : 0.16;
      s.crystalMat.emissiveIntensity = ready ? 1.1 + pulse * 0.5 : 0.25;
      const pd = Math.hypot(P.pos.x - s.x, P.pos.z - s.z);
      if (ready && Math.random() < dt * (pd < 22 ? 6 : 1.5)) {
        const a = Math.random() * TAU, r = rand(0.2, 1.05);
        spawnP(s.x + Math.cos(a) * r, s.y + 0.5, s.z + Math.sin(a) * r, 0, rand(1.2, 2.4), 0, rand(0.5, 0.9), rand(0.8, 1.4), Math.random() < 0.35 ? 0xffe27a : 0x7dff9a, -0.4, 0.8, 0.9);
      }
    }
    if (state.started && P.state !== 'dead' && ready && P.hp < P.maxHp) {
      const d = Math.hypot(P.pos.x - s.x, P.pos.z - s.z);
      if (d < 2.4) {
        const gained = healPlayer(s.amount, {});
        s.cd = s.cdMax;
        stats.springs = (stats.springs || 0) + 1;
        sfx('spring');
        popup('회복의 샘 +' + gained, P.pos.clone().add(new THREE.Vector3(0, 2.25, 0)), 'heal');
        spawnFxRing(new THREE.Vector3(s.x, s.y, s.z), { color: 0x8bf5a8, r0: 0.5, r1: 3.6, dur: 0.5, yOff: 0.14 });
        spawnBurst(new THREE.Vector3(s.x, s.y + 1.0, s.z), 0x8bf5a8, 16, 4.5, { grav: -1, size: 1.4 });
      }
    }
  }
}
function resetEnemies() {
  clearHazards();
  clearTelegraphs();
  clearFxRings();
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (e.gateGuardId && progress.guardKills[e.gateGuardId]) { e.alive = false; e.group.visible = false; e.respawnT = 0; if (e.stunFx) e.stunFx.group.visible = false; continue; }
    if (e.noRespawn) { e.alive = false; e.group.visible = false; continue; }
    e.alive = true; e.hp = e.maxHp; e.group.visible = true; e.pos.copy(e.home); e.kb.set(0, 0, 0); e.hitFlash = 0; e.stateT = 0;
    e.stunT = 0; e.hitSquash = 0; e.aggro = false; e.alertT = 0; hideAlertMark(e); if (e.stunFx) e.stunFx.group.visible = false;
    if (e.kind === 'boss') {
      e.phase = 1; e.state = 'dormant'; e.deathT = 0; e.awakeOnce = false;
      e.vis.position.set(0, 0, 0); e.vis.rotation.set(0, 0, 0); e.vis.scale.set(1, 1, 1);
      e.armR.rotation.x = 0; e.swingR.rotation.y = 0; e.slash.visible = false; e.auraMat.opacity = 0;
      e.eyeMat.emissiveIntensity = 0; e.emblemMat.emissiveIntensity = 0.18;
      e.matArmor.color.setHex(e.cfg.armor[0]); e.matDark.color.setHex(e.cfg.armor[1]);
      e.matArmor.emissive.setHex(e.cfg.armorEm[0]); e.matDark.emissive.setHex(e.cfg.darkEm[0]);
      bossBar.classList.remove('show', 'p2');
      if (state.activeBoss === e) state.activeBoss = null;
    } else if (e.kind === 'slime') {
      e.hopT = 0; e.hopCd = rand(0.5, 1.5); e.landSquash = 0; e.touchCd = 0; e.vis.scale.set(1, 1, 1); e.vis.position.y = 0; e.vis.rotation.z = 0;
      e.dashState = 0; e.dashT = 0; e.atkCd = rand(1.6, 3.0); e.matBody.color.setHex(e.baseColor); e.matBelly.color.setHex(0x9bf5d9);
    } else if (e.kind === 'guardian') {
      e.state = 'dormant'; e.atkCd = 0.6; e.walkT = 0; e.vis.position.set(0, 0, 0); e.vis.rotation.set(0, 0, 0); e.vis.scale.set(1, 1, 1); e.armR.rotation.x = 0;
      e.eyeMat.emissiveIntensity = 0.25; e.runeMat.emissiveIntensity = 0.15;
      e.matStone.emissive.setHex(e.colEm); e.matDark.emissive.setHex(e.colEm); e.matStone.color.setHex(e.colStone); e.matDark.color.setHex(e.colDark);
    } else if (e.kind === 'wolf') {
      e.state = 'idle'; e.stateT = 0; e.atkCd = rand(0.8, 2.0); e.vis.position.set(0, 0, 0); e.vis.rotation.set(0, 0, 0); e.vis.scale.set(1, 1, 1);
      e.hitFlash = 0; e.matFur.emissive.setHex(0x16304a); e.matFur.color.setHex(0xbfd9ef); e.matIce.emissiveIntensity = 1.0;
    }
  }
  for (let i = 0; i < pots.length; i++) { pots[i].alive = true; pots[i].mesh.visible = true; pots[i].collider.off = false; }
  for (let i = 0; i < springs.length; i++) springs[i].cd = 0;
  for (let i = 0; i < pickups.length; i++) scene.remove(pickups[i].group);
  pickups.length = 0;
  for (let i = 0; i < waves.length; i++) scene.remove(waves[i].group);
  waves.length = 0;
  state.victoryShown = false;
  winOverlay.classList.add('hidden');
}
function respawnPlayer() {
  defeatOverlay.classList.add('hidden');
  P.pos.set(START.x, floorY(START.x, START.z), START.z);
  { _collFromX = START.x; _collFromZ = START.z; resolveColliders(P.pos, P.radius); if (colliderPenetration(P.pos, P.radius) > COLL_EPS) ejectFromColliders(P.pos, P.radius); }
  P.vel.set(0, 0, 0); P.hp = P.maxHp; P.mana = P.maxMana; P.stamina = P.maxStamina;
  P.state = 'move'; P.stateT = 0; P.comboReset = 0; P.comboStep = -1; P.invuln = 1.8; P.yaw = Math.PI; P.targetYaw = Math.PI;
  P.hurtKb.set(0, 0, 0); P.guardReleaseAt = 0; P.guardBrokenT = 0; P.parryUsed = false; P.parryFlash = 0; P.parryStreak = 0;
  P.riposteReady = 0; P.riposteTarget = null; P.autoRiposteAt = 0; P.healCd = 0; P.healDone = false;
  P.vy = 0; P.grounded = true; P.gliding = false; P.airTime = 0; P.burnT = 0; P.cd1 = 0; P.cd2 = 0; P.cd3 = 0; P.cd4 = 0; P.dashCd = 0; P.usedDoubleJump = false; P.slamDiving = false; P.castKind = null; P.spinT = 0; P.safeX = P.pos.x; P.safeZ = P.pos.z;
  riposteFx.active = false; riposteFx.arc.visible = false; riposteFx.core.visible = false; riposteFx.streak.visible = false; riposteFx.streakCore.visible = false;
  state.slowmo = 0; state.hitstop = 0; state.camShake = 0; state.camKickX = 0; state.camKickZ = 0; state.camZoom = 0;
  hideSlashes();
  updateCamBasis(); camera.position.set(P.pos.x + camOffRot.x, P.pos.y + camOffRot.y, P.pos.z + camOffRot.z);
  camLook.set(P.pos.x, P.pos.y + 1.15, P.pos.z);
  resetEnemies();
  updateHearts();
  camShakeFix();
}
function camShakeFix() { state.camShake = 0; }
function startGame() {
  journalUnlock('hero', true); journalUnlock('region_village', true);
  if (state.started) return;
  state.started = true;
  document.body.classList.add('started');
  $('#startOverlay').classList.add('hidden');
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  ensureCtx();
  try { startBgmForCurrentZone(true); } catch (e) {}
  camLook.set(P.pos.x, P.pos.y + 1.15, P.pos.z);
  updateHearts();
  sfx('start');
  showPrologueLine();
  checkSealProgress();
}
$('#startBtn').addEventListener('click', function (e) { e.stopPropagation(); startGame(); });
soundBtn.addEventListener('pointerdown', function (e) { e.preventDefault(); e.stopPropagation(); });
(function () {
  const tb = $('#touchBtn');
  if (!tb) return;
  tb.addEventListener('click', function (e) {
    e.stopPropagation();
    touchUIOn = !touchUIOn;
    try { localStorage.setItem('aurelia_touchui', touchUIOn ? '1' : '0'); } catch (err) {}
    applyTouchUI();
  });
  tb.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
})();
soundBtn.addEventListener('click', function (e) {
  e.stopPropagation();
  bgmOn = !bgmOn; sfxOn = bgmOn;
  if (bgmOn) {
    const el = bgmPlayers[bgmCurKey];
    if (el && !el.failed) { try { const pr = el.play(); if (pr && pr.catch) pr.catch(function () {}); } catch (err) {} }
    soundBtn.textContent = '🔊';
  } else {
    for (const k in bgmPlayers) { const pl = bgmPlayers[k]; if (pl && !pl.failed) { try { pl.pause(); } catch (err) {} } }
    soundBtn.textContent = '🔇';
  }
});
$('#respawnBtn').addEventListener('click', function () { respawnPlayer(); });
$('#continueBtn').addEventListener('click', function () { winOverlay.classList.add('hidden'); });

/* ------------------------------ resize / main loop ------------------------------ */
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const dist = CAM_OFF.length();
  const halfW = Math.atan(7.8 / dist);   /* v13: 6.6 → 7.8 — 첫 동선(남문·갈림길)이 한눈에 들어오는 넓은 시야 */
  const vFromH = 2 * Math.atan(Math.tan(halfW) / camera.aspect) * 180 / Math.PI;
  camera.fov = clamp(Math.max(31, vFromH), 31, 60);
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', function () { setTimeout(resize, 120); });
resize();

function spawnFirefly() {
  const a = Math.random() * TAU, r = rand(2, 13);
  const fx = P.pos.x + Math.cos(a) * r, fz = P.pos.z + Math.sin(a) * r;
  const fy = floorY(fx, fz) + rand(1.0, 3.4);
  spawnP(fx, fy, fz, rand(-0.25, 0.25), rand(0.05, 0.3), rand(-0.25, 0.25), rand(2.2, 4.0), rand(0.35, 0.75), Math.random() < 0.5 ? 0xfff0b0 : 0xbfeaff, 0, 0.2, 0.75);
}

/* ------------------------------ v4: biome ambience, weather particles, distance culling ------------------------------ */
const AMB = {
  /* v6: 몬드풍 화창한 바람의 마을(청록·금빛) → 던전/봉인 지대는 더 짙고 어둡게 */
  base: { fog: 0xcfeaff, top: 0x2f9bf0, mid: 0x8fd8ff, bot: 0xe6f6ff, hSky: 0xdff2ff, hGnd: 0x6bb85e, sunC: 0xfff3d6, sunI: 0.74, hemiI: 0.44, fogNear: 66, fogFar: 205 },
  frost: { fog: 0xcbe2fb, top: 0x3f74c9, mid: 0x8ab6ea, bot: 0xd0e6fb, hSky: 0xdcf0ff, hGnd: 0x6f8fb8, sunC: 0xe2efff, sunI: 0.66, hemiI: 0.32, fogNear: 50, fogFar: 166 },
  volcano: { fog: 0x44201a, top: 0x220c14, mid: 0x6f2c26, bot: 0xc0603a, hSky: 0xffbc94, hGnd: 0x40282a, sunC: 0xffb478, sunI: 0.62, hemiI: 0.42, fogNear: 30, fogFar: 136 },
  sky: { fog: 0xb4dcff, top: 0x1f66dc, mid: 0x69b0f6, bot: 0xd0e8ff, hSky: 0xdcf0ff, hGnd: 0x6aa67e, sunC: 0xfff0c8, sunI: 0.66, hemiI: 0.4, fogNear: 70, fogFar: 210 },
  coral: { fog: 0x0b4b60, top: 0x041f35, mid: 0x0d5a70, bot: 0x31a8a4, hSky: 0x8ff8ec, hGnd: 0x1a4f58, sunC: 0xd6fff8, sunI: 0.6, hemiI: 0.44, fogNear: 26, fogFar: 126 },
  desert: { fog: 0xefd191, top: 0x2766d4, mid: 0x8cbcfa, bot: 0xf6e0ac, hSky: 0xfff2cc, hGnd: 0xc2985a, sunC: 0xfff1c8, sunI: 0.74, hemiI: 0.4, fogNear: 58, fogFar: 200 },
  mushroom: { fog: 0x1b1640, top: 0x0f0b34, mid: 0x2c2270, bot: 0x5e4aac, hSky: 0xbfa8ff, hGnd: 0x2a2458, sunC: 0xd8c8ff, sunI: 0.56, hemiI: 0.54, fogNear: 24, fogFar: 124 },
  clock: { fog: 0x6f6250, top: 0x384868, mid: 0x8a8a9a, bot: 0xdcc79c, hSky: 0xffe8c0, hGnd: 0x6a5f4e, sunC: 0xffe2b0, sunI: 0.62, hemiI: 0.42, fogNear: 34, fogFar: 140 }
};
const BIOME_KEYS = ['frost', 'volcano', 'sky', 'coral', 'desert', 'mushroom', 'clock'];
const _ambB = new THREE.Color(), _ambFog = new THREE.Color();
function biomeWeightsAt(x, z) {
  return {
    frost: 1 - sstep(FROST.r - 12, FROST.r + 58, Math.hypot(x - FROST.x, z - FROST.z)),
    volcano: 1 - sstep(VOLCANO.r - 12, VOLCANO.r + 58, Math.hypot(x - VOLCANO.x, z - VOLCANO.z)),
    sky: 1 - sstep(SKY.r - 12, SKY.r + 58, Math.hypot(x - SKY.x, z - SKY.z)),
    coral: 1 - sstep(CORAL.r - 12, CORAL.r + 58, Math.hypot(x - CORAL.x, z - CORAL.z)),
    desert: 1 - sstep(DESERT.r - 12, DESERT.r + 58, Math.hypot(x - DESERT.x, z - DESERT.z)),
    mushroom: 1 - sstep(MUSH.r - 12, MUSH.r + 58, Math.hypot(x - MUSH.x, z - MUSH.z)),
    clock: 1 - sstep(CLOCK.r - 12, CLOCK.r + 58, Math.hypot(x - CLOCK.x, z - CLOCK.z))
  };
}
function updateBiomeAmbient(dt) {
  const w = biomeWeightsAt(P.pos.x, P.pos.z);
  const k = 1 - Math.exp(-dt * 2.0);
  function blendColor(prop, target) {
    _ambFog.setHex(AMB.base[prop]);
    for (let i = 0; i < BIOME_KEYS.length; i++) { const bw = w[BIOME_KEYS[i]]; if (bw > 0.001) _ambFog.lerp(_ambB.setHex(AMB[BIOME_KEYS[i]][prop]), bw); }
    target.lerp(_ambFog, k);
  }
  function blendNum(prop) {
    let v = AMB.base[prop];
    for (let i = 0; i < BIOME_KEYS.length; i++) { const bw = w[BIOME_KEYS[i]]; if (bw > 0.001) v = lerp(v, AMB[BIOME_KEYS[i]][prop], bw); }
    return v;
  }
  blendColor('fog', scene.fog.color);
  blendColor('top', skyUniforms.top.value);
  blendColor('mid', skyUniforms.mid.value);
  blendColor('bot', skyUniforms.bot.value);
  blendColor('hSky', hemi.color);
  blendColor('hGnd', hemi.groundColor);
  blendColor('sunC', sun.color);
  const sunI = blendNum('sunI'), hemiI = blendNum('hemiI');
  sun.intensity += (sunI - sun.intensity) * k;
  hemi.intensity += (hemiI - hemi.intensity) * k;
  const fn = blendNum('fogNear'), ff = blendNum('fogFar');
  scene.fog.near += (fn - scene.fog.near) * k;
  scene.fog.far += (ff - scene.fog.far) * k;
  /* v8: first boss room — storm/night mood shift while the encounter is active (clears on defeat / reset) */
  if (typeof BOSS_ROOM !== 'undefined') {
    BOSS_ROOM.mood += (BOSS_ROOM.moodTarget - BOSS_ROOM.mood) * Math.min(1, dt * 1.8);
    const mk = BOSS_ROOM.mood;
    if (mk > 0.002) {
      const kb = Math.min(1, mk) * 0.9;
      scene.fog.color.lerp(_ambFog.setHex(0x1b2646), kb);
      skyUniforms.top.value.lerp(_ambFog.setHex(0x0b142e), kb);
      skyUniforms.mid.value.lerp(_ambFog.setHex(0x162446), kb);
      skyUniforms.bot.value.lerp(_ambFog.setHex(0x24325a), kb);
      hemi.color.lerp(_ambFog.setHex(0x7f95c8), kb); hemi.groundColor.lerp(_ambFog.setHex(0x2a334f), kb);
      sun.color.lerp(_ambFog.setHex(0x9fb6e6), kb);
      sun.intensity = lerp(sun.intensity, 0.30, kb * 0.9); hemi.intensity = lerp(hemi.intensity, 0.30, kb * 0.9);
      scene.fog.near = lerp(scene.fog.near, 44, kb); scene.fog.far = lerp(scene.fog.far, 168, kb);
    }
  }
  for (let i = 0; i < waterMats.length; i++) {
    waterMats[i].uniforms.uFog.value.copy(scene.fog.color);
    if (waterMats[i].uniforms.uSky) waterMats[i].uniforms.uSky.value.copy(skyUniforms.mid.value);
  }
  return w;
}
let weatherT = 0;
function updateWeather(dt, w) {
  if (w.frost > 0.25) {
    weatherT += dt * (LITE ? 26 : 46) * w.frost;
    let n = 0;
    while (weatherT > 1 && n < 12) {
      weatherT -= 1; n++;
      const a = Math.random() * TAU, r = rand(2, 22);
      spawnP(P.pos.x + Math.cos(a) * r, P.pos.y + rand(6, 15), P.pos.z + Math.sin(a) * r, rand(-2.2, -0.6), rand(-3.2, -1.8), rand(-0.8, 0.8), rand(2.2, 3.6), rand(0.55, 1.25), Math.random() < 0.3 ? 0xdff4ff : 0xffffff, 0.4, 0.1, 0.9);
    }
  }
  if (w.volcano > 0.25) {
    weatherT += dt * (LITE ? 16 : 28) * w.volcano;
    let n = 0;
    while (weatherT > 1 && n < 12) {
      weatherT -= 1; n++;
      const a = Math.random() * TAU, r = rand(2, 20);
      const x = P.pos.x + Math.cos(a) * r, z = P.pos.z + Math.sin(a) * r, y = P.pos.y + rand(-1, 5);
      if (Math.random() < 0.55) spawnP(x, y, z, rand(-0.5, 0.5) + 0.8, rand(1.2, 3.2), rand(-0.5, 0.5), rand(1.4, 2.6), rand(0.5, 1.05), Math.random() < 0.5 ? 0xff8a3c : 0xffc060, -0.2, 0.2, 0.9);
      else spawnP(x, y + 4, z, rand(-0.8, 0.8), rand(-1.4, -0.5), rand(-0.8, 0.8), rand(2.2, 3.8), rand(0.8, 1.5), 0x6a6064, 0.1, 0.2, 0.45);
    }
  }
  if (w.sky > 0.25) {
    weatherT += dt * (LITE ? 8 : 14) * w.sky;
    let n = 0;
    while (weatherT > 1 && n < 8) {
      weatherT -= 1; n++;
      const a = Math.random() * TAU, r = rand(3, 22);
      spawnP(P.pos.x + Math.cos(a) * r, P.pos.y + rand(-1, 9), P.pos.z + Math.sin(a) * r, rand(-1.2, 1.2), rand(-0.2, 0.6), rand(-1.2, 1.2), rand(1.2, 2.2), rand(0.5, 1.1), Math.random() < 0.5 ? 0xffffff : 0xd6f2ff, 0, 0.3, 0.6);
    }
  }
  /* v5: coral bubbles & tiny fish glints */
  if (w.coral > 0.25) {
    weatherT += dt * (LITE ? 22 : 38) * w.coral;
    let n = 0;
    while (weatherT > 1 && n < 12) {
      weatherT -= 1; n++;
      const a = Math.random() * TAU, r = rand(2, 22);
      const x = P.pos.x + Math.cos(a) * r, z = P.pos.z + Math.sin(a) * r;
      if (Math.random() < 0.58) spawnP(x, P.pos.y + rand(0.2, 2.6), z, rand(-0.2, 0.2), rand(1.2, 2.8), rand(-0.2, 0.2), rand(1.6, 3.0), rand(0.5, 1.25), Math.random() < 0.5 ? 0xbffcff : 0x7fffe0, -0.1, 0.2, 0.85);
      else spawnP(x, P.pos.y + rand(0.8, 3.2), z, rand(-1.6, 1.6), rand(-0.2, 0.4), rand(-1.6, 1.6), rand(1.0, 1.8), rand(0.45, 0.9), Math.random() < 0.5 ? 0xff9fe0 : 0xffe07a, 0, 0.4, 0.85);
    }
  }
  /* v5: desert sandstorm streaks */
  if (w.desert > 0.25) {
    weatherT += dt * (LITE ? 24 : 44) * w.desert;
    let n = 0;
    while (weatherT > 1 && n < 14) {
      weatherT -= 1; n++;
      const a = Math.random() * TAU, r = rand(2, 24);
      spawnP(P.pos.x + Math.cos(a) * r, P.pos.y + rand(0.2, 4.4), P.pos.z + Math.sin(a) * r, rand(2.8, 5.6), rand(-0.4, 0.5), rand(-0.7, 0.7), rand(1.2, 2.2), rand(0.45, 0.95), Math.random() < 0.5 ? 0xf2d488 : 0xe6c070, 0, 0.2, 0.55);
    }
  }
  /* v5: mushroom forest spores & fireflies */
  if (w.mushroom > 0.25) {
    weatherT += dt * (LITE ? 10 : 20) * w.mushroom;
    let n = 0;
    while (weatherT > 1 && n < 10) {
      weatherT -= 1; n++;
      const a = Math.random() * TAU, r = rand(2, 20);
      const x = P.pos.x + Math.cos(a) * r, z = P.pos.z + Math.sin(a) * r;
      if (Math.random() < 0.6) spawnP(x, P.pos.y + rand(0.6, 3.6), z, rand(-0.35, 0.35), rand(0.1, 0.6), rand(-0.35, 0.35), rand(1.8, 3.2), rand(0.4, 0.85), Math.random() < 0.5 ? 0xfff0a0 : 0xbfffc8, 0, 0.3, 0.8);
      else spawnP(x, P.pos.y + rand(0.4, 3.2), z, rand(-0.4, 0.4), rand(0.25, 0.8), rand(-0.4, 0.4), rand(1.8, 3.0), rand(0.5, 1.0), Math.random() < 0.5 ? 0xc59bff : 0x7fe8ff, 0, 0.3, 0.7);
    }
  }
  /* v5: clockwork ruins steam puffs & embers */
  if (w.clock > 0.25) {
    weatherT += dt * (LITE ? 14 : 26) * w.clock;
    let n = 0;
    while (weatherT > 1 && n < 10) {
      weatherT -= 1; n++;
      const a = Math.random() * TAU, r = rand(2, 20);
      const x = P.pos.x + Math.cos(a) * r, z = P.pos.z + Math.sin(a) * r;
      if (Math.random() < 0.6) spawnP(x, P.pos.y + rand(0.4, 3.0), z, rand(-0.3, 0.3), rand(1.0, 2.4), rand(-0.3, 0.3), rand(1.4, 2.6), rand(0.8, 1.5), 0xd8d2cc, 0, 0.2, 0.4);
      else spawnP(x, P.pos.y + rand(0.5, 4.0), z, rand(-0.6, 0.6), rand(0.4, 1.5), rand(-0.6, 0.6), rand(1.2, 2.2), rand(0.45, 0.95), Math.random() < 0.5 ? 0xffc65a : 0xff9a3c, 0, 0.3, 0.85);
    }
  }
}
let cullT = 0, lastCullX = 1e9, lastCullZ = 1e9;
function updateWorldCullNow() {
  const px = P.pos.x, pz = P.pos.z;
  lastCullX = px; lastCullZ = pz;
  for (let i = 0; i < terrainChunks.length; i++) { const c = terrainChunks[i]; c.mesh.visible = Math.hypot(px - c.x, pz - c.z) < CULL_DIST + c.r; }
  const propR = (LITE ? 126 : 152);
  for (let i = 0; i < propGroups.length; i++) { const g = propGroups[i]; g.obj.visible = Math.hypot(px - g.x, pz - g.z) < propR + 20; }
  staticRoot.visible = Math.hypot(px, pz) < 200;
  biomeGroups.frost.visible = Math.hypot(px - FROST.x, pz - FROST.z) < FROST.r + 92;
  biomeGroups.volcano.visible = Math.hypot(px - VOLCANO.x, pz - VOLCANO.z) < VOLCANO.r + 92;
  biomeGroups.sky.visible = Math.hypot(px - SKY.x, pz - SKY.z) < SKY.r + 92;
  biomeGroups.coral.visible = Math.hypot(px - CORAL.x, pz - CORAL.z) < CORAL.r + 92;
  biomeGroups.desert.visible = Math.hypot(px - DESERT.x, pz - DESERT.z) < DESERT.r + 92;
  biomeGroups.mushroom.visible = Math.hypot(px - MUSH.x, pz - MUSH.z) < MUSH.r + 92;
  biomeGroups.clock.visible = Math.hypot(px - CLOCK.x, pz - CLOCK.z) < CLOCK.r + 92;
  cloudSea.visible = Math.hypot(px - SKY.x, pz - SKY.z) < 320;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!e.alive) continue;
    e.group.visible = Math.hypot(px - e.pos.x, pz - e.pos.z) < 150;
  }
}
function updateWorldCull(dt) {
  cullT -= dt;
  if (cullT <= 0 || Math.hypot(P.pos.x - lastCullX, P.pos.z - lastCullZ) > 3) { cullT = 0.2; updateWorldCullNow(); }
}

let lastNow = performance.now();
let startedFirstCull = false;
function frame(now) {
  requestAnimationFrame(frame);
  let rawDt = Math.max(0, Math.min((now - lastNow) / 1000, 0.05));
  lastNow = now;
  state.realTime += rawDt;
  let dt;
  if (state.hitstop > 0) { state.hitstop -= rawDt; dt = rawDt * 0.05; }
  else {
    if (state.slowmo > 0) { state.slowmo -= rawDt; state.timeScale = 0.32; } else state.timeScale = 1;
    dt = rawDt * state.timeScale;
  }
  uWind.value = state.realTime;
  uTime.value = state.realTime;
  updateBgm(rawDt);
  for (let i = 0; i < animators.length; i++) animators[i](state.realTime, rawDt);
  for (let i = 0; i < crystalAnim.length; i++) crystalAnim[i](state.realTime);
  for (let i = 0; i < skyAnim.length; i++) skyAnim[i](state.realTime, rawDt);
  cloudGroup.rotation.y += rawDt * 0.008;

  const paused = state.started && (isModalOpen() || state.frozen);
  if (state.started && !paused && P.state !== 'dead') state.playTime = (state.playTime || 0) + rawDt;
  if (!startedFirstCull) { startedFirstCull = true; updateWorldCullNow(); }
  if (state.started && !paused) {
    updateV14(dt);
    updatePlayer(dt);
    updateGates(dt);
    updateFairy(dt);
    /* v7: cartography — ink the map around the walking hero (~42u sight) */
    fogTickT -= rawDt;
    if (fogTickT <= 0) { fogTickT = 0.12; if (P.state !== 'dead') revealFog(P.pos.x, P.pos.z, 42, 1); }
    fogSaveT -= rawDt;
    if (fogSaveT <= 0) { fogSaveT = 2.5; fogSave(); }
    /* v7: NPC 대화창은 말을 걸었던 NPC에게서 5.5u 이상 멀어지면 자동으로 닫힌다 */
    if (dialogOpen && dialogNpc && Math.hypot(P.pos.x - dialogNpc.x, P.pos.z - dialogNpc.z) > 5.5) closeNpcDialog();
    updateBurnDots(dt);
    for (let i = 0; i < enemies.length; i++) enemies[i].update(dt);
    updateWaves(dt);
    updateActiveFx(dt);
    updatePickups(dt);
    updateHazards(dt);
    const z = zoneAt(P.pos.x, P.pos.z, P.pos.y);
    if (z !== state.zone) {
      state.zone = z;
      const zz = ZONES[z];
      zonePillEl.textContent = zz.name;
      showBanner(zz.name, zz.sub, 2.0);
      if (REGION_LORE[z]) journalUnlock('region_' + z, true);
    }
    const bgmKeyNow = bgmKeyForZone(z, P.pos.x, P.pos.z, P.pos.y);
    if (bgmKeyNow !== bgmCurKey) switchBgm(bgmKeyNow);
  } else if (!state.started) {
    P.vel.set(0, 0, 0);
    for (let i = 0; i < enemies.length; i++) enemies[i].update(dt);
    updatePickups(dt);
    updateHazards(dt);
  }
  if (!paused) {
    updateHeroVisual(dt);
    updateGhosts(dt);
    updateTelegraphs(dt);
    updateSprings(dt);
    updateFxRings(rawDt);
    updateParticles(dt);
    updateCamera(rawDt);
  }
  const wAmb = updateBiomeAmbient(rawDt);
  if (state.started && !paused) updateWeather(dt, wAmb);
  if (wAmb.frost < 0.5 && wAmb.volcano < 0.5 && wAmb.coral < 0.5 && wAmb.desert < 0.5 && wAmb.clock < 0.5) {
    state.floatT -= dt;
    if (state.floatT <= 0) { state.floatT = rand(0.1, 0.26); spawnFirefly(); }
  }
  updateWorldCull(rawDt);
  updateHUD();
  drawMinimap();
  if (isModalOpen() && mapModal && !mapModal.classList.contains('hidden')) {
    state.mapRedrawT = (state.mapRedrawT || 0) - rawDt;
    if (state.mapRedrawT <= 0) { state.mapRedrawT = 0.4; drawWorldMap(); }
  }

  sun.position.set(P.pos.x + SUN_OFF.x, P.pos.y + SUN_OFF.y, P.pos.z + SUN_OFF.z);
  sun.target.position.set(P.pos.x, P.pos.y, P.pos.z);
  if (window.__sky) window.__sky.position.set(camera.position.x, camera.position.y - 40, camera.position.z);
  pMat.uniforms.uScale.value = renderer.getPixelRatio() * (window.innerHeight / 820);
  renderer.render(scene, camera);
}

/* debug / verification hook */
window.__zelda = {
  state: state, stats: stats, P: P, enemies: enemies, hazards: hazards, pickups: pickups, pots: pots, boss: boss, hero: hero,
  springs: springs, ISLAND: ISLAND, RAVINE: RAVINE, CITADEL: CITADEL, w2m: w2m, MM_S: MM_S, zoneAt: zoneAt,
  riposteFx: riposteFx,
  consts: { ATTACK_KB: ATTACK_KB, COUNTER_KB: COUNTER_KB, RIPOSTE_KB: RIPOSTE_KB, RIPOSTE_WINDOW: RIPOSTE_WINDOW, RIPOSTE_DASH_T: RIPOSTE_DASH_T, RIPOSTE_END_T: RIPOSTE_END_T, RIPOSTE_DMG_FAST: RIPOSTE_DMG_FAST, RIPOSTE_DMG_SLOW: RIPOSTE_DMG_SLOW, RIPOSTE_FAST_WIN: RIPOSTE_FAST_WIN, HEAL_COST: HEAL_COST, HEAL_AMT: HEAL_AMT, HEAL_CAST: HEAL_CAST, HEAL_CD: HEAL_CD, LIFESTEAL_RIPOSTE: LIFESTEAL_RIPOSTE, LIFESTEAL_KILL: LIFESTEAL_KILL },
  telegraphs: telegraphs, fxRings: fxRings, parts: parts, PARRY_WINDOW: PARRY_WINDOW, RIPOSTE_WINDOW: RIPOSTE_WINDOW, HEAL_COST: HEAL_COST,
  combatUpgradeLevel: combatUpgradeLevel, parryKnockback: parryKnockback,
  FAIRY: FAIRY, fairyGoal: fairyGoal, callFairyGuide: callFairyGuide, startFairyLead: startFairyLead, updateFairy: updateFairy, showFairyHint: showFairyHint, FAIRY_BOSSES: FAIRY_BOSSES,
  V14: V14, V14_PLATS: V14_PLATS, v14PlatUnder: v14PlatUnder, v14JumpReach: v14JumpReach, updateV14: updateV14, v14Break: v14Break, v14Counts: v14Counts, v14FallRespawn: v14FallRespawn, PARRY_CD: PARRY_CD, guardDenied: guardDenied,
  rotateCamera: rotateCamera, resetCamera: resetCamera, camState: camState, camOccFactor: camOccFactor, updateCamBasis: updateCamBasis, camOffRot: camOffRot, updateCamera: updateCamera, CAM_AZ_STEP: CAM_AZ_STEP,
  GATE_ZONES: GATE_ZONES, gateZoneOf: gateZoneOf, gateRemaining: gateRemaining, gateCleared: gateCleared, unlockGateZone: unlockGateZone, refreshGateZone: function (gz) { if (window.__gateRefresh) window.__gateRefresh(gz); }, updateGates: updateGates, GATE_SOULS: GATE_SOULS, gateGuardKilled: gateGuardKilled, bossGateLocked: bossGateLocked,
  resolveColliders: resolveColliders, sweptColliders: sweptColliders, colliderPenetration: colliderPenetration, ejectFromColliders: ejectFromColliders, collidersNear: function (x, z, r) { const out = []; for (let i = 0; i < colliders.length; i++) { const c = colliders[i]; if (Math.hypot(c.x - x, c.z - z) <= r + (c.r || 0)) out.push(c); } return out; }, COLL_CELL: COLL_CELL, COLL_ITERS: COLL_ITERS, COLL_SUB_K: COLL_SUB_K,
  startGame: startGame, doAttack: doAttack, doRoll: doRoll, doMagic: doMagic, doGuard: doGuard, releaseGuard: releaseGuard, doHeal: doHeal, healPlayer: healPlayer,
  damagePlayer: damagePlayer, stunEnemy: stunEnemy, reflectOrb: reflectOrb, spawnTelegraph: spawnTelegraph, getKbScale: getKbScale, SK: SK, hitEnemy: hitEnemy,
  hitEnemy: hitEnemy, floorY: floorY, spawnShockwave: spawnShockwave, resetEnemies: resetEnemies, respawnPlayer: respawnPlayer, camera: camera, BOSS_ROOM: BOSS_ROOM, hazards: hazards, colliders: colliders, doGuard: doGuard, releaseGuard: releaseGuard,
  renderer: renderer,
  progress: progress, SK: SK, SKILL_TREES: SKILL_TREES, WARPS: WARPS, STELES: STELES, FROST: FROST, VOLCANO: VOLCANO, SKY: SKY, WORLD: WORLD,
  CORAL: CORAL, DESERT: DESERT, MUSH: MUSH, CLOCK: CLOCK, OASIS: OASIS, CLOCK_BRIDGES: CLOCK_BRIDGES, BOSS_CFG: BOSS_CFG, meteors: meteors, doStarfall: doStarfall, fireStarfall: fireStarfall,
  GAPS: GAPS, gapFloorAt: gapFloorAt, LEDGE_PLATFORMS: LEDGE_PLATFORMS, MUSH_PLATFORMS: MUSH_PLATFORMS, ABILITY_INFO: ABILITY_INFO, unlockAbility: unlockAbility, doDash: doDash, doJump: doJump, hintSeen: hintSeen,
  startAirAttack: startAirAttack, doAirHit: doAirHit, airSlash: airSlash, slashMeshes: slashMeshes, slashCores: slashCores, ATTACK_DMG: ATTACK_DMG, BASE_MAX_HP: BASE_MAX_HP, AIR_DUR: AIR_DUR, AIR_HIT: AIR_HIT,
  UPDRAFTS: UPDRAFTS, SKY_PLATFORMS: SKY_PLATFORMS, terrainChunks: terrainChunks, propGroups: propGroups, bladeWaves: bladeWaves,
  floorAt: floorAt, groundH: groundH, lavaDist: lavaDist, corridorDist: corridorDist, inLava: inLava,
  doJump: doJump, useActiveSkill: useActiveSkill, interact: interact, grantCrystal: grantCrystal, grantSP: grantCrystal, grantMaxHp: grantMaxHp,
  recalcStats: recalcStats, tryBuySkill: tryBuySkill, openSkillModal: openSkillModal, openMapModal: openMapModal, warpTo: warpTo,
  snapCamera: function () { updateCamBasis(); camLook.set(P.pos.x, P.pos.y + 1.15, P.pos.z); camera.position.set(P.pos.x + camOffRot.x, P.pos.y + camOffRot.y, P.pos.z + camOffRot.z); },
  step: function (dt, n) { for (let i = 0; i < n; i++) { state.realTime += dt; updateV14(dt); updatePlayer(dt); for (let j = 0; j < enemies.length; j++) enemies[j].update(dt); updateWaves(dt); updateActiveFx(dt); updatePickups(dt); updateHazards(dt); updateGhosts(dt); updateTelegraphs(dt); updateSprings(dt); updateFxRings(dt); updateParticles(dt); updateHUD(); } },
  BOSSES: BOSSES, breakPot: breakPot, doJump: doJump, fireWave: fireWave, fireBladeWave: fireBladeWave, perfectParry: perfectParry, perfectGuard: perfectParry,
  swordClash: swordClash, canSwordClash: canSwordClash, enemySlashClashReady: enemySlashClashReady, playerSlashActive: playerSlashActive, spawnOrb: spawnOrb, spawnClashBurst: spawnClashBurst, spawnGuardSpark: spawnGuardSpark, parryShockwave: parryShockwave,
  ATTACK_DUR: ATTACK_BASE_DUR, ATTACK_HIT: ATTACK_HIT, ATTACK_BASE_DUR: ATTACK_BASE_DUR, attackDurOf: attackDurOf, attackRecoverOf: attackRecoverOf, attackSpeedMult: attackSpeedMult, AIR_RANGE: AIR_RANGE, CLASH_HITSTOP: CLASH_HITSTOP, CLASH_LOCK: CLASH_LOCK, CLASH_WINDOW: CLASH_WINDOW, CLASH_AIR_WINDOW: CLASH_AIR_WINDOW, CLASH_BOSS_STAGGER: CLASH_BOSS_STAGGER,
  skillFx: skillFx, keys: keys, getNearInteract: function () { return nearInteract; },
  KEY_PRESETS: KEY_PRESETS, keyPreset: keyPreset, setKeyPreset: setKeyPreset, toggleKeyPreset: toggleKeyPreset, fmtKeys: fmtKeys, refreshKeyPresetUI: refreshKeyPresetUI, keyActionMap: function () { return keyActionMap; }, keyGuardCodes: function () { return keyGuardCodes; },
  freeze: function (on) { state.frozen = !!on; }, camLook: camLook, scene: scene, THREE: THREE, cloudSea: cloudSea, biomeGroups: biomeGroups, mapCanvas: mapCanvas, drawMinimap: drawMinimap, updateWorldCullNow: updateWorldCullNow, flushInstancesNow: function () { updateWorldCullNow(); },
  drawWorldMap: drawWorldMap, mapCanvasReady: function () { return !!worldMapCanvas; },
  snapAmbient: function () { for (let i = 0; i < 140; i++) updateBiomeAmbient(0.08); },
  setInput: function (x, y) { joy.active = (x !== 0 || y !== 0); joy.x = x; joy.y = y; },
  clearInput: function () { joy.active = false; joy.x = 0; joy.y = 0; },
  WINDROAD: WINDROAD, CAM_OFF: CAM_OFF, camForward: camForward, camRight: camRight, START: START, SAFE_ZONE: SAFE_ZONE, VILLAGE: VILLAGE, inSafeZone: inSafeZone, SEALS: SEALS, SEAL_TIERS: SEAL_TIERS, SEAL_DEFS: SEAL_DEFS, unlockSealTier: unlockSealTier, checkSealProgress: checkSealProgress, resolveSealBlock: resolveSealBlock,
  RELICS: RELICS, relicOwned: relicOwned, awakenRelic: awakenRelic, closeAwaken: closeAwaken, NPCS: NPCS, DUNGEON_DEFS: DUNGEON_DEFS, DUNGEONS: DUNGEONS, DUNGEON_CHESTS: DUNGEON_CHESTS, spawnDungeonChest: spawnDungeonChest,
  CRYSTALS: CRYSTALS, CRYSTAL_DEFS: CRYSTAL_DEFS, collectCrystal: collectCrystal, TRAIN_DUMMIES: TRAIN_DUMMIES, DIFF: DIFF, zoneDiffAt: zoneDiffAt, parryWindowNow: parryWindowNow, resetGameProgress: resetGameProgress,
  closeMapModal: closeMapModal, closeSkillModal: closeSkillModal, npcTalk: npcTalk, closeNpcDialog: closeNpcDialog, showPrologueLine: showPrologueLine, showEnding: showEnding, returnToVillage: returnToVillage, goalText: goalText, PT: PT, ptex: ptex, renderRelicPanel: renderRelicPanel, SAVE_VERSION: SAVE_VERSION,
  fogMap: fogMap, fogAt: fogAt, isCharted: isCharted, revealFog: revealFog, fogPercent: fogPercent, fogResetVillage: fogResetVillage, fogSave: fogSave, fogLoad: fogLoad, FOG_RES: FOG_RES, FOG_CELL: FOG_CELL, ARENA_FLOORS: ARENA_FLOORS, arenaFloorAt: arenaFloorAt, terrainMeshH: terrainMeshH, inDungeonBgmZone: inDungeonBgmZone, applyTouchUI: applyTouchUI, getTouchUI: function () { return touchUIOn; }, setTouchUI: function (v) { touchUIOn = !!v; try { localStorage.setItem('aurelia_touchui', touchUIOn ? '1' : '0'); } catch (e) {} applyTouchUI(); },
  journalUnlock: journalUnlock, journalMeta: journalMeta, journalCount: journalCount, journalTotal: journalTotal, openJournalModal: openJournalModal, closeJournalModal: closeJournalModal, renderJournal: renderJournal, BOSS_LORE: BOSS_LORE, NPC_LORE: NPC_LORE, REGION_LORE: REGION_LORE, HERO_LORE: HERO_LORE, SKY_TEMPLE_Y: SKY_TEMPLE_Y, MUSH_POND: MUSH_POND, WARP_DEFS: WARP_DEFS, WARPS: WARPS, CORAL_BRIDGES: CORAL_BRIDGES, DESERT_CAUSEWAY: DESERT_CAUSEWAY, DUNGEON_DEFS: DUNGEON_DEFS, SKY_BRIDGES: SKY_BRIDGES, SKY_PLATFORMS: SKY_PLATFORMS, UPDRAFTS: UPDRAFTS, CITADEL: CITADEL, SPAWN: SPAWN, startBgmForCurrentZone: startBgmForCurrentZone, switchBgm: switchBgm, bgmKeyForZone: bgmKeyForZone, getBgmKey: function () { return bgmCurKey; },
  bgm: { tracks: BGM_TRACKS, zoneMap: BGM_ZONE, players: bgmPlayers, switchBgm: switchBgm, keyForZone: bgmKeyForZone, updateBgm: updateBgm,
    key: function () { return bgmCurKey; }, vol: function () { return bgmCurVol; }, prevKey: function () { return bgmPrevKey; }, prevVol: function () { return bgmPrevVol; }, volMax: BGM_VOL }
};

requestAnimationFrame(frame);

})();
