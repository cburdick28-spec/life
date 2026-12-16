"use client";
// Social media (renders inside the Activities sheet). Accounts, posting, going viral, verification, money.
import { useState } from "react";
import { Bar, Btn, Empty, Pill, Row, Section, type PanelProps } from "@/components/ui";
import { actionState, runAction } from "@/engine/actions";
import { used } from "@/engine/core";
import { PLATFORMS, POST_KINDS, accountsOf, fameFromFollowers, fmtCount, hasAccount, verifyOdds, viralOdds } from "@/engine/systems/fame";
import { ActionRow, Card, Chips, Hint, Odds, StatTile } from "./kit";

export default function SocialMediaPanel(props: PanelProps) {
  const { s, act } = props;
  const p = s.player;
  const mine = accountsOf(p);
  const [platform, setPlatform] = useState<string>(mine[0]?.id ?? PLATFORMS[0].id);
  const [kind, setKind] = useState<string>(POST_KINDS[0].id);
  if (p.age < 13) return <Empty>Social media unlocks at 13. For now my audience is my grandma, and she&apos;s a tough critic.</Empty>;
  if (p.prison) return <Empty>No phones in prison. My followers think I&apos;m on a &quot;digital detox.&quot;</Empty>;
  const f = p.fame;
  const post = actionState(s, "sm-post");
  const postsLeft = Math.max(0, 6 - used(s, "act:sm-post"));
  const chosen = mine.find((x) => x.id === platform) ?? mine[0];
  return (
    <>
      <Card>
        <div className="mb-2 flex gap-2">
          <StatTile label="Followers">{fmtCount(f.followers)}</StatTile>
          <StatTile label="Fame">{Math.round(f.fame)}%</StatTile>
          <StatTile label="Status">{f.verified ? "☑️ Verified" : p.flags.smMonetized ? "💸 Paid" : "Regular"}</StatTile>
        </div>
        <Bar label="Fame" emoji="🌟" value={f.fame} />
        <div className="mt-1.5 text-xs text-white/45">
          Followers alone would make me {fameFromFollowers(f.followers)}% famous. Viral odds per post: {Math.round(viralOdds(p) * 100)}%.
        </div>
      </Card>

      <Section title="Accounts">
        {PLATFORMS.map((pl) => {
          const have = hasAccount(p, pl.id);
          const handle = p.flags[`smh_${pl.id}`];
          return have ? (
            <Row key={pl.id} emoji={pl.emoji} title={pl.name} subtitle={`@${String(handle ?? "me")} · ${pl.blurb}`} right={<Pill tone="good">Active</Pill>} />
          ) : (
            <ActionRow key={pl.id} {...props} id="sm-create" vars={{ platform: pl.id }} emoji={pl.emoji} label={`Join ${pl.name}`} subtitle={pl.blurb} />
          );
        })}
      </Section>

      <Section title={`Post · ${postsLeft}/6 left this year`}>
        {mine.length ? (
          <div className="space-y-2 px-3 py-3">
            <Chips options={mine.map((x) => ({ id: x.id, label: x.name, emoji: x.emoji }))} value={chosen?.id ?? ""} onChange={setPlatform} />
            <Chips options={POST_KINDS.map((k) => ({ id: k.id, label: k.label, emoji: k.emoji }))} value={kind} onChange={setKind} />
            <div className="flex items-center justify-between text-xs text-white/50">
              <span>{kind === "take" ? "Hot takes start more drama." : kind === "selfie" ? "Selfies lean on looks." : "Charisma helps everything."}</span>
              <Odds p={viralOdds(p) * ((chosen && "viral" in chosen ? chosen.viral : 1) || 1)} label="Viral" />
            </div>
            <Btn full disabled={!post.ok} onClick={() => act((d) => runAction(d, "sm-post", undefined, { platform: chosen?.id ?? "", kind }))}>
              {post.ok ? `Post to ${chosen?.name ?? "feed"}` : post.reason}
            </Btn>
          </div>
        ) : (
          <Row emoji="📵" title="No accounts yet" subtitle="Join a platform above to start posting" />
        )}
      </Section>

      <Section title="Grow & earn">
        <ActionRow {...props} id="sm-live" subtitle="Stream live. Monetized accounts get tips." />
        <ActionRow {...props} id="sm-monetize" subtitle="Ads & sponsorships (10K followers)" />
        <ActionRow {...props} id="sm-verify" subtitle="The checkmark (50K followers)" right={actionState(s, "sm-verify").ok ? <Odds p={verifyOdds(p)} /> : undefined} />
        <ActionRow {...props} id="sm-delete" subtitle="Wipe everything. Followers gone." />
      </Section>
      <Hint>Post often or followers drift away. Hit 10K followers and you can go full-time as an influencer from the Career › Special tab.</Hint>
    </>
  );
}
