import type { Metadata } from "next";
import Link from "next/link";
import { TopBar } from "@/components/AppShell";

export const metadata: Metadata = { title: "Terms · UDG Basement" };

export default function TermsPage() {
  return (
    <>
      <TopBar title="terms" subtitle="the rules for using UDG. last changed december 26, 2026." />
      <div className="paper">
        <p>By making an account or using UDG Basement you agree to this. If you don&apos;t, don&apos;t use it.</p>

        <h2>who can use it</h2>
        <p>You have to be at least 13. If you&apos;re under 18, a parent or guardian has to be okay with it, and with anything you buy or sell. One person per account, and keep your password to yourself. What happens on your account is on you.</p>

        <h2>what you make is yours</h2>
        <p>You keep everything you own in your songs, beats, clips, pictures and words. We don&apos;t own any of it and we don&apos;t sell it.</p>
        <p>By posting something you let us store it, copy it, convert it and show or play it, so the app can work and so people can see it when it&apos;s shared outside the app. That ends when you delete it, except for copies other people already have.</p>

        <h2>only post what&apos;s yours</h2>
        <p>Post what you made or have the okay to use. That covers samples, beats, vocals, pictures and videos of other people. If you use somebody else&apos;s beat, get their okay first.</p>

        <h2>songs you drop here</h2>
        <p>When you drop a song, anybody can play the whole thing here. They only get a download button if you turn that on, and downloading it doesn&apos;t let them put it out or sell it. If you use a song in a clip without dropping it, only the clip goes up.</p>

        <h2>recording on beats from here</h2>
        <p>When you put a beat up, people on UDG can record clips on the part that plays and post them here with your name on it. That doesn&apos;t let them put a song out, sell it, or use the full beat. For that they need a deal with you.</p>
        <p>The same goes for beats marked free. Free means you can download it. Ask the producer before you release anything with it.</p>

        <h2>buying and selling</h2>
        <p>Deals for beats and features are between the two of you. We don&apos;t take payments, hold money, take a cut or give refunds, and we aren&apos;t part of the deal.</p>
        <p>Before money moves, agree in writing on what&apos;s being bought: a lease or the whole beat, where it can be used, for how long, how you split it, and who gets credit. A message works. Unless you both agreed on something else, the producer still owns the beat and the buyer can&apos;t resell it or claim they made it.</p>
        <p>If you sell, deliver what you said you would. Taxes on what you make are yours to handle.</p>

        <h2>don&apos;t</h2>
        <ul>
          <li>steal songs, scam people, or pretend to be somebody else</li>
          <li>threaten, bully or go after people for who they are</li>
          <li>post nudity, or anything sexual about somebody under 18</li>
          <li>post somebody&apos;s private information</li>
          <li>spam, fake likes, or try to break into accounts or the app</li>
          <li>anything that&apos;s against the law</li>
        </ul>
        <p>We can take things down or shut off an account that does any of this. If you see it, hit report on it. You can also block anybody from the dots on their page.</p>
        <p>The app checks what you write for slurs and threats and won&apos;t send it if it finds one. That goes for messages too.</p>

        <h2>that&apos;s my song</h2>
        <p>
          If somebody posted your work without your okay, <Link href="/contact?about=song">tell us here</Link>. You don&apos;t need an account. Say which one it is, how it&apos;s yours, and how to reach you. If it checks out we take it down. People who keep doing it lose their account.
        </p>
        <p>
          If yours got taken down and you think that was wrong, <Link href="/contact">tell us why</Link>.
        </p>

        <h2>leaving</h2>
        <p>You can delete your account any time in settings. It takes your posts, beats and messages with it.</p>

        <h2>no promises</h2>
        <p>UDG is given as it is. It can go down, change or lose things, so keep your own copies of your music. As far as the law allows, we&apos;re not responsible for deals that go bad, for what other people post, or for money or work you lose from using the app.</p>

        <h2>changes</h2>
        <p>If these rules change we&apos;ll put the new date at the top. Using UDG after that means you&apos;re okay with them.</p>
        <p>
          What we know about you is on the <Link href="/privacy">privacy page</Link>. Anything else, <Link href="/contact">talk to us</Link>.
        </p>
      </div>
    </>
  );
}
