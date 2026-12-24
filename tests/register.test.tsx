import { expect, mock, test } from 'claude-code/testing'

const BAND = {
  plugin: 'usage-rings',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 10,
    bodyColumns: 80,
    scroll: { offset: 0, bodyRows: 10 },
    view: {},
  },
} as const

const context = { window: 200000 }

test('shows both limits and runs /usage on press, on every surface', async ($, on) => {
  const ran: string[] = []
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('command.run', (_, e) => {
    ran.push(e.command)
    return { text: '' }
  })

  await $.session.measure({
    context,
    rateLimits: [
      { kind: 'five_hour', percentUsed: 86.4 },
      { kind: 'seven_day', percentUsed: 61 },
    ],
    changed: ['rateLimits'],
  })

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    if (surface === 'terminal') {
      expect((await ui.find({ key: 'five_hour' }))?.text).toBe('5h 86%')
      expect((await ui.find({ key: 'seven_day' }))?.text).toBe('Week 61%')
    } else {
      const rings = await ui.findAll({ type: 'Svg' })
      expect(rings.map(r => r.props.alt)).toEqual(['5h 86%', 'Week 61%'])
      expect(String(rings[0]?.props.source)).toContain('>86%</text>')
      expect((await ui.find({ key: 'five_hour' }))?.text).toBe('5h')
    }
    await ui.press({ key: 'five_hour' })
    await ui.unmount()
  }
  expect(ran).toEqual(['usage', 'usage', 'usage', 'usage'])
})

test('shows a dash before the first reading', async $ => {
  const ui = await $.ui.mount({ ...BAND, surface: 'vscode' })
  expect((await ui.find({ type: 'Svg' }))?.props.alt).toBe('5h –')
  expect((await ui.findAll({ type: 'Text' })).map(t => t.text)).toEqual(['No reading yet', 'No reading yet'])
  await ui.unmount()
})

test('names the state from 80% and from 100%, on every surface', async ($, on) => {
  on('session.measure', (_, e) => ({ changed: e.changed }))

  for (const [percentUsed, status] of [[79, []], [80, ['Running low']], [99.4, ['Running low']], [100, ['Limit reached']]] as const) {
    await $.session.measure({
      context,
      rateLimits: [{ kind: 'five_hour', percentUsed }, { kind: 'seven_day', percentUsed: 10 }],
      changed: ['rateLimits'],
    })
    for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
      const ui = await $.ui.mount({ ...BAND, surface })
      expect((await ui.findAll({ type: 'Text' })).map(t => t.text)).toEqual([...status])
      await ui.unmount()
    }
  }
})

test('counts down to each reset and drops a reading past it', async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-12-24T07:16:00Z') })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({
    value: {
      startedAt: 0,
      context,
      rateLimits: [
        { kind: 'five_hour', percentUsed: 38, resetsAt: '2026-12-24T09:30:00Z' },
        { kind: 'seven_day', percentUsed: 86, resetsAt: '2026-12-28T02:00:00Z' },
      ],
    },
  }))

  await $.session.start({ cwd: '/', surface: 'vscode', isInteractive: true })

  const ui = await $.ui.mount({ ...BAND, surface: 'vscode' })
  const texts = async () => (await ui.findAll({ type: 'Text' })).map(t => t.text)
  expect((await ui.find({ type: 'Svg' }))?.props.alt).toBe('5h 38%')
  expect(await texts()).toEqual(['Resets in 2h 14m', 'Running low', '· Resets in 3d 18h'])

  await clock.advance(60_000)
  expect(await texts()).toEqual(['Resets in 2h 13m', 'Running low', '· Resets in 3d 18h'])

  await clock.advance(133 * 60_000)
  expect((await ui.find({ type: 'Svg' }))?.props.alt).toBe('5h –')
  expect(await texts()).toEqual(['No reading yet', 'Running low', '· Resets in 3d 16h'])
  await ui.unmount()
})
