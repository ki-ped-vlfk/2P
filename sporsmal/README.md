# Spørsmålsbanken

Éi YAML-fil per tema (klynge i fagkartet). `python3 scripts/bygg.py` sjekkar filene mot `data/2P.json`
og skriv `site/data/kartleggar.json`.

```yaml
tema: prosent            # klynge-ID i fagkartet
namn: Prosent og vekst   # namnet eleven ser
sporsmal:
  - id: p01                          # unik, blir aldri endra
    node: 2P/brok-desimal-prosent    # node-ID frå fagkartet (temaet sitt eller forkunnskap)
    del: 1                           # 1 = utan hjelpemiddel, 2 = med hjelpemiddel
    kritisk_aspekt: '…'              # kva eleven må leggje merke til (variasjonsteori)
    stamme: '…'                      # spørsmålet, LaTeX i $…$
    tabell:                          # valfri
      hovud: ['$x$', '$0$']
      rader: [['A', '$100$']]
    figur:                           # valfri, sjå «Figur» under
      type: rettvinkla
      alt: Rettvinkla trekant med katetar 3 m og 4 m.
      maal: {vassrett: '4 m', loddrett: '3 m', hypotenus: 'x'}
    kode: |                          # valfri, Python o.l.
      print(1)
    alternativ:                      # 2 til 5, nøyaktig eitt rett
      - tekst: '$0{,}05$'
        rett: true
      - tekst: '$0{,}5$'
        misoppfatning: 'At …'        # kvart feil alternativ har ei misoppfatning
    forklaring: '…'                  # kort løysing steg for steg
```

Reglar:

- Nynorsk, og all matematikk i LaTeX. Kode i `` `…` ``.
- Eigne spørsmål i stilen til eksamen. Ingen Udir-oppgåver ordrett utan at rettane er sjekka.
- Ein node bør ha to spørsmål om han er eit vanleg stoppunkt: kartleggaren spør det andre
  når eleven svarte feil på det første, men kan føresetnadene.
- Misoppfatninga blir vist til eleven som «Svaret ditt tyder på at du tenkjer: …», så skriv ho
  som ein tanke («At …») og gjerne med ei kort retting.

## Figur

Eit spørsmål kan ha ein enkel figur. Du skildrar han, og sida teiknar han i profilfargane
(`site/figur.js`). Figuren er ei skisse og ikkje i målestokk: måla står som etikettar.

| `type` | Etikettar i `maal` (alle valfrie) | Ekstra |
|---|---|---|
| `trekant` | `grunnlinje`, `hogd` (teiknar høgda stipla), `venstre`, `hogre` | `topp` |
| `rettvinkla` | `vassrett`, `loddrett`, `hypotenus` | `forhold` |
| `rektangel` | `breidd`, `hogd` | `forhold` |
| `lform` | `botn`, `venstre`, `topp`, `hogre`, `innhakk_breidd`, `innhakk_hogd` | `delelinje` |
| `sirkel` | `radius`, `diameter` | |
| `formlike` | `liten_grunnlinje`, `liten_venstre`, `liten_hogre`, `stor_grunnlinje`, `stor_venstre`, `stor_hogre` | `topp` |
| `prisme` | `lengd`, `breidd`, `hogd` | |
| `sylinder` | `radius`, `diameter`, `hogd` | |
| `kjegle` | `radius`, `hogd`, `sidekant` | |
| `kule` | `radius`, `diameter` | |
| `pyramide` (kvadratisk grunnflate) | `grunnside`, `hogd`, `sidekant` | |

- `alt` er påkravd: ei setning som skildrar figuren med måla, for dei som ikkje ser han. Rein tekst.
- Etikettane er rein tekst utan LaTeX, maks 14 teikn: `'8 cm'`, `'x'`, `'r = 3 cm'`. Ein etikett du
  ikkje skriv, blir ikkje vist. Ikkje set fasiten på figuren.
- `forhold: [breidd, høgd]` gjer skissa breiare eller høgare (standard `[3, 2]`).
- `topp` (0 til 1) flyttar toppunktet i trekanten sidelengs (standard `0.35`).
- `delelinje: true` teiknar den stipla linja som deler L-forma i to rektangel.
- Byggjeskriptet stoppar på ukjend type, ukjend etikett og manglande `alt`.

### Grafar og diagram

Fire figurtypar blir teikna i målestokk frå tal, ikkje som skisse. Dei har `alt`, men ikkje `maal`.

```yaml
    figur:
      type: graf                      # koordinatsystem
      alt: Grafane til f og g. f er ei rett linje gjennom (0, 1) og (2, 5). g er ein parabel med botnpunkt (1, -4).
      x: [-2, 6, 1]                   # min, maks, steg (høgst 20 steg)
      y: [-4, 10, 2]
      xnamn: x                        # valfri, rein tekst
      ynamn: y
      kurver:                         # høgst tre: heil, stipla, prikka
        - {namn: f, linje: [2, 1]}          # y = 2x + 1
        - {namn: g, parabel: [1, -2, -3]}   # y = x^2 - 2x - 3
        - {namn: h, eksp: [100, 0.8]}       # y = 100 * 0,8^x
        - {namn: K, punkt: [[0, 0], [10, 4], [20, 12]]}  # knekt linje gjennom punkta
      punkt: [[-1, -1, A], [4, 9, B]]       # valfrie markerte punkt, [x, y] eller [x, y, namn]

    figur:
      type: soyle                     # søylediagram
      alt: Søylediagram over omsetnaden 2022 til 2025. Aksen startar på 8.
      kategoriar: ['2022', '2023', '2024', '2025']   # 1 til 8, maks 10 teikn
      verdiar: [8.2, 8.6, 9.1, 9.3]   # éin serie, eller `serier` for stabla søyler:
      # serier: [{namn: Avdrag, verdiar: […]}, {namn: Renter, verdiar: […]}]
      y: [8, 9.5, 0.5]                # ein akse som ikkje startar på 0, får eit brotmerke
      ynamn: mill. kr

    figur:
      type: histogram
      alt: Histogram over høgda til 40 elevar i fire klasser.
      klasser: [[150, 160], [160, 170], [170, 190], [190, 200]]   # kant i kant
      hogder: [0.8, 2.1, 1.2, 0.4]    # frekvenstettleik
      y: [0, 2.5, 0.5]
      xnamn: cm
      ynamn: frekvenstettleik

    figur:
      type: boksplott                 # liggjande boksplott over éi tallinje
      alt: To boksplott over reisetid i minutt. 8A: 5, 10, 15, 22, 35. 8B: 8, 12, 14, 18, 30.
      x: [0, 40, 5]
      xnamn: minutt
      plott:                          # 1 til 3; namn (maks 10 teikn) når det er fleire
        - {namn: 8A, fem: [5, 10, 15, 22, 35]}   # minst, Q1, median, Q3, størst
        - {namn: 8B, fem: [8, 12, 14, 18, 30]}
```

- Tala i figuren skal stemme med oppgåva. Alt-teksten seier det eleven treng for å løyse oppgåva utan å sjå figuren.
- Kurver blir skilde med strekmønster, ikkje berre farge. Søyleseriar har kvar sin profilfarge og forklaring.
