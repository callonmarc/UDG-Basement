"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { ChevronLeft, CirclePlus, Copy, EllipsisVertical, Ellipsis, Globe, Menu, Share, SquarePlus, X } from "lucide-react";
import { installNow, useCanInstall, useInstalled, useTouch } from "@/lib/install";
import { leaveLink, readPhone, type Phone } from "@/lib/phone";

type Icon = typeof Share;
type Step = { say: React.ReactNode; hint?: string; pic: React.ReactNode };

/** The thing to tap has a ring around it. */
function Tap({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <span className={`tap-here ${className}`}>{children}</span>;
}

/** A browser's bar, at the top or bottom of the screen. */
function Bar({ at, before, after, address = true }: { at: "top" | "bottom"; before?: React.ReactNode; after?: React.ReactNode; address?: boolean }) {
  const bar = (
    <div className="pic-bar">
      {before}
      {address ? <span className="pic-address">udgbasement.com</span> : null}
      {after}
    </div>
  );
  const page = (
    <div className="pic-page">
      <img src="/logo.webp" alt="" />
      <i />
      <i />
    </div>
  );
  return (
    <div className={`pic pic-${at}`} aria-hidden data-plain>
      {at === "top" ? bar : page}
      {at === "top" ? page : bar}
    </div>
  );
}

/** A menu where only one row matters. */
function Rows({ label, Icon, above = 2, below = 1 }: { label: string; Icon: Icon; above?: number; below?: number }) {
  const blank = (count: number, from: number) => Array.from({ length: count }, (_, i) => <i key={from + i} style={{ width: `${46 + ((i + from) % 3) * 14}%` }} />);
  return (
    <div className="pic pic-rows" aria-hidden data-plain>
      {blank(above, 0)}
      <Tap className="pic-row">
        {label}
        <Icon size={18} />
      </Tap>
      {blank(below, 5)}
    </div>
  );
}

function Confirm({ label, android = false }: { label: string; android?: boolean }) {
  const app = (
    <div className="pic-app">
      <img src="/icon-192.png" alt="" />
      <span>
        <b>UDG</b>
        udgbasement.com
      </span>
    </div>
  );
  return (
    <div className="pic pic-confirm" aria-hidden data-plain>
      {android ? app : null}
      <div className={android ? "pic-foot" : "pic-head"}>
        <span>{android ? "Cancel" : "Add to Home Screen"}</span>
        <Tap>{label}</Tap>
      </div>
      {android ? null : app}
    </div>
  );
}

const toHome: Step = { say: <>scroll down and tap <b>Add to Home Screen</b></>, hint: "don't see it? tap More or View More, or keep scrolling.", pic: <Rows label="Add to Home Screen" Icon={SquarePlus} /> };
const add: Step = { say: <>tap <b>Add</b></>, hint: "if there's a switch for Open as Web App, leave it on.", pic: <Confirm label="Add" /> };

function iphoneSteps(phone: Phone): Step[] {
  const share = (
    <Tap>
      <Share size={19} />
    </Tap>
  );
  if (phone.browser === "chrome") return [{ say: <>tap the <b>share</b> square, next to the address</>, pic: <Bar at="top" after={share} /> }, toHome, add];
  if (phone.tablet) return [{ say: <>tap the <b>share</b> square up top</>, pic: <Bar at="top" after={share} /> }, toHome, add];
  if (phone.version && phone.version < 26) {
    return [{ say: <>tap the <b>share</b> square at the bottom</>, hint: "don't see it? scroll up a little and the bar comes back.", pic: <Bar at="bottom" address={false} before={<ChevronLeft size={19} />} after={<>{share}<Copy size={19} /></>} /> }, toHome, add];
  }
  return [
    {
      say: <>tap the <b>three dots</b> next to the address</>,
      hint: "no dots? look for the share square and skip to step 3.",
      pic: <Bar at="bottom" before={<ChevronLeft size={19} />} after={<Tap><Ellipsis size={19} /></Tap>} />,
    },
    { say: <>tap <b>Share</b></>, pic: <Rows label="Share" Icon={Share} above={1} below={2} /> },
    toHome,
    add,
  ];
}

function androidSteps(phone: Phone): Step[] {
  if (phone.browser === "samsung") {
    return [
      { say: <>tap the <b>three lines</b> at the bottom</>, pic: <Bar at="bottom" address={false} before={<ChevronLeft size={19} />} after={<><Globe size={19} /><Tap><Menu size={19} /></Tap></>} /> },
      { say: <>tap <b>Add page to</b>, then <b>Home screen</b></>, pic: <Rows label="Add page to" Icon={CirclePlus} /> },
      { say: <>tap <b>Add</b></>, pic: <Confirm label="Add" android /> },
    ];
  }
  return [
    { say: <>tap the <b>three dots</b>, next to the address</>, pic: <Bar at="top" after={<Tap><EllipsisVertical size={19} /></Tap>} /> },
    { say: <>tap <b>Add to Home screen</b></>, hint: "some phones call it Install app.", pic: <Rows label="Add to Home screen" Icon={SquarePlus} /> },
    { say: <>tap <b>Install</b></>, hint: "or Add, if that's what it says.", pic: <Confirm label="Install" android /> },
  ];
}

function List({ steps }: { steps: Step[] }) {
  return (
    <ol className="phone-steps">
      {steps.map((step, index) => (
        <li key={index}>
          <p>
            <i aria-hidden>{index + 1}</i>
            <span>
              {step.say}
              {step.hint ? <small>{step.hint}</small> : null}
            </span>
          </p>
          {step.pic}
        </li>
      ))}
    </ol>
  );
}

function CopyLink() {
  const [copied, setCopied] = useState(false);
  async function copy() {
    const url = `${window.location.origin}/app`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt("copy the link", url);
    }
  }
  return (
    <button type="button" className="btn btn-ghost" onClick={() => void copy()}>
      {copied ? "copied" : "copy the link"}
    </button>
  );
}

const nowhere = () => () => {};

/** Instagram, TikTok and the rest open links in a browser of their own, which can't add anything. */
function GetOut({ phone }: { phone: Phone }) {
  const host = useSyncExternalStore(nowhere, () => window.location.host, () => "udgbasement.com");
  const real = phone.os === "ios" ? "Safari" : "Chrome";
  const Dots = phone.os === "ios" ? Ellipsis : EllipsisVertical;
  const byHand: Step[] = [
    {
      say: phone.canLeave ? <>tap the <b>three dots</b>, usually up top</> : <>tap the <b>three dots</b> at the top right of your screen</>,
      pic: <Bar at="top" before={phone.inside === "Instagram" ? <X size={19} /> : null} after={<Tap><Dots size={19} /></Tap>} />,
    },
    { say: <>tap <b>Open in external browser</b></>, hint: `it can also say open in browser, or open in ${real}.`, pic: <Rows label="Open in external browser" Icon={Globe} above={1} /> },
    { say: <>this page opens in {real}. do the steps there</>, pic: null },
  ];
  return (
    <>
      <p className="phone-lead">
        {phone.inside ? `you're inside ${phone.inside} right now, and it can't add things to your home screen.` : "this browser might not have it."} open this page in {real} first.
      </p>
      {phone.canLeave ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <a href={leaveLink(phone.os, host, "/app")} className="btn btn-yellow">
            open in {real}
          </a>
          <CopyLink />
        </div>
      ) : null}
      {phone.inside ? (
        <>
          {phone.canLeave ? <h2>if the button does nothing</h2> : null}
          <List steps={byHand} />
        </>
      ) : null}
      {phone.canLeave && phone.inside ? null : (
        <div className="phone-end">
          <p className="muted mb-3">{phone.inside ? "can't find it? copy" : "or copy"} the link, open {real}, and paste it in.</p>
          {phone.canLeave ? null : <CopyLink />}
        </div>
      )}
    </>
  );
}

export function PhoneSteps({ agent, member }: { agent: string; /** Signed in with a page of their own. */ member: boolean }) {
  const touch = useTouch();
  const installed = useInstalled();
  const ready = useCanInstall();
  const phone = readPhone(agent, touch);
  const [picked, setPicked] = useState<"ios" | "android" | null>(null);
  const os = picked ?? (phone.os === "android" ? "android" : "ios");
  const mine = phone.os === os;

  if (installed) {
    return (
      <section className="phone-done">
        <img src="/icon-192.png" alt="" width={88} height={88} />
        <h2>you&apos;re good. it&apos;s on your home screen</h2>
        <p className="muted text-sm">open UDG from there from now on.{member ? " turn on notifications too, so you know when somebody hits you up." : ""}</p>
        <Link href={member ? "/setup" : "/"} className="btn btn-yellow mt-3">
          {member ? "notifications" : "go home"}
        </Link>
      </section>
    );
  }

  const stuck = mine && (phone.inside || (phone.os === "ios" && phone.browser !== "safari" && phone.browser !== "chrome"));
  // Looking at the other kind of phone, or at this on a computer, gets the most common steps.
  const shown = mine ? phone : readPhone("");
  return (
    <>
      {stuck ? null : (
        <div className="seg phone-kind" role="group" aria-label="Your phone">
          {(["ios", "android"] as const).map((kind) => (
            <button key={kind} type="button" className={os === kind ? "on on-yellow" : ""} aria-pressed={os === kind} onClick={() => setPicked(kind)}>
              {kind === "ios" ? "iphone" : "android"}
            </button>
          ))}
        </div>
      )}
      {phone.os === "other" ? (
        <p className="phone-lead">
          open <b>udgbasement.com/app</b> on your phone, then do this.
        </p>
      ) : null}
      {stuck ? (
        <GetOut phone={phone} />
      ) : mine && os === "android" && ready ? (
        <div className="phone-done">
          <img src="/icon-192.png" alt="" width={88} height={88} />
          <button type="button" className="btn btn-yellow btn-wide" onClick={() => void installNow()}>
            add UDG to your phone
          </button>
          <p className="muted text-sm">then tap Install when it asks. that&apos;s it.</p>
        </div>
      ) : (
        <>
          <List steps={os === "ios" ? iphoneSteps(shown) : androidSteps(shown)} />
          <p className="phone-end muted">
            then open UDG from your home screen.{os === "ios" ? " it might ask you to log in again the first time. notifications work on iPhone once you do this." : ""}
          </p>
        </>
      )}
    </>
  );
}
