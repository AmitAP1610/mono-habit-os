"use client";

import { HelpCircle } from "lucide-react";
import type { GuideSectionId } from "@/types/habit";
import { SECTION_GUIDES } from "@/lib/guide";

interface SectionHelpTipProps {
  sectionId: GuideSectionId;
  onInspect: (id: GuideSectionId) => void;
  className?: string;
}

export function SectionHelpTip({
  sectionId,
  onInspect,
  className = "",
}: SectionHelpTipProps) {
  const info = SECTION_GUIDES[sectionId];

  return (
    <button
      type="button"
      onMouseEnter={() => onInspect(sectionId)}
      onFocus={() => onInspect(sectionId)}
      onClick={(e) => {
        e.stopPropagation();
        onInspect(sectionId);
      }}
      title={`${info.title}: ${info.purpose} ${info.howTo}`}
      aria-label={`Guide for ${info.title}`}
      className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-muted-subtle transition-colors hover:bg-accent-soft hover:text-accent-text cursor-pointer ${className}`}
    >
      <HelpCircle className="h-3 w-3" aria-hidden="true" />
    </button>
  );
}
