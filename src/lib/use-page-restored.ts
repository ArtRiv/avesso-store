import { useEffect, useEffectEvent } from "react";

/**
 * Runs when the browser brings this page back from its back/forward cache,
 * which restores the state it was left in instead of loading it again.
 */
export function usePageRestored(onRestored: () => void) {
  const restored = useEffectEvent(onRestored);

  useEffect(() => {
    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted) {
        restored();
      }
    }

    window.addEventListener("pageshow", onPageShow);

    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);
}
