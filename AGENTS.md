# AGENTS.md

Uputstvo za AI agente koji rade u ovom repou. Šta aplikacija radi, oblik podataka i dev seed su u [README.md](README.md).

## Šta je ovo

Potok aplikacija „Budžet“, napravljena po šablonu `potok-vite`. `npm run build` pravi jedan fajl, `dist/potok-build.html`, koji potok-ide uzima kao vrstu grupe „Budžet“ (`mix potok.sync_apps` → `priv/apps/budzet.html`, skill `app-build` u potok-ide-u). Potok ga pokreće u sandboxed iframe-u, bez `allow-same-origin`.

## Komande

```sh
npm install
npm run dev      # lokalno, na portu 5184, uz dev mock API-ja (src/potok-dev.ts)
npm test         # vitest: model i reči
npm run build    # tsc + vite build → dist/potok-build.html
```

## Šta se menja

- `src/model/`: čiste funkcije, sa testovima pored sebe. Ovde ide sve što se računa.
- `src/store/`: stanje, čitanje i upisi preko `window.potok`.
- `src/views/`: lit-html prikaz. Klase su `pb-*` iz `src/style.css`, u izgledu Potoka (boje teme stranice).
- `src/i18n.ts`: svaka reč na srpskom (referenca) i engleskom; ćirilica se računa. Test proverava da svaki `t('…')` iz `views/` i `store/` ima reč.

`src/potok.ts`, `src/potok-dev.ts` i `vite.config.ts` su iz šablona i prate API potok-ide-a. Ne menjaj ih, osim ako zadatak to izričito traži; kad se šablon promeni, kopiraj ih ponovo.

## Pravila

Pravila šablona važe i ovde (vidi `../potok-vite/AGENTS.md`): bez top-level `await` van DEV bloka u `src/main.ts`, ceo JS u jednom fajlu, `potok` se ne uvozi (samo tipovi), `data` je uvek JSON objekat. Uz njih:

- **Iznosi su celi brojevi u parama.** Nikad decimale u podacima. Unos iznosa čita `parseAmount`, a prikaz daje `money` iz `src/model/format.ts`.
- **Unos nosi `month` i `year`.** Potok nema opseg datuma u `match`, pa se period čita po njima. Promena oblika unosa mora da ih zadrži, kao i polja koja Potok sabira (`inc`, `exp`, `flow`, `tin`).
- **Ko nije urednik ne može da obriše svoj unos.** Zato postoji `void`: unos ostaje, bez polja koja se sabiraju.
- **Zbirovi preko Potoka važe samo za one koji čitaju celu kolekciju.** Za ostale `listValues` vraća samo njihove vrednosti, a `match` se ne primenjuje. `aggregateValues` vraća najviše 50 grupa, pa zbirove perioda računaj iz učitanih unosa, a od Potoka traži samo stanja računa i mesece.
- **Period je prikaz, a ne podešavanje.** `state.period` (`src/model/period.ts`) je period na ekranu: mesec, godina, projekat ili opseg od–do; `state.periodKey` je ključ po kome se vodi plan (`2026-12`, `2026`, `project`, `od..do`). Config čuva planove svih tih oblika, a njegov `period` je samo onaj koji se otvara prvi. Opseg se čita mesec po mesec, jer Potok nema `match` po danima.
- **Ekran stoji i u adresi.** `go()` menja ekran i upisuje `?page=` (`src/model/route.ts`, `src/store/route.ts`); ono što dođe sa strane (link, Back, Forward) zove `prepareScreen` i `preparePeriod`, nikad `go`, da se ne piše u krug. Posle ekrana u adresi stoji i period (`/list/m/2026-12`, `/list/r/2026-01-15..2026-03-20`, `/parties/p`), osim dok je onaj iz podešavanja; pomeranje perioda menja adresu u mestu, a tab pravi novi unos u istoriji. Ako stranica ne poznaje `linkPage` (starija kopija Potoka), aplikacija radi bez adrese i ništa se ne kvari.
- **Kategorija nije boja.** Ima ih više nego boja koje se razlikuju, pa je plan lista merila u jednoj boji, a prekoračenje je boja greške sa ikonicom i rečima. Dve boje serija (prihodi, troškovi) su proverene za daltonizam; kad ih menjaš, proveri ponovo (skill `dataviz`).
- **Reči šablona su podaci.** `templateSettings` upisuje nazive na jeziku urednika; posle toga ih aplikacija ne prevodi.

## Konvencije

- Komentari u kodu na engleskom, tekst u UI-ju na srpskom, sa „ti“.
- Pozivi koji vraćaju `ok` mogu da ne uspeju: proveri `if (!reply.ok)` pre korišćenja odgovora.
- Svaki ključni element ima `id`, da ga nađu testovi i slike pomoći u potok-ide-u.
- Commit poruka se završava poslednjim pasusom: bez `Co-Authored-By:` traila.

## Provera

1. `npm test` i `npm run build` prolaze.
2. `dist/potok-build.html` nema `import(`, `<link` ni `<script src`.
3. Ako se menja ponašanje, proveri ga u `npm run dev` sa svakim `?seed=` i sa `?viewer=member`, i na širini telefona.
4. Novi build ide u potok-ide po skillu `app-build` tamo (`mix potok.sync_apps`, `builds.json`, strane).
