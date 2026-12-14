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
  { left: "a", right: "d", jump: "w", punch: "8", kick: "9", kamehameha: "0", crouch: "s" },
  { left: "a", right: "d", jump: "w", punch: "8", kick: "9", kamehameha: "0", crouch: "s" },
];
const DEFAULT_LOCAL_CONTROLS = [
  { left: "a", right: "d", jump: "w", punch: "1", kick: "2", kamehameha: "3", crouch: "s" },
  { left: "arrowleft", right: "arrowright", jump: "arrowup", punch: "8", kick: "9", kamehameha: "0", crouch: "arrowdown" },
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
  { key: "kick", label: "Treten" }, { key: "kamehameha", label: "Energie-ball" }, { key: "crouch", label: "Ducken" },
];
const movementActions = controlActions.filter(action => ["left", "right", "jump", "crouch"].includes(action.key));
const attackActions = controlActions.filter(action => ["punch", "kick", "kamehameha"].includes(action.key));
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
const defaultColorIndices = [5, 14, 3, 4];
const defaultHeadbandColorIndices = [4, 4, 4, 4];
const defaultPlayerNames = ["NEON", "RIOT", "BLITZ", "NOVA"];
const MAX_ONLINE_PLAYERS = 4;
const spawnPositions = (count, arena = 0) => {
  if (arena === 1) {
    if (count === 4) return [660, 1070, 1490, 1900];
    if (count === 3) return [700, W / 2, W - 700];
    return [760, W - 760];
  }
  if (count === 4) return [240, 930, 1630, 2320];
  if (count === 3) return [280, W / 2, 2280];
  return [320, 2240];
};
const normalizePlayerName = (name, fallback) => String(name ?? "").replaceAll("\n", " ").replaceAll("\r", " ").trim().slice(0, 16) || fallback;
const fighterColor = f => minecraftColors[f.colorIndex ?? defaultColorIndices[f.i % defaultColorIndices.length]].hex;
const createRoomCode = () => String(Math.floor(100000 + Math.random() * 900000));
const createFighter = (i, x, colorIndex = defaultColorIndices[i % defaultColorIndices.length], name = defaultPlayerNames[i % defaultPlayerNames.length], headbandColorIndex = defaultHeadbandColorIndices[i % defaultHeadbandColorIndices.length], disconnected = false) => ({ i, colorIndex, headbandColorIndex, name, x, y: FLOOR, vx: 0, vy: 0, hp: disconnected ? 0 : 200, face: x < W / 2 ? 1 : -1, ground: true, jumps: 0, airTime: 0, landTime: 0, takeoffTime: 0, doubleJumpTime: 0, crouch: false, crouchAmount: 0, attack: null, attackTime: 0, attackDuration: 0, punchCooldown: 0, kickCooldown: 0, kamehamehaCooldown: 0, damageFreeTime: 0, ropeLaunchDirection: 0, ropeLaunchDistance: 0, hit: false, walk: 0, walkBlend: 0, flash: 0, disconnected });
const freshWorld = (scores = [0, 0], round = 1, colorIndices = defaultColorIndices, names = defaultPlayerNames, headbandColorIndices = defaultHeadbandColorIndices, disconnectedFlags = [], arena = 0) => {
  const count = Math.max(2, Math.min(MAX_ONLINE_PLAYERS, names.length || 2));
  const xs = spawnPositions(count, arena);
  return {
    fighters: Array.from({ length: count }, (_, i) => createFighter(i, xs[i], colorIndices[i] ?? defaultColorIndices[i], names[i] ?? defaultPlayerNames[i], headbandColorIndices[i] ?? defaultHeadbandColorIndices[i], Boolean(disconnectedFlags[i]))),
    projectiles: [], scores: Array.from({ length: count }, (_, i) => scores[i] ?? 0), round, elapsed: 0,
    playing: true, result: null, matchOver: false, pausedBy: null, prev: Array.from({ length: count }, () => ({})),
  };
};
const inputFor = (keys, i, bindings, spaceJump = true) => {
  const c = bindings[i];
  return { left: keys.has(c.left), right: keys.has(c.right), jump: keys.has(c.jump) || (spaceJump && keys.has(" ")), punch: keys.has(c.punch), kick: keys.has(c.kick), kamehameha: keys.has(c.kamehameha), crouch: keys.has(c.crouch) };
};
const EMPTY_INPUT = { left: false, right: false, jump: false, punch: false, kick: false, kamehameha: false, crouch: false };
const mergeInput = (k, t) => ({
  left: k.left || t.left,
  right: k.right || t.right,
  jump: k.jump || t.jump,
  punch: k.punch || t.punch,
  kick: k.kick || t.kick,
  kamehameha: k.kamehameha || t.kamehameha,
  crouch: k.crouch || t.crouch,
});
const hasNoPhysicalKeyboard = () => {
  if (typeof window === "undefined") return false;
  const coarse = window.matchMedia?.("(pointer: coarse)").matches;
  const noHover = window.matchMedia?.("(hover: none)").matches;
  const anyFine = window.matchMedia?.("(any-pointer: fine)").matches;
  const hasTouch = (navigator.maxTouchPoints ?? 0) > 0 || "ontouchstart" in window;
  return Boolean(hasTouch && ((coarse && noHover) || (coarse && !anyFine)));
};

function App() {
  const canvasRef = useRef(null), world = useRef(freshWorld()), keys = useRef(new Set());
  const touchInputs = useRef([{ ...EMPTY_INPUT }, { ...EMPTY_INPUT }]);
  const activeTouchPointers = useRef(new Map());
  const mode = useRef("local"), remoteInputs = useRef([{}, {}, {}, {}]), connections = useRef([]), guestConnection = useRef(null), peer = useRef(null), directoryPeer = useRef(null);
  const lobbyPlayersRef = useRef([]), matchSlotToIndexRef = useRef({ 0: 0 }), matchIndexToSlotRef = useRef([0]);
  const advanceRef = useRef(() => {}), disconnectRef = useRef(() => {}), pauseToggleRef = useRef(() => {});
  const [screen, setScreen] = useState("menu"), [onlineMode, setOnlineMode] = useState("local");
  const screenRef = useRef("menu");
  screenRef.current = screen;
  const [selfIndex, setSelfIndex] = useState(0);
  const selfIndexRef = useRef(0);
  const updateSelfIndex = idx => { selfIndexRef.current = idx; setSelfIndex(idx); };
  const [lobbyPlayers, setLobbyPlayers] = useState([]);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [touchControls, setTouchControls] = useState(hasNoPhysicalKeyboard);
  const [pressedButtons, setPressedButtons] = useState({});
  const [selectedColors, setSelectedColors] = useState([defaultColorIndices[0], defaultColorIndices[1]]), [selectedHeadbandColors, setSelectedHeadbandColors] = useState([defaultHeadbandColorIndices[0], defaultHeadbandColorIndices[1]]), [colorPlayer, setColorPlayer] = useState(0), [colorTarget, setColorTarget] = useState("character");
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
  const [readyFlags, setReadyFlags] = useState([false, false, false, false]), readyRef = useRef([false, false, false, false]);
  const [rematchVotes, setRematchVotes] = useState([false, false, false, false]), rematchRef = useRef([false, false, false, false]);
  const [status, setStatus] = useState("Bereit"), [room, setRoom] = useState(""), [joinCode, setJoinCode] = useState("");
  const [hud, setHud] = useState({ hp: [200, 200], disconnected: [false, false], colorIndices: [defaultColorIndices[0], defaultColorIndices[1]], scores: [0, 0], round: 1, elapsed: 0, result: null, matchOver: false, playing: true, pausedBy: null, names: [defaultPlayerNames[0], defaultPlayerNames[1]], attackCooldowns: [{ punch: 0, kick: 0, kamehameha: 0 }, { punch: 0, kick: 0, kamehameha: 0 }] });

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
    setHud({
      hp: w.fighters.map(f => f.hp),
      disconnected: w.fighters.map(f => Boolean(f.disconnected)),
      colorIndices: w.fighters.map((f, i) => f.colorIndex ?? defaultColorIndices[i]),
      scores: [...w.scores],
      round: w.round,
      elapsed: w.elapsed,
      result: w.result,
      matchOver: w.matchOver,
      playing: w.playing,
      pausedBy: w.pausedBy ?? null,
      names: w.fighters.map((f, i) => f.name ?? defaultPlayerNames[i]),
      attackCooldowns: w.fighters.map(f => ({ punch: f.punchCooldown ?? 0, kick: f.kickCooldown ?? 0, kamehameha: f.kamehamehaCooldown ?? 0 })),
    });
  };
  const broadcastFromHost = payload => {
    for (const conn of connections.current) {
      if (conn?.open) {
        try { conn.send(payload); } catch {}
      }
    }
  };
  const sendHostState = () => {
    if (mode.current !== "host") return;
    const w = world.current;
    broadcastFromHost({ type: "state", state: { fighters: w.fighters, projectiles: w.projectiles, scores: w.scores, round: w.round, elapsed: w.elapsed, playing: w.playing, result: w.result, matchOver: w.matchOver, pausedBy: w.pausedBy ?? null, hitEffect: w.hitEffect ?? null } });
  };
  const createArenaWorld = (scores = [0, 0], round = 1, colors = defaultColorIndices, names = [defaultPlayerNames[0], defaultPlayerNames[1]], headbands = defaultHeadbandColorIndices, disconnectedFlags = []) => (
    freshWorld(scores, round, colors, names, headbands, disconnectedFlags, arenaChoice)
  );
  const advance = () => {
    if (mode.current === "guest") { if (guestConnection.current?.open) guestConnection.current.send({ type: "next" }); return; }
    const w = world.current, scores = [...w.scores], round = w.matchOver ? 1 : w.round + 1;
    const colorIndices = w.fighters.map((f, i) => f.colorIndex ?? defaultColorIndices[i]);
    const names = w.fighters.map((f, i) => f.name ?? defaultPlayerNames[i]);
    const headbands = w.fighters.map((f, i) => f.headbandColorIndex ?? defaultHeadbandColorIndices[i]);
    const disconnectedFlags = w.fighters.map(f => Boolean(f.disconnected));
    world.current = createArenaWorld(w.matchOver ? scores.map(() => 0) : scores, round, colorIndices, names, headbands, disconnectedFlags);
    publishHud();
    sendHostState();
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
  function startOnlineMatch(scores = null, round = 1) {
    if (mode.current !== "host") return;
    const roster = [...lobbyPlayersRef.current].sort((a, b) => a.slot - b.slot);
    if (roster.length < 2) return;
    const slotMap = {};
    const indexToSlot = [];
    roster.forEach((entry, idx) => {
      slotMap[entry.slot] = idx;
      indexToSlot[idx] = entry.slot;
    });
    matchSlotToIndexRef.current = slotMap;
    matchIndexToSlotRef.current = indexToSlot;
    const colors = roster.map((entry, idx) => entry.colorIndex ?? defaultColorIndices[idx]);
    const names = roster.map((entry, idx) => entry.name ?? defaultPlayerNames[idx]);
    const headbands = roster.map((entry, idx) => entry.headbandColorIndex ?? defaultHeadbandColorIndices[idx]);
    const initialScores = Array.isArray(scores) ? scores : roster.map(() => 0);
    world.current = createArenaWorld(initialScores, round, colors, names, headbands);
    readyRef.current = [false, false, false, false]; setReadyFlags([false, false, false, false]);
    rematchRef.current = [false, false, false, false]; setRematchVotes([false, false, false, false]);
    remoteInputs.current = [{}, {}, {}, {}];
    updateSelfIndex(0);
    setScreen("game"); publishHud();
    roster.forEach((entry, idx) => {
      if (entry.slot === 0) return;
      const conn = connections.current[entry.slot];
      if (conn?.open) conn.send({ type: "start-match", state: world.current, playerIndex: idx });
    });
  }
  function setReady(slot, ready) {
    if (mode.current === "guest") {
      const next = [...readyRef.current]; next[slot] = ready; readyRef.current = next; setReadyFlags(next);
      if (guestConnection.current?.open) guestConnection.current.send({ type: "ready-state", player: slot, ready });
      return;
    }
    const next = [...readyRef.current]; next[slot] = ready; readyRef.current = next; setReadyFlags(next);
    broadcastFromHost({ type: "lobby-update", players: lobbyPlayersRef.current, readyFlags: next, arenaChoice });
    if (lobbyPlayersRef.current.length >= 2 && lobbyPlayersRef.current.every(pl => next[pl.slot])) startOnlineMatch(null, 1);
  }
  function voteForRematch(player) {
    if (mode.current === "local" || mode.current === "bot") { const w = world.current; const colors = w.fighters.map((f, i) => f.colorIndex ?? defaultColorIndices[i]); const names = w.fighters.map((f, i) => f.name ?? defaultPlayerNames[i]); const headbands = w.fighters.map((f, i) => f.headbandColorIndex ?? defaultHeadbandColorIndices[i]); world.current = createArenaWorld([0, 0], 1, colors, names, headbands); publishHud(); return; }
    if (mode.current === "guest") {
      const next = [...rematchRef.current]; next[player] = true; rematchRef.current = next; setRematchVotes(next);
      if (guestConnection.current?.open) guestConnection.current.send({ type: "rematch-vote", player });
      return;
    }
    const next = [...rematchRef.current]; next[player] = true; rematchRef.current = next; setRematchVotes(next);
    broadcastFromHost({ type: "rematch-state", rematchVotes: next });
    const connected = world.current.fighters.filter(f => !f.disconnected);
    if (connected.length >= 2 && connected.every(f => next[f.i])) startOnlineMatch(null, 1);
  }
  function hostGame() {
    connections.current.forEach(c => { try { c?.close(); } catch {} });
    guestConnection.current?.close(); peer.current?.destroy(); directoryPeer.current?.destroy();
    connections.current = []; guestConnection.current = null; peer.current = null; directoryPeer.current = null;
    setOnlineMode("host"); mode.current = "host"; updateSelfIndex(0); setStatus("Raum wird erstellt …"); setRoom("");
    const hostName = normalizePlayerName(playerName, "Spieler 1");
    const hostEntry = { slot: 0, name: hostName, colorIndex: selectedColors[0], headbandColorIndex: selectedHeadbandColors[0] };
    lobbyPlayersRef.current = [hostEntry];
    setLobbyPlayers([hostEntry]);
    readyRef.current = [false, false, false, false]; setReadyFlags([false, false, false, false]);
    rematchRef.current = [false, false, false, false]; setRematchVotes([false, false, false, false]);
    let attempts = 0;

    const handleGuestDeparture = slot => {
      const conn = connections.current[slot];
      connections.current[slot] = null;
      remoteInputs.current[slot] = {};
      if (!conn) return;

      lobbyPlayersRef.current = lobbyPlayersRef.current.filter(pl => pl.slot !== slot);
      setLobbyPlayers([...lobbyPlayersRef.current]);
      readyRef.current[slot] = false;
      setReadyFlags([...readyRef.current]);

      if (screenRef.current === "game") {
        const fighterIdx = matchSlotToIndexRef.current[slot];
        const w = world.current;
        if (Number.isInteger(fighterIdx) && w.fighters[fighterIdx]) {
          w.fighters[fighterIdx].disconnected = true;
          w.fighters[fighterIdx].hp = 0;
        }
        const remaining = w.fighters.filter(f => !f.disconnected);
        if (remaining.length <= 1) {
          disconnectRef.current(true);
          return;
        }
        if (w.pausedBy === fighterIdx) w.pausedBy = null;
        if (w.playing) {
          const alive = remaining.filter(f => f.hp > 0);
          if (alive.length === 1) {
            w.playing = false; w.result = alive[0].i; w.scores[alive[0].i]++; w.matchOver = w.scores[alive[0].i] >= 2;
          }
        } else if (remaining.every(f => rematchRef.current[f.i])) {
          startOnlineMatch(null, 1);
          return;
        }
        publishHud();
        sendHostState();
      } else if (screenRef.current === "ready") {
        if (lobbyPlayersRef.current.length <= 1) {
          setStatus("Spieler hat den Raum verlassen · warte auf weitere Spieler.");
          setScreen("create");
        } else {
          broadcastFromHost({ type: "lobby-update", players: lobbyPlayersRef.current, readyFlags: readyRef.current, arenaChoice });
          setStatus(`${lobbyPlayersRef.current.length}/4 Spieler im Raum · alle müssen bereit klicken.`);
          if (lobbyPlayersRef.current.every(pl => readyRef.current[pl.slot])) startOnlineMatch(null, 1);
        }
      }
    };

    const startHost = () => {
      attempts += 1;
      try {
        const p = new Peer(createRoomCode()); peer.current = p; let opened = false;
        p.on("open", id => { opened = true; setRoom(id); setStatus("Warte auf Gegner (bis zu 4 Spieler) · teile den Raumcode."); });
        p.on("connection", conn => {
          let assignedSlot = null;
          conn.on("data", data => {
            if (data?.type === "join-request") {
              if (screenRef.current === "game") {
                try { conn.send({ type: "join-rejected", reason: "started" }); } catch {}
                setTimeout(() => { try { conn.close(); } catch {} }, 100);
                return;
              }
              const freeSlot = [1, 2, 3].find(s => !connections.current[s]?.open);
              if (!freeSlot) {
                try { conn.send({ type: "join-rejected", reason: "full" }); } catch {}
                setTimeout(() => { try { conn.close(); } catch {} }, 100);
                return;
              }
              assignedSlot = freeSlot;
              connections.current[freeSlot] = conn;
              const guestName = normalizePlayerName(data.name, "Spieler " + (freeSlot + 1));
              const guestColor = Number.isInteger(data.colorIndex) && data.colorIndex >= 0 && data.colorIndex < minecraftColors.length ? data.colorIndex : defaultColorIndices[freeSlot];
              const guestHeadband = Number.isInteger(data.headbandColorIndex) && data.headbandColorIndex >= 0 && data.headbandColorIndex < minecraftColors.length ? data.headbandColorIndex : defaultHeadbandColorIndices[freeSlot];
              const entry = { slot: freeSlot, name: guestName, colorIndex: guestColor, headbandColorIndex: guestHeadband };
              lobbyPlayersRef.current = [...lobbyPlayersRef.current.filter(pl => pl.slot !== freeSlot), entry].sort((a, b) => a.slot - b.slot);
              setLobbyPlayers([...lobbyPlayersRef.current]);
              readyRef.current = readyRef.current.map((val, i) => (i === freeSlot ? false : val));
              setReadyFlags([...readyRef.current]);
              conn.send({ type: "join-accepted", slot: freeSlot, arenaChoice, players: lobbyPlayersRef.current, readyFlags: readyRef.current });
              broadcastFromHost({ type: "lobby-update", players: lobbyPlayersRef.current, readyFlags: readyRef.current, arenaChoice });
              setStatus(`${lobbyPlayersRef.current.length}/4 Spieler im Raum · alle müssen bereit klicken.`);
              setScreen("ready");
            }
            if (assignedSlot === null) return;
            if (data?.type === "ready-state") {
              const next = [...readyRef.current]; next[assignedSlot] = Boolean(data.ready); readyRef.current = next; setReadyFlags(next);
              broadcastFromHost({ type: "lobby-update", players: lobbyPlayersRef.current, readyFlags: next, arenaChoice });
              if (lobbyPlayersRef.current.length >= 2 && lobbyPlayersRef.current.every(pl => next[pl.slot])) startOnlineMatch(null, 1);
            }
            if (data?.type === "rematch-vote") {
              const fighterIdx = matchSlotToIndexRef.current[assignedSlot];
              if (Number.isInteger(fighterIdx)) {
                const next = [...rematchRef.current]; next[fighterIdx] = true; rematchRef.current = next; setRematchVotes(next);
                broadcastFromHost({ type: "rematch-state", rematchVotes: next });
                const connected = world.current.fighters.filter(f => !f.disconnected);
                if (connected.length >= 2 && connected.every(f => next[f.i])) startOnlineMatch(null, 1);
              }
            }
            if (data?.type === "input") {
              const fighterIdx = matchSlotToIndexRef.current[assignedSlot];
              if (Number.isInteger(fighterIdx)) remoteInputs.current[fighterIdx] = data.input;
            }
            if (data?.type === "next") advanceRef.current();
            if (data?.type === "pause") {
              const fighterIdx = matchSlotToIndexRef.current[assignedSlot];
              if (Number.isInteger(fighterIdx) && world.current.playing && world.current.pausedBy === null) {
                keys.current.clear();
                clearTouchInputs();
                world.current.pausedBy = fighterIdx;
                publishHud();
                sendHostState();
              }
            }
            if (data?.type === "resume") {
              const fighterIdx = matchSlotToIndexRef.current[assignedSlot];
              if (Number.isInteger(fighterIdx) && world.current.pausedBy === fighterIdx) {
                world.current.pausedBy = null;
                publishHud();
                sendHostState();
              }
            }
            if (data?.type === "leave-to-menu") handleGuestDeparture(assignedSlot);
          });
          conn.on("close", () => {
            if (assignedSlot !== null && connections.current[assignedSlot] === conn) handleGuestDeparture(assignedSlot);
          });
        });
        p.on("error", err => { if (peer.current !== p) return; if (!opened && err.type === "unavailable-id" && attempts < 10) { peer.current = null; p.destroy(); startHost(); } else setStatus("Verbindung fehlgeschlagen: " + err.type); });
      } catch { if (attempts < 10) startHost(); else setStatus("PeerJS konnte nicht gestartet werden."); }
    }; startHost();
  }
  function joinGame(code = joinCode.trim()) {
    code = code.trim(); if (!/^\d{6}$/.test(code)) { setStatus("Bitte einen 6-stelligen Zahlencode eingeben."); return; }
    connections.current.forEach(c => { try { c?.close(); } catch {} });
    guestConnection.current?.close(); peer.current?.destroy(); directoryPeer.current?.destroy();
    connections.current = []; guestConnection.current = null; peer.current = null; directoryPeer.current = null;
    setRoom(code); setOnlineMode("guest"); mode.current = "guest"; setStatus("Verbinde …");
    try {
      const p = new Peer(); peer.current = p;
      p.on("open", () => {
        const conn = p.connect(code, { reliable: true }); guestConnection.current = conn;
        conn.on("open", () => conn.send({ type: "join-request", colorIndex: selectedColors[0], headbandColorIndex: selectedHeadbandColors[0], name: normalizePlayerName(playerName, "Spieler") }));
        conn.on("data", data => {
          if (data?.type === "join-rejected") {
            setStatus(data.reason === "started" ? "Dieses Spiel läuft bereits." : data.reason === "full" ? "Dieser Raum ist bereits voll (max. 4 Spieler)." : "Beitritt nicht möglich.");
            setScreen("online"); conn.close(); p.destroy();
            if (guestConnection.current === conn) guestConnection.current = null;
            if (peer.current === p) peer.current = null;
          }
          if (data?.type === "join-accepted") {
            if (Number.isInteger(data.arenaChoice)) setArenaChoice(data.arenaChoice);
            const mySlot = Number.isInteger(data.slot) ? data.slot : 1;
            updateSelfIndex(mySlot);
            const list = Array.isArray(data.players) ? data.players : [];
            lobbyPlayersRef.current = list; setLobbyPlayers(list);
            const flags = Array.isArray(data.readyFlags) ? data.readyFlags : [false, false, false, false];
            readyRef.current = flags; setReadyFlags(flags);
            rematchRef.current = [false, false, false, false]; setRematchVotes([false, false, false, false]);
            setStatus(`${list.length}/4 Spieler im Raum · alle müssen bereit klicken.`); setScreen("ready");
          }
          if (data?.type === "lobby-update") {
            if (Number.isInteger(data.arenaChoice)) setArenaChoice(data.arenaChoice);
            const list = Array.isArray(data.players) ? data.players : [];
            lobbyPlayersRef.current = list; setLobbyPlayers(list);
            const flags = Array.isArray(data.readyFlags) ? data.readyFlags : [false, false, false, false];
            readyRef.current = flags; setReadyFlags(flags);
            setStatus(`${list.length}/4 Spieler im Raum · alle müssen bereit klicken.`);
          }
          if (data?.type === "rematch-state") {
            const votes = Array.isArray(data.rematchVotes) ? data.rematchVotes : [false, false, false, false];
            rematchRef.current = votes; setRematchVotes(votes);
          }
          if (data?.type === "start-match") {
            if (Number.isInteger(data.playerIndex)) updateSelfIndex(data.playerIndex);
            const count = data.state.fighters?.length || 2;
            world.current = { ...data.state, projectiles: data.state.projectiles || [], pausedBy: data.state.pausedBy ?? null, prev: Array.from({ length: count }, () => ({})) };
            readyRef.current = [false, false, false, false]; setReadyFlags([false, false, false, false]);
            rematchRef.current = [false, false, false, false]; setRematchVotes([false, false, false, false]);
            setStatus("Kampf läuft"); setScreen("game"); publishHud();
          }
          if (data?.type === "state") {
            const count = data.state.fighters?.length || 2;
            world.current = { ...data.state, projectiles: data.state.projectiles || [], pausedBy: data.state.pausedBy ?? null, prev: world.current.prev || Array.from({ length: count }, () => ({})) };
            publishHud();
          }
          if (data?.type === "leave-to-menu") disconnectRef.current(false);
        });
        conn.on("error", () => setStatus("Verbindung fehlgeschlagen"));
        conn.on("close", () => {
          if (guestConnection.current === conn) guestConnection.current = null;
          if (screenRef.current === "game" || screenRef.current === "ready") disconnectRef.current(false);
          else setStatus("Verbindung getrennt");
        });
      });
      p.on("error", err => setStatus("Verbindung fehlgeschlagen: " + err.type));
    } catch { setStatus("PeerJS konnte nicht gestartet werden."); }
  }
  function localGame() { mode.current = "local"; setOnlineMode("local"); updateSelfIndex(0); setStatus("Lokal · 2 Spieler"); world.current = createArenaWorld([0, 0], 1, selectedColors, ["Spieler 1", "Spieler 2"], selectedHeadbandColors); publishHud(); setScreen("game"); }
  function startBotGame() { mode.current = "bot"; setOnlineMode("local"); updateSelfIndex(0); setStatus("Lokal · Bot · " + botDifficulty); const labels = { leicht: "LEICHT", mittel: "MITTEL", schwer: "SCHWER" }; world.current = createArenaWorld([0, 0], 1, selectedColors, [normalizePlayerName(playerName, "Spieler 1"), "BOT · " + labels[botDifficulty]], selectedHeadbandColors); publishHud(); setScreen("game"); }
  function pauseGame() {
    if (screenRef.current !== "game" || !world.current.playing || world.current.pausedBy !== null) return;
    keys.current.clear();
    clearTouchInputs();
    if (mode.current === "guest") {
      world.current.pausedBy = selfIndexRef.current;
      publishHud();
      if (guestConnection.current?.open) guestConnection.current.send({ type: "pause" });
      return;
    }
    world.current.pausedBy = 0;
    publishHud();
    sendHostState();
  }
  function resumeGame() {
    if (world.current.pausedBy === null) return;
    keys.current.clear();
    clearTouchInputs();
    if (mode.current === "guest") {
      if (world.current.pausedBy !== selfIndexRef.current) return;
      world.current.pausedBy = null;
      publishHud();
      if (guestConnection.current?.open) guestConnection.current.send({ type: "resume" });
      return;
    }
    if (mode.current === "host" && world.current.pausedBy !== 0) return;
    world.current.pausedBy = null;
    publishHud();
    sendHostState();
  }
  pauseToggleRef.current = () => {
    if (screenRef.current !== "game" || !world.current.playing) return;
    if (world.current.pausedBy === null) pauseGame();
    else resumeGame();
  };
  function disconnect(notifyPeer = true) {
    const oldConns = [...connections.current], oldGuestConn = guestConnection.current, oldPeer = peer.current, oldDir = directoryPeer.current;
    connections.current = []; guestConnection.current = null; peer.current = null; directoryPeer.current = null;
    let sentLeave = false;
    if (notifyPeer) {
      if (oldGuestConn?.open) {
        try { oldGuestConn.send({ type: "leave-to-menu" }); sentLeave = true; } catch {}
      }
      for (const c of oldConns) {
        if (c?.open) {
          try { c.send({ type: "leave-to-menu" }); sentLeave = true; } catch {}
        }
      }
    }
    const cleanup = () => {
      oldConns.forEach(c => { try { c?.close(); } catch {} });
      try { oldGuestConn?.close(); } catch {}
      try { oldPeer?.destroy(); } catch {}
      try { oldDir?.destroy(); } catch {}
    };
    if (sentLeave) setTimeout(cleanup, 80);
    else cleanup();
    keys.current.clear();
    clearTouchInputs();
    lobbyPlayersRef.current = []; setLobbyPlayers([]);
    readyRef.current = [false, false, false, false]; setReadyFlags([false, false, false, false]);
    rematchRef.current = [false, false, false, false]; setRematchVotes([false, false, false, false]);
    remoteInputs.current = [{}, {}, {}, {}];
    updateSelfIndex(0);
    mode.current = "local"; setOnlineMode("local"); setRoom(""); setStatus("Bereit"); setScreen("menu"); world.current = createArenaWorld(); publishHud();
  }
  disconnectRef.current = disconnect;
  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { setStatus("Vollbild ist in diesem Browser nicht verfügbar."); }
  }
  async function copyRoom() {
    try { await navigator.clipboard.writeText(room); setStatus("Raumcode kopiert"); } catch { setStatus("Raumcode markieren und kopieren"); }
  }

  const syncTouchInputsFromPointers = () => {
    const next = [{ ...EMPTY_INPUT }, { ...EMPTY_INPUT }];
    const pressed = {};
    for (const { player, action } of activeTouchPointers.current.values()) {
      next[player][action] = true;
      pressed[`${player}-${action}`] = true;
    }
    touchInputs.current = next;
    setPressedButtons(pressed);
  };
  const clearTouchInputs = () => {
    if (activeTouchPointers.current.size === 0) return;
    activeTouchPointers.current.clear();
    touchInputs.current = [{ ...EMPTY_INPUT }, { ...EMPTY_INPUT }];
    setPressedButtons({});
  };
  const touchButtonProps = (player, action) => ({
    onPointerDown: e => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      e.preventDefault();
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
      activeTouchPointers.current.set(e.pointerId, { player, action });
      syncTouchInputsFromPointers();
    },
    onPointerUp: e => {
      if (!activeTouchPointers.current.has(e.pointerId)) return;
      activeTouchPointers.current.delete(e.pointerId);
      syncTouchInputsFromPointers();
    },
    onPointerCancel: e => {
      if (!activeTouchPointers.current.has(e.pointerId)) return;
      activeTouchPointers.current.delete(e.pointerId);
      syncTouchInputsFromPointers();
    },
    onLostPointerCapture: e => {
      if (!activeTouchPointers.current.has(e.pointerId)) return;
      activeTouchPointers.current.delete(e.pointerId);
      syncTouchInputsFromPointers();
    },
    onContextMenu: e => e.preventDefault(),
  });

  useEffect(() => {
    const syncFullscreen = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", syncFullscreen);
    return () => document.removeEventListener("fullscreenchange", syncFullscreen);
  }, []);

  useEffect(() => {
    const coarseMq = window.matchMedia?.("(pointer: coarse)");
    const fineMq = window.matchMedia?.("(any-pointer: fine)");
    const syncPointerMode = () => setTouchControls(hasNoPhysicalKeyboard());
    const onPhysicalKey = e => {
      if (!e.isTrusted || e.isComposing || e.key === "Unidentified" || e.key === "Process") return;
      if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
      setTouchControls(false);
    };
    const onTouchPointer = e => {
      if (e.pointerType === "touch" && hasNoPhysicalKeyboard()) setTouchControls(true);
    };
    coarseMq?.addEventListener?.("change", syncPointerMode);
    fineMq?.addEventListener?.("change", syncPointerMode);
    window.addEventListener("keydown", onPhysicalKey, true);
    window.addEventListener("pointerdown", onTouchPointer, true);
    return () => {
      coarseMq?.removeEventListener?.("change", syncPointerMode);
      fineMq?.removeEventListener?.("change", syncPointerMode);
      window.removeEventListener("keydown", onPhysicalKey, true);
      window.removeEventListener("pointerdown", onTouchPointer, true);
    };
  }, []);

  useEffect(() => {
    if (screen !== "game" || !hud.playing || !touchControls) clearTouchInputs();
  }, [screen, hud.playing, touchControls]);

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
      if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
      if (k === "escape" && screenRef.current === "game" && world.current.playing) {
        e.preventDefault();
        pauseToggleRef.current();
        return;
      }
      if (["arrowleft", "arrowright", "arrowup", "arrowdown", " "].includes(k)) e.preventDefault();
      keys.current.add(k);
    };
    const up = e => keys.current.delete(e.key.toLowerCase());
    const blur = () => { keys.current.clear(); clearTouchInputs(); };
    window.addEventListener("keydown", down); window.addEventListener("keyup", up); window.addEventListener("blur", blur);
    const canvas = canvasRef.current, ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
    const backgroundCanvas = document.createElement("canvas"), backgroundCtx = backgroundCanvas.getContext("2d", { alpha: false });
    const activePlatforms = arenaChoice === 1 ? [] : platforms;
    let renderScaleX = 1, renderScaleY = 1, resizeObserver = null;
    let raf, last = performance.now(), lastNet = 0, lastHud = 0;
    function attack(f, type) {
      const cooldownKey = type === "punch" ? "punchCooldown" : type === "kick" ? "kickCooldown" : "kamehamehaCooldown";
      if (f.attackTime > 0 || (f[cooldownKey] ?? 0) > 0) return;
      f[cooldownKey] = type === "punch" ? 1 : type === "kick" ? 2.5 : 10;
      f.attack = type;
      f.attackTime = type === "punch" ? 320 : type === "kick" ? 460 : 520;
      f.attackDuration = f.attackTime;
      f.hit = false;
    }
    function finish(winner) {
      const w = world.current; if (!w.playing) return;
      w.playing = false; w.result = winner; w.scores[winner]++; w.matchOver = w.scores[winner] >= 2;
    }
    function applyHit(attackerIndex, dir, d, damage, kbX, kbY, hitY, hitColor) {
      const hitCooldown = (damage * 1.2) / 10;
      d.hp = Math.max(0, d.hp - damage);
      d.damageFreeTime = 0;
      d.punchCooldown = Math.max(d.punchCooldown ?? 0, hitCooldown);
      d.kickCooldown = Math.max(d.kickCooldown ?? 0, hitCooldown);
      d.kamehamehaCooldown = Math.max(d.kamehamehaCooldown ?? 0, hitCooldown);
      d.vx = dir * kbX; d.vy = kbY;
      d.ground = false; d.flash = damage >= 100 ? 0.24 : 0.18;
      starBurst(d.x, hitY, hitColor);
      world.current.hitEffect = { id: ++hitEffectId, x: d.x, y: hitY, color: hitColor };
      if (d.hp <= 0) {
        burst(d.x, d.y - 80, fighterColor(d));
        const alive = world.current.fighters.filter(f => !f.disconnected && f.hp > 0);
        if (alive.length <= 1) finish(alive.length === 1 ? alive[0].i : attackerIndex);
      }
    }
    function strike(a, type) {
      const reach = type === "kick" ? 168 : 140;
      const hitCenter = a.y - (type === "kick" ? 58 : 140);
      const hitHalfHeight = 24;
      for (const d of world.current.fighters) {
        if (d.i === a.i || d.disconnected || d.hp <= 0) continue;
        const dx = d.x - a.x;
        const crouched = d.crouchAmount > .65;
        const targetTop = d.y - (crouched ? 100 : 200);
        const hitsVertically = hitCenter + hitHalfHeight >= targetTop && hitCenter - hitHalfHeight <= d.y;
        if (type === "punch" && crouched) continue;
        if (Math.abs(dx) > reach || !hitsVertically || dx * a.face < 0) continue;
        const damage = type === "kick" ? (crouched ? 40 : 20) : 10;
        applyHit(a.i, a.face, d, damage, type === "kick" ? 390 : 290, type === "kick" ? -150 : -70, d.y - (crouched ? 55 : 105), fighterColor(a));
        if (!world.current.playing) break;
      }
    }
    function burst(x, y, color) {
      for (let i = 0; i < 10; i++) {
        const a = Math.random() * Math.PI * 2, s = 80 + Math.random() * 200;
        particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 45, life: .45, color, size: 2 + Math.random() * 3 });
      }
    }
    let particles = [], hitEffectId = 0, lastHitEffectId = 0;
    const botBrain = { think: 0, attackWait: 0, move: 0, punch: 0, kick: 0, kamehameha: 0, jump: 0, crouch: 0, duckPulse: 0, duckRoll: 1, duckCycle: 4, playerPunches: 0, lastPlayerAttack: null, kameDodgeActive: false, kameCastPending: false, seenProjectileId: 0 };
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
        const canKame = canAct && botDifficulty !== "leicht" && distance > 210 && Math.abs(player.y - bot.y) < 120 && (bot.kamehamehaCooldown ?? 0) <= 0;
        if (canKame && Math.random() < (botDifficulty === "schwer" ? .45 : .25)) {
          botBrain.kamehameha = .07; botBrain.attackWait = 1.2;
        } else if (botDifficulty === "schwer" && canPunch && Math.random() < settings.attackChance) {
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
        if (playerAttack === "kamehameha") {
          botBrain.kameDodgeActive = botDifficulty === "schwer" ? true : botDifficulty === "mittel" ? Math.random() < .75 : false;
          botBrain.kameCastPending = true;
        }
        botBrain.lastPlayerAttack = playerAttack;
      }
      const incomingBalls = (world.current.projectiles || []).filter(p => p.owner === 0 && (bot.x - p.x) * p.dir > -45);
      for (const ball of incomingBalls) {
        if (ball.id !== botBrain.seenProjectileId) {
          botBrain.seenProjectileId = ball.id;
          if (botBrain.kameCastPending) botBrain.kameCastPending = false;
          else botBrain.kameDodgeActive = botDifficulty === "schwer" ? true : botDifficulty === "mittel" ? Math.random() < .75 : false;
        }
      }
      const activeBall = incomingBalls.find(ball => ball.y + ball.radius >= bot.y - 205 && ball.y - ball.radius <= bot.y + 15);
      const chargingKame = player.attack === "kamehameha" && player.attackTime > 0 && !player.hit && (bot.x - player.x) * player.face > -20;
      const chargeY = player.y - 115;
      const activeCharge = chargingKame && chargeY + 34 >= bot.y - 205 && chargeY - 34 <= bot.y + 15;
      if (!activeBall && !chargingKame) {
        botBrain.kameDodgeActive = false;
        botBrain.kameCastPending = false;
      }
      let dodgeJumpNeeded = false;
      if (botBrain.kameDodgeActive) {
        if (activeBall) {
          const eta = Math.max(0, (Math.abs(bot.x - activeBall.x) - 55) / (activeBall.speed || 1500));
          const needsAirClearance = bot.ground || (!bot.ground && bot.jumps < 2 && bot.y > activeBall.y - activeBall.radius - 22);
          if (eta <= .72 && needsAirClearance) dodgeJumpNeeded = true;
        } else if (activeCharge) {
          const chargeLeft = Math.max(0, (player.attackTime - 185) / 1000);
          const eta = chargeLeft + Math.max(0, Math.abs(bot.x - player.x) - 72) / 1500;
          const needsAirClearance = bot.ground || (!bot.ground && bot.jumps < 2 && bot.y > chargeY - 56);
          if (eta <= .72 && needsAirClearance) dodgeJumpNeeded = true;
        }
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
      if (fleeing || dodgeJumpNeeded) crouch = false;
      const jumpInput = dodgeJumpNeeded ? !world.current.prev?.[1]?.jump : botBrain.jump > 0;
      const input = { left: botBrain.move < 0, right: botBrain.move > 0, jump: jumpInput, punch: botBrain.punch > 0, kick: botBrain.kick > 0, kamehameha: botBrain.kamehameha > 0, crouch };
      botBrain.jump = Math.max(0, botBrain.jump - dt); botBrain.punch = Math.max(0, botBrain.punch - dt); botBrain.kick = Math.max(0, botBrain.kick - dt); botBrain.kamehameha = Math.max(0, botBrain.kamehameha - dt);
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
      const w = world.current; if (!w.playing || w.pausedBy !== null) return;
      w.elapsed += dt;
      const fighters = w.fighters;
      for (let i = 0; i < fighters.length; i++) {
        const f = fighters[i], cur = inputs[i] || {}, prev = w.prev[i] || {};
        if (f.disconnected || f.hp <= 0) { w.prev[i] = { ...cur }; continue; }
        const move = (cur.right ? 1 : 0) - (cur.left ? 1 : 0);
        if (f.attackTime <= 0) {
          if (fighters.length === 2) {
            const o = fighters[1 - i];
            if (o) f.face = o.x >= f.x ? 1 : -1;
          } else if (move !== 0) {
            f.face = move > 0 ? 1 : -1;
          }
        }
        f.crouch = cur.crouch && f.attackTime <= 0;
        f.crouchAmount += ((f.crouch ? 1 : 0) - f.crouchAmount) * Math.min(1, dt * 16);
        f.vx = move * (f.crouch ? 90 : 330) * (f.attack === "kamehameha" && f.attackTime > 0 ? .25 : 1);
        if (move && f.attack !== "kamehameha") f.walk += dt * 11;
        f.walkBlend = (f.walkBlend ?? 0) + (((move !== 0 && f.ground && f.attack !== "kamehameha") ? 1 : 0) - (f.walkBlend ?? 0)) * Math.min(1, dt * 14);
        f.landTime = Math.max(0, f.landTime - dt);
        f.punchCooldown = Math.max(0, f.punchCooldown - dt);
        f.kickCooldown = Math.max(0, f.kickCooldown - dt);
        f.kamehamehaCooldown = Math.max(0, (f.kamehamehaCooldown ?? 0) - dt);
        f.damageFreeTime = (f.damageFreeTime ?? 0) + dt;
        const regenDelay = arenaChoice === 0 ? 14 : 7;
        if (f.damageFreeTime >= regenDelay && f.hp < 200) f.hp = Math.min(200, f.hp + 10 * dt);
        f.doubleJumpTime = Math.max(0, f.doubleJumpTime - dt);
        f.takeoffTime = Math.max(0, f.takeoffTime - dt);
        if (cur.jump && !prev.jump && !f.crouch && f.attack !== "kamehameha" && (f.ground || f.jumps < 2)) {
          const secondJump = f.jumps === 1;
          f.vy = secondJump ? -780 : -900; f.jumps += 1; f.ground = false; f.airTime = 0; f.landTime = 0; f.takeoffTime = .11;
          f.doubleJumpTime = secondJump ? .34 : 0; jumpBurst(f, secondJump);
        }
        if (cur.punch && !prev.punch) attack(f, "punch");
        if (cur.kick && !prev.kick) attack(f, "kick");
        if (cur.kamehameha && !prev.kamehameha) attack(f, "kamehameha");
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
          if (f.attack === "kamehameha") {
            if (f.attackTime <= 185 && !f.hit) {
              f.hit = true;
              const px = f.x + f.face * 72, py = f.y - 115;
              w.projectiles = w.projectiles || [];
              w.projectiles.push({ id: ++hitEffectId, owner: f.i, x: px, y: py, dir: f.face, speed: 1500, radius: 34, age: 0 });
              burst(px, py, "#38b6ff");
            }
          } else {
            const active = f.attack === "punch" ? f.attackTime < 205 && f.attackTime > 115 : f.attackTime < 310 && f.attackTime > 195;
            if (active && !f.hit) { f.hit = true; strike(f, f.attack); }
          }
          if (f.attackTime === 0) f.attack = null;
        }
        f.flash = Math.max(0, f.flash - dt); w.prev[i] = { ...cur };
        if (!w.playing) break;
      }
      if (w.playing && Array.isArray(w.projectiles) && w.projectiles.length) {
        const remaining = [];
        for (const p of w.projectiles) {
          p.x += p.dir * p.speed * dt;
          p.age = (p.age || 0) + dt;
          if (Math.random() < .85) {
            particles.push({ x: p.x - p.dir * (10 + Math.random() * 24), y: p.y + (Math.random() - .5) * 32, vx: -p.dir * (80 + Math.random() * 140), vy: (Math.random() - .5) * 90, life: .26, color: Math.random() < .4 ? "#d9f4ff" : "#38b6ff", size: 3 + Math.random() * 3 });
          }
          let hitTarget = false;
          for (const d of w.fighters) {
            if (d.i === p.owner || d.disconnected || d.hp <= 0) continue;
            const crouched = d.crouchAmount > .65;
            const targetTop = d.y - (crouched ? 100 : 200);
            const hits = Math.abs(d.x - p.x) <= p.radius + 26 && p.y + p.radius >= targetTop && p.y - p.radius <= d.y;
            if (hits) {
              applyHit(p.owner, p.dir, d, 100, 520, -210, p.y, "#38b6ff");
              hitTarget = true;
              break;
            }
          }
          if (!w.playing) break;
          if (!hitTarget && p.x >= -120 && p.x <= W + 120) {
            remaining.push(p);
          }
        }
        w.projectiles = remaining;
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
      const easeOut = t => { t = clamp(t); return 1 - (1 - t) * (1 - t) * (1 - t); };
      const now = performance.now();
      const moving = f.ground && Math.abs(f.vx) > 8;
      const wb = f.ground ? clamp(f.walkBlend ?? (moving ? 1 : 0)) : 0;
      const gait = Math.sin(f.walk);
      const idlePhase = now * .0042 + f.i * 2.1;
      const idleBreath = Math.sin(idlePhase) * 1.8;
      const idleSway = Math.cos(idlePhase * .5) * 1.1;
      const rising = !f.ground && f.vy < -80, falling = !f.ground && f.vy >= -80;
      const rise = rising ? clamp(-f.vy / 610) : 0;
      const fall = falling ? clamp(f.vy / 620) : 0;
      const landing = f.landTime > 0 ? Math.sin(Math.PI * (1 - f.landTime / .22)) : 0;
      const crouch = ease(f.crouchAmount || 0);
      const takeoff = f.takeoffTime > 0 ? ease(f.takeoffTime / .11) : 0;
      const attackProgress = f.attackDuration ? 1 - f.attackTime / f.attackDuration : 0;
      const punch = f.attack === "punch" && f.attackTime > 0;
      const kick = f.attack === "kick" && f.attackTime > 0;
      const kame = f.attack === "kamehameha" && f.attackTime > 0;
      const punchWind = punch ? ease(attackProgress / .17) * (1 - ease((attackProgress - .16) / .10)) : 0;
      const extension = punch ? Math.min(easeOut((attackProgress - .16) / .16), ease((.78 - attackProgress) / .22)) : 0;
      const kickChamber = kick ? Math.min(ease(attackProgress / .16), ease((.86 - attackProgress) / .22)) : 0;
      const kickLift = kick ? Math.min(easeOut((attackProgress - .15) / .17), ease((.75 - attackProgress) / .20)) : 0;
      const kameCharge = kame ? Math.min(ease(attackProgress / .26), 1 - ease((attackProgress - .58) / .10)) : 0;
      const kameFire = kame ? Math.min(easeOut((attackProgress - .60) / .14), ease((1 - attackProgress) / .18)) : 0;
      const recoil = f.flash > 0 ? Math.sin((f.flash / .18) * Math.PI * .5) : 0;
      const stride = wb * gait * 18;
      const backLift = wb * Math.max(0, -gait);
      const frontLift = wb * Math.max(0, gait);
      const bob = wb * Math.abs(Math.sin(f.walk * 2)) * 3.5;
      const squashX = 1 + landing * .17 + takeoff * .08 + crouch * .08;
      const squashY = (rising ? 1 + .08 * rise : falling ? 1 - .055 * fall : 1) * (1 - .5 * crouch) - landing * .14 - takeoff * .10;
      const lean = (wb * .075) + (1 - wb) * idleSway * .012 - takeoff * .07 - punchWind * .11 + extension * .13 - kickLift * .11 - kameCharge * .13 + kameFire * .15 - recoil * .18;
      const flipAngle = f.doubleJumpTime > 0 && !punch && !kick && !kame ? ease(1 - f.doubleJumpTime / .34) * Math.PI * 2 : 0;

      ctx.save(); ctx.translate(f.x, f.y + bob); ctx.scale(f.face * squashX * 1.5, squashY * 1.5);
      if (f.doubleJumpTime > 0) {
        const t = 1 - f.doubleJumpTime / .34;
        ctx.globalAlpha = Math.max(0, f.doubleJumpTime / .34) * .65; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(0, -68, 24 + t * 31, 12 + t * 15, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
      }
      if (flipAngle) { ctx.translate(0, -65); ctx.rotate(flipAngle); ctx.translate(0, 65); }
      ctx.rotate(lean);

      if (!f.ground && Math.abs(f.vy) > 190) {
        const trail = clamp(Math.abs(f.vy) / 650) * .22;
        ctx.globalAlpha = trail; figureLine(-17, -83, -35, -68, 2, color); figureLine(17, -96, 35, -80, 2, color); ctx.globalAlpha = 1;
      }

      const breathOffset = (1 - wb) * (1 - crouch) * idleBreath;
      const sy = -89 + breathOffset + landing * 3;
      const hy = -49 + breathOffset * .55 + landing * 5;
      let backKnee, backFoot, frontKnee, frontFoot;
      if (takeoff) {
        backKnee = [-14, -22]; backFoot = [-23, -5]; frontKnee = [15, -24]; frontFoot = [25, -5];
      } else if (rising) {
        backKnee = [-14 - rise * 3, -29 - rise * 5]; backFoot = [-24, -18 - rise * 8];
        frontKnee = [14 + rise * 2, -34 - rise * 4]; frontFoot = [25, -22 - rise * 9];
      } else if (falling) {
        backKnee = [-20 - fall * 4, -22 + fall * 5]; backFoot = [-33 - fall * 4, -5];
        frontKnee = [15 + fall * 5, -20 - fall * 5]; frontFoot = [31 + fall * 3, -25 - fall * 3];
      } else {
        backKnee = [-10 + stride * .85, -24 + (1 - wb) * idleBreath * .45 - backLift * 10 - landing * 11];
        backFoot = [-16 + stride * 1.25, -2 - backLift * 9 - landing * 1];
        frontKnee = [12 - stride * .85, -24 + (1 - wb) * idleBreath * .45 - frontLift * 10 - landing * 11];
        frontFoot = [19 - stride * 1.25, -2 - frontLift * 9 - landing * 1];
      }
      if (f.ground && crouch > .02) {
        const bend = crouch * 17;
        backKnee = [-14, -12 - bend]; backFoot = [-25, -2];
        frontKnee = [14, -12 - bend]; frontFoot = [25, -2];
      }
      if (kickChamber > .04) {
        backKnee = [-13, -23]; backFoot = [-20, -2];
        frontKnee = [13 + kickChamber * 17 - kickLift * 2, -26 - kickChamber * 19 - kickLift * 4];
        frontFoot = [21 + kickChamber * 10 + kickLift * 50, -28 - kickChamber * 16 - kickLift * 26];
      }
      if (kickLift > .45) {
        ctx.globalAlpha = (kickLift - .45) * .45;
        figureLine(frontFoot[0] - 26, frontFoot[1] + 6, frontFoot[0], frontFoot[1], 3, color);
        ctx.globalAlpha = 1;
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
        const guardBob = (1 - wb) * idleBreath * .9;
        leftElbow = [-14 - wb * gait * 9, -76 + wb * gait * 7 + guardBob]; leftHand = [-20 - wb * gait * 13 + (1 - wb) * 6, -62 + wb * gait * 10 - (1 - wb) * 14 + guardBob];
        rightElbow = [13 + wb * gait * 9, -75 - wb * gait * 7 + guardBob]; rightHand = [20 + wb * gait * 13 + (1 - wb) * 4, -61 - wb * gait * 10 - (1 - wb) * 17 + guardBob];
      }
      if (punchWind > .02) {
        rightElbow = [13 - punchWind * 19, -76 - punchWind * 5];
        rightHand = [18 - punchWind * 25, -83 - punchWind * 4];
        leftElbow = [-12, -76]; leftHand = [-4, -90];
      }
      if (extension > .02) {
        rightElbow = [14 + extension * 14, -84 - extension * 2];
        rightHand = [22 + extension * 52, -85 - extension * 4];
        leftElbow = [-14, -77]; leftHand = [-6, -92];
        if (extension > .45) {
          ctx.globalAlpha = (extension - .45) * .45;
          figureLine(rightHand[0] - 26, rightHand[1], rightHand[0], rightHand[1], 3, color);
          ctx.globalAlpha = 1;
        }
      }
      if (kickChamber > .04) {
        rightElbow = [16 + kickLift * 4, -77]; rightHand = [26 + kickLift * 6, -92];
        leftElbow = [-16, -73]; leftHand = [-26, -63];
      }
      if (kameCharge > .02) {
        leftElbow = [-14, -69]; leftHand = [-18, -59];
        rightElbow = [-7, -65]; rightHand = [-14, -56];
      }
      if (kameFire > .02) {
        leftElbow = [14 + kameFire * 10, -84]; leftHand = [24 + kameFire * 24, -83];
        rightElbow = [16 + kameFire * 11, -78]; rightHand = [26 + kameFire * 26, -77];
      }
      if (recoil > .05) {
        leftElbow = [leftElbow[0] - recoil * 6, leftElbow[1] - recoil * 5];
        leftHand = [leftHand[0] - recoil * 10, leftHand[1] - recoil * 8];
        rightElbow = [rightElbow[0] + recoil * 5, rightElbow[1] - recoil * 4];
        rightHand = [rightHand[0] + recoil * 8, rightHand[1] - recoil * 7];
      }
      figureLine(0, sy, leftElbow[0], leftElbow[1], 6, color); figureLine(leftElbow[0], leftElbow[1], leftHand[0], leftHand[1], 5, color);
      figureLine(0, sy, rightElbow[0], rightElbow[1], 6, color); figureLine(rightElbow[0], rightElbow[1], rightHand[0], rightHand[1], 5, color);
      if (kameCharge > .02) {
        const orbR = 4 + kameCharge * 11 + Math.sin(now * .045) * 1.5;
        ctx.save(); ctx.translate(-16, -58);
        ctx.shadowColor = "#38b6ff"; ctx.shadowBlur = 18;
        ctx.globalAlpha = .75 * kameCharge; ctx.fillStyle = "#38b6ff";
        ctx.beginPath(); ctx.arc(0, 0, orbR * 1.45, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = .95 * kameCharge; ctx.fillStyle = "#e6f9ff";
        ctx.beginPath(); ctx.arc(0, 0, orbR * .72, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }

      const headY = -117 + breathOffset * 1.1 - rise * 2 + fall * 2 + landing * 3;
      const headband = minecraftColors[f.headbandColorIndex ?? defaultHeadbandColorIndices[f.i]].hex;
      const tailWave = Math.sin(now * .009 + f.i * 1.7 + f.walk * .6) * (2.5 + wb * 3.5 + Math.min(5, Math.abs(f.vy) / 140));
      const tailTrailX = clamp((f.vx * f.face) / 330, -1, 1) * -10 - extension * 5 - kickLift * 3;
      const tailTrailY = clamp(f.vy / 700, -1, 1) * -8;
      ctx.beginPath(); ctx.moveTo(-14, headY - 12);
      ctx.quadraticCurveTo(-20 + tailTrailX * .4 + tailWave * .35, headY - 4 + tailTrailY * .4, -18 + tailTrailX * .75 + tailWave * .7, headY + 9 + tailTrailY * .75);
      ctx.quadraticCurveTo(-16 + tailTrailX + tailWave, headY + 19 + tailTrailY, -22 + tailTrailX * 1.15 + tailWave * 1.2, headY + 30 + tailTrailY);
      ctx.quadraticCurveTo(-10 + tailTrailX * .6 + tailWave * .6, headY + 21 + tailTrailY * .6, -12 + tailTrailX * .2 + tailWave * .2, headY + 8 + tailTrailY * .2);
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
      const labelY = f.y + bob + ((flipAngle ? -136 : headY - 19) * squashY * 1.5) - 16;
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
      const fighters = world.current.fighters;
      fighters.filter(f => !f.disconnected && (fighters.length === 2 || f.hp > 0)).forEach(drawFighter);
      for (const p of world.current.projectiles || []) {
        const pulse = 1 + Math.sin(performance.now() * .035 + p.id) * .08;
        const r = (p.radius || 34) * pulse;
        ctx.save();
        const tailGrad = ctx.createLinearGradient(p.x - p.dir * 120, p.y, p.x + p.dir * r, p.y);
        tailGrad.addColorStop(0, "rgba(56, 182, 255, 0)");
        tailGrad.addColorStop(.65, "rgba(56, 182, 255, .42)");
        tailGrad.addColorStop(1, "rgba(214, 245, 255, .85)");
        ctx.fillStyle = tailGrad;
        ctx.beginPath();
        ctx.moveTo(p.x - p.dir * 120, p.y);
        ctx.lineTo(p.x, p.y - r * .72);
        ctx.lineTo(p.x, p.y + r * .72);
        ctx.closePath();
        ctx.fill();
        ctx.shadowColor = "#38b6ff"; ctx.shadowBlur = 28;
        const orbGrad = ctx.createRadialGradient(p.x, p.y, r * .15, p.x, p.y, r * 1.35);
        orbGrad.addColorStop(0, "#ffffff");
        orbGrad.addColorStop(.38, "#9ce6ff");
        orbGrad.addColorStop(.72, "rgba(33, 150, 243, .85)");
        orbGrad.addColorStop(1, "rgba(33, 150, 243, 0)");
        ctx.fillStyle = orbGrad;
        ctx.beginPath(); ctx.arc(p.x, p.y, r * 1.35, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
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
      draw();
    }
    function loop(now) {
      const realDt = Math.min(.033, (now - last) / 1000 || 0); last = now;
      if (screen !== "game") { draw(); return; }
      const dt = realDt;
      const currentMode = mode.current;
      const paused = world.current.pausedBy !== null;
      if (!paused) {
        if (currentMode === "local" || currentMode === "host") {
          const bindings = currentMode === "local" ? localControlBindingsRef.current : controlBindingsRef.current;
          const local = mergeInput(inputFor(keys.current, 0, bindings, currentMode !== "local"), touchInputs.current[0]);
          if (currentMode === "local") {
            const remote = mergeInput(inputFor(keys.current, 1, bindings, false), touchInputs.current[1]);
            step(dt, [local, remote]);
          } else {
            const allInputs = world.current.fighters.map((_, idx) => (idx === 0 ? local : remoteInputs.current[idx] || {}));
            step(dt, allInputs);
          }
        } else if (currentMode === "bot") {
          const human = mergeInput(inputFor(keys.current, 0, controlBindingsRef.current, true), touchInputs.current[0]);
          step(dt, [human, botInput(dt)]);
        } else if (currentMode === "guest") {
          const effect = world.current.hitEffect;
          if (effect && effect.id !== lastHitEffectId) { lastHitEffectId = effect.id; starBurst(effect.x, effect.y, effect.color); }
          if (guestConnection.current?.open) guestConnection.current.send({ type: "input", input: mergeInput(inputFor(keys.current, 0, controlBindingsRef.current), touchInputs.current[0]) });
        }
        for (const p of particles) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 450 * dt; if (p.spin) p.rotation = (p.rotation || 0) + p.spin * dt; }
        particles = particles.filter(p => p.life > 0);
      }
      if (currentMode === "host" && now - lastNet > 70) {
        sendHostState();
        lastNet = now;
      }
      draw();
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
  const winner = hud.result === null ? "" : hud.names?.[hud.result] || defaultPlayerNames[hud.result] || "SPIELER";
  const winnerColor = hud.result !== null ? minecraftColors[hud.colorIndices?.[hud.result] ?? defaultColorIndices[hud.result]]?.hex : undefined;
  const hudBindings = mode.current === "bot"
    ? [controlBindings[0], { punch: "BOT", kick: "BOT", kamehameha: "BOT" }]
    : onlineMode === "local"
      ? localControlBindings
      : hud.hp.map(() => controlBindings[0]);
  const bottomLeft = mode.current === "bot" || onlineMode !== "local" ? controlBindings[0] : localControlBindings[0];
  const bottomRight = mode.current === "bot" ? null : onlineMode === "local" ? localControlBindings[1] : hud.hp.length > 2 ? null : controlBindings[0];
  const activeOnlineFightersCount = Math.max(2, hud.hp.filter((_, i) => !hud.disconnected?.[i]).length);
  const activeRematchCount = hud.hp.filter((_, i) => !hud.disconnected?.[i] && rematchVotes[i]).length;
  const continueRound = () => voteForRematch(selfIndex);

  return <main className="app">
    <header className="topline"><div className={screen === "menu" ? "brand brand-hidden" : "brand"}>STICK<span>MAN</span> FIGHTER</div><div className="header-actions"><a className="lobby-return" href="https://kakteen.github.io/Kakteen-Lobby/">ZURÜCK ZUR LOBBY ↗</a><button className="fullscreen-toggle" onClick={toggleFullscreen} aria-label={isFullscreen ? "Vollbild verlassen" : "Vollbild aktivieren"} title={isFullscreen ? "Vollbild verlassen" : "Vollbild aktivieren"}>{isFullscreen ? "VOLLBILD AUS" : "VOLLBILD ⛶"}</button></div><div className="local-tag"><i /> {screen === "game" && onlineMode !== "local" ? `ONLINE · ${hud.hp.length} SPIELER` : "ARENA FIGHTER"}</div></header>
    <section className="cabinet">
      {screen === "game" ? (hud.hp.length > 2 ? <div className={"hud hud-multi players-" + hud.hp.length}>
        <div className="versus multi"><div className="round">RUNDE {hud.round}</div><div className="timer">{clock}</div>{hud.playing && hud.pausedBy === null && <button type="button" className="pause-button" onClick={pauseGame} aria-label="Spiel pausieren">⏸ PAUSE</button>}</div>
        <div className="multi-players">
          {hud.hp.map((hp, i) => {
            const pColor = minecraftColors[hud.colorIndices?.[i] ?? defaultColorIndices[i]].hex;
            const isOut = hud.disconnected?.[i] || hp <= 0;
            const b = hudBindings[i] || controlBindings[0];
            const cds = hud.attackCooldowns?.[i] || {};
            return <div key={i} className={isOut ? "player multi-card ko" : "player multi-card"}>
              <div className="name-row"><span className="name" style={{ color: pColor }}>{hud.names?.[i] ?? defaultPlayerNames[i]}</span><span className="subname">{hud.disconnected?.[i] ? "WEG" : hp <= 0 ? "K.O." : i === selfIndex ? "DU" : "S" + (i + 1)}</span></div>
              <div className="bar"><div className="fill" style={{ width: Math.min(100, hp / 2) + "%", "--fighter-color": pColor }} /></div>
              <div className="multi-meta">
                <div className="attack-hints">
                  <div className={cds.punch > 0 ? "attack-hint cooling" : "attack-hint"} title="Schlagen"><span className="attack-icon" aria-hidden="true">✊</span><kbd>{formatBinding(b.punch)}</kbd>{cds.punch > 0 && <span className="cooldown-time">{formatCooldown(cds.punch)}s</span>}</div>
                  <div className={cds.kick > 0 ? "attack-hint cooling" : "attack-hint"} title="Treten"><span className="attack-icon" aria-hidden="true">🦶</span><kbd>{formatBinding(b.kick)}</kbd>{cds.kick > 0 && <span className="cooldown-time">{formatCooldown(cds.kick)}s</span>}</div>
                  <div className={cds.kamehameha > 0 ? "attack-hint cooling" : "attack-hint"} title="Energie-ball"><span className="attack-icon kame-icon" aria-hidden="true" /><kbd>{formatBinding(b.kamehameha)}</kbd>{cds.kamehameha > 0 && <span className="cooldown-time">{formatCooldown(cds.kamehameha)}s</span>}</div>
                </div>
                <div className="score">SIEGE {hud.scores[i] ?? 0}</div>
              </div>
            </div>;
          })}
        </div>
      </div> : <div className="hud">
        <div className="player"><div className="name-row"><span className="name p1" style={{ color: minecraftColors[hud.colorIndices[0] ?? defaultColorIndices[0]].hex }}>{hud.names?.[0] ?? "NEON"}</span><span className="subname">SPIELER 01</span></div><div className="bar"><div className="fill" style={{ width: Math.min(100, hud.hp[0] / 2) + "%", "--fighter-color": minecraftColors[hud.colorIndices[0] ?? defaultColorIndices[0]].hex }} /></div><div className="attack-hints"><div className={hud.attackCooldowns?.[0]?.punch > 0 ? "attack-hint cooling" : "attack-hint"} title="Schlagen"><span className="attack-icon" aria-hidden="true">✊</span><kbd>{formatBinding(hudBindings[0].punch)}</kbd>{hud.attackCooldowns?.[0]?.punch > 0 && <span className="cooldown-time">{formatCooldown(hud.attackCooldowns[0].punch)}s</span>}</div><div className={hud.attackCooldowns?.[0]?.kick > 0 ? "attack-hint cooling" : "attack-hint"} title="Treten"><span className="attack-icon" aria-hidden="true">🦶</span><kbd>{formatBinding(hudBindings[0].kick)}</kbd>{hud.attackCooldowns?.[0]?.kick > 0 && <span className="cooldown-time">{formatCooldown(hud.attackCooldowns[0].kick)}s</span>}</div><div className={hud.attackCooldowns?.[0]?.kamehameha > 0 ? "attack-hint cooling" : "attack-hint"} title="Energie-ball"><span className="attack-icon kame-icon" aria-hidden="true" /><kbd>{formatBinding(hudBindings[0].kamehameha)}</kbd>{hud.attackCooldowns?.[0]?.kamehameha > 0 && <span className="cooldown-time">{formatCooldown(hud.attackCooldowns[0].kamehameha)}s</span>}</div></div><div className="score">SIEGE&nbsp; {hud.scores[0]}</div></div>
        <div className="versus"><div className="round">RUNDE {hud.round}</div><div className="timer">{clock}</div>{hud.playing && hud.pausedBy === null && <button type="button" className="pause-button" onClick={pauseGame} aria-label="Spiel pausieren">⏸ PAUSE</button>}</div>
        <div className="player right"><div className="name-row"><span className="name p2" style={{ color: minecraftColors[hud.colorIndices[1] ?? defaultColorIndices[1]].hex }}>{hud.names?.[1] ?? "RIOT"}</span><span className="subname">SPIELER 02</span></div><div className="bar"><div className="fill p2fill" style={{ width: Math.min(100, hud.hp[1] / 2) + "%", "--fighter-color": minecraftColors[hud.colorIndices[1] ?? defaultColorIndices[1]].hex }} /></div><div className="attack-hints"><div className={hud.attackCooldowns?.[1]?.punch > 0 ? "attack-hint cooling" : "attack-hint"} title="Schlagen"><span className="attack-icon" aria-hidden="true">✊</span><kbd>{formatBinding(hudBindings[1].punch)}</kbd>{hud.attackCooldowns?.[1]?.punch > 0 && <span className="cooldown-time">{formatCooldown(hud.attackCooldowns[1].punch)}s</span>}</div><div className={hud.attackCooldowns?.[1]?.kick > 0 ? "attack-hint cooling" : "attack-hint"} title="Treten"><span className="attack-icon" aria-hidden="true">🦶</span><kbd>{formatBinding(hudBindings[1].kick)}</kbd>{hud.attackCooldowns?.[1]?.kick > 0 && <span className="cooldown-time">{formatCooldown(hud.attackCooldowns[1].kick)}s</span>}</div><div className={hud.attackCooldowns?.[1]?.kamehameha > 0 ? "attack-hint cooling" : "attack-hint"} title="Energie-ball"><span className="attack-icon kame-icon" aria-hidden="true" /><kbd>{formatBinding(hudBindings[1].kamehameha)}</kbd>{hud.attackCooldowns?.[1]?.kamehameha > 0 && <span className="cooldown-time">{formatCooldown(hud.attackCooldowns[1].kamehameha)}s</span>}</div></div><div className="score">SIEGE&nbsp; {hud.scores[1]}</div></div>
      </div>) : screen === "menu" ? <div className="menu-title"><span>STICKMAN</span> FIGHTER</div> : null}
      <div className="stage"><canvas ref={canvasRef} width={W} height={H} />
        {screen === "game" && hud.playing && hud.pausedBy === null && touchControls && (
          mode.current === "local" ? (
            <div className="touch-controls dual" aria-label="Touch-Steuerung für zwei Spieler">
              <div className="touch-player-pad">
                <div className="touch-player-label" style={{ color: minecraftColors[hud.colorIndices[0] ?? defaultColorIndices[0]].hex }}>SPIELER 01</div>
                <div className="touch-dual-row">
                  <div className="touch-dpad compact">
                    <button type="button" className={pressedButtons["0-jump"] ? "touch-btn dir up active" : "touch-btn dir up"} aria-label="Spieler 1 Springen" {...touchButtonProps(0, "jump")}>▲</button>
                    <button type="button" className={pressedButtons["0-left"] ? "touch-btn dir left active" : "touch-btn dir left"} aria-label="Spieler 1 Links" {...touchButtonProps(0, "left")}>◀</button>
                    <button type="button" className={pressedButtons["0-crouch"] ? "touch-btn dir down active" : "touch-btn dir down"} aria-label="Spieler 1 Ducken" {...touchButtonProps(0, "crouch")}>▼</button>
                    <button type="button" className={pressedButtons["0-right"] ? "touch-btn dir right active" : "touch-btn dir right"} aria-label="Spieler 1 Rechts" {...touchButtonProps(0, "right")}>▶</button>
                  </div>
                  <div className="touch-actions compact">
                    <button type="button" className={pressedButtons["0-punch"] ? "touch-btn action active" : hud.attackCooldowns?.[0]?.punch > 0 ? "touch-btn action cooling" : "touch-btn action"} aria-label="Spieler 1 Schlagen" {...touchButtonProps(0, "punch")}><span>✊</span>{hud.attackCooldowns?.[0]?.punch > 0 && <em className="touch-cd">{formatCooldown(hud.attackCooldowns[0].punch)}s</em>}</button>
                    <button type="button" className={pressedButtons["0-kick"] ? "touch-btn action active" : hud.attackCooldowns?.[0]?.kick > 0 ? "touch-btn action cooling" : "touch-btn action"} aria-label="Spieler 1 Treten" {...touchButtonProps(0, "kick")}><span>🦶</span>{hud.attackCooldowns?.[0]?.kick > 0 && <em className="touch-cd">{formatCooldown(hud.attackCooldowns[0].kick)}s</em>}</button>
                    <button type="button" className={pressedButtons["0-kamehameha"] ? "touch-btn action kame active" : hud.attackCooldowns?.[0]?.kamehameha > 0 ? "touch-btn action kame cooling" : "touch-btn action kame"} aria-label="Spieler 1 Energie-ball" {...touchButtonProps(0, "kamehameha")}><span className="kame-icon" aria-hidden="true" />{hud.attackCooldowns?.[0]?.kamehameha > 0 && <em className="touch-cd">{formatCooldown(hud.attackCooldowns[0].kamehameha)}s</em>}</button>
                  </div>
                </div>
              </div>
              <div className="touch-player-pad right">
                <div className="touch-player-label" style={{ color: minecraftColors[hud.colorIndices[1] ?? defaultColorIndices[1]].hex }}>SPIELER 02</div>
                <div className="touch-dual-row">
                  <div className="touch-actions compact">
                    <button type="button" className={pressedButtons["1-punch"] ? "touch-btn action active" : hud.attackCooldowns?.[1]?.punch > 0 ? "touch-btn action cooling" : "touch-btn action"} aria-label="Spieler 2 Schlagen" {...touchButtonProps(1, "punch")}><span>✊</span>{hud.attackCooldowns?.[1]?.punch > 0 && <em className="touch-cd">{formatCooldown(hud.attackCooldowns[1].punch)}s</em>}</button>
                    <button type="button" className={pressedButtons["1-kick"] ? "touch-btn action active" : hud.attackCooldowns?.[1]?.kick > 0 ? "touch-btn action cooling" : "touch-btn action"} aria-label="Spieler 2 Treten" {...touchButtonProps(1, "kick")}><span>🦶</span>{hud.attackCooldowns?.[1]?.kick > 0 && <em className="touch-cd">{formatCooldown(hud.attackCooldowns[1].kick)}s</em>}</button>
                    <button type="button" className={pressedButtons["1-kamehameha"] ? "touch-btn action kame active" : hud.attackCooldowns?.[1]?.kamehameha > 0 ? "touch-btn action kame cooling" : "touch-btn action kame"} aria-label="Spieler 2 Energie-ball" {...touchButtonProps(1, "kamehameha")}><span className="kame-icon" aria-hidden="true" />{hud.attackCooldowns?.[1]?.kamehameha > 0 && <em className="touch-cd">{formatCooldown(hud.attackCooldowns[1].kamehameha)}s</em>}</button>
                  </div>
                  <div className="touch-dpad compact">
                    <button type="button" className={pressedButtons["1-jump"] ? "touch-btn dir up active" : "touch-btn dir up"} aria-label="Spieler 2 Springen" {...touchButtonProps(1, "jump")}>▲</button>
                    <button type="button" className={pressedButtons["1-left"] ? "touch-btn dir left active" : "touch-btn dir left"} aria-label="Spieler 2 Links" {...touchButtonProps(1, "left")}>◀</button>
                    <button type="button" className={pressedButtons["1-crouch"] ? "touch-btn dir down active" : "touch-btn dir down"} aria-label="Spieler 2 Ducken" {...touchButtonProps(1, "crouch")}>▼</button>
                    <button type="button" className={pressedButtons["1-right"] ? "touch-btn dir right active" : "touch-btn dir right"} aria-label="Spieler 2 Rechts" {...touchButtonProps(1, "right")}>▶</button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="touch-controls single" aria-label="Touch-Steuerung">
              <div className="touch-dpad">
                <button type="button" className={pressedButtons["0-jump"] ? "touch-btn dir up active" : "touch-btn dir up"} aria-label="Springen" {...touchButtonProps(0, "jump")}>▲</button>
                <button type="button" className={pressedButtons["0-left"] ? "touch-btn dir left active" : "touch-btn dir left"} aria-label="Links bewegen" {...touchButtonProps(0, "left")}>◀</button>
                <button type="button" className={pressedButtons["0-crouch"] ? "touch-btn dir down active" : "touch-btn dir down"} aria-label="Ducken" {...touchButtonProps(0, "crouch")}>▼</button>
                <button type="button" className={pressedButtons["0-right"] ? "touch-btn dir right active" : "touch-btn dir right"} aria-label="Rechts bewegen" {...touchButtonProps(0, "right")}>▶</button>
              </div>
              <div className="touch-actions">
                <button type="button" className={pressedButtons["0-punch"] ? "touch-btn action active" : hud.attackCooldowns?.[onlineMode === "local" ? 0 : selfIndex]?.punch > 0 ? "touch-btn action cooling" : "touch-btn action"} aria-label="Schlagen" {...touchButtonProps(0, "punch")}><span>✊</span><small>SCHLAG</small>{hud.attackCooldowns?.[onlineMode === "local" ? 0 : selfIndex]?.punch > 0 && <em className="touch-cd">{formatCooldown(hud.attackCooldowns[onlineMode === "local" ? 0 : selfIndex].punch)}s</em>}</button>
                <button type="button" className={pressedButtons["0-kick"] ? "touch-btn action active" : hud.attackCooldowns?.[onlineMode === "local" ? 0 : selfIndex]?.kick > 0 ? "touch-btn action cooling" : "touch-btn action"} aria-label="Treten" {...touchButtonProps(0, "kick")}><span>🦶</span><small>TRITT</small>{hud.attackCooldowns?.[onlineMode === "local" ? 0 : selfIndex]?.kick > 0 && <em className="touch-cd">{formatCooldown(hud.attackCooldowns[onlineMode === "local" ? 0 : selfIndex].kick)}s</em>}</button>
                <button type="button" className={pressedButtons["0-kamehameha"] ? "touch-btn action kame active" : hud.attackCooldowns?.[onlineMode === "local" ? 0 : selfIndex]?.kamehameha > 0 ? "touch-btn action kame cooling" : "touch-btn action kame"} aria-label="Energie-ball" {...touchButtonProps(0, "kamehameha")}><span className="kame-icon" aria-hidden="true" /><small>E-BALL</small>{hud.attackCooldowns?.[onlineMode === "local" ? 0 : selfIndex]?.kamehameha > 0 && <em className="touch-cd">{formatCooldown(hud.attackCooldowns[onlineMode === "local" ? 0 : selfIndex].kamehameha)}s</em>}</button>
              </div>
            </div>
          )
        )}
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
            <div className="settings-actions"><button className="secondary" onClick={() => setScreen("localMode")}>ZURÜCK</button></div>
          </>}
          {screen === "localSettings" && <><div className="eyebrow">LOKALES SPIEL · STEUERUNG</div><h2 className="settings-title">SPIELER {settingsPlayer + 1}</h2>
            <div className="settings-player-tabs">{[0, 1].map(player => <button key={player} className={settingsPlayer === player ? "settings-player-tab active" : "settings-player-tab"} onClick={() => { bindingCaptureRef.current = null; setBindingCapture(null); setSettingsPlayer(player); setSettingsMessage(""); }}>SPIELER {player + 1}</button>)}</div>
            <div className="keybind-grid">
              <div className="keybind-section-title">BEWEGUNG</div>
              {movementActions.map(action => { const waiting = bindingCapture?.scope === "local" && bindingCapture?.player === settingsPlayer && bindingCapture?.action === action.key; return <div className="keybind-row" key={action.key}><span>{action.label}</span><button className={waiting ? "keybind-button waiting" : "keybind-button"} onClick={() => beginBindingCapture(settingsPlayer, action.key, "local")}>{waiting ? "TASTE DRÜCKEN…" : formatBinding(localControlBindings[settingsPlayer][action.key])}</button></div>; })}
              <div className="keybind-section-title">ANGRIFFE</div>
              {attackActions.map(action => { const waiting = bindingCapture?.scope === "local" && bindingCapture?.player === settingsPlayer && bindingCapture?.action === action.key; return <div className="keybind-row" key={action.key}><span>{action.label}</span><button className={waiting ? "keybind-button waiting" : "keybind-button"} onClick={() => beginBindingCapture(settingsPlayer, action.key, "local")}>{waiting ? "TASTE DRÜCKEN…" : formatBinding(localControlBindings[settingsPlayer][action.key])}</button></div>; })}
            </div>
            <div className="settings-message">{settingsMessage || (settingsPlayer === 0 ? "Standard: W/A/D/S · 1 schlagen · 2 treten · 3 Energie-ball" : "Standard: Pfeiltasten · 8 schlagen · 9 treten · 0 Energie-ball")}</div>
            <div className="settings-actions"><button className="secondary" onClick={resetLocalControls}>ZURÜCKSETZEN</button><button className="primary" onClick={() => setScreen(localReturnScreen)}>ZURÜCK</button></div>
          </>}
          {screen === "localColors" && <><div className="eyebrow">LOKALES SPIEL · MINECRAFT-FARBEN</div><h2 className="color-title">SPIELER {colorPlayer + 1}</h2>
            <div className="color-player-tabs">{[0, 1].map(player => <button key={player} className={colorPlayer === player ? "color-player-tab active" : "color-player-tab"} onClick={() => setColorPlayer(player)}><i style={{ backgroundColor: minecraftColors[(colorTarget === "character" ? selectedColors : selectedHeadbandColors)[player]].hex }} /> SPIELER {player + 1}</button>)}</div>
            <div className="color-target-tabs"><button className={colorTarget === "character" ? "active" : ""} onClick={() => setColorTarget("character")}>CHARAKTER</button><button className={colorTarget === "headband" ? "active" : ""} onClick={() => setColorTarget("headband")}>STIRNBAND</button></div>
            <div className="palette-grid">{minecraftColors.map((entry, index) => { const selected = (colorTarget === "character" ? selectedColors : selectedHeadbandColors)[colorPlayer] === index; return <button key={entry.name} className={selected ? "color-swatch selected" : "color-swatch"} onClick={() => colorTarget === "character" ? setSelectedColors(current => current.map((value, player) => player === colorPlayer ? index : value)) : setSelectedHeadbandColors(current => current.map((value, player) => player === colorPlayer ? index : value))} aria-label={entry.name + " für " + (colorTarget === "character" ? "Spieler" : "Stirnband von Spieler") + " " + (colorPlayer + 1)} aria-pressed={selected}><i style={{ backgroundColor: entry.hex }} /><span>{entry.name}</span></button>; })}</div>
            <div className="color-picker-actions"><button className="primary" onClick={() => setScreen(localReturnScreen)}>ZURÜCK</button></div>
          </>}
          {screen === "online" && <><div className="eyebrow">ONLINE · 2–4 SPIELER</div><h2 className="settings-title">ONLINE-LOBBY</h2>
            <label className="player-name-input"><span>DEIN NAME · MAX. 16 ZEICHEN</span><input value={playerName} onChange={e => setPlayerName(e.target.value.slice(0, 16))} maxLength={16} autoComplete="nickname" placeholder="Namen eingeben" /></label>
            <div className="online-options"><button className="primary" onClick={() => setScreen("create")}>RAUM ERSTELLEN</button><button className="secondary" onClick={() => { setSettingsReturnScreen("online"); setScreen("onlineSettings"); }}>EINSTELLUNGEN</button><button className="secondary" onClick={() => setScreen("colors")}>FARBE</button><button className="secondary" onClick={() => { setArenaReturnScreen("online"); setScreen("arena"); }}>ARENA</button></div>
            <div className="room-browser"><div className="room-browser-heading"><strong>RÄUME</strong><button className="text-button" onClick={refreshRooms}>AKTUALISIEREN ↻</button></div>
              {rooms.length ? <div className="room-list">{rooms.map(item => <button className="room-card" key={item.id} onClick={() => joinGame(item.id)}><span>RAUM {item.id}</span><b>BEITRETEN →</b></button>)}</div> : <div className="room-empty">Keine Räume sichtbar. Alternativ einen Code eingeben.</div>}
              <div className="join-row"><input value={joinCode} onChange={e => setJoinCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))} inputMode="numeric" maxLength={6} placeholder="6-stelliger Zahlencode" /><button className="secondary" onClick={() => joinGame()}>BEITRETEN</button></div>
            </div><div className="status">{status}</div><div className="settings-actions"><button className="secondary" onClick={() => { directoryPeer.current?.destroy(); directoryPeer.current = null; setScreen("menu"); }}>ZURÜCK</button></div>
          </>}
          {screen === "create" && <><div className="eyebrow">ONLINE · NEUER RAUM</div><h2 className="settings-title">RAUM ERSTELLEN</h2><p>Erstelle einen Raum und teile den sechsstelligen Raumcode mit bis zu 3 weiteren Spielern.</p>
            {room && <div className="room-code"><span>{room}</span><button onClick={copyRoom}>KOPIEREN</button></div>}
            <div className="settings-actions"><button className="secondary" onClick={() => { connections.current.forEach(c => { try { c?.close(); } catch {} }); connections.current = []; guestConnection.current?.close(); guestConnection.current = null; peer.current?.destroy(); peer.current = null; mode.current = "local"; setOnlineMode("local"); setRoom(""); openOnlineMenu(); }}>ZURÜCK</button><button className="primary" onClick={() => hostGame()}>RAUM ERSTELLEN</button></div><div className="status">{status}</div>
          </>}
          {screen === "ready" && <><div className="eyebrow">ONLINE · RAUM {room || joinCode} · {lobbyPlayers.length}/4 SPIELER</div><h2 className="settings-title">BEREIT?</h2><p>Der Kampf startet mit 2, 3 oder 4 Spielern, sobald alle im Raum bereit sind.</p>
            {room && <div className="room-code"><span>{room}</span><button onClick={copyRoom}>KOPIEREN</button></div>}
            <div className="lobby-roster">{lobbyPlayers.map(pl => <div key={pl.slot} className={readyFlags[pl.slot] ? "lobby-player ready" : "lobby-player"}><i style={{ backgroundColor: minecraftColors[pl.colorIndex ?? defaultColorIndices[pl.slot]].hex }} /><span>{pl.name}{pl.slot === 0 ? " (HOST)" : ""}{pl.slot === selfIndex ? " · DU" : ""}</span><b>{readyFlags[pl.slot] ? "✓" : "…"}</b></div>)}</div>
            <div className="ready-count">{lobbyPlayers.filter(pl => readyFlags[pl.slot]).length}/{Math.max(2, lobbyPlayers.length)} BEREIT</div>
            <div className="settings-actions"><button className="secondary" onClick={() => disconnect(true)}>ABBRECHEN</button><button className="primary ready-button" disabled={readyFlags[selfIndex] || lobbyPlayers.length < 2} onClick={() => setReady(selfIndex, true)}>{readyFlags[selfIndex] ? "BEREIT ✓" : "BEREIT"}</button></div>
            <div className="status">{status}</div>
          </>}
          {screen === "onlineSettings" && <><div className="eyebrow">ONLINE · SEKTOR 1</div><h2 className="settings-title">STEUERUNG</h2><p>A/D bewegen · W oder Leertaste springen · S ducken · 8 schlagen · 9 treten · 0 Energie-ball.</p>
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
        {screen === "game" && hud.playing && hud.pausedBy !== null && <div className="overlay"><div className="modal pause-modal">{onlineMode !== "local" && hud.pausedBy !== selfIndex ? <><div className="eyebrow">ONLINE · PAUSE</div><h2 className="settings-title">PAUSIERT</h2><p className="pause-notice">Ein Spieler hat das Spiel pausiert.</p></> : <><div className="eyebrow">SPIEL PAUSIERT</div><h2 className="settings-title">PAUSE</h2><div className="pause-actions"><button type="button" className="primary" onClick={resumeGame}>WEITER</button><button type="button" className="secondary" onClick={() => disconnect(true)}>ZURÜCK INS MENÜ</button></div></>}</div></div>}
        {screen === "game" && !hud.playing && <div className="overlay"><div className="modal"><div className="eyebrow">{hud.matchOver ? "MATCH GEWONNEN" : "RUNDE VORBEI"}</div><h2 className={hud.result === 0 ? "winner lime" : "winner pink"} style={winnerColor ? { color: winnerColor } : undefined}>{winner} {hud.matchOver ? "GEWINNT!" : "PUNKT!"}</h2><p>{!hud.matchOver ? "Best of 3 — bereit für die nächste Runde?" : onlineMode === "local" ? "Der Kampf ist vorbei. Zeit für eine Revanche?" : "Alle verbundenen Spieler müssen Rematch wählen, um ein neues Match zu starten."}</p><div className="round-actions">{!hud.matchOver ? <button className="primary" onClick={advance}>WEITERKÄMPFEN</button> : onlineMode === "local" ? <button className="primary" onClick={advance}>REVANCHE</button> : <div className="rematch-vote"><div className="vote-count">{activeRematchCount}/{activeOnlineFightersCount}</div><button className="primary" disabled={rematchVotes[selfIndex]} onClick={continueRound}>REMATCH</button></div>}<button className="secondary" onClick={() => disconnect(true)}>HAUPTMENÜ</button></div></div></div>}
      </div>
      {touchControls && screen === "game" ? (
        <div className="bottom touch-bottom"><div className="hint">TOUCH-STEUERUNG AKTIV · BEST OF 3</div><button className="reset" onClick={() => disconnect(true)}>↻ ZUM MENÜ</button></div>
      ) : (
        <div className="bottom"><div className="controls"><b>{formatBinding(bottomLeft.left)}</b><b>{formatBinding(bottomLeft.right)}</b> BEWEGEN · <b>{formatBinding(bottomLeft.jump)}{mode.current === "bot" || onlineMode !== "local" ? " / SPACE" : ""}</b> SPRINGEN<br/><b>{formatBinding(bottomLeft.punch)}</b> SCHLAG · <b>{formatBinding(bottomLeft.kick)}</b> TRITT · <b>{formatBinding(bottomLeft.kamehameha)}</b> ENERGIE-BALL · <b>{formatBinding(bottomLeft.crouch)}</b> DUCKEN</div><div className="hint">BEST OF 3 · FAIR PLAY</div><div className="controls right">{bottomRight ? <><b>{formatBinding(bottomRight.left)}</b><b>{formatBinding(bottomRight.right)}</b> BEWEGEN · <b>{formatBinding(bottomRight.jump)}{onlineMode !== "local" ? " / SPACE" : ""}</b> SPRINGEN<br/><b>{formatBinding(bottomRight.punch)}</b> SCHLAG · <b>{formatBinding(bottomRight.kick)}</b> TRITT · <b>{formatBinding(bottomRight.kamehameha)}</b> ENERGIE-BALL · <b>{formatBinding(bottomRight.crouch)}</b> DUCKEN</> : mode.current === "bot" ? <><b>BOT</b> STEUERT SICH SELBST<br/>SCHWIERIGKEIT: <b>{botDifficulty.toUpperCase()}</b></> : <><b>ONLINE</b> · {hud.hp.length} SPIELER<br/>GEGNER ÜBER <b>PEER-TO-PEER</b></>}</div><button className="reset" onClick={() => disconnect(true)}>↻ ZUM MENÜ</button></div>
      )}
    </section><footer className="footer"><span>STICKMAN FIGHTER — ARENA FIGHTER</span><span>NO DOWNLOAD · JUST FIGHT</span></footer>
  </main>;
}

createRoot(document.getElementById("root")).render(<App />);
