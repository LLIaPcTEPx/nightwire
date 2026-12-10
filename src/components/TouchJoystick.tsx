import { useCallback, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";

interface TouchJoystickProps {
  /** Normalized stick vector (-1..1 each axis) with deadzone applied. */
  onChange: (x: number, y: number) => void;
  label?: string;
}

const DEADZONE = 0.2;

/**
 * Virtual analog stick for touch play. Pointer capture keeps the drag alive
 * when the finger leaves the base, and the output is deadzoned so tiny
 * touches do not make the operator drift.
 */
export default function TouchJoystick({ onChange, label }: TouchJoystickProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerId = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  const emit = useCallback((dx: number, dy: number) => {
    const rect = baseRef.current?.getBoundingClientRect();
    const radius = (rect?.width ?? 120) / 2 - 14;
    const length = Math.hypot(dx, dy) || 1;
    const clamped = Math.min(length, radius);
    const nx = (dx / length) * clamped;
    const ny = (dy / length) * clamped;
    setKnob({ x: nx, y: ny });
    const magnitude = Math.min(1, clamped / radius);
    if (magnitude < DEADZONE) {
      onChange(0, 0);
      return;
    }
    const scaled = (magnitude - DEADZONE) / (1 - DEADZONE);
    onChange((dx / length) * scaled, (dy / length) * scaled);
  }, [onChange]);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (pointerId.current !== null) return;
    pointerId.current = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
    const rect = event.currentTarget.getBoundingClientRect();
    emit(event.clientX - rect.left - rect.width / 2, event.clientY - rect.top - rect.height / 2);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (pointerId.current !== event.pointerId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    emit(event.clientX - rect.left - rect.width / 2, event.clientY - rect.top - rect.height / 2);
  };

  const release = () => {
    pointerId.current = null;
    setKnob({ x: 0, y: 0 });
    onChange(0, 0);
  };

  return (
    <div
      ref={baseRef}
      className="touch-stick"
      role="button"
      aria-label={label ?? "Джойстик"}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
    >
      <div className="touch-stick-ring" aria-hidden="true" />
      <div className="touch-stick-knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} aria-hidden="true" />
    </div>
  );
}
