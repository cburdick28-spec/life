"use client";
import { Empty, Sheet, type PanelProps } from "@/components/ui";

// Placeholder. Owned by a domain builder (see CLAUDE.md). Top-level panels render their own <Sheet>.
export default function AssetsPanel({ close }: PanelProps) {
  return (
    <Sheet title="Assets" emoji="🏠" onClose={close}>
      <Empty>Coming soon.</Empty>
    </Sheet>
  );
}
