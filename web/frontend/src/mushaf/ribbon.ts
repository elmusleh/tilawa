/**
 * Unified floating reading ribbon, bottom location bar, animated center record button,
 * Focus line-count dropdown, and Settings popover (awake, review notes, movement styles with
 * live preview, system-following theme, and customizable night palette).
 */

import { AR, t } from "../i18n";
import type { WakeLockState } from "../lib/wake-lock";
import {
  FOCUS_MOTION_MODES,
  MAX_ZOOM,
  MIN_ZOOM,
  SCROLL_SPEEDS,
  VISIBLE_LINE_OPTIONS,
  type FocusMotionMode,
  type ScrollSpeed,
  type ViewMode,
  type VisibleLines,
} from "./focus";
import {
  ICON_CHEVRON,
  ICON_CLOSE,
  ICON_COMPRESS,
  ICON_DOWN,
  ICON_EXPAND,
  ICON_MIC,
  ICON_MINUS,
  ICON_MONITOR,
  ICON_MOON,
  ICON_PLUS,
  ICON_REPLAY,
  ICON_SETTINGS,
  ICON_STOP,
  ICON_SUN,
  ICON_UP,
} from "./icons";
import {
  contrastRatio,
  DEFAULT_NIGHT_PALETTE,
  NIGHT_PRESETS,
  type NightPalette,
  type ResolvedTheme,
  type ThemeMode,
} from "./theme";

export type RecitationViewState =
  | "idle"
  | "loading"
  | "load-error"
  | "mic-pending"
  | "mic-error"
  | "listening"
  | "stopped";

export interface RibbonRecitationState {
  view: RecitationViewState;
  progress?: number;
  summary?: string;
}

export interface RibbonJumpBanner {
  kind: "jumped" | "blocked";
  fromSurah: string;
  fromPage: number;
  toSurah: string;
  toPage: number;
  actionLabel: string;
}

export interface RibbonSyncState {
  viewMode: ViewMode;
  focusLines: VisibleLines;
  effectiveLines: VisibleLines;
  focusMotion: FocusMotionMode;
  scrollSpeed: ScrollSpeed;
  zoom: number;
  presenting: boolean;
  keepAwake: boolean;
  awakeActive: boolean;
  wakeSupported: boolean;
  wakeState: WakeLockState;
  worthVisible: boolean;
  cropBorders: boolean;
  stayNearPage: boolean;
  themeMode: ThemeMode;
  resolvedTheme: ResolvedTheme;
  nightPalette: NightPalette;
}

export interface RibbonCallbacks {
  onViewMode(mode: ViewMode): void;
  onFocusLines(lines: VisibleLines): void;
  onZoomStep(dir: 1 | -1): void;
  onZoomReset(): void;
  onLineStep(dir: 1 | -1): void;
  onMotion(mode: FocusMotionMode): void;
  onScrollSpeed(speed: ScrollSpeed): void;
  onKeepAwake(on: boolean): void;
  onWorthVisible(on: boolean): void;
  onCropBorders(on: boolean): void;
  onStayNearPage(on: boolean): void;
  onThemeMode(mode: ThemeMode): void;
  onNightPalette(next: NightPalette): void;
  onPresent(on: boolean): void;
  onReciteToggle(): void;
  onJumpAction(): void;
  onJumpDismiss(): void;
}

const arabicDigits = (n: number) => String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);
const RING_RADIUS = 23;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export class ReadingRibbon {
  readonly cluster: HTMLDivElement;
  readonly controls: HTMLDivElement;
  readonly location: HTMLDivElement;
  readonly settings: HTMLDivElement;

  private readonly locationSurah: HTMLElement;
  private readonly locationPageNum: HTMLElement;
  private readonly locationPageDelta: HTMLElement;
  private readonly locationJuzNum: HTMLElement;
  private readonly summaryPill: HTMLDivElement;
  private readonly jumpBanner: HTMLDivElement;
  private readonly jumpText: HTMLElement;
  private readonly jumpActionBtn: HTMLButtonElement;

  private readonly btnFocus: HTMLButtonElement;
  private readonly focusCountEl: HTMLElement;
  private readonly focusMenu: HTMLDivElement;
  private readonly btnBook: HTMLButtonElement;
  private readonly btnLinePrev: HTMLButtonElement;
  private readonly btnLineNext: HTMLButtonElement;
  private readonly btnRecite: HTMLButtonElement;
  private readonly recIconEl: HTMLElement;
  private readonly recRingProgress: SVGCircleElement;
  private readonly btnZoomOut: HTMLButtonElement;
  private readonly btnZoomVal: HTMLButtonElement;
  private readonly btnZoomIn: HTMLButtonElement;
  private readonly btnSettings: HTMLButtonElement;
  private readonly btnPresent: HTMLButtonElement;

  private readonly swAwake: HTMLInputElement;
  private readonly awakeDesc: HTMLElement;
  private readonly swWorth: HTMLInputElement;
  private readonly swCrop: HTMLInputElement;
  private readonly swStayNear: HTMLInputElement;
  private readonly motionBtns: Map<FocusMotionMode, HTMLButtonElement>;
  private readonly speedRow: HTMLDivElement;
  private readonly speedBtns: Map<ScrollSpeed, HTMLButtonElement>;
  private readonly motionPreview: HTMLDivElement;
  private readonly motionDesc: HTMLElement;
  private readonly themeBtns: Map<ThemeMode, HTMLButtonElement>;
  private readonly nightSection: HTMLDivElement;
  private readonly presetBtns: Map<string, HTMLButtonElement>;
  private readonly colorBg: HTMLInputElement;
  private readonly colorText: HTMLInputElement;
  private readonly colorAccent: HTMLInputElement;
  private readonly contrastWarn: HTMLParagraphElement;

  private readonly cb: RibbonCallbacks;
  private lastState: RibbonSyncState | null = null;
  private recitationState: RibbonRecitationState = { view: "idle", progress: 0, summary: "" };
  private lastLocationPage: number | null = null;
  private locationTimer = 0;
  private settingsOpen = false;
  private focusMenuOpen = false;

  constructor(stage: HTMLElement, cb: RibbonCallbacks) {
    this.cb = cb;
    this.cluster = document.createElement("div");
    this.cluster.className = "mushaf-ribbon-cluster";

    // Summary pill (shown briefly above the location bar when recitation stops and notes/summary are enabled).
    this.summaryPill = document.createElement("div");
    this.summaryPill.className = "mushaf-summary-pill";
    this.summaryPill.hidden = true;

    // Jump banner (shown when recitation jumps > 2 pages, offering one-tap "Go back").
    this.jumpBanner = document.createElement("div");
    this.jumpBanner.className = "mushaf-jump-banner";
    this.jumpBanner.setAttribute("role", "status");
    this.jumpBanner.hidden = true;
    this.jumpBanner.innerHTML = `
      <span class="mushaf-jump-text" data-jump-text></span>
      <button type="button" class="mushaf-jump-action" data-jump-action></button>
      <button type="button" class="mushaf-jump-dismiss" data-jump-dismiss aria-label="${t("Dismiss", "إغلاق")}">${ICON_CLOSE}</button>
    `;
    this.jumpText = this.jumpBanner.querySelector<HTMLElement>("[data-jump-text]")!;
    this.jumpActionBtn = this.jumpBanner.querySelector<HTMLButtonElement>("[data-jump-action]")!;

    // Localized location bar: Surah · Page <BIG NUM> [±delta] · Juz <BIG NUM>
    this.location = document.createElement("div");
    this.location.className = "mushaf-location";
    this.location.dir = AR ? "rtl" : "ltr";
    this.location.setAttribute("role", "status");
    this.location.setAttribute("aria-live", "polite");
    this.location.setAttribute("aria-atomic", "true");
    this.location.innerHTML = `
      <span class="mushaf-loc-surah" data-location-surah></span>
      <span class="mushaf-location-dot" aria-hidden="true">·</span>
      <span class="mushaf-loc-metric">
        <span class="mushaf-loc-label">${t("Page", "الصفحة")}</span>
        <strong class="mushaf-loc-num" data-location-page-num></strong>
        <span class="mushaf-loc-delta" data-location-delta hidden></span>
      </span>
      <span class="mushaf-location-dot" aria-hidden="true">·</span>
      <span class="mushaf-loc-metric">
        <span class="mushaf-loc-label">${t("Juz", "الجزء")}</span>
        <strong class="mushaf-loc-num" data-location-juz-num></strong>
      </span>
    `;
    this.locationSurah = this.location.querySelector<HTMLElement>("[data-location-surah]")!;
    this.locationPageNum = this.location.querySelector<HTMLElement>("[data-location-page-num]")!;
    this.locationPageDelta = this.location.querySelector<HTMLElement>("[data-location-delta]")!;
    this.locationJuzNum = this.location.querySelector<HTMLElement>("[data-location-juz-num]")!;

    // Settings popover.
    this.settings = document.createElement("div");
    this.settings.className = "mushaf-settings";
    this.settings.setAttribute("role", "dialog");
    this.settings.setAttribute("aria-label", t("Reading settings", "إعدادات القراءة"));
    this.settings.hidden = true;
    this.settings.innerHTML = `
      <div class="mushaf-settings-head">
        <strong>${t("Reading settings", "إعدادات القراءة")}</strong>
        <button type="button" class="mushaf-icon-btn" data-settings-close aria-label="${t("Close settings", "إغلاق الإعدادات")}">${ICON_CLOSE}</button>
      </div>

      <div class="mushaf-settings-section">
        <div class="mushaf-settings-row">
          <div class="mushaf-settings-label">
            <span>${t("Keep screen awake", "إبقاء الشاشة مضاءة")}</span>
            <small data-awake-desc></small>
          </div>
          <label class="mushaf-toggle">
            <input type="checkbox" data-sw-awake />
            <span class="mushaf-toggle-track"></span>
          </label>
        </div>

        <div class="mushaf-settings-row">
          <div class="mushaf-settings-label">
            <span>${t("Worth a second look", "تنبيهات المراجعة")}</span>
            <small>${t("Always hidden in fullscreen", "مخفية تلقائيًا في ملء الشاشة")}</small>
          </div>
          <label class="mushaf-toggle">
            <input type="checkbox" data-sw-worth />
            <span class="mushaf-toggle-track"></span>
          </label>
        </div>

        <div class="mushaf-settings-row">
          <div class="mushaf-settings-label">
            <span>${t("Fit text (hide borders)", "ملء النص (إخفاء الإطار)")}</span>
            <small>${t("Crop outer frame & margins for larger text", "قص الإطار والهوامش لتكبير النص")}</small>
          </div>
          <label class="mushaf-toggle">
            <input type="checkbox" data-sw-crop />
            <span class="mushaf-toggle-track"></span>
          </label>
        </div>

        <div class="mushaf-settings-row">
          <div class="mushaf-settings-label">
            <span>${t("Stay near current page", "البقاء قرب الصفحة الحالية")}</span>
            <small>${t("Ignore sudden jumps to distant chapters", "تجاهل القفزات المفاجئة لسور بعيدة")}</small>
          </div>
          <label class="mushaf-toggle">
            <input type="checkbox" data-sw-stay-near />
            <span class="mushaf-toggle-track"></span>
          </label>
        </div>

        <div class="mushaf-settings-block">
          <span class="mushaf-settings-sub">${t("Line movement", "حركة الانتقال بين الأسطر")}</span>
          <div class="mushaf-seg-bar" role="group" aria-label="${t("Movement style", "أسلوب الحركة")}">
            <button type="button" data-motion-opt="soft">${t("Soft scroll", "تمرير ناعم")}</button>
            <button type="button" data-motion-opt="gentle">${t("Gentle", "هادئ")}</button>
            <button type="button" data-motion-opt="still">${t("Still", "ثابت")}</button>
          </div>
          <div class="mushaf-speed-row" data-speed-row>
            <span class="mushaf-settings-sub">${t("Scroll speed", "سرعة التمرير")}</span>
            <div class="mushaf-seg-bar" role="group" aria-label="${t("Scroll speed", "سرعة التمرير")}">
              <button type="button" data-speed-opt="slow">${t("Slow", "بطيء")}</button>
              <button type="button" data-speed-opt="medium">${t("Medium", "متوسط")}</button>
              <button type="button" data-speed-opt="fast">${t("Fast", "سريع")}</button>
            </div>
          </div>
          <div class="mushaf-motion-preview" data-motion-preview="soft" data-motion-speed="medium" aria-hidden="true">
            <div class="mushaf-motion-track">
              <span></span><span></span><span></span><span></span><span></span>
            </div>
            <div class="mushaf-motion-window"></div>
          </div>
          <small class="mushaf-settings-hint" data-motion-desc></small>
        </div>
      </div>

      <div class="mushaf-settings-section">
        <div class="mushaf-settings-block">
          <span class="mushaf-settings-sub">${t("Theme", "المظهر")}</span>
          <div class="mushaf-seg-bar" role="group" aria-label="${t("Theme", "المظهر")}">
            <button type="button" data-theme-opt="system">${ICON_MONITOR}<span>${t("System", "النظام")}</span></button>
            <button type="button" data-theme-opt="day">${ICON_SUN}<span>${t("Day", "نهاري")}</span></button>
            <button type="button" data-theme-opt="night">${ICON_MOON}<span>${t("Night", "ليلي")}</span></button>
          </div>
        </div>

        <div class="mushaf-night-panel" data-night-section>
          <span class="mushaf-settings-sub">${t("Night palette", "ألوان القراءة الليلية")}</span>
          <div class="mushaf-preset-row">
            ${NIGHT_PRESETS.map(
              (p) => `
              <button type="button" class="mushaf-preset-chip" data-preset="${p.id}">
                <span class="mushaf-preset-swatch" style="background:${p.palette.bg};border-color:${p.palette.accent}">
                  <i style="background:${p.palette.text}"></i>
                  <i style="background:${p.palette.accent}"></i>
                </span>
                <span>${AR ? p.labelAr : p.labelEn}</span>
              </button>`,
            ).join("")}
          </div>
          <div class="mushaf-color-grid">
            <label class="mushaf-color-field">
              <span>${t("Background", "الخلفية")}</span>
              <input type="color" data-color="bg" />
            </label>
            <label class="mushaf-color-field">
              <span>${t("Text", "النص")}</span>
              <input type="color" data-color="text" />
            </label>
            <label class="mushaf-color-field">
              <span>${t("Current word", "الكلمة الحالية")}</span>
              <input type="color" data-color="accent" />
            </label>
          </div>
          <p class="mushaf-contrast-warn" data-contrast-warn hidden></p>
          <button type="button" class="mushaf-link-btn" data-reset-colors>${t("Reset night colours", "استعادة الألوان الافتراضية")}</button>
        </div>
      </div>

      <div class="mushaf-settings-foot">
        <span>${t("Keys: ↑/↓ line · ←/→ page · +/− zoom · 0 reset · F view · L lines · P fullscreen", "الاختصارات: ↑/↓ سطر · ←/→ صفحة · +/− تكبير · 0 إعادة · F العرض · L الأسطر · P ملء الشاشة")}</span>
      </div>
    `;

    // Main floating ribbon.
    this.controls = document.createElement("div");
    this.controls.className = "mushaf-controls";
    this.controls.setAttribute("role", "toolbar");
    this.controls.setAttribute("aria-label", t("Reading view controls", "خيارات عرض القراءة"));
    this.controls.innerHTML = `
      <div class="mushaf-ribbon-side mushaf-ribbon-left">
        <div class="mushaf-seg" role="group" aria-label="${t("Reading view", "وضع العرض")}">
          <div class="mushaf-focus-wrap">
            <button type="button" data-mode="focus" aria-pressed="true" aria-haspopup="menu" aria-expanded="false">
              <span class="mushaf-focus-label">${t("Focus", "تركيز")}</span>
              <span class="mushaf-focus-count" data-focus-count>3</span>
              <span class="mushaf-chevron">${ICON_CHEVRON}</span>
            </button>
            <div class="mushaf-focus-menu" role="menu" hidden>
              ${VISIBLE_LINE_OPTIONS.map(
                (n) => `<button type="button" role="menuitemradio" data-lines-opt="${n}" aria-checked="false">${t(`${n} lines`, `${arabicDigits(n)} أسطر`)}</button>`,
              ).join("")}
            </div>
          </div>
          <button type="button" data-mode="book" aria-pressed="false">${t("Book", "المصحف")}</button>
        </div>
        <span class="mushaf-sep mushaf-line-only" aria-hidden="true"></span>
        <div class="mushaf-group mushaf-line-only" role="group" aria-label="${t("Move by line", "التنقل بالأسطر")}">
          <button type="button" class="mushaf-icon-btn" data-line="prev" aria-label="${t("Previous line", "السطر السابق")}" title="${t("Previous line (↑)", "السطر السابق (↑)")}">${ICON_UP}</button>
          <button type="button" class="mushaf-icon-btn" data-line="next" aria-label="${t("Next line", "السطر التالي")}" title="${t("Next line (↓)", "السطر التالي (↓)")}">${ICON_DOWN}</button>
        </div>
      </div>

      <div class="mushaf-rec-wrap">
        <button type="button" class="mushaf-rec-btn" data-recite data-state="idle" aria-label="${t("Start reciting", "ابدأ التلاوة")}" title="${t("Start reciting", "ابدأ التلاوة")}">
          <span class="mushaf-rec-halo" aria-hidden="true"></span>
          <svg class="mushaf-rec-ring" viewBox="0 0 52 52" aria-hidden="true">
            <circle class="mushaf-rec-ring-track" cx="26" cy="26" r="${RING_RADIUS}" />
            <circle class="mushaf-rec-ring-bar" cx="26" cy="26" r="${RING_RADIUS}" stroke-dasharray="${RING_CIRCUMFERENCE.toFixed(2)}" stroke-dashoffset="${RING_CIRCUMFERENCE.toFixed(2)}" />
          </svg>
          <span class="mushaf-rec-icon" data-rec-icon>${ICON_MIC}</span>
        </button>
      </div>

      <div class="mushaf-ribbon-side mushaf-ribbon-right">
        <div class="mushaf-group" role="group" aria-label="${t("Zoom", "التكبير")}">
          <button type="button" class="mushaf-icon-btn" data-zoom="out" aria-label="${t("Zoom out", "تصغير")}" title="${t("Zoom out (-)", "تصغير (-)")}">${ICON_MINUS}</button>
          <button type="button" data-zoom="reset" class="mushaf-zoom-val" aria-label="${t("Reset zoom", "إعادة التكبير")}" title="${t("Reset zoom & center (0)", "إعادة التكبير والتوسيط (0)")}">100%</button>
          <button type="button" class="mushaf-icon-btn" data-zoom="in" aria-label="${t("Zoom in", "تكبير")}" title="${t("Zoom in (+)", "تكبير (+)")}">${ICON_PLUS}</button>
        </div>
        <span class="mushaf-sep" aria-hidden="true"></span>
        <button type="button" class="mushaf-icon-btn" data-settings aria-pressed="false" aria-haspopup="dialog" aria-expanded="false" aria-label="${t("Reading settings", "إعدادات القراءة")}" title="${t("Reading settings", "إعدادات القراءة")}">${ICON_SETTINGS}</button>
        <button type="button" class="mushaf-icon-btn" data-present aria-pressed="false" aria-label="${t("Fullscreen", "ملء الشاشة")}" title="${t("Fullscreen (P)", "ملء الشاشة (P)")}">${ICON_EXPAND}</button>
      </div>
    `;

    this.cluster.append(this.summaryPill, this.jumpBanner, this.location, this.settings, this.controls);
    stage.append(this.cluster);

    this.btnFocus = this.controls.querySelector<HTMLButtonElement>('[data-mode="focus"]')!;
    this.focusCountEl = this.controls.querySelector<HTMLElement>("[data-focus-count]")!;
    this.focusMenu = this.controls.querySelector<HTMLDivElement>(".mushaf-focus-menu")!;
    this.btnBook = this.controls.querySelector<HTMLButtonElement>('[data-mode="book"]')!;
    this.btnLinePrev = this.controls.querySelector<HTMLButtonElement>('[data-line="prev"]')!;
    this.btnLineNext = this.controls.querySelector<HTMLButtonElement>('[data-line="next"]')!;
    this.btnRecite = this.controls.querySelector<HTMLButtonElement>("[data-recite]")!;
    this.recIconEl = this.controls.querySelector<HTMLElement>("[data-rec-icon]")!;
    this.recRingProgress = this.controls.querySelector<SVGCircleElement>(".mushaf-rec-ring-bar")!;
    this.btnZoomOut = this.controls.querySelector<HTMLButtonElement>('[data-zoom="out"]')!;
    this.btnZoomVal = this.controls.querySelector<HTMLButtonElement>('[data-zoom="reset"]')!;
    this.btnZoomIn = this.controls.querySelector<HTMLButtonElement>('[data-zoom="in"]')!;
    this.btnSettings = this.controls.querySelector<HTMLButtonElement>("[data-settings]")!;
    this.btnPresent = this.controls.querySelector<HTMLButtonElement>("[data-present]")!;

    this.swAwake = this.settings.querySelector<HTMLInputElement>("[data-sw-awake]")!;
    this.awakeDesc = this.settings.querySelector<HTMLElement>("[data-awake-desc]")!;
    this.swWorth = this.settings.querySelector<HTMLInputElement>("[data-sw-worth]")!;
    this.swCrop = this.settings.querySelector<HTMLInputElement>("[data-sw-crop]")!;
    this.swStayNear = this.settings.querySelector<HTMLInputElement>("[data-sw-stay-near]")!;
    this.motionPreview = this.settings.querySelector<HTMLDivElement>("[data-motion-preview]")!;
    this.motionDesc = this.settings.querySelector<HTMLElement>("[data-motion-desc]")!;
    this.nightSection = this.settings.querySelector<HTMLDivElement>("[data-night-section]")!;
    this.colorBg = this.settings.querySelector<HTMLInputElement>('[data-color="bg"]')!;
    this.colorText = this.settings.querySelector<HTMLInputElement>('[data-color="text"]')!;
    this.colorAccent = this.settings.querySelector<HTMLInputElement>('[data-color="accent"]')!;
    this.contrastWarn = this.settings.querySelector<HTMLParagraphElement>("[data-contrast-warn]")!;

    this.motionBtns = new Map(
      FOCUS_MOTION_MODES.map((m) => [m, this.settings.querySelector<HTMLButtonElement>(`[data-motion-opt="${m}"]`)!]),
    );
    this.speedRow = this.settings.querySelector<HTMLDivElement>("[data-speed-row]")!;
    this.speedBtns = new Map(
      SCROLL_SPEEDS.map((s) => [s, this.settings.querySelector<HTMLButtonElement>(`[data-speed-opt="${s}"]`)!]),
    );
    this.themeBtns = new Map(
      (["system", "day", "night"] as const).map((m) => [m, this.settings.querySelector<HTMLButtonElement>(`[data-theme-opt="${m}"]`)!]),
    );
    this.presetBtns = new Map(
      NIGHT_PRESETS.map((p) => [p.id, this.settings.querySelector<HTMLButtonElement>(`[data-preset="${p.id}"]`)!]),
    );

    this.bindEvents();
  }

  private bindEvents() {
    this.controls.addEventListener("click", (e) => {
      const btn = (e.target as HTMLElement).closest("button");
      if (!btn) return;
      if (btn === this.btnFocus) {
        if (this.lastState?.viewMode !== "focus") {
          this.cb.onViewMode("focus");
          this.setFocusMenuOpen(false);
        } else {
          this.setFocusMenuOpen(!this.focusMenuOpen);
        }
      } else if (btn.dataset.linesOpt) {
        const n = Number(btn.dataset.linesOpt) as VisibleLines;
        this.cb.onFocusLines(n);
        this.setFocusMenuOpen(false);
      } else if (btn === this.btnBook) {
        this.setFocusMenuOpen(false);
        this.cb.onViewMode("book");
      } else if (btn === this.btnLinePrev) {
        this.cb.onLineStep(-1);
      } else if (btn === this.btnLineNext) {
        this.cb.onLineStep(1);
      } else if (btn === this.btnRecite) {
        this.setSettingsOpen(false);
        this.setFocusMenuOpen(false);
        this.cb.onReciteToggle();
      } else if (btn === this.btnZoomOut) {
        this.cb.onZoomStep(-1);
      } else if (btn === this.btnZoomIn) {
        this.cb.onZoomStep(1);
      } else if (btn === this.btnZoomVal) {
        this.cb.onZoomReset();
      } else if (btn === this.btnSettings) {
        this.setFocusMenuOpen(false);
        this.setSettingsOpen(!this.settingsOpen);
      } else if (btn === this.btnPresent) {
        this.setSettingsOpen(false);
        this.setFocusMenuOpen(false);
        this.cb.onPresent(!(this.lastState?.presenting ?? false));
      }
    });

    this.settings.addEventListener("click", (e) => {
      const btn = (e.target as HTMLElement).closest("button");
      if (!btn) return;
      if (btn.hasAttribute("data-settings-close")) {
        this.setSettingsOpen(false);
      } else if (btn.dataset.motionOpt) {
        this.cb.onMotion(btn.dataset.motionOpt as FocusMotionMode);
      } else if (btn.dataset.speedOpt) {
        this.cb.onScrollSpeed(btn.dataset.speedOpt as ScrollSpeed);
      } else if (btn.dataset.themeOpt) {
        this.cb.onThemeMode(btn.dataset.themeOpt as ThemeMode);
      } else if (btn.dataset.preset) {
        const preset = NIGHT_PRESETS.find((p) => p.id === btn.dataset.preset);
        if (preset) {
          if (this.lastState?.resolvedTheme !== "night") this.cb.onThemeMode("night");
          this.cb.onNightPalette({ ...preset.palette });
        }
      } else if (btn.hasAttribute("data-reset-colors")) {
        this.cb.onNightPalette({ ...DEFAULT_NIGHT_PALETTE });
      }
    });

    this.swAwake.addEventListener("change", () => this.cb.onKeepAwake(this.swAwake.checked));
    this.swWorth.addEventListener("change", () => this.cb.onWorthVisible(this.swWorth.checked));
    this.swCrop.addEventListener("change", () => this.cb.onCropBorders(this.swCrop.checked));
    this.swStayNear.addEventListener("change", () => this.cb.onStayNearPage(this.swStayNear.checked));

    this.jumpBanner.addEventListener("click", (e) => {
      const btn = (e.target as HTMLElement).closest("button");
      if (!btn) return;
      if (btn.hasAttribute("data-jump-action")) this.cb.onJumpAction();
      else if (btn.hasAttribute("data-jump-dismiss")) this.cb.onJumpDismiss();
    });

    const emitColors = () => {
      if (this.lastState?.resolvedTheme !== "night") this.cb.onThemeMode("night");
      this.cb.onNightPalette({
        bg: this.colorBg.value,
        text: this.colorText.value,
        accent: this.colorAccent.value,
      });
    };
    this.colorBg.addEventListener("input", emitColors);
    this.colorText.addEventListener("input", emitColors);
    this.colorAccent.addEventListener("input", emitColors);

    // Dismiss popovers on outside pointerdown or Escape.
    document.addEventListener("pointerdown", (e) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (this.settingsOpen && !this.settings.contains(target) && !this.btnSettings.contains(target)) {
        this.setSettingsOpen(false);
      }
      if (this.focusMenuOpen && !this.focusMenu.contains(target) && !this.btnFocus.contains(target)) {
        this.setFocusMenuOpen(false);
      }
    });
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (this.settingsOpen) this.setSettingsOpen(false);
        if (this.focusMenuOpen) this.setFocusMenuOpen(false);
      }
    });
  }

  private setSettingsOpen(open: boolean) {
    this.settingsOpen = open;
    this.settings.hidden = !open;
    this.btnSettings.setAttribute("aria-pressed", String(open));
    this.btnSettings.setAttribute("aria-expanded", String(open));
  }

  private setFocusMenuOpen(open: boolean) {
    this.focusMenuOpen = open;
    this.focusMenu.hidden = !open;
    this.btnFocus.setAttribute("aria-expanded", String(open));
  }

  contains(target: Node | null): boolean {
    return !!target && this.cluster.contains(target);
  }

  sync(s: RibbonSyncState) {
    this.lastState = s;
    const isFocus = s.viewMode === "focus";
    this.controls.dataset.mode = s.viewMode;
    this.location.hidden = !isFocus;

    this.btnFocus.setAttribute("aria-pressed", String(isFocus));
    this.btnBook.setAttribute("aria-pressed", String(!isFocus));
    const countLabel = AR ? arabicDigits(s.focusLines) : String(s.focusLines);
    const expanded = s.effectiveLines > s.focusLines;
    this.focusCountEl.textContent = expanded ? `${countLabel}+` : countLabel;
    this.btnFocus.title = expanded
      ? t(
          `Focus: ${s.focusLines} lines (temporarily showing ${s.effectiveLines} for opening context). Click to change.`,
          `تركيز: ${arabicDigits(s.focusLines)} أسطر (يعرض مؤقتًا ${arabicDigits(s.effectiveLines)} لبداية الصفحة/السورة). اضغط للتغيير.`,
        )
      : t(`Focus: ${s.focusLines} lines. Click to choose 3, 5, or 7.`, `تركيز: ${arabicDigits(s.focusLines)} أسطر. اضغط لاختيار ٣ أو ٥ أو ٧.`);

    for (const opt of this.focusMenu.querySelectorAll<HTMLButtonElement>("[data-lines-opt]")) {
      const checked = Number(opt.dataset.linesOpt) === s.focusLines;
      opt.setAttribute("aria-checked", String(checked));
    }

    const pct = Math.round(s.zoom * 100);
    this.btnZoomVal.textContent = `${AR ? arabicDigits(pct) : pct}%`;
    this.btnZoomOut.disabled = s.zoom <= MIN_ZOOM + 0.005;
    this.btnZoomIn.disabled = s.zoom >= MAX_ZOOM - 0.005;

    this.btnPresent.setAttribute("aria-pressed", String(s.presenting));
    this.btnPresent.innerHTML = s.presenting ? ICON_COMPRESS : ICON_EXPAND;
    this.btnPresent.setAttribute("aria-label", s.presenting ? t("Exit fullscreen", "الخروج من ملء الشاشة") : t("Fullscreen", "ملء الشاشة"));
    this.btnPresent.title = s.presenting ? t("Exit fullscreen (Esc)", "الخروج من ملء الشاشة (Esc)") : t("Fullscreen (P)", "ملء الشاشة (P)");

    // Settings: awake
    this.swAwake.checked = s.keepAwake;
    this.swAwake.disabled = !s.wakeSupported;
    if (!s.wakeSupported) {
      this.awakeDesc.textContent = t("Not supported by this browser", "غير مدعومة في هذا المتصفح");
    } else if (s.wakeState === "active") {
      this.awakeDesc.textContent = t("Active — screen stays on", "نشط — الشاشة تبقى مضاءة");
    } else if (s.awakeActive && s.wakeState === "pending") {
      this.awakeDesc.textContent = t("Tap anywhere to activate", "انقر في أي مكان للتنشيط");
    } else {
      this.awakeDesc.textContent = t("Allow screen to sleep normally", "السماح بسكون الشاشة");
    }

    // Settings: reading toggles
    this.swWorth.checked = s.worthVisible;
    this.swCrop.checked = s.cropBorders;
    this.swStayNear.checked = s.stayNearPage;
    this.syncSummaryPill();

    // Settings: movement style & speed
    for (const [m, btn] of this.motionBtns) {
      btn.setAttribute("aria-pressed", String(m === s.focusMotion));
    }
    for (const [sp, btn] of this.speedBtns) {
      btn.setAttribute("aria-pressed", String(sp === s.scrollSpeed));
    }
    this.speedRow.hidden = s.focusMotion === "still";
    this.motionPreview.dataset.motionPreview = s.focusMotion;
    this.motionPreview.dataset.motionSpeed = s.scrollSpeed;
    this.motionDesc.textContent =
      s.focusMotion === "still"
        ? t("Zero scrolling motion — the page stays still while only the highlight moves.", "بلا حركة تمرير — تبقى الصفحة ثابتة ويتحرك التظليل فقط.")
        : s.focusMotion === "soft"
          ? t("Continuous, ultra-soft teleprompter glide that drifts steadily with your pace.", "تمرير ناعم ومستمر ينساب ببطء مع وتيرة تلاوتك دون قفز.")
          : t("Smooth, speed-capped glide from one line to the next when you finish a line.", "انزلاق هادئ ومتزن من سطر إلى آخر عند الانتقال.");

    // Settings: theme & night palette
    for (const [m, btn] of this.themeBtns) {
      btn.setAttribute("aria-pressed", String(m === s.themeMode));
    }
    this.nightSection.dataset.dim = String(s.resolvedTheme === "day");

    for (const preset of NIGHT_PRESETS) {
      const btn = this.presetBtns.get(preset.id);
      if (!btn) continue;
      const active =
        s.resolvedTheme === "night" &&
        preset.palette.bg === s.nightPalette.bg &&
        preset.palette.text === s.nightPalette.text &&
        preset.palette.accent === s.nightPalette.accent;
      btn.setAttribute("aria-pressed", String(active));
    }

    if (this.colorBg.value !== s.nightPalette.bg) this.colorBg.value = s.nightPalette.bg;
    if (this.colorText.value !== s.nightPalette.text) this.colorText.value = s.nightPalette.text;
    if (this.colorAccent.value !== s.nightPalette.accent) this.colorAccent.value = s.nightPalette.accent;

    const textContrast = contrastRatio(s.nightPalette.text, s.nightPalette.bg);
    const accentContrast = contrastRatio(s.nightPalette.accent, s.nightPalette.bg);
    if (textContrast < 4.5 || accentContrast < 3.0) {
      this.contrastWarn.hidden = false;
      this.contrastWarn.textContent =
        textContrast < 4.5
          ? t("Low text contrast — choose a brighter text or darker background.", "تباين النص منخفض — اختر نصًا أفتح أو خلفية أغمق.")
          : t("Low highlight contrast — choose a brighter current-word colour.", "تباين الكلمة الحالية منخفض — اختر لونًا أوضح.");
    } else {
      this.contrastWarn.hidden = true;
    }
  }

  setRecitationState(next: RibbonRecitationState) {
    this.recitationState = { ...this.recitationState, ...next };
    const { view, progress = 0 } = this.recitationState;
    this.btnRecite.dataset.state = view;

    const clampedProgress = Math.max(0, Math.min(1, progress));
    const offset = view === "loading" ? RING_CIRCUMFERENCE * (1 - clampedProgress) : RING_CIRCUMFERENCE;
    this.recRingProgress.style.strokeDashoffset = offset.toFixed(2);

    if (view === "listening") {
      this.recIconEl.innerHTML = ICON_STOP;
      this.btnRecite.setAttribute("aria-label", t("Stop reciting", "إيقاف التلاوة"));
      this.btnRecite.title = t("Stop reciting", "إيقاف التلاوة");
      this.btnRecite.setAttribute("aria-pressed", "true");
    } else if (view === "loading") {
      this.recIconEl.innerHTML = ICON_CLOSE;
      this.btnRecite.setAttribute("aria-label", t("Cancel loading", "إلغاء التحميل"));
      this.btnRecite.title = t("Cancel loading", "إلغاء التحميل");
      this.btnRecite.setAttribute("aria-pressed", "false");
    } else if (view === "stopped") {
      this.recIconEl.innerHTML = ICON_REPLAY;
      this.btnRecite.setAttribute("aria-label", t("Recite again", "اقرأ مرة أخرى"));
      this.btnRecite.title = t("Recite again", "اقرأ مرة أخرى");
      this.btnRecite.setAttribute("aria-pressed", "false");
    } else {
      this.recIconEl.innerHTML = ICON_MIC;
      this.btnRecite.setAttribute("aria-label", t("Start reciting", "ابدأ التلاوة"));
      this.btnRecite.title = t("Start reciting", "ابدأ التلاوة");
      this.btnRecite.setAttribute("aria-pressed", "false");
    }
    this.syncSummaryPill();
  }

  private syncSummaryPill() {
    const show =
      this.recitationState.view === "stopped" &&
      !!this.recitationState.summary &&
      (this.lastState?.worthVisible ?? true);
    this.summaryPill.hidden = !show;
    if (show) this.summaryPill.textContent = this.recitationState.summary ?? "";
  }

  setJumpBanner(banner: RibbonJumpBanner | null) {
    if (!banner) {
      this.jumpBanner.hidden = true;
      return;
    }
    this.jumpBanner.hidden = false;
    this.jumpBanner.dataset.kind = banner.kind;
    const fromP = AR ? arabicDigits(banner.fromPage) : String(banner.fromPage);
    const toP = AR ? arabicDigits(banner.toPage) : String(banner.toPage);
    this.jumpText.textContent =
      banner.kind === "blocked"
        ? t(`Stayed on p. ${fromP} (blocked jump to ${banner.toSurah} p. ${toP})`, `بقيت في ص ${fromP} (تم منع القفز إلى ${banner.toSurah} ص ${toP})`)
        : t(`Jumped from ${banner.fromSurah} p. ${fromP} → ${banner.toSurah} p. ${toP}`, `انتقل من ${banner.fromSurah} ص ${fromP} ← ${banner.toSurah} ص ${toP}`);
    this.jumpActionBtn.textContent = banner.actionLabel;
  }

  syncLocation(surahName: string, page: number, juz: number) {
    const pageText = AR ? arabicDigits(page) : String(page);
    const juzText = AR ? arabicDigits(juz) : String(juz);
    const surahText = AR ? `سورة ${surahName}` : surahName;

    if (this.locationSurah.textContent !== surahText) this.locationSurah.textContent = surahText;
    if (this.locationPageNum.textContent !== pageText) this.locationPageNum.textContent = pageText;
    if (this.locationJuzNum.textContent !== juzText) this.locationJuzNum.textContent = juzText;

    const ariaLabel = t(
      `${surahName}, page ${page}, juz ${juz}`,
      `سورة ${surahName}، الصفحة ${pageText}، الجزء ${juzText}`,
    );
    if (this.location.getAttribute("aria-label") !== ariaLabel) this.location.setAttribute("aria-label", ariaLabel);

    if (this.lastLocationPage !== null && this.lastLocationPage !== page) {
      const diff = page - this.lastLocationPage;
      const sign = diff > 0 ? "+" : "−";
      const absStr = AR ? arabicDigits(Math.abs(diff)) : String(Math.abs(diff));
      this.locationPageDelta.textContent = `${sign}${absStr}`;
      this.locationPageDelta.dataset.big = String(Math.abs(diff) > 2);
      this.locationPageDelta.hidden = false;
      this.locationPageNum.dataset.changing = Math.abs(diff) > 2 ? "jump" : "step";
      clearTimeout(this.locationTimer);
      this.locationTimer = window.setTimeout(() => {
        delete this.locationPageNum.dataset.changing;
        this.locationPageDelta.hidden = true;
      }, 3500);
    }
    this.lastLocationPage = page;
  }
}
