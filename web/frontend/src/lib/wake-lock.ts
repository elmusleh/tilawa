/**
 * Resilient Screen Wake Lock controller.
 * Keeps the display awake while reading, reciting, or presenting on Tilawa,
 * re-acquiring automatically when the tab returns to the foreground or on user gesture.
 */

export interface WakeLockSentinelLike {
  readonly released?: boolean;
  release(): Promise<void>;
  addEventListener?(type: "release", listener: () => void): void;
}

export interface WakeLockNavigator {
  wakeLock?: {
    request(type: "screen"): Promise<WakeLockSentinelLike>;
  };
}

export interface WakeLockDocument {
  readonly visibilityState: DocumentVisibilityState;
  addEventListener(type: "visibilitychange", listener: () => void): void;
  removeEventListener(type: "visibilitychange", listener: () => void): void;
}

export type WakeLockState = "off" | "active" | "pending" | "unsupported";

export class ScreenWakeController {
  private readonly nav: WakeLockNavigator;
  private readonly doc: WakeLockDocument;
  private readonly onState?: (state: WakeLockState) => void;
  private readonly reasons = new Set<string>();
  private sentinel: WakeLockSentinelLike | null = null;
  private inflight: Promise<void> | null = null;
  private _state: WakeLockState;
  private readonly handleVisibility: () => void;

  constructor(
    opts: {
      nav?: WakeLockNavigator;
      doc?: WakeLockDocument;
      onState?: (state: WakeLockState) => void;
    } = {},
  ) {
    this.nav = opts.nav ?? (typeof navigator !== "undefined" ? (navigator as WakeLockNavigator) : {});
    this.doc = opts.doc ?? (typeof document !== "undefined" ? document : { visibilityState: "visible", addEventListener() {}, removeEventListener() {} });
    this.onState = opts.onState;
    this._state = this.supported ? "off" : "unsupported";
    this.handleVisibility = () => {
      if (this.doc.visibilityState === "visible") {
        if (this.wanted) void this.acquire();
      } else {
        void this.releaseNow();
      }
    };
    this.doc.addEventListener("visibilitychange", this.handleVisibility);
  }

  get supported(): boolean {
    return typeof this.nav.wakeLock?.request === "function";
  }

  get wanted(): boolean {
    return this.reasons.size > 0;
  }

  get state(): WakeLockState {
    return this._state;
  }

  private emit(next: WakeLockState) {
    if (next === this._state) return;
    this._state = next;
    this.onState?.(next);
  }

  /** Enables or disables a named wake-lock reason (e.g., "awake", "reading", "present"). */
  setReason(reason: string, on: boolean): Promise<void> {
    if (on) this.reasons.add(reason);
    else this.reasons.delete(reason);
    if (!this.supported) {
      this.emit("unsupported");
      return Promise.resolve();
    }
    if (this.wanted) {
      if (this.doc.visibilityState === "visible") return this.acquire();
      this.emit("pending");
      return Promise.resolve();
    }
    return this.releaseNow();
  }

  /** Re-attempts acquisition on a user gesture if a prior automatic request was deferred by the browser. */
  retryIfNeeded(): Promise<void> {
    if (!this.supported || !this.wanted || this.doc.visibilityState !== "visible") return Promise.resolve();
    if (this.sentinel && !this.sentinel.released) return Promise.resolve();
    return this.acquire();
  }

  private acquire(): Promise<void> {
    if (!this.supported) {
      this.emit("unsupported");
      return Promise.resolve();
    }
    if (this.sentinel && !this.sentinel.released) {
      this.emit("active");
      return Promise.resolve();
    }
    if (this.inflight) return this.inflight;
    let req: Promise<void> | null = null;
    req = (async () => {
      try {
        const lock = await this.nav.wakeLock!.request("screen");
        // If disabled or hidden while the promise was in flight, release immediately.
        if (!this.wanted || this.doc.visibilityState !== "visible") {
          await lock.release().catch(() => {});
          this.emit(this.wanted ? "pending" : "off");
          return;
        }
        this.sentinel = lock;
        lock.addEventListener?.("release", () => {
          if (this.sentinel === lock) this.sentinel = null;
          if (!this.wanted) this.emit("off");
          else this.emit("pending");
        });
        this.emit("active");
      } catch {
        this.sentinel = null;
        this.emit(this.wanted ? "pending" : "off");
      } finally {
        if (this.inflight === req) this.inflight = null;
      }
    })();
    this.inflight = req;
    return req;
  }

  private async releaseNow(): Promise<void> {
    const lock = this.sentinel;
    this.sentinel = null;
    if (lock && !lock.released) {
      await lock.release().catch(() => {});
    }
    if (!this.supported) this.emit("unsupported");
    else this.emit(this.wanted ? "pending" : "off");
  }

  dispose(): Promise<void> {
    this.reasons.clear();
    this.doc.removeEventListener("visibilitychange", this.handleVisibility);
    return this.releaseNow();
  }
}
