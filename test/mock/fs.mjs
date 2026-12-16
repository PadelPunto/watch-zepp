// Stand-in for @zos/fs in Node tests: files live in globalThis.zosFiles (a Map);
// set globalThis.zosFull = true to make every write fail like a full storage.
globalThis.zosFiles = globalThis.zosFiles || new Map()

export function readFileSync({ path }) {
  if (!globalThis.zosFiles.has(path)) throw new Error('ENOENT')
  return globalThis.zosFiles.get(path)
}

export function writeFileSync({ path, data }) {
  if (globalThis.zosFull) throw new Error('ENOSPC')
  globalThis.zosFiles.set(path, data)
  const cost = globalThis.zos && globalThis.zos.cost
  if (cost) {
    cost.writes++
    cost.bytes += data.length
  }
}

// globalThis.zosRename: undefined = works, 'noReplace' = fails onto an existing file, 'off' = always fails,
// 'okNonZero' = works but does not answer 0.
export function renameSync({ oldPath, newPath }) {
  const files = globalThis.zosFiles
  const mode = globalThis.zosRename
  if (!files.has(oldPath) || mode === 'off' || (mode === 'noReplace' && files.has(newPath))) return -1
  files.set(newPath, files.get(oldPath))
  files.delete(oldPath)
  return mode === 'okNonZero' ? undefined : 0
}

export function rmSync({ path }) {
  globalThis.zosFiles.delete(path)
}

export function statSync({ path }) {
  if (!globalThis.zosFiles.has(path)) return undefined
  return { size: Buffer.byteLength(globalThis.zosFiles.get(path), 'utf8') }
}
