// A steady beat for web/net.js heartbeat(): a Worker's timers keep their pace in a hidden or
// covered tab, where the page's own timers are slowed and requestAnimationFrame stops.
let timer = null;
onmessage = (e) => {
  clearInterval(timer);
  timer = setInterval(() => postMessage(0), Math.max(4, Number(e.data) || 16));
};
