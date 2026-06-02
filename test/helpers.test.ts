import { assertEquals, assertMatch } from '@std/assert'
import { bytes, localAddress, loadRc } from '../src/helpers.ts'

Deno.test('bytes: zero bytes', () => {
  assertEquals(bytes(0), '0.0B')
})

Deno.test('bytes: exactly 1 KB', () => {
  assertEquals(bytes(1024), '1.0KB')
})

Deno.test('bytes: fractional KB', () => {
  assertEquals(bytes(1536), '1.5KB')
})

Deno.test('bytes: exactly 1 MB', () => {
  assertEquals(bytes(1024 * 1024), '1.0MB')
})

Deno.test('bytes: exactly 1 GB', () => {
  assertEquals(bytes(1024 * 1024 * 1024), '1.0GB')
})

Deno.test('localAddress: returns a non-empty string', () => {
  const addr = localAddress()
  assertEquals(typeof addr, 'string')
  assertMatch(addr, /^\d+\.\d+\.\d+\.\d+$/)
})

Deno.test('loadRc: returns empty object for unknown app name', () => {
  const result = loadRc('peerflix-nonexistent-xyz-' + Date.now())
  assertEquals(typeof result, 'object')
  assertEquals(Object.keys(result).length, 0)
})
