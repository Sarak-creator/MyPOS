try { require("../fix-fat32.js"); } catch (_) {}

const { app, BrowserWindow, ipcMain, dialog } = require("electron");
const path = require("path");
const http = require("http");
const { spawn } = require("child_process");
const fs = require("fs");

let mainWindow = null;
let nextServerProcess = null;
const isDev = process.env.NODE_ENV === "development" || !app.isPackaged;
const PORT = Number(process.env.PORT) || 3000;
const serverLogs = [];

function recordServerLog(prefix, chunk) {
  const text = chunk.toString().trim();
  if (!text) return;
  for (const line of text.split(/\r?\n/)) {
    const entry = `${prefix} ${line}`;
    serverLogs.push(entry);
    if (serverLogs.length > 60) serverLogs.shift();
  }
}

function getAppDir() {
  if (app.isPackaged) {
    const unpacked = path.join(process.resourcesPath || "", "app");
    if (fs.existsSync(unpacked)) return unpacked;
  }
  return path.join(__dirname, "..");
}

function getLoadingSplashHtml() {
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #f8fafc;
      background:
        radial-gradient(at 15% 20%, rgba(20, 184, 166, 0.35), transparent 55%),
        radial-gradient(at 85% 80%, rgba(99, 102, 241, 0.35), transparent 55%),
        #0b1120;
    }
    .card {
      padding: 36px 44px;
      border-radius: 24px;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.18);
      backdrop-filter: blur(20px);
      text-align: center;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.35);
    }
    .logo {
      width: 56px;
      height: 56px;
      margin: 0 auto 16px;
      border-radius: 16px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 900;
      font-size: 22px;
      background: linear-gradient(135deg, #14b8a6, #047857);
      box-shadow: 0 10px 24px rgba(20, 184, 166, 0.35);
    }
    h1 { font-size: 18px; font-weight: 800; margin-bottom: 6px; }
    p { font-size: 12px; color: #cbd5e1; }
    .spinner {
      width: 24px;
      height: 24px;
      margin: 18px auto 0;
      border: 3px solid rgba(255, 255, 255, 0.2);
      border-top-color: #2dd4bf;
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
    }
    @keyframes spin { to { transform: rotate(360deg); } }
  </style>
</head>
<body>
  <div class="card">
    <div class="logo">អា</div>
    <h1>អាណាចក្រPOS</h1>
    <p>Starting local POS server...</p>
    <div class="spinner"></div>
  </div>
</body>
</html>`;
}

function getErrorSplashHtml(errorMessage) {
  const safeErr = String(errorMessage || "Unknown startup error")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  const safeLogs = serverLogs
    .slice(-16)
    .join("\n")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #f8fafc;
      background: #0f172a;
    }
    .card {
      width: 100%;
      max-width: 680px;
      padding: 28px;
      border-radius: 18px;
      background: rgba(30, 41, 59, 0.9);
      border: 1px solid rgba(248, 113, 113, 0.35);
    }
    h1 { font-size: 18px; color: #fca5a5; margin-bottom: 8px; }
    p { font-size: 13px; color: #cbd5e1; margin-bottom: 14px; }
    pre {
      background: #020617;
      color: #94a3b8;
      padding: 12px;
      border-radius: 10px;
      font-size: 11px;
      max-height: 220px;
      overflow: auto;
      white-space: pre-wrap;
      margin-bottom: 16px;
    }
    button {
      background: #0f766e;
      color: #fff;
      border: 0;
      border-radius: 10px;
      padding: 10px 18px;
      font-weight: 700;
      cursor: pointer;
    }
  </style>
</head>
<body>
  <div class="card">
    <h1>Failed to start AnachakPOS server</h1>
    <p>${safeErr}</p>
    ${safeLogs ? `<pre>${safeLogs}</pre>` : ""}
    <button onclick="location.reload()">Retry</button>
  </div>
</body>
</html>`;
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. Load .env from the correct location (packaged or dev)
// ─────────────────────────────────────────────────────────────────────────────
function loadEnvFile() {
  // In packaged app, __dirname = <install>/resources/app/electron/
  // .env is at <install>/resources/app/.env
  const envPaths = [
    path.join(__dirname, "..", ".env"),                     // packaged: resources/app/.env
    path.join(process.resourcesPath || "", "app", ".env"), // alt packaged path
    path.join(process.cwd(), ".env"),                      // dev fallback
  ];

  for (const envPath of envPaths) {
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, "utf-8");
      for (const line of content.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const eqIdx = trimmed.indexOf("=");
        if (eqIdx < 0) continue;
        const key = trimmed.slice(0, eqIdx).trim();
        let val = trimmed.slice(eqIdx + 1).trim();
        // Strip surrounding quotes
        if ((val.startsWith('"') && val.endsWith('"')) ||
            (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }
        if (!process.env[key]) {
          process.env[key] = val;
        }
      }
      console.log("[Electron] Loaded .env from:", envPath);
      return envPath;
    }
  }
  console.warn("[Electron] WARNING: No .env file found!");
  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Collect all env vars to pass to child Next.js process
// ─────────────────────────────────────────────────────────────────────────────
function buildEnvForServer(envFilePath) {
  const env = { ...process.env };

  // If .env file found, also read it and overlay into env object
  if (envFilePath && fs.existsSync(envFilePath)) {
    const content = fs.readFileSync(envFilePath, "utf-8");
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx < 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) ||
          (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      env[key] = val;
    }
  }

  env.PORT = String(PORT);
  env.NODE_ENV = "production";
  env.ELECTRON_RUN_AS_NODE = "1";
  return env;
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Start Next.js production server as a child process
// ─────────────────────────────────────────────────────────────────────────────
function startProductionServer(envFilePath) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const done = (err) => {
      if (settled) return;
      settled = true;
      if (err) reject(err);
      else resolve();
    };

    const probeUrl = `http://127.0.0.1:${PORT}/login`;

    // First check if a server is already running on PORT
    const checkReq = http.get(probeUrl, (res) => {
      res.resume();
      console.log("[Electron] Server already running on port", PORT);
      done();
    });

    checkReq.setTimeout(1000, () => {
      checkReq.destroy(new Error("timeout"));
    });

    checkReq.on("error", () => {
      // Server not running — spawn it in Node mode
      const appDir = getAppDir();
      const env = buildEnvForServer(envFilePath);

      const nextScript = path.join(appDir, "node_modules", "next", "dist", "bin", "next");
      if (!fs.existsSync(nextScript)) {
        const msg = `Next.js CLI not found at: ${nextScript}`;
        console.error("[Electron]", msg);
        recordServerLog("[ERR]", msg);
        done(new Error(msg));
        return;
      }

      const nextDir = path.join(appDir, ".next");
      if (!fs.existsSync(nextDir)) {
        const msg = `Next.js build folder (.next) not found at: ${nextDir}`;
        console.error("[Electron]", msg);
        recordServerLog("[ERR]", msg);
        done(new Error(msg));
        return;
      }

      console.log("[Electron] Spawning Next.js server from:", appDir);
      nextServerProcess = spawn(
        process.execPath,
        [nextScript, "start", "-H", "127.0.0.1", "-p", String(PORT)],
        {
          cwd: appDir,
          env,
          stdio: ["ignore", "pipe", "pipe"],
          windowsHide: true,
        }
      );

      nextServerProcess.stdout.on("data", (data) => {
        const msg = data.toString();
        console.log("[NextServer]", msg.trim());
        recordServerLog("[OUT]", msg);
      });

      nextServerProcess.stderr.on("data", (data) => {
        const msg = data.toString();
        console.error("[NextServer ERR]", msg.trim());
        recordServerLog("[ERR]", msg);
      });

      nextServerProcess.on("error", (err) => {
        console.error("[Electron] Failed to spawn Next.js:", err);
        recordServerLog("[SPAWN]", err.message);
        clearInterval(poll);
        done(err);
      });

      nextServerProcess.on("close", (code) => {
        console.warn("[Electron] Next.js server exited with code:", code);
        recordServerLog("[EXIT]", `Exited with code ${code}`);
        if (!settled) {
          clearInterval(poll);
          done(new Error(`Next.js server exited early with code ${code}`));
        }
      });

      // Poll until the HTTP server actually serves responses (max 45s)
      let attempts = 0;
      const maxAttempts = 90;
      const poll = setInterval(() => {
        attempts++;
        const req = http.get(probeUrl, (res) => {
          res.resume();
          clearInterval(poll);
          console.log("[Electron] Server ready on port", PORT, "status:", res.statusCode);
          done();
        });
        req.on("error", () => {});
        req.setTimeout(500, () => req.destroy());
        if (attempts >= maxAttempts) {
          clearInterval(poll);
          done(new Error(`Timed out waiting for local server on port ${PORT}`));
        }
      }, 500);
    });
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. Create BrowserWindow
// ─────────────────────────────────────────────────────────────────────────────
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 768,
    minWidth: 1024,
    minHeight: 640,
    title: "អាណាចក្រPOS - Enterprise POS & ERP System",
    icon: path.join(__dirname, process.platform === "win32" ? "icon.ico" : "icon.png"),
    backgroundColor: "#0f172a",
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
      webSecurity: true,
    },
  });

  const startUrl = `http://127.0.0.1:${PORT}/login`;

  mainWindow.once("ready-to-show", () => {
    mainWindow.show();
    mainWindow.focus();
  });

  mainWindow.webContents.on("did-fail-load", (_event, errorCode, errorDescription, validatedURL) => {
    if (validatedURL && validatedURL.startsWith("data:")) return;
    console.error("[Electron] Page failed to load:", errorCode, errorDescription, validatedURL);
    if (mainWindow && !mainWindow.isDestroyed()) {
      const html = getErrorSplashHtml(`Failed to load ${validatedURL} (${errorDescription})`);
      mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    }
  });

  if (isDev) {
    mainWindow.loadURL(startUrl);
  } else {
    // Show splash screen immediately so the window is never blank while Next.js boots
    mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(getLoadingSplashHtml())}`);

    const envFilePath = loadEnvFile();
    startProductionServer(envFilePath)
      .then(() => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.loadURL(startUrl);
        }
      })
      .catch((err) => {
        console.error("Server failed to start:", err);
        if (mainWindow && !mainWindow.isDestroyed()) {
          const html = getErrorSplashHtml(err?.message || String(err));
          mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
        }
      });
  }

  // F11 Fullscreen toggle
  mainWindow.webContents.on("before-input-event", (event, input) => {
    if (input.key === "F11" && input.type === "keyDown") {
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
      event.preventDefault();
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. IPC Handlers (Printing, Window Controls)
// ─────────────────────────────────────────────────────────────────────────────

ipcMain.handle("print-silent", async (event, options = {}) => {
  if (!mainWindow) return { success: false, error: "Main window not found" };
  return new Promise((resolve) => {
    mainWindow.webContents.print(
      {
        silent: options.silent ?? true,
        printBackground: true,
        deviceName: options.deviceName || "",
        pageSize: options.pageSize || { width: 80000, height: 297000 },
        margins: { marginType: "none" },
      },
      (success, failureReason) => {
        if (!success) {
          console.error("Print failed:", failureReason);
          resolve({ success: false, error: failureReason });
        } else {
          resolve({ success: true });
        }
      }
    );
  });
});

ipcMain.handle("get-printers", async () => {
  if (!mainWindow) return [];
  return mainWindow.webContents.getPrintersAsync();
});

ipcMain.handle("toggle-fullscreen", () => {
  if (mainWindow) {
    const isFull = mainWindow.isFullScreen();
    mainWindow.setFullScreen(!isFull);
    return !isFull;
  }
  return false;
});

ipcMain.handle("window-minimize", () => { if (mainWindow) mainWindow.minimize(); });
ipcMain.handle("window-maximize", () => {
  if (mainWindow) {
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  }
});
ipcMain.handle("window-close", () => { if (mainWindow) mainWindow.close(); });
ipcMain.handle("get-app-version", () => app.getVersion());

// ─────────────────────────────────────────────────────────────────────────────
// 6. App Lifecycle
// ─────────────────────────────────────────────────────────────────────────────
app.whenReady().then(() => {
  // Pre-load .env in dev mode too
  if (!isDev) loadEnvFile();
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  // Kill Next.js server when app closes
  if (nextServerProcess) {
    nextServerProcess.kill();
    nextServerProcess = null;
  }
  if (process.platform !== "darwin") {
    app.quit();
  }
});
