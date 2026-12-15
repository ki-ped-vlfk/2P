# Skriveguide: eit nytt tema i kartleggaren og trenaren

Formata står i `sporsmal/README.md` og `trening/README.md`. Denne guiden seier korleis eit tema blir
skrive og kvalitetssikra. Prosent og vekst (`sporsmal/prosent.yaml`, `trening/prosent-*.yaml`) er malen.

## Arbeidsgang

1. **Aspektliste.** Skriv `trening/<tema>-aspekt.yaml` med eitt til tre kritiske aspekt per node i
   kjerneløypa. Eit aspekt er éi setning om det eleven må leggje merke til. Ta utgangspunkt i
   `misoppfatning` på noden i `data/2P.json`. Der spørsmålsbanken alt har `kritisk_aspekt` for noden,
   blir same tekst brukt. Lista blir godkjend før resten blir skrive.
2. **Utkast.** Kartleggingsspørsmål i `sporsmal/<tema>.yaml`. Variasjonssett, fusjonsoppgåver og store
   oppgåver i `trening/<tema>-<gruppe>.yaml`, éi fil per nodegruppe.
3. **Byggjesjekk.** `python3 scripts/bygg.py`, `python3 scripts/bygg_trening.py` og testane skal vere
   grøne, utan åtvaringar.
4. **Blind løysing.** `python3 scripts/blindsjekk.py eksporter --tema <tema>` skriv oppgåvene utan
   fasit og med alternativa stokka. Nokon som ikkje har sett fasiten, løyser dei og skriv svara som
   `{"<key>": "B"}`. `python3 scripts/blindsjekk.py samanlikn svar.json --tema <tema>` listar avvika.
   Kvart avvik blir sjekka for hand: anten er fasiten feil, eller så er oppgåva tvitydig.
5. **Fagleg gjennomgang** etter sjekklista under.
6. **PR.** Éin PR per tema.

## Rekkjefølgje i filene

Startsida i trenaren viser tema og nodar i den rekkjefølgja dei står i banken. Skriv difor aspekt og
sett i same rekkjefølgje som føresetnadene i kartet: det som må kunnast først, står først.

## Sjekkliste for kvar oppgåve

- **Rett svar.** Rekn oppgåva på nytt utan å sjå på fasiten. Nøyaktig eitt alternativ er rett, og
  ingen andre alternativ kan forsvarast.
- **Lengda røper ikkje svaret.** Elevar vel ofte alternativet med mest tekst, så det rette svaret skal
  aldri vere det lengste. Det skal heller ikkje vere tydeleg kortast, og i eit tema kan det vere det
  kortaste i høgst 40 % av oppgåvene. Skriv alternativa om lag like lange, helst med det rette i
  midten. Ikkje heng grunngjevingar på distraktorane berre for å gjere dei lengre. Alternativ som
  berre skil seg i tal, er unnatekne. Byggjeskripta stoppar på brot.
- **Feilsvara kjem frå ein tanke.** Kvart feilsvar er det talet eleven får med éi bestemt
  misoppfatning. Ingen tilfeldige tal. Misoppfatninga er skriven som «At …», gjerne med ei kort retting.
- **Kontrastpar.** Dei to stammene er ordrett like bortsett frå det kritiske aspektet. Tala er valde
  slik at skilnaden i svar er tydeleg.
- **Generalisering.** Aspektet er det same i alle oppgåvene. Kontekst, tal og framstilling (tekst,
  tabell, formel, kode) varierer.
- **Fusjon.** Oppgåva liknar ei eksamensoppgåve i form og vanskegrad, og set saman minst to aspekt.
- **Del 1** kan reknast i hovudet eller på papir. Tala går opp. Ingen kalkulator.
- **Del 2** kan løysast med kalkulator, notat og bøker. Ingen GeoGebra, rekneark, CAS eller køyring av
  kode. Nodar om digitale verktøy blir vinkla mot å tolke ei ferdig utskrift eller ein formel.
- **Lite tekst.** Stamma er så kort som råd. Leietekst og hint er éi kort setning. Lange kontekstar
  høyrer heime i dei store oppgåvene.
- **Store oppgåver.** Nøyaktig eitt segment har rolla `sporsmal`. Støyen er truverdig, altså tal som
  ein elev kunne finne på å bruke.
- **Språk.** Nynorsk. All matematikk i LaTeX (`$…$`), med desimalkomma `{,}` og `\,\%`.
- **Realistiske tal og nøytrale kontekstar.** Ingen verkelege personar, skular eller verksemder.
- **Eigne oppgåver.** Eksamensoppgåver er berre mønster for stil og vanskegrad. Ingen oppgåve blir
  teken ordrett eller med berre tala bytte ut.
- **ID-ar.** Unike, korte og med fast prefiks per node. Dei blir aldri endra etter fletting.
