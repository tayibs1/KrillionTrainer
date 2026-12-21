import { useMemo, useState } from "react";
import type { PromptData } from "../engine/types";
import { groupByTier, percentile, worthLearning } from "../engine/tiers";
import { normalizeKey } from "../engine/match";
import WordCard from "./WordCard";

const PAGE = 80;

/**
 * Every accepted answer for one prompt, from obvious to legendary, with meanings.
 * This is where the learning happens.
 */
export default function DeepDive({
  data,
  yourKey,
  showLearn = true,
}: {
  data: PromptData;
  yourKey: string | null;
  /** false when the screen around it already shows the words worth learning */
  showLearn?: boolean;
}) {
  const [tier, setTier] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const groups = useMemo(() => groupByTier(data.answers), [data]);
  const learn = useMemo(() => worthLearning(data.answers.filter((a) => a.k !== yourKey), 6), [data, yourKey]);
  const yours = yourKey ? data.answers.find((a) => a.k === yourKey) : undefined;
  const gem = data.gem ? data.answers.find((a) => a.k === data.gem) : undefined;

  const q = query.trim().toLowerCase();
  const qKey = normalizeKey(q);
  const matches = (w: string, d: string) =>
    !q || (qKey.length > 0 && normalizeKey(w).includes(qKey)) || d.toLowerCase().includes(q);
  const visible = groups
    .filter((g) => tier === "all" || g.tier.id === tier)
    .map((g) => ({ g, list: g.answers.filter((a) => matches(a.w, a.d)) }))
    .filter((x) => x.list.length > 0);

  return (
    <section className="deepdive" aria-label={`Deep dive: ${data.text}`}>
      <header className="dd-head">
        <h3>
          Deep dive <span className="muted">· {data.text}</span>
        </h3>
        <p className="muted small">
          {data.answers.length.toLocaleString()} accepted answers, from the most obvious to the rarest.
          {yours && (
            <>
              {" "}
              Your <strong>{yours.w}</strong> was rarer than {percentile(data.answers, yours.k)}% of them.
            </>
          )}
        </p>
      </header>

      {showLearn && (gem || learn.length > 0) && (
        <div className="dd-learn">
          <h4>Words worth learning</h4>
          <p className="muted small">Rare enough to score well, common enough to use in real life.</p>
          <div className="dd-learn-grid">
            {gem && gem.k !== yourKey && <WordCard a={gem} tag="gem" />}
            {learn
              .filter((a) => a.k !== gem?.k)
              .slice(0, gem ? 5 : 6)
              .map((a) => (
                <WordCard key={a.k} a={a} />
              ))}
          </div>
        </div>
      )}

      <div className="dd-tools">
        <div className="chips" role="group" aria-label="Filter by rarity">
          <button className={`chip ${tier === "all" ? "on" : ""}`} onClick={() => setTier("all")}>
            All {data.answers.length}
          </button>
          {groups.map((g) => (
            <button
              key={g.tier.id}
              className={`chip t-${g.tier.id} ${tier === g.tier.id ? "on" : ""}`}
              onClick={() => setTier(g.tier.id)}
              disabled={g.answers.length === 0}
            >
              {g.tier.name} {g.answers.length}
            </button>
          ))}
        </div>
        <input
          className="search"
          type="search"
          placeholder="Search words or meanings"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search words or meanings"
        />
      </div>

      {visible.map(({ g, list }) => {
          const all = expanded[g.tier.id] || q.length > 0;
          const shown = all ? list : list.slice(0, PAGE);
          const openWord = list.find((a) => a.k === open);
          return (
            <div key={g.tier.id} className="dd-group">
              <h4 className={`dd-tier t-text-${g.tier.id}`}>
                {g.tier.name} <span className="muted small">· {g.tier.min}+ points · {g.tier.note}</span>
              </h4>
              {openWord && <WordCard a={openWord} tag={openWord.k === data.gem ? "gem" : undefined} />}
              <div className="words">
                {shown.map((a) => (
                  <button
                    key={a.k}
                    className={`word t-${g.tier.id} ${a.k === yourKey ? "yours" : ""} ${a.k === open ? "open" : ""}`}
                    onClick={() => setOpen(open === a.k ? null : a.k)}
                    title={`${a.s} points: ${a.d}`}
                    aria-expanded={a.k === open}
                  >
                    {a.w}
                    {a.k === yourKey && <span className="you-tag">you</span>}
                    {a.k === data.gem && <span className="gem-tag">◆</span>}
                  </button>
                ))}
                {!all && list.length > PAGE && (
                  <button className="word more" onClick={() => setExpanded({ ...expanded, [g.tier.id]: true })}>
                    show all {list.length}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      {visible.length === 0 && <p className="muted">Nothing on this list matches “{query}”.</p>}
    </section>
  );
}
