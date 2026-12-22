// Playing time of a match in milliseconds: until it ended or was left, else until now, without the
// time it was left in between (away, see resumed() in score.js). A file of its own, as the panel
// messages need it without the scoring engine, and the engine without Zepp OS APIs.
export function playedMs(s, now) {
  return Math.max(0, (s.endedAt || s.leftAt || now) - s.startedAt - (s.away || 0))
}
