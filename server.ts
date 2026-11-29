import express from "express";
import path from "path";
import type { Server } from "node:http";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";
import { AssistantError, runAssistant } from "./assistant";

dotenv.config({ path: [".env.local", ".env"], quiet: true });

export async function startServer({
  production = process.env.NODE_ENV === "production",
  port = Number(process.env.PORT || 3000),
  host = process.env.HOST || "127.0.0.1",
} = {}): Promise<Server> {
  const app = express();

  if (host === "127.0.0.1" || host === "localhost") {
    app.use((req, res, next) => {
      if (req.hostname === "localhost" || req.hostname === "127.0.0.1") next();
      else res.sendStatus(403);
    });
  }

  app.post("/api/assistant", express.json({ limit: "17mb" }), async (req, res) => {
    const disconnected = new AbortController();
    const cancel = () => disconnected.abort();
    res.once("close", cancel);
    try {
      const signal = AbortSignal.any([disconnected.signal, AbortSignal.timeout(125_000)]);
      const result = await runAssistant(req.body, signal);
      if (!disconnected.signal.aborted) res.json({ success: true, ...result });
    } catch (error) {
      if (disconnected.signal.aborted) return;
      if (error instanceof AssistantError) {
        res.status(error.status).json({ success: false, text: error.message });
      } else {
        res.status(503).json({ success: false, text: "Kết nối AI hết thời gian hoặc gián đoạn. Thử gửi lại." });
      }
    } finally {
      res.off("close", cancel);
    }
  });

  const jsonError: express.ErrorRequestHandler = (error, req, res, next) => {
    if (req.path !== "/api/assistant") return next(error);
    if (error.type === "entity.too.large") {
      res.status(413).json({ success: false, text: "Ảnh hoặc đề bài quá lớn." });
    } else {
      res.status(400).json({ success: false, text: "Dữ liệu gửi cho AI không hợp lệ." });
    }
  };
  app.use(jsonError);

  if (!production) {
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: "spa" });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use("/assets", express.static(path.join(distPath, "assets")));
    app.get("*", (_req, res) => res.sendFile(path.join(distPath, "index.html")));
  }

  return new Promise((resolve, reject) => {
    const server = app.listen(port, host);
    server.once("error", reject);
    server.once("listening", () => {
      const address = server.address();
      console.log(`IDE running at http://${host}:${typeof address === "object" ? address?.port : port}`);
      resolve(server);
    });
  });
}

if (!process.versions.electron) {
  startServer().catch(error => {
    console.error("Could not start the IDE:", error.message);
    process.exit(1);
  });
}
