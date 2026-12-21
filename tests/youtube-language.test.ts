import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("la sección de vídeos conserva el diseño original y lee los últimos 15 vídeos en caché", () => {
  const section = read("src/components/YoutubeSection.astro");
  assert.match(section, /youtube\.com\/@MadridFemXtra\/videos/);
  assert.match(section, /parseInitialData/);
  assert.match(section, /lockupViewModel/);
  assert.match(section, /class="main-video[ "]/);
  assert.match(section, /class="video-card-small[^"]*"/);
  assert.match(section, /id="scrollLeft"/);
  assert.match(section, /id="scrollRight"/);
  assert.match(section, /feeds\/videos\.xml\?playlist_id=/);
  assert.match(section, /playlist\?list=/);
  assert.match(section, /await cached\("youtube:home:videos/);
  assert.doesNotMatch(section, /Cargando vídeos/);
});

test("la web solo existe en español: sin selector de idioma ni rutas inglesas", () => {
  const header = read("src/components/Header.astro");
  assert.doesNotMatch(header, /language-toggle|languageHref/);
  assert.match(read("src/middleware.ts"), /routePath\.startsWith\("\/en\/"\)/);
});
