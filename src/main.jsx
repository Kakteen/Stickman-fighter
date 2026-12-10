import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import Peer from "peerjs";
import "./style.css";

const W = 2560, H = 1440, FLOOR = 1240;
// At a 2 m character height, the closest platform edges keep about 1 m of clearance.
const platforms = [
  { x: 80, y: 1020, w: 240, h: 20 }, { x: 380, y: 800, w: 240, h: 20 },
  { x: 690, y: 1020, w: 240, h: 20 }, { x: 990, y: 800, w: 240, h: 20 },
  { x: 1300, y: 1020, w: 240, h: 20 }, { x: 1600, y: 800, w: 240, h: 20 },
  { x: 1910, y: 1020, w: 240, h: 20 }, { x: 2220, y: 800, w: 240, h: 20 },
  { x: 1960, y: 580, w: 240, h: 20 }, { x: 1450, y: 580, w: 240, h: 20 },
  { x: 940, y: 580, w: 240, h: 20 }, { x: 430, y: 580, w: 240, h: 20 },
  { x: 100, y: 360, w: 240, h: 20 }, { x: 780, y: 360, w: 240, h: 20 },
  { x: 1460, y: 360, w: 240, h: 20 }, { x: 2140, y: 360, w: 240, h: 20 },
];
const DEFAULT_CONTROLS = [
  { left: "a", right: "d", jump: "w", punch: "8", kick: "9", crouch: "s" },
  { left: "a", right: "d", jump: "w", punch: "8", kick: "9", crouch: "s" },
];
const DEFAULT_LOCAL_CONTROLS = [
  { left: "a", right: "d", jump: "w", punch: "1", kick: "2", crouch: "s" },
  { left: "arrowleft", right: "arrowright", jump: "arrowup", punch: "8", kick: "9", crouch: "arrowdown" },
];
function loadLocalControlBindings() {
  try {
    const saved = JSON.parse(window.localStorage.getItem("stickman-fighter-local-controls"));
    if (Array.isArray(saved) && saved.length === 2) {
      return DEFAULT_LOCAL_CONTROLS.map((defaults, player) => Object.fromEntries(
        Object.keys(defaults).map(action => [action, typeof saved[player]?.[action] === "string" ? saved[player][action] : defaults[action]])
      ));
    }
  } catch {}
  return DEFAULT_LOCAL_CONTROLS.map(player => ({ ...player }));
}
const controlActions = [
  { key: "left", label: "Links bewegen" }, { key: "right", label: "Rechts bewegen" },
  { key: "jump", label: "Springen" }, { key: "punch", label: "Schlagen" },
  { key: "kick", label: "Treten" }, { key: "crouch", label: "Ducken" },
];
const movementActions = controlActions.filter(action => ["left", "right", "jump", "crouch"].includes(action.key));
const attackActions = controlActions.filter(action => ["punch", "kick"].includes(action.key));
const formatCooldown = value => Math.max(0.1, Math.ceil(value * 10) / 10).toFixed(1);
const formatBinding = key => ({ arrowleft: "←", arrowright: "→", arrowup: "↑", arrowdown: "↓", " ": "LEERTASTE" }[key] ?? key.toUpperCase());
const cloneDefaultControls = () => DEFAULT_CONTROLS.map(player => ({ ...player }));
function loadControlBindings() {
  try {
    const saved = JSON.parse(window.localStorage.getItem("stickman-fighter-controls"));
    if (Array.isArray(saved) && saved.length === 2) {
      return DEFAULT_CONTROLS.map((defaults, player) => Object.fromEntries(
        Object.keys(defaults).map(action => [action, typeof saved[player]?.[action] === "string" ? saved[player][action] : defaults[action]])
      ));
    }
  } catch {}
  return cloneDefaultControls();
}
const minecraftColors = [
  { name: "Weiß", hex: "#F9FFFE" }, { name: "Orange", hex: "#F9801D" },
  { name: "Magenta", hex: "#C74EBD" }, { name: "Hellblau", hex: "#3AB3DA" },
  { name: "Gelb", hex: "#FED83D" }, { name: "Hellgrün", hex: "#80C71F" },
  { name: "Pink", hex: "#F38BAA" }, { name: "Grau", hex: "#474F52" },
  { name: "Hellgrau", hex: "#9D9D97" }, { name: "Türkis", hex: "#169C9C" },
  { name: "Violett", hex: "#8932B8" }, { name: "Blau", hex: "#3C44AA" },
  { name: "Braun", hex: "#835432" }, { name: "Grün", hex: "#5E7C16" },
  { name: "Rot", hex: "#B02E26" }, { name: "Schwarz", hex: "#1D1D21" },
];
const defaultColorIndices = [5, 14];
const defaultHeadbandColorIndices = [4, 4];
const defaultPlayerNames = ["NEON", "RIOT"];
const normalizePlayerName = (name, fallback) => String(name ?? "").replaceAll("\n", " ").replaceAll("\r", " ").trim().slice(0, 16) || fallback;
const fighterColor = f => minecraftColors[f.colorIndex ?? defaultColorIndices[f.i]].hex;
const createRoomCode = () => String(Math.floor(100000 + Math.random() * 900000));
const createFighter = (i, x, colorIndex = defaultColorIndices[i], name = defaultPlayerNames[i], headbandColorIndex = defaultHeadbandColorIndices[i]) => ({ i, colorIndex, headbandColorIndex, name, x, y: FLOOR, vx: 0, vy: 0, hp: 200, face: i ? -1 : 1, ground: true, jumps: 0, airTime: 0, landTime: 0, takeoffTime: 0, doubleJumpTime: 0, crouch: false, crouchAmount: 0, attack: null, attackTime: 0, attackDuration: 0, punchCooldown: 0, kickCooldown: 0, damageFreeTime: 0, ropeLaunchDirection: 0, ropeLaunchDistance: 0, hit: false, walk: 0, flash: 0 });
const freshWorld = (scores = [0, 0], round = 1, colorIndices = defaultColorIndices, names = defaultPlayerNames, headbandColorIndices = defaultHeadbandColorIndices) => ({
  fighters: [createFighter(0, 320, colorIndices[0], names[0], headbandColorIndices[0]), createFighter(1, 2240, colorIndices[1], names[1], headbandColorIndices[1])], scores: [...scores], round, elapsed: 0,
  playing: true, result: null, matchOver: false, prev: [{}, {}],
});
const inputFor = (keys, i, bindings, spaceJump = true) => {
  const c = bindings[i];
  return { left: keys.has(c.left), right: keys.has(c.right), jump: keys.has(c.jump) || (spaceJump && keys.has(" ")), punch: keys.has(c.punch), kick: keys.has(c.kick), crouch: keys.has(c.crouch) };
};

function App() {
  const canvasRef = useRef(null), world = useRef(freshWorld()), keys = useRef(new Set());
  const mode = useRef("local"), remoteInput = useRef({}), connection = useRef(null), peer = useRef(null), directoryPeer = useRef(null);
  const advanceRef = useRef(() => {});
  const [screen, setScreen] = useState("menu"), [onlineMode, setOnlineMode] = useState("local");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [selectedColors, setSelectedColors] = useState(defaultColorIndices), [selectedHeadbandColors, setSelectedHeadbandColors] = useState(defaultHeadbandColorIndices), [colorPlayer, setColorPlayer] = useState(0), [colorTarget, setColorTarget] = useState("character");
  const [controlBindings, setControlBindings] = useState(loadControlBindings);
  const controlBindingsRef = useRef(controlBindings);
  const [localControlBindings, setLocalControlBindings] = useState(loadLocalControlBindings);
  const localControlBindingsRef = useRef(localControlBindings);
  const [settingsPlayer, setSettingsPlayer] = useState(0), [bindingCapture, setBindingCapture] = useState(null);
  const bindingCaptureRef = useRef(null);
  const [settingsMessage, setSettingsMessage] = useState("");
  const [playerName, setPlayerName] = useState("");
  const [rooms, setRooms] = useState([]);
  const [arenaChoice, setArenaChoice] = useState(0);
  const [botDifficulty, setBotDifficulty] = useState("mittel");
  const [localReturnScreen, setLocalReturnScreen] = useState("localMenu"), [arenaReturnScreen, setArenaReturnScreen] = useState("online"), [settingsReturnScreen, setSettingsReturnScreen] = useState("online");
  const [readyFlags, setReadyFlags] = useState([false, false]), readyRef = useRef([false, false]);
  const [rematchVotes, setRematchVotes] = useState([false, false]), rematchRef = useRef([false, false]);
  const [status, setStatus] = useState("Bereit"), [room, setRoom] = useState(""), [joinCode, setJoinCode] = useState("");
  const [hud, setHud] = useState({ hp: [200, 200], colorIndices: defaultColorIndices, scores: [0, 0], round: 1, elapsed: 0, result: null, matchOver: false, playing: true, names: defaultPlayerNames, attackCooldowns: [{ punch: 0, kick: 0 }, { punch: 0, kick: 0 }] });

  const saveControls = next => {
    controlBindingsRef.current = next;
    setControlBindings(next);
    try { window.localStorage.setItem("stickman-fighter-controls", JSON.stringify(next)); } catch {}
  };
  const saveLocalControls = next => {
    localControlBindingsRef.current = next;
    setLocalControlBindings(next);
    try { window.localStorage.setItem("stickman-fighter-local-controls", JSON.stringify(next)); } catch {}
  };
  const beginBindingCapture = (player, action, scope = "online") => {
    keys.current.clear();
    bindingCaptureRef.current = { player, action, scope };
    setBindingCapture({ player, action, scope });
    setSettingsMessage("Taste drücken · Esc bricht ab");
  };
  const resetControls = () => {
    bindingCaptureRef.current = null; setBindingCapture(null);
    const defaults = cloneDefaultControls(); saveControls(defaults); setSettingsMessage("Standardsteuerung wiederhergestellt.");
  };
  const resetLocalControls = () => { bindingCaptureRef.current = null; setBindingCapture(null); saveLocalControls(DEFAULT_LOCAL_CONTROLS.map(player => ({ ...player }))); setSettingsMessage("Lokale Standardsteuerung wiederhergestellt."); };
  const closeSettings = () => {
    bindingCaptureRef.current = null; setBindingCapture(null); setSettingsMessage(""); setScreen("menu");
  };
  const publishHud = () => {
    const w = world.current;
    setHud({ hp: w.fighters.map(f => f.hp), colorIndices: w.fighters.map((f, i) => f.colorIndex ?? defaultColorIndices[i]), scores: [...w.scores], round: w.round, elapsed: w.elapsed, result: w.result, matchOver: w.matchOver, playing: w.playing, names: w.fighters.map((f, i) => f.name ?? defaultPlayerNames[i]), attackCooldowns: w.fighters.map(f => ({ punch: f.punchCooldown ?? 0, kick: f.kickCooldown ?? 0 })) });
  };
  const createArenaWorld = (scores = [0, 0], round = 1, colors = defaultColorIndices, names = defaultPlayerNames, headbands = defaultHeadbandColorIndices) => {
    const next = freshWorld(scores, round, colors, names, headbands);
    if (arenaChoice === 1) { next.fighters[0].x = 760; next.fighters[1].x = W - 760; }
    return next;
  };
  const advance = () => {
    if (mode.current === "guest") { connection.current?.send({ type: "next" }); return; }
    const w = world.current, scores = [...w.scores], round = w.matchOver ? 1 : w.round + 1;
    const colorIndices = w.fighters.map((f, i) => f.colorIndex ?? defaultColorIndices[i]);
    const names = w.fighters.map((f, i) => f.name ?? defaultPlayerNames[i]);
    const headbands = w.fighters.map((f, i) => f.headbandColorIndex ?? defaultHeadbandColorIndices[i]);
    world.current = createArenaWorld(w.matchOver ? [0, 0] : scores, round, colorIndices, names, headbands);
    publishHud();
  };
  advanceRef.current = advance;

  function refreshRooms() {
    const p = directoryPeer.current;
    if (!p || !p.open) { setStatus("Raumliste wird verbunden …"); return; }
    if (typeof p.listAllPeers !== "function") { setStatus("Raumliste nicht verfügbar. Nutze den 6-stelligen Code."); return; }
    let answered = false;
    const fallback = setTimeout(() => { if (!answered && directoryPeer.current === p) setStatus("Die Raumliste antwortet nicht. PeerJS-Raumauflistung ist möglicherweise deaktiviert; nutze den 6-stelligen Code."); }, 3500);
    try { p.listAllPeers(ids => {
      answered = true; clearTimeout(fallback);
      const found = (ids || []).filter(id => /^\d{6}$/.test(id) && id !== p.id);
      setRooms(found.map(id => ({ id })));
      setStatus(found.length ? found.length + " offene Räume gefunden." : "Noch keine Räume gefunden.");
    }); } catch { clearTimeout(fallback); setStatus("Raumliste nicht verfügbar. Beitritt per Code bleibt verfügbar."); }
  }
  function openOnlineMenu() {
    setScreen("online"); setStatus("Raumliste wird verbunden …");
    try { directoryPeer.current?.destroy(); const p = new Peer(); directoryPeer.current = p; p.on("open", refreshRooms); p.on("error", err => setStatus("Raumliste nicht verfügbar (" + err.type + ").")); }
    catch { setStatus("PeerJS konnte nicht gestartet werden."); }
  }
  function startOnlineMatch(scores = [0, 0], round = 1) {
    if (mode.current !== "host") return;
    const old = world.current;
    const colors = old.fighters.map((f, i) => f.colorIndex ?? defaultColorIndices[i]);
    const names = old.fighters.map((f, i) => f.name ?? defaultPlayerNames[i]);
    const headbands = old.fighters.map((f, i) => f.headbandColorIndex ?? defaultHeadbandColorIndices[i]);
    world.current = createArenaWorld(scores, round, colors, names, headbands);
    readyRef.current = [false, false]; setReadyFlags([false, false]);
    rematchRef.current = [false, false]; setRematchVotes([false, false]);
    setScreen("game"); publishHud();
    connection.current?.send({ type: "start-match", state: world.current });
  }
  function setReady(player, ready) {
    const next = [...readyRef.current]; next[player] = ready; readyRef.current = next; setReadyFlags(next);
    connection.current?.send({ type: "ready-state", player, ready });
    if (mode.current === "host" && next[0] && next[1]) startOnlineMatch([0, 0], 1);
  }
  function voteForRematch(player) {
    if (mode.current === "local") { const w = world.current; const colors = w.fighters.map((f, i) => f.colorIndex ?? defaultColorIndices[i]); const names = w.fighters.map((f, i) => f.name ?? defaultPlayerNames[i]); const headbands = w.fighters.map((f, i) => f.headbandColorIndex ?? defaultHeadbandColorIndices[i]); world.current = createArenaWorld([0, 0], 1, colors, names, headbands); publishHud(); return; }
    const next = [...rematchRef.current]; next[player] = true; rematchRef.current = next; setRematchVotes(next);
    connection.current?.send({ type: "rematch-vote", player });
    if (mode.current === "host" && next[0] && next[1]) startOnlineMatch([0, 0], 1);
  }
  function hostGame() {
    directoryPeer.current?.destroy(); directoryPeer.current = null;
    setOnlineMode("host"); mode.current = "host"; setStatus("Raum wird erstellt …"); setRoom("");
    const hostName = normalizePlayerName(playerName, "Spieler 1");
    let remoteName = "Spieler 2", remoteColorIndex = defaultColorIndices[1], remoteHeadbandColorIndex = defaultHeadbandColorIndices[1], attempts = 0;
    const startHost = () => {
      attempts += 1;
      try {
        const p = new Peer(createRoomCode()); peer.current = p; let opened = false;
        p.on("open", id => { opened = true; setRoom(id); setStatus("Warte auf Gegner · teile den Raumcode."); });
        p.on("connection", conn => {
          if (connection.current?.open) { conn.send({ type: "join-rejected", reason: "full" }); setTimeout(() => conn.close(), 100); return; }
          connection.current = conn;
          conn.on("data", data => {
            if (data?.type === "join-request") {
              remoteName = normalizePlayerName(data.name, "Spieler 2");
              if (Number.isInteger(data.colorIndex) && data.colorIndex >= 0 && data.colorIndex < minecraftColors.length) remoteColorIndex = data.colorIndex;
              if (Number.isInteger(data.headbandColorIndex) && data.headbandColorIndex >= 0 && data.headbandColorIndex < minecraftColors.length) remoteHeadbandColorIndex = data.headbandColorIndex;
              conn.send({ type: "join-accepted", name: hostName, colorIndex: selectedColors[0], headbandColorIndex: selectedHeadbandColors[0], arenaChoice });
              world.current = createArenaWorld([0, 0], 1, [selectedColors[0], remoteColorIndex], [hostName, remoteName], [selectedHeadbandColors[0], remoteHeadbandColorIndex]);
              readyRef.current = [false, false]; setReadyFlags([false, false]); rematchRef.current = [false, false]; setRematchVotes([false, false]);
              setStatus("Beide Spieler müssen bereit klicken."); setScreen("ready"); publishHud();
            }
            if (data?.type === "ready-state") {
              const next = [...readyRef.current]; next[data.player === 0 ? 0 : 1] = Boolean(data.ready); readyRef.current = next; setReadyFlags(next);
              if (next[0] && next[1]) startOnlineMatch([0, 0], 1);
            }
            if (data?.type === "rematch-vote") {
              const next = [...rematchRef.current]; next[data.player === 0 ? 0 : 1] = true; rematchRef.current = next; setRematchVotes(next);
              if (next[0] && next[1]) startOnlineMatch([0, 0], 1);
            }
            if (data?.type === "input") remoteInput.current = data.input;
            if (data?.type === "next") advanceRef.current();
          });
          conn.on("close", () => { if (connection.current === conn) connection.current = null; setStatus("Verbindung getrennt"); });
        });
        p.on("error", err => { if (peer.current !== p) return; if (!opened && err.type === "unavailable-id" && attempts < 10) { peer.current = null; p.destroy(); startHost(); } else setStatus("Verbindung fehlgeschlagen: " + err.type); });
      } catch { if (attempts < 10) startHost(); else setStatus("PeerJS konnte nicht gestartet werden."); }
    }; startHost();
  }
  function joinGame(code = joinCode.trim()) {
    code = code.trim(); if (!/^\d{6}$/.test(code)) { setStatus("Bitte einen 6-stelligen Zahlencode eingeben."); return; }
    directoryPeer.current?.destroy(); directoryPeer.current = null; setRoom(code); setOnlineMode("guest"); mode.current = "guest"; setStatus("Verbinde …");
    try {
      const p = new Peer(); peer.current = p;
      p.on("open", () => {
        const conn = p.connect(code, { reliable: true }); connection.current = conn;
        conn.on("open", () => conn.send({ type: "join-request", colorIndex: selectedColors[0], headbandColorIndex: selectedHeadbandColors[0], name: normalizePlayerName(playerName, "Spieler 2") }));
        conn.on("data", data => {
          if (data?.type === "join-rejected") { setStatus(data.reason === "full" ? "Dieser Raum ist bereits voll." : "Beitritt nicht möglich."); setScreen("online"); conn.close(); p.destroy(); if (connection.current === conn) connection.current = null; if (peer.current === p) peer.current = null; }
          if (data?.type === "join-accepted") {
            if (Number.isInteger(data.arenaChoice)) setArenaChoice(data.arenaChoice);
            world.current = createArenaWorld([0, 0], 1, [data.colorIndex ?? defaultColorIndices[0], selectedColors[0]], [normalizePlayerName(data.name, "Spieler 1"), normalizePlayerName(playerName, "Spieler 2")], [data.headbandColorIndex ?? defaultHeadbandColorIndices[0], selectedHeadbandColors[0]]);
            readyRef.current = [false, false]; setReadyFlags([false, false]); rematchRef.current = [false, false]; setRematchVotes([false, false]);
            setStatus("Beide Spieler müssen bereit klicken."); setScreen("ready"); publishHud();
          }
          if (data?.type === "ready-state") { const next = [...readyRef.current]; next[data.player === 0 ? 0 : 1] = Boolean(data.ready); readyRef.current = next; setReadyFlags(next); }
          if (data?.type === "rematch-vote") { const next = [...rematchRef.current]; next[data.player === 0 ? 0 : 1] = true; rematchRef.current = next; setRematchVotes(next); }
          if (data?.type === "start-match") { world.current = { ...data.state, prev: [{}, {}] }; readyRef.current = [false, false]; setReadyFlags([false, false]); rematchRef.current = [false, false]; setRematchVotes([false, false]); setStatus("Kampf läuft"); setScreen("game"); publishHud(); }
          if (data?.type === "state") { world.current = { ...data.state, prev: world.current.prev || [{}, {}] }; publishHud(); }
        });
        conn.on("error", () => setStatus("Verbindung fehlgeschlagen")); conn.on("close", () => setStatus("Verbindung getrennt"));
      });
      p.on("error", err => setStatus("Verbindung fehlgeschlagen: " + err.type));
    } catch { setStatus("PeerJS konnte nicht gestartet werden."); }
  }
  function localGame() { mode.current = "local"; setOnlineMode("local"); setStatus("Lokal · 2 Spieler"); world.current = createArenaWorld([0, 0], 1, selectedColors, ["Spieler 1", "Spieler 2"], selectedHeadbandColors); publishHud(); setScreen("game"); }
  function startBotGame() { mode.current = "bot"; setOnlineMode("local"); setStatus("Lokal · Bot · " + botDifficulty); const labels = { leicht: "LEICHT", mittel: "MITTEL", schwer: "SCHWER" }; world.current = createArenaWorld([0, 0], 1, selectedColors, [normalizePlayerName(playerName, "Spieler 1"), "BOT · " + labels[botDifficulty]], selectedHeadbandColors); publishHud(); setScreen("game"); }
  function disconnect() {
    connection.current?.close(); peer.current?.destroy(); directoryPeer.current?.destroy(); connection.current = null; peer.current = null; directoryPeer.current = null;
    mode.current = "local"; setOnlineMode("local"); setRoom(""); setStatus("Bereit"); setScreen("menu"); world.current = createArenaWorld(); publishHud();
  }
  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { setStatus("Vollbild ist in diesem Browser nicht verfügbar."); }
  }
  async function copyRoom() {
    try { await navigator.clipboard.writeText(room); setStatus("Raumcode kopiert"); } catch { setStatus("Raumcode markieren und kopieren"); }
  }

  useEffect(() => {
    const syncFullscreen = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", syncFullscreen);
    return () => document.removeEventListener("fullscreenchange", syncFullscreen);
  }, []);

  useEffect(() => {
    const down = e => {
      const k = e.key.toLowerCase();
      const capture = bindingCaptureRef.current;
      if (capture) {
        e.preventDefault(); e.stopPropagation();
        if (k === "escape") {
          bindingCaptureRef.current = null; setBindingCapture(null); setSettingsMessage("Änderung abgebrochen.");
          return;
        }
        const activeBindings = capture.scope === "local" ? localControlBindingsRef.current : controlBindingsRef.current;
        const used = activeBindings.some((playerBindings, player) =>
          Object.entries(playerBindings).some(([action, value]) => value === k && (player !== capture.player || action !== capture.action))
        );
        if (used) setSettingsMessage("Diese Taste ist bereits belegt.");
        else {
          const next = activeBindings.map((playerBindings, player) =>
            player === capture.player ? { ...playerBindings, [capture.action]: k } : playerBindings
          );
          if (capture.scope === "local") saveLocalControls(next); else saveControls(next);
          setSettingsMessage("Steuerung gespeichert.");
        }
        bindingCaptureRef.current = null; setBindingCapture(null);
        return;
      }
      if (["arrowleft", "arrowright", "arrowup", "arrowdown", " "].includes(k)) e.preventDefault();
      keys.current.add(k);
    };
    const up = e => keys.current.delete(e.key.toLowerCase());
    const blur = () => keys.current.clear();
    window.addEventListener("keydown", down); window.addEventListener("keyup", up); window.addEventListener("blur", blur);
    const canvas = canvasRef.current, ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
    const backgroundCanvas = document.createElement("canvas"), backgroundCtx = backgroundCanvas.getContext("2d", { alpha: false });
    const activePlatforms = arenaChoice === 1 ? [] : platforms;
    let renderScaleX = 1, renderScaleY = 1, resizeObserver = null;
    let raf, last = performance.now(), lastNet = 0, lastHud = 0;
    function attack(f, type) { const cooldownKey = type === "punch" ? "punchCooldown" : "kickCooldown"; if (f.attackTime > 0 || f[cooldownKey] > 0) return; f[cooldownKey] = type === "punch" ? 1 : 3; f.attack = type; f.attackTime = type === "punch" ? 320 : 460; f.attackDuration = f.attackTime; f.hit = false; }
    function finish(winner) {
      const w = world.current; if (!w.playing) return;
      w.playing = false; w.result = winner; w.scores[winner]++; w.matchOver = w.scores[winner] >= 2;
    }
    function strike(a, d, type) {
      const dx = d.x - a.x, reach = type === "kick" ? 168 : 140;
      const crouched = d.crouchAmount > .65;
      const targetTop = d.y - (crouched ? 100 : 200);
      const hitCenter = a.y - (type === "kick" ? 58 : 140);
      const hitHalfHeight = type === "kick" ? 24 : 24;
      const hitsVertically = hitCenter + hitHalfHeight >= targetTop && hitCenter - hitHalfHeight <= d.y;
      if (type === "punch" && crouched) return;
      if (Math.abs(dx) > reach || !hitsVertically || dx * a.face < 0) return;
      const damage = type === "kick" ? (crouched ? 28 : 14) : 9;
      d.hp = Math.max(0, d.hp - damage);
      d.damageFreeTime = 0;
      d.punchCooldown = Math.max(d.punchCooldown, 1.2); d.kickCooldown = Math.max(d.kickCooldown, 1.2);
      d.vx = a.face * (type === "kick" ? 390 : 290); d.vy = type === "kick" ? -150 : -70;
      d.ground = false; d.flash = 0.18;
      const hitX = d.x, hitY = d.y - (crouched ? 55 : 105), hitColor = fighterColor(a);
      starBurst(hitX, hitY, hitColor);
      world.current.hitEffect = { id: ++hitEffectId, x: hitX, y: hitY, color: hitColor };
      if (d.hp <= 0) finish(a.i);
    }
    function burst(x, y, color) {
      for (let i = 0; i < 10; i++) {
        const a = Math.random() * Math.PI * 2, s = 80 + Math.random() * 200;
        particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 45, life: .45, color, size: 2 + Math.random() * 3 });
      }
    }
    let particles = [], hitEffectId = 0, lastHitEffectId = 0;
    const botBrain = { think: 0, attackWait: 0, move: 0, punch: 0, kick: 0, jump: 0, crouch: 0, duckPulse: 0, duckRoll: 1, duckCycle: 4, playerPunches: 0, lastPlayerAttack: null };
    function starBurst(x, y, color) {
      for (let i = 0; i < 7; i++) {
        const angle = Math.random() * Math.PI * 2, speed = 75 + Math.random() * 170;
        particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 35, life: .58, color: i % 3 === 0 ? "#ffc15b" : color, size: 4 + Math.random() * 4, rotation: Math.random() * Math.PI, spin: (Math.random() - .5) * 8, star: true });
      }
    }
    function jumpBurst(f, second) {
      const count = second ? 14 : 8, color = second ? "#ffffff" : fighterColor(f);
      for (let i = 0; i < count; i++) {
        const a = Math.PI * (second ? .15 : .25) + Math.random() * Math.PI * (second ? 1.7 : .5);
        const speed = second ? 120 + Math.random() * 180 : 35 + Math.random() * 85;
        particles.push({ x: f.x, y: f.y - 5, vx: Math.cos(a) * speed, vy: -Math.abs(Math.sin(a) * speed) - (second ? 45 : 10), life: second ? .34 : .24, color, size: second ? 3 : 2 });
      }
    }
    function landingBurst(f) {
      for (let i = 0; i < 9; i++) {
        const side = i % 2 ? 1 : -1;
        particles.push({ x: f.x + side * 8, y: f.y - 2, vx: side * (40 + Math.random() * 110), vy: -25 - Math.random() * 65, life: .22, color: fighterColor(f), size: 2 + Math.random() * 2 });
      }
    }
    function botInput(dt) {
      const settings = {
        leicht: { reaction: .72, attackWaitMultiplier: 2, preferred: 135, punchRange: 105, kickRange: 132, attackChance: .58, jumpChance: .18 },
        mittel: { reaction: .40, attackWaitMultiplier: 1.5, preferred: 118, punchRange: 126, kickRange: 155, attackChance: .82, jumpChance: .42 },
        schwer: { reaction: .18, attackWaitMultiplier: 1, preferred: 104, punchRange: 138, kickRange: 165, attackChance: .98, jumpChance: .68 },
      }[botDifficulty] || { reaction: .40, attackWaitMultiplier: 1.5, preferred: 118, punchRange: 126, kickRange: 155, attackChance: .82, jumpChance: .42 };
      const bot = world.current.fighters[1], player = world.current.fighters[0];
      const dx = player.x - bot.x, distance = Math.abs(dx), direction = Math.sign(dx);
      const fleeing = bot.hp <= 60 && distance < 900;
      const retreatingOnCooldown = (botDifficulty === "mittel" || botDifficulty === "schwer") && (bot.punchCooldown > 0 || bot.kickCooldown > 0);
      botBrain.think -= dt; botBrain.attackWait = Math.max(0, botBrain.attackWait - dt);
      if (botBrain.think <= 0) {
        botBrain.think = settings.reaction * (.78 + Math.random() * .44);
        const runDirection = direction ? -direction : (bot.x > W / 2 ? 1 : -1);
        botBrain.move = fleeing
          ? runDirection
          : retreatingOnCooldown
            ? botDifficulty === "schwer"
              ? (bot.punchCooldown <= 0 && distance > settings.punchRange ? direction : distance < 145 ? runDirection : 0)
              : runDirection
            : distance > settings.preferred ? direction : distance < settings.preferred * .55 ? -direction : 0;

        if ((fleeing || (botDifficulty === "schwer" && retreatingOnCooldown)) && arenaChoice === 0 && activePlatforms.length) {
          const highestY = Math.min(...activePlatforms.map(p => p.y));
          const playerOnTopLayer = player.ground && Math.abs(player.y - highestY) < 24 &&
            activePlatforms.some(p => p.y === highestY && player.x + 36 > p.x && player.x - 36 < p.x + p.w);
          const climb = !playerOnTopLayer;
          let nextY = null;
          if (climb) {
            const higherLevels = [...new Set(activePlatforms.map(p => p.y))]
              .filter(y => y < bot.y - 35 && y >= bot.y - 330).sort((a, b) => a - b);
            if (higherLevels.length) nextY = higherLevels[0];
            else if (bot.y > highestY + 25) nextY = highestY;
            else nextY = highestY;
          } else {
            const lowerLevels = [...new Set(activePlatforms.map(p => p.y))]
              .filter(y => y > bot.y + 35 && y <= bot.y + 330).sort((a, b) => a - b);
            if (lowerLevels.length) nextY = lowerLevels[0];
          }

          if (nextY !== null) {
            const row = activePlatforms.filter(p => p.y === nextY);
            const target = row.sort((a, b) => {
              const ax = a.x + a.w / 2, bx = b.x + b.w / 2;
              const threatPenalty = center => Math.max(0, 620 - Math.abs(center - player.x)) * 1.1;
              return Math.abs(ax - bot.x) + threatPenalty(ax) - (Math.abs(bx - bot.x) + threatPenalty(bx));
            })[0];
            const targetX = target.x + target.w / 2;
            botBrain.move = Math.sign(targetX - bot.x) || (direction ? -direction : (bot.x > W / 2 ? 1 : -1));
            if (climb && bot.ground && bot.jumps === 0 && nextY < bot.y - 35 && Math.abs(targetX - bot.x) < 470) botBrain.jump = .07;
          } else if (!climb) {
            const groundExitX = player.x < W / 2 ? W - 150 : 150;
            botBrain.move = Math.sign(groundExitX - bot.x) || (direction ? -direction : (bot.x > W / 2 ? 1 : -1));
          }
        }

        if (!fleeing && player.y < bot.y - 115 && bot.ground && bot.jumps < 2 && Math.random() < settings.jumpChance) botBrain.jump = .07;
        const mayAttack = !fleeing || distance <= Math.max(settings.punchRange, settings.kickRange);
        const canAct = mayAttack && botBrain.attackWait <= 0 && bot.attackTime <= 0;
        const canPunch = canAct && distance <= settings.punchRange && bot.punchCooldown <= 0;
        const canKick = canAct && distance <= settings.kickRange && bot.kickCooldown <= 0;
        if (botDifficulty === "schwer" && canPunch && Math.random() < settings.attackChance) {
          botBrain.punch = .07; botBrain.attackWait = .2;
        } else if (canKick && Math.random() < settings.attackChance) {
          botBrain.kick = .07; botBrain.attackWait = botDifficulty === "schwer" ? .3 : 3 * settings.attackWaitMultiplier;
        } else if (canPunch && Math.random() < settings.attackChance) {
          botBrain.punch = .07; botBrain.attackWait = botDifficulty === "schwer" ? .2 : 1 * settings.attackWaitMultiplier;
        }
      }

      const playerAttack = player.attackTime > 0 ? player.attack : null;
      if (playerAttack !== botBrain.lastPlayerAttack) {
        if (playerAttack === "punch") {
          botBrain.playerPunches += 1;
          if (botDifficulty === "schwer" && botBrain.playerPunches % 2 === 0) botBrain.duckPulse = Math.max(botBrain.duckPulse, .55);
        }
        botBrain.lastPlayerAttack = playerAttack;
      }
      botBrain.duckPulse = Math.max(0, botBrain.duckPulse - dt);
      let crouch = false;
      if (botDifficulty === "leicht") {
        botBrain.duckRoll -= dt;
        if (botBrain.duckRoll <= 0) {
          botBrain.duckRoll = 1;
          if (Math.random() < .1) botBrain.duckPulse = Math.max(botBrain.duckPulse, 1);
        }
        crouch = botBrain.duckPulse > 0;
      } else if (botDifficulty === "mittel") {
        botBrain.duckCycle -= dt;
        if (botBrain.duckCycle <= 0) {
          botBrain.duckPulse = Math.max(botBrain.duckPulse, 1);
          botBrain.duckCycle += 4;
        }
        crouch = bot.kickCooldown > 0 || botBrain.duckPulse > 0;
      } else {
        crouch = bot.punchCooldown <= 0 && (bot.kickCooldown > 0 || botBrain.duckPulse > 0);
      }
      if (fleeing) crouch = false;
      const input = { left: botBrain.move < 0, right: botBrain.move > 0, jump: botBrain.jump > 0, punch: botBrain.punch > 0, kick: botBrain.kick > 0, crouch };
      botBrain.jump = Math.max(0, botBrain.jump - dt); botBrain.punch = Math.max(0, botBrain.punch - dt); botBrain.kick = Math.max(0, botBrain.kick - dt);
      return input;
    }
    function drawBoxRingBackground(ctx) {
      ctx.clearRect(0, 0, W, H);
      const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#20100f"); bg.addColorStop(.58, "#32130f"); bg.addColorStop(1, "#100909");
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      for (let light = 0; light < 7; light++) {
        const x = 170 + light * 370; ctx.globalAlpha = .11; ctx.fillStyle = light % 2 ? "#ffb057" : "#ff553d";
        ctx.beginPath(); ctx.moveTo(x - 24, 0); ctx.lineTo(x + 24, 0); ctx.lineTo(x + 230, FLOOR - 160); ctx.lineTo(x - 230, FLOOR - 160); ctx.closePath(); ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#130b0a"; ctx.fillRect(0, 530, W, 660);
      for (let row = 0; row < 6; row++) for (let seat = 0; seat < 115; seat++) {
        const x = seat * 23 + (row % 2) * 11, y = 610 + row * 82 + (seat % 3) * 5;
        ctx.fillStyle = (seat + row) % 4 === 0 ? "#c23a2a" : (seat + row) % 3 === 0 ? "#d66b23" : "#35201a";
        ctx.beginPath(); ctx.arc(x, y, 7 + (seat % 2), 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = "#21110e"; ctx.fillRect(0, FLOOR, W, H - FLOOR);
      ctx.fillStyle = "#54251b"; ctx.fillRect(430, 760, W - 860, FLOOR - 760);
      ctx.strokeStyle = "#ffad52"; ctx.lineWidth = 8; ctx.strokeRect(430, 760, W - 860, FLOOR - 760);
      ctx.fillStyle = "#ffc37b"; ctx.globalAlpha = .16; ctx.fillRect(448, 778, W - 896, FLOOR - 796); ctx.globalAlpha = 1;
      for (let rope = 0; rope < 4; rope++) {
        const y = 820 + rope * 118; ctx.beginPath(); ctx.moveTo(420, y); ctx.lineTo(W - 420, y); ctx.strokeStyle = rope === 0 ? "#ffe0ae" : rope === 3 ? "#e6452e" : "#f0c4a0"; ctx.lineWidth = rope === 3 ? 9 : 7; ctx.stroke();
      }
      for (const x of [430, W - 430]) {
        ctx.fillStyle = x < W / 2 ? "#d6352c" : "#f28a2a"; ctx.fillRect(x - 20, 690, 40, FLOOR - 640);
        ctx.fillStyle = "#ffd09b"; ctx.fillRect(x - 30, 690, 60, 65);
      }
      ctx.fillStyle = "#130b0a"; ctx.fillRect(0, FLOOR + 18, W, H - FLOOR - 18);
      ctx.fillStyle = "#bf5b29"; ctx.globalAlpha = .45; ctx.fillRect(0, FLOOR + 18, W, 3); ctx.globalAlpha = 1;
    }
    function step(dt, inputs) {
      const w = world.current; if (!w.playing) return;
      w.elapsed += dt;
      for (let i = 0; i < 2; i++) {
        const f = w.fighters[i], o = w.fighters[1 - i], cur = inputs[i] || {}, prev = w.prev[i] || {};
        f.face = o.x >= f.x ? 1 : -1;
        const move = (cur.right ? 1 : 0) - (cur.left ? 1 : 0);
        f.crouch = cur.crouch && f.attackTime <= 0;
        f.crouchAmount += ((f.crouch ? 1 : 0) - f.crouchAmount) * Math.min(1, dt * 16);
        f.vx = move * (f.crouch ? 90 : 330);
        if (move) f.walk += dt * 10;
        f.landTime = Math.max(0, f.landTime - dt);
        f.punchCooldown = Math.max(0, f.punchCooldown - dt);
        f.kickCooldown = Math.max(0, f.kickCooldown - dt);
        f.damageFreeTime = (f.damageFreeTime ?? 0) + dt;
        const regenDelay = arenaChoice === 0 ? 14 : 7;
        if (f.damageFreeTime >= regenDelay && f.hp < 200) f.hp = Math.min(200, f.hp + 10 * dt);
        f.doubleJumpTime = Math.max(0, f.doubleJumpTime - dt);
        f.takeoffTime = Math.max(0, f.takeoffTime - dt);
        if (cur.jump && !prev.jump && !f.crouch && (f.ground || f.jumps < 2)) {
          const secondJump = f.jumps === 1;
          f.vy = secondJump ? -780 : -900; f.jumps += 1; f.ground = false; f.airTime = 0; f.landTime = 0; f.takeoffTime = .11;
          f.doubleJumpTime = secondJump ? .34 : 0; jumpBurst(f, secondJump);
        }
        if (cur.punch && !prev.punch) attack(f, "punch");
        if (cur.kick && !prev.kick) attack(f, "kick");
        const arenaMinX = arenaChoice === 1 ? 480 : 110, arenaMaxX = W - arenaMinX;
        const desiredX = f.x + f.vx * dt;
        if (arenaChoice === 1 && f.ropeLaunchDistance > 0) {
          const moved = Math.min(f.ropeLaunchDistance, 1000 * dt);
          f.x = Math.max(arenaMinX, Math.min(arenaMaxX, f.x + f.ropeLaunchDirection * moved));
          f.ropeLaunchDistance = Math.max(0, f.ropeLaunchDistance - moved);
          f.vx = f.ropeLaunchDirection * 1000;
        } else if (arenaChoice === 1 && (desiredX < arenaMinX || desiredX > arenaMaxX)) {
          f.ropeLaunchDirection = f.x < W / 2 ? 1 : -1;
          f.ropeLaunchDistance = (W - 860) / 3;
          f.vy = Math.min(f.vy, -220);
          const moved = Math.min(f.ropeLaunchDistance, 1000 * dt);
          f.x = Math.max(arenaMinX, Math.min(arenaMaxX, f.x + f.ropeLaunchDirection * moved));
          f.ropeLaunchDistance = Math.max(0, f.ropeLaunchDistance - moved);
          f.vx = f.ropeLaunchDirection * 1000;
        } else {
          f.x = Math.max(arenaMinX, Math.min(arenaMaxX, desiredX));
        }
        const oldY = f.y, wasGrounded = f.ground;
        f.vy += 1500 * dt; f.y += f.vy * dt; f.ground = false;
        if (f.vy >= 0) {
          const landed = activePlatforms.find(p => oldY <= p.y && f.y >= p.y && f.x + 36 > p.x && f.x - 36 < p.x + p.w);
          if (landed) { f.y = landed.y; f.vy = 0; f.ground = true; }
          else if (f.y >= FLOOR) { f.y = FLOOR; f.vy = 0; f.ground = true; }
        }
        if (f.ground) {
          f.jumps = 0; f.airTime = 0;
          if (!wasGrounded) { f.landTime = .22; landingBurst(f); }
        } else f.airTime += dt;
        if (f.attackTime > 0) {
          f.attackTime = Math.max(0, f.attackTime - dt * 1000);
          const active = f.attack === "punch" ? f.attackTime < 205 && f.attackTime > 115 : f.attackTime < 310 && f.attackTime > 195;
          if (active && !f.hit) { f.hit = true; strike(f, o, f.attack); }
          if (f.attackTime === 0) f.attack = null;
        }
        f.flash = Math.max(0, f.flash - dt); w.prev[i] = { ...cur };
      }
    }
    function line(x1, y1, x2, y2, width, color) {
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineWidth = width; ctx.lineCap = "round"; ctx.strokeStyle = color; ctx.stroke();
    }
    function drawFighter(f) {
      const color = f.flash > 0 ? "#fff" : fighterColor(f);
      const outlined = f.colorIndex === 15;
      const figureLine = (x1, y1, x2, y2, width, strokeColor) => {
        if (outlined) line(x1, y1, x2, y2, width + 1.8, "#F9FFFE");
        line(x1, y1, x2, y2, width, strokeColor);
      };
      const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
      const ease = t => { t = clamp(t); return t * t * (3 - 2 * t); };
      const moving = f.ground && Math.abs(f.vx) > 8;
      const gait = moving ? Math.sin(f.walk) : 0;
      const idle = Math.sin(performance.now() * .0032 + f.i * 2) * 1.5;
      const rising = !f.ground && f.vy < -80, falling = !f.ground && f.vy >= -80;
      const rise = rising ? clamp(-f.vy / 610) : 0;
      const fall = falling ? clamp(f.vy / 620) : 0;
      const landing = f.landTime > 0 ? Math.sin(Math.PI * (1 - f.landTime / .22)) : 0;
      const crouch = ease(f.crouchAmount || 0);
      const takeoff = f.takeoffTime > 0 ? f.takeoffTime / .11 : 0;
      const attackProgress = f.attackDuration ? 1 - f.attackTime / f.attackDuration : 0;
      const punch = f.attack === "punch" && f.attackTime > 0;
      const kick = f.attack === "kick" && f.attackTime > 0;
      const extension = punch ? Math.min(ease((attackProgress - .18) / .20), ease((.70 - attackProgress) / .16)) : 0;
      const kickLift = kick ? Math.min(ease((attackProgress - .12) / .19), ease((.73 - attackProgress) / .18)) : 0;
      const anticipation = punch && attackProgress < .18;
      const stride = moving ? gait * 17 : 0;
      const bob = moving ? Math.abs(Math.sin(f.walk * 2)) * 3.5 : idle;
      const squashX = 1 + landing * .17 + takeoff * .08 + crouch * .08;
      const squashY = (rising ? 1 + .08 * rise : falling ? 1 - .055 * fall : 1) * (1 - .5 * crouch) - landing * .14 - takeoff * .10;
      const lean = moving ? .065 : takeoff ? -.07 * takeoff : anticipation ? -.09 : extension > .2 ? .11 * extension : kickLift > .2 ? .08 * kickLift : 0;

      ctx.save(); ctx.translate(f.x, f.y + bob); ctx.scale(f.face * squashX * 1.5, squashY * 1.5); ctx.rotate(lean);


      if (!f.ground && Math.abs(f.vy) > 190) {
        const trail = clamp(Math.abs(f.vy) / 650) * .22;
        ctx.globalAlpha = trail; figureLine(-17, -83, -35, -68, 2, color); figureLine(17, -96, 35, -80, 2, color); ctx.globalAlpha = 1;
      }
      if (f.doubleJumpTime > 0) {
        const t = 1 - f.doubleJumpTime / .34;
        ctx.globalAlpha = Math.max(0, f.doubleJumpTime / .34) * .65; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(0, -68, 24 + t * 31, 12 + t * 15, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
      }

      const sy = -89, hy = -49 + landing * 5;
      let backKnee, backFoot, frontKnee, frontFoot;
      if (takeoff) {
        backKnee = [-14, -18]; backFoot = [-23, -5]; frontKnee = [15, -20]; frontFoot = [25, -5];
      } else if (rising) {
        backKnee = [-14 - rise * 3, -27 - rise * 5]; backFoot = [-24, -18 - rise * 8];
        frontKnee = [14 + rise * 2, -32 - rise * 4]; frontFoot = [25, -22 - rise * 9];
      } else if (falling) {
        backKnee = [-20 - fall * 4, -20 + fall * 7]; backFoot = [-33 - fall * 4, -5];
        frontKnee = [15 + fall * 5, -12 - fall * 5]; frontFoot = [31 + fall * 3, -27 - fall * 3];
      } else {
        backKnee = [-9 + stride, -5 - Math.max(0, -gait) * 7 - landing * 15];
        backFoot = [-15 + stride * 1.25, -2 - landing * 2];
        frontKnee = [12 - stride, -5 - Math.max(0, gait) * 7 - landing * 15];
        frontFoot = [19 - stride * 1.25, -2 - landing * 2];
      }
      if (f.ground && crouch > .02) {
        const bend = crouch * 17;
        backKnee = [-14, -12 - bend]; backFoot = [-25, -2];
        frontKnee = [14, -12 - bend]; frontFoot = [25, -2];
      }
      if (kickLift > .06) {
        frontKnee = [12 + kickLift * 14, -34 - kickLift * 10];
        frontFoot = [23 + kickLift * 54, -39 - kickLift * 22];
      }
      figureLine(-4, hy, backKnee[0], backKnee[1], 7, color); figureLine(backKnee[0], backKnee[1], backFoot[0], backFoot[1], 5, color);
      figureLine(4, hy, frontKnee[0], frontKnee[1], 7, color); figureLine(frontKnee[0], frontKnee[1], frontFoot[0], frontFoot[1], 5, color);
      figureLine(0, sy, 0, hy, 8, color);

      let leftElbow, leftHand, rightElbow, rightHand;
      if (takeoff) {
        leftElbow = [-18, -70]; leftHand = [-29, -59]; rightElbow = [16, -69]; rightHand = [29, -58];
      } else if (rising) {
        leftElbow = [-15 - rise * 3, -105 - rise * 8]; leftHand = [-27 - rise * 5, -119 - rise * 10];
        rightElbow = [16 + rise * 4, -108 - rise * 9]; rightHand = [29 + rise * 4, -122 - rise * 11];
      } else if (falling) {
        leftElbow = [-21 - fall * 7, -79 + fall * 8]; leftHand = [-34 - fall * 9, -64 + fall * 10];
        rightElbow = [21 + fall * 7, -83 + fall * 5]; rightHand = [37 + fall * 9, -73 + fall * 8];
      } else if (crouch > .02) {
        leftElbow = [-12, -73 + crouch * 3]; leftHand = [-7, -91 + crouch * 4];
        rightElbow = [14, -73 + crouch * 3]; rightHand = [8, -91 + crouch * 4];
      } else {
        leftElbow = [-14 - gait * 8, -76 + gait * 7]; leftHand = [-22 - gait * 12, -62 + gait * 10];
        rightElbow = [13 + gait * 8, -75 - gait * 7]; rightHand = [21 + gait * 12, -61 - gait * 10];
      }
      if (anticipation) { rightElbow = [18, -70]; rightHand = [30, -82]; leftHand = [-24, -62]; }
      if (extension > 0) {
        rightElbow = [14 + extension * 9, -82 - extension * 2];
        rightHand = [22 + extension * 48, -82 - extension * 6];
        leftElbow = [-16, -75]; leftHand = [-25, -62];
      }
      if (kickLift > .06) { rightElbow = [18, -78]; rightHand = [30, -65]; leftElbow = [-15, -72]; leftHand = [-27, -60]; }
      figureLine(0, sy, leftElbow[0], leftElbow[1], 6, color); figureLine(leftElbow[0], leftElbow[1], leftHand[0], leftHand[1], 5, color);
      figureLine(0, sy, rightElbow[0], rightElbow[1], 6, color); figureLine(rightElbow[0], rightElbow[1], rightHand[0], rightHand[1], 5, color);

      const headY = -117 - rise * 2 + fall * 2;
      const headband = minecraftColors[f.headbandColorIndex ?? defaultHeadbandColorIndices[f.i]].hex;
      ctx.beginPath(); ctx.moveTo(-14, headY - 12);
      ctx.quadraticCurveTo(-20, headY - 4, -18, headY + 9);
      ctx.quadraticCurveTo(-16, headY + 19, -22, headY + 30);
      ctx.quadraticCurveTo(-10, headY + 21, -12, headY + 8);
      ctx.lineWidth = 4; ctx.lineCap = "round"; ctx.strokeStyle = headband; ctx.stroke();
      ctx.beginPath(); ctx.arc(0, headY, 19, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
      ctx.save();
      ctx.beginPath(); ctx.arc(0, headY, 19, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = headband; ctx.beginPath(); ctx.moveTo(-21, headY - 9);
      ctx.quadraticCurveTo(0, headY - 13, 21, headY - 9);
      ctx.lineTo(21, headY + 1); ctx.quadraticCurveTo(0, headY + 5, -21, headY + 1);
      ctx.closePath(); ctx.fill(); ctx.restore();
      if (outlined) {
        ctx.beginPath(); ctx.arc(0, headY, 19, 0, Math.PI * 2);
        ctx.lineWidth = 1.6; ctx.strokeStyle = "#F9FFFE"; ctx.stroke();
      }
      ctx.restore();

      const label = normalizePlayerName(f.name, defaultPlayerNames[f.i]);
      ctx.save(); ctx.font = "22px monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      const labelWidth = Math.min(360, ctx.measureText(label).width + 20);
      const labelY = f.y + bob + (headY - 19) * squashY * 1.5 - 16;
      ctx.globalAlpha = .9; ctx.fillStyle = "#10121b"; ctx.fillRect(f.x - labelWidth / 2, labelY - 14, labelWidth, 28);
      ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.strokeRect(f.x - labelWidth / 2, labelY - 14, labelWidth, 28);
      ctx.globalAlpha = 1; ctx.fillStyle = "#f3f1e9"; ctx.shadowColor = "#000"; ctx.shadowBlur = 5;
      ctx.fillText(label, f.x, labelY, 340); ctx.restore();
    }
    function drawStaticBackground(targetCtx) {
      const ctx = targetCtx;
      ctx.clearRect(0, 0, W, H);
      if (arenaChoice === 1) { drawBoxRingBackground(ctx); return; }
      const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#1a0d0b"); bg.addColorStop(1, "#0f0909");
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 30; i++) {
        const x = i * 86 + 18, h = 70 + (i * 37 % 170); ctx.fillStyle = i % 2 ? "#21110f" : "#301511"; ctx.fillRect(x, FLOOR - h, 82, h);
        ctx.fillStyle = "#ff8b24"; ctx.globalAlpha = .12;
        for (let yy = FLOOR - h + 10; yy < FLOOR - 8; yy += 13) for (let xx = x + 8; xx < x + 45; xx += 13) ctx.fillRect(xx, yy, 4, 3);
      }
      ctx.globalAlpha = 1; ctx.strokeStyle = "#4b241b"; ctx.lineWidth = 1;
      for (let i = 0; i <= 16; i++) { ctx.beginPath(); ctx.moveTo(W / 2, FLOOR - 220); ctx.lineTo(i * (W / 16), FLOOR); ctx.stroke(); }
      for (let j = 0; j < 4; j++) { const y = FLOOR - 520 + j * j * 36; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      ctx.fillStyle = "#24110e"; ctx.fillRect(0, FLOOR, W, H - FLOOR); ctx.fillStyle = "#ff8b24"; ctx.globalAlpha = .65; ctx.fillRect(0, FLOOR, W, 2); ctx.globalAlpha = 1;
      ctx.setLineDash([6, 10]); ctx.strokeStyle = "#63301f"; ctx.beginPath(); ctx.moveTo(W / 2, FLOOR - 250); ctx.lineTo(W / 2, FLOOR); ctx.stroke(); ctx.setLineDash([]);
      for (const p of platforms) {
        ctx.fillStyle = "#3b1a14"; ctx.fillRect(p.x, p.y, p.w, p.h);
        ctx.fillStyle = "#ff8b24"; ctx.globalAlpha = .78; ctx.fillRect(p.x, p.y, p.w, 3); ctx.globalAlpha = 1;
        ctx.strokeStyle = "#854020"; ctx.strokeRect(p.x, p.y, p.w, p.h);
      }
      ctx.globalAlpha = 1;
    }
    function draw() {
      ctx.drawImage(backgroundCanvas, 0, 0, W, H);
      world.current.fighters.forEach(drawFighter);
      for (const p of particles) {
        ctx.globalAlpha = Math.max(0, p.life / (p.star ? .58 : .45)); ctx.fillStyle = p.color;
        if (p.star) {
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rotation || 0); ctx.shadowColor = p.color; ctx.shadowBlur = 9;
          ctx.beginPath();
          for (let point = 0; point < 10; point++) { const angle = -Math.PI / 2 + point * Math.PI / 5, radius = point % 2 ? p.size * .42 : p.size; const x = Math.cos(angle) * radius, y = Math.sin(angle) * radius; if (point === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
          ctx.closePath(); ctx.fill(); ctx.restore();
        } else ctx.fillRect(p.x, p.y, p.size, p.size);
      }
      ctx.globalAlpha = 1;
    }
    function resizeCanvas() {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.min(W, Math.round(rect.width * pixelRatio)));
      const height = Math.max(1, Math.min(H, Math.round(rect.height * pixelRatio)));
      if (canvas.width === width && canvas.height === height && backgroundCanvas.width === width && backgroundCanvas.height === height) return;
      canvas.width = width; canvas.height = height;
      backgroundCanvas.width = width; backgroundCanvas.height = height;
      renderScaleX = width / W; renderScaleY = height / H;
      ctx.setTransform(renderScaleX, 0, 0, renderScaleY, 0, 0);
      backgroundCtx.setTransform(renderScaleX, 0, 0, renderScaleY, 0, 0);
      drawStaticBackground(backgroundCtx);
    }
    function loop(now) {
      const realDt = Math.min(.033, (now - last) / 1000 || 0); last = now;
      if (screen !== "game") { draw(); return; }
      const dt = realDt;
      const currentMode = mode.current;
      if (currentMode === "local" || currentMode === "host") {
        const bindings = currentMode === "local" ? localControlBindingsRef.current : controlBindingsRef.current;
        const local = inputFor(keys.current, 0, bindings, currentMode !== "local"), remote = currentMode === "local" ? inputFor(keys.current, 1, bindings, false) : remoteInput.current;
        step(dt, [local, remote]);
      } else if (currentMode === "bot") {
        const human = inputFor(keys.current, 0, controlBindingsRef.current, true);
        step(dt, [human, botInput(dt)]);
      } else if (currentMode === "guest") {
        const effect = world.current.hitEffect;
        if (effect && effect.id !== lastHitEffectId) { lastHitEffectId = effect.id; starBurst(effect.x, effect.y, effect.color); }
        connection.current?.send({ type: "input", input: inputFor(keys.current, 1, controlBindingsRef.current) });
      }
      if (currentMode === "host" && connection.current?.open && now - lastNet > 70) {
        const w = world.current; connection.current.send({ type: "state", state: { fighters: w.fighters, scores: w.scores, round: w.round, elapsed: w.elapsed, playing: w.playing, result: w.result, matchOver: w.matchOver, hitEffect: w.hitEffect } }); lastNet = now;
      }
      for (const p of particles) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 450 * dt; }
      particles = particles.filter(p => p.life > 0); draw();
      if (now - lastHud > 120) { publishHud(); lastHud = now; }
      raf = requestAnimationFrame(loop);
    }
    resizeCanvas();
    resizeObserver = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resizeCanvas) : null;
    resizeObserver?.observe(canvas);
    window.addEventListener("resize", resizeCanvas);
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); resizeObserver?.disconnect(); window.removeEventListener("resize", resizeCanvas); window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", blur); };
  }, [screen]);

  const clock = `${String(Math.floor(hud.elapsed / 60)).padStart(2, "0")}:${String(Math.floor(hud.elapsed % 60)).padStart(2, "0")}`;
  const winner = hud.result === null ? "" : hud.names?.[hud.result] || (hud.result === 0 ? "NEON" : "RIOT");
  const hudBindings = mode.current === "bot" ? [controlBindings[0], { punch: "BOT", kick: "BOT" }] : onlineMode === "local" ? localControlBindings : controlBindings;
  const continueRound = () => voteForRematch(onlineMode === "host" ? 0 : 1);
  const selfIndex = onlineMode === "host" ? 0 : 1;

  return <main className="app">
    <header className="topline"><div className={screen === "menu" ? "brand brand-hidden" : "brand"}>STICK<span>MAN</span> FIGHTER</div><div className="header-actions"><a className="lobby-return" href="https://kakteen.github.io/Kakteen-Lobby/">ZURÜCK ZUR LOBBY ↗</a><button className="fullscreen-toggle" onClick={toggleFullscreen} aria-label={isFullscreen ? "Vollbild verlassen" : "Vollbild aktivieren"} title={isFullscreen ? "Vollbild verlassen" : "Vollbild aktivieren"}>{isFullscreen ? "VOLLBILD AUS" : "VOLLBILD ⛶"}</button></div><div className="local-tag"><i /> {screen === "game" && onlineMode !== "local" ? "ONLINE · P2P" : "ARENA FIGHTER"}</div></header>
    <section className="cabinet">
      {screen === "game" ? <div className="hud">
        <div className="player"><div className="name-row"><span className="name p1" style={{ color: minecraftColors[hud.colorIndices[0] ?? defaultColorIndices[0]].hex }}>{hud.names?.[0] ?? "NEON"}</span><span className="subname">SPIELER 01</span></div><div className="bar"><div className="fill" style={{ width: Math.min(100, hud.hp[0] / 2) + "%", "--fighter-color": minecraftColors[hud.colorIndices[0] ?? defaultColorIndices[0]].hex }} /></div><div className="attack-hints"><div className={hud.attackCooldowns?.[0]?.punch > 0 ? "attack-hint cooling" : "attack-hint"} title="Schlagen"><span className="attack-icon" aria-hidden="true">✊</span><kbd>{formatBinding(hudBindings[0].punch)}</kbd>{hud.attackCooldowns?.[0]?.punch > 0 && <span className="cooldown-time">{formatCooldown(hud.attackCooldowns[0].punch)}s</span>}</div><div className={hud.attackCooldowns?.[0]?.kick > 0 ? "attack-hint cooling" : "attack-hint"} title="Treten"><span className="attack-icon" aria-hidden="true">🦶</span><kbd>{formatBinding(hudBindings[0].kick)}</kbd>{hud.attackCooldowns?.[0]?.kick > 0 && <span className="cooldown-time">{formatCooldown(hud.attackCooldowns[0].kick)}s</span>}</div></div><div className="score">SIEGE&nbsp; {hud.scores[0]}</div></div>
        <div className="versus"><div className="round">RUNDE {hud.round}</div><div className="timer">{clock}</div></div>
        <div className="player right"><div className="name-row"><span className="name p2" style={{ color: minecraftColors[hud.colorIndices[1] ?? defaultColorIndices[1]].hex }}>{hud.names?.[1] ?? "RIOT"}</span><span className="subname">SPIELER 02</span></div><div className="bar"><div className="fill p2fill" style={{ width: Math.min(100, hud.hp[1] / 2) + "%", "--fighter-color": minecraftColors[hud.colorIndices[1] ?? defaultColorIndices[1]].hex }} /></div><div className="attack-hints"><div className={hud.attackCooldowns?.[1]?.punch > 0 ? "attack-hint cooling" : "attack-hint"} title="Schlagen"><span className="attack-icon" aria-hidden="true">✊</span><kbd>{formatBinding(hudBindings[1].punch)}</kbd>{hud.attackCooldowns?.[1]?.punch > 0 && <span className="cooldown-time">{formatCooldown(hud.attackCooldowns[1].punch)}s</span>}</div><div className={hud.attackCooldowns?.[1]?.kick > 0 ? "attack-hint cooling" : "attack-hint"} title="Treten"><span className="attack-icon" aria-hidden="true">🦶</span><kbd>{formatBinding(hudBindings[1].kick)}</kbd>{hud.attackCooldowns?.[1]?.kick > 0 && <span className="cooldown-time">{formatCooldown(hud.attackCooldowns[1].kick)}s</span>}</div></div><div className="score">SIEGE&nbsp; {hud.scores[1]}</div></div>
      </div> : screen === "menu" ? <div className="menu-title"><span>STICKMAN</span> FIGHTER</div> : null}
      <div className="stage"><canvas ref={canvasRef} width={W} height={H} />
        {screen !== "game" && <div className="overlay"><div className={"modal menu-modal " + (screen === "menu" ? "main-menu-modal" : screen === "localMenu" ? "local-menu-modal" : "")}>
          {screen === "menu" && <><div className="main-menu-actions"><button className="primary big-menu-button" onClick={() => setScreen("localMode")}>LOKAL</button><button className="secondary big-menu-button" onClick={openOnlineMenu}>ONLINE</button></div></>}
          {screen === "localMode" && <><div className="eyebrow">LOKAL · SPIELMODUS</div><h2 className="settings-title">LOKAL SPIELEN</h2>
            <div className="mode-choice-actions"><button className="primary big-menu-button" onClick={() => setScreen("localMenu")}>2 PLAYER</button><button className="secondary big-menu-button" onClick={() => setScreen("botMenu")}>BOTS</button></div>
            <div className="settings-actions"><button className="secondary" onClick={() => setScreen("menu")}>ZURÜCK</button></div>
          </>}
          {screen === "botMenu" && <><div className="eyebrow">LOKAL · GEGEN EINEN BOT</div><h2 className="settings-title">BOT-ARENA</h2>
            
            <div className="online-options"><button className="primary" onClick={() => setScreen("botDifficulty")}>BOTS</button><button className="secondary" onClick={() => { setSettingsReturnScreen("botMenu"); setScreen("onlineSettings"); }}>EINSTELLUNGEN</button><button className="secondary" onClick={() => { setLocalReturnScreen("botMenu"); setColorPlayer(0); setScreen("localColors"); }}>FARBE</button><button className="secondary" onClick={() => { setArenaReturnScreen("botMenu"); setScreen("arena"); }}>ARENA</button></div>
            <p>Wähle die Bot-Stärke und starte ein lokales Duell.</p>
            <div className="settings-actions"><button className="secondary" onClick={() => setScreen("localMode")}>ZURÜCK</button></div>
          </>}
          {screen === "botDifficulty" && <><div className="eyebrow">BOT-ARENA · SCHWIERIGKEIT</div><h2 className="settings-title">BOT AUSWÄHLEN</h2>
            <div className="difficulty-options">{["leicht", "mittel", "schwer"].map(level => <button key={level} className={botDifficulty === level ? "difficulty-option active" : "difficulty-option"} onClick={() => setBotDifficulty(level)} aria-pressed={botDifficulty === level}>{level.toUpperCase()}</button>)}</div>
            <div className="settings-message">Ausgewählt: {botDifficulty.toUpperCase()}</div>
            <div className="settings-actions"><button className="secondary" onClick={() => setScreen("botMenu")}>ZURÜCK</button><button className="primary" onClick={startBotGame}>START</button></div>
          </>}
          {screen === "localMenu" && <><div className="eyebrow">LOKAL · 2 SPIELER</div><h2 className="settings-title">LOKALES SPIEL</h2><p>Spielt zu zweit an einer Tastatur. Jeder Spieler kann Steuerung und Farbe einzeln anpassen.</p>
            <div className="local-menu-actions"><button className="secondary" onClick={() => { setLocalReturnScreen("localMenu"); setSettingsPlayer(0); setScreen("localSettings"); }}>EINSTELLUNGEN</button><button className="secondary" onClick={() => { setLocalReturnScreen("localMenu"); setColorPlayer(0); setScreen("localColors"); }}>FARBEN</button><button className="secondary" onClick={() => { setArenaReturnScreen("localMenu"); setScreen("arena"); }}>ARENA</button></div>
            <button className="primary local-start-button" onClick={localGame}>SPIEL STARTEN</button>
            <div className="settings-actions"><button className="secondary" onClick={() => setScreen("menu")}>ZURÜCK</button></div>
          </>}
          {screen === "localSettings" && <><div className="eyebrow">LOKALES SPIEL · STEUERUNG</div><h2 className="settings-title">SPIELER {settingsPlayer + 1}</h2>
            <div className="settings-player-tabs">{[0, 1].map(player => <button key={player} className={settingsPlayer === player ? "settings-player-tab active" : "settings-player-tab"} onClick={() => { bindingCaptureRef.current = null; setBindingCapture(null); setSettingsPlayer(player); setSettingsMessage(""); }}>SPIELER {player + 1}</button>)}</div>
            <div className="keybind-grid">
              <div className="keybind-section-title">BEWEGUNG</div>
              {movementActions.map(action => { const waiting = bindingCapture?.scope === "local" && bindingCapture?.player === settingsPlayer && bindingCapture?.action === action.key; return <div className="keybind-row" key={action.key}><span>{action.label}</span><button className={waiting ? "keybind-button waiting" : "keybind-button"} onClick={() => beginBindingCapture(settingsPlayer, action.key, "local")}>{waiting ? "TASTE DRÜCKEN…" : formatBinding(localControlBindings[settingsPlayer][action.key])}</button></div>; })}
              <div className="keybind-section-title">ANGRIFFE</div>
              {attackActions.map(action => { const waiting = bindingCapture?.scope === "local" && bindingCapture?.player === settingsPlayer && bindingCapture?.action === action.key; return <div className="keybind-row" key={action.key}><span>{action.label}</span><button className={waiting ? "keybind-button waiting" : "keybind-button"} onClick={() => beginBindingCapture(settingsPlayer, action.key, "local")}>{waiting ? "TASTE DRÜCKEN…" : formatBinding(localControlBindings[settingsPlayer][action.key])}</button></div>; })}
            </div>
            <div className="settings-message">{settingsMessage || (settingsPlayer === 0 ? "Standard: W/A/D/S · 1 schlagen · 2 treten" : "Standard: Pfeiltasten · 8 schlagen · 9 treten")}</div>
            <div className="settings-actions"><button className="secondary" onClick={resetLocalControls}>ZURÜCKSETZEN</button><button className="primary" onClick={() => setScreen(localReturnScreen)}>ZURÜCK</button></div>
          </>}
          {screen === "localColors" && <><div className="eyebrow">LOKALES SPIEL · MINECRAFT-FARBEN</div><h2 className="color-title">SPIELER {colorPlayer + 1}</h2>
            <div className="color-player-tabs">{[0, 1].map(player => <button key={player} className={colorPlayer === player ? "color-player-tab active" : "color-player-tab"} onClick={() => setColorPlayer(player)}><i style={{ backgroundColor: minecraftColors[(colorTarget === "character" ? selectedColors : selectedHeadbandColors)[player]].hex }} /> SPIELER {player + 1}</button>)}</div>
            <div className="color-target-tabs"><button className={colorTarget === "character" ? "active" : ""} onClick={() => setColorTarget("character")}>CHARAKTER</button><button className={colorTarget === "headband" ? "active" : ""} onClick={() => setColorTarget("headband")}>STIRNBAND</button></div>
            <div className="palette-grid">{minecraftColors.map((entry, index) => { const selected = (colorTarget === "character" ? selectedColors : selectedHeadbandColors)[colorPlayer] === index; return <button key={entry.name} className={selected ? "color-swatch selected" : "color-swatch"} onClick={() => colorTarget === "character" ? setSelectedColors(current => current.map((value, player) => player === colorPlayer ? index : value)) : setSelectedHeadbandColors(current => current.map((value, player) => player === colorPlayer ? index : value))} aria-label={entry.name + " für " + (colorTarget === "character" ? "Spieler" : "Stirnband von Spieler") + " " + (colorPlayer + 1)} aria-pressed={selected}><i style={{ backgroundColor: entry.hex }} /><span>{entry.name}</span></button>; })}</div>
            <div className="color-picker-actions"><button className="primary" onClick={() => setScreen(localReturnScreen)}>ZURÜCK</button></div>
          </>}
          {screen === "online" && <><div className="eyebrow">ONLINE · 1 VS 1</div><h2 className="settings-title">ONLINE-LOBBY</h2>
            <label className="player-name-input"><span>DEIN NAME · MAX. 16 ZEICHEN</span><input value={playerName} onChange={e => setPlayerName(e.target.value.slice(0, 16))} maxLength={16} autoComplete="nickname" placeholder="Namen eingeben" /></label>
            <div className="online-options"><button className="primary" onClick={() => setScreen("create")}>RAUM ERSTELLEN</button><button className="secondary" onClick={() => { setSettingsReturnScreen("online"); setScreen("onlineSettings"); }}>EINSTELLUNGEN</button><button className="secondary" onClick={() => setScreen("colors")}>FARBE</button><button className="secondary" onClick={() => { setArenaReturnScreen("online"); setScreen("arena"); }}>ARENA</button></div>
            <div className="room-browser"><div className="room-browser-heading"><strong>RÄUME</strong><button className="text-button" onClick={refreshRooms}>AKTUALISIEREN ↻</button></div>
              {rooms.length ? <div className="room-list">{rooms.map(item => <button className="room-card" key={item.id} onClick={() => joinGame(item.id)}><span>RAUM {item.id}</span><b>BEITRETEN →</b></button>)}</div> : <div className="room-empty">Keine Räume sichtbar. Alternativ einen Code eingeben.</div>}
              <div className="join-row"><input value={joinCode} onChange={e => setJoinCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))} inputMode="numeric" maxLength={6} placeholder="6-stelliger Zahlencode" /><button className="secondary" onClick={() => joinGame()}>BEITRETEN</button></div>
            </div><div className="status">{status}</div><div className="settings-actions"><button className="secondary" onClick={() => setScreen("menu")}>ZURÜCK</button></div>
          </>}
          {screen === "create" && <><div className="eyebrow">ONLINE · NEUER RAUM</div><h2 className="settings-title">RAUM ERSTELLEN</h2><p>Erstelle einen Raum und teile den sechsstelligen Raumcode mit deinem Gegner.</p>
            {room && <div className="room-code"><span>{room}</span><button onClick={copyRoom}>KOPIEREN</button></div>}
            <div className="settings-actions"><button className="secondary" onClick={() => setScreen("online")}>ZURÜCK</button><button className="primary" onClick={() => hostGame()}>RAUM ERSTELLEN</button></div><div className="status">{status}</div>
          </>}
          {screen === "ready" && <><div className="eyebrow">ONLINE · RAUM {room || joinCode}</div><h2 className="settings-title">BEREIT?</h2><p>Der Kampf startet, sobald beide Spieler bereit sind.</p>
            <div className="ready-count">{readyFlags.filter(Boolean).length}/2 BEREIT</div>
            <button className="primary ready-button" disabled={readyFlags[selfIndex]} onClick={() => setReady(selfIndex, true)}>{readyFlags[selfIndex] ? "BEREIT ✓" : "BEREIT"}</button>
            <div className="status">{status}</div>
          </>}
          {screen === "onlineSettings" && <><div className="eyebrow">ONLINE · SEKTOR 1</div><h2 className="settings-title">STEUERUNG</h2><p>A/D bewegen · W oder Leertaste springen · S ducken · 8 schlagen · 9 treten.</p>
            <div className="keybind-grid">
              <div className="keybind-section-title">BEWEGUNG</div>
              {movementActions.map(action => { const waiting = bindingCapture?.scope !== "local" && bindingCapture?.player === 0 && bindingCapture?.action === action.key; return <div className="keybind-row" key={action.key}><span>{action.label}</span><button className={waiting ? "keybind-button waiting" : "keybind-button"} onClick={() => beginBindingCapture(0, action.key)}>{waiting ? "TASTE DRÜCKEN…" : formatBinding(controlBindings[0][action.key])}</button></div>; })}
              <div className="keybind-section-title">ANGRIFFE</div>
              {attackActions.map(action => { const waiting = bindingCapture?.scope !== "local" && bindingCapture?.player === 0 && bindingCapture?.action === action.key; return <div className="keybind-row" key={action.key}><span>{action.label}</span><button className={waiting ? "keybind-button waiting" : "keybind-button"} onClick={() => beginBindingCapture(0, action.key)}>{waiting ? "TASTE DRÜCKEN…" : formatBinding(controlBindings[0][action.key])}</button></div>; })}
            </div>
            <div className="settings-message">{settingsMessage || "Steuerung wird auf diesem Gerät gespeichert."}</div><div className="settings-future"><span>WEITERE SEKTOREN</span><strong>FOLGEN SPÄTER</strong></div>
            <div className="settings-actions"><button className="secondary" onClick={resetControls}>ZURÜCKSETZEN</button><button className="primary" onClick={() => setScreen(settingsReturnScreen)}>ZURÜCK</button></div>
          </>}
          {screen === "colors" && <><div className="eyebrow">MINECRAFT · 16 FARBEN</div><h2 className="color-title">{colorTarget === "character" ? "DEINE CHARAKTERFARBE" : "DEINE STIRNBANDFARBE"}</h2><p>Wähle die Farbe für deinen Online-Charakter und sein Stirnband.</p>
            <div className="color-target-tabs"><button className={colorTarget === "character" ? "active" : ""} onClick={() => setColorTarget("character")}>CHARAKTER</button><button className={colorTarget === "headband" ? "active" : ""} onClick={() => setColorTarget("headband")}>STIRNBAND</button></div>
            <div className="palette-grid">{minecraftColors.map((entry, index) => { const selected = (colorTarget === "character" ? selectedColors : selectedHeadbandColors)[0] === index; return <button key={entry.name} className={selected ? "color-swatch selected" : "color-swatch"} onClick={() => colorTarget === "character" ? setSelectedColors(current => [index, current[1]]) : setSelectedHeadbandColors(current => [index, current[1]])} aria-label={entry.name} aria-pressed={selected}><i style={{ backgroundColor: entry.hex }} /><span>{entry.name}</span></button>; })}</div>
            <div className="color-picker-actions"><button className="primary" onClick={() => setScreen("online")}>ZURÜCK</button></div>
          </>}
          {screen === "arena" && <><div className="eyebrow">ARENA-AUSWAHL</div><h2 className="settings-title">SPIELWELT</h2><p>Wähle eine Spielwelt aus.</p>
            <button className={arenaChoice === 0 ? "arena-preview-card selected" : "arena-preview-card"} onClick={() => setArenaChoice(0)}><div className="arena-preview-image"><span className="preview-platform p1"></span><span className="preview-platform p2"></span><span className="preview-platform p3"></span><span className="preview-fighter"></span></div><strong>NEON ARENA</strong><small>{arenaChoice === 0 ? "AUSGEWÄHLT" : "AUSWÄHLEN"}</small></button>
            <button className={arenaChoice === 1 ? "arena-preview-card selected" : "arena-preview-card"} onClick={() => setArenaChoice(1)}><div className="arena-preview-image boxring-preview"><span className="boxring-ring"></span><i className="boxring-post left"></i><i className="boxring-post right"></i></div><strong>BOXRING</strong><small>{arenaChoice === 1 ? "AUSGEWÄHLT" : "AUSWÄHLEN"}</small></button><div className="settings-actions"><button className="primary" onClick={() => setScreen(arenaReturnScreen)}>ZURÜCK</button></div>
          </>}
        </div></div>}
        {screen === "game" && !hud.playing && <div className="overlay"><div className="modal"><div className="eyebrow">{hud.matchOver ? "MATCH GEWONNEN" : "RUNDE VORBEI"}</div><h2 className={hud.result === 0 ? "winner lime" : "winner pink"}>{winner} {hud.matchOver ? "GEWINNT!" : "PUNKT!"}</h2><p>{onlineMode === "local" ? "Der Kampf ist vorbei." : "Beide Spieler müssen Rematch wählen, um ein neues Match zu starten."}</p><div className="round-actions">{onlineMode !== "local" && <div className="rematch-vote"><div className="vote-count">{rematchVotes.filter(Boolean).length}/2</div><button className="primary" disabled={rematchVotes[selfIndex]} onClick={continueRound}>REMATCH</button></div>}<button className="secondary" onClick={disconnect}>HAUPTMENÜ</button></div></div></div>}
      </div>
      <div className="bottom"><div className="controls"><b>A</b><b>D</b> BEWEGEN · <b>W / SPACE</b> SPRINGEN<br/><b>8</b> SCHLAG · <b>9</b> TRITT · <b>S</b> DUCKEN</div><div className="hint">BEST OF 3 · FAIR PLAY</div><div className="controls right"><b>A</b><b>D</b> BEWEGEN · <b>W / SPACE</b> SPRINGEN<br/><b>8</b> SCHLAG · <b>9</b> TRITT · <b>S</b> DUCKEN</div><button className="reset" onClick={disconnect}>↻ ZUM MENÜ</button></div>
    </section><footer className="footer"><span>STICKMAN FIGHTER — ARENA FIGHTER</span><span>NO DOWNLOAD · JUST FIGHT</span></footer>
  </main>;
}

createRoot(document.getElementById("root")).render(<App />);
