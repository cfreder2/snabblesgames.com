// Message history, score table and transient pilot prompts in the GPU HUD.
import { timeText } from "./flight.js";

// The game's mode 0 is "no mode": a mission, or (a multiplayer level with no game) everyone
// for themselves with no end.
const modes = ["FREE-FOR-ALL", "HOLD THE FLAG", "DEMOLITION", "DEATHMATCH", "CAPTURE THE FLAG"];
/** The scoreboard's heading for a game mode (gs.mode; 0 when none) on a level of `kind`. */
export const modeTitle = (mode, kind, teams = true) => (mode === 0 && kind === "mission" ? "MISSION" : mode === 3 && !teams ? "FREE-FOR-ALL" : modes[mode] ?? "");
const white="#ecfaff", ice="#8adfff";
export function buildModernHud(d, { match, me, teamColor, kind = "multiplayer" }) {
  let clock=0;
  const messages=[], bright=new Map();
  function line(value) {
    messages.push({value:String(value),at:clock});
    if (messages.length>3) messages.shift();
  }
  function update(o) {
    clock+=o.dt;
    while (messages.length && clock-messages[0].at>6) messages.shift();
    const {W,H,scale:s}=d;
    if (o.hidden) return false;
    if (!o.classic) messages.forEach(({value,at},i)=>{
      const a=Math.min(1,(6-clock+at)*2);
      const y=H-(34+21*(messages.length-i-1))*s;
      d.rect(23*s,y-6*s,2*s,12*s,ice,.85*a);
      d.text(value,32*s,y,16*s,white,"left",W*.4,a);
    });
    const {gs,roster}=o;
    const score=o.scoresHeld || (gs && gs.phase!==0) || o.over;
    if (!score) return false;
    const dm=gs?.mode===3, teams=gs && (!dm || gs.teams);
    const mine=match.player(me).team;
    const players=[...roster].sort((a,b)=>(dm ? b.frags-a.frags || a.deaths-b.deaths : b.score-a.score || b.kills-a.kills) || a.slot-b.slot);
    const groups=teams ? [mine,3-mine].map(t=>players.filter(p=>p.team===t)) : [players];
    if (!teams && players.length>10) groups.push(players.splice(Math.ceil(players.length/2)));
    const maxRows=Math.max(...groups.map(g=>g.length));
    const u=Math.min(s,W/(groups.length*386+32),(H*.49-d.bottom*.25)/(maxRows*24+108));
    const w=groups.length*386*u, x=(W-w)/2, y=H*.34;
    const height=(maxRows*24+108)*u;
    d.plate(x-10*u,y,w+20*u,height,ice,.95);
    const mode=gs?.mode??0;
    const title=gs?.phase===2||o.over ? "MATCH OVER" : mode===2 ? "ROUND "+gs.round+(gs.phase===1?" OVER":"") : modeTitle(mode,kind,!!gs?.teams);
    d.text(match.levelName,x+16*u,y+23*u,21*u,ice,"left",w*.44);
    d.text(title+"   /   "+timeText(gs?.left??o.hud.time),x+w-12*u,y+23*u,19*u,white,"right",w*.49);
    groups.forEach((group,index)=>{
      const t=index ? 3-mine : mine, left=x+(index*386+16)*u;
      const col=(txt,dx,dy,color=white,align="right",max=53,size=16)=>d.text(txt,left+dx*u,y+dy*u,size*u,color,align,max*u);
      if (teams) {
        const tally=mode===1 ? Math.floor(gs.held[t])+" / "+Math.round(gs.target)+" s" : dm ? gs.frags[t]+" FRAGS" : gs.wins[t]+(mode===4?" CAPTURES":" ROUNDS");
        col((t===1?"COBALT":"EMBER")+(t===mine?"   /   YOU":""),0,50,teamColor(t),"left",145,18);
        col(tally+"   ·   "+group.reduce((sum,p)=>sum+p.score,0)+" PTS",351,50,ice,"right",197);
      }
      col("PILOT",18,73,ice,"left");
      col(dm?"FRAGS":"SCORE",230,73,ice); col("KILLS",289,73,ice); col("DEATHS",351,73,ice);
      group.forEach((p,i)=>{
        const dy=96+i*24;
        if (p.slot===me) d.rect(left-5*u,y+(dy-10)*u,362*u,21*u,"#3572ac",.55,4*u);
        d.rect(left,y+(dy-5)*u,9*u,10*u,bright.get(p.slot)>clock?white:p.color);
        col(p.name,18,dy,p.down?"#87a3bc":white,"left",145);
        col(dm?p.frags:p.score,230,dy); col(p.kills,289,dy); col(p.deaths,351,dy);
      });
    });
    return true;
  }
  return {line,update,brighten:slot=>bright.set(slot,clock+1)};
}

export function prompts(d,{help,controls,grab,warning,message,out,stats,status,shoulder,clock,protect=0,protectHint=false}) {
  const {W,H,scale:s,ctx}=d;
  if (shoulder) {
    ctx.beginPath(); ctx.arc(W/2,H/2,3,0,Math.PI*2);
    ctx.fillStyle=white; ctx.fill(); ctx.strokeStyle="#06172c"; ctx.lineWidth=1; ctx.stroke();
  }
  if (out>0) {
    const n=Math.ceil(out);
    d.banner("OUT OF BOUNDS",n<=3 ? "SELF DESTRUCT IN "+n : "Return to the arena",H*.27,"#ff845a");
  } else if (message) {
    const [title,...lines]=message.split("\n");
    d.banner(title,lines.join("   ·   "),H*.3,warning && Math.sin(clock*12)>0?"#ff684c":white);
  }
  // Just come in: weapons can't hurt you until it runs out (it starts when you step off the
  // spawn pad) or you fire.
  if (protect && !help && !(out>0)) {
    d.text(protect===true ? "SPAWN PROTECTION" : "SPAWN PROTECTION   "+Math.ceil(protect),W/2,H*.66,15*s,"#9dffc8","center",W*.6);
    // How it works: for your first few matches only (main.js NEWCOMER).
    if (protectHint) d.text("counts down once you step off your spawn  ·  firing ends it",W/2,H*.66+18*s,12*s,"#b8d7ed","center",W*.6);
  }
  if (grab && !help) d.text("Click to capture the mouse    ·    Esc for menu",W/2,H*.58,15*s,"#b8d7ed","center",W*.62);
  if (stats) d.text(stats,W-10,H-10,13,"#bceaff","right",W-20);
  if (status) status.split("\n").forEach((v,i)=>d.text(v,12,d.top+(i+1)*17,14,white,"left",W*.65));
  if (help) {
    const rows=controls(), line=Math.min(23*s,H*.84/(rows.length+2));
    const w=Math.min(970*s,W*.94),h=line*(rows.length+2),x=(W-w)/2,y=(H-h)/2;
    d.plate(x,y,w,h,ice,.98);
    d.text("CONTROLS",W/2,y+line,line*.9,ice,"center");
    rows.forEach(([key,value],i)=>{
      d.text(key,x+w*.27,y+(i+2)*line,line*.76,ice,"right",w*.24);
      d.text(value,x+w*.29,y+(i+2)*line,line*.73,white,"left",w*.68);
    });
  }
}
