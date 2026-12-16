// Each key is a JSON file in the app's /data folder, written synchronously, so nothing is
// lost when the app closes. A new version first goes into a spare file and then takes the place of
// the old one, so the watch dying during a write can't damage the file that was there.
import { readFileSync, writeFileSync, renameSync, rmSync, statSync } from '@zos/fs'

function file(key) {
  return `${key}.json`
}

function spare(key) {
  return `${key}.new.json`
}

function load(path) {
  try {
    const raw = readFileSync({ path, options: { encoding: 'utf8' } })
    if (raw) return { value: JSON.parse(raw) }
  } catch (e) {}
  return null
}

function put(path, data) {
  writeFileSync({ path, data, options: { encoding: 'utf8' } })
}

function drop(path) {
  try {
    rmSync({ path })
  } catch (e) {}
}

// Puts the spare file in place of the real one. If the watch can't rename onto an existing file,
// the old one goes first; should the watch die right then, read() finds the spare file.
function swap(key) {
  const names = { oldPath: spare(key), newPath: file(key) }
  if (moved(key, renameSync(names))) return true
  drop(file(key))
  return moved(key, renameSync(names))
}

// Success is 0; should a watch answer otherwise although the file moved, the files tell (and the
// real file must not be dropped then).
function moved(key, result) {
  if (result === 0) return true
  try {
    return !statSync({ path: spare(key) }) && !!statSync({ path: file(key) })
  } catch (e) {
    return false
  }
}

// The spare file counts only if the real one is missing or damaged.
export function read(key, fallback) {
  const found = load(file(key)) || load(spare(key))
  return found ? found.value : fallback
}

// Returns false instead of throwing when the file can't be written (e.g. storage full),
// so a point is never lost to a crash; the caller decides whether to tell the user.
// With no room for a spare file it writes straight into the real one, as that may still fit.
export function write(key, value) {
  const data = JSON.stringify(value)
  let spareOk = false
  try {
    put(spare(key), data)
    spareOk = true
    if (swap(key)) return true
  } catch (e) {}
  if (!spareOk) drop(spare(key))
  try {
    put(file(key), data)
    if (spareOk) drop(spare(key))
    return true
  } catch (e) {
    return false
  }
}

// The spare file goes first, so a removed file can't come back from it.
export function remove(key) {
  drop(spare(key))
  drop(file(key))
}

// Size of a key's file in bytes, 0 if there is none (for the diagnosis page).
export function size(key) {
  try {
    const st = statSync({ path: file(key) })
    return (st && st.size) || 0
  } catch (e) {
    return 0
  }
}
