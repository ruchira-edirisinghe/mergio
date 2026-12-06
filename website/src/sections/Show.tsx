import type { ReactNode } from 'react';
import { MonitorPlay, PenLine, Sparkles, Timer, Vote, type LucideIcon } from 'lucide-react';
import { Reveal } from '../components/Reveal';
import { PillLink, Eyebrow } from '../components/ui';
import { readme } from '../lib/links';

const POINTS: [LucideIcon, string, string][] = [
  [Timer, 'Break screens', 'Starting soon, Be right back and Thanks for watching, with a countdown, the live chat and a thank-you for every supporter.'],
  [Vote, 'Q&A, polls and giveaways', 'Viewers ask, vote and join from every platform at once. It all shows on one Stage overlay, and winners get a roulette or gacha reveal.'],
  [MonitorPlay, 'Gifts that move OBS', 'A big gift can switch your scene, pop up a source or play a sound in OBS, with your own sounds and GIFs for each kind of gift.'],
  [PenLine, 'One title, every platform', 'Set your title, game, tags and thumbnail once and send them to Twitch, YouTube, Kick and Facebook together.'],
];

function Point({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-4">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/[.06] text-white ring-1 ring-white/10"><Icon className="h-5 w-5" /></span>
      <span>
        <span className="block text-lg font-medium text-white">{title}</span>
        <span className="block text-base leading-relaxed text-white/60">{children}</span>
      </span>
    </li>
  );
}

/** Real captures from Mergio 1.9: a break screen in a screen frame, with a live poll from the Stage overlay on top. */
function ShowShot() {
  return (
    <div className="relative mx-auto w-full max-w-[640px] pb-14 sm:pb-20">
      <div className="pointer-events-none absolute -inset-10 rounded-full bg-[#ff2d8f]/15 blur-3xl" />
      <div className="relative rounded-2xl bg-[#1c1a26] p-2 shadow-[0_30px_80px_-20px_rgba(124,77,255,.55)] ring-1 ring-white/15">
        <img src="/break-screen.webp?v=1.9.0" width={1600} height={900} loading="lazy" decoding="async" draggable={false}
          alt="A Mergio break screen: Starting soon with a countdown at 04:36, the live chat from YouTube, Twitch, TikTok, Kick and Facebook, and a thank-you row for a Super Chat, Bits and a TikTok gift"
          className="block h-auto w-full rounded-xl" />
      </div>
      <div className="absolute -bottom-2 right-[-4%] w-[62%] anim-float sm:right-[-8%]">
        <img src="/stage-poll.webp?v=1.9.0" width={924} height={420} loading="lazy" decoding="async" draggable={false}
          alt="A live poll on the Stage overlay: What do we play next stream? GTA VI 57 percent, Minecraft 29 percent, Valorant 14 percent, 14 votes"
          className="block h-auto w-full" />
      </div>
    </div>
  );
}

export function Show() {
  return (
    <section id="show" className="bg-ink px-4 sm:px-6 pb-16 md:pb-24 scroll-mt-4">
      <div className="mx-auto max-w-[88rem] overflow-hidden rounded-3xl bg-surface p-6 ring-1 ring-white/[.07] sm:p-10 lg:p-14"
        style={{ backgroundImage: 'radial-gradient(at 100% 0%, rgba(255,45,143,.16) 0, transparent 45%), radial-gradient(at 0% 100%, rgba(124,77,255,.18) 0, transparent 50%)' }}>
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-16">
          <Reveal variant="left" delay={120} className="order-2 lg:order-1">
            <ShowShot />
          </Reveal>
          <Reveal variant="right" className="order-1 lg:order-2">
            <Eyebrow><span className="inline-flex items-center gap-2"><Sparkles className="h-4 w-4" />New in 1.9</span></Eyebrow>
            <h2 className="mb-5 text-4xl font-medium leading-tight md:text-5xl/none" style={{ letterSpacing: '-0.03em' }}>Run the whole show.<br /><span className="text-white/55">From one place.</span></h2>
            <p className="mb-8 max-w-lg text-lg text-white/70">Mergio does more than show chat now. It keeps your viewers busy between games and lets them play along.</p>
            <ul className="mb-9 space-y-5">
              {POINTS.map(([icon, title, text]) => <Point key={title} icon={icon} title={title}>{text}</Point>)}
            </ul>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
              <PillLink href="#download">Get Mergio 1.9</PillLink>
              <a href={readme('features')} target="_blank" rel="noopener noreferrer" className="text-base text-white/55 underline-offset-4 hover:text-white hover:underline">Every new feature →</a>
            </div>
            <p className="mt-4 text-sm text-white/40">Every new feature has its own switch and starts off.</p>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
