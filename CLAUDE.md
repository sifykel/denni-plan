# OLYL – kontext projektu pro Claude Code

Osobní PWA (webová aplikace na plochu iPhonu): ranní trénink vlastní vahou, dechové cvičení, denní návyky a plán dne. Rozhraní je česky.

## Jak aplikace funguje
- Bez build kroku: `index.html` načte `start.js` jako ES modul. `App` se vykreslí až po úspěšném odemčení. UI je Preact + htm z `vendor/htm-preact.js` (lokální kopie, žádné CDN – kvůli offline režimu).
- `app.js` obsahuje stav, časovače, statistiky a sestavení dat. V `views.js` jsou hlavní obrazovky OLYL, přehrávač a nastavení. `style.css` řídí rozložení včetně bezpečných okrajů iPhonu.
- `plan.js` obsahuje veřejnou neutrální šablonu. Osobní rozvrh je v šifrovaném profilu `dp-plan`. Připomínky se generují až v telefonu. Časy konkrétního člověka ani soubor ICS do repozitáře nepatří.
- Dnes zvýrazňuje aktuální krok a ukazuje další tři. Celý den rozbalí původní časovou osu, všech 11 návyků i týdenní řádek. Do poledne ukazuje východ slunce pět konkrétních návyků (`voda`, `trenink`, `dech1`, `napoj`, `klid`), od poledne celý den. Série se počítá samostatně podle `GOAL`. Trénink má tři úrovně, Dech tři rytmy a Přehled statistiky, grafy a kalendář. V Přehledu je pod ozubeným kolem nastavení, kde lze zadat oslovení, spravovat zvuk, vibrace, zálohy i rozvrhy.
- Časová osa Dnes (`tl` v `renderVals()`): hotové návyky před „teď“ se sbalí do řádku „N hotových“ (`showPast`), mezery ≥ 3 h jako přerušovaná čára s délkou, barevná čára „teď“, další návyk (`pick`) je zvýrazněná karta s akcí – trénink spustí přehrávač, dech otevře Dech se správným vzorem, jinak odškrtne. Tučný čas a barevný kroužek = zmeškané (30 min po čase), nápověda jen u prvního zmeškaného.
- Používej systémové písmo a tabulkové číslice u časů.
- Den se počítá do série od 3/4 splněných návyků (`GOAL`). Tréninkové statistiky používají jen dokončené záznamy. Ruční odškrtnutí platí pouze pro návyk. Dva dokončené tréninky ve stejný den jsou dva záznamy, ale pro postup platí jeden den.
- Přehled v32 (`progress-ui.js`, `progress-chart.js`, `progress.css`) přepíná 7, 30 a 90 dní. `progress.js` pouze čte stávající data. Počítá místní dny od prvního záznamu včetně mezer a dneška. Srovnání s minulým obdobím se objeví až po dvou celých obdobích. Graf porovnává jen stejný počet kol. Rekordy platí pro celou uloženou historii. Ověření spustíš přes `node scripts/test-progress.mjs`.
- `training.js` porovnává dva různé dny s doporučeným plánem na stejné úrovni. Upraví nejvýše jeden cíl o jedno opakování nebo 5 s. Čas planku ve starších záznamech zůstává neznámý. Hodnocení Těžké nabídne příště dvě kola. `workout.js` sdílí jeden rozpracovaný trénink mezi samostatným a vedeným režimem. `workout-ui.js` zobrazuje plán, vlastní cíle a souhrn. Ověření spustíš přes `node scripts/test-training.mjs`.
- Přehrávač tréninku je vysouvací panel (sheet) – zavírá se stažením dolů nebo šipkou. Pohyb řídí pružina `spring()` (Apple response/damping), jde chytit i během animace (`dragDown` zastaví pružinu a pokračuje z `sheetY`); časovače se při zavírání ihned zastaví. Rozpracovaný trénink se ukládá při změně kroku, počtu opakování, pozastavení a během cvičení po 5 s. Kroky: rozcvička 4 × 30 s, kola (dřepy a kliky na opakování – velké číslo s −/+, cíl a čipy sérií, plank na čas, pauza), hluboký dřep.
- `motion.js` vykresluje na canvas sportovce z `assets/poses-*.webp` na pozadí z `assets/sunrise.webp`. V `trainer.js` se části těla jednou vyříznou z póz a pak se otáčejí v kloubech podle času. Bez Path2D zůstane snímková animace. Testy spustíš přes `node scripts/test-motion.mjs`. Přehrávání řídí `pElapsed() - poseStart` bez času pauzy. Při výdrži a při zapnuté volbě Omezit pohyb zůstane názorný statický snímek. Lokální ikony v `vendor/icons.js` mají licenci v `vendor/lucide-LICENSE`.
- Dech používá společnou časovou osu v `breath.js`. Po 3 s přípravy řídí funkce `phaseAt()` kruh, vlnu, čísla i následující pokyn. Ukázka pod tlačítkem informací přehraje dva cykly a nezapisuje návyk. Plné cvičení trvá 300 s (Box 304 s). Záložka volí Ráno od 5 h, Box od 11 h a Večer od 18 h. Rozvrh z Dnes i rozpracované cvičení mají přednost. Měsíc ztlumí obrazovku, klepnutí ji rozjasní. U plného večerního dechu se zvukem od 21 h do 5 h se obraz ztlumí po dvou cyklech.
- Splnění všech návyků spustí `celebrate()` (pulz dílků souhrnu a čísla, mimo dech i zvuk `done`). Animace odškrtnutí jen u právě odškrtnutého (`lastChk`).
- Úvodní obrazovky iPhonu v `icons/splash/` používají celoplošné „One Life / Your Life“ z `assets/one-life.jpg`. Pro nový rozměr zachovej poměr stran, ořízni na střed a přidej odkaz `apple-touch-startup-image` v `index.html`. Stejný motiv provází načítání a odemčení bez vynucené prodlevy. Ikona na ploše je samostatná.
- Zvuk: Web Audio (`tone()` = sinus + tichý alikvot přes dolní propust, `fx()`). Zvuk jen tam, kde nese informaci: odškrtnutí (`check`), splnění (`done`), pokyny tréninku (`go`, `rest`, `count`, `log`) a dechu. `breath-score.js` připraví ve workeru dvoucyklovou stereo smyčku podle rytmu. `BreathGuide` naplánuje přehrání i zeslabení. Tlačítko reproduktoru mění zvuk jen u dechu do konce relace. Navigace, přepínače a běžná tlačítka jsou tiché, zrušení odškrtnutí jen vibrace. Dech vždy končí bez hlasité znělky, i při splnění posledního návyku. Vibrace: `navigator.vibrate`, na iOS skrytý přepínač `#dp-hap` (funguje jen při klepnutí).
- Zvuky přírody v záložce Dech mají vlastní hlasitost. Ráno se míchá šumění lesa a zpěv ptáků, večer jemný déšť. Box používá jen tóny. Panel Hlasitost zvuků zapisuje čtyři hodnoty 0–100 do dp-breath-mix. Při obnově zachovej i nulu. Ukázka v panelu nemění čas přerušeného cvičení. Nahrávky jsou součástí offline cache a jejich původ je uveden v ZVUKY.md.
- Šifrované úložiště `this.store` používá `dp-done-RRRR-M-D` pro návyky, `dp-settings` pro nastavení a vedené ráno, `dp-workout` pro vlastní cíle, dnešní volbu a rozpracovaný trénink a `dp-log` pro posledních 500 tréninků. U starších záznamů `{date, t, lvl, sec, done, sets}` mohou chybět nová pole `plan` a `effort`. Klíče zachovej kvůli historii.
- Den se hlídá v `syncDay()` (každý tik a při návratu do appky) – odškrtnutí se vždy zapisují do dnešního dne, i když appka zůstala otevřená přes půlnoc.
- Trénink měří čas přes `Date.now()`, `pEnd` / `pRem` a `elAcc` + `elSince`. Dech používá `AudioContext.currentTime` nebo bez audia `Date.now()`. Čísla a fáze se aktualizují při změně hodnoty, snímky kreslí `breathFrame()`. Záložní kontrola běží 4× za sekundu.
- `vault.js` spravuje jediný záznam `olyl.vault.2`, AES-256-GCM a obálky datového klíče přes PBKDF2-SHA256 nebo přístupový klíč s PRF. Nikdy nezapisovat otevřená data do localStorage. Přenosná záloha v2 neobsahuje přístupový klíč. Import podporuje i původní JSON v1. Ověřit přes `node scripts/test-vault.mjs`.
- Automatické odemčení vyžaduje výslovný souhlas při ručním odemčení. `device.js` ukládá do IndexedDB pouze neexportovatelný klíč pro místní obálku `olyl.trust.1`. Záloha ji nesmí obsahovat. Ruční zámek obálku ihned odebere. Testy `node scripts/test-device.mjs` a `node scripts/test-privacy.mjs` jsou součástí lokální kontroly vydání v `scripts/hooks/pre-push`.
- Odolnost: `loadLog()` a `loadDone()` vadné záznamy přeskočí (appka nesmí spadnout kvůli poškozeným datům). Appka žádá o trvalé úložiště (`navigator.storage.persist`).
- Přístupnost: přehrávač je `role="dialog"`, fokus jde do něj a po zavření zpět na tlačítko. `aria-live` jen na věcech, které se nemění každou sekundu (fáze dechu, ne odpočet).
- Při opuštění aplikace se trénink i dech pozastaví. Dech lze obnovit, případně vynulovat. Režim Box uzavírá poslední cyklus po 5 min 4 s; během běhu drží displej rozsvícený (Wake Lock).
- `sw.js`: service worker, síť první; při výpadku nebo po 3 s bez odpovědi (slabý signál) vrátí uloženou verzi a novou dotáhne na pozadí. Požadavky jdou s `cache: 'no-cache'` / `'reload'`, jinak by iPhone až 10 min dostával starou verzi z HTTP cache. **Při každém vydání zvyš `CACHE` (denni-plan-v1 → v2 …).** Nový soubor appky přidej do `ASSETS`.

- Motivaci spravuje `speech.js`, titulky a délky `recordings.js`. Na Dnes je před polednem výchozí dlouhá verze, po poledni krátká. Trénink nabízí vždy dlouhou. Obojí se spouští jen na klepnutí. Zachovat podporu offline požadavků Range u zvuků. Ověření přes `node scripts/test-speech.mjs`. Ponechat původní identifikátory dat i kalendáře.

## Design
- Na záložce Dnes se celý den zobrazuje motto „One Life Your Life“. Po vypnutí volby „Motto místo pozdravu“ v nastavení se vrátí pozdrav podle času a uložené oslovení. Ve starších zálohách bez volby `motto` je motto ve výchozím stavu zapnuté.
- OLYL používá tmavě modré pozadí #080E15 a platinová tlačítka. Teplé odstíny úsvitu zvýrazňují aktivní prvky, tyrkysová vede dech a odlišuje dřepy v grafu. Soubor `assets/sunrise.webp` obsahuje šest scén v mřížce 3 × 2. Nahoře jsou úsvit, skála a vrchol, dole ranní a večerní jezero a Manhattan. Na tričku trenéra zachovat dva řádky „One Life“ a „Your Life“. Na pozadí hor musí zůstat dobře čitelný text.
- Apple styl: systémové písmo (-apple-system), velké nadpisy, průsvitná lišta, odezva na stisk (scale 0.96), pružné přechody, respektuje Omezit pohyb a průhlednost.
- Dotykové cíle ≥ 44 px, `env(safe-area-inset-*)` pro výřez a spodní lištu.

## Lokální test
```
python3 -m http.server 8000 --bind 127.0.0.1
```
Pro test použij http://127.0.0.1:8000. Na iPhonu otevři HTTPS verzi.

## Nasazení na GitHub Pages
První nastavení (jednou):
1. Majitel se přihlásí: `gh auth login` (GitHub.com → HTTPS → přihlášení v prohlížeči). Pokud `gh` chybí: `brew install gh`.
2. Před nasazením zkontrolovat změny a připravit k vydání pouze soubory aplikace.
3. `gh repo create denni-plan --public --source=. --push`
4. Zapnout Pages z větve main, kořen:
   `gh api -X POST repos/{owner}/denni-plan/pages -f "source[branch]=main" -f "source[path]=/"`
5. Adresa: `https://<github-uživatel>.github.io/denni-plan/` (první zveřejnění trvá 1–2 minuty, stav: `gh api repos/{owner}/denni-plan/pages`).

Každá další úprava: zvýšit `CACHE` v `sw.js` → commit → `git push`. Před pushem vždy ukázat majiteli, co se mění, a počkat na souhlas.

## Skills – kterou použít na jakou práci
Před prací načti příslušnou skill (nástroj Skill). Vždy platí sekce Design výše – skills ji doplňují, nepřepisují (česky).
- **Apple styl, gesta, sheet, pružné přechody:** `apple-design`. Kontrola proti Apple HIG (cíl Web/PWA): `hig-compliance-auditor`.
- **Animace a mikrointerakce** (odezva na stisk, přechody záložek, animace postav cviků): `emil-design-eng`, `make-interfaces-feel-better`; nové animace `animate`, úprava stávajících `improve-animations`.
- **Nová obrazovka / redesign:** `impeccable` nebo `frontend-design`; střídmý vzhled `minimalist-ui`; rozložení a mezery `layout`.
- **Ikony aplikace** (`icons/`): `brandkit` nebo `imagegen-frontend-mobile` – černobíle, ve stylu aplikace.
- **Před vydáním (před commitem a pushem):** `polish` (finální průchod), `accessibility` (VoiceOver, kontrast, Omezit pohyb), `performance`, `harden` (výpadek sítě, prázdná data, iOS zvláštnosti). Ověření v prohlížeči: `webapp-testing` v mobilní velikosti.
- **Posouzení návrhu:** `critique`.
- Nepoužívat: `liquid-glass` (jen nativní SwiftUI, ne web) a backendové skills – aplikace backend nemá, šifrovaná data jsou v `localStorage`, volitelný klíč v IndexedDB.
- Pokud majitel doinstaluje pluginy **Mobile App Design (iOS)** a **Design** (Anthropic), použij je na iOS obrazovky a postupy, resp. na kritiku a texty v rozhraní.

## Pozor
- Repozitář i web jsou veřejné. Odškrtnutí zůstávají jen v telefonu. Neukládej do repa nic citlivého.
- Komunikace s majitelem: česky, stručně, strukturovaně.
