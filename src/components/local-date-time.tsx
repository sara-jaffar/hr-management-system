"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

export function LocalDateTime({ iso }: { iso: string }) {
  // The server renders an empty string, the browser renders the local format.
  // React switches between them during hydration without a cascading render.
  const text = useSyncExternalStore(
    subscribe,
    () => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }),
    () => "",
  );

  return <time dateTime={iso}>{text}</time>;
}