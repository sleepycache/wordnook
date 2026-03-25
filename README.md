# Cozy Wordle

A daily word puzzle game with a cozy pixel art twist — earn wearables and furniture by guessing words, dress your avatar, and decorate your room.

---

## How to run

The game uses ES modules and `fetch()`, so it **must be served over HTTP** — not opened directly as a file.

**Option A — VS Code Live Server**
Install the "Live Server" extension, right-click `index.html` → "Open with Live Server".

**Option B — Python**
```
cd "cozy-wordle"
python -m http.server 8080
```
Then open `http://localhost:8080` in your browser.

---

## First-time setup: generate placeholder art

Before the game can display anything, it needs PNG files in the `assets/` folders.

1. Serve the project over HTTP (see above)
2. Navigate to `http://localhost:8080/generate-placeholders.html`
3. Click **Generate All Placeholder PNGs** — your browser will download each file
4. Move the downloaded files into their correct `assets/` subfolders (the generator tells you which goes where)
5. Reload `index.html` to play

When you draw real artwork, just replace the placeholder PNG with your file using the **same filename**. No code changes needed.

---

## How to add new items

### New wearable (clothing / accessory)

1. Draw your sprite as a **PNG with transparent background**
2. It must be the **same pixel dimensions** as `assets/avatar/base/body.png` (e.g. 64×64)
3. Draw it aligned to where it sits on the body — the game just stacks layers on the same canvas
4. Name the file: `<slot>_<name>.png`
   - Valid slots: `hat`, `top`, `bottom`, `shoes`, `accessory`
   - Example: `hat_floppyberet.png`
5. Drop it into `assets/avatar/wearables/`
6. Add an entry to `data/wearables.json`:

```json
{
  "id": "hat_floppyberet",
  "name": "Floppy Beret",
  "category": "wearable",
  "slot": "hat",
  "rarity": "uncommon",
  "sprite": "hat_floppyberet.png",
  "description": "Very artistic."
}
```

Valid rarities: `common` (60%), `uncommon` (28%), `rare` (10%), `legendary` (2%)

7. Save — the item is now in the loot pool immediately.

---

### New furniture

1. Draw your sprite as a **PNG with transparent background**, any size
2. Note the exact pixel **width** and **height** of your sprite
3. Name the file: `<type>_<name>.png` — example: `bookshelf_short.png`
4. Drop it into `assets/room/furniture/`
5. Add an entry to `data/furniture.json`:

```json
{
  "id": "bookshelf_short",
  "name": "Short Bookshelf",
  "category": "furniture",
  "rarity": "common",
  "sprite": "bookshelf_short.png",
  "width": 48,
  "height": 48,
  "description": "For your favourite books."
}
```

6. Save — done!

---

### Rules for item files

| Rule | Why |
|------|-----|
| `id` must match `sprite` filename without `.png` | The game uses `id` as its primary key and constructs the asset path from `sprite` |
| No spaces in filenames | Use underscores |
| Rarity must be spelled exactly | A typo means the item never appears |
| Wearable sprites must match `body.png` dimensions | They're drawn on the same canvas — size mismatch = misalignment |
| `width`/`height` in furniture JSON must match actual PNG pixel size | Used for click/drag hit-testing |

---

## How the daily word works

- Every calendar day maps to one word from `data/words.json` — the same word for everyone on that date
- You get 6 guesses; on success, a gift box appears with a random item
- The word resets automatically at midnight (UTC)
- Your inventory, room, and stats are never lost on reset

To add more words: just append 5-letter lowercase strings to `data/words.json`.

---

## Project structure

```
cozy-wordle/
├── index.html                  Game entry point
├── style.css                   All styles
├── generate-placeholders.html  Tool to generate placeholder art
│
├── js/
│   ├── main.js                 Bootstrap, tab routing, all UI
│   ├── storage.js              localStorage (single source of truth)
│   ├── utils.js                Date helpers, weighted random
│   ├── wordle.js               Daily word, guess validation
│   ├── reward.js               Loot roll, gift box
│   ├── avatar.js               Canvas avatar rendering
│   ├── room.js                 Canvas room + furniture placement
│   └── inventory.js            Equip/place/remove bridge
│
├── data/
│   ├── words.json              Word list
│   ├── wearables.json          Wearable item definitions
│   ├── furniture.json          Furniture item definitions
│   └── loot-tables.json        Rarity weights
│
└── assets/
    ├── avatar/base/            body.png (canonical sprite size)
    ├── avatar/wearables/       drop your wearable PNGs here
    ├── avatar/expressions/     neutral.png, happy.png
    ├── room/backgrounds/       cozy-room.png
    ├── room/furniture/         drop your furniture PNGs here
    └── ui/                     gift-box-closed.png, gift-box-open.png
```

---

## Deploying online

The entire `cozy-wordle/` folder is a static site — no build step needed.

- **GitHub Pages**: push the folder, enable Pages on the repo
- **Netlify / Vercel**: drag-and-drop the folder onto their dashboard
- No server, no database — everything lives in the player's browser localStorage
