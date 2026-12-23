// Screen Wake Lock controller: acquires on any active reason, handles external releases, and re-acquires on visibility.
import { describe, expect, test, vi } from "vitest";
import { ScreenWakeController, type WakeLockDocument, type WakeLockNavigator, type WakeLockSentinelLike, type WakeLockState } from "../src/lib/wake-lock";

function makeFakeEnv(options: { supported?: boolean; failFirst?: boolean } = {}) {
  let visibility: DocumentVisibilityState = "visible";
  const listeners = new Set<() => void>();
  const doc: WakeLockDocument = {
    get visibilityState() { return visibility; },
    addEventListener(_t, fn) { listeners.add(fn); },
    removeEventListener(_t, fn) { listeners.delete(fn); },
  };
  let requests = 0;
  let failNext = options.failFirst ?? false;
  const sentinels: { released: boolean; triggerExternalRelease(): void; release: ReturnType<typeof vi.fn> }[] = [];

  const nav: WakeLockNavigator = options.supported === false
    ? {}
    : {
        wakeLock: {
          async request(_type: "screen"): Promise<WakeLockSentinelLike> {
            requests++;
            if (failNext) {
              failNext = false;
              throw new Error("NotAllowedError");
            }
            const releaseListeners = new Set<() => void>();
            const s = {
              released: false,
              release: vi.fn(async () => {
                if (s.released) return;
                s.released = true;
                for (const fn of releaseListeners) fn();
              }),
              addEventListener(_t: "release", fn: () => void) { releaseListeners.add(fn); },
              triggerExternalRelease() {
                s.released = true;
                for (const fn of releaseListeners) fn();
              },
            };
            sentinels.push(s);
            return s;
          },
        },
      };

  return {
    nav,
    doc,
    sentinels,
    get requests() { return requests; },
    setVisibility(next: DocumentVisibilityState) {
      visibility = next;
      for (const fn of listeners) fn();
    },
  };
}

describe("ScreenWakeController", () => {
  test("acquires wake lock when any reason is active and releases only when all reasons clear", async () => {
    const env = makeFakeEnv();
    const states: WakeLockState[] = [];
    const ctrl = new ScreenWakeController({ nav: env.nav, doc: env.doc, onState: (s) => states.push(s) });

    expect(ctrl.state).toBe("off");
    await ctrl.setReason("awake", true);
    expect(ctrl.state).toBe("active");
    expect(env.requests).toBe(1);

    // Adding a second reason reuses the active sentinel without extra requests.
    await ctrl.setReason("reading", true);
    expect(env.requests).toBe(1);
    expect(ctrl.state).toBe("active");

    // Removing one reason while another remains keeps the lock active.
    await ctrl.setReason("awake", false);
    expect(ctrl.state).toBe("active");
    expect(env.sentinels[0].released).toBe(false);

    // Removing the last reason releases cleanly.
    await ctrl.setReason("reading", false);
    expect(ctrl.state).toBe("off");
    expect(env.sentinels[0].released).toBe(true);
    expect(states).toEqual(["active", "off"]);
  });

  test("releases when tab hides and re-acquires when tab returns to visible", async () => {
    const env = makeFakeEnv();
    const ctrl = new ScreenWakeController({ nav: env.nav, doc: env.doc });

    await ctrl.setReason("awake", true);
    expect(ctrl.state).toBe("active");
    expect(env.requests).toBe(1);

    env.setVisibility("hidden");
    await Promise.resolve();
    expect(env.sentinels[0].released).toBe(true);
    expect(ctrl.state).toBe("pending");

    env.setVisibility("visible");
    await Promise.resolve();
    expect(env.requests).toBe(2);
    expect(ctrl.state).toBe("active");
  });

  test("recovers cleanly after browser-rejected auto request or external sentinel release", async () => {
    const env = makeFakeEnv({ failFirst: true });
    const ctrl = new ScreenWakeController({ nav: env.nav, doc: env.doc });

    await ctrl.setReason("awake", true);
    expect(ctrl.state).toBe("pending");

    // Retry on user gesture succeeds.
    await ctrl.retryIfNeeded();
    expect(ctrl.state).toBe("active");
    expect(env.requests).toBe(2);

    // Browser releases sentinel externally (e.g., power event) → state drops to pending, retry re-acquires.
    env.sentinels[0].triggerExternalRelease();
    expect(ctrl.state).toBe("pending");
    await ctrl.retryIfNeeded();
    expect(ctrl.state).toBe("active");
    expect(env.requests).toBe(3);
  });

  test("reports unsupported gracefully when Wake Lock API is missing", async () => {
    const env = makeFakeEnv({ supported: false });
    const ctrl = new ScreenWakeController({ nav: env.nav, doc: env.doc });

    expect(ctrl.supported).toBe(false);
    expect(ctrl.state).toBe("unsupported");
    await ctrl.setReason("awake", true);
    expect(ctrl.state).toBe("unsupported");
  });
});
