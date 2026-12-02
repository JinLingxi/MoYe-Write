import { cp, mkdir, readFile, writeFile } from "node:fs/promises";

const from = new URL("../dist/", import.meta.url);
const to = new URL("../out/", import.meta.url);
await mkdir(to, { recursive: true });
await cp(new URL("../LICENSE", import.meta.url), new URL("LICENSE", to));
await cp(new URL("assets/", from), new URL("assets/", to), { recursive: true });
const index = await readFile(new URL("index.html", from), "utf8");
await writeFile(new URL("index.html", to), index.replace("<html ", "<html data-local-only "));
