---
date: 2026-12-08
breaking: false
---
### Pre všetkých
- Známe chyby: keď chyba trápi viac ľudí, tím ju v časti „Pre tím“ zverejní pod vlastným názvom a s krátkou poznámkou (napríklad ako ju zatiaľ obísť). Zákazníci ju uvidia v Chybách a pri písaní hlásenia, kliknú „Mám ten istý problém“ a ich hlásenie sa rovno pripojí. Keď chybu opravíte, dostanú e-mail všetci pripojení. Zákazníci nikdy nevidia pôvodné hlásenie, jeho prílohy ani technické údaje, len text, ktorý tím napísal. Funguje to aj vo widgete: keď zákazník v aplikácii píše, čo nefunguje, ponúkne mu známe chyby s podobným názvom a jeho hlásenie aj so screenshotom sa pripojí jedným klikom.
- AI preklady lepšie trafia význam krátkych textov: model vie, na ktorom boarde príspevok je, a pri komentári aj nápad, na ktorý odpovedá. „Áno, prosím“ pod nápadom „Export faktúr do CSV“ sa tak preloží v správnom zmysle.

### Opravy
- Pri zmene stavu tím vidí, koľkým ľuďom pôjde e-mail a v akej roli („Dostanú ho 3 ľudia: autor a 2 komentujúci“), bez mien a adries. Hromadná zmena povie, koľko e-mailov odošle.
- Dialóg na zablokovanie a potvrdenie po ňom menujú konkrétneho človeka: jeho meno, a ak ho nemá, e-mail. Doteraz písali len „Používateľ“.
- Na telefóne tím vidí, že sa záložky a prepínače filtrov dajú posunúť: okraj sa stráca a vybraná voľba je vždy na obrazovke. Keď je počet nových položiek mimo obrazovky, šípka pri okraji ukáže bodku a jedným ťuknutím ho posunie do zorného poľa.
- Panel „Pre tím“ pri nápade či hlásení je hneď navrchu: na telefóne priamo pod nadpisom, na počítači na vrchu bočného stĺpca. Zákazníci vidia stránku ako doteraz.
- Zoznam chýb ukazuje tímu MRR zákazníkov, ktorých sa chyba týka (autor hlásenia a autori pripojených hlásení), rovnako ako pri nápadoch. Export chýb do CSV má stĺpce „Dotknuté firmy“ a „MRR dotknutých“.
- Text napísaný do formulára nového nápadu ešte pred úplným načítaním stránky sa už nestratí.
- Rovnako názov aplikácie pri zakladaní nového projektu: ak ho stihnete napísať pred načítaním stránky, ostane a adresa boardu sa z neho doplní.
- Pri hlasovaní podľa dôležitosti blok „Novinka“ ukazuje počet ľudí, ktorí dostanú e-mail, nie súčet ich bodov.
- Autor a komentujúci, ktorým prišiel e-mail „Vydané“, už k tomu istému nápadu nedostanú aj e-mail s novinkou. Hlasujúci ju dostanú ako doteraz a počet pred zverejnením s tým počíta.
- Keď tím schváli nápad čakajúci na schválenie, autorovi príde e-mail, že je zverejnený. Doteraz sa dozvedel len o zamietnutí.
- Webhook, ktorého tajný kľúč sa už nedá prečítať, už nezdrží odosielanie ostatných webhookov. Jeho doručenie sa zapíše ako neúspešné a v konzole uvidíte dôvod.
- Keď niekto narazí na limit (priveľa komentárov, hlasov alebo hlásení za krátky čas), hláška povie, o koľko minút to môže skúsiť znova.
- Po zahlasovaní v zozname nápadov riadok ostane na mieste a neuskočí spod kurzora. Nové poradie uvidíte po obnovení stránky alebo zmene triedenia.
- Nový board bez nápadov už nehlási „Žiadne aktívne nápady“, ale vyzve na prvý nápad.
- Na telefóne sa filtre a triedenie v zoznamoch zalomia na ďalší riadok namiesto toho, aby sa skrývali za okrajom obrazovky, a vyhľadávanie v chybách už nemá odrezaný text.
- Pri zakladaní projektu sa chyba v adrese boardu ukáže priamo pri adrese, nie až pod výberom vzhľadu. Ak je adresa vyhradená, hláška povie, ktoré slovo používa Ozvi.
- Plán vybraný v cenníku sa už nestratí: po registrácii a založení prvého projektu vás konzola zavedie na platbu tohto plánu. Registrácia z cenníka je nadpísaná „Začnite s Ozvi“, nie „Prihláste sa do Ozvi“.
- Ak je priestor na limite projektov svojho plánu, formulár nového projektu to povie ešte pred vyplnením a ponúkne odkaz na Plán a využitie. Pri využití plánu hláška „Limit je minutý“ dodá, že ho zvýši vyšší plán.
- Konzola potvrdí zmenu roly, odobratie člena, odchod z priestoru aj odhlásenie zo všetkých zariadení. Kto otvorí priestor, do ktorého už nepatrí, dozvie sa prečo namiesto chyby 404.
- Položky prenesené importom (napríklad z Fideru) už nezaplavia „Bez odpovede“ svojou starou históriou. Čakanie sa počíta až od toho, čo sa na nich stane po importe.
