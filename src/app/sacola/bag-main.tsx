"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The page's `<main>`, which stays while what is in it changes from the lines
 * to the empty bag. Only something that stays can say the change happened: it
 * moves the focus to the new heading and announces it.
 */
export function BagMain({
  empty,
  children,
}: {
  empty: boolean;
  children: React.ReactNode;
}) {
  const main = useRef<HTMLElement>(null);
  const [was, setWas] = useState(empty);
  // Whether the bag emptied while this page was open.
  const [emptied, setEmptied] = useState(false);

  if (was !== empty) {
    setWas(empty);
    setEmptied(empty);
  }

  useEffect(() => {
    if (emptied) {
      main.current?.querySelector("h1")?.focus();
    }
  }, [emptied]);

  return (
    <main
      id="conteudo"
      tabIndex={-1}
      ref={main}
      className="flex flex-1 flex-col"
    >
      {children}
      <p role="status" className="sr-only">
        {emptied ? "Sua sacola está vazia." : ""}
      </p>
    </main>
  );
}
