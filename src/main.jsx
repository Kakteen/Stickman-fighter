import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import Peer from "peerjs";
import "./style.css";

const W = 1280, H = 720, FLOOR = 620;
const platforms = [
  { x: 120, y: 525, w: 230, h: 16 }, { x: 420, y: 440, w: 225, h: 16 },
  { x: 760, y: 520, w: 230, h: 16 }, { x: 300, y: 340, w: 220, h: 16 },
  { x: 650, y: 245, w: 220, h: 16 }, { x: 1010, y: 400, w: 190, h: 16 },
];
const controls = [
  { left: "a", right: "d", jump: "w", punch: "f", kick: "g", guard: "s" },
  { left: "arrowleft", right: "arrowright", jump: "arrowup", punch: "1", kick: "2", guard: "arrowdown" },
];
const colors = ["#d8ff55", "#ff5577"];
const createFighter = (i, x) => ({ i, x, y: FLOOR, vx: 0, vy: 0, hp: 100, face: i ? -1 : 1, ground: true, jumps: 0, attack: null, attackTime: 0, hit: false, walk: 0, flash: 0 });
const freshWorld = (scores = [0, 0], round = 1) => ({
  fighters: [createFighter(0, 220), createFighter(1, 1060)], scores: [...scores], round, elapsed: 0,
  playing: true, result: null, matchOver: false, prev: [{}, {}],
});
const inputFor = (keys, i) => {
  const c = controls[i];
  return { left: keys.has(c.left), right: keys.has(c.right), jump: keys.has(c.jump), punch: keys.has(c.punch), kick: keys.has(c.kick), guard: keys.has(c.guard) };
};

function App() {
  const canvasRef = useRef(null), world = useRef(freshWorld()), keys = useRef(new Set());
  const mode = useRef("local"), remoteInput = useRef({}), connection = useRef(null), peer = useRef(null);
  const advanceRef = useRef(() => {});
  const [screen, setScreen] = useState("menu"), [onlineMode, setOnlineMode] = useState("local");
  const [status, setStatus] = useState("Bereit"), [room, setRoom] = useState(""), [joinCode, setJoinCode] = useState("");
  const [hud, setHud] = useState({ hp: [100, 100], scores: [0, 0], round: 1, elapsed: 0, result: null, matchOver: false, playing: true });

  const publishHud = () => {
    const w = world.current;
    setHud({ hp: w.fighters.map(f => f.hp), scores: [...w.scores], round: w.round, elapsed: w.elapsed, result: w.result, matchOver: w.matchOver, playing: w.playing });
  };
  const advance = () => {
    if (mode.current === "guest") { connection.current?.send({ type: "next" }); return; }
    const w = world.current, scores = [...w.scores], round = w.matchOver ? 1 : w.round + 1;
    world.current = freshWorld(w.matchOver ? [0, 0] : scores, round);
    publishHud();
  };
  advanceRef.current = advance;

  function hostGame() {
    setOnlineMode("host"); mode.current = "host"; setStatus("Raum wird erstellt …");
    try {
      const p = new Peer(); peer.current = p;
      p.on("open", id => { setRoom(id); setStatus("Warte auf Gegner"); });
      p.on("connection", conn => {
        connection.current = conn;
        conn.on("open", () => { setStatus("Gegner verbunden"); setScreen("game"); world.current = freshWorld(); publishHud(); });
        conn.on("data", data => {
          if (data?.type === "input") remoteInput.current = data.input;
          if (data?.type === "next") advanceRef.current();
        });
        conn.on("close", () => setStatus("Verbindung getrennt"));
      });
      p.on("error", err => setStatus("Verbindung fehlgeschlagen: " + err.type));
    } catch { setStatus("PeerJS konnte nicht gestartet werden."); }
  }
  function joinGame() {
    const code = joinCode.trim();
    if (!code) return;
    setOnlineMode("guest"); mode.current = "guest"; setStatus("Verbinde …");
    try {
      const p = new Peer(); peer.current = p;
      p.on("open", () => {
        const conn = p.connect(code, { reliable: true }); connection.current = conn;
        conn.on("open", () => { setStatus("Verbunden"); setScreen("game"); });
        conn.on("data", data => {
          if (data?.type === "state") { world.current = { ...data.state, prev: world.current.prev || [{}, {}] }; publishHud(); }
        });
        conn.on("error", () => setStatus("Verbindung fehlgeschlagen"));
        conn.on("close", () => setStatus("Verbindung getrennt"));
      });
      p.on("error", err => setStatus("Verbindung fehlgeschlagen: " + err.type));
    } catch { setStatus("PeerJS konnte nicht gestartet werden."); }
  }
  function localGame() {
    mode.current = "local"; setOnlineMode("local"); setStatus("Lokal · 2 Spieler");
    world.current = freshWorld(); publishHud(); setScreen("game");
  }
  function disconnect() {
    connection.current?.close(); peer.current?.destroy(); connection.current = null; peer.current = null;
    mode.current = "local"; setOnlineMode("local"); setRoom(""); setStatus("Bereit"); setScreen("menu");
    world.current = freshWorld(); publishHud();
  }
  async function copyRoom() {
    try { await navigator.clipboard.writeText(room); setStatus("Raumcode kopiert"); }
    catch { setStatus("Raumcode markieren und kopieren"); }
  }

  useEffect(() => {
    const down = e => {
      const k = e.key.toLowerCase();
      if (["arrowleft", "arrowright", "arrowup", "arrowdown", " "].includes(k)) e.preventDefault();
      keys.current.add(k);
    };
    const up = e => keys.current.delete(e.key.toLowerCase());
    const blur = () => keys.current.clear();
    window.addEventListener("keydown", down); window.addEventListener("keyup", up); window.addEventListener("blur", blur);
    const canvas = canvasRef.current, ctx = canvas.getContext("2d");
    let raf, last = performance.now(), lastNet = 0, lastHud = 0;
    function attack(f, type) { if (f.attackTime > 0) return; f.attack = type; f.attackTime = type === "punch" ? 280 : 420; f.hit = false; }
    function finish(winner) {
      const w = world.current; if (!w.playing) return;
      w.playing = false; w.result = winner; w.scores[winner]++; w.matchOver = w.scores[winner] >= 2;
    }
    function strike(a, d, type) {
      const dx = d.x - a.x, reach = type === "kick" ? 112 : 86;
      if (Math.abs(dx) > reach || Math.abs(d.y - a.y) > 105 || dx * a.face < 0) return;
      d.hp = Math.max(0, d.hp - (type === "kick" ? 14 : 9));
      d.vx = a.face * (type === "kick" ? 390 : 290); d.vy = type === "kick" ? -150 : -70;
      d.ground = false; d.flash = 0.18; burst(d.x, d.y - 65, colors[a.i]);
      if (d.hp <= 0) finish(a.i);
    }
    function burst(x, y, color) {
      for (let i = 0; i < 10; i++) {
        const a = Math.random() * Math.PI * 2, s = 80 + Math.random() * 200;
        particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 45, life: .45, color, size: 2 + Math.random() * 3 });
      }
    }
    let particles = [];
    function step(dt, inputs) {
      const w = world.current; if (!w.playing) return;
      w.elapsed += dt;
      for (let i = 0; i < 2; i++) {
        const f = w.fighters[i], o = w.fighters[1 - i], cur = inputs[i] || {}, prev = w.prev[i] || {};
        f.face = o.x >= f.x ? 1 : -1;
        const move = (cur.right ? 1 : 0) - (cur.left ? 1 : 0);
        f.vx = move * (cur.guard && f.attackTime <= 0 ? 105 : 255);
        if (move) f.walk += dt * 10;
        if (cur.jump && !prev.jump && (f.ground || f.jumps < 2)) { f.vy = f.jumps === 0 ? -610 : -560; f.jumps += 1; f.ground = false; }
        if (cur.punch && !prev.punch) attack(f, "punch");
        if (cur.kick && !prev.kick) attack(f, "kick");
        f.x = Math.max(70, Math.min(W - 70, f.x + f.vx * dt));
        const oldY = f.y;
        f.vy += 1500 * dt; f.y += f.vy * dt; f.ground = false;
        if (f.vy >= 0) {
          const landed = platforms.find(p => oldY <= p.y && f.y >= p.y && f.x + 22 > p.x && f.x - 22 < p.x + p.w);
          if (landed) { f.y = landed.y; f.vy = 0; f.ground = true; }
          else if (f.y >= FLOOR) { f.y = FLOOR; f.vy = 0; f.ground = true; }
        }
        if (f.ground) f.jumps = 0;
        if (f.attackTime > 0) {
          f.attackTime = Math.max(0, f.attackTime - dt * 1000);
          const active = f.attack === "punch" ? f.attackTime < 205 && f.attackTime > 115 : f.attackTime < 310 && f.attackTime > 195;
          if (active && !f.hit) { f.hit = true; strike(f, o, f.attack); }
          if (f.attackTime === 0) f.attack = null;
        }
        f.flash = Math.max(0, f.flash - dt); w.prev[i] = { ...cur };
      }
      if (w.elapsed >= 99) finish(w.fighters[0].hp >= w.fighters[1].hp ? 0 : 1);
    }
    function line(x1, y1, x2, y2, width, color) {
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineWidth = width; ctx.lineCap = "round"; ctx.strokeStyle = color; ctx.stroke();
    }
    function drawFighter(f) {
      const color = f.flash > 0 ? "#fff" : colors[f.i], bob = f.ground ? Math.sin(f.walk) * 2 : 0;
      const punch = f.attack === "punch" && f.attackTime < 225, kick = f.attack === "kick" && f.attackTime < 345;
      ctx.save(); ctx.translate(f.x, f.y + bob); ctx.scale(f.face, 1);
      ctx.shadowColor = color; ctx.shadowBlur = 17; ctx.globalAlpha = .26;
      ctx.beginPath(); ctx.ellipse(0, 2, 34, 7, 0, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill(); ctx.globalAlpha = 1; ctx.shadowBlur = 0;
      const sy = -88, hy = -48, stride = f.ground ? Math.sin(f.walk) * 12 : 0;
      line(-4, hy, -9 + stride, -4, 7, color); line(-9 + stride, -4, -15 + stride, -2, 5, color);
      if (kick) { line(4, hy, 24, -45, 7, color); line(24, -45, 70, -58, 7, color); line(70, -58, 78, -56, 5, color); }
      else { line(4, hy, 12 - stride, -5, 7, color); line(12 - stride, -5, 18 - stride, -2, 5, color); }
      line(0, sy, 0, hy, 8, color);
      if (punch) { line(0, sy, 14, -82, 6, color); line(14, -82, 54, -80, 6, color); }
      else { line(0, sy, 13, -74, 6, color); line(13, -74, 21, -62, 5, color); line(0, sy, -14, -76, 6, color); line(-14, -76, -21, -63, 5, color); }
      ctx.beginPath(); ctx.arc(0, -116, 14, 0, Math.PI * 2); ctx.fillStyle = "#11131b"; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = color; ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -116, 3, 0, Math.PI * 2); ctx.fillStyle = color; ctx.shadowColor = color; ctx.shadowBlur = 8; ctx.fill(); ctx.restore();
    }
    function draw() {
      ctx.clearRect(0, 0, W, H);
      const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#1c2131"); bg.addColorStop(1, "#11141b");
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 16; i++) {
        const x = i * 90 + 18, h = 35 + (i * 37 % 85); ctx.fillStyle = i % 2 ? "#202433" : "#252a3b"; ctx.fillRect(x, FLOOR - h, 51, h);
        ctx.fillStyle = "#d8ff55"; ctx.globalAlpha = .12;
        for (let yy = FLOOR - h + 10; yy < FLOOR - 8; yy += 13) for (let xx = x + 8; xx < x + 45; xx += 13) ctx.fillRect(xx, yy, 4, 3);
      }
      ctx.globalAlpha = 1; ctx.strokeStyle = "#343b4d"; ctx.lineWidth = 1;
      for (let i = 0; i < 13; i++) { ctx.beginPath(); ctx.moveTo(W / 2, FLOOR - 220); ctx.lineTo(i * 80, FLOOR); ctx.stroke(); }
      for (let j = 0; j < 4; j++) { const y = 360 + j * j * 9; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      ctx.fillStyle = "#252a36"; ctx.fillRect(0, FLOOR, W, H - FLOOR); ctx.fillStyle = "#d8ff55"; ctx.globalAlpha = .65; ctx.fillRect(0, FLOOR, W, 2); ctx.globalAlpha = 1;
      ctx.setLineDash([6, 10]); ctx.strokeStyle = "#555b68"; ctx.beginPath(); ctx.moveTo(W / 2, FLOOR - 250); ctx.lineTo(W / 2, FLOOR); ctx.stroke(); ctx.setLineDash([]);
      for (const p of platforms) {
        ctx.fillStyle = "#303747"; ctx.fillRect(p.x, p.y, p.w, p.h);
        ctx.fillStyle = "#d8ff55"; ctx.globalAlpha = .78; ctx.fillRect(p.x, p.y, p.w, 3); ctx.globalAlpha = 1;
        ctx.strokeStyle = "#626a7d"; ctx.strokeRect(p.x, p.y, p.w, p.h);
      }
      world.current.fighters.forEach(drawFighter);
      for (const p of particles) { ctx.globalAlpha = Math.max(0, p.life / .45); ctx.fillStyle = p.color; ctx.fillRect(p.x, p.y, p.size, p.size); }
      ctx.globalAlpha = 1;
    }
    function loop(now) {
      const dt = Math.min(.033, (now - last) / 1000 || 0); last = now;
      const currentMode = mode.current;
      if (screen === "game" && (currentMode === "local" || currentMode === "host")) {
        const local = inputFor(keys.current, 0), remote = currentMode === "local" ? inputFor(keys.current, 1) : remoteInput.current;
        step(dt, [local, remote]);
      } else if (screen === "game" && currentMode === "guest") {
        connection.current?.send({ type: "input", input: inputFor(keys.current, 1) });
      }
      if (currentMode === "host" && connection.current?.open && now - lastNet > 70) {
        const w = world.current; connection.current.send({ type: "state", state: { fighters: w.fighters, scores: w.scores, round: w.round, elapsed: w.elapsed, playing: w.playing, result: w.result, matchOver: w.matchOver } }); lastNet = now;
      }
      for (const p of particles) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 450 * dt; }
      particles = particles.filter(p => p.life > 0); draw();
      if (now - lastHud > 120) { publishHud(); lastHud = now; }
      raf = requestAnimationFrame(loop);
    }
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", blur); };
  }, [screen]);

  const clock = `${String(Math.floor(hud.elapsed / 60)).padStart(2, "0")}:${String(Math.floor(hud.elapsed % 60)).padStart(2, "0")}`;
  const winner = hud.result === null ? "" : hud.result === 0 ? "NEON" : "RIOT";
  const continueRound = () => advanceRef.current();

  return <main className="app">
    <header className="topline"><div className="brand">STICK<span>MAN</span> FIGHTER</div><div className="local-tag"><i /> {screen === "game" && onlineMode !== "local" ? "ONLINE · P2P" : "LOCAL ARENA"}</div></header>
    <section className="cabinet">
      <div className="hud">
        <div className="player"><div className="name-row"><span className="name p1">NEON</span><span className="subname">{onlineMode === "guest" ? "SPIELER 02" : "SPIELER 01"}</span></div><div className="bar"><div className="fill" style={{ width: hud.hp[0] + "%" }} /></div><div className="score">SIEGE&nbsp; {hud.scores[0]}</div></div>
        <div className="versus"><div className="round">RUNDE {hud.round}</div><div className="timer">{clock}</div></div>
        <div className="player right"><div className="name-row"><span className="name p2">RIOT</span><span className="subname">{onlineMode === "host" ? "SPIELER 02" : "SPIELER 02"}</span></div><div className="bar"><div className="fill p2fill" style={{ width: hud.hp[1] + "%" }} /></div><div className="score">SIEGE&nbsp; {hud.scores[1]}</div></div>
      </div>
      <div className="stage">
        <canvas ref={canvasRef} width={W} height={H} />
        {screen === "menu" && <div className="overlay"><div className="modal">
          <div className="eyebrow">STICKMAN DUELL · 2D</div><h1>ARE YOU<br/>READY?</h1>
          <p>Ein eigenes Strichmännchen-Duell im Neon-Dojo. Kämpfe lokal an einer Tastatur oder verbinde dich online per Raumcode.</p>
          <div className="menu-actions"><button className="primary" onClick={localGame}>LOKAL SPIELEN</button></div>
          <div className="online-box"><div className="online-title">ONLINE 1 VS 1</div>
            <button className="secondary" onClick={hostGame}>RAUM ERSTELLEN</button>
            {room && <div className="room-code"><span>{room}</span><button onClick={copyRoom}>KOPIEREN</button></div>}
            <div className="join-row"><input value={joinCode} onChange={e => setJoinCode(e.target.value)} placeholder="Raumcode eingeben" aria-label="Raumcode" /><button className="secondary" onClick={joinGame}>BEITRETEN</button></div>
            <div className="status">{status}</div>
          </div>
          <div className="controls-intro"><b>NEON</b> A/D bewegen · W Doppelsprung · F Schlag · G Tritt<br/><b>RIOT</b> ←/→ bewegen · ↑ Doppelsprung · 1 Schlag · 2 Tritt</div>
        </div></div>}
        {screen === "game" && !hud.playing && <div className="overlay"><div className="modal"><div className="eyebrow">{hud.matchOver ? "MATCH GEWONNEN" : "RUNDE VORBEI"}</div><h2 className={hud.result === 0 ? "winner lime" : "winner pink"}>{winner} {hud.matchOver ? "GEWINNT!" : "PUNKT!"}</h2><p>{hud.matchOver ? "Die Arena gehört dir. Zeit für eine Revanche?" : "Eine Runde Vorsprung. Der nächste Kampf entscheidet."}</p><button className="primary" onClick={continueRound}>{hud.matchOver ? "REVANCHE" : "WEITERKÄMPFEN"} →</button></div></div>}
      </div>
      <div className="bottom"><div className="controls"><b>A</b><b>D</b> BEWEGEN · <b>W</b> SPRINGEN<br/><b>F</b> SCHLAG · <b>G</b> TRITT</div><div className="hint">BEST OF 3 · FAIR PLAY</div><div className="controls right"><b>←</b><b>→</b> BEWEGEN · <b>↑</b> SPRINGEN<br/><b>1</b> SCHLAG · <b>2</b> TRITT</div><button className="reset" onClick={disconnect}>↻ ZUM MENÜ</button></div>
    </section>
    <footer className="footer"><span>STICKMAN FIGHTER — LOCAL ARENA</span><span>NO DOWNLOAD · JUST FIGHT</span></footer>
  </main>;
}

createRoot(document.getElementById("root")).render(<App />);
