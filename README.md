# Výdajový kalendář

Statický kalendář pravidelných plateb a kalkulačka zůstatku do výplaty. Ukazuje výdaje za příštích 30 dní nebo do výplaty, průběžný zůstatek po platbách a částku na běžné výdaje celkem i na den.

## Spuštění

1. Na GitHubu zvol **Code → Download ZIP** a archiv rozbal. Pokud už máš složku projektu, použij ji přímo.
2. Otevři `index.html` v prohlížeči.
3. V **Nastavení plateb** přidej první platbu nebo zvol **Načíst JSON**. K vyzkoušení použij [fiktivní ukázku](example.config.json).

Stačí prohlížeč. Web funguje bez instalace a bez připojení k internetu.

## Vlastní platby

- **Ručně** přidej měsíční nebo roční platby v Kč. Volitelně nastav obvyklý den výplaty. V kalkulačce můžeš pro daný měsíc zadat jiné datum.
- **Z bankovního výpisu** zkopíruj [prompt](prompt.txt) do agenta nebo LLM a přilož výpis. Před odesláním si přečti [Soukromí dat a trénování AI](#soukromí-dat-a-trénování-ai). Výsledný JSON načti v **Nastavení plateb** a projdi vypnuté kandidáty.
- **Pro přenos na jiné zařízení** použij **Stáhnout JSON**. Aplikace změny průběžně ukládá v aktuálním prohlížeči. JSON obsahuje pravidelné platby, obvyklý výplatní den a přepínač investic. Aktuální zůstatek, jednorázový převod a vynechání konkrétních termínů do JSONu nevstupují.

Do kalkulačky zadej disponibilní zůstatek z banky. Platbu, která už je v něm zohledněná, můžeš u konkrétního termínu vynechat. Výhled do výplaty končí dnem před výplatou.

## Soukromí dat a trénování AI

**Kalendář a import JSONu běží lokálně v prohlížeči.** Pokud dáš výpis cloudovému agentovi nebo LLM, předáváš ho provozovateli této služby. Před nahráním celého výpisu si u svého tarifu a účtu ověř, zda poskytovatel používá konverzace a přílohy k trénování, jak dlouho je uchovává, kdo k nim může mít přístup a jak je můžeš smazat. Použití pro trénování a dobu uchování ověř zvlášť.

**Můžeš poslat jen upravenou kopii výpisu.** Pro hledání opakovaných plateb obvykle stačí datum, částka, měna a rozpoznatelný obchodník nebo účel platby. Odstraň čísla účtů, jména soukromých osob, zůstatky a interní reference. Pokud chceš skrýt obchodníky, nahraď každého stejným označením napříč celým výpisem, třeba `Obchodník A`. I upravené údaje mohou prozradit něco o tvých výdajích.

Úprava výpisu zabere čas a může snížit přesnost rozpoznání. Když zmizí přesná data, částky nebo vodítka v popisech, agent může pravidelnou platbu přehlédnout nebo sloučit různé platby do jedné. Pokud výpis nechceš předávat cloudové službě, můžeš využít ruční zadání nebo agenta, který výpis zpracuje lokálně.

## Formát pro agenty

Pravidla detekce a formát JSON v1 jsou v [promptu](prompt.txt). [Ukázkový JSON](example.config.json) jde načíst přímo. Částky se ukládají jako celá čísla v haléřích. Výpis a osobní konfigurace patří mimo repozitář.

## Úpravy webu

`index.html` je vstupní stránka, `style.css` vzhled a `app.js` výpočty, formuláře a validace JSON. Pro základní kontrolu syntaxe použij `node --check app.js`. Změny ověř v prohlížeči otevřením `index.html` a načtením fiktivní konfigurace.
