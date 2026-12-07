"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "oss.demo.agents";

/** Whether the demo agents run, saved per browser. Off on first paint (the
 *  server cannot know), then restored from storage. */
export function useAgentsToggle() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    try {
      setOn(localStorage.getItem(STORAGE_KEY) === "on");
    } catch {
      // storage blocked: agents stay off
    }
  }, []);
  const toggle = () =>
    setOn((prev) => {
      try {
        localStorage.setItem(STORAGE_KEY, prev ? "off" : "on");
      } catch {
        // keep the in-memory choice
      }
      return !prev;
    });
  return [on, toggle] as const;
}
