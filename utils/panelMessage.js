// The score message for the tablet (PROTOCOL.md in github.com/PadelPunto/protocol).
import { playedMs } from './duration'

// The event a message names: the most important of what addPoint reported, else 'undo' or 'sync'.
export function panelEvent(events) {
  return (
    ['match', 'set', 'game', 'switch', 'point', 'undo', 'end', 'leave', 'sync'].find((x) => events.includes(x)) ||
    'sync'
  )
}

// The score message (PROTOCOL.md), the whole score: e the event (panelEvent), w the winner of the
// game, set or match in e (-1 for a draw) or null, labels/server/hint as on the watch screen
// (hint: { k, n } or null), now for the match duration, sw: a change of ends comes with this
// change (also when e names the won game or set, which comes first).
export function scoreMessage(s, { e, w, key, now, labels, server, hint, sw = false }) {
  const sets = s.sets.map((set) => {
    if (set.mtb) return { t: set.tb, m: 1 }
    return set.tb ? { g: set.g, t: set.tb } : { g: set.g }
  })
  return JSON.stringify({
    v: 1,
    id: Math.floor(s.startedAt / 1000),
    e,
    w: w === undefined ? null : w,
    n: s.cfg.names || ['', ''],
    c: s.cfg.colors || [0, 1],
    p: s.winner === null ? labels : ['', ''],
    g: s.games,
    s: sets,
    sv: server,
    h: hint,
    t: Math.round(playedMs(s, now) / 1000),
    r: { m: s.cfg.mode, b: s.cfg.bestOf, gs: s.cfg.games, d: s.cfg.decider },
    k: key,
    ...(sw ? { sw: 1 } : {}),
  })
}
