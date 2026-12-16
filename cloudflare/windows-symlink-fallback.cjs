// Windows without Developer Mode can't create symlinks, which the OpenNext build uses for traced
// node_modules. Preload this (NODE_OPTIONS=--require ./cloudflare/windows-symlink-fallback.cjs) to
// copy the target instead. Not needed on macOS / Linux / CI.
const fs = require("node:fs");
const path = require("node:path");
const orig = fs.symlinkSync;
fs.symlinkSync = function (target, p, type) {
  try {
    return orig.call(fs, target, p, type);
  } catch (e) {
    if (e.code !== "EPERM") throw e;
    const src = path.resolve(path.dirname(String(p)), String(target));
    fs.cpSync(fs.existsSync(String(target)) ? String(target) : src, p, { recursive: true, dereference: true });
  }
};
