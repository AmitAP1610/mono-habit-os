"use client";

import { Compass, X } from "lucide-react";
import type { GuideSectionId } from "@/types/habit";
import { SECTION_GUIDES } from "@/lib/guide";

interface SectionGuideBarProps {
  sectionId: GuideSectionId;
  onDismiss: () => void;
}

export function SectionGuideBar({ sectionId, onDismiss }: SectionGuideBarProps) {
  const info = SECTION_GUIDES[sectionId] ?? SECTION_GUIDES.overview;

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex shrink-0 items-center justify-between gap-3 border-b border-hairline bg-accent-soft px-3 py-1.5 text-[11.5px] md:px-4"
    >
      <div className="flex min-w-0 items-center gap-2">
        <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded bg-surface border border-accent/40 text-accent-text">
          <Compass className="h-3 w-3" aria-hidden="true" />
        </span>
        <p className="min-w-0 truncate text-ink">
          <strong className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent-text">
            {info.title}:
          </strong>{" "}
          <span>{info.purpose}</span>{" "}
          <span className="hidden text-muted-text xl:inline">{info.howTo}</span>
        </p>
      </div>

      <button
        type="button"
        onClick={onDismiss}
        aria-label="Hide section guide bar"
        title="Hide Guide Bar (toggle anytime in Top Bar)"
        className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-muted-text hover:bg-surface hover:text-ink cursor-pointer"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
