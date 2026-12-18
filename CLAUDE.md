# Denní plán – kontext projektu pro Claude Code

Osobní PWA (webová aplikace na plochu iPhonu) pro Patrika: ranní trénink vlastní vahou, dechové cvičení, denní návyky a plán dne. Rozhraní je česky.

## Jak aplikace funguje
- Bez build kroku: `index.html` načte `app.js` jako ES modul. UI je Preact + htm z `vendor/htm-preact.js` (lokální kopie, žádné CDN – kvůli offline režimu).
- `app.js` obsahuje stav, časovače, statistiky a sestavení dat. V `views.js` jsou obrazovky Svítání a přehrávač. Kalendář, detail dne a nastavení zůstávají v `app.js`. `style.css` řídí rozložení včetně bezpečných okrajů iPhonu.
- `data.js`: rozvrh dne – návyky (`HABITS.prace` / `HABITS.vikend`, stejná ID), časová osa, doplňky, jídlo. Víkend = sobota a neděle. **Po změně časů spusť `node scripts/make-ics.mjs`** – přegeneruje `pripominky.ics` (připomínky do Kalendáře, odkaz v Přehled → Nastavení → Připomínky).
- Dnes zvýrazňuje aktuální krok a ukazuje další tři. Celý den rozbalí původní časovou osu, všech 11 návyků i týdenní řádek. Do poledne ukazuje východ slunce pět konkrétních návyků (`voda`, `trenink`, `dech1`, `napoj`, `klid`), od poledne celý den. Série se počítá samostatně podle `GOAL`. Trénink má tři úrovně, Dech tři rytmy a Přehled statistiky, grafy a kalendář. V Přehledu je pod ozubeným kolem nastavení, kde lze zadat oslovení, spravovat zvuk, vibrace, zálohy i rozvrhy.
- Časová osa Dnes (`tl` v `renderVals()`): hotové návyky před „teď“ se sbalí do řádku „N hotových“ (`showPast`), mezery ≥ 3 h jako přerušovaná čára s délkou, meruňková čára „teď“, další návyk (`pick`) je zvýrazněná karta s akcí – trénink spustí přehrávač, dech otevře Dech se správným vzorem, jinak odškrtne. Tučný čas a meruňkový kroužek = zmeškané (30 min po čase), nápověda jen u prvního zmeškaného.
- Používej systémové písmo a tabulkové číslice u časů.
- Série: den se počítá od 3/4 splněných návyků (`GOAL`). Čisté ráno = dokončený trénink se všemi sériemi dřepů a kliků na cíli úrovně; po 2 čistých ránech v řadě (různé dny) appka nabídne další úroveň (`stats()`, odložení `snooze` v `dp-settings`).
- Přehrávač tréninku je vysouvací panel (sheet) – zavírá se stažením dolů nebo šipkou. Pohyb řídí pružina `spring()` (Apple response/damping), jde chytit i během animace (`dragDown` zastaví pružinu a pokračuje z `sheetY`); uložení a zastavení časovačů proběhne až po dojetí zavírání. Kroky: rozcvička 4 × 30 s, kola (dřepy a kliky na opakování – velké číslo s −/+, cíl a čipy sérií, plank na čas, pauza), hluboký dřep.
- `motion.js` vykresluje na canvas jednotlivé polohy sportovce z `assets/poses-*.webp` na pozadí `assets/scena.webp`. Přehrávání řídí `pElapsed() - poseStart` bez času pauzy. Při výdrži a při zapnuté volbě Omezit pohyb zůstane názorný statický snímek. Lokální ikony v `vendor/icons.js` mají licenci v `vendor/lucide-LICENSE`.
- Dech používá společnou časovou osu v `breath.js`. Po 3 s přípravy řídí funkce `phaseAt()` kruh, vlnu, čísla i následující pokyn. Ukázka přehraje dva cykly a nezapisuje návyk. Plné cvičení trvá 300 s (Box 304 s). Záložka volí Ráno od 5 h, Box od 11 h a Večer od 18 h. Rozvrh z Dnes i rozpracované cvičení mají přednost. Měsíc ztlumí obrazovku, klepnutí ji rozjasní. U plného večerního dechu se zvukem od 21 h do 5 h se obraz ztlumí po dvou cyklech.
- Splnění všech návyků spustí `celebrate()` (pulz dílků souhrnu a čísla, mimo dech i zvuk `done`). Animace odškrtnutí jen u právě odškrtnutého (`lastChk`).
- Úvodní obrazovky iPhonu: `icons/splash/` (tmavé pozadí + ikona), odkazy `apple-touch-startup-image` v `index.html`. Pro nový rozměr iPhonu vygeneruj obrázek stejně (Pillow) a přidej odkaz.
- Zvuk: Web Audio (`tone()` = sinus + tichý alikvot přes dolní propust, `fx()`). Zvuk jen tam, kde nese informaci: odškrtnutí (`check`), splnění (`done`), pokyny tréninku (`go`, `rest`, `count`, `log`) a dechu. `breath-score.js` připraví ve workeru dvoucyklovou stereo smyčku podle rytmu. `BreathGuide` naplánuje přehrání i zeslabení. Tlačítko reproduktoru mění zvuk jen u dechu do konce relace. Navigace, přepínače a běžná tlačítka jsou tiché, zrušení odškrtnutí jen vibrace. Dech vždy končí bez hlasité znělky, i při splnění posledního návyku. Vibrace: `navigator.vibrate`, na iOS skrytý přepínač `#dp-hap` (funguje jen při klepnutí).
- Zvuky přírody v záložce Dech mají vlastní hlasitost. Ráno se míchá šumění lesa a zpěv ptáků, večer jemný déšť. Box používá jen tóny. Panel Hlasitost zvuků zapisuje čtyři hodnoty 0–100 do dp-breath-mix. Při obnově zachovej i nulu. Ukázka v panelu nemění čas přerušeného cvičení. Nahrávky jsou součástí offline cache a jejich původ je uveden v ZVUKY.md.
- Data: `localStorage` – `dp-done-RRRR-M-D` (odškrtnuté návyky po dnech), `dp-settings` (volitelné oslovení `name`, zvuk, vibrace, úroveň tréninku `level`, odložený návrh úrovně `snooze`), `dp-log` (pole tréninků `{ date, t, lvl, sec, done, sets }`, max 500). Klíče neměnit, jinak se ztratí historie.
- Den se hlídá v `syncDay()` (každý tik a při návratu do appky) – odškrtnutí se vždy zapisují do dnešního dne, i když appka zůstala otevřená přes půlnoc.
- Trénink měří čas přes `Date.now()`, `pEnd` / `pRem` a `elAcc` + `elSince`. Dech používá `AudioContext.currentTime` nebo bez audia `Date.now()`. Čísla a fáze se aktualizují při změně hodnoty, snímky kreslí `breathFrame()`. Záložní kontrola běží 4× za sekundu.
- Záloha: Přehled → Nastavení → Data. Export všech klíčů `dp-*` do JSON (`{ app: 'denni-plan', v: 1, at, data }`) přes sdílení / stažení, import s potvrzením.
- Odolnost: `loadLog()` a `loadDone()` vadné záznamy přeskočí (appka nesmí spadnout kvůli poškozeným datům). Appka žádá o trvalé úložiště (`navigator.storage.persist`).
- Přístupnost: přehrávač je `role="dialog"`, fokus jde do něj a po zavření zpět na tlačítko. `aria-live` jen na věcech, které se nemění každou sekundu (fáze dechu, ne odpočet).
- Při opuštění aplikace se trénink i dech pozastaví. Dech lze obnovit, případně vynulovat. Režim Box uzavírá poslední cyklus po 5 min 4 s; během běhu drží displej rozsvícený (Wake Lock).
- `sw.js`: service worker, síť první; při výpadku nebo po 3 s bez odpovědi (slabý signál) vrátí uloženou verzi a novou dotáhne na pozadí. Požadavky jdou s `cache: 'no-cache'` / `'reload'`, jinak by iPhone až 10 min dostával starou verzi z HTTP cache. **Při každém vydání zvyš `CACHE` (denni-plan-v1 → v2 …).** Nový soubor appky přidej do `ASSETS`.

## Design
- Svítání používá tmavě modré pozadí #0B111B, teplý akcent #FFB477, světlý text #FAFAFA a doplňkový text #BBC0CD. Na pozadí hor musí zůstat dobře čitelný text.
- Apple styl: systémové písmo (-apple-system), velké nadpisy, průsvitná lišta, odezva na stisk (scale 0.96), pružné přechody, respektuje Omezit pohyb a průhlednost.
- Dotykové cíle ≥ 44 px, `env(safe-area-inset-*)` pro výřez a spodní lištu.

## Lokální test
```
python3 -m http.server 8000
```
Na Macu otevři http://localhost:8000. Na iPhonu ve stejné Wi-Fi otevři http://<IP Macu>:8000 (IP: `ipconfig getifaddr en0`). Service worker a „Přidat na plochu“ v plné verzi fungují až na https (GitHub Pages).

## Nasazení na GitHub Pages
První nastavení (jednou):
1. Patrik se přihlásí: `gh auth login` (GitHub.com → HTTPS → přihlášení v prohlížeči). Pokud `gh` chybí: `brew install gh`.
2. `git init -b main && git add . && git commit -m "Denní plán v1"`
3. `gh repo create denni-plan --public --source=. --push`
4. Zapnout Pages z větve main, kořen:
   `gh api -X POST repos/{owner}/denni-plan/pages -f "source[branch]=main" -f "source[path]=/"`
5. Adresa: `https://<github-uživatel>.github.io/denni-plan/` (první zveřejnění trvá 1–2 minuty, stav: `gh api repos/{owner}/denni-plan/pages`).

Každá další úprava: zvýšit `CACHE` v `sw.js` → commit → `git push`. Před pushem vždy ukázat Patrikovi, co se mění, a počkat na souhlas.

## Skills – kterou použít na jakou práci
Před prací načti příslušnou skill (nástroj Skill). Vždy platí sekce Design výše – skills ji doplňují, nepřepisují (česky).
- **Apple styl, gesta, sheet, pružné přechody:** `apple-design`. Kontrola proti Apple HIG (cíl Web/PWA): `hig-compliance-auditor`.
- **Animace a mikrointerakce** (odezva na stisk, přechody záložek, animace postav cviků): `emil-design-eng`, `make-interfaces-feel-better`; nové animace `animate`, úprava stávajících `improve-animations`.
- **Nová obrazovka / redesign:** `impeccable` nebo `frontend-design`; střídmý vzhled `minimalist-ui`; rozložení a mezery `layout`.
- **Ikony aplikace** (`icons/`): `brandkit` nebo `imagegen-frontend-mobile` – černobíle, ve stylu aplikace.
- **Před vydáním (před commitem a pushem):** `polish` (finální průchod), `accessibility` (VoiceOver, kontrast, Omezit pohyb), `performance`, `harden` (výpadek sítě, prázdná data, iOS zvláštnosti). Ověření v prohlížeči: `webapp-testing` v mobilní velikosti.
- **Posouzení návrhu:** `critique`.
- Nepoužívat: `liquid-glass` (jen nativní SwiftUI, ne web) a backendové skills – aplikace backend nemá, data jsou jen v `localStorage`.
- Pokud Patrik doinstaluje pluginy **Mobile App Design (iOS)** a **Design** (Anthropic), použij je na iOS obrazovky a postupy, resp. na kritiku a texty v rozhraní.

## Pozor
- Repozitář i web jsou veřejné. Odškrtnutí zůstávají jen v telefonu. Neukládej do repa nic citlivého.
- Komunikace s Patrikem: česky, stručně, strukturovaně.
