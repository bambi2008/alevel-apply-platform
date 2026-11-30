"use client";

import { useEffect, useState } from "react";
import { MembershipRequired } from "@/components/membership-required";

type Allowance = { total: number; photo: number; statement: number };
const eventName = "qiaoshen:ai-usage-changed";
const membershipEvent = "qiaoshen:ai-membership-required";

export function refreshAiRemaining() {
  window.dispatchEvent(new Event(eventName));
}

export const fetchAiFeedback: typeof fetch = async (input, init) => {
  try {
    const response = await fetch(input, init);
    if (response.status === 402) {
      const body = await response.clone().json().catch(() => null);
      if (["trial_expired", "season_pass_expired", "membership_required"].includes(body?.error)) {
        window.dispatchEvent(new CustomEvent(membershipEvent, { detail: body.error }));
      }
    }
    return response;
  }
  finally { refreshAiRemaining(); }
};

export function AiRemaining({ en, offer }: { en: boolean; offer: { priceFen: number; months: number } }) {
  const [value, setValue] = useState<Allowance | null>(null);
  const [blocked, setBlocked] = useState<{ plan?: "trial" | "season_pass"; attempt: number } | null>(null);
  useEffect(() => {
    let active: AbortController | undefined;
    async function read() {
      active?.abort();
      const request = new AbortController();
      active = request;
      try {
        const response = await fetch("/api/ai-allowance", { cache: "no-store", signal: request.signal });
        const data = response.ok ? await response.json() : null;
        if (!request.signal.aborted) setValue(data?.enabled ? data.remaining : null);
      } catch { /* Keep the last known figures if this request fails. */ }
    }
    const refresh = () => void read();
    const denied = (event: Event) => {
      const code = (event as CustomEvent).detail;
      if (!["trial_expired", "season_pass_expired", "membership_required"].includes(code)) return;
      setBlocked(previous => ({ plan: code === "trial_expired" ? "trial" : code === "season_pass_expired" ? "season_pass" : undefined, attempt: (previous?.attempt ?? 0) + 1 }));
    };
    window.addEventListener(membershipEvent, denied);
    window.addEventListener(eventName, refresh);
    window.addEventListener("focus", refresh);
    refresh();
    return () => {
      active?.abort();
      window.removeEventListener(eventName, refresh);
      window.removeEventListener("focus", refresh);
      window.removeEventListener(membershipEvent, denied);
    };
  }, []);
  return <>{blocked && <MembershipRequired key={blocked.attempt} dialogOnly expiredPlan={blocked.plan} offer={offer} />}
    {value && <p className="mx-auto max-w-6xl px-5 pt-4 text-sm text-neutral-600" role="status">
    {en ? `AI feedback left today: ${value.total} total · ${value.photo} photo · ${value.statement} personal statement`
      : `今日 AI 剩余：合计 ${value.total} 次 · 拍照 ${value.photo} 次 · 文书 ${value.statement} 次`}
  </p>}</>;
}
