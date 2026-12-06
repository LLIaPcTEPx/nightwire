import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { t, type Lang } from "../game/i18n";

export interface PopupWindow {
  id: number;
  x: number;
  y: number;
  text: string;
  title: string;
  z: number;
  /**
   * Boss windows: the ✕ is dead, they must be smashed against a screen edge
   * (two hard impacts). Encrypted-node windows: a normal ✕ in the top-right
   * corner opens/closes them.
   */
  smash?: boolean;
}

interface PopupStormProps {
  windows: PopupWindow[];
  lang: Lang;
  onClose: (id: number) => void;
  onDrag: (id: number, x: number, y: number) => void;
}

/** Impact speed needed for an edge hit to count as a boss smash (px/s). */
const SMASH_SPEED_BOSS = 520;
/** Minimum time between two counted impacts of the same window (ms). */
const IMPACT_COOLDOWN = 170;
/** Two solid edge impacts break a smash window. */
const SMASHES_TO_BREAK = 2;

interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  lastImpact: number;
  smashes: number;
}

/**
 * Hostile "ICE" windows during protected-node and boss combat.
 *
 * smash (boss):  dead ✕ — grab and smash the window into any screen edge, twice.
 * open (cipher): plain ✕ button — click it to close.
 */
export default function PopupStorm({ windows, lang, onClose, onDrag }: PopupStormProps) {
  const layerRef = useRef<HTMLDivElement>(null);
  const elements = useRef(new Map<number, HTMLDivElement>());
  const bodies = useRef(new Map<number, Body>());
  const drag = useRef<{ id: number; offsetX: number; offsetY: number; lastT: number; pointerId: number } | null>(null);
  const [smashes, setSmashes] = useState<Record<number, number>>({});
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const windowsRef = useRef(windows);
  windowsRef.current = windows;

  function bodyFor(popup: PopupWindow, element: HTMLDivElement): Body {
    let body = bodies.current.get(popup.id);
    if (!body) {
      body = {
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        width: element.offsetWidth,
        height: element.offsetHeight,
        lastImpact: 0,
        smashes: 0,
      };
      bodies.current.set(popup.id, body);
    }
    return body;
  }

  /** Register one edge impact. Returns true when the window breaks. */
  function impact(id: number, body: Body, speed: number, now: number): boolean {
    if (speed < SMASH_SPEED_BOSS) return false;
    if (now - body.lastImpact < IMPACT_COOLDOWN) return false;
    body.lastImpact = now;
    body.smashes += 1;
    const next = body.smashes;
    setSmashes((current) => ({ ...current, [id]: next }));
    const element = elements.current.get(id);
    if (element) {
      element.classList.add("is-hit");
      window.setTimeout(() => element.classList.remove("is-hit"), 190);
    }
    if (next >= SMASHES_TO_BREAK) {
      onClose(id);
      bodies.current.delete(id);
      return true;
    }
    return false;
  }

  // Free-flight physics with elastic edge bounces — only for smash windows.
  useEffect(() => {
    let raf = 0;
    let previous = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.034, Math.max(0, (now - previous) / 1000));
      previous = now;
      const layer = layerRef.current;
      if (layer) {
        const width = layer.clientWidth;
        const height = layer.clientHeight;

        for (const popup of windowsRef.current) {
          if (!popup.smash) continue;
          const element = elements.current.get(popup.id);
          if (!element) continue;
          const body = bodyFor(popup, element);
          if (drag.current?.id === popup.id) continue;

          body.x += body.vx * dt;
          body.y += body.vy * dt;
          const friction = Math.exp(-1.4 * dt);
          body.vx *= friction;
          body.vy *= friction;

          const maxX = Math.max(0, width - body.width - popup.x - 8);
          const maxY = Math.max(0, height - body.height - popup.y - 8);
          const minX = 8 - popup.x;
          const minY = 8 - popup.y;

          if (body.x < minX && body.vx < 0) {
            impact(popup.id, body, Math.abs(body.vx), now);
            body.x = minX;
            body.vx = Math.abs(body.vx) * 0.52;
          } else if (body.x > maxX && body.vx > 0) {
            impact(popup.id, body, Math.abs(body.vx), now);
            body.x = maxX;
            body.vx = -Math.abs(body.vx) * 0.52;
          }
          if (body.y < minY && body.vy < 0) {
            impact(popup.id, body, Math.abs(body.vy), now);
            body.y = minY;
            body.vy = Math.abs(body.vy) * 0.52;
          } else if (body.y > maxY && body.vy > 0) {
            impact(popup.id, body, Math.abs(body.vy), now);
            body.y = maxY;
            body.vy = -Math.abs(body.vy) * 0.52;
          }

          element.style.translate = `${body.x.toFixed(1)}px ${body.y.toFixed(1)}px`;
        }
      }
      raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [onClose]);

  function startDrag(event: ReactPointerEvent<HTMLDivElement>, popup: PopupWindow) {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (target.closest(".ice-popup-close")) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const element = elements.current.get(popup.id);
    if (!element) return;
    if (popup.smash) {
      const body = bodyFor(popup, element);
      body.vx = 0;
      body.vy = 0;
    }
    drag.current = {
      id: popup.id,
      offsetX: event.clientX - (popup.x + (popup.smash ? bodyFor(popup, element).x : 0)),
      offsetY: event.clientY - (popup.y + (popup.smash ? bodyFor(popup, element).y : 0)),
      lastT: performance.now(),
      pointerId: event.pointerId,
    };
    setDraggingId(popup.id);
    onDrag(popup.id, popup.x, popup.y);
  }

  function moveDrag(event: ReactPointerEvent<HTMLDivElement>) {
    const state = drag.current;
    const layer = layerRef.current;
    if (!state || state.pointerId !== event.pointerId || !layer) return;
    const popup = windowsRef.current.find((entry) => entry.id === state.id);
    const element = elements.current.get(state.id);
    if (!popup || !element) return;

    if (popup.smash) {
      const body = bodyFor(popup, element);
      const now = performance.now();
      const elapsed = Math.max(1, now - state.lastT);
      const desiredX = event.clientX - state.offsetX - popup.x;
      const desiredY = event.clientY - state.offsetY - popup.y;
      body.vx = ((desiredX - body.x) / elapsed) * 1000;
      body.vy = ((desiredY - body.y) / elapsed) * 1000;
      state.lastT = now;

      const maxX = Math.max(0, layer.clientWidth - body.width - popup.x - 8);
      const maxY = Math.max(0, layer.clientHeight - body.height - popup.y - 8);
      const minX = 8 - popup.x;
      const minY = 8 - popup.y;
      body.x = Math.min(maxX, Math.max(minX, desiredX));
      body.y = Math.min(maxY, Math.max(minY, desiredY));

      const atEdge =
        (body.x <= minX + 0.5 && body.vx < 0) ||
        (body.x >= maxX - 0.5 && body.vx > 0) ||
        (body.y <= minY + 0.5 && body.vy < 0) ||
        (body.y >= maxY - 0.5 && body.vy > 0);
      if (atEdge) impact(popup.id, body, Math.max(Math.abs(body.vx), Math.abs(body.vy)), now, );

      element.style.translate = `${body.x.toFixed(1)}px ${body.y.toFixed(1)}px`;
      return;
    }

    // Open windows: simple drag, no physics.
    const desiredX = event.clientX - state.offsetX - popup.x;
    const desiredY = event.clientY - state.offsetY - popup.y;
    const maxX = Math.max(0, layer.clientWidth - element.offsetWidth - popup.x - 8);
    const maxY = Math.max(0, layer.clientHeight - element.offsetHeight - popup.y - 8);
    element.style.translate = `${Math.min(maxX, Math.max(8 - popup.x, desiredX)).toFixed(1)}px ${Math.min(maxY, Math.max(8 - popup.y, desiredY)).toFixed(1)}px`;
  }

  function endDrag(event: ReactPointerEvent<HTMLDivElement>) {
    const state = drag.current;
    if (!state || state.pointerId !== event.pointerId) return;
    const popup = windowsRef.current.find((entry) => entry.id === state.id);
    const element = elements.current.get(state.id);
    if (popup?.smash && element) {
      const body = bodyFor(popup, element);
      const speed = Math.hypot(body.vx, body.vy);
      const cap = 2600;
      if (speed > cap) {
        body.vx = (body.vx / speed) * cap;
        body.vy = (body.vy / speed) * cap;
      }
    }
    drag.current = null;
    setDraggingId(null);
  }

  return (
    <div ref={layerRef} className="popup-layer" aria-live="polite" aria-label={t(lang, "combat.popups")}>
      {windows.map((popup) => {
        const smash = smashes[popup.id] ?? 0;
        const isSmash = Boolean(popup.smash);
        return (
          <div
            key={popup.id}
            ref={(element) => {
              if (element) elements.current.set(popup.id, element);
              else elements.current.delete(popup.id);
            }}
            className={`ice-popup ${isSmash ? "is-boss" : "is-open"} ${isSmash && smash > 0 ? "is-cracked" : ""} ${draggingId === popup.id ? "is-dragging" : ""}`}
            style={{ left: popup.x, top: popup.y, zIndex: popup.z }}
            onPointerDown={(event) => startDrag(event, popup)}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            <div className="ice-popup-bar">
              <span className="ice-popup-icon">⚠</span>
              <span className="ice-popup-title">{popup.title}</span>
              {isSmash && (
                <span className="ice-popup-armor" title={t(lang, "popup.smashHint")}>{smash}/{SMASHES_TO_BREAK}</span>
              )}
              {isSmash ? (
                <button
                  className="ice-popup-close is-dead"
                  type="button"
                  tabIndex={-1}
                  aria-disabled="true"
                  aria-label={t(lang, "popup.closeDead")}
                  title={t(lang, "popup.closeDead")}
                >
                  ✕
                </button>
              ) : (
                <button
                  className="ice-popup-close is-live"
                  type="button"
                  onPointerDown={(event) => {
                    event.stopPropagation();
                    event.preventDefault();
                    onClose(popup.id);
                  }}
                  aria-label={t(lang, "popup.openAction")}
                  title={t(lang, "popup.openAction")}
                >
                  ✕
                </button>
              )}
            </div>
            <div className="ice-popup-body">{popup.text}</div>
            <div className="ice-popup-actions">
              <span className="ice-popup-fake-btn">OK</span>
              <span className="ice-popup-fake-btn ghost">Cancel</span>
            </div>
            <div className={`ice-popup-smash ${isSmash ? "" : "is-open-hint"}`}>
              {isSmash ? t(lang, "popup.smashHint") : t(lang, "popup.openHint")}
            </div>
            {isSmash && smash > 0 && <span className="ice-popup-crack" aria-hidden="true"><i /><i /><i /></span>}
          </div>
        );
      })}
    </div>
  );
}
