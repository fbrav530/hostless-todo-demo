#!/usr/bin/env node
/**
 * xtshtm 启动器（简化版）
 *
 * 只做三件事：下载二进制 -> 按参数启动 -> 崩溃自动重启。
 *
 * 用法：node server.js
 *   端口取环境变量 PORT（Hostless 会提供），默认 3000。
 *   token 可用环境变量 XTS_TOKEN 覆盖。
 *
 * 启动参数：-l ws://0.0.0.0:${PORT}/ggjj -token <token> -html
 * 日志直接打到控制台（Hostless 日志里能看到）；二进制输出也在同一份日志里。
 *
 * 注意：Hostless 的 /app 是只读的（写文件会报 EROFS），二进制不能放应用目录，
 * 所以默认下载到系统临时目录（os.tmpdir()，一般是 /tmp）。
 * 如需换位置，设环境变量 XTS_BIN_PATH。
 */
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const https = require("https");
const { spawn, execFile } = require("child_process");

// ---- 参数（改这里，或用环境变量覆盖） ----
const PORT = process.env.PORT || 3000;
const TOKEN = process.env.XTS_TOKEN || "sliao530";
const BIN_URL = "https://github.com/fbrav530/one-myweb64/raw/refs/heads/main/app/xtshtm";
// /app 只读，默认放系统临时目录；XTS_BIN_PATH 可覆盖
const BIN = process.env.XTS_BIN_PATH || path.join(os.tmpdir(), "xtshtm-bin", "xtshtm");
const ARGS = ["-l", `ws://0.0.0.0:${PORT}/ggjj`, "-token", TOKEN, "-html"];

function log(msg) {
  console.log(`[${new Date().toISOString()}] ${msg}`);
}

// 下载：内置 https（跟随重定向），失败改用 curl
function download(url, dest, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 5) return reject(new Error("重定向次数过多"));
    const req = https.get(url, { headers: { "User-Agent": "Mozilla/5.0" }, timeout: 30000 }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume();
        return download(new URL(res.headers.location, url).toString(), dest, redirects + 1).then(resolve, reject);
      }
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error(`HTTP ${res.statusCode}`));
      }
      let out;
      try {
        out = fs.createWriteStream(dest);
      } catch (e) { return reject(e); }
      // 先挂错误处理再接管道，写盘失败（如只读目录）能干净地报出来，不会崩进程
      out.on("error", (e) => { try { res.destroy(); } catch (_) {} reject(e); });
      res.on("error", reject);
      out.on("finish", () => resolve());
      res.pipe(out);
    });
    req.on("timeout", function () { this.destroy(new Error("下载超时")); });
    req.on("error", reject);
  });
}

function downloadCurl(url, dest) {
  return new Promise((resolve, reject) => {
    execFile("curl", ["-fsSL", "--max-time", "180", "-o", dest, url], (err) => {
      err ? reject(new Error(`curl 下载失败: ${err.message}`)) : resolve();
    });
  });
}

function isElf(file) {
  try {
    const b = Buffer.alloc(4);
    const fd = fs.openSync(file, "r");
    fs.readSync(fd, b, 0, 4, 0);
    fs.closeSync(fd);
    return b[0] === 0x7f && b[1] === 0x45 && b[2] === 0x4c && b[3] === 0x46;
  } catch (_) { return false; }
}

// 自检：跑一下 --help，确认二进制能执行（临时目录禁执行时会报 EACCES）
function verifyBinary() {
  return new Promise((resolve, reject) => {
    execFile(BIN, ["--help"], { timeout: 10000 }, (err) => {
      if (!err) return resolve();
      if (typeof err.code === "string") {
        if (err.code === "ETIMEDOUT") return reject(new Error("二进制自检超时"));
        return reject(new Error(`二进制无法执行（${err.code}），目录可能禁执行；请设 XTS_BIN_PATH 到可写且可执行的目录`));
      }
      resolve(); // 退出了非零码，但能跑起来就算通过
    });
  });
}

async function ensureBinary() {
  if (fs.existsSync(BIN) && isElf(BIN)) {
    log(`二进制已存在：${BIN}`);
    await verifyBinary();
    return;
  }
  try {
    fs.mkdirSync(path.dirname(BIN), { recursive: true });
  } catch (e) {
    throw new Error(`无法创建目录 ${path.dirname(BIN)}（${e.code || e.message}），请设 XTS_BIN_PATH 到可写目录`);
  }
  const tmp = BIN + ".tmp";
  log(`正在下载：${BIN_URL}`);
  log(`保存到：${BIN}`);
  try {
    await download(BIN_URL, tmp);
  } catch (e) {
    log(`内置下载失败（${e.message}），改用 curl`);
    await downloadCurl(BIN_URL, tmp);
  }
  if (!isElf(tmp)) {
    fs.rmSync(tmp, { force: true });
    throw new Error("下载到的文件不是 ELF 二进制，请检查下载地址");
  }
  fs.renameSync(tmp, BIN);
  fs.chmodSync(BIN, 0o755);
  log(`下载完成：${BIN}`);
  await verifyBinary();
}

// 启动 + 崩溃 3 秒后自动重启；连续 5 次几秒内就退出则不再重启（防死循环刷日志）
let child = null;
let stopping = false;
let quickFails = 0;
let startAt = 0;

function start() {
  const shown = ARGS.map((a) => (a === TOKEN ? "****" : a)).join(" ");
  log(`启动：${BIN} ${shown}`);
  startAt = Date.now();
  child = spawn(BIN, ARGS, { stdio: ["ignore", "inherit", "inherit"] });
  child.on("error", (e) => log(`启动失败：${e.message}`));
  child.on("exit", (code, signal) => {
    const up = (Date.now() - startAt) / 1000;
    log(`xtshtm 退出（code=${code} signal=${signal}，本次运行 ${up.toFixed(1)}s）`);
    child = null;
    if (stopping) { process.exit(0); return; }
    if (up < 5) {
      quickFails++;
      if (quickFails >= 5) {
        console.error("xtshtm 连续 5 次启动后几秒内就退出，不再重启。请检查参数/端口/日志。");
        process.exit(1);
      }
    } else quickFails = 0;
    log("3 秒后自动重启");
    setTimeout(() => { if (!stopping) start(); }, 3000);
  });
}

function shutdown(sig) {
  if (stopping) return;
  stopping = true;
  log(`收到 ${sig}，停止中...`);
  if (child) {
    child.kill("SIGTERM");
    setTimeout(() => { try { child.kill("SIGKILL"); } catch (_) {} }, 5000);
  } else process.exit(0);
}

(async () => {
  try {
    await ensureBinary();
  } catch (e) {
    console.error(`二进制准备失败：${e.message}`);
    process.exit(1);
  }
  start();
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
})();
