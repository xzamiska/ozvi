---
date: 2026-12-08
breaking: false
---
### Pre všetkých
- Známe chyby: keď chyba trápi viac ľudí, tím ju v časti „Pre tím“ zverejní pod vlastným názvom a s krátkou poznámkou (napríklad ako ju zatiaľ obísť). Zákazníci ju uvidia v Chybách a pri písaní hlásenia, kliknú „Mám ten istý problém“ a ich hlásenie sa rovno pripojí. Keď chybu opravíte, dostanú e-mail všetci pripojení. Zákazníci nikdy nevidia pôvodné hlásenie, jeho prílohy ani technické údaje, len text, ktorý tím napísal. Funguje to aj vo widgete: keď zákazník v aplikácii píše, čo nefunguje, ponúkne mu známe chyby s podobným názvom a jeho hlásenie aj so screenshotom sa pripojí jedným klikom.
- AI preklady lepšie trafia význam krátkych textov: model vie, na ktorom boarde príspevok je, a pri komentári aj nápad, na ktorý odpovedá. „Áno, prosím“ pod nápadom „Export faktúr do CSV“ sa tak preloží v správnom zmysle.
- Tím môže nový štítok založiť priamo v zozname alebo v detaile: do výberu štítkov napíše názov a klikne „Vytvoriť štítok“. Nový štítok vidí len tím, kým ho admin v nastaveniach nespraví verejným. Výber ostane otvorený, kým neoznačíte všetky štítky, a čiarkované „Štítok“ sa v riadku zoznamu ukáže až pri prejdení myšou alebo pri výbere riadku (na dotykových zariadeniach stále).
- Hromadné úpravy v zozname vedia vybraným záznamom naraz pridať alebo odobrať štítok. Tlačidlo povie, čo urobí („Pridať štítok“), a hláška, koľkých záznamov sa to týkalo.
- Zákazníci aj tím si v „Moje údaje“ nastavia meno, ktoré ostatní vidia pri ich nápadoch, komentároch a v histórii. Ak meno posiela vaša aplikácia cez SSO, platí jej meno a v „Moje údaje“ sa nedá prepísať. Bez mena ostatní vidia „Používateľ“, nikdy e-mailovú adresu.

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
- V ukážke na ozvi.io/demo je panel „Toto by dostal tím“ vľavo (na telefóne pod aplikáciou), takže ho po odoslaní hlásenia už neprekryje poďakovanie widgetu.
- Obchodné podmienky, zásady ochrany súkromia a zmluva o spracúvaní existujú len po slovensky. Kto na ne príde z inej jazykovej verzie webu, uvidí hore vo svojom jazyku, že dokument je len v slovenčine a záväzné je slovenské znenie.
- Blog je len po anglicky; odkaz v pätičke to na ostatných jazykových verziách webu hovorí („Blog (v angličtine)“).
- Porovnania s konkurenciou na telefóne: tabuľka hovorí, že stĺpec konkurenta je ďalej vpravo, pravý okraj je pri posúvaní zatienený a názvy funkcií ostávajú na mieste.
- „Vezmem si to“ v detaile hlásenia už nevyzerá ako obyčajný text, je to tlačidlo ako ostatné akcie tímu.
- Lišta hromadných úprav používa rovnaké rozbaľovacie výbery ako zvyšok boardu a na telefóne zaberie dva riadky namiesto štyroch.
- „Moje údaje“ pre tím jasnejšie: „Všetky e-maily“ je hlavný vypínač, „Tímové upozornenia“ hovoria, čo chodí navyše členom tímu. Denný súhrn uvádza aj časové pásmo („o 8:00 (stredoeurópsky čas)“) a nastavenia sa ukladajú výrazným tlačidlom „Uložiť upozornenia“.
- Zmazanie projektu aj priestoru sa potvrdzuje rovnako: v okne napíšete názov, ktorý je zobrazený tučným písmom. Projekt sa už nepotvrdzuje adresou boardu.
- Poďakovanie za platbu a potvrdenie zmeny plánu sa v Pláne a využití ukážu len raz. Po obnovení stránky alebo pri ďalšej návšteve sa už neopakujú.
- Vlastníci priestoru dostanú e-mail, keď platba za plán neprejde, keď sa predplatné zruší (aj s dátumom, dokedy plán platí) a keď priestor prejde na plán Free. Tieto e-maily uvidíte aj v Doručovaní.
- Doručovanie v konzole ukazuje aj pozvánky do priestoru a prihlasovacie kódy (komu a kedy odišli, nikdy samotný kód ani odkaz). Pri konzolových kódoch len pre členov a pozvaných ľudí priestoru.
- Upozornenia, že priestor minul 80 % alebo celý mesačný limit e-mailov či prekladov, sú tiež v Doručovaní, a zlyhané e-maily priestoru sa rátajú do čísla pri Doručovaní.
- Preklad komentára, ktorý niekto zmazal práve počas prekladania, sa už neuloží.
- Pri zakladaní projektu konzola upozorní, ak už v priestore je projekt s rovnakým menom (založiť ho môžete, líšia sa adresou).
- Po zmene e-mailu účtu ukazuje menu v hlavičke konzoly hneď novú adresu, nie starú.
- Keď prvý projekt založí aj nový priestor, konzola povie, že priestor dostal meno podľa projektu, a odkáže na nastavenia priestoru, kde ho premenujete.
- V Pláne a využití už odznak Ozvi na pláne Free nevyzerá ako výhoda: Free má pri ňom pomlčku namiesto fajky a platené plány uvádzajú, že board je bez odznaku.
- Prechod na Free sa v Pláne a využití volá všade rovnako, „Zrušiť predplatné“: na tlačidle, v potvrdení, v hláške aj v e-maile.
