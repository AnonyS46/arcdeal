import * as THREE from "three";
import { amountInWords } from "@/lib/format";

/**
 * The landing page's cheque, as a small three.js scene.
 *
 * One sheet of safety paper with three milestone stubs along its right edge. A single
 * number drives everything: `t` runs 0..4, one unit per step of "How a deal works".
 *   0  funded, open to proposals        2  milestone 1 delivered (stub lifts)
 *   1  freelancer hired (payee inked)   3  milestones 1 and 2 paid (stubs tear off)
 *                                       4  milestone 3 disputed and split by the arbiter
 * Nothing here knows about React or scrolling; the caller supplies `getProgress`.
 */

export type StubState = "held" | "review" | "cleared";
export type SceneState = { m1: StubState; m2: StubState; m3: "held" | "disputed" | "split" };
export type ChequeScene = {
  setSize(width: number, height: number): void;
  setPointer(x: number, y: number): void;
  setRunning(on: boolean): void;
  /** Swap the words painted on the paper (the page language changed); the scene itself stays. */
  setText(text: SceneText): void;
  dispose(): void;
};

export type StubLook = "held" | "review" | "cleared" | "disputed" | "settled" | "returned";
/** Every word painted onto the cheque, supplied by the page so it follows the page language. */
export type SceneText = {
  lang: "en" | "vi";
  lead: string;
  no: string;
  held: string;
  completed: string;
  title: string;
  payTo: string;
  open: string;
  payee: string;
  from: string;
  payer: string;
  footer: string;
  stubs: [string, string, string];
  looks: Record<StubLook, string>;
  paid: string;
  back: string;
};

// DESIGN.md palette. Canvas text cannot read CSS variables, so the values are repeated here.
const C = {
  sheet: "#ffffff",
  tint: "#dce9e2",
  ruleStrong: "#9fb3a9",
  green: "#2e6b57",
  greenDeep: "#1f4d3e",
  greenSoft: "#6f9384",
  ink: "#101413",
  ink2: "#3e4a45",
  ink3: "#5c6863",
  vermilion: "#b8432f",
  vermilionSoft: "#f6e4df",
  returned: "#eceeec",
};
const GREEN_RGB = "46 107 87";

const U = 110; // design px per world unit
const S = 4; // texture px per design px

// World layout. The cheque is 4.2 x 1.8: a 3.2 body and a 1.0 column of three stubs.
const BODY_W = 3.2;
const SHEET_H = 1.8;
const STUB_W = 1.0;
const STUB_H = SHEET_H / 3;
const SPLIT = 0.6; // milestone 3: this share of the stub goes to the freelancer
const SHEET_Y = 0.75;
const SHEET_Z = 0.28;

const TOTAL = 1_200_000_000n;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ss = (x: number, a: number, b: number) => {
  const k = clamp01((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

type Fonts = { sans: string; mono: string };
type Sheet = { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; w: number; h: number };

function sheet(wUnits: number, hUnits: number): Sheet {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(wUnits * U * S);
  canvas.height = Math.round(hUnits * U * S);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2d canvas unavailable");
  return { canvas, ctx, w: wUnits * U, h: hUnits * U };
}

function begin({ ctx, w, h }: Sheet) {
  ctx.setTransform(S, 0, 0, S, 0, 0);
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, w, h);
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
}

/** Braided wave lattice: the safety-paper ground where money is held in trust. */
function guilloche(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = C.tint;
  ctx.fillRect(0, 0, w, h);
  ctx.lineWidth = 0.5;
  ctx.strokeStyle = `rgb(${GREEN_RGB} / 0.17)`;
  for (let j = -1; j * 6 < h + 6; j++) {
    for (const dir of [1, -1]) {
      ctx.beginPath();
      for (let x = 0; x <= w; x += 2) {
        const y = j * 6 + dir * 3.4 * Math.sin(x * 0.085 + j * 0.55);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
}

function fineLines(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = C.tint;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = `rgb(${GREEN_RGB} / 0.28)`;
  for (let x = 0; x < w; x += 4) ctx.fillRect(x, 0, 0.8, h);
}

/** Hatch direction tells disputed (/) from returned (\) without colour, as in globals.css. */
function hatch(ctx: CanvasRenderingContext2D, w: number, h: number, bg: string, line: string, forward: boolean) {
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = line;
  ctx.lineWidth = 1.2;
  for (let d = -h; d < w + h; d += 6) {
    ctx.beginPath();
    if (forward) {
      ctx.moveTo(d, h);
      ctx.lineTo(d + h, 0);
    } else {
      ctx.moveTo(d, 0);
      ctx.lineTo(d + h, h);
    }
    ctx.stroke();
  }
}

function rosette(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number) {
  ctx.strokeStyle = `rgb(${GREEN_RGB} / 0.24)`;
  ctx.lineWidth = 0.5;
  for (let k = 0; k < 3; k++) {
    ctx.beginPath();
    for (let i = 0; i <= 720; i++) {
      const th = (i / 720) * Math.PI * 2;
      const r = radius * (0.66 + 0.34 * Math.cos(11 * th + (k * Math.PI * 2) / 3));
      const x = cx + r * Math.cos(th);
      const y = cy + r * Math.sin(th);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  }
}

function perforation(ctx: CanvasRenderingContext2D, x: number, h: number) {
  ctx.fillStyle = C.ruleStrong;
  for (let y = 3; y < h; y += 5) {
    ctx.beginPath();
    ctx.arc(x, y, 0.9, 0, Math.PI * 2);
    ctx.fill();
  }
}

function rule(ctx: CanvasRenderingContext2D, x0: number, x1: number, y: number, alpha: number) {
  ctx.strokeStyle = `rgb(16 20 19 / ${alpha})`;
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  ctx.moveTo(x0, y);
  ctx.lineTo(x1, y);
  ctx.stroke();
}

function drawBody(s: Sheet, f: Fonts, x: SceneText, inked: number, status: string) {
  begin(s);
  const { ctx, w, h } = s;
  guilloche(ctx, w, h);
  rosette(ctx, 280, 95, 46);

  ctx.strokeStyle = `rgb(${GREEN_RGB} / 0.5)`;
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
  ctx.strokeStyle = `rgb(${GREEN_RGB} / 0.3)`;
  ctx.lineWidth = 0.5;
  ctx.strokeRect(5.5, 5.5, w - 11, h - 11);

  ctx.fillStyle = C.greenDeep;
  ctx.font = `600 9px ${f.sans}`;
  const lead = x.lead;
  ctx.fillText(lead, 14, 24);
  const leadW = ctx.measureText(lead).width;
  ctx.font = `400 9.5px ${f.mono}`;
  ctx.fillText(`${x.no} 0042`, 14 + leadW, 24);
  ctx.font = `600 9px ${f.sans}`;
  ctx.textAlign = "right";
  ctx.fillText(status, w - 14, 24);
  ctx.textAlign = "left";

  ctx.fillStyle = C.ink;
  ctx.font = `700 15px ${f.sans}`;
  ctx.fillText(x.title, 14, 46, w - 28);

  ctx.fillStyle = C.greenDeep;
  ctx.font = `400 8.5px ${f.sans}`;
  ctx.fillText(x.payTo, 14, 68);
  // The payee line is blank on an open job and inked in when the client hires.
  if (inked < 1) {
    ctx.globalAlpha = 1 - inked;
    ctx.fillStyle = C.ink3;
    ctx.font = `400 12px ${f.sans}`;
    ctx.fillText(x.open, 14, 84, 192);
    ctx.globalAlpha = 1;
  }
  if (inked > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(14, 70, 190 * inked, 18);
    ctx.clip();
    ctx.fillStyle = C.ink;
    ctx.font = `600 12px ${f.sans}`;
    ctx.fillText(x.payee, 14, 84);
    ctx.restore();
  }
  rule(ctx, 14, 206, 89.5, 0.4);

  ctx.fillStyle = C.greenDeep;
  ctx.font = `400 8.5px ${f.sans}`;
  ctx.fillText(x.from, 14, 106);
  ctx.fillStyle = C.ink2;
  ctx.font = `400 10.5px ${f.sans}`;
  ctx.fillText(x.payer, 14, 120, 192);
  rule(ctx, 14, 206, 125.5, 0.25);

  ctx.fillStyle = "rgb(255 255 255 / 0.9)";
  ctx.fillRect(222, 66, 116, 60);
  ctx.strokeStyle = "rgb(16 20 19 / 0.8)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(222, 66, 116, 60);
  ctx.textAlign = "right";
  ctx.fillStyle = C.ink3;
  ctx.font = `400 8.5px ${f.sans}`;
  ctx.fillText("USDC", 331, 81);
  ctx.fillStyle = C.ink;
  ctx.font = `700 23px ${f.mono}`;
  ctx.fillText("1,200.00", 331, 114);
  ctx.textAlign = "left";

  ctx.fillStyle = C.ink;
  ctx.font = `400 10px ${f.mono}`;
  const words = amountInWords(TOTAL, 6, x.lang);
  ctx.fillText(words, 14, 150);
  const wordsW = ctx.measureText(words).width;
  ctx.fillStyle = C.ink2;
  ctx.font = `400 9.5px ${f.sans}`;
  ctx.fillText("USDC", 14 + wordsW + 5, 150);
  rule(ctx, 14, 338, 155.5, 0.25);

  ctx.fillStyle = C.ink3;
  ctx.font = `400 8.5px ${f.sans}`;
  ctx.fillText(x.footer, 14, 181, w - 28);

  perforation(ctx, w - 1.5, h);
}

/**
 * One milestone stub. `offset` and `full` let the two halves of milestone 3 draw the same
 * artwork until the arbiter's split, when each half gets a face of its own (`own`).
 */
function drawStub(s: Sheet, f: Fonts, label: string, look: StubLook, name: string, amount: string, offset = 0, full = s.w, own = false) {
  begin(s);
  const { ctx, h } = s;
  const w = own ? s.w : full;
  ctx.save();
  if (!own) ctx.translate(-offset, 0);

  if (look === "held" || look === "review") fineLines(ctx, w, h);
  else if (look === "cleared") {
    ctx.fillStyle = C.green;
    ctx.fillRect(0, 0, w, h);
  } else if (look === "settled") {
    ctx.fillStyle = C.greenSoft;
    ctx.fillRect(0, 0, w, h);
  } else if (look === "disputed") hatch(ctx, w, h, C.vermilionSoft, "rgb(184 67 47 / 0.75)", true);
  else hatch(ctx, w, h, C.returned, "rgb(92 104 99 / 0.75)", false);

  const pad = own && w < 60 ? 4 : 8;
  const plated = look === "disputed" || look === "returned";
  if (plated) {
    ctx.fillStyle = "rgb(255 255 255 / 0.93)";
    ctx.fillRect(pad - 3, 7, w - 2 * (pad - 3), h - 14);
  }

  if (look === "review") {
    ctx.strokeStyle = C.green;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(1.25, 1.25, w - 2.5, h - 2.5);
  } else {
    ctx.strokeStyle =
      look === "disputed" ? "rgb(184 67 47 / 0.6)" : look === "returned" ? "rgb(92 104 99 / 0.4)" : `rgb(${GREEN_RGB} / 0.4)`;
    ctx.lineWidth = 0.75;
    ctx.strokeRect(0.375, 0.375, w - 0.75, h - 0.75);
  }

  const onGreen = look === "cleared";
  const small = own && w < 60;
  ctx.fillStyle = onGreen ? C.sheet : look === "settled" ? C.ink : C.greenDeep;
  if (!small) {
    ctx.font = `600 8.5px ${f.sans}`;
    ctx.fillText(name, pad, 18, w - 2 * pad);
  }
  ctx.fillStyle = onGreen ? C.sheet : C.ink;
  ctx.font = `700 ${small ? 9.5 : own ? 14 : 17}px ${f.mono}`;
  ctx.fillText(amount, pad, small ? 32 : 40);
  ctx.fillStyle = onGreen ? C.sheet : look === "disputed" ? C.vermilion : look === "settled" ? C.ink : C.ink2;
  ctx.font = `600 ${small ? 7 : 8}px ${f.sans}`;
  ctx.fillText(label, pad, small ? 46 : 55, w - 2 * pad);

  if (look !== "cleared" && look !== "settled") perforation(ctx, 1.5, h);
  ctx.restore();
}

function drawCaption(s: Sheet, f: Fonts, text: string) {
  begin(s);
  s.ctx.fillStyle = C.ink3;
  s.ctx.font = `600 13.5px ${f.sans}`;
  s.ctx.textAlign = "center";
  s.ctx.fillText(text, s.w / 2, s.h * 0.68);
}

function drawShadow(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2d canvas unavailable");
  // Paint only the blur: the rectangle itself sits off-canvas and its shadow is offset back in.
  ctx.shadowColor = "rgb(20 40 33)";
  ctx.shadowBlur = 16;
  ctx.shadowOffsetX = 1000;
  ctx.fillStyle = "#000";
  ctx.fillRect(-1000 + 26, 26, 256 - 52, 128 - 52);
  return canvas;
}

type Piece = {
  group: THREE.Group;
  geo: THREE.PlaneGeometry;
  baseX: Float32Array;
  mid: number;
  anchor: THREE.Object3D;
  restPos: THREE.Vector3;
  restQuat: THREE.Quaternion;
  restRz: number;
  shadow: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  art: Sheet;
  tex: THREE.CanvasTexture;
};

/**
 * `getCut` reports how many CSS px at the bottom of the canvas are below the fold, so the
 * cheque is framed in the part of the stage that is actually on screen.
 */
export function createChequeScene(
  canvas: HTMLCanvasElement,
  fonts: Fonts,
  getProgress: () => number,
  onState: (state: SceneState) => void,
  text: SceneText,
  getCut: () => number = () => 0,
): ChequeScene {
  let words = text;
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setClearColor(0x000000, 0);
  const anisotropy = renderer.capabilities.getMaxAnisotropy();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
  const disposables: { dispose(): void }[] = [];

  const texture = (source: HTMLCanvasElement) => {
    const tex = new THREE.CanvasTexture(source);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = anisotropy;
    disposables.push(tex);
    return tex;
  };
  const basic = (params: THREE.MeshBasicMaterialParameters) => {
    const m = new THREE.MeshBasicMaterial(params);
    disposables.push(m);
    return m;
  };
  const plane = (w: number, h: number, segments = 1) => {
    const g = new THREE.PlaneGeometry(w, h, segments, 1);
    disposables.push(g);
    return g;
  };

  // The sheet tilts as one; attached stubs follow its anchors, torn stubs leave for the desk.
  const paper = new THREE.Group();
  paper.position.set(0, SHEET_Y, SHEET_Z);
  scene.add(paper);

  const bodyArt = sheet(BODY_W, SHEET_H);
  const bodyTex = texture(bodyArt.canvas);
  const body = new THREE.Mesh(plane(BODY_W, SHEET_H), basic({ map: bodyTex }));
  body.position.x = -STUB_W / 2;
  paper.add(body);

  const backArt = sheet(STUB_W, STUB_H);
  begin(backArt);
  guilloche(backArt.ctx, backArt.w, backArt.h);
  const backMat = basic({ map: texture(backArt.canvas), side: THREE.BackSide });

  const shadowTex = texture(drawShadow());
  // Where shadows overlap, the darker one wins instead of the two adding up: the sheet and its
  // attached stubs are one piece of paper, so they must read as one shadow.
  const shadowMat = () =>
    basic({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.2,
      premultipliedAlpha: true,
      blending: THREE.CustomBlending,
      blendEquation: THREE.MaxEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
    });
  const shadowFor = (w: number, h: number, order: number) => {
    const m = new THREE.Mesh(plane(w * 1.3, h * 1.7), shadowMat());
    m.position.z = 0.0005 * order;
    m.renderOrder = -10 + order;
    scene.add(m);
    return m;
  };
  const bodyShadow = shadowFor(BODY_W, SHEET_H, 0);

  const makePiece = (row: number, x0: number, x1: number, center: [number, number], rz: number, order: number): Piece => {
    const w = x1 - x0;
    const geo = plane(w, STUB_H, Math.max(4, Math.round(w * 14)));
    geo.translate((x0 + x1) / 2, 0, 0);
    const pos = geo.getAttribute("position");
    const baseX = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) baseX[i] = pos.getX(i);

    const art = sheet(w, STUB_H);
    const tex = texture(art.canvas);
    const group = new THREE.Group();
    const front = new THREE.Mesh(geo, basic({ map: tex }));
    const back = new THREE.Mesh(geo, backMat);
    front.frustumCulled = back.frustumCulled = false;
    group.add(front, back);
    scene.add(group);

    const anchor = new THREE.Object3D();
    anchor.position.set(BODY_W - (BODY_W + STUB_W) / 2, STUB_H - STUB_H * row, 0);
    paper.add(anchor);

    const mid = (x0 + x1) / 2;
    return {
      group,
      geo,
      baseX,
      mid,
      anchor,
      restPos: new THREE.Vector3(center[0] - mid * Math.cos(rz), center[1] - mid * Math.sin(rz), 0.02 + 0.012 * order),
      restQuat: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rz),
      restRz: rz,
      shadow: shadowFor(w, STUB_H, order + 1),
      art,
      tex,
    };
  };

  // Paid stubs land in a row under the cheque; the returned share goes back to the client's side.
  const p1 = makePiece(0, 0, STUB_W, [-0.15, -1.02], -0.1, 0);
  const p2 = makePiece(1, 0, STUB_W, [0.95, -0.94], 0.07, 1);
  const p3a = makePiece(2, 0, SPLIT, [1.85, -1.05], -0.06, 2);
  const p3b = makePiece(2, SPLIT, STUB_W, [-1.8, -1.0], 0.12, 3);

  const caption = (x: number) => {
    const art = sheet(1.7, 0.24);
    const tex = texture(art.canvas);
    const m = new THREE.Mesh(plane(1.7, 0.24), basic({ map: tex, transparent: true, depthWrite: false, opacity: 0 }));
    m.position.set(x, -1.58, 0.004);
    scene.add(m);
    return { m, art, tex };
  };
  const paid = caption(0.75);
  const back = caption(-1.75);
  const paidCaption = paid.m;
  const backCaption = back.m;
  const paintCaptions = () => {
    drawCaption(paid.art, fonts, words.paid);
    drawCaption(back.art, fonts, words.back);
    paid.tex.needsUpdate = back.tex.needsUpdate = true;
  };
  paintCaptions();

  /** Bend a stub like paper peeling from its perforation: flat at the hinge, curling toward the viewer. */
  const curl = (p: Piece, angle: number) => {
    const pos = p.geo.getAttribute("position");
    const flat = angle < 1e-4;
    const r = flat ? 0 : STUB_W / angle;
    for (let i = 0; i < pos.count; i++) {
      const u = p.baseX[i];
      pos.setX(i, flat ? u : r * Math.sin(u / r));
      pos.setZ(i, flat ? 0 : r * (1 - Math.cos(u / r)));
    }
    pos.needsUpdate = true;
  };

  const aPos = new THREE.Vector3();
  const aQuat = new THREE.Quaternion();
  const aScale = new THREE.Vector3();
  const flip = new THREE.Quaternion();
  const X = new THREE.Vector3(1, 0, 0);
  const centre = new THREE.Vector3();

  const place = (p: Piece, lift: number, fly: number) => {
    p.anchor.matrixWorld.decompose(aPos, aQuat, aScale);
    curl(p, 0.95 * lift * (1 - fly));
    p.group.position.lerpVectors(aPos, p.restPos, fly);
    p.group.position.z += Math.sin(Math.PI * fly) * 0.7;
    p.group.quaternion.slerpQuaternions(aQuat, p.restQuat, fly);
    // One full turn on the way down, so the plain back of the paper shows mid-flight.
    if (fly > 0 && fly < 1) p.group.quaternion.multiply(flip.setFromAxisAngle(X, Math.PI * 2 * fly));

    centre.set(p.mid, 0, 0).applyQuaternion(p.group.quaternion).add(p.group.position);
    const z = Math.max(0, centre.z + lift * (1 - fly) * 0.12);
    p.shadow.position.x = centre.x + 0.04 + z * 0.22;
    p.shadow.position.y = centre.y - 0.05 - z * 0.3;
    p.shadow.rotation.z = p.restRz * fly;
    p.shadow.scale.setScalar(1 + z * 0.3);
    p.shadow.material.opacity = 0.24 / (1 + z * 3);
  };

  let width = 1;
  let height = 1;
  let running = false;
  let raf = 0;
  let last = 0;
  let t = 0;
  let intro = 0;
  let clock = 0;
  let pointerX = 0;
  let pointerY = 0;
  let tiltX = 0;
  let tiltY = 0;
  let cut = Number.NaN;
  let bodyKey = "";
  let stateKey = "";
  const looks = ["", "", ""];
  const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));

  const repaint = () => {
    const inked = Math.round(ss(t, 0.45, 0.95) * 40) / 40;
    const status = t >= 3.85 ? words.completed : words.held;
    const nextBody = `${inked}|${status}`;
    if (nextBody !== bodyKey) {
      bodyKey = nextBody;
      drawBody(bodyArt, fonts, words, inked, status);
      bodyTex.needsUpdate = true;
    }

    const m1: StubState = t < 1.75 ? "held" : t < 2.6 ? "review" : "cleared";
    const m2: StubState = t < 2.7 ? "held" : t < 2.98 ? "review" : "cleared";
    const m3: SceneState["m3"] = t < 3.45 ? "held" : t < 3.85 ? "disputed" : "split";
    if (m1 !== looks[0]) {
      looks[0] = m1;
      drawStub(p1.art, fonts, words.looks[m1], m1, words.stubs[0], "400.00");
      p1.tex.needsUpdate = true;
    }
    if (m2 !== looks[1]) {
      looks[1] = m2;
      drawStub(p2.art, fonts, words.looks[m2], m2, words.stubs[1], "500.00");
      p2.tex.needsUpdate = true;
    }
    if (m3 !== looks[2]) {
      looks[2] = m3;
      if (m3 === "split") {
        drawStub(p3a.art, fonts, words.looks.settled, "settled", words.stubs[2], "180.00", 0, 0, true);
        drawStub(p3b.art, fonts, words.looks.returned, "returned", "", "120.00", 0, 0, true);
      } else {
        const full = STUB_W * U;
        drawStub(p3a.art, fonts, words.looks[m3], m3, words.stubs[2], "300.00", 0, full);
        drawStub(p3b.art, fonts, words.looks[m3], m3, words.stubs[2], "300.00", SPLIT * U, full);
      }
      p3a.tex.needsUpdate = p3b.tex.needsUpdate = true;
    }

    const nextState = `${m1}${m2}${m3}`;
    if (nextState !== stateKey) {
      stateKey = nextState;
      onState({ m1, m2, m3 });
    }
  };

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    clock += dt;
    // Scroll sets the target; the scene eases toward it so a flick of the wheel never snaps.
    t += (Math.min(4, Math.max(0, getProgress())) - t) * (1 - Math.exp(-dt * 7));
    intro += (1 - intro) * (1 - Math.exp(-dt * 4.5));
    tiltX += (pointerX - tiltX) * (1 - Math.exp(-dt * 6));
    tiltY += (pointerY - tiltY) * (1 - Math.exp(-dt * 6));

    repaint();

    const settle = 1 - intro;
    paper.position.z = SHEET_Z + Math.sin(clock * 0.9) * 0.018 + settle * 0.9;
    paper.rotation.set(-0.2 + tiltY * 0.13 - settle * 0.45, -0.1 + tiltX * 0.17 + Math.sin(clock * 0.6) * 0.012, 0.012 + settle * 0.05);
    paper.updateMatrixWorld(true);

    const split = ss(t, 3.68, 3.97);
    const lift3 = ss(t, 3.3, 3.6);
    place(p1, ss(t, 1.5, 2.0), ss(t, 2.5, 3.0));
    place(p2, ss(t, 2.55, 2.85), ss(t, 2.9, 3.3));
    place(p3a, lift3, split);
    place(p3b, lift3, split);

    const bz = paper.position.z;
    bodyShadow.position.x = -STUB_W / 2 + 0.04 + bz * 0.22;
    bodyShadow.position.y = SHEET_Y - 0.05 - bz * 0.3;
    bodyShadow.scale.setScalar(1 + bz * 0.3);
    bodyShadow.material.opacity = 0.24 / (1 + bz * 3);

    paidCaption.material.opacity = ss(t, 2.75, 3.0);
    backCaption.material.opacity = ss(t, 3.85, 3.97);

    // Close on the cheque while it is whole; pull back to the desk once stubs start to land.
    const wide = ss(t, 1.9, 2.6);
    const cy = lerp(0.72, 0.02, wide);
    const halfH = lerp(1.22, 1.93, wide);
    // A phone gives the cheque the full screen width, so it can sit closer to the edges.
    const halfW = lerp(2.3, 2.42, clamp01((width - 480) / 300));
    // Fit the subject into the canvas minus the strip below the fold, and centre it there.
    const cutNow = Math.min(height * 0.55, Math.max(0, getCut()));
    cut = Number.isNaN(cut) ? cutNow : cut + (cutNow - cut) * (1 - Math.exp(-dt * 14));
    const dist = (Math.max(halfH / (height - cut), halfW / width) * height) / tanHalf;
    const eye = cy - (cut * dist * tanHalf) / height;
    camera.position.set(0, eye, dist);
    camera.lookAt(0, eye, 0);

    renderer.render(scene, camera);
  };

  return {
    setSize(w, h) {
      width = Math.max(1, w);
      height = Math.max(1, h);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    },
    setPointer(x, y) {
      pointerX = x;
      pointerY = y;
    },
    setText(next) {
      if (next === words) return;
      words = next;
      paintCaptions();
      // Forget what is painted so the next frame redraws the body and stubs in the new words.
      bodyKey = "";
      looks.fill("");
    },
    setRunning(on) {
      if (on === running) return;
      running = on;
      cancelAnimationFrame(raf);
      if (on) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    },
    dispose() {
      running = false;
      cancelAnimationFrame(raf);
      for (const d of disposables) d.dispose();
      renderer.dispose();
    },
  };
}
