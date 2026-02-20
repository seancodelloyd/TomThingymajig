import { useState, useRef, useCallback, useEffect } from "react";

// ============================================================
// ROLE DEFINITIONS & VALID COMPOSITIONS
// ============================================================
const ALL_ROLES = ["QDPS", "DPS", "ADPS", "QHeal", "AHeal"];

const COMP_A = ["QDPS", "AHeal", "DPS", "DPS", "DPS"];
const COMP_B = ["ADPS", "QHeal", "DPS", "DPS", "DPS"];
const VALID_COMPS = [
  { id: "A", label: "QDPS + AHeal + 3 DPS", slots: COMP_A },
  { id: "B", label: "ADPS + QHeal + 3 DPS", slots: COMP_B },
];

const STRATEGIES = [
  { id: "longest_wait", label: "Longest Wait First" },
  { id: "specialists", label: "Specialists First" },
  { id: "maximize", label: "Maximise Teams" },
];

const DEFAULT_WEIGHTS = { QDPS: 25, DPS: 85, ADPS: 25, QHeal: 20, AHeal: 20 };

// ============================================================
// MATCHING ENGINE
// ============================================================
function tryAssign(players, slots, used, slotIdx) {
  if (slotIdx === slots.length) return [];
  const role = slots[slotIdx];
  for (let i = 0; i < players.length; i++) {
    if (used[i]) continue;
    if (players[i].roles[role]) {
      used[i] = true;
      const rest = tryAssign(players, slots, used, slotIdx + 1);
      if (rest !== null) return [{ playerIdx: i, role }, ...rest];
      used[i] = false;
    }
  }
  return null;
}

function tryFormTeam(players) {
  for (const comp of VALID_COMPS) {
    const used = new Array(players.length).fill(false);
    const assignment = tryAssign(players, comp.slots, used, 0);
    if (assignment) return { comp: comp.id, compLabel: comp.label, assignment };
  }
  return null;
}

function findTeam(queue, strategy) {
  if (queue.length < 5) return null;
  let sorted = [...queue];
  if (strategy === "longest_wait") sorted.sort((a, b) => a.joinedAt - b.joinedAt);
  else if (strategy === "specialists") sorted.sort((a, b) => {
    return Object.values(a.roles).filter(Boolean).length - Object.values(b.roles).filter(Boolean).length;
  });
  const n = Math.min(sorted.length, 25);
  for (let a = 0; a < n - 4; a++)
    for (let b = a + 1; b < n - 3; b++)
      for (let c = b + 1; c < n - 2; c++)
        for (let d = c + 1; d < n - 1; d++)
          for (let e = d + 1; e < n; e++) {
            const group = [sorted[a], sorted[b], sorted[c], sorted[d], sorted[e]];
            const result = tryFormTeam(group);
            if (result) return { players: group, ...result };
          }
  return null;
}

function findAllTeams(queue, strategy) {
  const teams = [];
  let remaining = [...queue];
  let safety = 0;
  while (remaining.length >= 5 && safety < 100) {
    safety++;
    const result = findTeam(remaining, strategy);
    if (!result) break;
    const ids = new Set(result.players.map((p) => p.id));
    teams.push(result);
    remaining = remaining.filter((p) => !ids.has(p.id));
  }
  return { teams, remaining };
}

// ============================================================
// CSV PARSER
// ============================================================
function parseCSV(text) {
  const lines = text.trim().split(/\r?\n/);
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map((h) => h.trim());
  const nameIdx = headers.findIndex((h) => h.toLowerCase() === "name");
  const players = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(",").map((c) => c.trim());
    if (cols.length < headers.length) continue;
    const name = nameIdx >= 0 ? cols[nameIdx] : `Player${i}`;
    const roles = {};
    ALL_ROLES.forEach((r) => {
      const ci = headers.findIndex((h) => h.toUpperCase() === r.toUpperCase());
      roles[r] = ci >= 0 && cols[ci].toUpperCase() === "TRUE";
    });
    if (Object.values(roles).some(Boolean)) players.push({ name, roles });
  }
  return players;
}

// ============================================================
// NAME GENERATOR
// ============================================================
const PRE = ["Shadow","Storm","Fire","Ice","Dark","Light","Iron","Silver","Blood","Void","Crystal","Thunder","Frost","Night","Dawn","Solar","Lunar","Neon","Crimson","Azure","Ghost","Steel","Ember","Thorn","Venom","Mystic","Savage","Silent","Wild","Noble","Rune","Hex","Flux","Blaze","Gloom","Havoc","Dusk","Ash","Bolt","Grim","Chaos","Raven","Drake","Onyx","Jade","Cobalt","Scarlet","Ivory","Obsidian","Violet"];
const SUF = ["blade","walker","born","heart","strike","weaver","hunter","fang","guard","mage","fury","song","wolf","crow","shade","smith","wrath","bane","root","veil","spark","seer","claw","rider","flame","wind","stone","drift","fall","bloom","thorn","breaker","keeper","caller","lance","ghost","ward","pyre","arc","run","blitz","fist","hawk","fox","edge","peak","tide","crush","lock","shell"];

function generateName(used) {
  for (let i = 0; i < 300; i++) {
    const n = PRE[Math.floor(Math.random() * PRE.length)] + SUF[Math.floor(Math.random() * SUF.length)];
    if (!used.has(n)) { used.add(n); return n; }
  }
  return `Player${Math.floor(Math.random() * 99999)}`;
}

function generatePool(count, weights) {
  const used = new Set();
  return Array.from({ length: count }, () => {
    const name = generateName(used);
    const roles = {};
    let any = false;
    ALL_ROLES.forEach((r) => { roles[r] = Math.random() * 100 < (weights[r] ?? 50); if (roles[r]) any = true; });
    if (!any) roles[ALL_ROLES[Math.floor(Math.random() * ALL_ROLES.length)]] = true;
    return { name, roles };
  });
}

// ============================================================
// ROLE COLORS
// ============================================================
const ROLE_STYLE = {
  QDPS:  { bg: "#FF9F0A", fg: "#fff" },
  DPS:   { bg: "#FF453A", fg: "#fff" },
  ADPS:  { bg: "#AF52DE", fg: "#fff" },
  QHeal: { bg: "#34C759", fg: "#fff" },
  AHeal: { bg: "#32ADE6", fg: "#fff" },
};

function RoleBadge({ role, dim, assigned }) {
  const s = ROLE_STYLE[role] || { bg: "#8E8E93", fg: "#fff" };
  return (
    <span style={{
      display: "inline-block",
      padding: "2px 8px",
      borderRadius: 6,
      fontSize: 11,
      fontWeight: 600,
      background: dim ? "#F2F2F7" : s.bg,
      color: dim ? "#C7C7CC" : s.fg,
      border: assigned ? `2px solid ${s.bg}` : "none",
      marginRight: 4,
      marginBottom: 2,
      letterSpacing: 0.3,
      transition: "all 0.25s ease",
    }}>
      {role}
    </span>
  );
}

function formatWait(ms) {
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  return `${Math.floor(s / 60)}m ${s % 60}s`;
}

function Label({ children }) {
  return (
    <div style={{ fontSize: 11, color: "#86868B", fontWeight: 500, marginBottom: 5 }}>
      {children}
    </div>
  );
}

// ============================================================
// MAIN COMPONENT
// ============================================================
export default function QueueSimulator() {
  const [pool, setPool] = useState([]);
  const [poolIndex, setPoolIndex] = useState(0);
  const [queue, setQueue] = useState([]);
  const [teams, setTeams] = useState([]);
  const [running, setRunning] = useState(false);
  const [arrivalRate, setArrivalRate] = useState(3);
  const [strategy, setStrategy] = useState("longest_wait");
  const [genCount, setGenCount] = useState(200);
  const [weights, setWeights] = useState(DEFAULT_WEIGHTS);
  const [stats, setStats] = useState({ totalTeams: 0, totalPlayers: 0, avgWait: 0 });
  const [now, setNow] = useState(Date.now());
  const [speed, setSpeed] = useState(1000);

  const nextId = useRef(1);
  const interval = useRef(null);
  const queueRef = useRef([]);
  const poolRef = useRef([]);
  const poolIdxRef = useRef(0);
  const teamsRef = useRef([]);
  const statsRef = useRef({ totalTeams: 0, totalPlayers: 0, totalWait: 0 });
  const arrivalRef = useRef(3);
  const stratRef = useRef("longest_wait");
  const accum = useRef(0);
  const speedRef = useRef(1000);
  const fileRef = useRef(null);

  useEffect(() => { arrivalRef.current = arrivalRate; }, [arrivalRate]);
  useEffect(() => { stratRef.current = strategy; }, [strategy]);
  useEffect(() => { speedRef.current = speed; }, [speed]);

  useEffect(() => {
    if (running) {
      if (interval.current) clearInterval(interval.current);
      interval.current = setInterval(tick, speed);
    }
    return () => { if (interval.current) clearInterval(interval.current); };
  }, [speed, running]);

  const tick = useCallback(() => {
    const t = Date.now();
    setNow(t);
    accum.current += arrivalRef.current;
    const toAdd = Math.floor(accum.current);
    accum.current -= toAdd;
    let idx = poolIdxRef.current;
    for (let i = 0; i < toAdd && idx < poolRef.current.length; i++) {
      queueRef.current.push({ ...poolRef.current[idx], id: nextId.current++, joinedAt: t });
      idx++;
    }
    poolIdxRef.current = idx;
    setPoolIndex(idx);
    const { teams: formed, remaining } = findAllTeams(queueRef.current, stratRef.current);
    if (formed.length > 0) {
      const newTeams = formed.map((f) => ({
        id: nextId.current++, comp: f.comp, compLabel: f.compLabel,
        members: f.assignment.map((a) => ({
          player: f.players[a.playerIdx], role: a.role,
          waitTime: t - f.players[a.playerIdx].joinedAt,
        })),
        formedAt: t,
      }));
      newTeams.forEach((team) => {
        statsRef.current.totalTeams++;
        statsRef.current.totalPlayers += team.members.length;
        statsRef.current.totalWait += team.members.reduce((s, m) => s + m.waitTime, 0);
      });
      queueRef.current = remaining;
      teamsRef.current = [...newTeams, ...teamsRef.current].slice(0, 80);
      setTeams([...teamsRef.current]);
      setStats({
        totalTeams: statsRef.current.totalTeams,
        totalPlayers: statsRef.current.totalPlayers,
        avgWait: statsRef.current.totalPlayers > 0 ? statsRef.current.totalWait / statsRef.current.totalPlayers : 0,
      });
    }
    setQueue([...queueRef.current]);
  }, []);

  const start = useCallback(() => { if (poolRef.current.length === 0) return; setRunning(true); interval.current = setInterval(tick, speedRef.current); }, [tick]);
  const pause = useCallback(() => { setRunning(false); if (interval.current) clearInterval(interval.current); }, []);
  const reset = useCallback(() => {
    pause(); queueRef.current = []; teamsRef.current = []; poolIdxRef.current = 0;
    statsRef.current = { totalTeams: 0, totalPlayers: 0, totalWait: 0 }; accum.current = 0; nextId.current = 1;
    setQueue([]); setTeams([]); setPoolIndex(0); setStats({ totalTeams: 0, totalPlayers: 0, avgWait: 0 });
  }, [pause]);

  const handleFile = useCallback((e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => { const p = parseCSV(ev.target.result); if (p.length > 0) { reset(); setPool(p); poolRef.current = p; } };
    reader.readAsText(file);
  }, [reset]);

  const handleGenerate = useCallback(() => {
    reset(); const p = generatePool(genCount, weights); setPool(p); poolRef.current = p;
  }, [genCount, weights, reset]);

  const poolRemaining = pool.length - poolIndex;
  const poolDone = pool.length > 0 && poolIndex >= pool.length;

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, []);

  const inputStyle = {
    padding: "7px 12px", borderRadius: 10, border: "1px solid #D1D1D6",
    background: "#fff", color: "#1D1D1F", fontFamily: "inherit", fontSize: 13,
    outline: "none",
  };

  const btnPrimary = {
    padding: "8px 20px", borderRadius: 980, border: "none", cursor: "pointer",
    background: "#007AFF", color: "#fff", fontFamily: "inherit", fontWeight: 600, fontSize: 13,
  };

  const btnSecondary = {
    padding: "8px 20px", borderRadius: 980, border: "1px solid #D1D1D6",
    cursor: "pointer", background: "#fff", color: "#1D1D1F", fontFamily: "inherit", fontWeight: 500, fontSize: 13,
  };

  return (
    <div style={{
      minHeight: "100vh",
      background: "#FBFBFD",
      color: "#1D1D1F",
      fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'SF Pro Text', 'Helvetica Neue', Helvetica, Arial, sans-serif",
      fontSize: 14,
      display: "flex",
      flexDirection: "column",
      WebkitFontSmoothing: "antialiased",
    }}>
      <style>{`
        * { box-sizing: border-box; margin: 0; padding: 0; }
        ::-webkit-scrollbar { width: 6px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: #D1D1D6; border-radius: 3px; }
        ::-webkit-scrollbar-thumb:hover { background: #AEAEB2; }
        input[type=range] { -webkit-appearance: none; appearance: none; background: transparent; cursor: pointer; width: 100%; }
        input[type=range]::-webkit-slider-track { height: 4px; background: #E5E5EA; border-radius: 2px; }
        input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 20px; height: 20px; border-radius: 50%; background: #fff; border: 1px solid #D1D1D6; margin-top: -8px; box-shadow: 0 1px 4px rgba(0,0,0,0.12); }
        select { -webkit-appearance: none; appearance: none; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath d='M3 4.5L6 7.5L9 4.5' fill='none' stroke='%23888' stroke-width='1.5' stroke-linecap='round'/%3E%3C/svg%3E"); background-repeat: no-repeat; background-position: right 10px center; padding-right: 28px !important; }
        input[type=number]::-webkit-inner-spin-button { opacity: 0.5; }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: translateY(0); } }
        .queue-row { animation: fadeIn 0.25s ease-out; }
        .queue-row:hover { background: #F5F5F7; }
        .team-card { animation: fadeIn 0.3s ease-out; }
      `}</style>

      {/* HEADER */}
      <header style={{
        padding: "14px 32px",
        borderBottom: "1px solid #E5E5EA",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        background: "rgba(251,251,253,0.82)",
        backdropFilter: "blur(20px)",
        WebkitBackdropFilter: "blur(20px)",
        position: "sticky",
        top: 0,
        zIndex: 10,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{
            width: 32, height: 32, borderRadius: 8,
            background: "linear-gradient(135deg, #007AFF, #5856D6)",
            display: "flex", alignItems: "center", justifyContent: "center",
            color: "#fff", fontSize: 15, fontWeight: 700,
          }}>Q</div>
          <div>
            <div style={{ fontSize: 17, fontWeight: 600, letterSpacing: -0.4, color: "#1D1D1F" }}>Queue Simulator</div>
            <div style={{ fontSize: 12, color: "#86868B", fontWeight: 400, marginTop: -1 }}>5-player role-based matchmaking</div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {running && (
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginRight: 8 }}>
              <div style={{ width: 8, height: 8, borderRadius: "50%", background: "#34C759" }} />
              <span style={{ fontSize: 12, color: "#34C759", fontWeight: 600 }}>Live</span>
            </div>
          )}
          {!running ? (
            <button onClick={start} disabled={pool.length === 0} style={{ ...btnPrimary, opacity: pool.length > 0 ? 1 : 0.4, cursor: pool.length > 0 ? "pointer" : "default" }}>
              Start
            </button>
          ) : (
            <button onClick={pause} style={{ ...btnPrimary, background: "#FF9F0A" }}>Pause</button>
          )}
          <button onClick={reset} style={btnSecondary}>Reset</button>
        </div>
      </header>

      {/* CONTROLS */}
      <div style={{
        padding: "16px 32px",
        borderBottom: "1px solid #E5E5EA",
        background: "#fff",
        display: "flex",
        flexWrap: "wrap",
        gap: 24,
        alignItems: "flex-end",
      }}>
        <div>
          <Label>Import CSV</Label>
          <label style={{ ...btnSecondary, display: "inline-flex", alignItems: "center", gap: 6, padding: "7px 16px", cursor: "pointer" }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#1D1D1F" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
            Upload
            <input ref={fileRef} type="file" accept=".csv" onChange={handleFile} style={{ display: "none" }} />
          </label>
        </div>
        <div>
          <Label>Generate Pool</Label>
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <input type="number" min={10} max={2000} value={genCount}
              onChange={(e) => setGenCount(Math.max(10, +e.target.value))}
              style={{ ...inputStyle, width: 72, textAlign: "center" }} />
            <button onClick={handleGenerate} style={btnPrimary}>Generate</button>
          </div>
        </div>
        <div style={{ flex: "0 0 180px" }}>
          <Label>Arrival Rate <span style={{ color: "#007AFF", fontWeight: 600 }}>{arrivalRate}/tick</span></Label>
          <input type="range" min={0.5} max={20} step={0.5} value={arrivalRate} onChange={(e) => setArrivalRate(+e.target.value)} />
        </div>
        <div style={{ flex: "0 0 160px" }}>
          <Label>Tick Speed <span style={{ color: "#FF9F0A", fontWeight: 600 }}>{speed}ms</span></Label>
          <input type="range" min={100} max={3000} step={100} value={speed} onChange={(e) => setSpeed(+e.target.value)} />
        </div>
        <div>
          <Label>Strategy</Label>
          <select value={strategy} onChange={(e) => setStrategy(e.target.value)} style={{ ...inputStyle, cursor: "pointer", minWidth: 170 }}>
            {STRATEGIES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </div>
        <div>
          <Label>Role Weights %</Label>
          <div style={{ display: "flex", gap: 8 }}>
            {ALL_ROLES.map((r) => (
              <div key={r} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                <RoleBadge role={r} />
                <input type="number" min={0} max={100} value={weights[r]}
                  onChange={(e) => setWeights((w) => ({ ...w, [r]: Math.max(0, Math.min(100, +e.target.value)) }))}
                  style={{ ...inputStyle, width: 48, textAlign: "center", padding: "4px 6px", fontSize: 12 }} />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* STATS */}
      <div style={{
        padding: "14px 32px",
        borderBottom: "1px solid #E5E5EA",
        background: "#F5F5F7",
        display: "flex",
        gap: 40,
        flexWrap: "wrap",
      }}>
        {[
          { label: "Pool", value: `${poolIndex} / ${pool.length}`, sub: poolDone ? "Exhausted" : poolRemaining > 0 ? `${poolRemaining} remaining` : "—" },
          { label: "In Queue", value: queue.length, sub: null },
          { label: "Teams Formed", value: stats.totalTeams, sub: `${stats.totalPlayers} players matched` },
          { label: "Avg Wait", value: formatWait(stats.avgWait), sub: null },
        ].map((s) => (
          <div key={s.label}>
            <div style={{ fontSize: 11, color: "#86868B", fontWeight: 500, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 2 }}>{s.label}</div>
            <div style={{ fontSize: 24, fontWeight: 600, letterSpacing: -0.5, color: "#1D1D1F", lineHeight: 1.1 }}>{s.value}</div>
            {s.sub && <div style={{ fontSize: 11, color: "#AEAEB2", marginTop: 2 }}>{s.sub}</div>}
          </div>
        ))}
      </div>

      {/* MAIN */}
      <div style={{ display: "flex", flex: 1, overflow: "hidden", minHeight: 0 }}>
        {/* QUEUE */}
        <div style={{ flex: 1, borderRight: "1px solid #E5E5EA", display: "flex", flexDirection: "column", overflow: "hidden" }}>
          <div style={{
            padding: "12px 24px", borderBottom: "1px solid #F2F2F7", fontSize: 13, fontWeight: 600, color: "#86868B",
            display: "flex", justifyContent: "space-between",
          }}>
            <span>Queue ({queue.length})</span>
            <span style={{ fontWeight: 400, color: "#AEAEB2" }}>
              {poolRemaining > 0 ? `${poolRemaining} waiting to join` : pool.length > 0 ? "Pool exhausted" : "No pool loaded"}
            </span>
          </div>
          <div style={{ flex: 1, overflow: "auto" }}>
            {queue.length === 0 && (
              <div style={{ padding: 60, textAlign: "center", color: "#AEAEB2", fontSize: 14 }}>
                {pool.length === 0 ? "Import a CSV or generate a pool to begin." : "Press Start to begin the simulation."}
              </div>
            )}
            {queue.map((p) => {
              const waitMs = now - p.joinedAt;
              return (
                <div key={p.id} className="queue-row" style={{
                  display: "flex", alignItems: "center", gap: 12, padding: "8px 24px",
                  borderBottom: "1px solid #F2F2F7", transition: "background 0.15s", cursor: "default",
                }}>
                  <span style={{ width: 130, fontWeight: 500, color: "#1D1D1F", fontSize: 13, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{p.name}</span>
                  <div style={{ flex: 1, display: "flex", flexWrap: "wrap", gap: 2 }}>
                    {ALL_ROLES.map((r) => <RoleBadge key={r} role={r} dim={!p.roles[r]} />)}
                  </div>
                  <span style={{
                    fontSize: 12, fontWeight: 500, minWidth: 48, textAlign: "right", fontVariantNumeric: "tabular-nums",
                    color: waitMs > 30000 ? "#FF453A" : waitMs > 15000 ? "#FF9F0A" : "#86868B",
                  }}>{formatWait(waitMs)}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* TEAMS */}
        <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
          <div style={{ padding: "12px 24px", borderBottom: "1px solid #F2F2F7", fontSize: 13, fontWeight: 600, color: "#86868B" }}>
            Teams Formed ({stats.totalTeams})
          </div>
          <div style={{ flex: 1, overflow: "auto", padding: "8px 16px" }}>
            {teams.length === 0 && (
              <div style={{ padding: 60, textAlign: "center", color: "#AEAEB2", fontSize: 14 }}>
                Teams will appear here as they form.
              </div>
            )}
            {teams.map((team) => (
              <div key={team.id} className="team-card" style={{
                marginBottom: 8, borderRadius: 12, border: "1px solid #E5E5EA",
                background: "#fff", overflow: "hidden", boxShadow: "0 1px 3px rgba(0,0,0,0.04)",
              }}>
                <div style={{
                  padding: "8px 16px", display: "flex", justifyContent: "space-between", alignItems: "center",
                  borderBottom: "1px solid #F2F2F7", background: "#FAFAFA",
                }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: team.comp === "A" ? "#FF9F0A" : "#AF52DE" }}>
                    Comp {team.comp}
                  </span>
                  <span style={{ fontSize: 11, color: "#AEAEB2", fontWeight: 400 }}>{team.compLabel}</span>
                </div>
                <div style={{ padding: "4px 12px" }}>
                  {team.members.map((m, i) => (
                    <div key={i} style={{
                      display: "flex", alignItems: "center", gap: 10, padding: "5px 4px",
                      borderBottom: i < team.members.length - 1 ? "1px solid #F8F8FA" : "none",
                    }}>
                      <RoleBadge role={m.role} assigned />
                      <span style={{ flex: 1, fontWeight: 500, color: "#1D1D1F", fontSize: 13, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{m.player.name}</span>
                      <span style={{ fontSize: 11, color: "#AEAEB2" }}>{formatWait(m.waitTime)}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
