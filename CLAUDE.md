# 2P: arbeidsnotat for Claude Code

Adaptiv kompetansekartleggar (og seinare eksamenstrening) for matematikk 2P, bygd på fagkartet i lektorodd/fagkart-dev.

## Reglar som ikkje kan brytast
- **Node-ID-ar blir aldri endra.** Spørsmål-ID-ar heller ikkje.
- **Ingen elevdata i repoet.** Ingen namn, svar eller resultat.
- **Nynorsk** i innhald og UI. Kode og kommentarar på engelsk.
- **All matematikk i LaTeX** (`$…$`).
- **Eigne spørsmål** i stilen til eksamen. Udir-oppgåver ordrett berre etter rettssjekk.
- `data/2P.json` blir ikkje redigert her, berre kopiert inn frå fagkart-dev.
- Lektorodd-stilen (`--lo-*`-tokenane i `site/style.css`). Ingen nye fargar.

## Kommandoar
| Kommando | Kva |
|---|---|
| `python3 scripts/bygg.py` | Sjekkar spørsmåla og lagar `site/data/kartleggar.json` (må vere grøn før commit) |
| `python3 -m unittest discover -s tests` | Testar for byggjesjekken |
| `node --test` | Testar for den adaptive motoren |
