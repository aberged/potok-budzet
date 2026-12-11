# potok budžet

Budžet grupe: Potok aplikacija za prihode i troškove po kategorijama, plan po periodu, račune i prenose, ciljeve štednje, stavke koje se ponavljaju i CSV izvod iz banke. Pravljena je prvo za kućni budžet, a podešavanjima se prilagođava i udruženju, projektu, zgradi ili maloj firmi. Napravljena je po šablonu [potok-vite](https://github.com/aberged/potok-vite): Vite, TypeScript, Tailwind, daisyUI sa prefiksom `d-` i lit-html.

Aplikacija vodi:

- **Pregled perioda:** prihodi, troškovi, bilans i uštedeno; plan naspram ostvarenog po kategoriji; stanje svakog računa i cilja; stubce prihoda i troškova po mesecima.
- **Period u zaglavlju:** mesec, godina ili zadati period od–do; strelice pomeraju mesec ili godinu, a od–do biraš datumima. Period stoji i u adresi, pa ga link vraća.
- **Unose:** trošak, prihod ili prenos sa računa na račun, sa kategorijom, računom, stranom, primaocem i napomenom, i filterima.
- **Plan:** iznos po kategoriji za period na ekranu (mesec, godinu, ceo projekat ili od–do), uz „Prepiši iz prethodnog perioda“ za mesec i godinu.
- **Strane:** stanove, članove ili kupce, koliko svako treba da uplati i ko duguje.
- **Ponavljanja:** kiriju, račune i platu. Svakog perioda čekaju potvrdu, a sledeći put može da stoji u [kalendaru grupe](#kalendar).
- **CSV:** izvoz perioda ili svega, i uvoz izvoda iz banke.

## Šabloni

Urednik pri prvom otvaranju bira kakav je budžet. Šablon upisuje kategorije, račune, nazive i uloge na jeziku urednika, a od tada je sve podatak grupe i menja se u podešavanjima.

| Šablon | Period | Uključeno | Ko upisuje / ko vidi sve |
|---|---|---|---|
| Kućni budžet | mesec | računi (gotovina, tekući, kartica, štednja), cilj štednje, ponavljanja (kirija, struja, Infostan, internet, plata) | svi / svi |
| Udruženje ili klub | godina | računi, članovi sa godišnjom članarinom, primalac | admin / svi |
| Projekat ili događaj | ceo projekat, od–do | izvori i budžetske linije, primalac | admin / svi |
| Zgrada | mesec | računi, stanovi sa mesečnom uplatom, rezervni fond, ponavljanja | admin / svi |
| Mala firma ili zadruga | mesec | računi, kupci i dobavljači, primalac, ponavljanja | admin / admin |

Ponavljanja iz šablona stoje u arhivi bez iznosa: domaćinstvo upisuje svoje iznose i uključuje ih.

## Ko šta radi

| Ko | Šta |
|---|---|
| urednik grupe (`edit_group`) | postavlja budžet, menja podešavanja i plan, vidi sve unose i briše ih |
| uloge koje upisuju (podešavanje „Ko upisuje“) | upisuju unose i menjaju svoje; svoj unos ne mogu da obrišu, pa ga poništavaju |
| uloge koje vide sve (podešavanje „Ko vidi sve unose“) | vide sve unose i zbirove |
| ostali koji upisuju | vide samo ono što su sami upisali, sa zbirovima samo svojih unosa |

„Ko vidi sve“ sme da bude prazno: tada svako vidi samo svoje, a urednici sve.

## Podaci

Config i jedna kolekcija sa pravilima:

| Gde | Šta | Pravilo |
|---|---|---|
| config | `template`, `name`, `currency`, `period: {kind: month/year/project, start, end}` (period koji se otvara prvi), `features`, `labels` (svoje reči za prihode, troškove, strane i primaoca), `categories`, `plans: {ključ perioda: {kategorija: para}}` (ključ je `2026-12`, `2026`, `project` ili `2026-01-15..2026-03-20`), `accounts` (i ciljevi, vrsta `goal`, sa `target` i `due`), `parties`, `recurring`, `roles: {write, read}` | menjaju samo urednici, sa `revision` |
| `tx` | `kind` (`expense`/`income`/`transfer`), `amount` u parama, `date`, `month`, `year`, `category`, `account`, `to`, `party`, `payee`, `note`, `rec` i `due` (koje ponavljanje i koji mesec potvrđuje), `ik` (ključ reda izvoda), `void` | pišu uloge iz „Ko upisuje“, čitaju one iz „Ko vidi sve“, autor menja svoj (`edit_own`) |

Iznosi su celi brojevi u parama (centima), da se zbirovi nigde ne zaokružuju drugačije. Unos nosi i polja koja Potok sabira: `inc` i `exp` (iznos prihoda ili troška), `flow` (dejstvo na `account`: prihod +, trošak i prenos −) i `tin` (prenos na `to`). Poništen unos (`void`) ih nema, pa se ne računa nigde.

- **Period.** Potok filtrira vrednosti po onome što drže, bez opsega datuma, pa svaki unos nosi `month` i `year`. Period se čita sa `match: {month}` ili `{year}`, a projekat ceo. Zadati period (od–do) se čita mesec po mesec, sa `match: {month}` za svaki mesec opsega (najviše 24), a dani se provere u aplikaciji.
- **Zbirovi.** Zbirove perioda aplikacija računa iz učitanih unosa. Od Potoka (`aggregateValues`) traži samo ono što ide preko svih perioda: stanja računa (`flow` po `account`, `tin` po `to`, plus početno stanje) i mesece godine (`inc` i `exp` po `month`). Te zbirove Potok daje samo onima koji čitaju celu kolekciju; ostali vide napomenu da zbirovi važe za njihove unose.
- **Cilj štednje** je račun vrste `goal`. Štednja je prenos na njega, a napredak je njegovo stanje. Aplikacija računa i koliko treba mesečno do roka, zaokruženo na cele jedinice.
- **Strane.** Očekivani iznos je mesečni ili godišnji. Mesečni se u godini računa dvanaest puta, a godišnji se u mesecu ne traži.

Kada urednik prvi put otvori aplikaciju, bira šablon i čuva config (sa pravilima, `revision: 0`). Dok toga nema, ostali članovi vide da se budžet još priprema.

## Adresa ekrana

Ekran na kom je korisnik stoji i u adresi grupe, kao `?page=`: `/list`, `/plan`, `/parties`, `/settings/<kartica>` (bez kartice je „Opšte“), `/import`, a pregled bez njega. Posle ekrana stoji i period: `/list/m/2026-12`, `/plan/y/2026`, `/list/r/2026-01-15..2026-03-20`, `/parties/p`; dok je period onaj iz podešavanja, ne piše se. Prelaz na tab pravi novi unos u istoriji, pa browser, Androidovo „back“ dugme i iOS-ov gest vraćaju na prethodni ekran; „nazad“ u zaglavlju menja ekran u mestu, da ne pravi novi unos, a pomeranje perioda menja adresu u mestu. Kopiran link otvara isti ekran i period; filteri liste se ne pišu u adresu.

Adresu vodi Potokova stranica (`linkPage`, `?page=`, isto kao kod sajta u okviru), jer aplikacija radi u peščaniku bez `allow-same-origin` i ne vidi adresu strane. Na stranici starijoj od ovog builda ekran ostaje samo u memoriji, a aplikacija radi kao i pre.

## Kalendar

Ponavljanje sa uključenim „U kalendar grupe“ drži svoj sledeći nepotvrđeni put u kalendaru grupe: događaj `rec.<id>` u 9 časova, sa podsetnikom dan ranije. Kad se taj put potvrdi, događaj se pomera na sledeći, a kad se ponavljanje isključi, arhivira ili obriše, događaj se otkazuje. Dan 31 u kraćem mesecu pada na poslednji dan meseca.

Ko ne sme da dodaje događaje u kalendar grupe, vidi da je unos sačuvan, ali kalendar nije promenjen.

## CSV

- **Izvoz:** period ili sve, sa `;` i decimalnim zarezom na srpskom (kako ih Excel ovde čita), sa `,` i tačkom na engleskom, i sa BOM-om.
- **Uvoz izvoda:**
  1. Fajl se čita u aplikaciji, kao UTF-8 ili Windows-1250, i nigde se ne šalje.
  2. Razdvajač (`;`, `,` ili tab) se prepoznaje sam.
  3. Kolone se biraju jednom: datum, iznos (ili isplate i uplate u dve kolone) i opis, plus oblik datuma i decimalni znak. Aplikacija pamti izbor u ličnoj memoriji (`csv-mapping`).
  4. Pre upisa se vidi svaki red, sa kategorijom i stranom koje se biraju.
  5. Red koji je već uvezen (isti dan, iznos i opis, ključ `ik`) nije izabran.
  6. Upis ide red po red, a posle `rate_limited` čeka i nastavlja.

## Brzi start

```sh
npm install
npm run dev      # lokalno, na portu 5184, uz dev mock potok API-ja
npm test
npm run build    # tsc + vite build → dist/potok-build.html
```

U potok-ide-u je ovo vrsta grupe „Budžet“ u meniju „Kreiraj podgrupu“: build se uzima sa `mix potok.sync_apps` u `priv/apps/budzet.html` (vidi skill `app-build` tamo).

U dev režimu `?seed=household` (podrazumevano), `association`, `project`, `building` ili `business` pravi primer te vrste sa tri meseca unosa, a `?seed=empty` počinje bez config-a, pa se vidi postavljanje. `?viewer=member` (ili `reader`, `outsider`, `guest`) igra drugog gledaoca, a `?lang=en` ili `?lang=sr-Cyrl` drugi jezik. Za novi početak: `localStorage.clear()`.

## Jezici

Stranica Potoka upisuje jezik u `<html lang>` okvira: `sr`, `sr-Cyrl` ili `en`. Reči su u [src/i18n.ts](src/i18n.ts). Srpski je referenca, a ćirilica se računa iz njega i važi samo za reči aplikacije, nikad za ono što su ljudi upisali (kategorije, računi, napomene).

## Struktura

| Fajl | Šta je |
|---|---|
| [index.html](index.html) | koren aplikacije i opis za karticu linka, koji mora da bude u `<body>` |
| [src/main.ts](src/main.ts) | ulaz |
| [src/model/](src/model/) | čiste funkcije: podešavanja i pravila (`config.ts`), šabloni, unos (`tx.ts`), periodi, iznosi, zbirovi (`summary.ts`), ponavljanja, CSV, formati, ekran u adresi (`route.ts`) |
| [src/model/*.test.ts](src/model/), [src/i18n.test.ts](src/i18n.test.ts) | vitest testovi |
| [src/store/](src/store/) | stanje, čitanje, zbirovi i žive izmene (`data.ts`), upisi i kalendar (`actions.ts`), ekran iz adrese (`route.ts`), uvoz izvoda (`importer.ts`) |
| [src/views/](src/views/) | lit-html prikaz: pregled, unosi, obrazac unosa, plan, strane, postavljanje, podešavanja, uvoz |
| [src/views/charts.ts](src/views/charts.ts) | pločice, merila plana i stubci meseci, sa tabelom istih brojeva |
| [src/views/icons.ts](src/views/icons.ts) | Heroicons, piše ga [scripts/icons.py](scripts/icons.py) iz `../potok-ide/deps/heroicons` |
| [src/dev-tools.ts](src/dev-tools.ts), [src/dev-theme.css](src/dev-theme.css) | samo za dev |
| [src/potok.ts](src/potok.ts), [src/potok-dev.ts](src/potok-dev.ts) | iz šablona, bez izmena |
| [vite.config.ts](vite.config.ts) | iz šablona, bez izmena |

## Licenca

MIT, vidi [LICENSE](LICENSE). Ikonice su iz Heroicons-a (MIT), vidi [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Build nosi i licence koda koji pakuje: pun tekst licence lit-html-a (BSD-3-Clause) na vrhu skripte, a u CSS-u napomene Tailwind CSS-a i daisyUI-ja (MIT).
