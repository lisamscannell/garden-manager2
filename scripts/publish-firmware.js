// Builds the hub's firmware and publishes it to Garden Manager. The hub installs
// it by itself, usually within a few minutes (ESP-026).
//
//   1. Raise FIRMWARE_VERSION in firmware/include/config.h
//   2. npm run firmware:publish
//
// It goes to SERVER_URL in firmware/include/secrets.h, the address that the build
// itself will report to, for the hub set as HUB_ID in config.h.
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const path = name => fileURLToPath(new URL(`../firmware/${name}`, import.meta.url))
const setting = (file, name) => {
  const found = new RegExp(`^#define ${name} "?([^"\\s]+)`, 'm').exec(readFileSync(path(`include/${file}`), 'utf8'))
  if (!found) throw new Error(`${name} isn't set in firmware/include/${file}`)
  return found[1]
}

const hubId = setting('config.h', 'HUB_ID')
const version = setting('config.h', 'FIRMWARE_VERSION')
const server = setting('secrets.h', 'SERVER_URL')
if (setting('config.h', 'SIMULATE') !== '0') throw new Error('SIMULATE is on: this build would send made-up readings')

// Always build first, so an old file can't go out under a new version number
const build = spawnSync('pio run -e esp32dev', { cwd: path('.'), stdio: 'inherit', shell: true })
if (build.status !== 0) process.exit(1)

console.log(`Publishing ${version} for ${hubId} to ${server}`)
const res = await fetch(`${server}/api/firmware/${hubId}/${version}`, {
  method: 'PUT',
  headers: { 'Content-Type': 'application/octet-stream', 'X-Hub-Key': setting('secrets.h', 'HUB_KEY') },
  body: readFileSync(path('.pio/build/esp32dev/firmware.bin')),
})
if (!res.ok) {
  console.error(`Not published (${res.status}): ${await res.text()}`)
  process.exit(1)
}
console.log('Published. The Hubs page shows when it is installed.')
