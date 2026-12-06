import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { createFakeIp } from "../game/data";
import { generateDesk, type DeskItem, type ItemKind } from "../game/items";
import { itemName, t, type Lang } from "../game/i18n";
import type { NetworkNode } from "../game/types";

interface ItemHuntProps {
  node: NetworkNode;
  lang: Lang;
  onCancel: () => void;
  onAccess: (node: NetworkNode, ipAddress: string) => void;
  onFail: (node: NetworkNode) => void;
}

interface DragState {
  uid: number;
  pointerId: number;
  offsetX: number;
  offsetY: number;
  startX: number;
  startY: number;
  startTime: number;
  moved: boolean;
  samples: { x: number; y: number; t: number }[];
}

const MAX_MISTAKES = 3;
/** A press counts as a click (select) only if it is short and barely moves. */
const CLICK_MAX_MS = 320;
const CLICK_MAX_MOVE = 6;

export default function ItemHunt({ node, lang, onCancel, onAccess, onFail }: ItemHuntProps) {
  const tableRef = useRef<HTMLDivElement>(null);
  const itemsRef = useRef<DeskItem[]>([]);
  const elementsRef = useRef(new Map<number, HTMLDivElement>());
  const writtenRef = useRef(new Map<number, { transform: string; z: number }>());
  const dragRef = useRef<DragState | null>(null);
  const sizeRef = useRef({ width: 800, height: 480 });
  const zCounter = useRef(1000);
  const [target, setTarget] = useState<ItemKind | null>(null);
  const [items, setItems] = useState<DeskItem[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [mistakes, setMistakes] = useState(0);
  const [feedback, setFeedback] = useState<{ tone: "error" | "good"; text: string } | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [solvedIp, setSolvedIp] = useState("");
  const [lockedOut, setLockedOut] = useState(false);

  // Generate a fresh desk once the table has a real size.
  useEffect(() => {
    const table = tableRef.current;
    if (!table) return;
    const rect = table.getBoundingClientRect();
    sizeRef.current = { width: Math.max(320, rect.width), height: Math.max(260, rect.height) };
    const difficulty = Math.floor((node.level - 1) / 15);
    const desk = generateDesk(sizeRef.current.width, sizeRef.current.height, difficulty);
    itemsRef.current = desk.items;
    zCounter.current = desk.items.length + 10;
    setTarget(desk.target);
    setItems(desk.items);
  }, [node.id, node.level]);

  useEffect(() => {
    const table = tableRef.current;
    if (!table) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      sizeRef.current = { width: entry.contentRect.width, height: entry.contentRect.height };
    });
    observer.observe(table);
    return () => observer.disconnect();
  }, []);

  // Physics loop: writes transforms straight to the DOM for smooth 60fps motion.
  useEffect(() => {
    let frame = 0;
    let previous = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.033, (now - previous) / 1000);
      previous = now;
      const { width, height } = sizeRef.current;
      const friction = Math.exp(-3.4 * dt);
      const spinFriction = Math.exp(-2.6 * dt);

      for (const item of itemsRef.current) {
        const dragging = dragRef.current?.uid === item.uid;
        if (!dragging) {
          item.x += item.vx * dt;
          item.y += item.vy * dt;
          item.rotation += item.spin * dt;
          item.vx *= friction;
          item.vy *= friction;
          item.spin *= spinFriction;
          const half = item.size / 2;
          if (item.x < half) { item.x = half; item.vx = Math.abs(item.vx) * 0.55; item.spin *= -0.7; }
          if (item.x > width - half) { item.x = width - half; item.vx = -Math.abs(item.vx) * 0.55; item.spin *= -0.7; }
          if (item.y < half) { item.y = half; item.vy = Math.abs(item.vy) * 0.55; item.spin *= -0.7; }
          if (item.y > height - half) { item.y = height - half; item.vy = -Math.abs(item.vy) * 0.55; item.spin *= -0.7; }
          if (Math.abs(item.vx) < 2) item.vx = 0;
          if (Math.abs(item.vy) < 2) item.vy = 0;
          if (Math.abs(item.spin) < 2) item.spin = 0;
        }
        const element = elementsRef.current.get(item.uid);
        if (element) {
          // Skip DOM writes for resting items: a still pile costs ~nothing per frame.
          const transform = `translate(${(item.x - item.size / 2).toFixed(1)}px, ${(item.y - item.size / 2).toFixed(1)}px) rotate(${item.rotation.toFixed(1)}deg) scale(${dragging ? 1.14 : 1})`;
          const written = writtenRef.current.get(item.uid);
          if (!written || written.transform !== transform) element.style.transform = transform;
          if (!written || written.z !== item.z) element.style.zIndex = String(item.z);
          writtenRef.current.set(item.uid, { transform, z: item.z });
        }
      }
      frame = requestAnimationFrame(step);
    };

    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, []);

  const tablePoint = useCallback((clientX: number, clientY: number) => {
    const rect = tableRef.current?.getBoundingClientRect();
    return { x: clientX - (rect?.left ?? 0), y: clientY - (rect?.top ?? 0) };
  }, []);

  function grab(event: ReactPointerEvent<HTMLDivElement>, item: DeskItem) {
    if (event.button !== 0 || solvedIp || lockedOut) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = tablePoint(event.clientX, event.clientY);
    zCounter.current += 1;
    item.z = zCounter.current;
    item.vx = 0;
    item.vy = 0;
    item.spin = 0;
    dragRef.current = {
      uid: item.uid,
      pointerId: event.pointerId,
      offsetX: point.x - item.x,
      offsetY: point.y - item.y,
      startX: event.clientX,
      startY: event.clientY,
      startTime: performance.now(),
      moved: false,
      samples: [{ x: point.x, y: point.y, t: performance.now() }],
    };
  }

  function drag(event: ReactPointerEvent<HTMLDivElement>, item: DeskItem) {
    const state = dragRef.current;
    if (!state || state.uid !== item.uid || state.pointerId !== event.pointerId) return;
    const point = tablePoint(event.clientX, event.clientY);
    if (Math.hypot(event.clientX - state.startX, event.clientY - state.startY) > CLICK_MAX_MOVE) state.moved = true;
    const { width, height } = sizeRef.current;
    const half = item.size / 2;
    item.x = Math.max(half, Math.min(width - half, point.x - state.offsetX));
    item.y = Math.max(half, Math.min(height - half, point.y - state.offsetY));
    const now = performance.now();
    state.samples.push({ x: point.x, y: point.y, t: now });
    state.samples = state.samples.filter((sample) => now - sample.t < 90);
  }

  function release(event: ReactPointerEvent<HTMLDivElement>, item: DeskItem) {
    const state = dragRef.current;
    if (!state || state.uid !== item.uid || state.pointerId !== event.pointerId) return;
    dragRef.current = null;
    const elapsed = performance.now() - state.startTime;

    // Short press without movement → select. Holding still does NOT select.
    if (!state.moved && elapsed <= CLICK_MAX_MS) {
      setSelected((current) => (current === item.uid ? null : item.uid));
      setFeedback(null);
      return;
    }

    // Throw: velocity from the last ~90ms of pointer movement.
    const first = state.samples[0];
    const last = state.samples[state.samples.length - 1];
    if (first && last && last.t > first.t) {
      const seconds = (last.t - first.t) / 1000;
      const limit = 2600;
      item.vx = Math.max(-limit, Math.min(limit, (last.x - first.x) / seconds));
      item.vy = Math.max(-limit, Math.min(limit, (last.y - first.y) / seconds));
      item.spin = (item.vx * 0.35 + item.vy * 0.15) * (Math.random() < 0.5 ? -1 : 1);
    }
  }

  function choose() {
    if (selected === null || !target || solvedIp || lockedOut) return;
    const item = itemsRef.current.find((entry) => entry.uid === selected);
    if (!item) return;

    if (item.kind.id === target.id) {
      setSolvedIp(createFakeIp());
      setFeedback({ tone: "good", text: t(lang, "hunt.correct") });
      return;
    }

    const nextMistakes = mistakes + 1;
    setMistakes(nextMistakes);
    setShakeKey((key) => key + 1);
    setSelected(null);
    if (nextMistakes >= MAX_MISTAKES) {
      setLockedOut(true);
      setFeedback({ tone: "error", text: t(lang, "hunt.locked") });
      return;
    }
    setFeedback({ tone: "error", text: t(lang, "hunt.wrong", { name: itemName(item.kind.id, lang), left: MAX_MISTAKES - nextMistakes }) });
  }

  const selectedItem = selected === null ? null : items.find((item) => item.uid === selected) ?? null;

  return (
    <div className="modal-backdrop hunt-backdrop">
      <section className="hunt-window" role="dialog" aria-modal="true" aria-labelledby="hunt-title">
        <header className="hunt-top">
          <div className="cipher-window-brand"><span className="terminal-glyph">&gt;_</span><span>{t(lang, "hunt.brand")}</span></div>
          <div className="cipher-target"><i className="signal-dot danger-dot" /> {t(lang, "cipher.target")} <b>{node.hostname}</b></div>
          <button className="icon-close" onClick={onCancel} aria-label={t(lang, "hunt.close")}>×</button>
        </header>

        <div className="hunt-layout">
          <aside className="hunt-brief">
            <div className="eyebrow"><span className="signal-dot danger-dot" /> {t(lang, "hunt.seal")}</div>
            <h2 id="hunt-title">{t(lang, "hunt.title")}<span className="accent-dot">.</span></h2>
            <p>{t(lang, "hunt.desc")}</p>

            <div className="hunt-target-card">
              <small>{t(lang, "hunt.wanted")}</small>
              <span className="hunt-target-emoji" aria-hidden="true">{target?.emoji ?? "…"}</span>
              <b>{target ? itemName(target.id, lang) : "…"}</b>
            </div>

            <div className="hunt-selection">
              <small>{t(lang, "hunt.selected")}</small>
              <b>{selectedItem ? <><span aria-hidden="true">{selectedItem.kind.emoji}</span> {itemName(selectedItem.kind.id, lang)}</> : t(lang, "hunt.selectedNone")}</b>
            </div>

            <div className="hunt-strikes" aria-label={`${mistakes}/${MAX_MISTAKES}`}>
              <small>{t(lang, "hunt.mistakes")}</small>
              <span>{Array.from({ length: MAX_MISTAKES }, (_, index) => <i key={index} className={index < mistakes ? "is-used" : ""} />)}</span>
            </div>

            {feedback && <p key={shakeKey} className={`hunt-feedback hunt-${feedback.tone}`} role="status">{feedback.text}</p>}

            {solvedIp ? (
              <>
                <div className="cipher-success"><span className="success-check">✓</span><div><small>{t(lang, "cipher.ipSolved")}</small><strong>{solvedIp}</strong></div></div>
                <button className="cipher-submit hunt-choose" onClick={() => onAccess(node, solvedIp)}>{t(lang, "hunt.enterBattle")} <span>↗</span></button>
              </>
            ) : lockedOut ? (
              <button className="cipher-submit hunt-choose hunt-failed" onClick={() => onFail(node)}>{t(lang, "hunt.close")} <span>×</span></button>
            ) : (
              <button className="cipher-submit hunt-choose" disabled={selected === null} onClick={choose}>{t(lang, "hunt.choose")} <span>↗</span></button>
            )}

            <ul className="hunt-help">
              <li>{t(lang, "hunt.helpPress")}</li>
              <li>{t(lang, "hunt.helpDrag")}</li>
              <li>{t(lang, "hunt.helpThrow")}</li>
            </ul>
          </aside>

          <div ref={tableRef} className={`hunt-table ${lockedOut ? "is-locked" : ""}`}>
            <div className="hunt-table-grain" />
            {items.map((item) => (
              <div
                key={item.uid}
                ref={(element) => {
                  if (element) elementsRef.current.set(item.uid, element);
                  else elementsRef.current.delete(item.uid);
                }}
                className={`hunt-item ${selected === item.uid ? "is-selected" : ""}`}
                style={{ width: item.size, height: item.size, fontSize: item.size * 0.72 }}
                onPointerDown={(event) => grab(event, item)}
                onPointerMove={(event) => drag(event, item)}
                onPointerUp={(event) => release(event, item)}
                onPointerCancel={(event) => release(event, item)}
                role="button"
                aria-label={itemName(item.kind.id, lang)}
              >
                <span aria-hidden="true">{item.kind.emoji}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
