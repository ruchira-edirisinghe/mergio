<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/brand/mergio-logo.svg">
  <img src="assets/brand/mergio-logo-dark-text.svg" width="520" alt="Mergio">
</picture>

**Every live chat in one beautiful overlay.**
YouTube · Twitch · Kick · TikTok · Facebook, merged into one OBS browser source, with alerts, a viewer count and follower goals.

[![License: MIT with credit](https://img.shields.io/badge/license-MIT%20%2B%20credit-7c5cff.svg)](LICENSE)
![Platforms](https://img.shields.io/badge/runs%20on-Windows%20%7C%20macOS%20%7C%20Linux-ff3d8b)
![Lightweight](https://img.shields.io/badge/memory-~50--80%20MB-22c55e)
![No account needed](https://img.shields.io/badge/login-not%20needed*-ffb341)

[**Download**](https://github.com/ruchira-edirisinghe/mergio/releases/latest) · [Website](https://mergio-stream-overlay-gamma.vercel.app) · [Guide](#complete-guide) · [Help](#troubleshooting)

<img src="docs/dashboard.png" alt="The Mergio control panel with the live preview" width="900">

</div>

Multistreaming means your viewers chat in five places. Mergio reads all of them and shows them as one good-looking chat on your stream. **Type your username, press Enter, paste one link into OBS. Done.** No developer accounts, no API keys, no cloud: it runs on your own PC.

<table>
<tr>
<td align="center" width="33%"><img src="docs/overlay.png" alt="The chat overlay" height="300"><br><b>Chat overlay</b><br><sub>Every chat in one list, with real profile pictures</sub></td>
<td align="center" width="33%"><img src="docs/guide/08-alert-gift.png" alt="A TikTok gift alert" height="300"><br><b>Alerts overlay</b><br><sub>Gifts, subs, Super Chats and raids in fifteen styles, twelve of them game themes</sub></td>
<td align="center" width="33%"><img src="docs/counters.png" alt="Viewer count and follower goal overlays" height="300"><br><b>Counters</b><br><sub>Live viewers and follower goals, even in one line</sub></td>
</tr>
</table>

## Features

- 🔗 **Connects by itself.** Add your channels once. Mergio connects when you go live and reconnects if the connection drops.
- 🎁 **The real thing, every time.** Real profile pictures, real TikTok and Kick gift pictures, combos that count up live, cheermotes and 7TV, BTTV and FFZ emotes (7TV on Kick too).
- 🔔 **Alerts where you want them:** in the chat as calm lines, on their own overlay, or both. Fifteen styles: twelve game themes (Level up, Achievement, Loot drop, Arcade, Combo, Quest, Cyber HUD, Gacha pull, Item roulette, CRT broadcast, Transmission, Bounty poster) where bigger gifts get a rarer tier, plus Spotlight, Neon and Bubbly. Pick the colours, font, headline, what shows and one of seven sounds (a different one for each tier if you like), and add a pause between alerts. **Pause** or **Skip** alerts while you're live.
- 🎵 **Your own sounds and GIFs:** upload MP3/WAV/OGG sounds and GIF/PNG/WebP/WebM pictures, then make rules like "Legendary tier", "Alert is a raid" or "Gift name has Galaxy". The first rule that fits plays your sound instead of the built-in one and shows your picture above the alert. Files stay in Mergio's data folder.
- 🎬 **OBS actions:** let gifts and alerts control OBS through its built-in WebSocket server (OBS 28+). Make rules like "a Legendary gift switches to my Celebration scene for 8 seconds", "a raid shows the Confetti source" or "a gift named Galaxy plays my Air horn media source". Scenes and sources come from OBS as dropdowns, every rule has a **Test** button, and actions wait their turn so two big gifts don't fight over the scene. Off until you switch it on.
- 🗣️ **Read aloud:** a voice reads Super Chats, Bits and other messages from the alerts overlay, so OBS records it with the alert. It uses your computer's own voices, works offline and never reads a message with a blocked word.
- 🔊 **Read chat aloud:** the chat overlay reads messages with the same offline voice: only `!say` messages, everything from people who gifted, subbed or cheered this stream, or every message. It skips short messages, links, blocked words and filtered messages, and waits before reading the same person again.
- 👀 **Viewer count:** everyone watching on every platform, added up live, in five styles. Pick which platforms show, whether the total counts the hidden ones, and full or short numbers (1.2K).
- 🎯 **Follower goals:** each platform's followers with a goal and a progress bar that celebrates when you reach it, in five styles.
- ➖ **All in one line:** the counters can sit in a single row and shrink to fit any browser source.
- 🎨 **Your look:** six one-click chat styles, any Google Font, colours, boxes, layout and animation. Every setting has an icon and a plain-words tip, and the preview updates as you go.
- 🎁 **Matching packs:** one click gives the chat, alerts, viewer count and follower goals the same look. Ten packs: Level up, Arcade, Cyber, Gacha, Deep space, Late-night TV, Fantasy quest, Wild West, Bubbly and Clean.
- 💾 **Saved looks:** keep three looks for each overlay (chat, alerts, viewer count, follower goals), switch with one click, or give a scene its own look with `?slot=2`.
- 🌍 **Any language:** names and messages in Sinhala, Tamil, Hindi, Arabic, Hebrew, Japanese, Chinese, Korean, Thai and more show correctly, right-to-left included.
- 🧹 **Chat filters:** besides muted names and blocked words, hide (or lower-case) messages in all caps, hide links except to sites you allow, fold repeated spam into one message that counts up (×3), and hide brand-new Twitch accounts. Each has its own switch, and mods or VIPs can skip them. Filtered messages stay on the Live chat page, greyed out with the reason.
- ❓ **Q&A:** viewers ask with `!q` (or any message ending in a question mark) on any platform. Questions wait in one list on the Q&A page, and one click shows a question big on the new **Stage** overlay. You can also send any message there from the Live chat page.
- 📊 **Polls:** one question on every platform at once. Viewers vote by typing 1, 2, 3 (or `!vote 2`), one vote each, and the bars move live on the Stage overlay. The winner lights up at the end, and the votes stay out of your chat overlay.
- 🎁 **Giveaways:** viewers on every platform join with `!join` (everyone, or only subs and members). Draw a winner and the Stage overlay plays a roulette strip or a gacha capsule reveal with confetti. **Draw again** never picks the same person twice.
- 🌐 **Translate:** a Translate button on each Live chat message puts the translation under the original (Sinhala ↔ English and 16 more languages). It can also translate every message in another language by itself and show it on the overlay. Romanised Sinhala (Singlish) is read too, marked as a best guess.
- ⏳ **Break screens:** full-screen *Starting soon*, *Be right back* and *Thanks for watching* scenes with a countdown, the live chat from every platform, alerts that pop up and your latest supporters thanked at the bottom. Pick the screen and start the countdown from the control panel, or pin one screen to an OBS scene with `?mode=brb`. Each part switches on or off, with three backgrounds (Aurora, Retro grid, Clear) and your own words, colours and font.
- 💬 **Live chat page:** read every chat in one list and filter it by platform or by chat and alerts. **Pin** a message to the top of your overlay, **hide** single messages, or pick several and keep only those when you clear the chat.
- 📣 **Go-live post:** when your stream starts, your own Discord bot posts in the channels you name (by name, ID or link), once per stream, and pings roles by name. A YouTube stream gets a card with its thumbnail, the title, every live link and your channel names. For everything else there's a status picture with all your streams for your WhatsApp status (one tap in the phone app) and share buttons for WhatsApp, Telegram, Facebook and X.
- 📝 **Stream info:** one form for your title, game, tags, description and thumbnail, sent to Twitch, YouTube, Kick and Facebook at once. Pick the game once and Mergio finds it on Twitch and Kick; YouTube gets it in the title, tags or description (its API has no game field). Set YouTube's visibility, latency, DVR and more, save presets per game, and send them by itself when you go live.
- 🤝 **Regulars and first-timers:** Mergio remembers who chatted (only on your computer), tags someone's first message ever with **FIRST TIME** and a regular's first message of a stream with "10th stream". Click any name on the Live chat page for their **viewer card**: what they said this stream, when you first saw them, how many streams they came to, their gifts and their platforms.
- 📊 **Stream recap:** after a stream, peak viewers per platform, messages, top chatters and gifters, new followers and the biggest gift. Export it as CSV or a picture, or have your Discord bot post it when the stream ends ("Thanks for 2h 14m of stream! 1,203 messages…").
- 🎬 **Credits roll:** a film-style end screen (`/credits`) that rolls the stream's supporters, subscribers, new followers and chatters.
- 🧩 **OBS docks:** three small panels inside OBS (the full chat, the gifts and alerts you received with your top supporters, and your live viewer count with the peak and the last hour), added with one button.
- 👋 **Joins and likes your way:** switch "joined the chat" and TikTok likes on or off for the chat overlay.
- 🛡️ **Clean chat:** moderation sync, filters for bots, `!commands` and words, and a minimum TikTok gift value.
- ⚡ **Instant and lightweight:** changes reach OBS straight away, it uses about 50 to 80 MB of memory, and it works on any screen size, from a phone to a big monitor.
- 🚀 **Easy to keep up to date:** a guided installer that explains every choice, and one-click updates with release notes.
- 🔒 **Private:** everything runs on `localhost`. No telemetry, no accounts.

| Platform | Chat | Alerts | Viewers | Followers | Needs a key? |
|---|:---:|---|:---:|:---:|---|
| **YouTube** | ✅ | Super Chats, Super Stickers, members, milestones, gifted memberships, new subscribers* | ✅ | ✅ | No |
| **Twitch** | ✅ | Bits, subs, gift subs, raids, Hype Chats, announcements, Power-ups, watch streaks, follows* | ✅ | ✅ | No |
| **Kick** | ✅ | Follows, subs, gifted subs, KICKs gifts, hosts, rewards | ✅ | ✅ | No |
| **TikTok** | ✅ | Gifts, follows, subscriptions, joins, likes, shares | ✅ | ✅ | No (an optional free key raises limits) |
| **Facebook** | ✅ | Comments | ✅ | ✅ | A free Page token ([how](docs/facebook.md)) |

<sub>* Only Facebook needs a key. Twitch follows and YouTube subscribers need you signed in on **Stream info** (Twitch and YouTube only share them with signed-in apps). YouTube only lists people whose subscriptions are public, and Mergio looks once a minute while your YouTube chat is live.</sub>

## Complete guide

About five minutes from download to your first stream.

### Step 1 · Download and install

Get the file for your computer from the [**latest release**](https://github.com/ruchira-edirisinghe/mergio/releases/latest):

| Your computer | File | |
|---|---|---|
| **Windows 10 / 11** | `Mergio-Setup-windows-x64.exe` | Installer (recommended) |
| | `Mergio-windows-x64-portable.zip` | No install: unzip and run |
| **Mac** (Apple silicon) | `Mergio-macos-arm64.dmg` | Drag to Applications |
| **Ubuntu, Debian, Mint…** | `Mergio-linux-x64.deb` | `sudo apt install ./Mergio-linux-x64.deb` |
| **Any other Linux** | `Mergio-linux-x64.tar.gz` | Unpack and run `./install.sh` |
| **Android phone** | `Mergio-android-arm64.apk` | Chat on your phone, no PC needed ([more](#mergio-on-your-phone-android)) |

The Windows installer explains each step: what it installs, where and why. If Windows says *"Windows protected your PC"*, click **More info → Run anyway** (Mergio is free, so it isn't code-signed).

<details><summary>macOS and Linux notes</summary>

- **macOS:** the first time, macOS says it can't check the app. Open **System Settings → Privacy & Security** and click **Open Anyway**. You only do this once. (Or run `xattr -dr com.apple.quarantine /Applications/Mergio.app`.)
- **Linux:** open Mergio from your app menu or run `mergio`. Kick uses `curl`, which most systems already have.
</details>

Mergio opens its **control panel** in your browser at `http://localhost:8787`. A short tour shows the next steps, and the **Guide** button brings it back any time.

### Step 2 · Add your chats

Open **Chats**, pick a platform, type your username and press **Enter**. Do this for every platform you stream to. Chats that aren't live yet say *Waiting for you to go live* and connect by themselves.

<div align="center"><img src="docs/guide/02-chats.png" alt="The Chats page with connected chats and the live preview" width="820"></div>

<details><summary>Which links work?</summary>

| Platform | Type or paste |
|---|---|
| YouTube | `@yourname` (finds your live stream), or a `youtube.com/watch?v=…`, `youtu.be/…` or `youtube.com/live/…` link |
| Twitch | `yourname` or `twitch.tv/yourname` |
| Kick | `yourname` or `kick.com/yourname` |
| TikTok | `yourname` or `tiktok.com/@yourname` |
| Facebook | `facebook.com/yourpage` (finds your live video; needs a [Page token](docs/facebook.md)) |
</details>

### Step 3 · Pick a look

Open **Chat style** and click a style. Open a section below it to fine-tune: each setting has an icon, and the settings that belong to another one sit indented under it. Hover **ⓘ** for a tip, or use the search box to find any setting.

<div align="center"><img src="docs/guide/03-style.png" alt="The Chat style page with ready-made looks and settings" width="820"></div>

### Step 4 · Choose your alerts

Open **Alerts** and choose where alerts show: **in the chat**, on **their own overlay**, or **both**. Pick one of the fifteen styles (each tile plays a preview). The game themes give bigger gifts a rarer tier (Common, Rare, Epic, Legendary), and you can change their colours, font, headline, sound and what shows. Then switch off anything you don't want on stream, and press **Try** to see any alert.

Under **Sound** you can give each tier its own sound (press **Hear it** to listen). Under **Timing and size**, **Space between alerts** adds a pause when several come in at once. Switch on **Read messages aloud** to have a voice read them: pick which alerts (every alert, or only Rare and bigger, and so on), the voice and the speed. On Windows and macOS the voices are already there. On Linux, install `espeak-ng`.

<div align="center"><img src="docs/guide/04-alerts.png" alt="The Alerts page with the alert styles" width="820"></div>

### Step 5 · Add counters (optional)

**Viewer count** shows how many people watch on each platform and in total. **Follower goals** shows each platform's followers with a goal: with a step of 100, 436 followers aims for 500, and the next goal appears by itself. You can also set your own goal for each platform. Choose **All in one line** under *Layout* to keep everything in a single row. On **Viewer count**, click a platform under *Right now* to show or hide its own number.

To make everything match in one go, open **Style → Matching packs** and pick a pack. It sets the chat style, alert style, viewer count and follower goals together, and keeps your chats, switches, goals, sizes and positions. **Undo** puts back what you had.

Every overlay page has **Saved looks** at the bottom: three slots to save the look you have, switch back to it later, or copy a `?slot=N` link so one scene always uses that look.

<div align="center">
<img src="docs/guide/11-viewers.png" alt="The Viewer count page" width="405"> <img src="docs/guide/12-followers.png" alt="The Follower goals page" width="405">
</div>

### Step 6 · Add it to OBS

Open **Add to OBS** (the button at the top of every page takes you there). It lists each overlay with its link, its size and whether OBS shows it yet.

1. Click **Copy link** on the overlay you want.
2. In OBS, click **+** under *Sources*, choose **Browser** and click **OK**.
3. Paste the link into **URL** and use the size the card shows. Click **OK**.

| Overlay | Link | Size |
|---|---|---|
| Chat | `http://localhost:8787/overlay` | 500 × 800 |
| Alerts | `http://localhost:8787/alerts` | 800 × 500 |
| Viewer count | `http://localhost:8787/viewers` | 800 × 200 |
| Follower goals | `http://localhost:8787/followers` | 1000 × 300 |

The card turns green when OBS shows it. You never copy the link again: every change reaches OBS straight away. It works the same in Streamlabs, Meld, vMix, XSplit and TikTok LIVE Studio.

<div align="center"><img src="docs/guide/05-add-to-obs.png" alt="The Add to OBS page with a card for each overlay" width="820"></div>

#### Let gifts control OBS (optional)

1. In OBS open **Tools → WebSocket Server Settings**, tick **Enable WebSocket server** and click **Show Connect Info**.
2. In Mergio open **OBS actions**, switch on **Let alerts control OBS** and paste the password. The port is 4455 unless you changed it. For a two-PC setup, type the streaming PC's address under **Computer**.
3. Press **Add a rule**: pick when it runs (a gift size, an alert kind or a gift name, on one platform or all), then what happens (switch scene and back, show a source for a few seconds, or restart a media source). Press **Test** to try it.

### Step 7 · Read every chat while you're live

Open **Live chat** to read every chat in one list. Click a platform to see only that one, or switch between **Chat** and **Alerts**.

- **Pin** a message (the pin on each message) to keep it at the top of your chat overlay until you unpin it.
- **Hide** one message (the eye) or press **Select**, pick messages (Shift+click picks a range) and choose **Hide from overlay** or **Keep only these**.
- **Pause** holds new alerts until you resume, so none are lost. **Skip** ends the one on screen.

To keep all of this inside OBS, open **Add to OBS → OBS docks** and press **Install the docks in OBS**. If OBS is open, close it when Mergio asks: Mergio adds the docks the moment OBS closes (OBS saves its own settings when it closes, so they can't be added while it runs). You get three docks: **Mergio Chat** (`/dock/chat`), **Mergio Gifts** (`/dock/gifts`, with a ▶ to replay any alert) and **Mergio Viewers** (`/dock/viewers`). Mergio keeps any docks you added yourself. To add them by hand, use **Docks → Custom Browser Docks…** in OBS with those links.

<div align="center"><img src="docs/guide/06-live-chat.png" alt="The Live chat page with platform filters" width="820"></div>

#### Break screens (optional)

1. Open **Break screens**, switch them on and press **Copy link**. In OBS, add a **Browser** source with that link at **1920 × 1080**, in its own scene (or on top of your others).
2. Press **Starting soon**, **Be right back** or **Thanks for watching** and the screen fades in. Press **Start countdown** for a timer, and use **−1 min**, **+1 min** or **Stop** while it runs. **Off** fades it out.
3. Prefer one scene per screen? Copy the **Only …** links instead: each always shows the same screen, and the countdown still comes from the panel.

### Step 8 · Tell everyone you're live (optional)

Open **Go-live post**.

**Discord, by itself.** Discord only lets bots post for you, so you make your own bot once (free, about 3 minutes):

1. Open [discord.com/developers/applications](https://discord.com/developers/applications), press **New Application** and name it (viewers see this name).
2. Open **Bot**, press **Reset Token**, copy it and paste it into **Bot token**.
3. Press **Check**, then **Invite the bot to a server** and pick your server (once per server).
4. Add your channels by name, for example `Zenitron Gaming` / `live-alerts` / `@CUSTOMERS`. Emoji and separators in channel names don't matter, and roles are pinged by name. You can also use IDs (turn on Developer Mode, then right-click → **Copy Server ID** / **Copy Channel ID**), or paste a channel link (right-click the channel → **Copy Link**), which fills in the server too.

Turn on **Post to Discord when I go live**. When your stream starts, Mergio waits a moment (30 seconds by default, so your other streams are up too) and posts the title with the stream's own link (for YouTube, the `watch?v=` link of the stream itself, not your channel). A YouTube stream gets a card under it: who's live, the title, every live link, the stream's thumbnail and your channel names right under it. Other streams list your other channels under **Also live on**. It posts once per stream: restarting Mergio, another platform going live a minute later, or Mergio on your phone doesn't post again. **Send a test post** says [Test] and pings nobody, and **Post now** posts a stream that already started.

**Everywhere else, by hand.** **Share & status** makes a 9:16 picture (your stream's thumbnail, LIVE NOW, your name, the title and every channel you're live on) and a caption with every stream's link. Pick the background, headline and what shows. Then:

- **Add to status:** in the Mergio phone app (the round **Go live** button in the middle of the bottom bar, or the banner when you go live) it opens WhatsApp's status screen with the picture and caption ready. On the PC it opens Windows' share window, or saves the picture and copies the caption.
- **WhatsApp**, **Telegram**, **Facebook**, **X** and **Copy** share the caption with your links, and **Save picture** keeps the picture.

Write the Discord post and the caption your way with fill-ins like `{name}`, `{title}`, `{link}`, `{others}`, `{all}` and `{mention}` (the ping). A line with nothing to fill in is left out.

### Step 9 · Set your title, game and tags everywhere (optional)

Open **Stream info** and sign in to the platforms you want to change (reading chat never needs this):

- **Twitch:** press **Sign in**, then type the code Mergio shows on Twitch's page.
- **YouTube** and **Kick:** press **Sign in** and allow Mergio in your browser. You come back to Mergio on your own computer.
- **Facebook** uses the Page token from **Settings → Accounts** (it needs the `publish_video` permission to change a live video).

Fill in the title (use `{game}` to put the game in it), pick the game (Mergio finds the matching category on Twitch and Kick), add tags, a description and a thumbnail, then press **Apply now**. Each platform gets what it can take: Twitch tags lose their spaces, YouTube tags stay under 500 letters, and titles are cut to each platform's limit.

**YouTube** has its own settings: **Visibility** (public, unlisted, private; changes any time, even while live), **Stream latency** (normal, low, ultra-low; YouTube only changes it before the stream starts), category, where the game goes, DVR, embedding, auto-start/stop and made for kids. YouTube's API can't set the game card, so **Open YouTube Studio** opens your stream there with the game name copied.

Save the form as a **preset** per game or show, and turn on **Apply when I go live** to send it (or a preset) once per stream as each platform goes live. TikTok has no way for apps to change a LIVE's title: **Copy for TikTok** copies it for TikTok LIVE Studio.

🎉 **You're all set.** Turn on **Settings → Start Mergio with Windows** so it's always ready.

## Mergio on your phone (Android)

Mergio for Android shows every live chat on your phone. It connects to YouTube, Twitch, TikTok and Facebook **by itself**, with the same connections as the desktop app, so it works without your PC and without anything in between.

1. On your phone, open the [latest release](https://github.com/ruchira-edirisinghe/mergio/releases/latest) and download `Mergio-android-arm64.apk` (older phones: `Mergio-android-armv7.apk`).
2. Open the file. Android asks to allow installs from your browser the first time: allow it, then press **Install**.
3. Open Mergio, go to **Chats** and paste your channel links (the same ones as on the desktop app).

What it has:

- **Chat**: every chat in one list, with profile pictures, badges, emotes and gifts. Tap a platform to hide it. Tap a message to **copy** it, **hide** it or **mute** that person.
- **Alerts**: gifts, subs, Super Chats, follows and raids with totals and your top supporters. **Viewers**: your live viewer count per platform, the peak and the last hour.
- **Go live**: the round button in the middle of the bottom bar (it turns red while you're on air). Your **Discord post** with a preview of the card, **Post now**, a test post, an on/off switch for posting by itself, and your channels and bot. Below it, your **status picture**.
- **Settings** (the gear at the top): show or hide joins and TikTok likes, hide `!commands`, highlight your name, muted people and blocked words, text size, and the TikTok sign key and Facebook Page token.
- **Phone extras**: keep the screen on, **read aloud** (alerts only, or every message) with the phone's own voice, and a sound or a buzz for alerts.
- **Add to status**: when you go live, Mergio offers your status picture (your stream's thumbnail, title and every channel you're live on). One tap opens WhatsApp's status screen with the picture and a caption with all your links. It can also go to WhatsApp chats, Telegram or any other app, or be saved in Pictures. It's on the **Go live** screen any time, where you can change the background, headline and caption.

Mergio keeps the chats connected while it's in the background (you see a "connected to your chats" notification; **Stop** there closes it). Its settings are separate from the desktop app's. Kick doesn't work on the phone yet: Kick blocks apps that aren't a browser (the desktop app gets around this with `curl`). The app is only on GitHub, not in the Play Store, and updates the same way: when a new version is out, Mergio shows a **Download** button.

## Good to know

<details><summary><b>Use Mergio in its own window</b></summary>

In Chrome, Edge or Brave, click **Install app** at the top of the control panel. Mergio then opens in its own window with its own taskbar icon.
</details>

<details><summary><b>A different look for one scene</b></summary>

Add settings to an overlay link to change them for that browser source only:

```
http://localhost:8787/overlay?theme=neon&fontSize=28&align=right
http://localhost:8787/alerts?style=levelup&size=1.3&position=top
http://localhost:8787/viewers?style=broadcast&layout=line
http://localhost:8787/followers?style=bars&layout=column
http://localhost:8787/overlay?slot=2
```

`?slot=1`, `2` or `3` uses one of your saved looks for that browser source.
</details>

<details><summary><b>Update or uninstall</b></summary>

Mergio checks for a new version each time it opens and shows what's new. On Windows, **Download and install** updates it in one click. On other systems, **Get the new version** opens the download page. Your chats and settings are always kept.

To uninstall on Windows, use *Settings → Apps → Mergio → Uninstall* (the portable version is just a folder). On macOS, drag Mergio to the Bin. On Linux, run `sudo apt remove mergio` or `./uninstall.sh`. To keep your look, use **Settings → Back up your style** first.
</details>

<details><summary><b>Platform notes</b></summary>

- **YouTube** uses the same public feed as YouTube's pop-out chat, so there's no key and no quota. A free YouTube Data API key (Settings → Accounts & keys) makes follower lookups steadier.
- **Twitch** connects anonymously, like a logged-out viewer.
- **Kick** reads the public chat as a guest.
- **TikTok** uses the open-source [TikTok-Live-Connector](https://github.com/zerodytrash/TikTok-Live-Connector) and connects while you're LIVE. If you see a rate-limit message, add a free [Euler Stream](https://www.eulerstream.com) key in Settings → Accounts & keys.
- **Facebook** needs a free Page token. [Make one in 5 minutes](docs/facebook.md), or click **Show me how** in Settings → Accounts & keys.
</details>

## Troubleshooting

<details><summary><b>The overlay is empty in OBS</b></summary>

Check that `http://localhost:8787` opens the control panel and that the OBS link matches the one on **Add to OBS**. Press **Send test**: if test messages show, chat will appear when people type. You can also right-click the source and choose **Refresh**.
</details>

<details><summary><b>A chat says "Waiting"</b></summary>

That platform isn't live yet. Mergio keeps checking and connects by itself.
</details>

<details><summary><b>TikTok or Facebook shows an error</b></summary>

TikTok: make sure you're LIVE and the username is right. Facebook: the token has run out; make a new one with **Show me how** (steps 3 to 7 of the [Facebook guide](docs/facebook.md)).
</details>

<details><summary><b>Nothing happens when I open Mergio, or port 8787 is taken</b></summary>

Mergio has no window of its own: it opens the control panel in your browser. Open `http://localhost:8787` yourself. If another app uses the port, change it in **Settings → Mergio app** and update the links in OBS.
</details>

<details><summary><b>Where are the logs?</b></summary>

`mergio.log` sits next to your settings. **Settings → Back up your style** shows the folder and has an **Open folder** button.
</details>

Still stuck? [Open an issue](https://github.com/ruchira-edirisinghe/mergio/issues/new/choose).

## Privacy & security

- Mergio listens on **127.0.0.1 only**, so nothing on your network can reach it, and websites in your browser can't use it.
- No telemetry and no analytics. The only request it makes on its own is the update check to GitHub (plus your Discord go-live post, if you turn it on). The new-account chat filter, when you turn it on, asks [ivr.fi](https://api.ivr.fi) how old a Twitch chatter's account is. Follower goals look counts up only while they're on screen (TikTok and Facebook in a hidden browser that can only open their pages).
- No telemetry and no analytics. The only request it makes on its own is the update check to GitHub (plus your Discord go-live post, if you turn it on). Translate, when you use it, sends the message text to Google Translate (and Singlish to Google Input Tools). Follower goals look counts up only while they're on screen (TikTok and Facebook in a hidden browser that can only open their pages).
- Keys and tokens (your Discord bot's too) stay in your local settings file. They never reach the overlays or style files and are kept out of the log.
- Updates only install when their checksum matches the one GitHub publishes. Mergio only **reads** chat: it never posts in a chat. Signing in on **Stream info** is optional and only lets Mergio change your title, game, tags and stream settings; the sign-ins are saved in `accounts.json` in your data folder, refreshed there and never shown to the overlays. **Sign out** cancels them on the platform too. The go-live post is sent by your own Discord bot, only to the channels you name.

Found a security problem? See [SECURITY.md](SECURITY.md).

## Build it yourself

Needs [Node.js](https://nodejs.org) 20 or newer.

```bash
git clone https://github.com/ruchira-edirisinghe/mergio.git
cd mergio
npm install
npm start            # or: npm run dev (restarts when you edit files)
npm run build        # one executable in dist/
npm run package      # installers for this system in dist/release
npm run android      # the Android app in dist/release (needs JDK 17, the Android SDK, NDK 27.3 and CMake 3.22.1)
```

How it works, the message format, the local API and how to add a platform are in [docs/DEVELOPERS.md](docs/DEVELOPERS.md). Bug reports, ideas and pull requests are welcome; please open an issue first for bigger changes.

## Credits

Mergio was created by **[Ruchira Edirisinghe](https://ruchiraedirisinghe.vercel.app)**. Contributions from other people were added later.

Thanks to [TikTok-Live-Connector](https://github.com/zerodytrash/TikTok-Live-Connector) and [Euler Stream](https://www.eulerstream.com), [ws](https://github.com/websockets/ws), [Simple Icons](https://simpleicons.org), [7TV](https://7tv.app), [BetterTTV](https://betterttv.com), [FrankerFaceZ](https://www.frankerfacez.com), [pronouns.alejo.io](https://pronouns.alejo.io), [ivr.fi](https://api.ivr.fi) and [DecAPI](https://decapi.me). Mergio isn't affiliated with YouTube, Twitch, Kick, TikTok or Meta.

## License

[MIT License, with credit to the creator](LICENSE) © Ruchira Edirisinghe. You can use, modify and share Mergio, including commercially. The one extra condition: any copy, fork or project based on Mergio must clearly credit **Ruchira Edirisinghe** as the creator of Mergio, in its README and in its about or credits screen if it has one.
