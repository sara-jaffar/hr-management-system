"use client";

import { useSyncExternalStore } from "react";
import { localDateString } from "@/lib/attendance";

function subscribe(onChange: () => void) {
  window.addEventListener("focus", onChange);
  window.addEventListener("visibilitychange", onChange);
  return () => {
    window.removeEventListener("focus", onChange);
    window.removeEventListener("visibilitychange", onChange);
  };
}

function getSnapshot() {
  return localDateString(new Date());
}

function getServerSnapshot() {
  return "";
}

export function useLocalDate() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
