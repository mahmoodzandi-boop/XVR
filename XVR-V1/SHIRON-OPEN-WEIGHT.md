# Shiron Open-Weight Model

## Active model

- Model: Qwen3.8-27B
- Cloudflare Workers AI model ID: @cf/qwen/qwen3.8-27b
- Model license: Apache 2.0
- Shiron engine version: 1.0.0

The model weights are open-weight and published by Qwen. XVR does not bundle the 27B weights in the repository: Cloudflare Workers AI hosts inference and the Worker calls it through the native AI binding.

## Runtime connection

wrangler.toml contains an AI binding named AI. The Durable Object receives this binding through the existing Worker environment. No client-side model key is sent to browsers.

## Live XVR context

For each authenticated Shiron request, the Worker reads the latest central XVR snapshot and builds a bounded, role-aware context. The context includes football-relevant roster fields, training schedules and attendance summaries, match results, tactics, eligible announcements, videos, challenges and achievements.

The context deliberately excludes payment records, phone numbers, birth dates, addresses, private player notes, medical notes, equipment records and internal audit/activity logs. Free-form notes and match reports are not sent to the model.

Per-user conversation history remains stored separately in the Durable Object and is capped by the existing history limit.

## Operational notes

Workers AI usage is metered. The Cloudflare account's free daily Neurons allocation and any applicable paid usage limits still apply. Review usage in the Cloudflare dashboard before inviting the whole team to use Shiron at high volume.


## Club assistant experience (engine 1.1.0)

The Persian Shiron knowledge base is stored in `src/worker/shiron-knowledge-fa.ts`. It covers futsal fundamentals, player roles, the 2-2 / 1-2-1 / 4-0 systems, diamond defense, pressing, transitions, set pieces, safe youth training design, match analysis, player development and the XVR club workflow.

The engine adds deterministic match-result and attendance summaries before generation. It does not infer results from missing scores.

The Messenger has a dedicated private Shiron mode. In the public team chat, writing the name `شیرون` calls the assistant without requiring an `@` prefix; replying directly to a Shiron bot message also calls the assistant. The private assistant remains available through its dedicated mode. Per-user history is loaded from and saved to the authenticated Shiron history endpoint.

Shiron answers are rendered with a safe Markdown subset: headings, paragraphs, ordered and unordered lists, block quotes, inline emphasis, code and horizontally scrollable tables. Raw HTML is not rendered.

The assistant is read-only in this release. It can explain and analyze the club data passed to it, but it does not create, edit or delete team records.


## Shiron Club Agent 1.2.0

### Public team chat and private assistant
- In the public team chat, mentioning `شیرون` (with or without `@`) or replying to one of Shiron's bot messages posts the question to the group and Shiron's answer returns as a visible bot message.
- The separate Shiron button keeps a private, per-user assistant conversation. Private questions and financial details are never copied to the public group.
- Group history is stored separately from every user's private history.

### Long-term memory
- Private user memory: explicit, non-sensitive preferences and learning goals saved only for that account.
- Coach memory: private club policies and facts saved by a coach/admin/owner; never injected into public group answers.
- Team memory: only explicitly approved, non-sensitive facts marked for all players.
- Each memory bucket stores up to 40 entries; retrieval selects up to 12 relevant items. Conversation history keeps up to 100 messages per private account and up to 100 messages for the team thread.
- Players can clear their own memory; clearing chat history does not silently erase saved memories.

### Finance and operational actions
- Finance summaries are calculated from XVR payment records, in Toman, and are injected only into a privileged user's private chat. A group request for financial data receives a refusal.
- Shiron can draft an announcement using the live data and coach-only memory. It creates a five-minute, single-use preview. A coach/admin/owner must explicitly confirm before the announcement is inserted into the existing XVR announcements collection.
- Announcement creation uses the same `canEditData(user, "announcements")` permission check, updates the central data revision, writes an audit event, and triggers the existing WebSocket data sync.
- Other record-writing or deletion operations are not active yet; the model cannot bypass XVR's existing permissions or claim that an unsupported action succeeded.

The club owner can clear the shared coach and team memory buckets. Each user can clear only their own private memory. Clearing chat history does not automatically erase saved memory.
