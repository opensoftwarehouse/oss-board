"use client";

import { MousePointerClick } from "lucide-react";
import { useState } from "react";
import { EmbeddedBoard } from "@/components/board/board-page";
import { ApiProviders } from "@/lib/api/context";
import { createIsolatedDemoServices } from "@/lib/api/services-demo";

/**
 * Linear's hero move: the product laid back in perspective, running off the
 * edge of the page. Here it is the real board on a demo of its own (nothing
 * it does reaches the visitor's saved demo). Pressing the button swings it
 * flat and hands it the pointer.
 */
export function HeroStage({
  title,
  tryLabel,
}: {
  title: string;
  tryLabel: string;
}) {
  const [services] = useState(createIsolatedDemoServices);
  const [live, setLive] = useState(false);
  return (
    <div className="hero-stage" data-live={live || undefined}>
      <section
        className="hero-stage__plane"
        aria-label={title}
        // laid back it is a picture: no pointer, no focus
        inert={!live}
      >
        <div className="hero-stage__board">
          <ApiProviders services={services}>
            <EmbeddedBoard workspaceSlug="oss-house" projectSlug="oss" />
          </ApiProviders>
        </div>
      </section>
      {!live && (
        <button
          type="button"
          className="hero-stage__try"
          onClick={() => setLive(true)}
        >
          <MousePointerClick className="size-4" aria-hidden />
          {tryLabel}
        </button>
      )}
    </div>
  );
}
