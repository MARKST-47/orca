// @vitest-environment happy-dom

import { act, renderHook } from '@testing-library/react'
import { expect, it } from 'vitest'
import { useAppStore } from '@/store'
import { acceptedAgentStatuses } from '@/store/slices/agent-status/status-ownership/accepted-agent-statuses'
import { makeFolderWorkspace } from '@/store/folder-workspaces/folder-workspace.test-fixture'
import { chatPaneKey } from '../../../../shared/agent-session/view/chat-pane-address'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import { makeTestBot } from '../../../../shared/bots/bot.test-fixture'
import { useBotSidebarArrangement, type BotHomeWorkersEntry } from './use-bot-sidebar-arrangement'

const group = (id: string, createdAt: number): BotGroup => ({
  id,
  name: id,
  hostId: 'local',
  revision: 1,
  createdAt,
  folder: id,
  folderWorkspaceId: `home-${id}`,
  replyMode: { kind: 'mentions' },
  members: [{ botId: 'idle', sessionId: `room-${id}` }]
})

it("ranks groups in Agent Activity by their home's unread and their room's turns", () => {
  useAppStore.setState({
    botSidebarView: { ...useAppStore.getState().botSidebarView, sortBy: 'smart' }
  })
  // Saved and recency order is the reverse of the expected rank.
  const entries = [
    {
      kind: 'bot' as const,
      id: 'local:idle',
      bot: makeTestBot({ id: 'idle', hostId: 'local', createdAt: 3000 }),
      home: makeFolderWorkspace({ id: 'home-idle' })
    },
    {
      kind: 'group' as const,
      id: 'local:room',
      group: group('room', 2000),
      home: makeFolderWorkspace({ id: 'home-room' })
    },
    {
      kind: 'group' as const,
      id: 'local:unread',
      group: group('unread', 1000),
      home: makeFolderWorkspace({ id: 'home-unread', isUnread: true })
    }
  ]
  const quiet: BotHomeWorkersEntry = { own: 'inactive', workers: [], workerStatuses: [] }
  const { result } = renderHook(() =>
    useBotSidebarArrangement(
      entries,
      entries.map(() => quiet),
      new Set(),
      new Map()
    )
  )
  expect(result.current.map(({ id }) => id)).toEqual(['local:unread', 'local:idle', 'local:room'])

  act(() => {
    useAppStore
      .getState()
      .setAgentStatus(
        chatPaneKey('room-room'),
        { state: 'working', prompt: 'ship it', agentType: 'claude' },
        'Claude'
      )
  })
  expect(result.current.map(({ id }) => id)).toEqual(['local:unread', 'local:room', 'local:idle'])
})

it('orders bots in Recent by chat/thread activity and distinguishes Agent Activity from Recent', () => {
  const unread = makeTestBot({
    id: 'unread',
    name: 'Unread',
    hostId: 'local',
    chatSessionId: 'chat-unread',
    createdAt: 1000
  })
  const older = makeTestBot({
    id: 'older',
    name: 'Older',
    hostId: 'local',
    chatSessionId: 'chat-older',
    createdAt: 1000
  })
  const thread = makeTestBot({
    id: 'thread',
    name: 'Thread',
    hostId: 'local',
    chatSessionId: 'chat-thread',
    createdAt: 1000
  })
  const active = makeTestBot({
    id: 'active',
    name: 'Active',
    hostId: 'local',
    chatSessionId: 'chat-active',
    createdAt: 1000
  })

  const entries = [
    {
      kind: 'bot' as const,
      id: 'local:unread',
      bot: unread,
      home: makeFolderWorkspace({
        id: 'home-unread',
        isUnread: true,
        lastActivityAt: 8_000
      })
    },
    {
      kind: 'bot' as const,
      id: 'local:older',
      bot: older,
      home: makeFolderWorkspace({
        id: 'home-older',
        lastActivityAt: 5_000
      })
    },
    {
      kind: 'bot' as const,
      id: 'local:thread',
      bot: thread,
      home: makeFolderWorkspace({
        id: 'home-thread',
        lastActivityAt: 2_000,
        externalConversations: [
          {
            source: 'slack',
            externalId: 'C123:1700000000.000100',
            agent: 'claude',
            createdAt: 1000,
            sessionId: 'thread-session',
            paneKey: chatPaneKey('thread-session'),
            title: 'Follow-up thread',
            lastTurn: 'conversation'
          }
        ]
      })
    },
    {
      kind: 'bot' as const,
      id: 'local:active',
      bot: active,
      home: makeFolderWorkspace({
        id: 'home-active',
        lastActivityAt: 1_000
      })
    }
  ]

  useAppStore.setState({
    agentStatusByPaneKey: acceptedAgentStatuses([
      [
        chatPaneKey('chat-unread'),
        {
          paneKey: chatPaneKey('chat-unread'),
          state: 'done',
          prompt: 'unread',
          updatedAt: 8_000,
          stateStartedAt: 8_000,
          stateHistory: []
        }
      ],
      [
        chatPaneKey('chat-older'),
        {
          paneKey: chatPaneKey('chat-older'),
          state: 'done',
          prompt: 'older',
          updatedAt: 5_000,
          stateStartedAt: 5_000,
          stateHistory: []
        }
      ],
      [
        chatPaneKey('thread-session'),
        {
          paneKey: chatPaneKey('thread-session'),
          state: 'done',
          prompt: 'thread',
          updatedAt: 9_000,
          stateStartedAt: 9_000,
          stateHistory: []
        }
      ],
      [
        chatPaneKey('chat-active'),
        {
          paneKey: chatPaneKey('chat-active'),
          state: 'done',
          prompt: 'active',
          updatedAt: 10_000,
          stateStartedAt: 10_000,
          stateHistory: []
        }
      ]
    ]),
    botSidebarView: { ...useAppStore.getState().botSidebarView, sortBy: 'recent' }
  })

  const quiet: BotHomeWorkersEntry = { own: 'inactive', workers: [], workerStatuses: [] }
  const sortSignals = new Map([['local:unread', 'unread' as const]])

  const { result, rerender } = renderHook(() =>
    useBotSidebarArrangement(
      entries,
      entries.map(() => quiet),
      new Set(),
      sortSignals
    )
  )

  // Recent: strictly newest activity (active 10k, thread 9k, unread 8k, older 5k).
  expect(result.current.map(({ id }) => id)).toEqual([
    'local:active',
    'local:thread',
    'local:unread',
    'local:older'
  ])

  // Agent Activity: unread ranks first, then idle bots by newest chat activity.
  act(() => {
    useAppStore.setState({
      botSidebarView: { ...useAppStore.getState().botSidebarView, sortBy: 'smart' }
    })
  })
  rerender()
  expect(result.current.map(({ id }) => id)).toEqual([
    'local:unread',
    'local:active',
    'local:thread',
    'local:older'
  ])
})
