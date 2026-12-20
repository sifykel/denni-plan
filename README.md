# OLYL · One Life Your Life

Osobní webová aplikace na plochu iPhonu: ranní trénink vlastní vahou s animacemi cviků, dechové cvičení, denní návyky a plán dne. Funguje offline.

## Zabezpečení a přenos

Při aktualizaci otevři původní ikonu na ploše. První spuštění nabídne nastavení hesla s alespoň 12 znaky. Ulož ho do správce hesel. Aplikace se pokusí načíst rozvrh z původní offline kopie na tomto zařízení. Pokud ji nemá, použije obecnou šablonu. Starší historii, odškrtnutí, nastavení i hlasitosti převede při vytvoření hesla. Po ověření zápisu odstraní původní záznamy.

Přístupový klíč vyžaduje podporu rozšíření WebAuthn PRF. Potvrzení řídí systém. Když není dostupné, použij heslo. Při přepnutí na pozadí se dočasně skryje obsah.

**Automatické odemykání** zapneš při ručním odemčení heslem nebo přes Face ID zaškrtnutím **Důvěřovat tomuto zařízení**. Platí jen pro tuto instalaci. Při příštím spuštění se OLYL otevře i po úplném ukončení. Bez zaškrtnutí zůstane ruční odemykání. Volba **Přehled → Nastavení → Soukromí → Zamknout OLYL** okamžitě vypne automatické odemykání.

Tuto volbu používej jen na vlastním zařízení. Každý, kdo má přístup k odemčenému zařízení, může otevřít i OLYL. Klíč může použít také kód se stejným webovým původem. Pokud prohlížeč místní klíč ztratí, odemkni data znovu ručně. Po smazání všech dat aplikace potřebuješ k obnově také zálohu.

V **Přehled → Nastavení → Šifrovaná záloha** ulož soubor na bezpečné místo. Na dalším zařízení nejdřív vytvoř místní zámek a potom vyber **Obnovit ze zálohy**. Zadej heslo, které platilo při exportu. Záloha nepřenáší přístupový klíč ani automatické odemykání. Staré zálohy ve formátu JSON verze 1 jsou čitelné bez hesla. Po obnově je nahraď novou šifrovanou zálohou.

Na veřejný web patří aplikace s obecnou šablonou, obrázky a zvuky. Úložiště v zařízení ani zálohy se do něj neodesílají. Pozor na samostatný export do Kalendáře. Vznikne čitelný soubor s vybranými časy a názvy. Změny v OLYL se do již importovaného kalendáře nepromítnou.

## Poslech

Na obrazovce Dnes spustíš nahrávku tlačítkem se zvukovou vlnou. Před polednem se spustí čtyřminutový projev, později krátké připomenutí. V Tréninku vybereš celý projev tlačítkem Motivace. V přehrávači lze přepnout nahrávku, posouvat se po vlně nebo po deseti sekundách a přejít do tréninku. Poslech je volitelný a nepočítá se jako splněný návyk.

## Instalace na iPhone
1. V Safari otevři adresu aplikace na GitHub Pages.
2. Sdílet → **Přidat na plochu** → **Otevřít jako webovou aplikaci** → Přidat.
3. Spouštěj ikonou z plochy – běží přes celou obrazovku.

Pokud na ploše zůstala stará ikona, v původní aplikaci nejdřív zvol **Přehled → Nastavení → Šifrovaná záloha** a ulož soubor do Souborů. Pak přidej OLYL ze Safari znovu. Logo v náhledu by mělo odpovídat obalu v přehrávači motivace. Jestli v nové instalaci chybí historie, v Nastavení vyber **Obnovit ze zálohy**. Původní aplikaci si nech do ověření dat.

## Vývoj
- Spuštění: `python3 -m http.server 8000 --bind 127.0.0.1` a otevřít http://localhost:8000
- Bez build kroku, Preact + htm v `vendor/`.
- Pro kontrolu vydání z tohoto klonu slouží `scripts/hooks/pre-push`. Na novém klonu bez vlastních hooků ho zapni přes `git config --local core.hooksPath scripts/hooks`. Při odesílání na main kontroluje soubory, síťové operace, přehrávání, šifrování a odemykání. Úpravy z jiných klonů nebo webu GitHubu touto místní kontrolou neprojdou.
- Podrobnosti pro Claude Code: `CLAUDE.md`.

## Zvukové podklady

[Původ nahrávek a licence](ZVUKY.md)
