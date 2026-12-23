"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ErrorNote } from "./ui";
import { PAYOUT_METHODS, ROLES, type Profile } from "@/lib/types";

export function SetupForm({ profile, heading }: { profile: Profile | null; heading: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [method, setMethod] = useState(profile?.payoutMethod ?? "cashapp");

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const res = await fetch("/api/me", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        displayName: form.get("displayName"),
        username: form.get("username"),
        role: form.get("role"),
        bio: form.get("bio"),
        location: form.get("location"),
        genres: String(form.get("genres") ?? ""),
        payoutMethod: form.get("payoutMethod"),
        payoutHandle: form.get("payoutHandle"),
      }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      setError(data.error ?? "Could not save.");
      return;
    }
    router.push("/");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="surface p-5">
      <p className="eyebrow text-neon">Account</p>
      <h2 className="display-heading mt-1 text-3xl text-white">{heading}</h2>
      <p className="mt-2 text-sm leading-6 text-zinc-400">
        Set how people pay you for features and beats. You can change this later. No card processing on the site —
        buyers send it how you get paid.
      </p>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="block text-xs font-bold uppercase tracking-wide text-zinc-500">
          Display name
          <input
            name="displayName"
            required
            maxLength={40}
            defaultValue={profile?.displayName ?? ""}
            className="mt-1 w-full border border-[#3a3b35] bg-[#0c0d0c] px-3 py-2.5 text-sm text-zinc-100"
          />
        </label>
        <label className="block text-xs font-bold uppercase tracking-wide text-zinc-500">
          Username
          <input
            name="username"
            required
            minLength={3}
            maxLength={20}
            defaultValue={profile?.username ?? ""}
            className="mt-1 w-full border border-[#3a3b35] bg-[#0c0d0c] px-3 py-2.5 text-sm text-zinc-100"
          />
        </label>
        <label className="block text-xs font-bold uppercase tracking-wide text-zinc-500">
          Role
          <select
            name="role"
            defaultValue={profile?.role ?? "Artist"}
            className="mt-1 w-full border border-[#3a3b35] bg-[#0c0d0c] px-3 py-2.5 text-sm text-zinc-100"
          >
            {ROLES.map((role) => (
              <option key={role}>{role}</option>
            ))}
          </select>
        </label>
        <label className="block text-xs font-bold uppercase tracking-wide text-zinc-500">
          City
          <input
            name="location"
            defaultValue={profile?.location ?? ""}
            className="mt-1 w-full border border-[#3a3b35] bg-[#0c0d0c] px-3 py-2.5 text-sm text-zinc-100"
          />
        </label>
      </div>
      <label className="mt-4 block text-xs font-bold uppercase tracking-wide text-zinc-500">
        Bio
        <textarea
          name="bio"
          rows={3}
          defaultValue={profile?.bio ?? ""}
          className="mt-1 w-full border border-[#3a3b35] bg-[#0c0d0c] px-3 py-2.5 text-sm text-zinc-100"
        />
      </label>
      <label className="mt-4 block text-xs font-bold uppercase tracking-wide text-zinc-500">
        Genres (comma separated)
        <input
          name="genres"
          defaultValue={profile?.genres.join(", ") ?? ""}
          className="mt-1 w-full border border-[#3a3b35] bg-[#0c0d0c] px-3 py-2.5 text-sm text-zinc-100"
        />
      </label>
      <fieldset className="mt-5">
        <legend className="text-xs font-bold uppercase tracking-wide text-zinc-500">How you get paid</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {PAYOUT_METHODS.map((item) => (
            <label
              key={item.id}
              className={`flex cursor-pointer items-center gap-2 border px-3 py-2 text-sm ${
                method === item.id ? "border-neon bg-[#1b1d16] text-neon" : "border-[#3a3b35] text-zinc-300"
              }`}
            >
              <input
                type="radio"
                name="payoutMethod"
                value={item.id}
                checked={method === item.id}
                onChange={() => setMethod(item.id)}
              />
              {item.label}
            </label>
          ))}
        </div>
      </fieldset>
      {method !== "dm" && (
        <label className="mt-4 block text-xs font-bold uppercase tracking-wide text-zinc-500">
          Handle / email / link
          <input
            name="payoutHandle"
            defaultValue={profile?.payoutHandle ?? ""}
            placeholder="$tag, @handle, or paypal email"
            className="mt-1 w-full border border-[#3a3b35] bg-[#0c0d0c] px-3 py-2.5 text-sm text-zinc-100"
          />
        </label>
      )}
      <ErrorNote>{error}</ErrorNote>
      <button disabled={busy} className="accent-button mt-5 min-h-11 px-5 text-sm font-black uppercase tracking-wide">
        {busy ? "Saving…" : profile ? "Save changes" : "Enter the basement"}
      </button>
    </form>
  );
}
