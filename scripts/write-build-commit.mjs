// postbuild: record which source tree this build came from. See scripts/lib/build-marker.mjs.
import { mkdirSync, writeFileSync } from 'node:fs'
import { sourceIdentity } from './lib/build-marker.mjs'

mkdirSync('.next', { recursive: true })
writeFileSync('.next/BUILD_COMMIT', `${sourceIdentity()}\n`)
