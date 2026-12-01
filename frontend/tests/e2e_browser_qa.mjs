import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIR = path.resolve(__dirname, "..");
const ROOT_DIR = path.resolve(FRONTEND_DIR, "..");
const BACKEND_DIR = path.join(ROOT_DIR, "backend");
const AXE_SOURCE = fs.readFileSync(
  path.join(FRONTEND_DIR, "node_modules/axe-core/axe.min.js"),
  "utf8"
);

let BACKEND_URL = "http://127.0.0.1:8000";
let FRONTEND_URL = "http://127.0.0.1:4173";

function isPortFree(port, host = "127.0.0.1") {
  return new Promise(resolve => {
    const server = net.createServer();
    server.once("error", () => resolve(false));
    server.once("listening", () => {
      server.close(() => resolve(true));
    });
    server.listen(port, host);
  });
}

function findFreePort(host = "127.0.0.1") {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, host, () => {
      const addr = server.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      server.close(() => resolve(port));
    });
  });
}

function resolvePythonExecutable() {
  if (process.env.AIRWISE_PYTHON) return process.env.AIRWISE_PYTHON;
  const winPy = path.join(BACKEND_DIR, ".venv", "Scripts", "python.exe");
  if (fs.existsSync(winPy)) return winPy;
  const posixPy = path.join(BACKEND_DIR, ".venv", "bin", "python");
  if (fs.existsSync(posixPy)) return posixPy;
  return process.platform === "win32" ? "python" : "python3";
}

function resolveBrowserExecutable() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }
  const candidates =
    process.platform === "win32"
      ? [
          "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
          "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
          "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
          "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe"
        ]
      : process.platform === "darwin"
        ? [
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
            "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"
          ]
        : [
            "/usr/bin/google-chrome",
            "/usr/bin/chromium",
            "/usr/bin/chromium-browser"
          ];
  return candidates.find(p => fs.existsSync(p)) || undefined;
}

async function waitForHttp(url, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // keep polling until deadline
    }
    await new Promise(r => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function startBackend({ port = 8000, corsOrigins = "http://localhost:4173,http://127.0.0.1:4173" } = {}) {
  const py = resolvePythonExecutable();
  const proc = spawn(
    py,
    [
      "-m",
      "uvicorn",
      "app.main:app",
      "--host",
      "127.0.0.1",
      "--port",
      String(port),
      "--log-level",
      "warning"
    ],
    {
      cwd: BACKEND_DIR,
      env: {
        ...process.env,
        APP_ENV: "development",
        CORS_ORIGINS: corsOrigins,
        ENABLE_LIVE_PROVIDERS: "false",
        GEMINI_API_KEY: "",
        ENV_RATE_LIMIT_MAX_REQUESTS: "600",
        AI_RATE_LIMIT_MAX_REQUESTS: "200"
      },
      stdio: ["ignore", "pipe", "pipe"]
    }
  );
  const logs = [];
  proc.stdout.on("data", chunk => logs.push(chunk.toString()));
  proc.stderr.on("data", chunk => logs.push(chunk.toString()));
  return { proc, logs };
}

function buildIsolatedFrontend(outDir, backendUrl) {
  const viteBin = path.join(FRONTEND_DIR, "node_modules", "vite", "bin", "vite.js");
  const result = spawnSync(
    process.execPath,
    [viteBin, "build", "--outDir", outDir, "--emptyOutDir", "--logLevel", "silent"],
    {
      cwd: FRONTEND_DIR,
      env: {
        ...process.env,
        VITE_API_BASE_URL: backendUrl
      },
      stdio: "pipe",
      encoding: "utf8"
    }
  );
  if (result.status !== 0) {
    throw new Error(`Failed to build isolated E2E bundle: ${result.stderr || result.stdout}`);
  }
}

function startFrontendPreview({ port = 4173, outDir = null, backendUrl = "http://127.0.0.1:8000" } = {}) {
  const viteBin = path.join(FRONTEND_DIR, "node_modules", "vite", "bin", "vite.js");
  const args = [viteBin, "preview", "--host", "127.0.0.1", "--port", String(port), "--strictPort"];
  if (outDir) {
    args.push("--outDir", outDir);
  }
  const proc = spawn(
    process.execPath,
    args,
    {
      cwd: FRONTEND_DIR,
      env: {
        ...process.env,
        VITE_API_BASE_URL: backendUrl
      },
      stdio: ["ignore", "pipe", "pipe"]
    }
  );
  return proc;
}

async function stopProcess(proc) {
  if (!proc || proc.killed || proc.exitCode !== null) return;
  if (process.platform === "win32") {
    await new Promise(resolve => {
      const killer = spawn("taskkill", ["/pid", String(proc.pid), "/T", "/F"], {
        stdio: "ignore"
      });
      killer.on("close", resolve);
      killer.on("error", resolve);
    });
  } else {
    proc.kill("SIGTERM");
    await new Promise(r => setTimeout(r, 400));
  }
}

async function runAxe(page, label) {
  await page.evaluate(AXE_SOURCE);
  const results = await page.evaluate(async () => {
    return window.axe.run(document, {
      preload: false,
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }
    });
  });
  return {
    label,
    violations: results.violations.map(v => ({
      id: v.id,
      impact: v.impact,
      nodes: v.nodes.length,
      targets: v.nodes.slice(0, 3).map(n => n.target.join(" "))
    }))
  };
}

async function main() {
  const report = {
    ports: {},
    journeys: {},
    responsive: [],
    assistant320: null,
    accessibility: [],
    performance: {},
    consoleErrors: [],
    cspViolations: [],
    backendLogs: []
  };

  const port8000Free = await isPortFree(8000);
  const port4173Free = await isPortFree(4173);
  const backendPort = port8000Free ? 8000 : await findFreePort();
  const frontendPort = port4173Free ? 4173 : await findFreePort();

  BACKEND_URL = `http://127.0.0.1:${backendPort}`;
  FRONTEND_URL = `http://127.0.0.1:${frontendPort}`;
  report.ports = {
    backendPort,
    frontendPort,
    isolatedFallbackPorts: !(port8000Free && port4173Free)
  };

  const corsOrigins = `http://127.0.0.1:${frontendPort},http://localhost:${frontendPort}`;
  let tmpDistDir = null;
  if (!port8000Free || !port4173Free) {
    tmpDistDir = fs.mkdtempSync(path.join(os.tmpdir(), "airwise-e2e-dist-"));
    buildIsolatedFrontend(tmpDistDir, BACKEND_URL);
  }

  let backend = startBackend({ port: backendPort, corsOrigins });
  const previewProc = startFrontendPreview({ port: frontendPort, outDir: tmpDistDir, backendUrl: BACKEND_URL });

  let browser;
  try {
    await waitForHttp(`${BACKEND_URL}/api/v1/ready`);
    await waitForHttp(FRONTEND_URL);

    const executablePath = resolveBrowserExecutable();
    browser = await chromium.launch({
      ...(executablePath ? { executablePath } : {}),
      headless: true,
      args: ["--no-sandbox", "--disable-gpu"]
    });

    const attachMonitors = page => {
      page.on("pageerror", err => report.consoleErrors.push(`pageerror: ${err.message}`));
      page.on("console", msg => {
        if (msg.type() === "error") {
          const text = msg.text();
          // Ignore intentional offline fetch logs during Journey H or forced network errors
          if (!page._allowOfflineErrors) {
            report.consoleErrors.push(`console.error: ${text}`);
          }
        }
      });
      page.on("securitypolicyviolation", ev => {
        report.cspViolations.push(`${ev.violatedDirective}: ${ev.blockedURI}`);
      });
    };

    // =========================================================================
    // JOURNEY A — ENVIRONMENTAL DASHBOARD + STALE RESPONSE PROTECTION
    // =========================================================================
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      attachMonitors(page);

      await page.goto(FRONTEND_URL, { waitUntil: "networkidle" });
      await page.waitForSelector(".pollutant-card");
      await page.waitForSelector(".aqi-number");
      const initialAqi = await page.locator(".aqi-number").textContent();
      assert.ok(initialAqi && initialAqi.trim().length > 0);
      assert.ok((await page.locator(".pollutant-card").count()) >= 4);

      // Switch city Kolkata -> Delhi via LocationSelector
      await page.locator(".header-location-trigger").click();
      await page.getByRole("button", { name: /Delhi/i }).click();
      await page.waitForFunction(
        () => document.querySelector(".header-location-text strong")?.textContent?.includes("Delhi")
      );

      // Verify stale-response race protection: delay Kolkata request while Bengaluru resolves fast
      let releaseSlowKolkata;
      const slowKolkataPromise = new Promise(r => {
        releaseSlowKolkata = r;
      });
      await page.route("**/api/v1/aqi/current?city=Kolkata*", async route => {
        await slowKolkataPromise;
        await route.continue();
      });
      await page.locator(".header-location-trigger").click();
      await page.getByRole("button", { name: /Kolkata/i }).click();
      await page.locator(".header-location-trigger").click();
      await page.getByRole("button", { name: /Bengaluru/i }).click();
      await page.waitForFunction(
        () => document.querySelector(".header-location-text strong")?.textContent?.includes("Bengaluru")
      );
      releaseSlowKolkata();
      await page.waitForTimeout(350);
      const finalCity = await page.locator(".header-location-text strong").textContent();
      assert.match(finalCity, /Bengaluru/);

      report.journeys.A_dashboard = "PASS";
      await context.close();
    }

    // =========================================================================
    // JOURNEY B — AI ASSISTANT (CONVERSATION, MATH, PERSISTENCE, DELETE)
    // =========================================================================
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      attachMonitors(page);
      page.on("dialog", d => d.accept());

      await page.goto(`${FRONTEND_URL}/assistant`, { waitUntil: "networkidle" });
      await page.locator("#assistant-message-input").fill(
        "If I travel 10 km by metro instead of a petrol car, how much CO2 emission can I save?"
      );
      await page.getByRole("button", { name: "Send message" }).click();
      await page.waitForSelector(".chat-message.assistant .katex, .chat-message.assistant .md-math-block", {
        timeout: 10000
      });

      const assistantReplyVisibleText = await page
        .locator(".chat-message.assistant .message-bubble")
        .last()
        .innerText();
      assert.match(assistantReplyVisibleText, /1\.45/);
      assert.equal(assistantReplyVisibleText.includes("\\text{"), false);
      assert.equal(assistantReplyVisibleText.includes("katex-error"), false);

      // Follow-up in same conversation
      await page.locator("#assistant-message-input").fill("What mask should I wear outside?");
      await page.getByRole("button", { name: "Send message" }).click();
      await page.waitForFunction(
        () => document.querySelectorAll(".chat-message.assistant").length >= 3
      );

      // Start second conversation & switch back to first
      await page.getByRole("button", { name: "New chat" }).click();
      await page.locator("#assistant-message-input").fill("How is air quality today?");
      await page.getByRole("button", { name: "Send message" }).click();
      await page.waitForFunction(
        () => document.querySelectorAll(".chat-message.assistant").length >= 2
      );

      // Open history sidebar & switch back to first conversation
      await page.getByRole("button", { name: "Toggle chat history" }).click();
      const convButtons = page.locator(".conversation-select");
      assert.ok((await convButtons.count()) >= 2);
      await convButtons.nth(1).click();
      await page.waitForFunction(
        () => document.querySelectorAll(".chat-message.user").length >= 2
      );

      // Reload & verify persistence
      await page.reload({ waitUntil: "networkidle" });
      await page.getByRole("button", { name: "Toggle chat history" }).click();
      assert.ok((await page.locator(".conversation-select").count()) >= 2);

      // Delete first conversation
      await page.locator(".conversation-delete").first().click();
      assert.equal(await page.locator(".conversation-select").count(), 1);

      report.journeys.B_assistant = "PASS";
      await context.close();
    }

    // =========================================================================
    // JOURNEY C — DAILY PLANNER (FORECAST, ADD, EDIT, COMPLETE, PERSIST, DELETE)
    // =========================================================================
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      attachMonitors(page);
      page.on("dialog", d => d.accept());

      await page.goto(`${FRONTEND_URL}/planner`, { waitUntil: "networkidle" });
      await page.waitForSelector(".best-window-card");

      await page.getByRole("button", { name: /Add Activity/i }).first().click();
      await page.locator("#planner-activity-title").fill("Morning Jog");
      await page.locator("#planner-activity-time").fill("06:30");
      await page.locator("#planner-activity-duration").fill("45");
      await page.locator(".activity-form button[type='submit']").click();
      await page.waitForSelector("text=Morning Jog");

      // Edit activity
      await page.getByRole("button", { name: /Edit/i }).first().click();
      await page.locator("#planner-activity-title").fill("Evening Walk");
      await page.getByRole("button", { name: /Save Changes/i }).click();
      await page.waitForSelector("text=Evening Walk");

      // Mark complete
      await page.locator(".activity-check-button").first().click();

      // Reload & verify persistence
      await page.reload({ waitUntil: "networkidle" });
      await page.waitForSelector("text=Evening Walk");

      // Delete activity
      await page.getByRole("button", { name: /Delete/i }).first().click();
      await page.waitForFunction(
        () => !document.body.textContent.includes("Evening Walk")
      );

      report.journeys.C_planner = "PASS";
      await context.close();
    }

    // =========================================================================
    // JOURNEY D — INDOOR AIR (ROOMS, DEMO LABELS, OUTDOOR COMPARE, CADR, CHECKLIST)
    // =========================================================================
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      attachMonitors(page);

      await page.goto(`${FRONTEND_URL}/indoor`, { waitUntil: "networkidle" });
      assert.match(await page.locator(".indoor-hero").textContent(), /Simulated/i);

      await page.locator(".room-item", { hasText: "Bedroom" }).click();
      assert.match(await page.locator(".indoor-hero").textContent(), /Bedroom/);
      await page.locator(".room-item", { hasText: "Kitchen" }).click();
      assert.match(await page.locator(".indoor-hero").textContent(), /Kitchen/);

      // CADR calculator: 5 * 4 * 3 * 4 ACH = 240 m³/h
      await page.locator("#cadr-room-length").fill("5");
      await page.locator("#cadr-room-width").fill("4");
      await page.locator("#cadr-room-height").fill("3");
      await page.locator("#cadr-target-ach").selectOption("4");
      assert.match(await page.locator(".purifier-result strong").textContent(), /240 m³\/h/);

      // Checklist persistence (button with aria-pressed)
      const firstCheckItem = page.locator(".indoor-checklist-item").first();
      await firstCheckItem.click();
      assert.equal(await firstCheckItem.getAttribute("aria-pressed"), "true");
      await page.reload({ waitUntil: "networkidle" });
      assert.equal(
        await page.locator(".indoor-checklist-item").first().getAttribute("aria-pressed"),
        "true"
      );

      report.journeys.D_indoor = "PASS";
      await context.close();
    }

    // =========================================================================
    // JOURNEY E — ECO IMPACT + ANALYTICS ENVIRONMENTAL SUMMARY + CHALLENGES
    // =========================================================================
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      attachMonitors(page);
      page.on("dialog", d => d.accept());

      await page.goto(`${FRONTEND_URL}/eco`, { waitUntil: "networkidle" });
      await page.locator("#eco-journey-distance").fill("15");
      await page.locator("#eco-transport-mode").selectOption("walking");
      assert.ok((await page.locator(".transport-comparison-item").count()) >= 7);

      await page.getByRole("button", { name: /Save Completed Journey/i }).click();
      await page.waitForSelector(".eco-history-item");

      // Navigate to Analytics and verify Environmental Summary
      await page.goto(`${FRONTEND_URL}/analytics`, { waitUntil: "networkidle" });
      const impactSummaryText = await page.locator(".analytics-impact-grid").textContent();
      assert.match(impactSummaryText, /15\.0/);
      assert.match(impactSummaryText, /2\.70/);

      // Return to Eco Impact, delete journey, complete a challenge
      await page.goto(`${FRONTEND_URL}/eco`, { waitUntil: "networkidle" });
      await page.locator(".eco-delete-button").first().click();
      await page.waitForFunction(() => document.querySelectorAll(".eco-history-item").length === 0);

      await page.locator(".eco-challenge-item").first().click();
      await page.reload({ waitUntil: "networkidle" });
      assert.ok((await page.locator(".eco-challenge-completed").count()) >= 1);

      report.journeys.E_eco_analytics = "PASS";
      await context.close();
    }

    // =========================================================================
    // JOURNEY F — ANALYTICS (RANGES, TABLES, CSV EXPORT, DEMO LABELS)
    // =========================================================================
    {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        acceptDownloads: true
      });
      const page = await context.newPage();
      attachMonitors(page);

      await page.goto(`${FRONTEND_URL}/analytics`, { waitUntil: "networkidle" });
      assert.match(await page.locator(".analytics-page").textContent(), /Demo|Simulated/i);

      const rangeButtons = page.locator(".analytics-range-button");
      const rangeCount = await rangeButtons.count();
      for (let idx = 0; idx < rangeCount; idx += 1) {
        await rangeButtons.nth(idx).click();
        assert.equal(await rangeButtons.nth(idx).getAttribute("aria-pressed"), "true");
      }

      // Expand accessible chart data tables
      const summaryToggle = page.locator(".chart-data-details summary").first();
      await summaryToggle.click();
      assert.notEqual(await page.locator(".chart-data-details").first().getAttribute("open"), null);

      // Export CSV
      const [download] = await Promise.all([
        page.waitForEvent("download"),
        page.getByRole("button", { name: /Download CSV/i }).click()
      ]);
      assert.match(download.suggestedFilename(), /^AirWise-AI-Analytics-.*\.csv$/);

      report.journeys.F_analytics = "PASS";
      await context.close();
    }

    // =========================================================================
    // JOURNEY G — SETTINGS (THEMES, UNITS, REDUCED MOTION, GEO DENY, BACKUP)
    // =========================================================================
    {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        acceptDownloads: true
      });
      const page = await context.newPage();
      attachMonitors(page);

      // Seed AI consent = true before backup export/import to verify consent resets to false
      await page.goto(`${FRONTEND_URL}/settings`, { waitUntil: "networkidle" });
      await page.evaluate(() => localStorage.setItem("airwise_ai_consent_v1", "true"));

      // Theme switching
      await page.locator("#appearance-theme-dark").check();
      assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "dark");
      await page.locator("#appearance-theme-system").check();
      await page.locator("#appearance-theme-light").check();
      assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "light");

      // Temperature unit + Reduce Motion + Notification switch
      await page.locator("#settings-temperature-unit").selectOption("fahrenheit");
      await page.getByRole("switch", { name: /Reduce motion/i }).click();
      assert.equal(await page.evaluate(() => document.documentElement.dataset.reducedMotion), "true");

      const firstNotifSwitch = page.locator(".settings-switch").first();
      await firstNotifSwitch.click();

      // Geolocation permission denial
      await context.clearPermissions();
      await page.getByRole("button", { name: /Detect Location/i }).click();
      await page.waitForSelector(".settings-geo-status");

      // Export backup and import it back via file input
      const [backupDownload] = await Promise.all([
        page.waitForEvent("download"),
        page.getByRole("button", { name: /^Export$/i }).click()
      ]);
      const tempBackupPath = path.join(os.tmpdir(), `airwise-test-backup-${Date.now()}.json`);
      await backupDownload.saveAs(tempBackupPath);

      await page.locator("#settings-backup-import-file").setInputFiles(tempBackupPath);
      await page.waitForSelector(".settings-data-feedback");
      const consentAfterImport = await page.evaluate(() =>
        localStorage.getItem("airwise_ai_consent_v1")
      );
      assert.equal(consentAfterImport, "false");
      fs.rmSync(tempBackupPath, { force: true });

      report.journeys.G_settings = "PASS";
      await context.close();
    }

    // =========================================================================
    // RESPONSIVE CHECK (320, 375, 390, 768, 1440) + 320px ASSISTANT + AXE-CORE
    // =========================================================================
    {
      const routes = [
        { path: "/", name: "Dashboard" },
        { path: "/assistant", name: "AIAssistant" },
        { path: "/planner", name: "DailyPlanner" },
        { path: "/indoor", name: "IndoorAir" },
        { path: "/eco", name: "EcoImpact" },
        { path: "/analytics", name: "Analytics" },
        { path: "/map", name: "LiveMap" },
        { path: "/settings", name: "Settings" }
      ];
      const widths = [320, 375, 390, 768, 1440];

      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      attachMonitors(page);

      // Seed representative populated states for Axe-core & 320px AI Assistant check
      await page.goto(FRONTEND_URL, { waitUntil: "networkidle" });
      await page.evaluate(() => {
        localStorage.setItem(
          "airwise_planner_v1",
          JSON.stringify([
            {
              id: "a-seed-1",
              title: "Morning Walk",
              type: "walking",
              time: "07:00",
              duration: 30,
              completed: false,
              createdAt: "2026-12-01T06:00:00Z"
            }
          ])
        );
        localStorage.setItem(
          "airwise_chat_history_v1",
          JSON.stringify([
            {
              id: "conv-seed-1",
              title: "Emission Factor Math",
              createdAt: "2026-12-01T06:00:00Z",
              updatedAt: "2026-12-01T06:01:00Z",
              messages: [
                {
                  id: "u1",
                  role: "user",
                  content: "Compare walking and cycling for 10 km.",
                  timestamp: "2026-12-01T06:00:00Z"
                },
                {
                  id: "a1",
                  role: "assistant",
                  content:
                    "Walking ($0\\text{ kg CO}_2\\text{e/pkm}$) saves $10\\text{ km} \\times 0.18\\text{ kg CO}_2\\text{e/pkm}\n= 1.8\\text{ kg CO}_2\\text{e}$.\n\nMalformed example: $\\frac{1}{2$",
                  timestamp: "2026-12-01T06:01:00Z",
                  meta: {
                    city: "Kolkata",
                    provider: "google-gemini",
                    model: "gemini-3.5-flash-lite",
                    mode: "gemini-generative",
                    isGenerative: true,
                    isFallback: false
                  }
                }
              ]
            }
          ])
        );
      });

      // Check all 8 routes across 5 widths + measure 320px AI Assistant specifically
      for (const width of widths) {
        await page.setViewportSize({ width, height: 900 });
        for (const r of routes) {
          await page.goto(`${FRONTEND_URL}${r.path}`, { waitUntil: "networkidle" });
          await page.waitForTimeout(150);
          const metrics = await page.evaluate(() => {
            const docW = document.documentElement.scrollWidth;
            const bodyW = document.body.scrollWidth;
            const winW = window.innerWidth;
            const overflowing = [];
            for (const el of document.querySelectorAll("*")) {
              if (
                el.closest(".katex-mathml, .leaflet-pane, .chart-data-table-wrap, .md-math-block, .md-table-wrap")
              ) {
                continue;
              }
              const rect = el.getBoundingClientRect();
              if (rect.width > 0 && rect.right > winW + 1) {
                overflowing.push({
                  tag: el.tagName,
                  cls: String(el.className || "").slice(0, 60),
                  right: Math.round(rect.right)
                });
                if (overflowing.length >= 5) break;
              }
            }
            return { docW, bodyW, winW, overflowing };
          });
          report.responsive.push({ width, route: r.name, ...metrics });

          if (width === 320 && r.name === "AIAssistant") {
            // Also verify long Gemini model badge at 320px stays single-line with full accessible label
            await page.route("**/api/v1/health", route =>
              route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                  status: "ok",
                  readiness: "ready",
                  is_demo_mode: false,
                  integrations: {
                    ai_mode: "generative",
                    ai_model: "gemini-3.5-flash-lite",
                    ai_available: true,
                    ai_configured: true
                  }
                })
              })
            );
            await page.reload({ waitUntil: "networkidle" });
            await page.unroute("**/api/v1/health");

            const ai320 = await page.evaluate(() => {
              const pill = document.querySelector(".assistant-status-pill");
              const textarea = document.querySelector("#assistant-message-input");
              const sendBtn = document.querySelector(".chat-send-button");
              const form = document.querySelector(".chat-input-form");
              const bubble = document.querySelector(".chat-message.assistant .message-bubble");
              return {
                pillHeight: pill ? Math.round(pill.getBoundingClientRect().height) : null,
                pillText: pill?.textContent || "",
                pillTitle: pill?.getAttribute("title") || "",
                pillAriaLabel: pill?.getAttribute("aria-label") || "",
                textareaWidth: textarea ? Math.round(textarea.getBoundingClientRect().width) : null,
                textareaHeight: textarea ? Math.round(textarea.getBoundingClientRect().height) : null,
                sendBtnRight: sendBtn ? Math.round(sendBtn.getBoundingClientRect().right) : null,
                formRight: form ? Math.round(form.getBoundingClientRect().right) : null,
                bubbleRight: bubble ? Math.round(bubble.getBoundingClientRect().right) : null
              };
            });
            assert.ok(ai320.pillHeight <= 28, `Model badge wrapped too tall: ${ai320.pillHeight}px`);
            assert.equal(ai320.pillTitle, "Gemini AI · gemini-3.5-flash-lite");
            report.assistant320 = ai320;
          }
        }
      }

      // Axe-core across all 8 pages in Light and Dark modes (1440px desktop + populated states)
      await page.setViewportSize({ width: 1440, height: 900 });
      for (const theme of ["light", "dark"]) {
        await page.goto(`${FRONTEND_URL}/settings`, { waitUntil: "networkidle" });
        await page.locator(`#appearance-theme-${theme}`).check();

        for (const r of routes) {
          await page.goto(`${FRONTEND_URL}${r.path}`, { waitUntil: "networkidle" });
          if (r.name === "Analytics") {
            const firstSummary = page.locator(".chart-data-details summary").first();
            if (await firstSummary.count()) await firstSummary.click();
          }
          report.accessibility.push(await runAxe(page, `${r.name} (${theme})`));
        }

        // Open Notification Center & Settings alertdialog checks in light mode
        if (theme === "light") {
          await page.goto(FRONTEND_URL, { waitUntil: "networkidle" });
          await page.locator("button[aria-label*='notification' i]").first().click();
          report.accessibility.push(await runAxe(page, "NotificationCenter open (light)"));
          await page.keyboard.press("Escape");

          await page.goto(`${FRONTEND_URL}/settings`, { waitUntil: "networkidle" });
          await page.getByRole("button", { name: /^Reset$/i }).click();
          report.accessibility.push(await runAxe(page, "Settings confirm alertdialog (light)"));
          await page.keyboard.press("Escape");
        }
      }

      // Scan LiveMap with populated station & model-grid items to verify StationList WCAG 2.5.3 compliance
      await page.route("**/api/v1/aqi/map*", async route => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            city: "Kolkata",
            country: "India",
            center: [22.5726, 88.3639],
            zoom: 10,
            total: 2,
            points: [
              {
                id: "kolkata-grid-1",
                name: "Kolkata · City Grid Center",
                point_type: "model_grid",
                latitude: 22.6,
                longitude: 88.4,
                aqi: 111,
                aqi_available: true,
                status: "Moderate",
                color: "#E8C547",
                pm25: 42.1,
                pm10: 68.4,
                dominant_pollutant: "O₃",
                source: "Open-Meteo Air Quality API (Copernicus CAMS)",
                observed_at: "2026-12-01T16:00:00Z"
              },
              {
                id: "cpcb-1-ballygunge",
                name: "Ballygunge, Kolkata",
                point_type: "measured_station",
                latitude: 22.5367,
                longitude: 88.3638,
                aqi: 92,
                aqi_available: true,
                status: "Satisfactory",
                color: "#A3C853",
                pm25: 36.0,
                pm10: 92.0,
                dominant_pollutant: "PM10",
                source: "CPCB / data.gov.in",
                observed_at: "2026-12-01T16:00:00Z"
              }
            ],
            metadata: {
              is_demo: false,
              is_live: false,
              is_estimated: true,
              is_stale: false,
              data_mode: "estimated",
              data_type: "model_grid",
              freshness: "fresh",
              source: "Open-Meteo Air Quality API (Copernicus CAMS)",
              retrieved_at: "2026-12-01T16:30:00Z",
              disclaimer: "Mocked map points for accessibility regression verification."
            }
          })
        });
      });
      for (const theme of ["light", "dark"]) {
        await page.goto(`${FRONTEND_URL}/settings`, { waitUntil: "networkidle" });
        await page.locator(`#appearance-theme-${theme}`).check();
        await page.goto(`${FRONTEND_URL}/map`, { waitUntil: "networkidle" });
        await page.waitForSelector(".station-list-item");
        report.accessibility.push(await runAxe(page, `LiveMap populated stations (${theme})`));
      }
      await page.unroute("**/api/v1/aqi/map*");

      await context.close();
    }

    // =========================================================================
    // COLD-CACHE PRODUCTION PERFORMANCE MEASUREMENT (ISOLATED FRESH CONTEXT)
    // =========================================================================
    {
      const perfContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const perfPage = await perfContext.newPage();
      attachMonitors(perfPage);

      await perfPage.addInitScript(() => {
        window.__airwisePerf = { cls: 0, lcpMs: 0 };
        try {
          new PerformanceObserver(list => {
            for (const entry of list.getEntries()) {
              if (!entry.hadRecentInput) {
                window.__airwisePerf.cls += entry.value;
              }
            }
          }).observe({ type: "layout-shift", buffered: true });
          new PerformanceObserver(list => {
            const entries = list.getEntries();
            if (entries.length) {
              window.__airwisePerf.lcpMs = Math.round(entries[entries.length - 1].startTime);
            }
          }).observe({ type: "largest-contentful-paint", buffered: true });
        } catch {
          // PerformanceObserver unsupported
        }
      });

      const apiRequestsInitial = [];
      perfPage.on("request", req => {
        if (req.url().startsWith(BACKEND_URL)) {
          apiRequestsInitial.push(req.url());
        }
      });

      await perfPage.goto(FRONTEND_URL, { waitUntil: "networkidle" });
      await perfPage.waitForSelector(".aqi-number");

      const perfData = await perfPage.evaluate(() => {
        const nav = performance.getEntriesByType("navigation")[0];
        const resources = performance.getEntriesByType("resource");
        const jsResources = resources.filter(r => r.name.includes(".js"));
        const largestJs = jsResources.reduce(
          (best, r) => ((r.decodedBodySize || 0) > (best?.decodedBodySize || 0) ? r : best),
          null
        );
        return {
          domContentLoadedMs: Math.round(nav.domContentLoadedEventEnd),
          loadEventMs: Math.round(nav.loadEventEnd),
          cls: Number((window.__airwisePerf?.cls || 0).toFixed(4)),
          lcpMs: window.__airwisePerf?.lcpMs || 0,
          initialJsCount: jsResources.length,
          initialJsTransferBytes: jsResources.reduce((acc, r) => acc + (r.transferSize || 0), 0),
          initialJsDecodedBytes: jsResources.reduce((acc, r) => acc + (r.decodedBodySize || 0), 0),
          largestInitialChunkName: largestJs ? largestJs.name.split("/").pop() : null,
          largestInitialChunkBytes: largestJs ? largestJs.decodedBodySize || 0 : 0
        };
      });

      // Measure lazy-loaded route chunks for Analytics and LiveMap
      await perfPage.goto(`${FRONTEND_URL}/analytics`, { waitUntil: "networkidle" });
      const afterAnalyticsJs = await perfPage.evaluate(() =>
        performance
          .getEntriesByType("resource")
          .filter(r => r.name.includes(".js"))
          .map(r => r.name.split("/").pop())
      );
      perfData.analyticsLazyLoadedCharts = afterAnalyticsJs.some(n => n.includes("vendor-charts"));

      const switchStart = Date.now();
      await perfPage.locator(".header-location-trigger").click();
      await perfPage.getByRole("button", { name: /Mumbai/i }).click();
      await perfPage.waitForFunction(
        () => document.querySelector(".header-location-text strong")?.textContent?.includes("Mumbai")
      );
      perfData.citySwitchMs = Date.now() - switchStart;

      // Measure backend insight caching on repeated request
      const i1 = await (await fetch(`${BACKEND_URL}/api/v1/assistant/insight?city=Kolkata`)).json();
      const i2 = await (await fetch(`${BACKEND_URL}/api/v1/assistant/insight?city=Kolkata`)).json();
      perfData.insightSecondCallCached = Boolean(i2.cached);
      perfData.insightFirstCallCached = Boolean(i1.cached);
      perfData.dashboardApiCalls = apiRequestsInitial.length;

      report.performance = perfData;
      await perfContext.close();
    }

    // =========================================================================
    // JOURNEY H — ERROR RECOVERY (STOP BACKEND -> PRESERVE DATA -> RESTART -> RETRY)
    // =========================================================================
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      attachMonitors(page);

      await page.goto(FRONTEND_URL, { waitUntil: "networkidle" });
      await page.evaluate(() => {
        localStorage.setItem(
          "airwise_planner_v1",
          JSON.stringify([
            { id: "keep-1", title: "Preserved Walk", type: "walking", time: "07:00", duration: 20, completed: false }
          ])
        );
      });

      // Disconnect backend
      page._allowOfflineErrors = true;
      await stopProcess(backend.proc);

      // Trigger city switch to force live request while backend is offline
      await page.locator(".header-location-trigger").click();
      await page.getByRole("button", { name: /Delhi/i }).click();
      await page.waitForSelector(".env-status-error");

      // Confirm local user data is preserved
      const preserved = await page.evaluate(() => localStorage.getItem("airwise_planner_v1"));
      assert.match(preserved, /Preserved Walk/);

      // Reconnect backend & click Retry
      backend = startBackend({ port: backendPort, corsOrigins });
      await waitForHttp(`${BACKEND_URL}/api/v1/ready`);
      page._allowOfflineErrors = false;
      await page.locator(".env-retry-button").first().click();
      await page.waitForFunction(() => !document.querySelector(".env-status-error"));

      report.journeys.H_error_recovery = "PASS";
      await context.close();
    }

    report.backendLogs = backend.logs;
    console.log(JSON.stringify(report, null, 2));

    // Enforce zero horizontal overflow, zero axe violations, zero console errors, zero CSP violations
    const overflowFails = report.responsive.filter(
      r => r.docW > r.winW || r.bodyW > r.winW || r.overflowing.length > 0
    );
    assert.equal(overflowFails.length, 0, `Responsive overflow: ${JSON.stringify(overflowFails)}`);
    const a11yFails = report.accessibility.filter(r => r.violations.length > 0);
    assert.equal(a11yFails.length, 0, `Axe violations: ${JSON.stringify(a11yFails)}`);
    assert.equal(report.consoleErrors.length, 0, `Console errors: ${JSON.stringify(report.consoleErrors)}`);
    assert.equal(report.cspViolations.length, 0, `CSP violations: ${JSON.stringify(report.cspViolations)}`);
  } finally {
    if (browser) await browser.close();
    await stopProcess(previewProc);
    await stopProcess(backend.proc);
    if (tmpDistDir) {
      fs.rmSync(tmpDistDir, { recursive: true, force: true });
    }
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
