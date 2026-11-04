"use client";

import { useEffect, useState } from "react";

// The server does not know the viewer's time zone, so it renders UTC and the browser
// swaps in the viewer's local time right after load.
export function LocalDateTime({ iso }: { iso: string }) {
  const [text, setText] = useState(() => `${iso.slice(0, 16).replace("T", " ")} UTC`);

  useEffect(() => {
    setText(new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }));
  }, [iso]);

  return <time dateTime={iso}>{text}</time>;
}