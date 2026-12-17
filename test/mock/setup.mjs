// Loaded with node --import before the tests, see "test" in package.json (needs Node 22.15 or newer).
import { registerHooks } from 'node:module'
import { resolve } from './hooks.mjs'

registerHooks({ resolve })
