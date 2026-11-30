import { mkdir, readFile, writeFile } from "node:fs/promises";

const [template, css, js, prompt] = await Promise.all(
  ["index.html", "style.css", "app.js", "prompt.txt"].map(file =>
    readFile(new URL(file, import.meta.url), "utf8")
  )
);

if (/<\/style/i.test(css) || /<\/script/i.test(js)) {
  throw new Error("Zdrojový soubor obsahuje ukončovací HTML značku.");
}

function replaceOnce(html, marker, content) {
  const start = html.indexOf(marker);
  if (start === -1 || html.indexOf(marker, start + marker.length) !== -1) {
    throw new Error("V index.html očekávám právě jeden výskyt " + marker);
  }
  return html.replace(marker, () => content);
}

const promptUrl = "data:text/plain;charset=utf-8;base64," + Buffer.from(prompt, "utf8").toString("base64");
let html = replaceOnce(template, '<link rel="stylesheet" href="style.css">', "<style>\n" + css + "</style>");
html = replaceOnce(html, '  <script src="app.js" defer></script>\n', "");
html = replaceOnce(html, 'href="prompt.txt" download', 'href="' + promptUrl + '" download="prompt.txt"');
html = replaceOnce(html, "</body>", "<script>\n" + js + "</script>\n</body>");

await mkdir(new URL("dist/", import.meta.url), { recursive: true });
await writeFile(new URL("dist/vydajovy-kalendar.html", import.meta.url), html, "utf8");
console.log("dist/vydajovy-kalendar.html");
