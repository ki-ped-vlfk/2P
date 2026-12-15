# 2P: forenkla fagkart og kartleggar

> **Skisse: under arbeid 🚧** Sidene og innhaldet er uferdige og kan endre seg.

Eit forenkla fagkart for matematikk 2P, med ein adaptiv kartleggar inni. Kartet viser det alle må kunne, tema for tema. Eleven svarar på eitt fleirvalsspørsmål om gongen.
Kartleggaren startar høgt i kvart tema og går nedover i føresetnadene når eleven svarer feil, til han
finn kvar det stoppar. Kvart feilsvar er knytt til ei misoppfatning. Resultatet kan lastast ned som
eigenvurdering i overleggsformatet til fagkartet.

Kartet kjem frå [lektorodd/fagkart-dev](https://github.com/lektorodd/fagkart-dev) (`dist/2P.json`, sjå `data/KJELDE.md`).

## Køyre lokalt

```sh
python3 scripts/bygg.py          # sjekkar spørsmåla og lagar site/data/kartleggar.json
python3 scripts/bygg_trening.py  # sjekkar treningsbanken og lagar site/data/trening.json
cd site && python3 -m http.server
```

Opne <http://localhost:8000>. Sida er statisk og kan liggje på kva vevtenar som helst.

## Eksamenstrenaren

`site/tren.html` er ein trenar med to spor: delferdigheiter (kontrast, generalisering og fusjon etter variasjonsteori) og «Bryt ned oppgåva» for store tekstoppgåver. Startsida viser maks tre forslag («neste for deg») og eitt kort per tema, slik at eleven aldri må velje frå heile faget. Han les kartleggingsresultatet frå nettlesaren for å velje forslag og startsteg, og lagrar berre eiga framgang lokalt.

```sh
python3 scripts/bygg_trening.py   # sjekkar trening/*.yaml og lagar site/data/trening.json
```

## Testar

Testane les dei bygde filene i `site/data/`, som ikkje ligg i git. Køyr byggjeskripta først.

```sh
python3 -m unittest discover -s tests   # byggjesjekken
node --test                       # den adaptive motoren
```

## Mapper

| Mappe | Innhald |
|---|---|
| `data/` | Kopi av fagkartet `2P.json` |
| `trening/` | Treningsbanken til eksamenstrenaren (sjå `trening/README.md`), bygd med `scripts/bygg_trening.py` |
| `sporsmal/` | Spørsmålsbanken, éi fil per tema (sjå `sporsmal/README.md`) |
| `scripts/bygg.py` | Validerer spørsmåla og byggjer `site/data/kartleggar.json` |
| `scripts/blindsjekk.py` | Eksporterer oppgåvene utan fasit og samanliknar ei svarfil med fasiten (sjå `trening/SKRIVEGUIDE.md`) |
| `site/` | Nettsida: `engine.js` (adaptiv logikk), `app.js` (visning), `style.css` (tema-variablar øvst) |
| `tests/` | Testar |

## Personvern

Ingen elevdata blir lagra i repoet eller sendt nokon stad. Siste resultat ligg i nettlesaren
(`localStorage`) på eininga eleven brukte. Den nedlasta fila har ikkje namn i seg.

## Publisering

`.github/workflows/pages.yml` byggjer sida og pushar `site/` til greina `gh-pages` ved kvar push til `main`.
Slå på GitHub Pages under Settings, Pages: «Deploy from a branch», greina `gh-pages`, mappa `/`.
