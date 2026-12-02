import http from "node:http";
import { DatabaseSync } from "node:sqlite";
import { readFile } from "node:fs/promises";
import { readAssets } from "./assets.mjs";
import { webEditor } from "../worker/server.mjs";

const db = new DatabaseSync(":memory:");
db.exec(await readFile("drizzle/0000_moye_workspace.sql", "utf8"));
const DB = { prepare: (sql) => ({ bind: (...args) => ({ first: async () => db.prepare(sql).get(...args) }) }) };
const app = webEditor(await readAssets("dist"));
const index = process.argv.indexOf("--port");
const port = Number(index >= 0 ? process.argv[index + 1] : process.env.PORT) || 4173;
http.createServer(async (req, res) => {
  try {
    const url = "http://" + req.headers.host + req.url;
    const headers = new Headers(req.headers);
    headers.set("oai-authenticated-user-id", "local-preview-owner");
    const request = new Request(url, { method: req.method, headers,
      body: ["GET", "HEAD"].includes(req.method) ? undefined : req, duplex: "half" });
    const response = await app.fetch(request, { DB });
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    res.writeHead(500).end();
  }
}).listen(port, "0.0.0.0");
