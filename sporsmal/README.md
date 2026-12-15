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
