// Copies FAKE fixtures into public/data (development only).
import { cpSync, mkdirSync, writeFileSync } from "node:fs";
mkdirSync("public/data", { recursive: true });
cpSync("fixtures/data", "public/data", { recursive: true });
writeFileSync("public/data/FAKE_FIXTURES.txt", "These files are FAKE fixtures. The real pipeline replaces them.\n");
console.log("Copied FAKE fixtures to public/data");
