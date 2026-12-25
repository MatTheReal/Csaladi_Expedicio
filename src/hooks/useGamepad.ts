import { useEffect, useRef, useState } from 'react';
import type { GamepadInputEvent, GamepadStatus } from '../types/game';

const BUTTON_LABELS: Record<number, string> = {
  0: 'A / X',
  1: 'B / Kör',
  2: 'X / Négyzet',
  3: 'Y / Háromszög',
  4: 'LB / L1',
  5: 'RB / R1',
  6: 'LT / L2',
  7: 'RT / R2',
  8: 'Select / Back',
  9: 'Start / Menu',
  10: 'L3',
  11: 'R3',
  12: 'Fel',
  13: 'Le',
  14: 'Bal',
  15: 'Jobb',
};

const STICK_DEADZONE = 0.45;
const REPEAT_INITIAL_MS = 380;
const REPEAT_INTERVAL_MS = 185;

/**
 * Polls Gamepad API at 60fps, tracks live connection/tester status,
 * and dispatches edge-triggered directional + action events.
 */
export function useGamepad(
  onInput: (event: GamepadInputEvent) => void,
  enableStatusPolling = false
): {
  status: GamepadStatus;
  axesRef: React.MutableRefObject<[number, number]>;
} {
  const onInputRef = useRef(onInput);
  onInputRef.current = onInput;

  const axesRef = useRef<[number, number]>([0, 0]);
  const [status, setStatus] = useState<GamepadStatus>({
    connectedCount: 0,
    names: [],
    pressedLabels: [],
    axes: [0, 0],
  });

  useEffect(() => {
    let rafId = 0;
    const prevButtons = new Map<number, boolean>();
    let lastDir: 'up' | 'down' | 'left' | 'right' | null = null;
    let dirHeldSince = 0;
    let lastRepeatAt = 0;
    let lastStatusHash = '';
    let lastStatusPush = 0;

    const readPads = () => {
      if (typeof navigator === 'undefined' || !navigator.getGamepads) return [];
      return Array.from(navigator.getGamepads()).filter((g): g is Gamepad => g !== null);
    };

    const tick = (now: number) => {
      const pads = readPads();
      const pressedLabels: string[] = [];
      let axX = 0;
      let axY = 0;

      if (pads.length > 0) {
        const pad = pads[0];
        axX = Math.abs(pad.axes[0] ?? 0) > 0.16 ? pad.axes[0] : 0;
        axY = Math.abs(pad.axes[1] ?? 0) > 0.16 ? pad.axes[1] : 0;
        axesRef.current = [axX, axY];

        // Edge-triggered button checks across all connected pads
        let confirm = false;
        let cancel = false;
        let alt = false;
        let dUp = false;
        let dDown = false;
        let dLeft = false;
        let dRight = false;

        pads.forEach((gp, padIdx) => {
          gp.buttons.forEach((btn, idx) => {
            const key = padIdx * 100 + idx;
            const isPressed = btn.pressed || btn.value > 0.55;
            const wasPressed = prevButtons.get(key) ?? false;
            if (isPressed && padIdx === 0) {
              pressedLabels.push(BUTTON_LABELS[idx] ?? `Gomb ${idx}`);
            }
            if (isPressed && !wasPressed) {
              if (idx === 0 || idx === 9) confirm = true;
              if (idx === 1 || idx === 8) cancel = true;
              if (idx === 2 || idx === 3) alt = true;
              if (idx === 12) dUp = true;
              if (idx === 13) dDown = true;
              if (idx === 14) dLeft = true;
              if (idx === 15) dRight = true;
            }
            prevButtons.set(key, isPressed);
          });
        });

        // Determine currently held direction (D-pad or left stick)
        const anyUp = pads.some((gp) => gp.buttons[12]?.pressed || (gp.axes[1] ?? 0) < -STICK_DEADZONE);
        const anyDown = pads.some((gp) => gp.buttons[13]?.pressed || (gp.axes[1] ?? 0) > STICK_DEADZONE);
        const anyLeft = pads.some((gp) => gp.buttons[14]?.pressed || (gp.axes[0] ?? 0) < -STICK_DEADZONE);
        const anyRight = pads.some((gp) => gp.buttons[15]?.pressed || (gp.axes[0] ?? 0) > STICK_DEADZONE);

        const heldDir: 'up' | 'down' | 'left' | 'right' | null =
          anyUp ? 'up' : anyDown ? 'down' : anyLeft ? 'left' : anyRight ? 'right' : null;

        let emittedDir: 'up' | 'down' | 'left' | 'right' | undefined;
        if (dUp) {
          emittedDir = 'up';
          dirHeldSince = now;
          lastRepeatAt = now;
        } else if (dDown) {
          emittedDir = 'down';
          dirHeldSince = now;
          lastRepeatAt = now;
        } else if (dLeft) {
          emittedDir = 'left';
          dirHeldSince = now;
          lastRepeatAt = now;
        } else if (dRight) {
          emittedDir = 'right';
          dirHeldSince = now;
          lastRepeatAt = now;
        } else if (heldDir && heldDir !== lastDir) {
          emittedDir = heldDir;
          dirHeldSince = now;
          lastRepeatAt = now;
        } else if (heldDir && heldDir === lastDir) {
          if (now - dirHeldSince > REPEAT_INITIAL_MS && now - lastRepeatAt > REPEAT_INTERVAL_MS) {
            emittedDir = heldDir;
            lastRepeatAt = now;
          }
        }
        lastDir = heldDir;

        if (emittedDir || confirm || cancel || alt) {
          onInputRef.current({ direction: emittedDir, confirm, cancel, alt });
        }
      } else {
        axesRef.current = [0, 0];
        lastDir = null;
      }

      if (enableStatusPolling && now - lastStatusPush > 60) {
        const names = pads.map((p) => p.id.split('(')[0].trim() || 'Kontroller');
        const roundedX = Math.round(axX * 10) / 10;
        const roundedY = Math.round(axY * 10) / 10;
        const hash = `${pads.length}|${names.join(',')}|${pressedLabels.join(',')}|${roundedX}|${roundedY}`;
        if (hash !== lastStatusHash) {
          lastStatusHash = hash;
          setStatus({
            connectedCount: pads.length,
            names,
            pressedLabels,
            axes: [roundedX, roundedY],
          });
        }
        lastStatusPush = now;
      } else if (!enableStatusPolling && now - lastStatusPush > 750) {
        const names = pads.map((p) => p.id.split('(')[0].trim() || 'Kontroller');
        const hash = `${pads.length}|${names.join(',')}`;
        if (hash !== lastStatusHash) {
          lastStatusHash = hash;
          setStatus({
            connectedCount: pads.length,
            names,
            pressedLabels: [],
            axes: [0, 0],
          });
        }
        lastStatusPush = now;
      }

      rafId = requestAnimationFrame(tick);
    };

    const handleConnect = () => {
      const pads = readPads();
      setStatus({
        connectedCount: pads.length,
        names: pads.map((p) => p.id.split('(')[0].trim() || 'Kontroller'),
        pressedLabels: [],
        axes: [0, 0],
      });
    };

    window.addEventListener('gamepadconnected', handleConnect);
    window.addEventListener('gamepaddisconnected', handleConnect);
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('gamepadconnected', handleConnect);
      window.removeEventListener('gamepaddisconnected', handleConnect);
    };
  }, [enableStatusPolling]);

  return { status, axesRef };
}
