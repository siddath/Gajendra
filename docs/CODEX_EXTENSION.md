# Local Codex extension

The Gajendra 0.5.0 plugin advertises MCP App extension metadata for a sidebar entry and a
conversation panel, with inline and fullscreen display support. OpenAI's extension guide
currently describes these surfaces for ChatGPT; availability in a particular Codex build
must be checked in that host. Both entrypoints accept empty
arguments and share `gajendra_open`, the same service, and the existing private revisioned store.
The `.codex-plugin/plugin.json` package format remains a supported compatibility manifest.
No remote endpoint, new account, transcript mirror, or background agent is required.

References: [OpenAI extensions](https://developers.openai.com/plugins/build/extensions),
[packaging](https://developers.openai.com/plugins/build/plugins),
[protocol](https://github.com/openai/mcp-extensions/blob/main/docs/spec.md).

## Install and use

1. Run `npm run check`, then `npm run install:local` from this repository.
2. Reopen Codex to refresh the installed plugin and its extension entrypoint metadata.
3. Open **Gajendra priorities** from a supported extension menu, or ask Codex to open Gajendra.
4. Search for an exact task, choose Focus/Important/NOW, and use the provider link to return to it.

The host's initial tool result renders directly. A fresh result does not trigger a second scan on
mount. A labeled neutral cached result triggers one live refresh; `gajendra_open` accepts optional
`refresh: true` to force collection. An interrupted connection can be retried; **Retry loading** requests a snapshot if a host
connected without delivering the initial result. Invalid data and rejected host navigation produce
visible recovery messages. Embedded navigation uses the host's `openLink` bridge; a host refusal
does not trigger a silent attempt to navigate the sandboxed frame.

The extension and native utility share the authoritative product sections and explicit lifecycle.
Finish/Reopen never follows from opening, idle time, or provider completion. Choosing an exact
successor transfers priority/NOW while retaining predecessor chats. Use the current revision and
exact IDs for `gajendra_set_work_completed` and `gajendra_link_continuation`; no title matching.

While visible, clients check `gajendra_sync`/`--sync-json` about every five seconds and request source
refreshes about every thirty seconds. Sync reads only revision plus optional `activityRevision`.
Source refresh still takes provider time; this is not an always-instant synchronization promise.
Optional bundled hooks can invalidate completion reuse sooner. The owner must review and trust
the current definitions in the host; installing/updating does not authorize or automatically trust
them. Unsupported, skipped, or failed hooks leave polling in control. Hook events never finish work,
acknowledge review, or steer a conversation. See [official hooks](https://learn.chatgpt.com/docs/hooks).

With **Native** theme and **Auto** appearance, Gajendra uses the host's supplied surface, text,
border and font variables and follows subsequent host changes. Explicit appearance choices and
the Focus Deck theme retain their own styles. Hosts without style variables keep the existing
native palette. No remote font stylesheet is loaded.

Search stays in memory across refreshes and priority changes, including its keyboard focus and
caret during host updates. While focus is inside Gajendra, Command/Control+K opens search; `/`
does the same when not typing in a field. Escape clears the search. The host may reserve its own
shortcuts before they reach an embedded app, so the visible search field remains available.

Provider chips report connection status. **Manage sources** opens explicit On/Off switches in
settings; clicking a provider label no longer silently disables its source. Individual task
provider links continue to open that exact task.

Opening an extension does not constitute provider-thread navigation proof. Host metadata,
synthetic bridge tests, installed artifact parity, and actual host clicks are separate checks.
Gajendra is a custom plugin, not an OpenAI first-party component. It cannot add controls to
Codex's own chat rows or infer the currently viewed chat from a matching title. Conversational
commands such as “make this my focus now” still require a reliable host-provided task identity.

## Try the shortlist

The shortlist needs the 0.5.0 server and panel. Update the Mac utility as well for the same suggestions on the floating card.

| Ask your AI host | What Gajendra does |
| --- | --- |
| “What needs me next? Give me three and tell me why.” | Shows open input requests, then pending reviews, then saved work. |
| “Which engineering reviews are waiting for me?” | Filters pending responses using your assigned Engineering context. |
| “What can I resume in Claude?” | Returns your open Claude priorities in NOW, Focus and Important order. |
| “Find the release checklist.” | Searches title, project, provider and exact ID metadata, including running chats. |
| “Keep NOW, put the first two in Focus and the third in Important.” | Checks the selected IDs and saves both lists in a single revision. |
| “Put the second one next in Focus.” | Uses the ID from the previous answer. It checks the destination again before making one move. |

In the plugin, open **What needs me next?** below NOW. Open a title to visit its review
or original thread. **Ready for Review** brings back the full list. **Queue next** places the
chat ahead of the other open, non-NOW Focus entries. With no selected NOW the shortlist
offers **Make Now** instead. Search with Command/Control+K and use **Actions → Queue next**
for a chat outside the shortlist. An existing NOW stays selected and reviews stay pending.
Try [the built panel](../plugins/gajendra/dist/gajendra.html) in a browser for a synthetic demo.
Standalone demo changes reset on reload.

### Connect another local system

Run `npm run build` at the repository root. A local MCP host can launch
`node /absolute/path/to/plugins/gajendra/dist/server.mjs --stdio` using its own server configuration.
The [bundled configuration](../plugins/gajendra/.mcp.json) uses a plugin-relative path.
No panel is required for `gajendra_rank`, `gajendra_place` or `gajendra_organize`. Only connect a host you trust
with the returned metadata and the ability to change priorities. The full server also has write
tools. For a read-only integration without MCP, pipe one JSON object to the ranking command.

```sh
printf '%s\n' '{"mode":"review","limit":3}' | node plugins/gajendra/dist/server.mjs --rank-json
```

Both ranking interfaces accept `mode` (`next`, `review`, `resume` or `find`), optional `query`
(all words must match), `sourceId`, `context`, `level`, `refresh` and `limit` (1–20, default 3).
The response includes the full match count, revision, source coverage and up to the requested
number of rows with reasons, IDs, titles, projects, timestamps in Unix seconds and placement.
Only `find` includes Running. Finished chats, predecessors and offline cached rows stay out.
In `next`, after saved priorities within the review group, a new project label gets a turn
before another response from an already represented project. No chats are merged. Use
`review` to keep unprioritized responses in newest-first order.
Check `partial` and `staleEntryCount` before drawing conclusions from an empty result.
These are metadata-based suggestions. The host interprets the request. Gajendra calls no model
and reads no conversation text to rank work. Hosts may send tool results to their models.

For placement, use `find` with `refresh: true` and verify exact IDs and the same revision.
Pass `threadId`, `level`, `beforeThreadId` (null appends), `expectedRevision` and a unique
`idempotencyKey` to `gajendra_place`. Check the outcome and returned visible position.
Conflicts need a fresh read. Retry an identical request with the same key. Never act on a
title alone. A first Focus entry can become NOW unless NOW was explicitly cleared.

For a group, call `gajendra_open` with `refresh: true` and verify every exact ID. Use
`gajendra_organize` with the current revision and a unique key. For example, with synthetic IDs

```json
{
  "focus": ["my-agent:task-123", "codex:example"],
  "important": ["my-agent:task-456"],
  "currentThreadId": "my-agent:task-123",
  "expectedRevision": 12,
  "idempotencyKey": "example-only-replace-before-use"
}
```

Each array goes at the front of its lane. Remaining entries keep their previous order and
context. Pass null for `currentThreadId` to keep NOW, or name the first Focus item to select
it explicitly. Moving an existing NOW to Important requires an explicit replacement. A duplicate,
missing, closed or superseded ID rejects the group. Inspect the returned prefixes and revision
even on replay. The local transport has a 64 KiB request limit. Never silently split a group
into multiple writes.

To supply threads from another tool, point a [source configuration](../examples/sources.json)
at its [bounded catalog](../examples/review-catalog.json). The tool keeps ownership of the
conversation and its destination. A local MCP connection alone does not import the host's chats.

For a sidebar managed by a host, use its authorized list of selected conversation IDs. Keep
ChatGPT and Codex IDs separate. A [selected ChatGPT catalog](THREAD_SOURCES.md#selected-chatgpt-conversations)
can supply otherwise unavailable chats. A user can then ask an assistant to organize them.
The host must provide the section order. Gajendra cannot see the host's screen.

### Trial decision

Try this for one week from first activation. Check whether a busy day includes three
useful returns to work without opening the organizer or dragging a row. Drop the trial if it
adds maintenance, changes an unintended chat or fails to help. The previous plugin can keep
using the same store. No new persistent state, automatic prioritization or background tracking
is required.

## Blank views and preserved data

The authoritative file persists source/task IDs, ordering, preferences, explicit completion IDs,
continuation relationships, and cleared-NOW state. Provider status is resolved live; a separate
private display cache can supply labeled neutral titles/project labels during refresh. When a source fails, unresolved priorities used to disappear
from the view with little explanation. The web surface now displays source diagnostics and the
unresolved saved count; the Mac card also shows a safe warning. Neither surface resets storage.

Claude discovery separately budgets session candidates and filesystem entries. The entry budget
is three times the existing 2,000-candidate bound, accounting for a session file, its sidecar
directory, and an enclosing project directory. Explicit `directoryEntryLimit` callers can choose
a smaller or larger budget; metadata reads still select at most 200 recent session files, each
under the existing byte bound. Exceeding a bound fails visibly rather than discarding saved state.

Codex executable resolution prefers its current desktop bundle location
(`Resources/codex-cli/bin/codex`), then the legacy location and local CLI installations. Explicit
`GAJENDRA_CODEX_BIN`, `AADI_CODEX_BIN`, or `PRIORITY_DECK_CODEX_BIN` overrides retain precedence.
The companion and host preflight recognize the current bundle layout.

Before rolling back, preserve the store and its last-known-good backup. Older v3 writers can drop
unknown lifecycle, continuation, cleared-NOW, and review-receipt fields on their next write.

## Local acceptance

Run `npm run check`, `npm run test:e2e`, `npm run companion:test`, and
`npm run companion:build`. Use `npm run probe:live` for the local MCP contract and
`npm run host:preflight` for installation parity. Neither command proves the user's host UI.
Inspect the real extension and native app, confirm exact-thread navigation, and compare private
state before and after read-only verification. The release gauntlet must be run and its exact status disclosed; a partial candidate receipt
does not establish full native release acceptance; Developer ID, notarization, public distribution, and mobile remain separate.

## Public repository package and directory status

Version 0.5.0 includes the shortlist, queue placement and group actions in the
Codex plugin. Plugin-only users need Node.js matching `plugins/gajendra/package.json` and locally
installed providers. Reopen panels and reload the host after an update.

This is a community repository package, not an OpenAI-approved directory plugin. See
[submission readiness](CODEX_PLUGIN_PUBLICATION.md) and [release changes](releases/0.5.0.md).
