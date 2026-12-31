// Fight feedback over the view (ours: Avara's is only the glow and the shatter, which stay).
//
// - A hit marker in the middle of the view when your shot, grenade or missile damages an
//   enemy walker or scout: four short white ticks; a kill gives longer red ones that stay
//   a moment longer. A hit on a teammate (friendly fire is always on) gives blue ticks.
// - When you're hit, a red arc on a ring round the middle, on the side the hit came from,
//   turning with you as it fades.
// - A kill feed at the top right: who destroyed whom, with what, in their teams' colours.
// - While you're dead, a card above the info panel: who destroyed you and with what, and what
//   they had left (the seconds until you're back are countdown.js's).
//
// It reads the tick's events (main.js passes each one on) and the match; it changes nothing.
import * as THREE from "three/webgpu";
const WEAPON = { 0: "plasma", 1: "grenade", 2: "missile" };
const FEED_LINES = 5, FEED_SECONDS = 7;
const HIT_LIFE = 0.28, KILL_LIFE = 0.6, ARC_LIFE = 1.3;

export function buildCombat(over, { match, me, teamColor, roamKeys = () => "" }) {
  let clock = 0;
  let marker = null; // { kind: "hit" | "kill" | "mate", at }
  const arcs = []; // { dir: Vector3 toward the source (world), at }
  const lines = [];
  let killedBy = null; // { slot, weapon, at } for your last death

  const name = (slot) => (slot === me ? "You" : match.playerName(slot));

  function feedLine(killer, victim, weapon) {
    const self = killer === victim;
    const action = weapon === "self" ? "self-destructed" : self ? "own " + weapon : weapon;
    const source = killer !== null && !self;
    lines.push({ at:clock, action, mine:killer===me || victim===me, victim:name(victim),
      victimColor:teamColor(match.player(victim).team), killer:source ? name(killer) : "",
      killerColor:source ? teamColor(match.player(killer).team) : null });
    if (lines.length > FEED_LINES) lines.shift();
  }

  /**
   * The tick's events (Match.events()), before the renderer's snapshot moves on: `hectors`
   * is the last tick's Map of HECTORs by id (the dead are still in it), `myId` your
   * HECTOR's id, `team(id)` an entity's team from the last tick (0 unknown).
   */
  function events(ev, stride, { hectors, myId, team }) {
    const myTeam = match.player(me).team;
    const struck = new Map(); // target id -> { weapon, by }
    let bomb = false;
    let hit = null; // "hit" | "mate"
    for (let i = 0; i < ev.length; i += stride) {
      const t = ev[i];
      if (t === 13 && ev[i + 1] === 7) bomb = true; // the bomb went off
      if (t !== 15) continue;
      const target = ev[i + 1], weapon = ev[i + 2];
      const n = i + stride, by = ev[n] === 16 ? ev[n + 2] : 255;
      struck.set(target, { weapon, by });
      if (by === me && target !== myId) {
        const tt = hectors.get(target)?.team ?? team(target);
        if (tt) hit = tt === myTeam ? (hit ?? "mate") : "hit";
      }
      if (target === myId && by !== me && ev[n] === 16) {
        // The push points away from where it came from.
        arcs.push({ dir: new THREE.Vector3(-ev[n + 3], -ev[n + 4], -ev[n + 5]), at: clock });
        if (arcs.length > 6) arcs.shift();
      }
    }
    for (let i = 0; i < ev.length; i += stride) {
      if (ev[i] !== 4 || ev[i + 1] !== 1 || ev[i + stride] !== 17) continue; // a HECTOR destroyed, then its id
      const by = ev[i + 2], id = ev[i + stride + 1];
      const h = hectors.get(id);
      if (!h) continue;
      const s = struck.get(id);
      const weapon = s ? WEAPON[s.weapon] ?? (bomb ? "bomb" : "blast") : bomb ? "bomb" : "hazard";
      const killer = by < 255 && by < match.playerCount ? by : null;
      feedLine(killer, h.slot, weapon);
      if (killer === me && h.slot !== me) hit = h.team === myTeam ? "mate" : "kill";
      if (h.slot === me) killedBy = { slot: killer, weapon, at: clock };
    }
    if (hit) marker = { kind: hit, at: clock };
  }

  const v = new THREE.Vector3();
  /** Each frame, after the camera is placed. alive: you are; respawn: Match.player(me). */
  function update({ camera, dt, alive, player, mode, roundLeft = null, hidden = false, holdDeathCard = false }) {
    clock += dt;
    const { ctx, W, H, dpr } = over;

    const scale = over.scale;
    while (lines.length && clock - lines[0].at >= FEED_SECONDS) lines.shift();
    if (!hidden) lines.forEach((l,i) => {
      const a = Math.min(1,FEED_SECONDS-clock+l.at);
      const x = W-22*scale, y = over.top+(i*25+13)*scale;
      const w = Math.min(W*.4,290*scale);
      over.rect(x-w,y-11*scale,w,22*scale,"#03162d",.69*a,5*scale);
      if (l.mine) over.rect(x,y-11*scale,2*scale,22*scale,"#adf4ff",a);
      if (l.killer) over.text(l.killer,x-w*.66,y,15*scale,l.killerColor,"right",w*.29,a);
      over.text(l.action,x-w*.49,y,13*scale,"#bbe1fa","center",w*.30,a);
      over.text(l.victim,x-w*.32,y,15*scale,l.victimColor,"left",w*.29,a);
    });

    const cx = W / 2, cy = H / 2;
    if (alive && !hidden && marker) {
      const life = marker.kind === "kill" ? KILL_LIFE : HIT_LIFE, age = clock - marker.at;
      if (age > life) marker = null;
      else {
        const k = age / life, a = 1 - k * k;
        const kill = marker.kind === "kill";
        const rgb = kill ? "255,72,40" : marker.kind === "mate" ? "95,180,255" : "240,244,250";
        const r0 = (kill ? 9 : 8) * dpr + (kill ? 4 * dpr * k : 0), r1 = r0 + (kill ? 13 : 8) * dpr;
        ctx.lineCap = "round";
        for (let q = 0; q < 4; q++) {
          const ang = Math.PI / 4 + (q * Math.PI) / 2, c = Math.cos(ang), s = Math.sin(ang);
          ctx.beginPath();
          ctx.moveTo(cx + c * r0, cy + s * r0);
          ctx.lineTo(cx + c * r1, cy + s * r1);
          ctx.lineWidth = (kill ? 6 : 5) * dpr;
          ctx.strokeStyle = `rgba(0,0,0,${0.5 * a})`;
          ctx.stroke();
          ctx.lineWidth = (kill ? 3 : 2) * dpr;
          ctx.strokeStyle = `rgba(${rgb},${a})`;
          ctx.stroke();
        }
      }
    }
    // Where hits came from: arcs on a ring, placed by the source's direction in the view.
    if (alive && !hidden) {
      const R = Math.min(W, H) * 0.17;
      for (let i = arcs.length - 1; i >= 0; i--) {
        const age = clock - arcs[i].at;
        if (age > ARC_LIFE) { arcs.splice(i, 1); continue; }
        v.copy(arcs[i].dir).transformDirection(camera.matrixWorldInverse);
        // 0 straight ahead (the top of the ring), clockwise to the right.
        const ang = Math.atan2(v.x, -v.z) - Math.PI / 2;
        const a = Math.min(1, 1.6 * (1 - age / ARC_LIFE));
        ctx.beginPath();
        ctx.arc(cx, cy, R, ang - 0.32, ang + 0.32);
        ctx.lineCap = "butt";
        ctx.lineWidth = 9 * dpr;
        ctx.strokeStyle = `rgba(0,0,0,${0.35 * a})`;
        ctx.stroke();
        ctx.lineWidth = 5 * dpr;
        ctx.strokeStyle = `rgba(255,72,40,${0.85 * a})`;
        ctx.stroke();
      }
    } else arcs.length = 0;


    if (alive || holdDeathCard) return;
    const k=killedBy;
    let head="DESTROYED", sub="";
    if (k && k.slot!==null && k.slot!==me) {
      head="DESTROYED BY "+name(k.slot).toUpperCase();
      const p=match.player(k.slot);
      sub=k.weapon+"   ·   "+name(k.slot)+(p.hector ? " has "+p.shields.toFixed(1)+" shields left" : " is down too");
    } else if (k?.slot===me) { head="SELF DESTRUCT"; sub=k.weapon; }
    else if (k) sub=k.weapon==="bomb" ? "Caught in the blast" : k.weapon;
    const next=roundLeft>0 ? " in "+Math.floor(roundLeft/60)+":"+String(Math.floor(roundLeft%60)).padStart(2,"0") : "";
    if (player.lives===0 && mode && !k) { head="NEXT ROUND"+next.toUpperCase(); sub="You're in when it starts   ·   hold the scores key for the board"; }
    else if (player.lives===0) sub+=mode ? "   ·   Back next round"+next : "   ·   Out of lives";
    over.banner(head,sub,H*.745,"#ffaf94");
    // The keys to look around while you're down: for your first few matches only (main.js).
    if (!hidden && roamKeys()) over.text("Roam   "+roamKeys()+"   ·   Mouse",W/2,H*.745+42*scale,13*scale,"#d4efff","center",W*.8);
  }
  return { events, update };
}
