# 2P: arbeidsnotat for Claude Code

Forenkla fagkart med adaptiv kompetansekartleggar (og seinare eksamenstrening) for matematikk 2P, bygd på fagkartet i lektorodd/fagkart-dev.

## Reglar som ikkje kan brytast
- **Node-ID-ar blir aldri endra.** Spørsmål-ID-ar heller ikkje.
- **Ingen elevdata i repoet.** Ingen namn, svar eller resultat.
- **Nynorsk** i innhald og UI. Kode og kommentarar på engelsk.
- **All matematikk i LaTeX** (`$…$`).
- **Eigne spørsmål** i stilen til eksamen. Udir-oppgåver ordrett berre etter rettssjekk.
- `data/2P.json` blir ikkje redigert her, berre kopiert inn frå fagkart-dev.
- **Profil: Vestland fylkeskommune / Nettskulen.** Fargar, fontar og logo ligg i `site/profil/` (`profil.css` med dei tolv profilfargane `--v-*` og rollevariablar `--t-*`). Alle sider lenkjer inn `profil/profil.css`. Ikkje finn opp nye fargar. Blåfargen i fylkesvåpenet (`#0070A1`) blir berre brukt i logoen. Profilfargane er lyse: på kvit botn er dei flater med mørk tekst, aldri tekst. Ingen Lektorodd-merke.
- **`site/kodeindeks.js` blir berre utvida i slutten.** Rekkjefølgja er plassen til kvar node i resultatkoden eleven deler med læraren (`site/kode.js`). Lærarsida (`site/laerar.html`) lagrar og sender ingenting.
- Lite tekst i UI: kort tekst på skjermen, detaljar berre når eleven trykkjer.

## Kommandoar
| Kommando | Kva |
|---|---|
| `python3 scripts/bygg.py` | Sjekkar spørsmåla og lagar `site/data/kartleggar.json` (må vere grøn før commit) |
| `python3 scripts/bygg_trening.py` | Sjekkar treningsbanken (`trening/`) og lagar `site/data/trening.json` (må vere grøn før commit) |
| `python3 scripts/blindsjekk.py eksporter` | Skriv oppgåvene utan fasit, til blind løysing (sjå `trening/SKRIVEGUIDE.md`) |
| `python3 -m unittest discover -s tests` | Testar for byggjesjekken |
| `node --test` | Testar for den adaptive motoren og trenaren |

`site/data/` er bygd og ligg ikkje i git. Køyr dei to byggjeskripta før testane og før du opnar sida lokalt.

## Publisering
GitHub Pages frå greina `gh-pages`. Workflowen `.github/workflows/pages.yml` byggjer og pushar `site/` dit ved kvar push til `main`.
Greina blir skriven over kvar gong: ikkje rediger ho for hand.
