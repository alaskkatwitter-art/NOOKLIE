import { rolldown } from "rolldown";
import { readFileSync as read, writeFileSync } from "node:fs";
const bundle = await rolldown({ input: "client.js", platform: "browser" });
const { output } = await bundle.generate({ format: "iife", minify: true });
writeFileSync(
  "dist.mjs",
  "const APP=" +
    JSON.stringify(output[0].code) +
    ",PAGE=" +
    JSON.stringify(read("index.html", "utf8")) +
    ";\n" +
    read("worker.mjs", "utf8"),
);
