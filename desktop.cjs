const path = require("node:path");
const { app, BrowserWindow, clipboard, dialog, ipcMain, shell } = require("electron");
const { existsSync } = require("node:fs");

let server;
let window;

app.whenReady().then(async () => {
  const build = path.join(__dirname, "dist", "server.cjs");
  if (!existsSync(build)) throw new Error("Chạy npm run build trước để tạo bản desktop.");
  const { startServer } = require(build);
  const host = "127.0.0.1";
  const port = Number(process.env.THONNY_DESKTOP_PORT || 3210);
  server = await startServer({ production: true, port, host });
  const origin = `http://${host}:${server.address().port}`;

  window = new BrowserWindow({
    width: 1366,
    height: 768,
    minWidth: 640,
    minHeight: 400,
    show: false,
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      preload: path.join(__dirname, "desktopPreload.cjs"),
    },
  });
  window.removeMenu();
  ipcMain.handle("thonny:copy-code", (event, code) => {
    const frame = event.senderFrame;
    if (event.sender !== window.webContents || !frame || frame.parent || new URL(frame.url).origin !== origin
      || typeof code !== "string" || !code || code.length > 100_000) {
      throw new Error("Invalid clipboard request");
    }
    clipboard.writeText(code);
  });
  window.webContents.on("will-navigate", (event, url) => {
    if (new URL(url).origin !== origin) event.preventDefault();
  });
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (new URL(url).protocol === "https:") void shell.openExternal(url);
    return { action: "deny" };
  });
  window.once("ready-to-show", () => window.show());
  await window.loadURL(origin);
}).catch(error => {
  dialog.showErrorBox("Thonny IDE", String(error.message));
  app.quit();
});

app.on("window-all-closed", () => app.quit());
app.on("before-quit", () => server?.close());
