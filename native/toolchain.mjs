import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

export const bloodVersion = readFileSync(new URL('./blood.version', import.meta.url), 'utf8').trim()
if (!/^\d+\.\d+\.\d+$/.test(bloodVersion)) throw Error('Invalid Blood version pin')

// The native runtime has its own immutable npm versions, independent of the SDK.
export const runtimeVersion = '0.2.0-alpha.3'

// Maintainer builds emit both Linux targets from the Apple Silicon toolchain.
export const macCompiler = resolve(import.meta.dirname, '../.work/blood', bloodVersion, 'macos-arm64/blood')
