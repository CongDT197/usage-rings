import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Limit } from '../types'

const limits = atom({ plugin: 'usage-rings', key: 'limits' } as const, [])
const now = atom({ plugin: 'usage-rings', key: 'now' } as const, 0)

const WINDOWS = [
  { kind: 'five_hour', label: '5h' },
  { kind: 'seven_day', label: 'Week' },
]

const pick = (all: readonly Limit[]): Limit[] =>
  all.map(({ kind, percentUsed, resetsAt }) => ({ kind, percentUsed, resetsAt }))

const countdown = (ms: number) => {
  const minutes = Math.ceil(ms / 60_000)
  const days = Math.floor(minutes / 1440)
  const hours = Math.floor(minutes / 60) % 24

  if (days > 0) return `${days}d ${hours}h`
  return hours > 0 ? `${hours}h ${minutes % 60}m` : `${minutes}m`
}

const show = (percent: number | undefined) =>
  percent === undefined ? '–' : `${Math.round(percent)}%`

const level = (used: number) =>
  used >= 100
    ? { color: '#ff8a80', status: 'Limit reached' }
    : used >= 80
      ? { color: '#f0b849', status: 'Running low' }
      : { color: '#5cb0f7', status: undefined }

// shortcut: white % text suits dark themes only, revisit if a light theme is used.
const ring = (percent: number | undefined) => {
  const used = percent ?? 0
  const { color } = level(used)
  const circle = 'cx="32" cy="32" r="28" fill="none" stroke-width="6"'
  const arc = (Math.min(used, 100) / 100) * 2 * Math.PI * 28

  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">' +
    `<circle ${circle} stroke="#808080" stroke-opacity="0.35"/>` +
    `<circle ${circle} stroke="${color}" stroke-dasharray="${arc.toFixed(2)} 200" transform="rotate(-90 32 32)"/>` +
    `<text x="32" y="37.5" text-anchor="middle" font-family="sans-serif" font-size="16" font-weight="600" fill="#f2f2f2">${show(percent)}</text>` +
    '</svg>'
  )
}

export const register: Register = on => {
  let timer: { cancel: () => void } | undefined

  on('session.start', async ($, e, next) => {
    const result = await next(e)
    const { rateLimits } = await $.session.usage()
    const tick = async () => {
      const time = await $.clock.now()
      await update($, now, () => time)
    }
    await tick()
    await update($, limits, () => pick(rateLimits))
    // A session can start again in the same module; keep one timer.
    timer?.cancel()
    timer = $.clock.every(60_000, tick)

    return result
  })

  on('session.measure', async ($, e, next) => {
    if (e.changed.includes('rateLimits')) {
      await update($, limits, () => pick(e.rateLimits))
    }

    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) {
      return next(e)
    }

    const current = await read($, limits)
    const time = await read($, now)
    const table = $.ui.resolve(e)
    const { Box, Button, Text } = table

    const runUsage = async () => {
      try {
        await $.command.run({ command: 'usage' })
      } catch (error) {
        $.ui.toast(`Could not run /usage: ${error instanceof Error ? error.message : error}`)
      }
    }

    const isTerminal = e.surface === 'terminal'

    return (
      <Box paddingX={isTerminal ? 0 : 1} paddingY={isTerminal ? 0 : 0.4}>
        {WINDOWS.map(({ kind, label }) => {
          const limit = current.find(l => l.kind === kind)
          const left = limit?.resetsAt ? Date.parse(limit.resetsAt) - time : undefined
          // Past its reset the last reading is stale until the next response.
          const percent = left !== undefined && left <= 0 ? undefined : limit?.percentUsed
          const text = `${label} ${show(percent)}`
          const { color, status } = level(percent ?? 0)
          const reset =
            percent === undefined
              ? 'No reading yet'
              : left !== undefined && `${status ? '· ' : ''}Resets in ${countdown(left)}`

          return (
            <Box width="50%" gap={2} alignItems="center" flexWrap="nowrap">
              {!isTerminal && 'Svg' in table && (
                <table.Svg source={ring(percent)} alt={text} width={64} height={64} />
              )}
              <Box flexDirection="column" alignItems="flex-start" rowGap={isTerminal ? 0 : 0.3}>
                <Button key={kind} label={isTerminal ? text : label} onPress={runUsage} />
                <Box columnGap={1}>
                  {status && <Text bold color={color}>{status}</Text>}
                  {reset && <Text dimColor>{reset}</Text>}
                </Box>
              </Box>
            </Box>
          )
        })}
      </Box>
    )
  })
}
