// Objective state and projected markers share the in-game display. Keep current
// positions private for enemy bomb carriers, even when drawing offscreen arrows.
import { project, edgeArrow, label } from "./marks.js";
import { deathmatch } from "./deathmatch.js";
import { flagMarks, flagIcon, flagState } from "./ctf.js";
import { FLAG_HEX } from "./holdflag.js";
import { timeText } from "./flight.js";

const SITE_RGB = "217,166,50", FUSE_RGB = "255,106,77";
export function buildObjective(display, { match, me, teamColor }) {
  const gs0 = match.game();
  const sites = gs0.sites.map((s, n) => {
    const name = match.siteName(n) || "";
    const head = name.split(",")[0].trim();
    return {
      letter: head.length && head.length <= 2 ? head.toUpperCase() : String.fromCharCode(65 + n),
      at: [(s.min[0] + s.max[0]) / 2, s.min[1] + 3.2, (s.min[2] + s.max[2]) / 2],
      min: s.min, max: s.max,
    };
  });
  const siteOf = (p) => sites.find((s) => p[0] >= s.min[0] && p[0] <= s.max[0] && p[2] >= s.min[2] && p[2] <= s.max[2]);
  const siteList = sites.map((s) => s.letter).join(" or ");
  const rounds = Math.max(1, 2 * gs0.toWin - 1);


  let tickNow=0, cardUntil=-1, lastRound=-1, lastAttack=-1, home=gs0.item.slice(), intro="";
  let ending=false;
  function update({camera, gs, hectors, tick, bottom, hidden, roster}) {
    tickNow=tick;
    ending=gs?.phase===2;
    if (hidden) return;
    if (!gs?.mode) {
      const player = roster.find(p => p.slot === me);
      if (!player || display.bottom) return;
      const s = display.scale, w = Math.min(display.W * .48, 256*s);
      const x = display.W - w - 24*s, y = display.H - 56*s;
      const mission = match.mission;
      const title = mission === "running" ? match.levelName : "MISSION " + mission.toUpperCase();
      display.plate(x,y,w,32*s,"#86dbff");
      display.text(title,x+15*s,y+16*s,15*s,"#86dbff","left",w*.55);
      // A mission scored by markers (Training Grounds' 'A's) counts them, not points.
      const goal = match.goal;
      const tally = goal ? "A  " + goal.got + " / " + goal.of : player.score + " PTS";
      display.text(tally,x+w-14*s,y+16*s,16*s,goal && goal.got >= goal.of ? "#9dffb0" : "#effaff","right",w*.33);
      return;
    }
    const {ctx,W,H,dpr}=display;
    const team=match.player(me).team===2 ? 2 : 1, foe=3-team;
    const name=slot=>slot===me ? "You" : match.playerName(slot);
    const inset={l:34,r:34,t:Math.max(42,display.top),b:bottom+93};
    const state = {
      first:[gs.wins[team],teamColor(team)], second:[gs.wins[foe],teamColor(foe)],
      clock:ending ? "END" : gs.overtime ? (gs.mode===3 ? "SUDDEN DEATH" : "OVERTIME") : gs.left>0 ? timeText(gs.left) : "",
      urgent:gs.overtime || (gs.left>0 && gs.left<=10),
    };
    if (gs.mode===3) {
      Object.assign(state, deathmatch(gs,roster,me,teamColor));
    } else if (gs.mode===4) {
      state.title="CAPTURE";
      state.goal=gs.captures ? "OF "+gs.captures : "";
      state.detail=flagState(gs,team,me,name);
      flagMarks({camera,gs,hectors,ctx,W,H,dpr,inset,hidden,team,teamColor,me});
    } else if (gs.mode===1) {
      state.title="HOLD FLAG";
      state.accent=FLAG_HEX;
      state.first[0]=Math.floor(gs.held[team]);
      state.second[0]=Math.floor(gs.held[foe]);
      state.goal="/ "+Math.round(gs.target)+" s";
      state.detail=gs.carrier===me ? "You have the flag" : gs.carrier<255 ? name(gs.carrier)+" has the flag" : "Flag loose";
      state.progress=gs.target>0 ? gs.held[team]/gs.target : 0;
      holdTheFlag(gs,camera,hectors,ctx,W,H,dpr,inset);
    } else if (gs.mode===2) {
      const attack=team===gs.attack;
      state.title=attack ? "ATTACK" : "DEFEND";
      state.accent=teamColor(team);
      state.goal="R "+gs.round+"/"+rounds;
      if (gs.phase===0 && gs.round!==lastRound) {
        const swap=lastAttack>0 && lastAttack!==gs.attack;
        intro=(swap ? "Sides changed   ·   " : "") + (attack ? "Plant the bomb at " : "Defend ") + siteList;
        lastAttack=gs.attack; lastRound=gs.round; home=gs.item.slice(); cardUntil=tick+156;
      }
      if (tick<cardUntil && gs.phase===0) display.banner("ROUND "+gs.round+"   /   "+state.title,intro,H*.22);
      if (gs.phase!==0) {
        state.detail="Round over";
      } else if (gs.planted) {
        const site=siteOf(gs.item);
        state.detail="BOMB PLANTED"+(site?"   /   "+site.letter:"")+(gs.defuse>0?"   ·   Defusing":"");
        state.progress=gs.defuse;
        state.urgent=true;
      } else if (gs.carrier<255) {
        state.detail=(gs.carrier===me ? "You have the bomb" : name(gs.carrier)+" has the bomb")+(gs.plant>0?"   ·   Planting":"");
        state.progress=gs.plant;
      } else state.detail=Math.hypot(gs.item[0]-home[0],gs.item[2]-home[2])<.5 ? "Bomb at spawn" : "Bomb dropped";
      bombMarks(gs,camera,hectors,ctx,W,H,dpr,inset,team);
    }
    if (ending) {
      state.detail=state.result ?? (gs.winner===team ? "VICTORY" : gs.winner===foe ? "DEFEAT" : "DRAW");
      const why=gs.mode===3 ? ["","Frag limit","Time limit","Sudden death expired"][gs.ended]
        : gs.mode===4 ? (gs.captures && Math.max(...gs.wins)>=gs.captures ? "Capture limit" : "Time limit") : "";
      if (why) state.detail+="   ·   "+why;
    }
    display.mode(state);
  }

  function bombMarks(gs,camera,hectors,ctx,W,H,dpr,inset,team) {
    const planted = gs.planted ? siteOf(gs.item) : null;
    for (const s of sites) {
      const p = project(camera, s.at[0], s.at[1], s.at[2], W, H, inset);
      const hot = planted === s;
      const rgb = hot ? FUSE_RGB : SITE_RGB;
      if (p.on) {
        // Near enough to stand in, it only gets in the way.
        const a = p.d < 10 ? Math.max(0, (p.d - 4) / 6) : 0.9;
        if (a <= 0) continue;
        box(ctx, p.x, p.y, 9 * dpr, rgb, a, dpr);
        label(ctx, s.letter, p.x, p.y + 0.5 * dpr, 11, "16,12,4", a, dpr, "700");
        label(ctx, `${Math.round(p.d)} m`, p.x, p.y + 17 * dpr, 9, "220,228,240", a * 0.85, dpr);
      } else {
        edgeArrow(ctx, p.x, p.y, p.angle, 14 * dpr, rgb, 0.85, dpr);
        const lx = p.x - Math.cos(p.angle) * 17 * dpr, ly = p.y - Math.sin(p.angle) * 17 * dpr;
        label(ctx, s.letter, lx, ly, 11, rgb, 0.95, dpr, "700");
      }
    }
    // The bomb: on the ground, planted, or carried by your own team (not by you).
    if (gs.phase === 0) {
      let at = null;
      if (gs.carrier < 255) {
        if (gs.carrier !== me && match.player(gs.carrier).team === team) {
          const h = [...hectors.values()].find((x) => x.slot === gs.carrier);
          if (h) at = [h.x, h.y + h.eye + 1.0, h.z];
        }
      } else at = [gs.item[0], gs.item[1] + (gs.planted ? 1.4 : 1.1), gs.item[2]];
      if (at) {
        const p = project(camera, at[0], at[1], at[2], W, H, inset);
        const rgb = gs.planted ? FUSE_RGB : "233,238,246";
        const blink = gs.planted && gs.left < 10 ? 0.55 + 0.45 * Math.cos(tickNow / 5) : 1;
        if (p.on) {
          bombIcon(ctx, p.x, p.y, 7 * dpr, rgb, 0.95 * blink, dpr);
          label(ctx, gs.planted ? timeText(gs.left) : `${Math.round(p.d)} m`, p.x, p.y + 16 * dpr, 9, rgb, 0.9, dpr);
        } else if (gs.planted || gs.carrier === 255) {
          edgeArrow(ctx, p.x, p.y, p.angle, 12 * dpr, rgb, 0.8 * blink, dpr);
          bombIcon(ctx, p.x - Math.cos(p.angle) * 16 * dpr, p.y - Math.sin(p.angle) * 16 * dpr, 5 * dpr, rgb, 0.9 * blink, dpr);
        }
      }
    }
  }

  const FLAG_RGB="255,200,58";
  function holdTheFlag(gs,camera,hectors,ctx,W,H,dpr,inset) {
    if (gs.phase!==0 || gs.carrier===me) return;
    let at = null;
    if (gs.carrier < 255) {
      const h = [...hectors.values()].find((x) => x.slot === gs.carrier);
      if (h) at = [h.x, h.y + h.eye + 1.4, h.z];
    } else at = [gs.item[0], gs.item[1] + 3.6, gs.item[2]];
    if (!at) return;
    const p = project(camera, at[0], at[1], at[2], W, H, inset);
    if (p.on) {
      const al = p.d < 8 ? Math.max(0, (p.d - 3) / 5) : 0.95;
      if (al <= 0) return;
      flagIcon(ctx, p.x, p.y, 8 * dpr, FLAG_RGB, al, dpr);
      label(ctx, `${Math.round(p.d)} m`, p.x, p.y + 17 * dpr, 9, FLAG_RGB, al * 0.9, dpr);
    } else {
      edgeArrow(ctx, p.x, p.y, p.angle, 13 * dpr, FLAG_RGB, 0.9, dpr);
      label(ctx, "FLAG", p.x - Math.cos(p.angle) * 18 * dpr, p.y - Math.sin(p.angle) * 18 * dpr, 10, FLAG_RGB, 0.95, dpr, "700");
    }
  }

  return { update, cardShowing:()=>tickNow<cardUntil || ending, siteOf, sites };
}

function box(ctx, x, y, s, rgb, a, dpr) {
  ctx.beginPath();
  ctx.rect(x - s, y - s, 2 * s, 2 * s);
  ctx.lineWidth = 3 * dpr;
  ctx.strokeStyle = `rgba(0,0,0,${0.5 * a})`;
  ctx.stroke();
  ctx.fillStyle = `rgba(${rgb},${0.85 * a})`;
  ctx.fill();
}

/** The bomb: a small case with a band, as main.js models it. */
function bombIcon(ctx, x, y, s, rgb, a, dpr) {
  ctx.beginPath();
  ctx.rect(x - s, y - s * 0.6, 2 * s, 1.2 * s);
  ctx.lineWidth = 3 * dpr;
  ctx.strokeStyle = `rgba(0,0,0,${0.55 * a})`;
  ctx.stroke();
  ctx.fillStyle = `rgba(${rgb},${a})`;
  ctx.fill();
  ctx.fillStyle = `rgba(16,12,4,${0.8 * a})`;
  ctx.fillRect(x - s, y - s * 0.12, 2 * s, s * 0.24);
  ctx.beginPath();
  ctx.arc(x, y - s * 0.85, s * 0.28, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(${rgb},${a})`;
  ctx.fill();
}
