"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FileDrop } from "./FileDrop";
import { ErrorNote } from "./ui";
import { SOCIALS } from "@/lib/media";
import { ONBOARD_ROLES, PAYOUT_METHODS, ROLES, type CreatorRole, type Profile } from "@/lib/types";
import { useInApp } from "./InApp";

export function SetupForm({ profile, heading }: { profile: Profile | null; heading: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const app = useInApp();
  const [method, setMethod] = useState(profile?.payoutMethod ?? "cashapp");
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatarUrl ?? "");
  const [bannerUrl, setBannerUrl] = useState(profile?.bannerUrl ?? "");
  const [role, setRole] = useState<CreatorRole | "">(profile?.role ?? "");
  const [picked, setPicked] = useState(Boolean(profile?.onboarded));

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
        role: role || form.get("role"),
        bannerUrl,
        bio: form.get("bio"),
        location: form.get("location"),
        genres: String(form.get("genres") ?? ""),
        payoutMethod: app ? (profile?.payoutMethod ?? "dm") : form.get("payoutMethod"),
        payoutHandle: app ? (profile?.payoutHandle ?? "") : form.get("payoutHandle"),
        avatarUrl,
        instagram: form.get("instagram"),
        tiktok: form.get("tiktok"),
        youtube: form.get("youtube"),
        soundcloud: form.get("soundcloud"),
        xUrl: form.get("xUrl"),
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

  const socialDefaults: Record<string, string> = {
    instagram: profile?.instagram ?? "",
    tiktok: profile?.tiktok ?? "",
    youtube: profile?.youtube ?? "",
    soundcloud: profile?.soundcloud ?? "",
    x_url: profile?.xUrl ?? "",
  };

  if (!picked) {
    return (
      <div className="card">
        <h2 className="text-xl font-semibold">who are you here as</h2>
        <p className="muted mt-1 text-sm">your home feed follows this.</p>
        <div className="role-pick">
          {ONBOARD_ROLES.map((item) => (
            <button
              key={item}
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setRole(item);
                setPicked(true);
              }}
            >
              <span>{item}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="card">
      <h2 className="text-xl font-semibold">{heading}</h2>
      <p className="muted mt-1 text-sm">{app ? "pic, socials, where you're at." : <>pic, socials, how you get paid. we don&apos;t take cards.</>}</p>
      <div className="mt-4">
        <FileDrop kind="image" label="profile picture" value={avatarUrl} onChange={setAvatarUrl} />
      </div>
      <div className="mt-3">
        <FileDrop kind="image" label="profile banner" hint="wide photo for the top of your page" value={bannerUrl} previewShape="wide" onChange={setBannerUrl} />
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="muted text-xs">
          name
          <input name="displayName" required maxLength={40} defaultValue={profile?.displayName ?? ""} className="mt-1" />
        </label>
        <label className="muted text-xs">
          username
          <input name="username" required minLength={3} maxLength={20} defaultValue={profile?.username ?? ""} className="mt-1" />
        </label>
        <label className="muted text-xs">
          role
          <select name="role" value={role || "Artist"} onChange={(event) => setRole(event.target.value as CreatorRole)} className="mt-1">
            {ROLES.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <label className="muted text-xs">
          city
          <input name="location" defaultValue={profile?.location ?? ""} className="mt-1" />
        </label>
      </div>
      <label className="muted mt-3 block text-xs">
        bio
        <textarea name="bio" rows={3} defaultValue={profile?.bio ?? ""} className="mt-1" />
      </label>
      <label className="muted mt-3 block text-xs">
        genres
        <input name="genres" defaultValue={profile?.genres.join(", ") ?? ""} className="mt-1" />
      </label>
      <fieldset className="mt-4">
        <legend className="muted text-xs">socials</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {SOCIALS.map((item) => (
            <label key={item.id} className="muted text-xs">
              {item.label}
              <input
                name={item.id === "x_url" ? "xUrl" : item.id}
                defaultValue={socialDefaults[item.id]}
                placeholder={`@handle or ${item.host} link`}
                className="mt-1"
              />
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="mt-4" hidden={app}>
        <legend className="muted text-xs">how you get paid</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {PAYOUT_METHODS.map((item) => (
            <label
              key={item.id}
              className={`btn btn-ghost cursor-pointer justify-start ${method === item.id ? "on-yellow" : ""}`}
            >
              <input
                type="radio"
                name="payoutMethod"
                value={item.id}
                checked={method === item.id}
                onChange={() => setMethod(item.id)}
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {method !== "dm" && !app && (
        <label className="muted mt-3 block text-xs">
          handle / email / link
          <input name="payoutHandle" defaultValue={profile?.payoutHandle ?? ""} placeholder="$tag or email" className="mt-1" />
        </label>
      )}
      <ErrorNote>{error}</ErrorNote>
      <button disabled={busy} className="btn btn-yellow btn-wide mt-5">
        {busy ? "…" : profile ? "save" : "enter"}
      </button>
    </form>
  );
}
