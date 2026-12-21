const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const tomlPath = path.join(root, "gui", "plugin.toml");
const toml = fs.readFileSync(tomlPath, "utf8");
const version = (toml.match(/^version\s*=\s*"([^"]+)"/m) || [])[1];
const id = (toml.match(/^id\s*=\s*"([^"]+)"/m) || [])[1];
if (!id) throw new Error("gui/plugin.toml: missing id");
if (id !== "peak-hours") throw new Error(`unexpected plugin id: ${id}`);
if (version !== pkg.version) throw new Error(`version mismatch: package.json ${pkg.version} != plugin.toml ${version}`);
const guiExport = pkg.exports && pkg.exports["./gui-experimental"];
if (guiExport !== "./gui/plugin.toml") throw new Error("exports['./gui-experimental'] must point to ./gui/plugin.toml");
if (!fs.existsSync(path.join(root, guiExport))) throw new Error("gui/plugin.toml missing");
if (!Array.isArray(pkg.files) || !pkg.files.includes("gui")) throw new Error("package.json files must include gui");
for (const f of fs.readdirSync(path.join(root, "gui"))) {
    if (!f.endsWith(".js")) continue;
    execFileSync(process.execPath, ["--check", path.join(root, "gui", f)], { stdio: "inherit" });
}
const locales = fs.readdirSync(path.join(root, "gui", "locales")).filter((f) => f.endsWith(".json"));
const en = JSON.parse(fs.readFileSync(path.join(root, "gui", "locales", "en.json"), "utf8"));
for (const file of locales) {
    const data = JSON.parse(fs.readFileSync(path.join(root, "gui", "locales", file), "utf8"));
    for (const key of Object.keys(en)) {
        if (typeof data[key] !== "string" || !data[key].trim()) throw new Error(`locales/${file}: missing ${key}`);
    }
}
console.log(`ok: ${pkg.name}@${pkg.version} id=${id} locales=${locales.length}`);
