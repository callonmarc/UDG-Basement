import type { Metadata } from "next";
import Link from "next/link";
import { TopBar } from "@/components/AppShell";

export const metadata: Metadata = { title: "Privacy · UDG Basement" };

export default function PrivacyPage() {
  return (
    <>
      <TopBar title="privacy" subtitle="what UDG knows about you. last changed december 26, 2026." />
      <div className="paper">
        <p>Short version: we keep what the app needs to work. No ads, no trackers, and we don&apos;t sell your information.</p>

        <h2>what we keep</h2>
        <ul>
          <li>your username, and your password scrambled so nobody can read it, us included</li>
          <li>your email, only if you add one. it&apos;s for getting back into your account, nobody else on UDG sees it, and we don&apos;t send ads to it</li>
          <li>what you put on your page: name, picture, bio, city, genres, socials, and how you get paid</li>
          <li>what you post and send: clips, beats, songs, comments, likes, saves, follows, requests, messages, photos and voice notes</li>
          <li>which free beats and songs you download, so whoever made them knows who has them. how many times a beat or song gets played too, but only the number, not who</li>
          <li>how much of a song you heard in feedback, so the artist can see where people leave</li>
          <li>reports and anything you send us from the contact page</li>
          <li>your internet address for a short time when you log in, sign up, write to us or play a beat or song, to stop people from guessing passwords, spamming and faking plays</li>
          <li>an address your phone gives us for notifications, only if you turn them on</li>
        </ul>

        <h2>who sees it</h2>
        <p>Your page, posts, beats, comments and follower counts are public, even to people without an account, and they show up when somebody shares a link. How you get paid only shows to people who ask for one of your beats or features.</p>
        <p>Messages are for you and the person you&apos;re talking to. They aren&apos;t locked with end-to-end encryption, so whoever runs UDG could read them, and will look at one if it gets reported. The app checks them for slurs and threats before they send. That&apos;s done by the app, not a person.</p>
        <p>When you save something, only you see that.</p>

        <h2>companies that help run it</h2>
        <ul>
          <li>Vercel runs the app and stores uploads, and a hosted database keeps the rest</li>
          <li>Apple, Google, Mozilla or Microsoft deliver notifications, depending on your phone or browser</li>
          <li>Resend delivers the emails about your account</li>
          <li>OpenStreetMap gets the name of a city, not who asked, to work out how far away shows are</li>
          <li>YouTube gets a visit from you if you play a YouTube video in the app</li>
        </ul>
        <p>We also hand things over if the law makes us.</p>

        <h2>on your phone</h2>
        <p>One cookie keeps you logged in for up to 30 days. Drafts stay on the phone you made them on until you post or delete them. The camera and mic only turn on when you record.</p>

        <h2>getting rid of it</h2>
        <p>Delete a post, beat or message and it&apos;s gone from the app. Delete your account in settings and everything on it goes: page, posts, messages, files, all of it. Backups can hold on to old copies for a little while before they clear out.</p>
        <p>
          Want a copy of what we have on you, or need something fixed or deleted? <Link href="/contact">Ask here</Link>.
        </p>

        <h2>kids</h2>
        <p>
          UDG is for people 13 and up. If somebody younger is on here, <Link href="/contact">tell us</Link> and we&apos;ll delete the account.
        </p>

        <h2>changes</h2>
        <p>
          If this changes we&apos;ll put the new date at the top. The rules for using the app are in the <Link href="/terms">terms</Link>.
        </p>
      </div>
    </>
  );
}
