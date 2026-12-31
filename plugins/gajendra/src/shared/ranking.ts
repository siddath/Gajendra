import {
  productDeckProjection,
  type DeckSnapshot,
  type DeckThread,
  type PriorityLevel,
  type ThreadContext,
} from "./contracts.js";

export const rankModes = ["next", "review", "resume", "find"] as const;
export const shortlistSize = 3;

type RankOptions = {
  mode?: typeof rankModes[number] | undefined;
  query?: string | undefined;
  sourceId?: string | undefined;
  level?: PriorityLevel | undefined;
  context?: ThreadContext | undefined;
  limit?: number | undefined;
};

/** A temporary order only. The product projection owns activity and the saved lanes own priority. */
export function rankThreads(snapshot: DeckSnapshot, options: RankOptions = {}) {
  const { mode = "next", limit = shortlistSize } = options;
  const product = snapshot.product ?? productDeckProjection(snapshot);
  const input = new Set(product.needsInput.map(thread => thread.id));
  const reviews = new Set(product.readyForReview.map(thread => thread.id));
  const running = new Set(product.running.map(thread => thread.id));
  const readySources = new Set(snapshot.sources.filter(source => source.enabled && source.state === "ready").map(source => source.id));
  const terms = options.query?.toLowerCase().split(/\s+/u).filter(Boolean) ?? [];
  const candidates = [];
  for (const [level, threads] of [["focus", snapshot.focus], ["important", snapshot.important], [null, snapshot.available]] as const) {
    let position = 0;
    for (const thread of threads) {
      if (!isOpenChat(thread)) continue;
      position++;
      if (thread.status === "cached" || !readySources.has(thread.sourceId)) continue;
      if ((options.level && level !== options.level) || (options.context && thread.context !== options.context)
        || (options.sourceId && thread.sourceId !== options.sourceId)) continue;
      const active = running.has(thread.id);
      const needsInput = input.has(thread.id);
      const review = reviews.has(thread.id);
      if (mode !== "find" && active) continue;
      if (mode === "review" && !review) continue;
      if (mode === "resume" && !level) continue;
      if (mode === "next" && !needsInput && !review && !level) continue;
      if (terms.length) {
        const fields = [thread.title, thread.project, thread.sourceName, thread.id].join(" ").toLowerCase();
        if (!terms.every(term => fields.includes(term))) continue;
      }

      const reason = active ? "Running" : needsInput ? "Needs input" : review ? "Ready for review"
        : thread.isCurrent ? "Current focus" : level === "focus" ? "In Focus" : level === "important" ? "In Important"
        : terms.length ? "Search match" : "Recent thread";
      const group = mode === "next" ? (needsInput ? 0 : review ? 1 : 2) : 0;
      const lane = mode !== "find" && thread.isCurrent ? 0 : level === "focus" ? 1 : level === "important" ? 2 : 3;
      const updatedAt = review && mode !== "find" ? thread.review?.updatedAt ?? thread.updatedAt : thread.updatedAt;
      candidates.push({ thread, review, reason, position: level ? position : null, group, lane, updatedAt });
    }
  }
  candidates.sort((a, b) => a.group - b.group || a.lane - b.lane
    || (a.position ?? 0) - (b.position ?? 0) || b.updatedAt - a.updatedAt
    || a.thread.id.localeCompare(b.thread.id));
  if (mode === "next") {
    // A batch of responses from one project should not occupy the whole shortlist.
    // Stable sort preserves every saved position and the recency order within each pass.
    const seen = new Set<string>();
    const repeats = new Set<string>();
    for (const { thread, review } of candidates) {
      if (!review || !thread.project) continue;
      if (!thread.level && seen.has(thread.project)) repeats.add(thread.id);
      seen.add(thread.project);
    }
    if (repeats.size) candidates.sort((a, b) => a.group - b.group
      || Number(repeats.has(a.thread.id)) - Number(repeats.has(b.thread.id)));
  }
  return { total: candidates.length, items: candidates.slice(0, limit) };
}

export function isOpenChat(thread: DeckThread): boolean {
  return thread.workState !== "completed" && (thread.currentThreadId ?? thread.id) === thread.id;
}
