import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Arena, { type ArenaGameEvent, type SkillPickupNotice, type Spoils } from "./Arena";
import DoxGate from "./DoxGate";
import { skillDetail, skillName, t, type Lang } from "../game/i18n";
import { getGameStats } from "../game/data";
import { usePotionEffects } from "../game/potions";
import { SKILL_MAP, SKILL_ROOT_ID } from "../game/skills";
import type { NetworkNode, PotionId } from "../game/types";
import type { GraphicsLevel } from "../game/settings";

interface EndlessModeProps {
  nickname: string;
  lang: Lang;
  graphics: GraphicsLevel;
  level: number;
  xp: number;
  xpRequired: number;
  /** Potion slots from the skill tree (1 by default). */
  potionSlots: number;
  onEarn: (amount: number) => void;
  onSkillNotice: (notice: SkillPickupNotice) => void;
  /** In-combat events for achievement counters. */
  onGameEvent?: (event: ArenaGameEvent) => void;
  /** Level 16+ paints the whole screen red while the run lasts. */
  onFury: (fury: boolean) => void;
  onExit: () => void;
}

type Phase = "battle" | "dox" | "over";

interface RunState {
  runId: number;
  level: number;
  wave: number;
  phase: Phase;
  target: NetworkNode;
  earned: number;
}

const WAVES_PER_LEVEL = 5;
const NODE_CLEAR_BONUS = 50;

function makeTarget(level: number, wave: number, runId: number): NetworkNode {
  const encrypted = wave === 3;
  const boss = wave === WAVES_PER_LEVEL && level % 5 === 0;
  const kind: NetworkNode["kind"] = boss ? "boss" : encrypted ? "encrypted" : "workstation";
  const difficultyBand = Math.floor((level - 1) / 15);
  const enemyCount = boss
    ? Math.min(16, 3 + Math.floor(level / 2) + difficultyBand)
    : encrypted
      ? Math.min(14, 4 + level + difficultyBand)
      : Math.min(18, 3 + level * 2 + difficultyBand);

  const suffix = `${runId.toString(36)}${level.toString(36)}${wave.toString(36)}${Math.floor(Math.random() * 36 ** 3).toString(36)}`.toUpperCase().slice(0, 5);
  return {
    id: `endless-${runId}-${level}-${wave}-${Date.now().toString(36)}`,
    hostname: boss ? `BLACKICE-${suffix}` : encrypted ? `CIPHER-${suffix}` : `ENDLESS-${suffix}`,
    level,
    kind,
    enemyCount,
    reward: 0,
    unlocked: true,
  };
}

function initialRun(runId: number): RunState {
  return {
    runId,
    level: 1,
    wave: 1,
    phase: "battle",
    target: makeTarget(1, 1, runId),
    earned: 0,
  };
}

/**
 * Endless mode: 5 waves per level, a boss every 5th level, one dox-gated
 * encrypted node per level. Only reward is +$15 every 60 seconds.
 *
 * Inventory rules: potions you bought with money are safe outside the run —
 * the run starts with a CLEARED belt, refilled by chest drops. When the run
 * ends, the saved game inventory comes back untouched.
 */
export default function EndlessMode({ nickname, lang, graphics, level, xp, xpRequired, potionSlots, onEarn, onSkillNotice, onGameEvent, onFury, onExit }: EndlessModeProps) {
  const [run, setRun] = useState<RunState>(() => initialRun(1));
  // Endless is a roguelike: purchased profile skills are ignored; chest skills
  // apply only to this run and are reset when the run restarts or exits.
  const [runSkills, setRunSkills] = useState<string[]>([]);
  // Run potion belt — cleared at the start; chest drops refill it.
  const [runPotions, setRunPotions] = useState<PotionId[]>([]);
  const potionRuntime = usePotionEffects();
  const runStats = useMemo(() => getGameStats([SKILL_ROOT_ID, ...runSkills], {}), [runSkills]);
  const runSkillSet = useMemo(() => Array.from(new Set([SKILL_ROOT_ID, ...runSkills])), [runSkills]);
  const onEarnRef = useRef(onEarn);
  onEarnRef.current = onEarn;

  const fury = run.level > 15;
  useEffect(() => {
    onFury(fury);
  }, [fury, onFury]);
  useEffect(() => () => onFury(false), [onFury]);

  const collectRunSkill = useCallback((skillId: string) => {
    const skill = SKILL_MAP[skillId];
    if (!skill || skillId === SKILL_ROOT_ID) return;
    setRunSkills((current) => current.includes(skillId) ? current : [...current, skillId]);
    onSkillNotice({ id: skill.id, name: skillName(skill.id, lang), detail: skillDetail(skill.id, lang) });
  }, [lang, onSkillNotice]);

  /** A chest potion joins the run belt — unless every slot is full. */
  const collectRunPotion = useCallback((id: PotionId) => {
    setRunPotions((current) => current.length >= potionSlots ? current : [...current, id]);
  }, [potionSlots]);

  // Endless pays exactly +$50 for every cleared computer.
  const advance = useCallback(() => {
    setRun((current) => {
      let { level, wave } = current;
      if (wave < WAVES_PER_LEVEL) wave += 1;
      else {
        wave = 1;
        level += 1;
      }
      const target = makeTarget(level, wave, current.runId);
      return {
        ...current,
        level,
        wave,
        phase: wave === 3 ? "dox" : "battle",
        target,
      };
    });
  }, []);

  const handleFinish = useCallback((won: boolean, _durationMs: number, _spoils: Spoils) => {
    if (!won) {
      setRun((current) => ({ ...current, phase: "over" }));
      return;
    }
    onEarnRef.current(NODE_CLEAR_BONUS);
    setRun((current) => ({ ...current, earned: current.earned + NODE_CLEAR_BONUS }));
    advance();
  }, [advance, onEarn]);

  const handleDoxSuccess = useCallback(() => {
    setRun((current) => ({ ...current, phase: "battle" }));
  }, []);

  const restart = useCallback(() => {
    setRun((current) => initialRun(current.runId + 1));
    setRunSkills([]);
    // Fresh run — the belt is cleared again, effects are reset.
    setRunPotions([]);
    potionRuntime.reset();
  }, [potionRuntime]);

  const drinkFromSlot = useCallback((index: number) => {
    const id = runPotions[index];
    if (!id) return;
    setRunPotions((current) => current.filter((_, slot) => slot !== index));
    potionRuntime.drink(id);
  }, [potionRuntime, runPotions]);

  const target = run.target;
  const encryptedIncoming = run.phase === "dox";
  const bossIncoming = run.wave === WAVES_PER_LEVEL && run.level % 5 === 0 && run.phase === "battle";

  return (
    <div className="endless-screen" data-fury={fury ? "true" : undefined} aria-label={t(lang, "endless.badge")}>
      {run.phase === "dox" && (
        <DoxGate hostname={target.hostname} lang={lang} onSuccess={handleDoxSuccess} onCancel={onExit} />
      )}

      {run.phase === "battle" && (
        <Arena
          key={target.id}
          target={target}
          nickname={nickname}
          stats={runStats}
          reward={0}
          level={level}
          xp={xp}
          xpRequired={xpRequired}
          lang={lang}
          graphics={graphics}
          ownedSkills={runSkillSet}
          endlessMode
          potions={runPotions}
          potionSlots={potionSlots}
          potionEffects={potionRuntime.effects}
          onPotionUse={drinkFromSlot}
          onPotionPickup={collectRunPotion}
          onSkillPickup={collectRunSkill}
          onSkillNotice={onSkillNotice}
          onGameEvent={onGameEvent}
          onFinish={handleFinish}
          onAbandon={() => setRun((current) => ({ ...current, phase: "over" }))}
          onMenu={onExit}
        />
      )}

      {run.phase === "over" && (
        <div className="endless-over">
          <section className="endless-over-card" role="dialog" aria-modal="true">
            <span className="endless-over-kicker"><i className="signal-dot danger-dot" /> {t(lang, "endless.over")}</span>
            <h2>{t(lang, "endless.over")}<span className="accent-dot">.</span></h2>
            <p>{t(lang, "endless.overDesc", { amount: run.earned })}</p>
            <div className="endless-over-stats">
              <span><i>{t(lang, "endless.level", { level: run.level })}</i></span>
              <span><i>{t(lang, "endless.wave", { wave: Math.min(run.wave, WAVES_PER_LEVEL) })}</i></span>
              <span><i>+${run.earned}</i></span>
            </div>
            <button className="endless-btn primary" onClick={restart}>{t(lang, "endless.restart")}</button>
            <button className="endless-btn" onClick={onExit}>{t(lang, "endless.toMenu")}</button>
          </section>
        </div>
      )}

      {run.phase !== "over" && (
        <aside className="endless-hud" aria-live="polite">
          <div className="endless-hud-top">
            <span className="endless-badge">∞ {t(lang, "endless.badge")}</span>
            <button type="button" className="endless-exit" onClick={onExit}>{t(lang, "endless.exit")}</button>
          </div>
          <div className="endless-hud-row">
            <b>{t(lang, "endless.level", { level: run.level })}</b>
            <span>{t(lang, "endless.wave", { wave: run.wave })}</span>
          </div>
          <div className="endless-hud-row income">
            <b>{t(lang, "endless.perComputer")}</b>
            <span>{t(lang, "endless.nodeBonus")}</span>
          </div>
          {fury && <div className="endless-hud-note fury">{t(lang, "endless.fury")}</div>}
          {fury && <div className="endless-hud-note warn">{t(lang, "endless.spikeHint")}</div>}
          {encryptedIncoming && <div className="endless-hud-note warn">{t(lang, "endless.encrypted")}</div>}
          {bossIncoming && <div className="endless-hud-note boss">{t(lang, "endless.boss")}</div>}
          <div className="endless-hud-note">{t(lang, "endless.popupHint")}</div>
        </aside>
      )}
    </div>
  );
}
