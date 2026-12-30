// Same public footer and launch destinations as Frankie One. The snapshot works offline.
const hub = "https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main";
const launches = new Map([
  ["cards", "https://cards.songhai.site"],
  ["dictionary", "https://dictionary.songhai.site"],
  ["poker", "https://poker.songhai.site"],
  ["tarot-api", "https://tarot.songhai.site"],
  ["owspace-api", "https://owspace-api.songhai.site"],
  ["goal", "https://frankie-goal.vercel.app"],
  ["brain", "https://brain-training-game.vercel.app"],
  ["mbti", "https://frankie-mbti.vercel.app"],
  ["onitama", "https://onitama-game.vercel.app"],
  ["stocks", "https://frank-stocks.vercel.app"],
  ["generative-art", "https://p5-generative-art-archive.vercel.app"],
]);
const snapshot = [
  ["dictionary", "frankie-dictionary", "Blue Dictionary", "Blue Dictionary"],
  ["mbti", "frankie-mbti", "Frankie MBTI", "Frankie MBTI"],
  ["cards", "frankie-cards", "Frankie Cards", "Frankie Cards"],
  ["onitama", "frankie-onitama", "Frankie Onitama", "Frankie Onitama"],
  ["owspace-api", "frankie-owspace-api-badge", "OWSPACE Archive", "OWSPACE Archive · API"],
  ["poker", "frankie-poker", "Frankie Poker", "Frankie Poker"],
  ["werewolf", "frankie-werewolf", "Werewolf Local", "Werewolf Local"],
  ["guitar", "frankie-guitar", "Frankie Guitar", "Frankie Guitar"],
  ["generative-art", "frankie-generative-art", "Frankie Generative Art Gallery", "Frankie Generative Art Gallery"],
  ["brain", "frankie-brain", "Frankie Brain", "Frankie Brain"],
  ["stocks", "frankie-stocks", "Frankie Stocks", "Frankie Stocks"],
  ["tarot-api", "frankie-tarot-api", "Frankie Tarot API", "Frankie Tarot · API"],
  ["goal", "frankie-goal", "Frankie Goal", "Frankie Goal"],
];

function parseFooter(html) {
  const apps = new Map();
  for (const link of html.matchAll(/<a href="https:\/\/github\.com\/SonghaiFan\/frankie-([a-z0-9-]+)">([\s\S]*?)<\/a>/gi)) {
    const slug = link[1];
    const image = link[2].match(/<img src="[^"]+\/series\/([a-z0-9-]+)\.png"[^>]*alt="([^"]+)"[^>]*title="([^"]+)"/i);
    if (image && slug !== "list") apps.set(slug, [slug, ...image.slice(1)]);
  }
  return [...apps.values()];
}

function tile([slug, icon, name, title]) {
  const link = document.createElement("a");
  link.href = launches.get(slug) ?? "https://github.com/SonghaiFan/frankie-" + slug;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.title = title;
  const img = new Image(30, 30);
  img.alt = "";
  img.referrerPolicy = "no-referrer";
  img.onerror = () => img.remove();
  img.src = hub + "/assets/series/" + icon + ".png";
  link.append(img, name);
  return link;
}

let series;
class FrankieSeries extends HTMLElement {
  async connectedCallback() {
    this.replaceChildren(...snapshot.map(tile));
    series ??= fetch(hub + "/assets/footers/frankie.html", {
      credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(8000),
    }).then(async response => response.ok ? parseFooter(await response.text()) : []).catch(() => []);
    const apps = await series;
    if (this.isConnected && apps.length && JSON.stringify(apps) !== JSON.stringify(snapshot)) {
      this.replaceChildren(...apps.map(tile));
    }
  }
}
customElements.define("frankie-series", FrankieSeries);
