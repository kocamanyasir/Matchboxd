import QRCode from "qrcode";
import { ComparisonResult, MatchedMovie } from "./types";
import { getMatchTier } from "./match-tier";
import { Language, SHARE_TRANSLATIONS } from "./i18n";

export interface ShareCardCanvasInput {
  result: ComparisonResult;
  topAgreedMovies: MatchedMovie[];
  topAgreedRating: number;
  isTopAgreedTied: boolean;
  favoritesCount: number;
  hotTakesCount: number;
  language?: Language;
  shareUrl?: string;
}

const DEFAULT_AVATAR = "/empty-avatar.webp";

function upgradeAvatarUrl(url: string): string {
  if (url.includes("ltrbxd.com/resized/avatar/")) {
    return url.replace(/-\d+-\d+-\d+-\d+-crop\./, "-0-1000-0-1000-crop.");
  }
  return url;
}

function getCORSFriendlyUrl(url?: string): string {
  if (!url) return DEFAULT_AVATAR;
  if (url.startsWith("/") || url.startsWith("data:")) return url;
  const upgraded = upgradeAvatarUrl(url);
  if (upgraded.startsWith("http://") || upgraded.startsWith("https://")) {
    if (upgraded.includes("wsrv.nl")) return upgraded;
    return `https://wsrv.nl/?url=${encodeURIComponent(upgraded)}&output=png`;
  }
  return upgraded;
}

async function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  const tryLoad = (url: string, withCors: boolean) =>
    new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      if (withCors) img.crossOrigin = "anonymous";
      img.referrerPolicy = "no-referrer";
      const timer = setTimeout(() => resolve(null), 2500);
      img.onload = () => {
        clearTimeout(timer);
        resolve(img.naturalWidth > 0 ? img : null);
      };
      img.onerror = () => {
        clearTimeout(timer);
        resolve(null);
      };
      img.src = url;
    });

  const corsUrl = getCORSFriendlyUrl(src);
  const loaded = await tryLoad(corsUrl, !corsUrl.startsWith("/") && !corsUrl.startsWith("data:"));
  if (loaded) return loaded;

  // Eğer 1000x1000 yükseltilmiş URL başarısız olursa orijinal boyutu dene
  if (src && upgradeAvatarUrl(src) !== src && !src.startsWith("/")) {
    const rawCorsUrl = `https://wsrv.nl/?url=${encodeURIComponent(src)}&output=png`;
    const fallbackLoaded = await tryLoad(rawCorsUrl, true);
    if (fallbackLoaded) return fallbackLoaded;
  }

  if (corsUrl !== DEFAULT_AVATAR) {
    return tryLoad(DEFAULT_AVATAR, false);
  }
  return null;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;

  const scale = Math.max(w / iw, h / ih);
  const sw = w / scale;
  const sh = h / scale;
  const sx = (iw - sw) / 2;
  const sy = (ih - sh) / 2;
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(out + "…").width > maxWidth) {
    out = out.slice(0, -1);
  }
  return out + "…";
}

function drawAwardIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.arc(cx, cy - 2, 4.2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 2.6, cy + 1.8);
  ctx.lineTo(cx - 3.4, cy + 6.8);
  ctx.lineTo(cx, cy + 5.2);
  ctx.lineTo(cx + 3.4, cy + 6.8);
  ctx.lineTo(cx + 2.6, cy + 1.8);
  ctx.stroke();
  ctx.restore();
}

function drawFilmIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4;
  drawRoundedRectPath(ctx, cx - 5.5, cy - 4.5, 11, 9, 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 2.5, cy - 4.5);
  ctx.lineTo(cx - 2.5, cy + 4.5);
  ctx.moveTo(cx + 2.5, cy - 4.5);
  ctx.lineTo(cx + 2.5, cy + 4.5);
  ctx.stroke();
  ctx.restore();
}

function drawHeartIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, color: string) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy + 4.6);
  ctx.bezierCurveTo(cx - 6.5, cy + 0.5, cx - 6, cy - 4.5, cx - 2.5, cy - 4.5);
  ctx.bezierCurveTo(cx - 0.8, cy - 4.5, cx, cy - 2.8, cx, cy - 2.3);
  ctx.bezierCurveTo(cx, cy - 2.8, cx + 0.8, cy - 4.5, cx + 2.5, cy - 4.5);
  ctx.bezierCurveTo(cx + 6, cy - 4.5, cx + 6.5, cy + 0.5, cx, cy + 4.6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFlameIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, color: string) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 5.5);
  ctx.bezierCurveTo(cx + 4.5, cy - 1.5, cx + 5, cy + 3.5, cx, cy + 5.2);
  ctx.bezierCurveTo(cx - 5, cy + 3.5, cx - 4.5, cy - 1.5, cx, cy - 5.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Generates a crisp 1080x1920 (9:16) Matchboxd Compatibility Report PNG
 * directly via Canvas 2D, avoiding DOM-capture clipping/overlap issues.
 */
export async function renderShareCardToBlob(input: ShareCardCanvasInput): Promise<Blob | null> {
  if (typeof document === "undefined") return null;

  try {
    await document.fonts.ready;
  } catch {
    // Continue with fallback font stack
  }

  const LOGICAL_W = 432;
  const LOGICAL_H = 768;
  const SCALE = 2.5; // 1080 x 1920

  const canvas = document.createElement("canvas");
  canvas.width = LOGICAL_W * SCALE;
  canvas.height = LOGICAL_H * SCALE;

  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.scale(SCALE, SCALE);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  const computedFont = getComputedStyle(document.body).fontFamily || "Inter, system-ui, sans-serif";
  const font = (weight: number, size: number) => `${weight} ${size}px ${computedFont}`;

  const {
    result,
    topAgreedMovies,
    topAgreedRating,
    isTopAgreedTied,
    favoritesCount,
    hotTakesCount,
    language = "en",
    shareUrl,
  } = input;
  const t = SHARE_TRANSLATIONS[language];
  const isParallel = result.matchPercentage === 0 || Boolean(result.isGenreMatchFallback);
  const sharedCount = result.isGenreMatchFallback ? 0 : result.sharedMovies.length;
  const visibleMovies = topAgreedMovies.slice(0, 5);
  const extraCount = Math.max(0, topAgreedMovies.length - 5);

  const qrTargetUrl =
    shareUrl ||
    `https://matchboxd.app/?user1=${encodeURIComponent(result.user1.username)}&user2=${encodeURIComponent(
      result.user2.username
    )}`;

  // Generate QR code data URL and load all images in parallel
  const qrImgPromise = QRCode.toDataURL(qrTargetUrl, {
    width: 160,
    margin: 1,
    errorCorrectionLevel: "M",
    color: {
      dark: "#11161C",
      light: "#FFFFFF",
    },
  })
    .then((dataUrl) => loadImageSafe(dataUrl))
    .catch(() => null);

  const [avatar1Img, avatar2Img, qrImg, ...posterImgs] = await Promise.all([
    loadImageSafe(result.user1.avatarUrl || DEFAULT_AVATAR),
    loadImageSafe(result.user2.avatarUrl || DEFAULT_AVATAR),
    qrImgPromise,
    ...visibleMovies.map((m) => loadImageSafe(m.posterUrl)),
  ]);

  // 0. Full-bleed Instagram Story Backdrop (Spotify-style rich gradient safe zone)
  const storyBg = ctx.createLinearGradient(0, 0, LOGICAL_W, LOGICAL_H);
  if (isParallel) {
    storyBg.addColorStop(0, "#241912");
    storyBg.addColorStop(0.5, "#14181C");
    storyBg.addColorStop(1, "#0B0E12");
  } else {
    storyBg.addColorStop(0, "#123226");
    storyBg.addColorStop(0.52, "#131C22");
    storyBg.addColorStop(1, "#0B0E12");
  }
  ctx.fillStyle = storyBg;
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

  // Subtle Story ambient glows behind the floating card
  const storyGlowTop = ctx.createRadialGradient(LOGICAL_W * 0.25, 110, 0, LOGICAL_W * 0.25, 110, 260);
  storyGlowTop.addColorStop(0, isParallel ? "rgba(255, 128, 0, 0.22)" : "rgba(0, 224, 84, 0.22)");
  storyGlowTop.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = storyGlowTop;
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

  const storyGlowBot = ctx.createRadialGradient(LOGICAL_W * 0.8, LOGICAL_H - 120, 0, LOGICAL_W * 0.8, LOGICAL_H - 120, 260);
  storyGlowBot.addColorStop(0, "rgba(64, 188, 244, 0.18)");
  storyGlowBot.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = storyGlowBot;
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

  // Floating Card Frame (centered inside Instagram Story safe zone)
  const CARD_SCALE = 0.81;
  const scaledW = LOGICAL_W * CARD_SCALE;
  const scaledH = LOGICAL_H * CARD_SCALE;
  const offsetX = (LOGICAL_W - scaledW) / 2;
  const offsetY = (LOGICAL_H - scaledH) / 2 - 4;

  // Drop shadow under floating card
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.65)";
  ctx.shadowBlur = 32;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 14;
  drawRoundedRectPath(ctx, offsetX, offsetY, scaledW, scaledH, 24);
  ctx.fillStyle = "#11161C";
  ctx.fill();
  ctx.restore();

  // Transform & clip into floating card coordinate space
  ctx.save();
  ctx.translate(offsetX, offsetY);
  ctx.scale(CARD_SCALE, CARD_SCALE);
  drawRoundedRectPath(ctx, 0, 0, LOGICAL_W, LOGICAL_H, 28);
  ctx.clip();

  // 1. Card Background
  ctx.fillStyle = "#11161C";
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

  // Subtle ambient radial glows
  const gLeft = ctx.createRadialGradient(50, 40, 0, 50, 40, 220);
  gLeft.addColorStop(0, "rgba(0, 224, 84, 0.14)");
  gLeft.addColorStop(1, "rgba(0, 224, 84, 0)");
  ctx.fillStyle = gLeft;
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

  const gRight = ctx.createRadialGradient(LOGICAL_W - 50, 40, 0, LOGICAL_W - 50, 40, 220);
  gRight.addColorStop(0, "rgba(64, 188, 244, 0.14)");
  gRight.addColorStop(1, "rgba(64, 188, 244, 0)");
  ctx.fillStyle = gRight;
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

  const PAD_X = 22;
  const CARD_W = LOGICAL_W - PAD_X * 2;

  // 2. Top Header
  const headerY = 28;
  const dotColors = ["#FF8000", "#00E054", "#40BCF4"];
  dotColors.forEach((c, idx) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(PAD_X + 8 + idx * 15, headerY + 13, 7, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.fillStyle = "#FFFFFF";
  ctx.font = font(800, 19);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("Matchboxd", PAD_X + 56, headerY + 13);

  ctx.textAlign = "right";
  ctx.fillStyle = "#8FA4B8";
  ctx.font = font(600, 9.5);
  ctx.fillText(t.reportTitleTop, LOGICAL_W - PAD_X, headerY + 7);
  ctx.fillStyle = "#C8D6E5";
  ctx.font = font(700, 9.5);
  ctx.fillText(t.reportTitleBottom, LOGICAL_W - PAD_X, headerY + 19);

  // 3. Card 1: VS & Compatibility Score
  const c1Y = 72;
  const c1H = 278;
  drawRoundedRectPath(ctx, PAD_X, c1Y, CARD_W, c1H, 18);
  ctx.fillStyle = "#171F27";
  ctx.fill();
  ctx.strokeStyle = "#2A3542";
  ctx.lineWidth = 1;
  ctx.stroke();

  const avY = c1Y + 62;
  const av1X = PAD_X + 94;
  const av2X = LOGICAL_W - PAD_X - 94;
  const avR = 40;

  // Connector lines & VS
  const lineGradL = ctx.createLinearGradient(av1X + avR, avY, LOGICAL_W / 2 - 18, avY);
  lineGradL.addColorStop(0, "rgba(0, 224, 84, 0.85)");
  lineGradL.addColorStop(1, "#2F3C4B");
  ctx.strokeStyle = lineGradL;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(av1X + avR + 4, avY);
  ctx.lineTo(LOGICAL_W / 2 - 18, avY);
  ctx.stroke();

  const lineGradR = ctx.createLinearGradient(LOGICAL_W / 2 + 18, avY, av2X - avR, avY);
  lineGradR.addColorStop(0, "#2F3C4B");
  lineGradR.addColorStop(1, "rgba(64, 188, 244, 0.85)");
  ctx.strokeStyle = lineGradR;
  ctx.beginPath();
  ctx.moveTo(LOGICAL_W / 2 + 18, avY);
  ctx.lineTo(av2X - avR - 4, avY);
  ctx.stroke();

  // VS badge
  ctx.beginPath();
  ctx.arc(LOGICAL_W / 2, avY, 17, 0, Math.PI * 2);
  ctx.fillStyle = "#222B35";
  ctx.fill();
  ctx.strokeStyle = "#384656";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = "#DCE6F2";
  ctx.font = font(800, 11);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("VS", LOGICAL_W / 2, avY + 0.5);

  const drawAvatar = (
    img: HTMLImageElement | null,
    cx: number,
    cy: number,
    ringColor: string,
    glowRgba: string,
    displayName: string,
    username: string
  ) => {
    ctx.save();
    ctx.shadowColor = glowRgba;
    ctx.shadowBlur = 20;
    ctx.beginPath();
    ctx.arc(cx, cy, avR, 0, Math.PI * 2);
    ctx.fillStyle = "#14181C";
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, avR, 0, Math.PI * 2);
    ctx.clip();
    if (img) {
      drawImageCover(ctx, img, cx - avR, cy - avR, avR * 2, avR * 2);
    }
    ctx.restore();

    ctx.beginPath();
    ctx.arc(cx, cy, avR, 0, Math.PI * 2);
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#FFFFFF";
    ctx.font = font(700, 13.5);
    ctx.fillText(truncateText(ctx, displayName, 128), cx, cy + avR + 18);

    ctx.fillStyle = "#8FA4B8";
    ctx.font = font(500, 10.5);
    ctx.fillText(truncateText(ctx, `@${username}`, 128), cx, cy + avR + 34);
  };

  drawAvatar(
    avatar1Img,
    av1X,
    avY,
    "#00E054",
    "rgba(0, 224, 84, 0.45)",
    result.user1.displayName,
    result.user1.username
  );
  drawAvatar(
    avatar2Img,
    av2X,
    avY,
    "#40BCF4",
    "rgba(64, 188, 244, 0.45)",
    result.user2.displayName,
    result.user2.username
  );

  // Left: Percentage + Pill | Right: Match Tier
  const matchTier = getMatchTier(result.matchPercentage, isParallel, language);
  const scoreText = result.scoreFormatted || `${result.matchPercentage}%`;
  const pillText = isParallel ? t.parallelPill : t.matchPill;

  const leftX = PAD_X + 20;
  ctx.font = font(900, 48);
  const scoreW = ctx.measureText(scoreText).width;
  ctx.font = font(600, 11);
  const pillW = Math.max(122, ctx.measureText(pillText).width + 28);
  const pillH = 25;

  ctx.fillStyle = "#FFFFFF";
  ctx.font = font(900, 48);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(scoreText, leftX, c1Y + 194);

  const pillX = leftX;
  const pillY = c1Y + 226;
  drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, 12.5);
  ctx.fillStyle = isParallel ? "rgba(255, 128, 0, 0.15)" : "rgba(0, 224, 84, 0.15)";
  ctx.fill();
  ctx.strokeStyle = isParallel ? "rgba(255, 128, 0, 0.48)" : "rgba(0, 224, 84, 0.48)";
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = isParallel ? "#FF8000" : "#00E054";
  ctx.font = font(600, 11);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(pillText, pillX + pillW / 2, pillY + pillH / 2 + 0.5);

  const divX = leftX + Math.max(scoreW, pillW) + 18;
  ctx.strokeStyle = "#2A3542";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(divX, c1Y + 170);
  ctx.lineTo(divX, c1Y + 252);
  ctx.stroke();

  const rightX = divX + 18;
  const rightMaxW = PAD_X + CARD_W - 18 - rightX;

  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = matchTier.accentColor;
  ctx.font = font(700, 9.5);
  ctx.fillText(matchTier.label, rightX, c1Y + 179);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = font(800, 16.5);
  ctx.fillText(truncateText(ctx, matchTier.title, rightMaxW), rightX, c1Y + 199);

  ctx.fillStyle = "#9AB0C6";
  ctx.font = font(400, 11.5);
  const words = matchTier.desc.split(" ");
  const descLines: string[] = [];
  let curLine = "";
  for (const w of words) {
    const candidate = curLine ? `${curLine} ${w}` : w;
    if (ctx.measureText(candidate).width <= rightMaxW) {
      curLine = candidate;
    } else {
      if (curLine) descLines.push(curLine);
      curLine = w;
    }
  }
  if (curLine) descLines.push(curLine);
  descLines.slice(0, 2).forEach((ln, i) => {
    ctx.fillText(ln, rightX, c1Y + 221 + i * 15);
  });

  // 4. Card 2: Top Agreed Fanned Posters
  const c2Y = 364;
  const c2H = 224;
  drawRoundedRectPath(ctx, PAD_X, c2Y, CARD_W, c2H, 18);
  ctx.fillStyle = "#171F27";
  ctx.fill();
  ctx.strokeStyle = "#2A3542";
  ctx.lineWidth = 1;
  ctx.stroke();

  drawAwardIcon(ctx, PAD_X + 24, c2Y + 24, "#00E054");

  const agreedHeader = isParallel
    ? t.recommendedPicksHeader
    : isTopAgreedTied
    ? t.tiedTopAgreedHeader
    : t.singleTopAgreedHeader;
  ctx.fillStyle = "#FFFFFF";
  ctx.font = font(800, 11.5);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(agreedHeader, PAD_X + 36, c2Y + 24);

  const fanCount = visibleMovies.length;
  if (fanCount > 0) {
    const fanCardW =
      fanCount <= 3
        ? 100
        : fanCount === 4
        ? 90
        : fanCount === 5
        ? 82
        : Math.max(58, Math.round(92 - (fanCount - 3) * 4));
    const fanCardH = Math.round(fanCardW * 1.48);
    const fanOverlap =
      fanCount <= 1
        ? 0
        : fanCount <= 3
        ? 20
        : Math.max(
            Math.round(fanCardW * 0.26),
            fanCardW - Math.floor((312 - fanCardW) / (fanCount - 1))
          );
    const fanMaxAngle = fanCount <= 1 ? 0 : fanCount === 2 ? 6 : Math.min(12, 4 + fanCount * 1.5);

    const totalFanW = fanCardW + Math.max(0, fanCount - 1) * (fanCardW - fanOverlap);
    const startCenterX = LOGICAL_W / 2 - totalFanW / 2 + fanCardW / 2;
    const baseCenterY = c2Y + 124;

    visibleMovies.forEach((_, idx) => {
      const t = fanCount <= 1 ? 0 : (idx / (fanCount - 1)) * 2 - 1;
      const angleRad = ((t * fanMaxAngle) * Math.PI) / 180;
      const arcY = fanCount <= 2 ? 0 : Math.round(t * t * 8);
      const cx = startCenterX + idx * (fanCardW - fanOverlap);
      const cy = baseCenterY + arcY;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angleRad);

      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.65)";
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 8;
      drawRoundedRectPath(ctx, -fanCardW / 2, -fanCardH / 2, fanCardW, fanCardH, 10);
      ctx.fillStyle = "#11161C";
      ctx.fill();
      ctx.restore();

      ctx.save();
      drawRoundedRectPath(ctx, -fanCardW / 2, -fanCardH / 2, fanCardW, fanCardH, 10);
      ctx.clip();
      const pImg = posterImgs[idx];
      if (pImg) {
        drawImageCover(ctx, pImg, -fanCardW / 2, -fanCardH / 2, fanCardW, fanCardH);
      }
      ctx.restore();

      drawRoundedRectPath(ctx, -fanCardW / 2, -fanCardH / 2, fanCardW, fanCardH, 10);
      ctx.strokeStyle = "#2F3B49";
      ctx.lineWidth = 1;
      ctx.stroke();

      // 5. posterin sağ üst köşesinde +N balonu
      if (idx === fanCount - 1 && extraCount > 0) {
        const badgeText = `+${extraCount}`;
        ctx.font = font(800, 10.5);
        const badgeW = Math.max(26, ctx.measureText(badgeText).width + 12);
        const badgeH = 22;

        ctx.save();
        ctx.translate(fanCardW / 2 - 1, -fanCardH / 2 + 1);
        ctx.rotate(-angleRad);

        ctx.save();
        ctx.shadowColor = "rgba(0, 0, 0, 0.85)";
        ctx.shadowBlur = 10;
        ctx.shadowOffsetY = 3;
        drawRoundedRectPath(ctx, -badgeW / 2, -badgeH / 2, badgeW, badgeH, badgeH / 2);
        ctx.fillStyle = "#0F1419";
        ctx.fill();
        ctx.restore();

        drawRoundedRectPath(ctx, -badgeW / 2, -badgeH / 2, badgeW, badgeH, badgeH / 2);
        ctx.strokeStyle = "rgba(0, 224, 84, 0.85)";
        ctx.lineWidth = 1.2;
        ctx.stroke();

        ctx.fillStyle = "#00E054";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(badgeText, 0, 0.5);
        ctx.restore();
      }

      ctx.restore();
    });
  } else {
    ctx.fillStyle = "#8FA4B8";
    ctx.font = font(500, 12);
    ctx.textAlign = "center";
    ctx.fillText(t.emptySharedCanvas, LOGICAL_W / 2, c2Y + 124);
  }

  // 5. Row 3: 3 Stat Pills (Label on top, number centered below)
  const r3Y = 602;
  const r3H = 64;
  const pillGap = 9;
  const statW = (CARD_W - pillGap * 2) / 3;

  const stats: Array<{
    label: string;
    value: number;
    drawIcon: (cx: number, cy: number) => void;
  }> = [
    {
      label: t.sharedFilmsStat,
      value: sharedCount,
      drawIcon: (cx, cy) => drawFilmIcon(ctx, cx, cy, "#40BCF4"),
    },
    {
      label: t.mutualFavoritesStat,
      value: favoritesCount,
      drawIcon: (cx, cy) => drawHeartIcon(ctx, cx, cy, "#00E054"),
    },
    {
      label: t.hotTakesStat,
      value: hotTakesCount,
      drawIcon: (cx, cy) => drawFlameIcon(ctx, cx, cy, "#FF8000"),
    },
  ];

  stats.forEach((st, idx) => {
    const sx = PAD_X + idx * (statW + pillGap);
    drawRoundedRectPath(ctx, sx, r3Y, statW, r3H, 13);
    ctx.fillStyle = "#171F27";
    ctx.fill();
    ctx.strokeStyle = "#2A3542";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = font(500, 10);
    const labelW = ctx.measureText(st.label).width;
    const totalTopW = 14 + labelW;
    const iconCx = sx + statW / 2 - totalTopW / 2 + 5;
    st.drawIcon(iconCx, r3Y + 21);

    ctx.fillStyle = "#B8C7D6";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(st.label, iconCx + 9, r3Y + 21);

    ctx.fillStyle = "#FFFFFF";
    ctx.font = font(800, 17);
    ctx.textAlign = "center";
    ctx.fillText(String(st.value), sx + statW / 2, r3Y + 44);
  });

  // 6. Footer Bar: QR Code + CTA
  const fY = 680;
  const fH = 62;
  drawRoundedRectPath(ctx, PAD_X, fY, CARD_W, fH, 16);
  ctx.fillStyle = "#171F27";
  ctx.fill();
  ctx.strokeStyle = "#2A3542";
  ctx.lineWidth = 1;
  ctx.stroke();

  const qrSize = 40;
  const qrX = PAD_X + 12;
  const qrY = fY + (fH - qrSize) / 2;
  drawRoundedRectPath(ctx, qrX, qrY, qrSize, qrSize, 8);
  ctx.fillStyle = qrImg ? "#FFFFFF" : "#1C252E";
  ctx.fill();
  ctx.strokeStyle = qrImg ? "#FFFFFF" : "#2E3B4A";
  ctx.lineWidth = 1;
  ctx.stroke();

  if (qrImg) {
    ctx.save();
    drawRoundedRectPath(ctx, qrX, qrY, qrSize, qrSize, 8);
    ctx.clip();
    ctx.drawImage(qrImg, qrX + 2, qrY + 2, qrSize - 4, qrSize - 4);
    ctx.restore();
  } else {
    ctx.fillStyle = "#8FA4B8";
    ctx.font = font(800, 11);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("QR", qrX + qrSize / 2, qrY + qrSize / 2 + 0.5);
  }

  ctx.textAlign = "left";
  ctx.fillStyle = "#FFFFFF";
  ctx.font = font(600, 11.5);
  ctx.fillText(t.footerTitle, qrX + qrSize + 12, fY + 23);

  ctx.fillStyle = "#8FA4B8";
  ctx.font = font(400, 10);
  ctx.fillText(t.footerSubtitle, qrX + qrSize + 12, fY + 40);

  // Crisp outer border on the floating card
  drawRoundedRectPath(ctx, 0.75, 0.75, LOGICAL_W - 1.5, LOGICAL_H - 1.5, 28);
  ctx.strokeStyle = "#2A3542";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.restore();

  return new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), "image/png"));
}
