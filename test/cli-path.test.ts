import { describe, it, expect, vi, afterEach } from 'vitest'
import { access, stat } from 'node:fs/promises'
import { win32 } from 'node:path'
import { binaryPath, runCli } from '../src/worker/cli'

vi.mock('node:fs/promises', { spy: true })
const windows = process.platform === 'win32'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetAllMocks()
})

describe.runIf(windows)('Windows native executable discovery', () => {
  it.each(['orca', 'gh'] as const)('finds %s.exe in a quoted PATH folder without a shell', async (binary) => {
    const dir = 'C:\\Example Tools\\bin'
    const expected = win32.join(dir, `${binary}.exe`)
    vi.stubEnv('PATH', `.;relative;"${dir}"`)
    vi.mocked(access).mockImplementation(async (name) => {
      if (name !== expected) throw Error('Not found')
    })
    vi.mocked(stat).mockResolvedValue({ isFile: () => true } as Awaited<ReturnType<typeof stat>>)
    expect(await binaryPath(binary, '')).toBe(expected)
    expect(access).toHaveBeenCalledTimes(1)
    expect(access).toHaveBeenCalledWith(expected, expect.any(Number))
  })
  it('uses the standard install directory if Orca was started with a stale PATH', async () => {
    vi.stubEnv('PATH', '')
    vi.stubEnv('LOCALAPPDATA', 'C:\\Example Profile\\AppData\\Local')
    const expected = win32.join(process.env.LOCALAPPDATA!, 'Programs', 'orca', 'resources', 'bin', 'orca.exe')
    vi.mocked(access).mockResolvedValue(undefined)
    vi.mocked(stat).mockResolvedValue({ isFile: () => true } as Awaited<ReturnType<typeof stat>>)
    expect(await binaryPath('orca', '')).toBe(expected)
  })
  it('honors the explicit executable path', async () => {
    const expected = 'D:\\Tools\\gh.exe'
    vi.mocked(access).mockResolvedValue(undefined)
    vi.mocked(stat).mockResolvedValue({ isFile: () => true } as Awaited<ReturnType<typeof stat>>)
    expect(await binaryPath('gh', expected)).toBe(expected)
    expect(access).toHaveBeenCalledWith(expected, expect.any(Number))
  })
})

it('still refuses to run the board CLI inside a bot session', async () => {
  vi.stubEnv('ORCA_BOT_TOOLS_TOKEN', 'synthetic-fixture')
  expect(await runCli('orca', ['bot', 'list'])).toMatchObject({
    ok: false,
    message: 'The board is running inside a bot session.',
  })
})
