export type NavDirection = 'up' | 'down' | 'left' | 'right';

const FOCUSABLE_SELECTOR = [
  'button:not([disabled]):not([aria-hidden="true"])',
  'input[type="text"]:not([disabled])',
  'input[type="range"]:not([disabled])',
  '[data-gp-focusable="true"]',
].join(',');

let currentEl: HTMLElement | null = null;
let pressTimer: number | null = null;

function isVisible(el: HTMLElement): boolean {
  if (!el.isConnected) return false;
  if (el.getAttribute('aria-disabled') === 'true') return false;
  if (el.closest('[aria-hidden="true"]')) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width >= 4 && rect.height >= 4;
}

function getActiveScope(): ParentNode {
  const scoped = document.querySelector('[data-gp-scope="active"]');
  return scoped ?? document.body;
}

function getFocusableElements(scope: ParentNode): HTMLElement[] {
  const list = Array.from(scope.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  return list.filter(isVisible);
}

function applyFocusClass(el: HTMLElement | null) {
  if (currentEl && currentEl !== el) {
    currentEl.classList.remove('gamepad-focused', 'gamepad-pressed');
  }
  currentEl = el;
  if (el) {
    el.classList.add('gamepad-focused');
    try {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    } catch {
      // Ignore environments without smooth scroll support
    }
  }
}

function rectGap(aMin: number, aMax: number, bMin: number, bMax: number): number {
  if (aMax < bMin) return bMin - aMax;
  if (bMax < aMin) return aMin - bMax;
  return 0;
}

export const controllerNav = {
  getCurrent(): HTMLElement | null {
    return currentEl;
  },

  clear() {
    if (pressTimer) {
      window.clearTimeout(pressTimer);
      pressTimer = null;
    }
    if (currentEl) {
      currentEl.classList.remove('gamepad-focused', 'gamepad-pressed');
      currentEl = null;
    }
    // Safety cleanup if any stray class remained
    document.querySelectorAll('.gamepad-focused[data-gp-managed="true"]').forEach((node) => {
      node.classList.remove('gamepad-focused', 'gamepad-pressed');
      node.removeAttribute('data-gp-managed');
    });
  },

  ensureFocus(preferDefault = true): HTMLElement | null {
    const scope = getActiveScope();
    const candidates = getFocusableElements(scope);
    if (candidates.length === 0) {
      this.clear();
      return null;
    }

    if (currentEl && candidates.includes(currentEl)) {
      currentEl.classList.add('gamepad-focused');
      currentEl.setAttribute('data-gp-managed', 'true');
      return currentEl;
    }

    let next: HTMLElement | undefined;
    if (preferDefault) {
      next = candidates.find((el) => el.dataset.gpDefault === 'true');
    }
    if (!next) {
      next = candidates[0];
    }

    this.clear();
    next.setAttribute('data-gp-managed', 'true');
    applyFocusClass(next);
    return next;
  },

  move(direction: NavDirection): boolean {
    const scope = getActiveScope();
    const candidates = getFocusableElements(scope);
    if (candidates.length === 0) return false;

    if (!currentEl || !candidates.includes(currentEl)) {
      this.ensureFocus(true);
      return true;
    }

    const origin = currentEl.getBoundingClientRect();
    const ox = origin.left + origin.width / 2;
    const oy = origin.top + origin.height / 2;

    let best: HTMLElement | null = null;
    let bestScore = Number.POSITIVE_INFINITY;

    for (const el of candidates) {
      if (el === currentEl) continue;
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;

      let primary = 0;
      let secondary = 0;
      let valid = false;

      if (direction === 'right') {
        valid = cx > ox + 6 && r.left >= origin.left + 4;
        primary = Math.max(0, r.left - origin.right);
        if (primary === 0) primary = cx - ox;
        secondary = rectGap(origin.top, origin.bottom, r.top, r.bottom);
      } else if (direction === 'left') {
        valid = cx < ox - 6 && r.right <= origin.right - 4;
        primary = Math.max(0, origin.left - r.right);
        if (primary === 0) primary = ox - cx;
        secondary = rectGap(origin.top, origin.bottom, r.top, r.bottom);
      } else if (direction === 'down') {
        valid = cy > oy + 6 && r.top >= origin.top + 4;
        primary = Math.max(0, r.top - origin.bottom);
        if (primary === 0) primary = cy - oy;
        secondary = rectGap(origin.left, origin.right, r.left, r.right);
      } else {
        valid = cy < oy - 6 && r.bottom <= origin.bottom - 4;
        primary = Math.max(0, origin.top - r.bottom);
        if (primary === 0) primary = oy - cy;
        secondary = rectGap(origin.left, origin.right, r.left, r.right);
      }

      if (!valid) continue;

      const centerBias =
        direction === 'left' || direction === 'right'
          ? Math.abs(cy - oy) * 0.25
          : Math.abs(cx - ox) * 0.25;

      const score = primary + secondary * 2.4 + centerBias;
      if (score < bestScore) {
        bestScore = score;
        best = el;
      }
    }

    if (!best) return false;

    this.clear();
    best.setAttribute('data-gp-managed', 'true');
    applyFocusClass(best);
    return true;
  },

  confirm(): boolean {
    const el = this.ensureFocus(true);
    if (!el) return false;

    el.classList.add('gamepad-pressed');
    if (pressTimer) window.clearTimeout(pressTimer);
    pressTimer = window.setTimeout(() => {
      el.classList.remove('gamepad-pressed');
    }, 150);

    if (el instanceof HTMLInputElement && el.type === 'text') {
      el.focus();
      el.select();
    } else {
      el.click();
    }
    return true;
  },
};
