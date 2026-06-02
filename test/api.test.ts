import { assertEquals } from '@std/assert'
import { parseBlocklist } from '../src/api.ts'
import { join } from 'node:path'
import { writeFileSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'

function withTempFile(content: string, fn: (path: string) => void) {
  const path = join(tmpdir(), `blocklist_test_${Date.now()}.txt`)
  writeFileSync(path, content, 'utf8')
  try {
    fn(path)
  } finally {
    unlinkSync(path)
  }
}

Deno.test('parseBlocklist: parses IPv4 range', () => {
  withTempFile('label : 1.2.3.4 - 5.6.7.8\n', (path) => {
    const result = parseBlocklist(path)
    assertEquals(result.length, 1)
    assertEquals(result[0], { start: '1.2.3.4', end: '5.6.7.8' })
  })
})

Deno.test('parseBlocklist: ignores comment lines', () => {
  withTempFile('# this is a comment\nlabel : 1.0.0.1 - 1.0.0.9\n', (path) => {
    const result = parseBlocklist(path)
    assertEquals(result.length, 1)
  })
})

Deno.test('parseBlocklist: ignores empty lines', () => {
  withTempFile('\n\nlabel : 10.0.0.1 - 10.0.0.255\n\n', (path) => {
    const result = parseBlocklist(path)
    assertEquals(result.length, 1)
  })
})

Deno.test('parseBlocklist: returns empty array for empty file', () => {
  withTempFile('', (path) => {
    const result = parseBlocklist(path)
    assertEquals(result.length, 0)
  })
})

Deno.test('parseBlocklist: parses multiple ranges', () => {
  withTempFile(
    'A : 1.0.0.0 - 1.0.0.255\nB : 2.0.0.0 - 2.0.0.255\n',
    (path) => {
      const result = parseBlocklist(path)
      assertEquals(result.length, 2)
      assertEquals(result[0].start, '1.0.0.0')
      assertEquals(result[1].start, '2.0.0.0')
    },
  )
})
