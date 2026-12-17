import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Trophy } from 'lucide-react';

const KEY = 'mise-game-v1';

export const XP_VALUES = {
  rate: 5,
  wish: 3,
  plan: 5,
  save: 10,
  grocery: 15,
  shopDone: 25,
  add: 25,
};

const TITLES = ['Dishwasher', 'Prep Cook', 'Line Cook', 'Sous Chef', 'Chef de Cuisine', 'Head Chef', 'Executive Chef', 'Kitchen Legend'];

const BADGES = [
  { id: 'first-taste', name: 'First Taste', test: s => s.counts.rate >= 1 },
  { id: 'critic', name: 'Food Critic', test: s => s.counts.rate >= 10 },
  { id: 'planner', name: 'Meal Prepper', test: s => s.counts.plan >= 7 },
  { id: 'shopper', name: 'List Maker', test: s => s.counts.grocery >= 1 },
  { id: 'closer', name: 'Cart Closer', test: s => s.counts.shopDone >= 1 },
  { id: 'author', name: 'Cookbook Author', test: s => s.counts.add >= 3 },
  { id: 'streak3', name: 'On a Roll (3-day streak)', test: s => s.best >= 3 },
  { id: 'streak7', name: 'Hot Streak (7-day streak)', test: s => s.best >= 7 },
];

const EMPTY = { xp: 0, counts: {}, once: {}, badges: [], streak: 0, best: 0, lastDay: null };

export function levelFor(xp) {
  const level = Math.floor(Math.sqrt(xp / 25)) + 1;
  const floor = 25 * (level - 1) ** 2;
  const next = 25 * level ** 2;
  return { level, floor, next, pct: Math.min(100, ((xp - floor) / (next - floor)) * 100), title: TITLES[Math.min(level - 1, TITLES.length - 1)] };
}

function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!raw) return { ...EMPTY, counts: { ...EMPTY.counts } };
    const s = { ...EMPTY, ...raw, counts: { ...(raw.counts || {}) }, once: { ...(raw.once || {}) } };
    // A streak that wasn't continued yesterday or today is over
    if (s.lastDay) {
      const y = new Date(); y.setDate(y.getDate() - 1);
      if (s.lastDay !== dayKey() && s.lastDay !== dayKey(y)) s.streak = 0;
    }
    return s;
  } catch {
    return { ...EMPTY };
  }
}

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const GameContext = createContext({ award: () => {}, burst: () => {} });
export const useGame = () => useContext(GameContext);

const CONFETTI_COLORS = ['#C4622D', '#E8896A', '#C9933A', '#6B7C5C', '#F5E6DF'];

export function GameProvider({ children }) {
  const [state, setState] = useState(load);
  const [fx, setFx] = useState([]); // floating +XP labels and confetti particles
  const [banner, setBanner] = useState(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const bannerTimer = useRef(null);

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
  }, [state]);

  const pushFx = useCallback((items, ttl) => {
    setFx(prev => [...prev, ...items]);
    const ids = items.map(i => i.id);
    setTimeout(() => setFx(prev => prev.filter(i => !ids.includes(i.id))), ttl);
  }, []);

  const burst = useCallback((x, y, count = 22) => {
    if (reducedMotion()) return;
    const stamp = Date.now() + Math.random();
    const items = Array.from({ length: count }, (_, i) => ({
      id: `c-${stamp}-${i}`,
      type: 'confetti',
      x, y,
      dx: (Math.random() - 0.5) * 260,
      dy: -60 - Math.random() * 200,
      rot: Math.random() * 720 - 360,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    }));
    pushFx(items, 1300);
  }, [pushFx]);

  const showBanner = useCallback(b => {
    setBanner(b);
    clearTimeout(bannerTimer.current);
    bannerTimer.current = setTimeout(() => setBanner(null), 3200);
  }, []);

  // award(kind, evt?, uniqueKey?) — evt is the click event (for the +XP pop position)
  const award = useCallback((kind, evt, uniqueKey) => {
    const cur = stateRef.current;
    if (uniqueKey && cur.once[uniqueKey]) return;
    const gain = XP_VALUES[kind] || 0;
    if (!gain) return;

    const prevLevel = levelFor(cur.xp).level;
    const today = dayKey();
    const y = new Date(); y.setDate(y.getDate() - 1);
    let streak = cur.streak;
    if (cur.lastDay !== today) streak = cur.lastDay === dayKey(y) ? cur.streak + 1 : 1;

    const next = {
      ...cur,
      xp: cur.xp + gain,
      counts: { ...cur.counts, [kind]: (cur.counts[kind] || 0) + 1 },
      once: uniqueKey ? { ...cur.once, [uniqueKey]: 1 } : cur.once,
      streak,
      best: Math.max(cur.best, streak),
      lastDay: today,
    };
    const newBadges = BADGES.filter(b => !cur.badges.includes(b.id) && b.test(next));
    next.badges = [...cur.badges, ...newBadges.map(b => b.id)];
    stateRef.current = next;
    setState(next);

    const x = evt && evt.clientX ? evt.clientX : window.innerWidth / 2;
    const y0 = evt && evt.clientY ? evt.clientY : 90;
    pushFx([{ id: `x-${Date.now()}-${Math.random()}`, type: 'xp', x, y: y0, text: `+${gain} XP` }], 1100);

    const lv = levelFor(next.xp);
    if (lv.level > prevLevel) {
      burst(window.innerWidth / 2, 120, 40);
      showBanner({ icon: 'level', title: `Level ${lv.level}`, sub: lv.title });
    } else if (newBadges.length) {
      burst(x, y0, 18);
      showBanner({ icon: 'badge', title: 'Badge unlocked', sub: newBadges[0].name });
    } else if (kind === 'shopDone') {
      burst(x, y0, 30);
    }
  }, [burst, pushFx, showBanner]);

  const value = useMemo(() => ({ award, burst, state }), [award, burst, state]);

  return (
    <GameContext.Provider value={value}>
      {children}
      <div className="fx-layer" aria-hidden="true">
        {fx.map(f => f.type === 'xp' ? (
          <span key={f.id} className="fx-xp" style={{ left: f.x, top: f.y }}>{f.text}</span>
        ) : (
          <span key={f.id} className="fx-confetti"
            style={{ left: f.x, top: f.y, background: f.color, '--dx': `${f.dx}px`, '--dy': `${f.dy}px`, '--rot': `${f.rot}deg` }} />
        ))}
      </div>
      {banner && (
        <div className="game-banner" role="status">
          <Trophy size={20} />
          <div>
            <strong>{banner.title}</strong>
            <span>{banner.sub}</span>
          </div>
        </div>
      )}
    </GameContext.Provider>
  );
}

// Compact level / streak pill for the nav bar
export function GameHud() {
  const { state } = useGame();
  const lv = levelFor(state.xp);
  return (
    <div className="hud" title={`${state.xp} XP · ${lv.next - state.xp} to level ${lv.level + 1}`}>
      <div className="hud-level">
        <span className="hud-lv">Lv {lv.level}</span>
        <span className="hud-title">{lv.title}</span>
      </div>
      <div className="hud-bar"><div className="hud-fill" style={{ width: `${lv.pct}%` }} /></div>
      {state.streak > 0 && (
        <span className="hud-streak" title={`${state.streak}-day streak`}><Flame size={13} />{state.streak}</span>
      )}
    </div>
  );
}
