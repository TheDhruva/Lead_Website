/**
 * Re-encodes showcase videos for web delivery and extracts poster frames.
 *
 * Desktop outputs:
 *   public/videos/showcase-{n}.mp4
 *   public/videos/showcase-{n}-hevc.mp4
 *   public/videos/showcase-{n}.webm
 *
 * Mobile outputs (~720p portrait / 960px landscape, higher CRF):
 *   public/videos/showcase-{n}-mobile.mp4
 *   public/videos/showcase-{n}-mobile-hevc.mp4
 *   public/videos/showcase-{n}-mobile.webm
 *
 * Muted showcase delivery: all outputs keep audio (AAC 96k / Opus 64k) and cap at 30fps.
 * Desktop/mobile sources prefer the lossless backup originals when present
 * to avoid generational loss.
 *
 * Usage:
 *   node scripts/optimize-videos.mjs           — desktop + mobile
 *   node scripts/optimize-videos.mjs --mobile  — mobile variants only
 *   node scripts/optimize-videos.mjs --only 3  — only showcase-3 (+mobile)
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const videosDir = path.join(root, "public", "videos");
const postersDir = path.join(root, "public", "images", "videos");
const backupDir = path.join(root, "assets", "videos", "originals");
const mobileOnly = process.argv.includes("--mobile");
const onlyArg = process.argv.indexOf("--only");
const onlyId =
  onlyArg !== -1 ? Number.parseInt(process.argv[onlyArg + 1] ?? "", 10) : NaN;

/** @type {{ id: number; aspect: "portrait" | "landscape" }[]} */
const items = [
  { id: 1, aspect: "landscape" },
  { id: 2, aspect: "landscape" },
  { id: 3, aspect: "landscape" },
  { id: 4, aspect: "landscape" },
  { id: 5, aspect: "landscape" },
  { id: 6, aspect: "portrait" },
  { id: 7, aspect: "landscape" },
  { id: 8, aspect: "portrait" },
  { id: 9, aspect: "landscape" },
  { id: 10, aspect: "landscape" },
  { id: 11, aspect: "portrait" },
];

function run(command) {
  execSync(command, { stdio: "inherit", cwd: root });
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function backupOriginal(srcPath, name) {
  if (!fs.existsSync(srcPath)) return;
  ensureDir(backupDir);
  const dest = path.join(backupDir, name);
  if (!fs.existsSync(dest)) {
    fs.copyFileSync(srcPath, dest);
    console.log(`  backed up → ${path.relative(root, dest)}`);
  }
}

function desktopScale(aspect) {
  const base =
    aspect === "portrait"
      ? "scale='min(720,iw)':-2:flags=lanczos"
      : "scale='min(1280,iw)':-2:flags=lanczos";
  return `${base},fps=30`;
}

function mobileScale(aspect) {
  const base =
    aspect === "portrait"
      ? "scale='min(480,iw)':-2:flags=lanczos"
      : "scale='min(960,iw)':-2:flags=lanczos";
  return `${base},fps=30`;
}

function preferBackup(id) {
  for (const ext of ["mp4", "mov", "mkv", "webm"]) {
    const backup = path.join(backupDir, `showcase-${id}.${ext}`);
    if (fs.existsSync(backup)) return backup;
  }
  return null;
}

function encodeVariants(
  input,
  aspect,
  { prefix, scale, h264Crf, hevcCrf, webmCrf },
) {
  const h264Out = path.join(videosDir, `${prefix}-norm.mp4`);
  const h264Tmp = path.join(videosDir, `${prefix}-norm.tmp.mp4`);
  const hevcOut = path.join(videosDir, `${prefix}-hevc-norm.mp4`);
  const hevcTmp = path.join(videosDir, `${prefix}-hevc-norm.tmp.mp4`);
  const webmOut = path.join(videosDir, `${prefix}-norm.webm`);
  const webmTmp = path.join(videosDir, `${prefix}-norm.tmp.webm`);
  const audioNorm = '-af "loudnorm=I=-16:TP=-1.5:LRA=11"';

  console.log("  H.264 (with audio)…");
  run(
    [
      `ffmpeg -y -i "${input}"`,
      `-vf "${scale}"`,
      audioNorm,
      `-c:v libx264 -preset slow -crf ${h264Crf}`,
      "-c:a aac -b:a 96k -ar 48000",
      "-movflags +faststart",
      `"${h264Tmp}"`,
    ].join(" "),
  );

  console.log("  HEVC (with audio)…");
  run(
    [
      `ffmpeg -y -i "${input}"`,
      `-vf "${scale}"`,
      audioNorm,
      `-c:v libx265 -preset medium -crf ${hevcCrf} -tag:v hvc1`,
      "-c:a aac -b:a 96k -ar 48000",
      "-movflags +faststart",
      `"${hevcTmp}"`,
    ].join(" "),
  );

  console.log("  WebM (VP9, with audio)…");
  run(
    [
      `ffmpeg -y -i "${input}"`,
      `-vf "${scale}"`,
      audioNorm,
      `-c:v libvpx-vp9 -crf ${webmCrf} -b:v 0 -row-mt 1`,
      "-c:a libopus -b:a 64k",
      `"${webmTmp}"`,
    ].join(" "),
  );

  fs.renameSync(h264Tmp, h264Out);
  fs.renameSync(hevcTmp, hevcOut);
  fs.renameSync(webmTmp, webmOut);

  return [h264Out, hevcOut, webmOut];
}

function optimizeDesktopItem({ id, aspect }) {
  const input = preferBackup(id) ?? path.join(videosDir, `showcase-${id}.mp4`);
  if (!fs.existsSync(input)) {
    console.warn(`⚠ Skipping showcase-${id}: ${input} not found`);
    return;
  }

  console.log(`\n▶ showcase-${id} desktop (${aspect})`);
  backupOriginal(input, `showcase-${id}.mp4`);

  const posterOut = path.join(postersDir, `showcase-${id}-poster.webp`);
  const posterTmpPng = path.join(postersDir, `showcase-${id}-poster.tmp.png`);
  const scale = desktopScale(aspect);

  console.log("  poster frame…");
  run(
    `ffmpeg -y -ss 00:00:01 -i "${input}" -frames:v 1 -vf "${scale}" "${posterTmpPng}"`,
  );
  run(`cwebp -q 80 "${posterTmpPng}" -o "${posterOut}"`);
  fs.unlinkSync(posterTmpPng);

  const files = encodeVariants(input, aspect, {
    prefix: `showcase-${id}`,
    scale,
    h264Crf: 30,
    hevcCrf: 32,
    webmCrf: 40,
  });

  files.concat(posterOut).forEach((file) => {
    const kb = (fs.statSync(file).size / 1024).toFixed(0);
    console.log(`    ${path.basename(file)} — ${kb} KB`);
  });
}

function optimizeMobileItem({ id, aspect }) {
  const source = preferBackup(id) ?? path.join(videosDir, `showcase-${id}.mp4`);

  if (!fs.existsSync(source)) {
    console.warn(`⚠ Skipping mobile showcase-${id}: source not found`);
    return;
  }

  console.log(`\n▶ showcase-${id} mobile (${aspect})`);

  const files = encodeVariants(source, aspect, {
    prefix: `showcase-${id}-mobile`,
    scale: mobileScale(aspect),
    h264Crf: 33,
    hevcCrf: 35,
    webmCrf: 43,
  });

  files.forEach((file) => {
    const kb = (fs.statSync(file).size / 1024).toFixed(0);
    console.log(`    ${path.basename(file)} — ${kb} KB`);
  });
}

function main() {
  try {
    execSync("ffmpeg -version", { stdio: "ignore" });
  } catch {
    console.error("ffmpeg is required. Install it and re-run.");
    process.exit(1);
  }

  ensureDir(postersDir);
  console.log(
    mobileOnly
      ? "Encoding mobile showcase videos…"
      : "Optimizing showcase videos…",
  );

  const queue = Number.isFinite(onlyId)
    ? items.filter((item) => item.id === onlyId)
    : items;
  if (Number.isFinite(onlyId) && queue.length === 0) {
    console.error(`No showcase item with id ${onlyId}.`);
    process.exit(1);
  }

  for (const item of queue) {
    if (!mobileOnly) {
      optimizeDesktopItem(item);
    }
    optimizeMobileItem(item);
  }

  console.log("\n✓ Done.");
}

main();
