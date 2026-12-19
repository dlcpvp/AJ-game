import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (name) => readFile(path.join(root, name), "utf8");
const inline = async (name, mime) =>
  `data:${mime};base64,${(await readFile(path.join(root, name))).toString("base64")}`;
const imageFiles = {
  player: "player.png",
  crawler: "mob1.png",
  brute: "mob2.1.png",
  weaver: "mob2.2.png",
  boss: "boss.png",
  original: "backgroundPic.jpg",
};
const images = Object.fromEntries(
  await Promise.all(
    Object.entries(imageFiles).map(async ([key, file]) => [
      key,
      await inline(
        `image/${file}`,
        file.endsWith("jpg") ? "image/jpeg" : "image/png",
      ),
    ]),
  ),
);
const assets = { images, music: await inline("sound/bgm.mp3", "audio/mpeg") };
const css = (await read("web/style.css")).replaceAll(
  "@@FONT@@",
  await inline("web/barlow-condensed-latin-600-normal.woff2", "font/woff2"),
);
const readJS = (await read("web/game.js")).replaceAll("</script", "<\\/script");
const html = (await read("web/index.html"))
  .replace("@@CSS@@", () => css)
  .replace("@@JS@@", () => readJS)
  .replaceAll("@@PLAYER@@", images.player)
  .replace("@@ASSETS@@", () => JSON.stringify(assets));
// Source code is inlined deliberately: index.html also works directly via file://.
await writeFile(path.join(root, "index.html"), html);
console.log(
  `Built index.html: ${(Buffer.byteLength(html) / 1024 / 1024).toFixed(2)} MB · standalone, offline-ready`,
);
