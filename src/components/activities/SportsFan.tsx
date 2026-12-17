"use client";
// Sports fan corner: browse every league's table and go to games.
import { LeagueBrowser } from "@/components/career/LeagueTable";
import { ActionList, type PanelProps } from "@/components/ui";

export default function SportsFan(props: PanelProps) {
  return (
    <div>
      <ActionList {...props} group="sportsfan" title="Game day" />
      <LeagueBrowser s={props.s} />
    </div>
  );
}
