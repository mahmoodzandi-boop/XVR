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
