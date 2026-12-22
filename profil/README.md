# Profil

Felles profil for alle sidene i repoet (kartleggaren no, eksamenstrenaren seinare):
Vestland fylkeskommune / Nettskulen.

- `profil.css`: dei tolv profilfargane (`--v-*`), rollevariablar (`--t-*`) og fontane. Lenk han inn før sida sin eigen stil.
- Banneret «Skisse: under arbeid» øvst på alle sidene ligg i `profil.css` (`body::before`). Fjern regelen når sida er klar.
- `fonts/`: Roboto, Roboto Slab og Roboto Mono (latin, variable woff2 frå Google Fonts, SIL Open Font License 1.1). Ligg lokalt, så sida hentar ingenting frå Google.
- `logo-nettskulen-vestland.svg` (mørk skrift, lys botn) og `logo-nettskulen-vestland-kvit.svg` (kvit skrift, mørk modus): sidestilt logo. Legg begge i sida med klassane `v-logo v-logo-lys` og `v-logo v-logo-mork`, så vel CSS rett. Blåfargen i fylkesvåpenet (`#0070A1`) er ikkje ein profilfarge og blir berre brukt i logoen.

Kontrast: alle profilfargane er lyse. På kvit botn er dei flater med mørk tekst (`--v-mork`) oppå, aldri tekst. I mørk modus kan dei vere tekst og liner.
