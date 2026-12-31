// Shared in-world HUD drawing for every mode. One transparent GPU batch in the
// existing MSAA pass. Only the glyph atlas is rasterised offscreen, on font load
// or when a new character appears. No screen-sized texture uploads.
import * as THREE from "three/webgpu";
import { attribute, texture } from "three/tsl";

const SIZE = 1024, CELL = 48, COLS = Math.floor(SIZE / CELL), EM = 34;
const WHITE = "#e9faff", ICE = "#8de4ff", GLASS = "#031529";
export const timeText = seconds => {
  const t = Math.max(0, Math.ceil(seconds));
  return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0");
};

function makeAtlas() {
  const sheet = new OffscreenCanvas(SIZE, SIZE);
  const pen = sheet.getContext("2d");
  const map = new THREE.CanvasTexture(sheet);
  map.colorSpace = THREE.SRGBColorSpace;
  // Use top-left coordinates for glyphs and the reserved white sample for paths.
  map.flipY = false;
  const chars = new Map();
  function reset() {
    chars.clear();
    pen.clearRect(0, 0, SIZE, SIZE);
    pen.fillStyle = "#fff";
    pen.fillRect(0, 0, CELL, CELL);
    pen.font = '600 ' + EM + 'px "Hector", sans-serif';
    pen.textBaseline = "middle";
    pen.textAlign = "center";
    pen.lineWidth = 3;
    pen.lineJoin = "round";
    pen.strokeStyle = "#03101c";
    map.needsUpdate = true;
  }
  reset();
  const face = new FontFace("Hector", 'url("' + new URL("./fonts/BarlowCondensed-SemiBold.woff2", import.meta.url) + '")', {weight:"600"});
  face.load().then(f => { document.fonts.add(f); reset(); }).catch(() => {});
  function glyph(ch) {
    if (chars.has(ch)) return chars.get(ch);
    const i = chars.size + 1;
    if (i >= COLS * COLS) return chars.get("?");
    const x = (i % COLS) * CELL, y = Math.floor(i / COLS) * CELL;
    const advance = Math.min(CELL - 6, pen.measureText(ch).width) + 1;
    pen.strokeText(ch, x + CELL/2, y + CELL/2, CELL - 6);
    pen.fillText(ch, x + CELL/2, y + CELL/2, CELL - 6);
    const g = { x, y, advance };
    chars.set(ch, g);
    map.needsUpdate = true;
    return g;
  }
  return { map, glyph, begin() { if (chars.size > 360) reset(); glyph("?"); } };
}

export function buildFlight(overlay) {
  const atlas = makeAtlas();
  const capacity = 32768;
  const mat = new THREE.MeshBasicNodeMaterial({ transparent:true, depthTest:false, depthWrite:false, fog:false, side:THREE.DoubleSide });
  const paint = attribute("aInk", "vec4"), sample = texture(atlas.map);
  mat.colorNode = paint.rgb.mul(sample.rgb);
  mat.opacityNode = paint.a.mul(sample.a);
  mat.forceSinglePass = true;
  // Two layers of the same ink: the top one over everything in the overlay, and one under
  // the visor's instruments (visor.js draws at 5 and 6) for what sits out in the world, as
  // the legs' arrow does (display.under).
  function layer(order, size) {
    const geometry = new THREE.BufferGeometry();
    const buffer = (key, n) => {
      const b = new THREE.BufferAttribute(new Float32Array(size * n), n).setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute(key, b);
      return b;
    };
    const L = { geometry, pos: buffer("position", 3), uv: buffer("uv", 2), ink: buffer("aInk", 4), size, count: 0 };
    L.mesh = new THREE.Mesh(geometry, mat);
    L.mesh.renderOrder = order;
    L.mesh.name = order > 50 ? "flight-display" : "flight-display-under";
    L.mesh.frustumCulled = false;
    L.mesh.visible = false;
    overlay.scene.add(L.mesh);
    return L;
  }
  const top = layer(100, capacity), low = layer(4, 4096);
  let L = top;
  let W, H, scale, active;
  const colors = new Map();
  function tint(css, opacity = 1) {
    let c = colors.get(css);
    if (!c) {
      const rgb = /^rgba?\(([^)]+)\)$/.exec(css);
      const a = rgb?.[1].split(",").map(Number);
      const col = a ? new THREE.Color().setRGB(a[0]/255,a[1]/255,a[2]/255,THREE.SRGBColorSpace) : new THREE.Color(css);
      c = [col.r, col.g, col.b, a?.[3] ?? 1];
      if (colors.size > 512) colors.clear();
      colors.set(css, c);
    }
    return [c[0],c[1],c[2],c[3]*opacity];
  }
  function point(x, y, c, u = 24, v = 24) {
    L.pos.setXYZ(L.count, x, -y, 0);
    L.uv.setXY(L.count, u/SIZE, v/SIZE);
    L.ink.setXYZW(L.count++, ...c);
  }
  function quad(x,y,w,h,c,lean=0,g=null) {
    if (L.count + 6 > L.size) return;
    const u = g ? g.x + 1 : 24, v = g ? g.y + 1 : 24, span = g ? CELL-2 : 0;
    point(x+lean,y,c,u,v); point(x+w+lean,y,c,u+span,v); point(x,y+h,c,u,v+span);
    point(x+w+lean,y,c,u+span,v); point(x+w,y+h,c,u+span,v+span); point(x,y+h,c,u,v+span);
  }
  function rect(x,y,w,h,color,alpha=1,lean=0) {
    quad(x,y,w,h,tint(color,alpha),lean);
  }
  function text(value,x,y,size=15,color=WHITE,align="left",maxWidth=W,alpha=1) {
    const chars = Array.from(String(value), atlas.glyph);
    const length = chars.reduce((sum,g)=>sum+g.advance,0);
    if (!length || maxWidth <= 0) return;
    const sy = size / EM, sx = Math.min(sy,maxWidth/length), width = sx*length;
    const c = tint(color,alpha);
    x -= align === "center" ? width/2 : align === "right" ? width : 0;
    for (const g of chars) {
      const w = sx*g.advance;
      quad(x+w/2-23*sx,y-23*sy,46*sx,46*sy,c,0,g);
      x += w;
    }
  }

  // Projected reticle faces, edge arrows, directional damage and the legs dial
  // share a small path builder. Triangulate concave faces before submission.
  let paths, path, angle = 0, tx = 0, ty = 0;
  function add(x,y) {
    const s = Math.sin(angle), c = Math.cos(angle);
    path.push(new THREE.Vector2(tx+c*x-s*y,ty+s*x+c*y));
  }
  function segment(a,b,width,c) {
    if (L.count + 6 > L.size) return;
    const dx=b.x-a.x, dy=b.y-a.y, k=width*.5/(Math.hypot(dx,dy)||1);
    const x=dy*k, y=-dx*k;
    point(a.x+x,a.y+y,c); point(b.x+x,b.y+y,c); point(b.x-x,b.y-y,c);
    point(b.x-x,b.y-y,c); point(a.x-x,a.y-y,c); point(a.x+x,a.y+y,c);
  }
  const ctx = {
    beginPath() { paths = []; path = null; },
    moveTo(x,y) { path = []; paths.push(path); add(x,y); },
    lineTo: add,
    closePath() { path.closed = true; },
    rect(x,y,w,h) { this.moveTo(x,y); add(x+w,y); add(x+w,y+h); add(x,y+h); this.closePath(); },
    fillRect(x,y,w,h) { rect(x,y,w,h,this.fillStyle); },
    arc(x,y,r,start,end) {
      const steps = Math.max(8, Math.ceil((end-start)*Math.sqrt(r)*2));
      for (let i=0;i<=steps;i++) {
        const a=start+(end-start)*i/steps;
        const u=x+Math.cos(a)*r, v=y+Math.sin(a)*r;
        if (!i) this.moveTo(u,v); else add(u,v);
      }
    },
    fill() {
      const c=tint(this.fillStyle);
      for (const p of paths) for (const face of THREE.ShapeUtils.triangulateShape(p,[])) {
        if (L.count+3 > L.size) return;
        for (const i of face) point(p[i].x,p[i].y,c);
      }
    },
    stroke() {
      const c=tint(this.strokeStyle);
      for (const p of paths) {
        for (let i=1;i<p.length;i++) segment(p[i-1],p[i],this.lineWidth,c);
        if (p.closed) segment(p.at(-1),p[0],this.lineWidth,c);
      }
    },
    origin(x=0,y=0,radians=0) { tx=x; ty=y; angle=radians; },
    text,
  };

  function begin(camera, show, classic, visor) {
    W=innerWidth; H=innerHeight;
    scale=Math.min(1.6, Math.max(.78, Math.min(W/1180,H/720)));
    top.count=low.count=0;
    L=top;
    active=show;
    top.mesh.visible=low.mesh.visible=false;
    display.bottom=classic ? Math.round(106*scale) : 0;
    display.top=visor ? 125*scale : 18*scale;
    ctx.origin();
    if (!active) return;
    atlas.begin();
    const half=10*Math.tan(camera.fov*Math.PI/360);
    for (const l of [top, low]) {
      l.mesh.position.set(-half*camera.aspect,half,-10);
      l.mesh.scale.setScalar(2*half/H);
    }
  }
  function finish() {
    for (const l of [top, low]) {
      l.mesh.visible = active && l.count > 0;
      if (!l.mesh.visible) continue;
      l.geometry.setDrawRange(0,l.count);
      for (const b of [l.pos,l.uv,l.ink]) {
        b.clearUpdateRanges();
        b.addUpdateRange(0,l.count*b.itemSize);
        b.needsUpdate=true;
      }
    }
  }
  /** Draws what `fn` draws under the visor's instruments instead of over everything. */
  function under(fn) {
    L = low;
    try { fn(); } finally { L = top; }
  }

  function plate(x,y,w,h,accent=ICE,alpha=.84) {
    const d=Math.min(h*.25,10*scale);
    rect(x,y,w-d,h,GLASS,alpha,d);
    rect(x,y+h-2*scale,w-d,2*scale,accent,alpha);
  }
  function banner(title,detail="",y=H*.23,color=ICE) {
    const w=Math.min(W*.92,Math.max(190,String(title).length*12,String(detail).length*8)*scale);
    const h=(detail ? 62 : 40)*scale;
    plate((W-w)/2,y-h/2,w,h,color);
    text(title,W/2,y-(detail?10:0)*scale,23*scale,color,"center",w-30*scale);
    if (detail) text(detail,W/2,y+13*scale,16*scale,WHITE,"center",w-28*scale);
  }

  // Mode readout: colour-coded scores and clock over a single line of live state.
  function mode({title,first,second,goal,separator=":",clock,detail,accent=ICE,progress,urgent}) {
    // Without a line of state (nobody has scored yet), just the scores and the clock.
    const s=scale,w=Math.min(W*.55,344*s),h=(detail?61:34)*s,x=W-w-24*s,y=H-display.bottom-h-23*s;
    const hue=urgent?"#ff885e":accent;
    plate(x,y,w,h,hue);
    text(title,x+20*s,y+17*s,15*s,hue,"left",w*.33);
    text(first[0],x+w*.42,y+17*s,21*s,first[1],"right",w*.09);
    text(separator,x+w*.445,y+17*s,19*s);
    text(second[0],x+w*.48,y+17*s,21*s,second[1],"left",w*.095);
    text(goal,x+w*.615,y+17*s,13*s,ICE,"left",w*.14);
    text(clock,x+w-13*s,y+17*s,18*s,urgent?hue:WHITE,"right",w*.21);
    if (detail) {
      rect(x+15*s,y+32*s,w-34*s,1,ICE,.32);
      text(detail,x+15*s,y+45*s,16*s,WHITE,"left",w-42*s);
    }
    if (progress > 0) rect(x,y+h-4*s,(w-10*s)*Math.min(1,progress),4*s,hue);
  }
  const display = { begin, finish, under, ctx, rect, text, plate, banner, mode,
    get W(){return W;}, get H(){return H;}, get scale(){return scale;}, dpr:1 };
  return display;
}
