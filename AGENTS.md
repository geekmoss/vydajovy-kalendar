# Výdajový kalendář

## Spuštění a ověření

- Projekt je statický a bez závislostí. Vstupní stránku `index.html` lze otevřít přímo v prohlížeči.
- Při změnách JavaScriptu spusť `node --check app.js` a ověř dotčený postup v prohlížeči. K ověření importu použij `example.config.json`.
- Při změně formátu konfigurace aktualizuj společně validaci v `app.js`, formát a ukázku v `prompt.txt` a `example.config.json`.

## Příprava konfigurace z výpisu

- Použij pravidla v `prompt.txt`. Formát data, měny, částky a odchozích plateb odvoď z konkrétního vstupu.
- Výsledný `vydajovy-kalendar.json` předej uživateli jako soubor určený k importu na webu. Při práci uvnitř repozitáře ho ulož do ignorovaného adresáře `local/`.
- Do verzovaných souborů patří jen fiktivní data. Bankovní výpisy, osobní konfigurace a skutečné transakce drž mimo Git.
