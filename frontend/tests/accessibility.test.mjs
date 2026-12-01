import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  AQI_CATEGORIES,
  UNAVAILABLE_AQI_CATEGORY,
  getAQICategoryTheme
} from "../src/utils/aqi.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC_DIR = path.resolve(__dirname, "../src");

function readSrc(relativePath) {
  return fs.readFileSync(path.join(SRC_DIR, relativePath), "utf8");
}

function hexToRgb(hex) {
  const clean = hex.replace("#", "").trim();
  const full = clean.length === 3
    ? clean.split("").map(c => c + c).join("")
    : clean;
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16)
  ];
}

function relativeLuminance(rgb) {
  const [r, g, b] = rgb.map(v => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(hexA, hexB) {
  const l1 = relativeLuminance(hexToRgb(hexA));
  const l2 = relativeLuminance(hexToRgb(hexB));
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

test("AQI category themes maintain >= 4.5:1 text contrast in both light and dark modes", () => {
  const categories = [...AQI_CATEGORIES, UNAVAILABLE_AQI_CATEGORY];
  for (const cat of categories) {
    for (const isDark of [false, true]) {
      const theme = getAQICategoryTheme(cat, isDark);
      const ratio = contrastRatio(theme.textColor, theme.tintBg);
      assert.ok(
        ratio >= 4.5,
        `${cat.label} (${isDark ? "dark" : "light"}) contrast ${ratio.toFixed(2)} < 4.5`
      );
    }
  }
});

test("primary brand tokens and dark-mode button tokens meet WCAG AA contrast", () => {
  const themeCss = readSrc("styles/theme.css");

  assert.match(themeCss, /--radius-card:\s*20px;/);
  assert.match(themeCss, /--radius-md:\s*12px;/);
  assert.match(themeCss, /--radius-sm:\s*8px;/);
  assert.match(themeCss, /--primary-solid:\s*#0A7278;/);
  assert.match(themeCss, /:root\[data-theme="dark"\]\s+\.settings-action-button\s*\{/);
  assert.match(themeCss, /:root\[data-theme="dark"\][\s\S]*\.analytics-impact-link/);
  assert.match(themeCss, /:root\[data-theme="dark"\][\s\S]*\.eco-hero-tag/);

  assert.ok(contrastRatio("#FFFFFF", "#0A7278") >= 4.5);
  assert.ok(contrastRatio("#0A7278", "#F3FBF8") >= 4.5);
  assert.ok(contrastRatio("#7CE8DD", "#1F444A") >= 4.5);
  assert.ok(contrastRatio("#E0F5F1", "#243D44") >= 4.5);
});

test("LocationSettings stacks cleanly on mobile without squeezing description text", () => {
  const jsx = readSrc("components/settings/LocationSettings.jsx");
  const css = readSrc("styles/settings.css");

  assert.match(jsx, /settings-location-action-row/);
  assert.match(jsx, /aria-busy=\{detecting\}/);
  assert.match(css, /\.settings-location-action-row[\s\S]*flex-direction:\s*column/);
  assert.match(css, /\.settings-location-action-row\s+\.settings-action-button[\s\S]*width:\s*100%/);
});

test("keyboard navigation, skip link, focus-visible, and accessible modal dialogs are present", () => {
  const layoutJsx = readSrc("layouts/MainLayout.jsx");
  const mobileNavJsx = readSrc("components/MobileNav.jsx");
  const dataPrivacyJsx = readSrc("components/settings/DataPrivacySettings.jsx");
  const indexCss = readSrc("index.css");

  assert.match(layoutJsx, /href="#main-content"[^>]*className="skip-link"/);
  assert.match(layoutJsx, /<main id="main-content"[^>]*tabIndex=\{-1\}/);
  assert.match(layoutJsx, /document\.title\s*=/);

  assert.match(mobileNavJsx, /role="dialog"/);
  assert.match(mobileNavJsx, /aria-modal="true"/);
  assert.match(mobileNavJsx, /event\.key === "Escape"/);

  assert.match(dataPrivacyJsx, /role="alertdialog"/);
  assert.doesNotMatch(dataPrivacyJsx, /window\.confirm/);

  assert.match(indexCss, /select:focus-visible/);
  assert.match(indexCss, /textarea:focus-visible/);
  assert.match(indexCss, /scroll-padding-top/);
});

test("headings, AQI non-color labels, chart tables, and AI assistant metadata formatting are accessible", () => {
  const heroJsx = readSrc("components/dashboard/AQIHero.jsx");
  const roomJsx = readSrc("components/indoor/RoomComparison.jsx");
  const stationListJsx = readSrc("components/map/StationList.jsx");
  const mapLegendJsx = readSrc("components/map/MapLegend.jsx");
  const chatHeaderJsx = readSrc("components/assistant/ChatHeader.jsx");
  const chatMessagesJsx = readSrc("components/assistant/ChatMessages.jsx");
  const aqiTrendJsx = readSrc("components/dashboard/AQITrend.jsx");

  assert.match(heroJsx, /role="img"\s+aria-label=/);
  assert.match(heroJsx, /<small>\{range\}<\/small>/);
  assert.match(roomJsx, /getAQICategoryTheme/);
  assert.match(stationListJsx, /aria-pressed=\{isSelected\}/);
  assert.doesNotMatch(stationListJsx, /<button[\s\S]*?aria-label=/);
  assert.match(stationListJsx, /Official CPCB/);
  assert.match(stationListJsx, /CAMS Grid<span className="sr-only"> Estimate<\/span>/);
  assert.match(mapLegendJsx, /<h2>Air Quality Index Legend<\/h2>/);
  assert.match(chatHeaderJsx, /<h1 className="assistant-heading">AirWise AI<\/h1>/);
  assert.match(chatMessagesJsx, /<p className="message-meta-source">/);
  assert.match(chatMessagesJsx, /<p className="message-meta-note">/);
  assert.match(chatMessagesJsx, /role="status"\s+aria-live="polite"/);
  assert.match(aqiTrendJsx, /AccessibleChartTable/);
});
