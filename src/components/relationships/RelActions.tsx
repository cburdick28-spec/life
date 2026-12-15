"use client";
// Shared action rows for the relationships UI. Unlike the kit's ActionList, rows locked by a
// minimum age stay visible (disabled, with the reason) so players can see what's coming.
import { actionState, runAction } from "@/engine/actions";
import { ctxOf } from "@/engine/core";
import { ACTIONS } from "@/engine/registry";
import type { ActionDef, Ctx, Person } from "@/engine/types";
import { Row, Section, type PanelProps } from "@/components/ui";

function visible(a: ActionDef, ctx: Ctx): boolean {
  if (a.maxAge !== undefined && ctx.p.age > a.maxAge) return false;
  try {
    return !a.when || a.when(ctx);
  } catch {
    return false;
  }
}

export function actionsIn(group: string, ctx: Ctx): ActionDef[] {
  return ACTIONS.filter((a) => a.group === group && visible(a, ctx));
}

export default function RelActions({
  s,
  act,
  group,
  npc,
  title,
  vars,
}: Pick<PanelProps, "s" | "act"> & { group: string; npc?: Person; title?: string; vars?: Record<string, string | number> }) {
  const ctx = ctxOf(s, npc);
  const list = actionsIn(group, ctx);
  if (!list.length) return null;
  return (
    <Section title={title}>
      {list.map((a) => {
        const st = actionState(s, a.id, npc?.id);
        return (
          <Row
            key={a.id}
            emoji={a.emoji}
            title={a.label}
            subtitle={a.description}
            disabled={!st.ok}
            reason={st.ok ? undefined : st.reason}
            onClick={() => act((d) => runAction(d, a.id, npc?.id, vars ?? {}))}
          />
        );
      })}
    </Section>
  );
}
