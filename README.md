<div align="center">
    <p>
        <strong>tiktok-exporter</strong>
        <br/>
        preserve your curation history before it vanishes
    </p>
    <p>
        <a href="#installation">
            ⚡ install script
        </a>
        <span> · </span>
        <a href="https://github.com/gabireze/tiktok-all-liked-videos-remover">
            🏗️ original logic
        </a>
    </p>
    <br/>
</div>

**tiktok-exporter** is a minimal userscript that lets you own your data. it captures metadata from your likes, favorites, and reposts so your curation remains searchable even when videos disappear or you decide to remove them.

### motivation
**information preservation is the primary goal.** on a platform as volatile as tiktok, your history is fragile. this tool exists to:
- 🔗 **prevent link rot** — maintain a permanent record of video IDs and creators.
- 🏛️ **data sovereignty** — move your "likes" out from behind tiktok's proprietary wall.
- 📂 **reference management** — if a video is deleted, you still have its description, author, and original timestamp.

### features
- 🚀 **one-click** — adds a clean, draggable export panel to the tiktok web interface.
- 📊 **rich metadata** — captures IDs, authors, descriptions, URLs, and engagement stats.
- 🔁 **multiple lists** — supports liked, favorited (collected), and reposted videos.
- 📤 **flexible export** — save your archive as **JSON** or **CSV**.
- 🛡️ **smart fetching** — handles pagination and rate-limiting automatically.

### installation

1. install a userscript manager like [**tampermonkey**](https://www.tampermonkey.net/) or [**violentmonkey**](https://violentmonkey.github.io/).
2. [**click here to install tiktok-video-exporter**](https://github.com/gergogyulai/tiktok-exporter/raw/main/tiktok-exporter.user.js)
3. confirm the installation in the tab that opens.
4. refresh tiktok.com and look for the **⬇ export videos** button in the bottom-right.

### quick start
1. **open** — click the launcher button on any tiktok page.
2. **select** — choose the list type (e.g., Liked) and format.
3. **run** — click **start** and wait for the collector to finish.
4. **save** — click **download** to save your archive locally.

### ethics
this tool is for **metadata archiving only**. it does not download video files. it runs entirely in your browser, respects your session, and never shares your data with third parties. **you own your curation.**

### license
this project is based on the logic from `tiktok-all-liked-videos-remover` by **gabireze**.  
released under the [MIT license](LICENSE).
