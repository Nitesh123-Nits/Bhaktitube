# भक्ति ट्यूब · Bhakti Tube


## 📲 Apps: Android, Windows, macOS, Linux
**[Download from Releases → Latest](https://github.com/Nitesh123-Nits/Bhaktitube/releases/latest)**: `.apk` for Android phones, `-Setup.exe` / `-Portable.exe` for Windows, `.dmg` for Mac (M1–M4 and Intel), `.AppImage` / `.deb` for Linux. Install steps: [apps/README.md](apps/README.md).

A simple, safe **bhakti video PWA for elders**: satsang, pravachan, katha, bhajan, aarti, Ramayan and lok-bhakti. Everything is in one place with big text and big buttons, and only trusted bhakti channels are shown.

## Home: one feed, like YouTube
No categories to choose. Home is a single vertical feed that mixes everything (सत्संग, प्रवचन, कथा, भजन, राधे कृष्ण, राम · हनुमान, शिव, माता रानी, आरती · चालीसा, छठ / लोक भक्ति) — only satsang, katha and bhakti songs and keeps loading as you scroll down. **Reels** are in their own tab.

## Trusted channels
Premanand Ji Maharaj, Aniruddhacharya Ji (+ Shorts, Gauri Gopal Ashram), Jaya Kishori Ji, Devkinandan Thakur Ji, Indresh Upadhyay Ji (BhaktiPath), Pt. Pradeep Mishra Ji, Morari Bapu, T-Series Bhakti Sagar, Tilak (aarti/mantra), Satsang TV, Anup Jalota and Sharda Sinha, plus hand-picked bhajan, Hanuman Chalisa and Ramayan playlists. Family members can add more channels in Settings.

## Why it's safe and simple
- **No search, no links out.** The YouTube logo, title and "more videos" suggestions can't be tapped. Pause and end show the app's own screens.
- **Blocklist** on every title: controversy, विवाद, exposed, politics, news, debate, "vs", reaction, DJ remix, vulgar or "hot" content, comedy and horror.
- **Unlimited** sections and Reels in free mode (no setup). An optional YouTube API key makes loading faster and more complete.
- **Autoplay on** by default, so bhajans and satsang keep playing one after another.
- **Only two tabs: होम and रील्स.** No favourites or settings for the user. The family settings page is still reachable for you at `…/Bhaktitube/#parent`.
- Big Hindi labels, 19 px+ text, single-column cards on phones, large controls.

## Deploy (GitHub Pages)
```bash
git init && git add . && git commit -m "Bhakti Tube PWA"
git branch -M main
git remote add origin https://github.com/Nitesh123-Nits/Bhaktitube.git
git push -u origin main
```
GitHub → **Settings → Pages → Deploy from a branch → main / root**. Once Pages finishes building, open the site on the parents' phone, then browser menu → **Add to Home screen**.

Data and offline caches use a `bt.` / `bt-` prefix, so this app never clashes with Kidstube on the same github.io address.

## Files
`index.html` layout · `styles.css` design · `videos.js` starting list · `feeds.js` trusted channels, sections, blocklist and unlimited feeds · `app.js` player, reels and settings · `config.js` optional API key · `sw.js` offline cache · `manifest.webmanifest` · `icons/`
