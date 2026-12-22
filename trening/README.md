# Treningsbanken (eksamenstrenaren)

Éi eller fleire YAML-filer per tema (klynge i fagkartet). Filer med same `tema` blir slegne saman.
`python3 scripts/bygg_trening.py` sjekkar filene mot `data/2P.json` og skriv `site/data/trening.json`.

Trenaren har to spor:

1. **Delferdigheiter** (variasjonsteori). Kvar node har eitt til tre *kritiske aspekt*, altså det eleven
   må leggje merke til. Kvart aspekt har eitt *variasjonssett*:
   - **Kontrast:** to oppgåver der berre det kritiske aspektet er ulikt. Tal, kontekst og ordlyd er
     elles like. Eleven ser éi oppgåve om gongen: den fyrste blir ståande som éi linje øvst, og orda
     som er bytte i den andre blir merkte automatisk. Jo likare ordlyd, jo tydelegare merking.
     Etterpå eit «kvifor»-spørsmål som set ord på skilnaden.
   - **Generalisering:** minst tre korte oppgåver der aspektet er det same, medan kontekst, tal og
     framstilling (tekst, tabell, formel, kode) varierer.
     Eleven får éi om gongen og går vidare etter to rette på rad på fyrste forsøk.
   - **Fusjon** ligg per node: ei oppgåve i stilen til eksamen der fleire aspekt varierer samstundes.
     Merkt Del 1 (utan hjelpemiddel) eller Del 2 (kalkulator, notat og bøker, ikkje datamaskin).
2. **Bryt ned oppgåva.** Ei stor tekstoppgåve delt i segment, og fire grep: kva blir det spurt om,
   kva treng du (fakta mot støy), kva handlar ho om (node), og kva plan passar. Så svaret.

```yaml
tema: prosent
aspekt:
  - id: pe-startverdi                 # unik, blir aldri endra
    node: 2P/prosentvis-endring
    tekst: 'Den prosentvise endringa blir rekna av startverdien.'
sett:
  - aspekt: pe-startverdi
    kontrast:
      leietekst: 'Same jakke, same tal. Kva er ulikt?'      # éi kort linje
      par: [<oppgåve>, <oppgåve>]                           # nøyaktig to
      kvifor:
        stamme: 'Endringa er $300$ kr begge gonger. Kvifor er prosenten ulik?'
        alternativ:
          - {tekst: '…', rett: true}
          - {tekst: '…', hint: 'Éi kort setning.'}
    generalisering:
      leietekst: 'Tre ulike situasjonar. Kor mange prosent er auken?'
      oppgaver: [<oppgåve>, <oppgåve>, <oppgåve>]           # minst tre
fusjon:
  - id: f-pe-1                        # <oppgåve> pluss felta under
    node: 2P/prosentvis-endring
    del: 1                            # 1 eller 2
    aspekt: [pe-startverdi, fe-gonge] # aspekta oppgåva set saman
    sjekkliste: ['…', '…']            # berre Del 2: kva som skal stå på papiret
store:
  - id: s-pro-1
    del: 2
    nodar: [2P/vekstfaktor]
    tekst:                            # oppgåveteksten i bitar
      - {t: 'Eit idrettslag hadde '}
      - {t: '$240$ medlemer i 2020', rolle: fakta}
      - {t: 'Kontingenten var $500$ kr.', rolle: stoy}
      - {t: 'Kor mange medlemer har laget i 2028?', rolle: sporsmal}   # nøyaktig eitt
    grep:
      sporsmal: {alternativ: [{tekst: '…', rett: true}, {tekst: '…', hint: '…'}]}
      greia:    {alternativ: […]}
      plan:     {alternativ: […]}
    svar:
      alternativ: [{tekst: '$375$', rett: true}, {tekst: '$360$', misoppfatning: 'At …', aspekt: le-differanse-forhold}]
      forklaring: '…'
```

**Talsvar i Del 1.** Ei fusjonsoppgåve i Del 1 der alle alternativa er tal med same eining
(`'$750$ kr'`, `'$x = 4$'`, `'$64\pi\ \text{m}^2$'`), får talsvar av seg sjølv: eleven skriv talet, og eit
tal som er likt eit feilsvar, gir misoppfatninga til det feilsvaret. Etter to feil kan eleven få alternativa.
`talsvar: false` held oppgåva som fleirval. Oppgåver som spør etter fleire tal, skriv felta sjølv:

```yaml
    talsvar:
      - {etikett: 'Gjennomsnitt', verdi: 6}
      - {etikett: 'Median', verdi: 5.5}     # verdi er eit tal med desimalpunktum
      - {etikett: 'Pris', verdi: 120, eining: 'kr'}
```

Ei `<oppgåve>` har same form som i spørsmålsbanken (`sporsmal/README.md`): `id`, `stamme`, valfri
`tabell`, `figur` og `kode`, `alternativ` (2 til 5, nøyaktig eitt rett, kvart feilsvar med `misoppfatning`)
og `forklaring`. Eit feilsvar kan i tillegg ha `aspekt`: då sender trenaren eleven til kontrastparet
for det aspektet.

`figur` (enkel teikning av trekant, rektangel, sirkel, prisme osv.) er skildra i `sporsmal/README.md`
under «Figur». Ei stor oppgåve kan òg ha `figur`, på same nivå som `tekst`; ho blir vist under teksten.

Reglar:

- Nynorsk, og all matematikk i LaTeX (`$…$`). Kode i `` `…` ``.
- Eigne oppgåver i stilen til eksamen. Ingen Udir-oppgåver ordrett.
- Lite tekst: leietekst og hint er éi kort setning. Stammer er så korte som råd.
- I eit kontrastpar skal berre éin ting vere ulik. Skriv dei to stammene så like som mogleg.
- Del 2 er utan datamaskin. Oppgåvene skal kunne løysast med kalkulator (funksjonsverdiar, $n$-te rot,
  systematisk prøving). Ingen GeoGebra, rekneark eller køyring av kode.
- Skriv det rette alternativet først. Byggjeskriptet stokkar alternativa, med fast rekkjefølgje per oppgåve.
- ID-ar blir aldri endra.

Sjå `SKRIVEGUIDE.md` for arbeidsgang og sjekkliste når eit nytt tema blir skrive.
