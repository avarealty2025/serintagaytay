"use client";

import { useEffect } from "react";

export function AutoSync() {
  useEffect(() => {
    fetch("/api/channels/auto-sync", { method: "POST" }).catch(() => {});
  }, []);
  return null;
}
