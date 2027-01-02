"use client";

import { useEffect, useEffectEvent, useState } from "react";

/** Long enough to finish a word, short enough not to feel like waiting. */
export const SEARCH_PAUSE_MS = 350;

/**
 * A search field that searches by itself once the typing pauses.
 *
 * The term lives in two places — the field, and the query string the results
 * come from — and the two disagree for as long as a page is on its way. The
 * rule that keeps the typing safe: an address this field asked for never writes
 * back into it, because by the time it arrives there may be more letters in
 * there. Any other change to the address (the back button, a "clear" link) is
 * news, and the field takes it.
 */
export function useLiveSearch({
  committed: rawCommitted,
  pending,
  commit,
}: {
  /** The term in the address right now. */
  committed: string;
  /** Whether a navigation started by `commit` is still on its way. */
  pending: boolean;
  /** Puts a term in the address. */
  commit: (term: string) => void;
}) {
  const committed = rawCommitted.trim();
  const [value, setValue] = useState(committed);
  const [seen, setSeen] = useState(committed);
  /** Terms asked for and not yet back, oldest first. */
  const [sent, setSent] = useState<readonly string[]>([]);

  if (committed !== seen) {
    const ours = sent.indexOf(committed);

    setSeen(committed);
    setSent(ours === -1 ? [] : sent.slice(ours + 1));

    if (ours === -1) {
      setValue(committed);
    }
  } else if (!pending && sent.length > 0) {
    // It settled without our term: another click won. Forgetting the request
    // leaves the field ahead of the address, and the pause asks again.
    setSent([]);
  }

  const term = value.trim();
  const asked = sent.at(-1) ?? committed;

  function searchNow() {
    if (term !== asked) {
      commit(term);
      setSent([...sent, term]);
    }
  }

  const onPause = useEffectEvent(searchNow);

  useEffect(() => {
    if (term === asked) {
      return;
    }

    const timer = setTimeout(onPause, SEARCH_PAUSE_MS);

    return () => clearTimeout(timer);
  }, [term, asked]);

  return { value, setValue, searchNow };
}
