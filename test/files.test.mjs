// Saving files safely: the watch can die in the middle of a write.
// Run with: npm test (needs the @zos/fs stand-in from test/mock)
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { read, write, remove } from '../utils/files.js'

const files = globalThis.zosFiles
const OLD = { moves: [0, 1] }
const NEW = { moves: [0, 1, 1] }

beforeEach(() => {
  files.clear()
  globalThis.zosFull = false
  globalThis.zosRename = undefined
})

test('a write leaves one file, with the new content', () => {
  assert.equal(write('match', OLD), true)
  assert.equal(write('match', NEW), true)
  assert.deepEqual([...files.keys()], ['match.json'])
  assert.deepEqual(read('match', null), NEW)
})

test('the watch dies while writing the spare file: the old version stays', () => {
  write('match', OLD)
  files.set('match.new.json', JSON.stringify(NEW).slice(0, 6))
  assert.deepEqual(read('match', null), OLD)
})

test('the real file is damaged or gone: the complete spare file is used', () => {
  for (const damaged of ['{"moves":[0,', '', null]) {
    files.clear()
    if (damaged !== null) files.set('match.json', damaged)
    files.set('match.new.json', JSON.stringify(NEW))
    assert.deepEqual(read('match', null), NEW)
  }
})

test('both files damaged: the fallback', () => {
  files.set('match.json', '{"a')
  files.set('match.new.json', '{"b')
  assert.equal(read('match', 'none'), 'none')
})

test('a watch that cannot rename onto an existing file still saves', () => {
  globalThis.zosRename = 'noReplace'
  write('match', OLD)
  assert.equal(write('match', NEW), true)
  assert.deepEqual([...files.keys()], ['match.json'])
  assert.deepEqual(read('match', null), NEW)
})

test('a watch whose rename works but does not answer 0 keeps the file', () => {
  // Taking 'not 0' for a failure would drop the file it just moved and write a second time, with
  // a moment in which no file holds the match.
  globalThis.zosRename = 'okNonZero'
  write('match', OLD)
  const before = globalThis.zos
  globalThis.zos = { cost: { writes: 0, bytes: 0 } }
  try {
    assert.equal(write('match', NEW), true)
    assert.equal(globalThis.zos.cost.writes, 1, 'only the spare file is written')
  } finally {
    globalThis.zos = before
  }
  assert.deepEqual([...files.keys()], ['match.json'])
  assert.deepEqual(read('match', null), NEW)
})

test('a watch that cannot rename at all writes straight into the file', () => {
  globalThis.zosRename = 'off'
  assert.equal(write('match', OLD), true)
  assert.equal(write('match', NEW), true)
  assert.deepEqual([...files.keys()], ['match.json'])
  assert.deepEqual(read('match', null), NEW)
})

test('storage full: false, and the old version stays', () => {
  write('match', OLD)
  globalThis.zosFull = true
  assert.equal(write('match', NEW), false)
  assert.deepEqual(read('match', null), OLD)
})

test('a removed file does not come back from a spare file', () => {
  write('match', OLD)
  files.set('match.new.json', JSON.stringify(NEW))
  remove('match')
  assert.equal(files.size, 0)
  assert.equal(read('match', null), null)
})
