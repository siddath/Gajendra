import { describe, expect, it } from "vitest";
import { rankThreads } from "../../src/shared/ranking.js";
import { fixtureSnapshot } from "../../src/ui/fixtures.js";

describe("thread shortlist", () => {
  it("keeps input ahead of review, saved order ahead of recency, and the original queues intact", () => {
    const deck = structuredClone(fixtureSnapshot);
    deck.available[0]!.attention = "needs-input";
    deck.available.at(-1)!.review!.updatedAt = 1_900_000_000;
    const before = structuredClone(deck);
    const result = rankThreads(deck);
    expect(result.total).toBe(6);
    expect(result.items.map(item => [item.thread.id, item.reason])).toEqual([
      ["codex:available-1", "Needs input"],
      ["review-agent:focus-review", "Ready for review"],
      ["review-agent:important-review", "Ready for review"],
    ]);
    expect(rankThreads(deck, { mode: "review" }).items.map(item => item.thread.id))
      .toEqual(["review-agent:focus-review", "review-agent:important-review", "review-agent:available-review"]);
    expect(deck).toEqual(before);
  });

  it("surfaces different projects before repeated unranked reviews without merging or hiding any chat", () => {
    const deck = structuredClone(fixtureSnapshot);
    const original = deck.available.at(-1)!;
    deck.available = ["alpha", "alpha", "beta"].map((project, i) => ({
      ...original, project, id: `review-agent:entry-${i}`, review: { ...original.review!, updatedAt: 300 - i },
    }));
    const ids = (mode: "next" | "review") => rankThreads(deck, { mode, limit: 5 }).items.map(item => item.thread.id);
    expect(ids("next")).toEqual(["review-agent:focus-review", "review-agent:important-review",
      "review-agent:entry-0", "review-agent:entry-2", "review-agent:entry-1"]);
    expect(ids("review").slice(2)).toEqual(["review-agent:entry-0", "review-agent:entry-1", "review-agent:entry-2"]);
  });

  it("resumes NOW first even after a reorder and finds Running only on request", () => {
    const deck = structuredClone(fixtureSnapshot);
    deck.current!.status = deck.focus[0]!.status = "idle";
    deck.focus.reverse();
    const saved = rankThreads(deck, { mode: "resume" });
    expect(saved.items.map(item => item.thread.id)).toEqual([deck.current!.id, deck.focus[0]!.id, deck.focus[1]!.id]);
    const lane = rankThreads(deck, { mode: "find", level: "focus" });
    expect(lane.items.map(item => item.thread.id)).toEqual(deck.focus.map(thread => thread.id));
    expect(rankThreads(deck, { mode: "find", sourceId: "windsurf" }).items[0]?.reason).toBe("Running");
    expect(rankThreads(deck, { mode: "next", sourceId: "windsurf" }).items).toEqual([]);
    expect(rankThreads(deck, { mode: "resume", context: "engineering", query: "AGENT-platform adapter" }).total).toBe(1);
  });

  it("does not resurface finished chats, predecessors, unavailable sources or neutral cached rows", () => {
    const deck = structuredClone(fixtureSnapshot);
    deck.focus[2]!.workState = "completed";
    deck.important[1]!.currentThreadId = deck.available[0]!.id;
    deck.focus[1]!.status = "cached";
    deck.sources.find(source => source.id === "cursor")!.state = "error";
    expect(rankThreads(deck).items.map(item => item.thread.id)).toEqual(["review-agent:available-review"]);
    expect(rankThreads(deck, { mode: "find", query: "provider boundary" }).total).toBe(0);
    expect(rankThreads(deck, { mode: "resume" }).total).toBe(0);
  });

  it("keeps duplicate titles separate and counts the full match set before limiting output", () => {
    const deck = structuredClone(fixtureSnapshot);
    deck.available = Array.from({ length: 20 }, (_, i) => ({
      ...deck.available[0]!, id: `codex:proposal-${i}`, title: "Draft proposal", updatedAt: i,
      workState: i < 10 ? "completed" : "open",
    }));
    const result = rankThreads(deck, { mode: "find", query: "proposal", limit: 2 });
    expect(result.total).toBe(10);
    expect(result.items.map(item => item.thread.id)).toEqual(["codex:proposal-19", "codex:proposal-18"]);
    expect(rankThreads(deck, { query: "proposal" }).total).toBe(0);
  });
});
