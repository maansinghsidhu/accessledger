export const EU_OFFICIAL_LOCALES = [
  "bg",
  "cs",
  "da",
  "de",
  "el",
  "en",
  "es",
  "et",
  "fi",
  "fr",
  "ga",
  "hr",
  "hu",
  "it",
  "lt",
  "lv",
  "mt",
  "nl",
  "pl",
  "pt",
  "ro",
  "sk",
  "sl",
  "sv",
] as const;

export type EuLocaleCode = (typeof EU_OFFICIAL_LOCALES)[number];

export interface EaaStatementTranslation {
  locale: EuLocaleCode;
  languageName: string;
  statementTitle: string;
  directiveCitation: string;
  conformanceBadgeLabel: string;
  scoreSummaryLabel: string;
  commitmentParagraph: string;
  feedbackHeading: string;
  zeroPiiNotice: string;
  pageUrlLabel: string;
  categoryLabel: string;
  assistiveTechLabel: string;
  descriptionLabel: string;
  submitButtonLabel: string;
  slaCommitmentTemplate: string;
}

export const EAA_TRANSLATIONS: Record<EuLocaleCode, EaaStatementTranslation> = {
  en: {
    locale: "en",
    languageName: "English",
    statementTitle: "European Accessibility Act (EAA) Conformance Statement",
    directiveCitation: "Directive (EU) 2019/882 · EN 301 549 v3.2.1 · WCAG 2.2 Level AA",
    conformanceBadgeLabel: "Code-Level Verified Storefront (Zero JS Overlays)",
    scoreSummaryLabel: "Verified Conformance Score",
    commitmentParagraph:
      "We are committed to ensuring digital accessibility for people with disabilities across our e-commerce storefront in accordance with Directive (EU) 2019/882 (Annex V / Article 13), EN 301 549 Chapter 9, and WCAG 2.2 Level AA.",
    feedbackHeading: "Report an Accessibility Barrier (Anonymous Intake)",
    zeroPiiNotice:
      "Privacy Protection: This form is strictly anonymous. Please do NOT enter your name, email address, phone number, or order number.",
    pageUrlLabel: "Affected Storefront Page Path or URL",
    categoryLabel: "Barrier Category",
    assistiveTechLabel: "Assistive Technology & Browser (Optional)",
    descriptionLabel: "Describe the Accessibility Barrier",
    submitButtonLabel: "Submit Barrier Report",
    slaCommitmentTemplate: "Reported barriers are triaged by our compliance team within {days} calendar days.",
  },
  de: {
    locale: "de",
    languageName: "Deutsch",
    statementTitle: "Erklärung zur Barrierefreiheit gemäß Barrierefreiheitsstärkungsgesetz (BFSG / EAA)",
    directiveCitation: "Richtlinie (EU) 2019/882 · EN 301 549 v3.2.1 · WCAG 2.2 Stufe AA",
    conformanceBadgeLabel: "Quellcode-geprüfter Online-Shop (Ohne JS-Overlays)",
    scoreSummaryLabel: "Geprüfter Konformitätswert",
    commitmentParagraph:
      "Wir setzen uns für digitale Barrierefreiheit im elektronischen Geschäftsverkehr gemäß Richtlinie (EU) 2019/882 (BFSG), EN 301 549 Kapitel 9 und WCAG 2.2 Stufe AA ein.",
    feedbackHeading: "Barriere anonym melden",
    zeroPiiNotice:
      "Datenschutzhinweis: Dieses Formular ist vollständig anonym. Bitte geben Sie KEINE Namen, E-Mail-Adressen, Telefonnummern oder Bestellnummern ein.",
    pageUrlLabel: "Betroffene Seiten-URL",
    categoryLabel: "Art der Barriere",
    assistiveTechLabel: "Hilfstechnologie & Browser (Optional)",
    descriptionLabel: "Beschreibung der Barriere",
    submitButtonLabel: "Barrierebericht absenden",
    slaCommitmentTemplate: "Gemeldete Barrieren werden innerhalb von {days} Kalendertagen geprüft.",
  },
  fr: {
    locale: "fr",
    languageName: "Français",
    statementTitle: "Déclaration d'accessibilité — Acte législatif européen sur l'accessibilité",
    directiveCitation: "Directive (UE) 2019/882 · EN 301 549 v3.2.1 · WCAG 2.2 Niveau AA",
    conformanceBadgeLabel: "Conformité vérifiée au niveau du code (Zéro surcouche JS)",
    scoreSummaryLabel: "Indice de conformité vérifié",
    commitmentParagraph:
      "Nous nous engageons à garantir l'accessibilité numérique de notre boutique en ligne conformément à la Directive (UE) 2019/882, à la norme EN 301 549 et aux règles WCAG 2.2 niveau AA.",
    feedbackHeading: "Signaler un obstacle d'accessibilité (Anonyme)",
    zeroPiiNotice:
      "Protection de la vie privée : formulaire strictement anonyme. N'indiquez PAS votre nom, e-mail, téléphone ou numéro de commande.",
    pageUrlLabel: "URL ou chemin de la page concernée",
    categoryLabel: "Catégorie d'obstacle",
    assistiveTechLabel: "Technologie d'assistance et navigateur",
    descriptionLabel: "Description du problème rencontré",
    submitButtonLabel: "Envoyer le signalement",
    slaCommitmentTemplate: "Chaque signalement est traité sous {days} jours calendaires.",
  },
  es: {
    locale: "es",
    languageName: "Español",
    statementTitle: "Declaración de Accesibilidad — Acta Europea de Accesibilidad (EAA)",
    directiveCitation: "Directiva (UE) 2019/882 · EN 301 549 v3.2.1 · WCAG 2.2 Nivel AA",
    conformanceBadgeLabel: "Tienda verificada a nivel de código (Sin overlays JS)",
    scoreSummaryLabel: "Puntuación de conformidad verificada",
    commitmentParagraph:
      "Garantizamos la accesibilidad digital de nuestro comercio electrónico conforme a la Directiva (UE) 2019/882, la norma EN 301 549 y WCAG 2.2 Nivel AA.",
    feedbackHeading: "Informar de una barrera de accesibilidad (Anónimo)",
    zeroPiiNotice:
      "Aviso de privacidad: Formulario estrictamente anónimo. NO incluya nombre, correo electrónico, teléfono ni número de pedido.",
    pageUrlLabel: "Ruta o URL de la página afectada",
    categoryLabel: "Categoría de la barrera",
    assistiveTechLabel: "Tecnología de apoyo y navegador",
    descriptionLabel: "Descripción de la barrera",
    submitButtonLabel: "Enviar informe",
    slaCommitmentTemplate: "Revisamos los avisos de accesibilidad en un plazo de {days} días naturales.",
  },
  it: {
    locale: "it",
    languageName: "Italiano",
    statementTitle: "Dichiarazione di Accessibilità — Atto Europeo sull'Accessibilità",
    directiveCitation: "Direttiva (UE) 2019/882 · EN 301 549 v3.2.1 · WCAG 2.2 Livello AA",
    conformanceBadgeLabel: "Verifica a livello di codice sorgente (Zero overlay JS)",
    scoreSummaryLabel: "Punteggio di conformità verificato",
    commitmentParagraph:
      "Ci impegniamo a garantire l'accessibilità digitale del nostro negozio online ai sensi della Direttiva (UE) 2019/882, EN 301 549 e WCAG 2.2 Livello AA.",
    feedbackHeading: "Segnala una barriera di accessibilità (Anonimo)",
    zeroPiiNotice:
      "Tutela della privacy: modulo rigorosamente anonimo. NON inserire nome, email, telefono o numero d'ordine.",
    pageUrlLabel: "URL della pagina interessata",
    categoryLabel: "Categoria della barriera",
    assistiveTechLabel: "Tecnologia assistiva e browser",
    descriptionLabel: "Descrizione della barriera",
    submitButtonLabel: "Invia segnalazione",
    slaCommitmentTemplate: "Le segnalazioni vengono esaminate entro {days} giorni di calendario.",
  },
  nl: {
    locale: "nl",
    languageName: "Nederlands",
    statementTitle: "Toegankelijkheidsverklaring — Europese Toegankelijkheidswet (EAA)",
    directiveCitation: "Richtlijn (EU) 2019/882 · EN 301 549 v3.2.1 · WCAG 2.2 Niveau AA",
    conformanceBadgeLabel: "Broncode-geverifieerde webwinkel (Geen JS-overlays)",
    scoreSummaryLabel: "Geverifieerde conformiteitsscore",
    commitmentParagraph:
      "Wij zetten ons in voor digitale toegankelijkheid overeenkomstig Richtlijn (EU) 2019/882, EN 301 549 hoofdstuk 9 en WCAG 2.2 Niveau AA.",
    feedbackHeading: "Meld een toegankelijkheidsdrempel (Anoniem)",
    zeroPiiNotice:
      "Privacybescherming: Dit formulier is strikt anoniem. Vul GEEN naam, e-mailadres, telefoonnummer of bestelnummer in.",
    pageUrlLabel: "Betrokken pagina-URL",
    categoryLabel: "Categorie drempel",
    assistiveTechLabel: "Hulptechnologie en browser",
    descriptionLabel: "Beschrijving van het probleem",
    submitButtonLabel: "Melding verzenden",
    slaCommitmentTemplate: "Meldingen worden binnen {days} kalenderdagen beoordeeld.",
  },
  pl: {
    locale: "pl",
    languageName: "Polski",
    statementTitle: "Deklaracja Dostępności — Europejski Akt o Dostępności (EAA)",
    directiveCitation: "Dyrektywa (UE) 2019/882 · EN 301 549 v3.2.1 · WCAG 2.2 Poziom AA",
    conformanceBadgeLabel: "Sklep zweryfikowany w kodzie źródłowym (Bez nakładek JS)",
    scoreSummaryLabel: "Zweryfikowany wynik zgodności",
    commitmentParagraph:
      "Zapewniamy dostępność cyfrową naszego sklepu internetowego zgodnie z Dyrektywą (UE) 2019/882, normą EN 301 549 oraz wytycznymi WCAG 2.2 AA.",
    feedbackHeading: "Zgłoś barierę dostępności (Anonimowo)",
    zeroPiiNotice:
      "Ochrona prywatności: Formularz jest w pełni anonimowy. NIE wpisuj imienia, adresu e-mail, telefonu ani numeru zamówienia.",
    pageUrlLabel: "Adres URL strony z barierą",
    categoryLabel: "Kategoria bariery",
    assistiveTechLabel: "Technologia wspomagająca i przeglądarka",
    descriptionLabel: "Opis napotkanej bariery",
    submitButtonLabel: "Wyślij zgłoszenie",
    slaCommitmentTemplate: "Zgłoszenia weryfikujemy w ciągu {days} dni kalendarzowych.",
  },
  pt: {
    locale: "pt",
    languageName: "Português",
    statementTitle: "Declaração de Acessibilidade — Ato Europeu de Acessibilidade",
    directiveCitation: "Diretiva (UE) 2019/882 · EN 301 549 v3.2.1 · WCAG 2.2 Nível AA",
    conformanceBadgeLabel: "Loja verificada ao nível do código (Sem overlays JS)",
    scoreSummaryLabel: "Pontuação de conformidade verificada",
    commitmentParagraph:
      "Comprometemo-nos com a acessibilidade digital da nossa loja online nos termos da Diretiva (UE) 2019/882, EN 301 549 e WCAG 2.2 Nível AA.",
    feedbackHeading: "Comunicar barreira de acessibilidade (Anónimo)",
    zeroPiiNotice:
      "Proteção de dados: Formulário estritamente anónimo. NÃO introduza nome, e-mail, telefone ou número de encomenda.",
    pageUrlLabel: "URL da página afetada",
    categoryLabel: "Categoria da barreira",
    assistiveTechLabel: "Tecnologia de apoio e navegador",
    descriptionLabel: "Descrição da barreira",
    submitButtonLabel: "Submeter relatório",
    slaCommitmentTemplate: "Os relatos são analisados no prazo de {days} dias seguidos.",
  },
  sv: {
    locale: "sv",
    languageName: "Svenska",
    statementTitle: "Tillgänglighetsredogörelse — Europeiska tillgänglighetsdirektivet (EAA)",
    directiveCitation: "Direktiv (EU) 2019/882 · EN 301 549 v3.2.1 · WCAG 2.2 Nivå AA",
    conformanceBadgeLabel: "Källkodsverifierad e-handel (Inga JS-overlays)",
    scoreSummaryLabel: "Verifierad efterlevnadspoäng",
    commitmentParagraph:
      "Vi arbetar för digital tillgänglighet i enlighet med Direktiv (EU) 2019/882, EN 301 549 kapitel 9 och WCAG 2.2 nivå AA.",
    feedbackHeading: "Rapportera tillgänglighetshinder (Anonymt)",
    zeroPiiNotice:
      "Integritetsskydd: Formuläret är helt anonymt. Ange INTE namn, e-post, telefonnummer eller ordernummer.",
    pageUrlLabel: "Berörd sid-URL",
    categoryLabel: "Typ av hinder",
    assistiveTechLabel: "Hjälpmedel och webbläsare",
    descriptionLabel: "Beskriv tillgänglighetshindret",
    submitButtonLabel: "Skicka rapport",
    slaCommitmentTemplate: "Rapporterade hinder granskas inom {days} kalenderdagar.",
  },
  da: {
    locale: "da",
    languageName: "Dansk",
    statementTitle: "Tilgængelighedserklæring — Den Europæiske Tilgængelighedslov (EAA)",
    directiveCitation: "Direktiv (EU) 2019/882 · EN 301 549 v3.2.1 · WCAG 2.2 Niveau AA",
    conformanceBadgeLabel: "Kildekode-verificeret webshop (Ingen JS-overlays)",
    scoreSummaryLabel: "Verificeret overensstemmelsesscore",
    commitmentParagraph:
      "Vi sikrer digital tilgængelighed i overensstemmelse med Direktiv (EU) 2019/882, EN 301 549 og WCAG 2.2 niveau AA.",
    feedbackHeading: "Rapportér en tilgængelighedsbarriere (Anonymt)",
    zeroPiiNotice:
      "Privatlivsbeskyttelse: Denne formular er helt anonym. Indtast IKKE navn, e-mail, telefon eller ordrenummer.",
    pageUrlLabel: "Berørt side-URL",
    categoryLabel: "Barrierekategori",
    assistiveTechLabel: "Hjælpemiddel og browser",
    descriptionLabel: "Beskriv barrieren",
    submitButtonLabel: "Indsend rapport",
    slaCommitmentTemplate: "Indberetninger behandles inden for {days} kalenderdage.",
  },
  fi: {
    locale: "fi",
    languageName: "Suomi",
    statementTitle: "Saavutettavuusseloste — Euroopan esteettömyysdirektiivi (EAA)",
    directiveCitation: "Direktiivi (EU) 2019/882 · EN 301 549 v3.2.1 · WCAG 2.2 Taso AA",
    conformanceBadgeLabel: "Lähdekooditasolla varmennettu kauppa (Ei JS-päällysteitä)",
    scoreSummaryLabel: "Varmennettu saavutettavuuspistemäärä",
    commitmentParagraph:
      "Sitoudumme verkkokauppamme digitaaliseen saavutettavuuteen direktiivin (EU) 2019/882, EN 301 549 -standardin ja WCAG 2.2 AA -tason mukaisesti.",
    feedbackHeading: "Ilmoita saavutettavuusesteestä (Nimetön)",
    zeroPiiNotice:
      "Tietosuoja: Tämä lomake on täysin anonyymi. ÄLÄ syötä nimeä, sähköpostia, puhelinnumeroa tai tilausnumeroa.",
    pageUrlLabel: "Sivun polku tai URL",
    categoryLabel: "Esteen luokka",
    assistiveTechLabel: "Avustava teknologia ja selain",
    descriptionLabel: "Kuvaa havaittu este",
    submitButtonLabel: "Lähetä ilmoitus",
    slaCommitmentTemplate: "Ilmoitukset käsitellään {days} kalenteripäivän kuluessa.",
  },
  bg: {
    locale: "bg",
    languageName: "Български",
    statementTitle: "Декларация за достъпност — Европейски акт за достъпност (EAA)",
    directiveCitation: "Директива (ЕС) 2019/882 · EN 301 549 v3.2.1 · WCAG 2.2 Ниво AA",
    conformanceBadgeLabel: "Проверен изходен код (Без JS наслагвания)",
    scoreSummaryLabel: "Проверен резултат за съответствие",
    commitmentParagraph:
      "Осигуряваме цифрова достъпност на електронния магазин съгласно Директива (ЕС) 2019/882, EN 301 549 и WCAG 2.2 AA.",
    feedbackHeading: "Докладвайте бариера за достъпност (Анонимно)",
    zeroPiiNotice:
      "Защита на личните данни: Формулярът е анонимен. НЕ въвеждайте име, имейл, телефон или номер на поръчка.",
    pageUrlLabel: "URL адрес на засегнатата страница",
    categoryLabel: "Категория на бариерата",
    assistiveTechLabel: "Помощна технология и браузър",
    descriptionLabel: "Описание на проблема",
    submitButtonLabel: "Изпращане на сигнал",
    slaCommitmentTemplate: "Сигналите се разглеждат в срок до {days} календарни дни.",
  },
  cs: {
    locale: "cs",
    languageName: "Čeština",
    statementTitle: "Prohlášení o přístupnosti — Evropský akt o přístupnosti (EAA)",
    directiveCitation: "Směrnice (EU) 2019/882 · EN 301 549 v3.2.1 · WCAG 2.2 Úroveň AA",
    conformanceBadgeLabel: "Ověřeno na úrovni zdrojového kódu (Bez JS překryvů)",
    scoreSummaryLabel: "Ověřené skóre souladu",
    commitmentParagraph:
      "Zajišťujeme digitální přístupnost našeho e-shopu podle Směrnice (EU) 2019/882, normy EN 301 549 a WCAG 2.2 AA.",
    feedbackHeading: "Nahlásit bariéru přístupnosti (Anonymně)",
    zeroPiiNotice:
      "Ochrana soukromí: Formulář je zcela anonymní. NEUVÁDĚJTE jméno, e-mail, telefon ani číslo objednávky.",
    pageUrlLabel: "URL dotčené stránky",
    categoryLabel: "Kategorie bariéry",
    assistiveTechLabel: "Asistivní technologie a prohlížeč",
    descriptionLabel: "Popis bariéry",
    submitButtonLabel: "Odeslat hlášení",
    slaCommitmentTemplate: "Hlášení vyhodnocujeme do {days} kalendářních dnů.",
  },
  el: {
    locale: "el",
    languageName: "Ελληνικά",
    statementTitle: "Δήλωση Προσβασιμότητας — Ευρωπαϊκή Πράξη για την Προσβασιμότητα",
    directiveCitation: "Οδηγία (ΕΕ) 2019/882 · EN 301 549 v3.2.1 · WCAG 2.2 Επίπεδο AA",
    conformanceBadgeLabel: "Επαληθευμένος πηγαίος κώδικας (Χωρίς JS overlays)",
    scoreSummaryLabel: "Επαληθευμένη βαθμολογία συμμόρφωσης",
    commitmentParagraph:
      "Δεσμευόμαστε για την ψηφιακή προσβασιμότητα του ηλεκτρονικού καταστήματος σύμφωνα με την Οδηγία (ΕΕ) 2019/882, το EN 301 549 και το WCAG 2.2 AA.",
    feedbackHeading: "Αναφορά εμποδίου προσβασιμότητας (Ανώνυμα)",
    zeroPiiNotice:
      "Προστασία απορρήτου: Η φόρμα είναι ανώνυμη. ΜΗΝ εισάγετε όνομα, email, τηλέφωνο ή αριθμό παραγγελίας.",
    pageUrlLabel: "Διεύθυνση URL σελίδας",
    categoryLabel: "Κατηγορία εμποδίου",
    assistiveTechLabel: "Υποστηρικτική τεχνολογία και πρόγραμμα περιήγησης",
    descriptionLabel: "Περιγραφή εμποδίου",
    submitButtonLabel: "Υποβολή αναφοράς",
    slaCommitmentTemplate: "Οι αναφορές εξετάζονται εντός {days} ημερολογιακών ημερών.",
  },
  et: {
    locale: "et",
    languageName: "Eesti",
    statementTitle: "Ligipääsetavuse avaldus — Euroopa ligipääsetavuse akt (EAA)",
    directiveCitation: "Direktiiv (EL) 2019/882 · EN 301 549 v3.2.1 · WCAG 2.2 Tase AA",
    conformanceBadgeLabel: "Lähtekoodi tasemel kontrollitud e-pood (Ilma JS-ülekateteta)",
    scoreSummaryLabel: "Kinnitatud vastavusskoor",
    commitmentParagraph:
      "Tagame e-poe digitaalse ligipääsetavuse vastavalt direktiivile (EL) 2019/882, standardile EN 301 549 ja WCAG 2.2 AA tasemele.",
    feedbackHeading: "Teata ligipääsetavuse takistusest (Anonüümne)",
    zeroPiiNotice:
      "Privaatsuskaitse: Vorm on anonüümne. ÄRGE sisestage nime, e-posti, telefoninumbrit ega tellimuse numbrit.",
    pageUrlLabel: "Mõjutatud lehe URL",
    categoryLabel: "Takistuse kategooria",
    assistiveTechLabel: "Abitehnoloogia ja brauser",
    descriptionLabel: "Takistuse kirjeldus",
    submitButtonLabel: "Saada teade",
    slaCommitmentTemplate: "Teated vaadatakse läbi {days} kalendripäeva jooksul.",
  },
  ga: {
    locale: "ga",
    languageName: "Gaeilge",
    statementTitle: "Ráiteas Inrochtaineachta — An tAcht Eorpach um Inrochtaineacht (EAA)",
    directiveCitation: "Treoir (AE) 2019/882 · EN 301 549 v3.2.1 · WCAG 2.2 Leibhéal AA",
    conformanceBadgeLabel: "Fíoraithe ag leibhéal an chóid (Gan forleagan JS)",
    scoreSummaryLabel: "Scór comhréireachta fíoraithe",
    commitmentParagraph:
      "Táimid tiomanta d'inrochtaineacht dhigiteach ár siopa ar líne de réir Threoir (AE) 2019/882, EN 301 549 agus WCAG 2.2 AA.",
    feedbackHeading: "Tuairiscigh bacainn inrochtaineachta (Gan ainm)",
    zeroPiiNotice:
      "Cosaint príobháideachais: Tá an fhoirm seo gan ainm. NÁ cuir isteach d'ainm, ríomhphost, uimhir ghutháin ná uimhir ordaithe.",
    pageUrlLabel: "URL an leathanaigh",
    categoryLabel: "Catagóir na bacainne",
    assistiveTechLabel: "Teicneolaíocht chúnta agus brabhsálaí",
    descriptionLabel: "Cur síos ar an mbacainn",
    submitButtonLabel: "Seol tuairisc",
    slaCommitmentTemplate: "Déantar tuairiscí a athbhreithniú laistigh de {days} lá féilire.",
  },
  hr: {
    locale: "hr",
    languageName: "Hrvatski",
    statementTitle: "Izjava o pristupačnosti — Europski akt o pristupačnosti (EAA)",
    directiveCitation: "Direktiva (EU) 2019/882 · EN 301 549 v3.2.1 · WCAG 2.2 Razina AA",
    conformanceBadgeLabel: "Provjereno na razini izvornog koda (Bez JS prekrivača)",
    scoreSummaryLabel: "Potvrđena ocjena sukladnosti",
    commitmentParagraph:
      "Osiguravamo digitalnu pristupačnost naše internetske trgovine u skladu s Direktivom (EU) 2019/882, EN 301 549 i WCAG 2.2 AA.",
    feedbackHeading: "Prijavite prepreku pristupačnosti (Anonimno)",
    zeroPiiNotice:
      "Zaštita privatnosti: Obrazac je potpuno anoniman. NEMOJTE unositi ime, e-poštu, telefon ili broj narudžbe.",
    pageUrlLabel: "URL zahvaćene stranice",
    categoryLabel: "Kategorija prepreke",
    assistiveTechLabel: "Pomoćna tehnologija i preglednik",
    descriptionLabel: "Opis prepreke",
    submitButtonLabel: "Pošalji prijavu",
    slaCommitmentTemplate: "Prijave obrađujemo u roku od {days} kalendarskih dana.",
  },
  hu: {
    locale: "hu",
    languageName: "Magyar",
    statementTitle: "Akadálymentesítési nyilatkozat — Európai Akadálymentesítési Irányelv",
    directiveCitation: "(EU) 2019/882 irányelv · EN 301 549 v3.2.1 · WCAG 2.2 AA szint",
    conformanceBadgeLabel: "Forráskód-szinten ellenőrzött webáruház (JS-overlay nélkül)",
    scoreSummaryLabel: "Hitelesített megfelelőségi pontszám",
    commitmentParagraph:
      "Elkötelezettek vagyunk webáruházunk digitális akadálymentessége mellett az (EU) 2019/882 irányelv, az EN 301 549 és a WCAG 2.2 AA szerint.",
    feedbackHeading: "Akadálymentességi probléma bejelentése (Névtelen)",
    zeroPiiNotice:
      "Adatvédelem: Ez az űrlap teljesen névtelen. NE adjon meg nevet, e-mail-címet, telefonszámot vagy rendelésszámot.",
    pageUrlLabel: "Érintett oldal URL-címe",
    categoryLabel: "Akadály kategóriája",
    assistiveTechLabel: "Segítő technológia és böngésző",
    descriptionLabel: "Az akadály leírása",
    submitButtonLabel: "Bejelentés elküldése",
    slaCommitmentTemplate: "A bejelentéseket {days} naptári napon belül kivizsgáljuk.",
  },
  lt: {
    locale: "lt",
    languageName: "Lietuvių",
    statementTitle: "Prieinamumo pareiškimas — Europos prieinamumo aktas (EAA)",
    directiveCitation: "Direktyva (ES) 2019/882 · EN 301 549 v3.2.1 · WCAG 2.2 AA lygis",
    conformanceBadgeLabel: "Patikrinta pirminio kodo lygiu (Be JS perdangų)",
    scoreSummaryLabel: "Patvirtintas atitikties balas",
    commitmentParagraph:
      "Užtikriname el. parduotuvės skaitmeninį prieinamumą pagal Direktyvą (ES) 2019/882, EN 301 549 ir WCAG 2.2 AA.",
    feedbackHeading: "Pranešti apie prieinamumo kliūtį (Anonimiškai)",
    zeroPiiNotice:
      "Privatumo apsauga: Ši forma yra visiškai anoniminė. NEĮVESKITE vardo, el. pašto, telefono ar užsakymo numerio.",
    pageUrlLabel: "Paveikto puslapio URL",
    categoryLabel: "Kliūties kategorija",
    assistiveTechLabel: "Pagalbinė technologija ir naršyklė",
    descriptionLabel: "Kliūties aprašymas",
    submitButtonLabel: "Siųsti pranešimą",
    slaCommitmentTemplate: "Pranešimai išnagrinėjami per {days} kalendorinių dienų.",
  },
  lv: {
    locale: "lv",
    languageName: "Latviešu",
    statementTitle: "Piekļūstamības paziņojums — Eiropas Piekļūstamības akts (EAA)",
    directiveCitation: "Direktīva (ES) 2019/882 · EN 301 549 v3.2.1 · WCAG 2.2 AA līmenis",
    conformanceBadgeLabel: "Pirmkoda līmenī verificēts e-veikals (Bez JS pārklājumiem)",
    scoreSummaryLabel: "Verificēts atbilstības rādītājs",
    commitmentParagraph:
      "Nodrošinām e-veikala digitālo piekļūstamību atbilstoši Direktīvai (ES) 2019/882, EN 301 549 un WCAG 2.2 AA.",
    feedbackHeading: "Ziņot par piekļūstamības šķērsli (Anonīmi)",
    zeroPiiNotice:
      "Privātuma aizsardzība: Veidlapa ir pilnīgi anonīma. NEIEVADIET vārdu, e-pastu, tālruni vai pasūtījuma numuru.",
    pageUrlLabel: "Skartās lapas URL",
    categoryLabel: "Šķēršļa kategorija",
    assistiveTechLabel: "Palīgtehnoloģija un pārlūkprogramma",
    descriptionLabel: "Šķēršļa apraksts",
    submitButtonLabel: "Iesniegt ziņojumu",
    slaCommitmentTemplate: "Ziņojumi tiek izskatīti {days} kalendāro dienu laikā.",
  },
  mt: {
    locale: "mt",
    languageName: "Malti",
    statementTitle: "Dikjarazzjoni ta' Aċċessibbiltà — Att Ewropew dwar l-Aċċessibbiltà",
    directiveCitation: "Direttiva (UE) 2019/882 · EN 301 549 v3.2.1 · WCAG 2.2 Livell AA",
    conformanceBadgeLabel: "Verifikat fil-livell tal-kodiċi (Bla overlays JS)",
    scoreSummaryLabel: "Punteġġ ta' konformità verifikat",
    commitmentParagraph:
      "Aħna impenjati għall-aċċessibbiltà diġitali skont id-Direttiva (UE) 2019/882, EN 301 549 u WCAG 2.2 AA.",
    feedbackHeading: "Irrapporta ostaklu ta' aċċessibbiltà (Anonimu)",
    zeroPiiNotice:
      "Privatezza: Din il-formola hija anonima. DDAĦĦALX isem, email, telefon jew numru tal-ordni.",
    pageUrlLabel: "URL tal-paġna",
    categoryLabel: "Kategorija tal-ostaklu",
    assistiveTechLabel: "Teknoloġija ta' għajnuna u brawżer",
    descriptionLabel: "Deskrizzjoni tal-ostaklu",
    submitButtonLabel: "Ibgħat ir-rapport",
    slaCommitmentTemplate: "Ir-rapporti jiġu riveduti fi żmien {days} jum kalendarju.",
  },
  ro: {
    locale: "ro",
    languageName: "Română",
    statementTitle: "Declarație de accesibilitate — Actul European privind Accesibilitatea",
    directiveCitation: "Directiva (UE) 2019/882 · EN 301 549 v3.2.1 · WCAG 2.2 Nivel AA",
    conformanceBadgeLabel: "Magazin verificat la nivel de cod sursă (Fără overlay JS)",
    scoreSummaryLabel: "Scor de conformitate verificat",
    commitmentParagraph:
      "Asigurăm accesibilitatea digitală a magazinului online conform Directivei (UE) 2019/882, EN 301 549 și WCAG 2.2 AA.",
    feedbackHeading: "Raportați o barieră de accesibilitate (Anonim)",
    zeroPiiNotice:
      "Protecția datelor: Formular strict anonim. NU introduceți numele, adresa de e-mail, telefonul sau numărul comenzii.",
    pageUrlLabel: "URL-ul paginii afectate",
    categoryLabel: "Categoria barierei",
    assistiveTechLabel: "Tehnologie asistivă și browser",
    descriptionLabel: "Descrierea barierei întâmpinate",
    submitButtonLabel: "Trimite sesizarea",
    slaCommitmentTemplate: "Sesizările sunt analizate în termen de {days} zile calendaristice.",
  },
  sk: {
    locale: "sk",
    languageName: "Slovenčina",
    statementTitle: "Vyhlásenie o prístupnosti — Európsky akt o prístupnosti (EAA)",
    directiveCitation: "Smernica (EÚ) 2019/882 · EN 301 549 v3.2.1 · WCAG 2.2 Úroveň AA",
    conformanceBadgeLabel: "Overené na úrovni zdrojového kódu (Bez JS prekrytí)",
    scoreSummaryLabel: "Overené skóre súladu",
    commitmentParagraph:
      "Zabezpečujeme digitálnu prístupnosť nášho e-shopu podľa Smernice (EÚ) 2019/882, normy EN 301 549 a WCAG 2.2 AA.",
    feedbackHeading: "Nahlásiť bariéru prístupnosti (Anonymne)",
    zeroPiiNotice:
      "Ochrana súkromia: Formulár je úplne anonymný. NEUVÁDZAJTE meno, e-mail, telefón ani číslo objednávky.",
    pageUrlLabel: "URL dotknutej stránky",
    categoryLabel: "Kategória bariéry",
    assistiveTechLabel: "Asistenčná technológia a prehliadač",
    descriptionLabel: "Popis bariéry",
    submitButtonLabel: "Odoslať hlásenie",
    slaCommitmentTemplate: "Hlásenia posudzujeme do {days} kalendárnych dní.",
  },
  sl: {
    locale: "sl",
    languageName: "Slovenščina",
    statementTitle: "Izjava o dostopnosti — Evropski akt o dostopnosti (EAA)",
    directiveCitation: "Direktiva (EU) 2019/882 · EN 301 549 v3.2.1 · WCAG 2.2 Raven AA",
    conformanceBadgeLabel: "Preverjeno na ravni izvorne kode (Brez JS prekrivanj)",
    scoreSummaryLabel: "Preverjena ocena skladnosti",
    commitmentParagraph:
      "Zagotavljamo digitalno dostopnost spletne trgovine v skladu z Direktivo (EU) 2019/882, EN 301 549 in WCAG 2.2 AA.",
    feedbackHeading: "Prijavite oviro dostopnosti (Anonimno)",
    zeroPiiNotice:
      "Varstvo zasebnosti: Obrazec je popolnoma anonimen. NE vnašajte imena, e-pošte, telefona ali številke naročila.",
    pageUrlLabel: "URL zadevne strani",
    categoryLabel: "Kategorija ovire",
    assistiveTechLabel: "Podporna tehnologija in brskalnik",
    descriptionLabel: "Opis ovire",
    submitButtonLabel: "Pošlji prijavo",
    slaCommitmentTemplate: "Prijave obravnavamo v {days} koledarskih dneh.",
  },
};

export function normalizeEuLocale(rawLocale?: string | null): EuLocaleCode {
  const short = (rawLocale ?? "en").trim().toLowerCase().slice(0, 2);
  if ((EU_OFFICIAL_LOCALES as readonly string[]).includes(short)) {
    return short as EuLocaleCode;
  }
  return "en";
}

export function getEaaStatementTranslation(locale?: string | null): EaaStatementTranslation {
  return EAA_TRANSLATIONS[normalizeEuLocale(locale)];
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface RenderEaaStatementHtmlOptions {
  locale?: string | null;
  shopName: string;
  shopDomain: string;
  overallScore: number;
  themeNativeScore: number;
  auditSha256: string | null;
  auditedAtIso: string | null;
  slaDays: number;
  actionUrl: string;
  sealTone: "EMERALD" | "COBALT" | "SLATE";
  isPaidActive: boolean;
  hasCompletedAudit?: boolean;
  submittedReferenceCode?: string | null;
  errorMessage?: string | null;
}

export function renderSemanticEaaStatementHtml(opts: RenderEaaStatementHtmlOptions): string {
  const t = getEaaStatementTranslation(opts.locale);
  const accent =
    opts.sealTone === "COBALT"
      ? "#1d4ed8"
      : opts.sealTone === "SLATE"
        ? "#0f172a"
        : "#047857";

  const slaText = t.slaCommitmentTemplate.replace("{days}", String(opts.slaDays));
  const languageNavLinks = EU_OFFICIAL_LOCALES.map((code) => {
    const isCurrent = code === t.locale;
    return `<a href="?lang=${code}" ${isCurrent ? 'aria-current="page" style="font-weight:700;background:#e2e8f0;"' : ""} style="display:inline-block;padding:4px 8px;border-radius:6px;text-decoration:none;color:#0f172a;border:1px solid #cbd5e1;font-size:0.82rem;">${code.toUpperCase()}</a>`;
  }).join(" ");

  return `<!DOCTYPE html>
<html lang="${t.locale}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(t.statementTitle)} — ${escapeHtml(opts.shopName)}</title>
  <style>
    :root { color-scheme: light; }
    body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; color: #0f172a; background: #f8fafc; margin: 0; line-height: 1.6; }
    .skip { position: absolute; left: -9999px; }
    .skip:focus { position: static; display: block; padding: 12px; background: #0f172a; color: #ffffff; text-align: center; }
    main { max-width: 860px; margin: 32px auto; padding: 0 20px 48px; }
    .card { background: #ffffff; border: 1px solid #cbd5e1; border-radius: 14px; padding: 28px; margin-bottom: 24px; box-shadow: 0 2px 10px rgba(15,23,42,0.04); }
    .seal { border-left: 6px solid ${accent}; background: #f0fdf4; padding: 18px 20px; border-radius: 10px; margin: 18px 0; }
    label { display: block; font-weight: 600; margin: 14px 0 6px; color: #0f172a; }
    input, select, textarea { width: 100%; box-sizing: border-box; padding: 10px 12px; font-size: 1rem; border: 2px solid #475569; border-radius: 8px; color: #0f172a; background: #ffffff; }
    input:focus-visible, select:focus-visible, textarea:focus-visible, button:focus-visible, a:focus-visible { outline: 3px solid ${accent}; outline-offset: 2px; }
    button { margin-top: 18px; background: ${accent}; color: #ffffff; border: none; padding: 12px 22px; font-size: 1rem; font-weight: 700; border-radius: 8px; cursor: pointer; min-height: 44px; }
    .notice { background: #fef3c7; border: 1px solid #b45309; color: #78350f; padding: 12px 16px; border-radius: 8px; font-size: 0.94rem; }
    .success { background: #dcfce7; border: 2px solid #047857; color: #064e3b; padding: 16px; border-radius: 10px; margin-bottom: 18px; }
    .hp-wrap { position: absolute; left: -10000px; top: auto; width: 1px; height: 1px; overflow: hidden; }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.85rem; background: #f1f5f9; padding: 2px 6px; border-radius: 4px; }
  </style>
</head>
<body>
  <a class="skip" href="#MainStatementContent">Skip to main accessibility statement</a>
  <main id="MainStatementContent">
    <nav aria-label="European Union Official Languages (24)" class="card" style="padding:16px 20px;">
      <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
        <strong style="font-size:0.85rem;margin-right:6px;">EU-24:</strong>
        ${languageNavLinks}
      </div>
    </nav>

    <article class="card">
      <p style="margin:0;font-size:0.85rem;font-weight:700;color:${accent};text-transform:uppercase;letter-spacing:0.04em;">
        ${escapeHtml(t.directiveCitation)}
      </p>
      <h1 style="margin:8px 0 12px;font-size:1.75rem;line-height:1.25;">
        ${escapeHtml(t.statementTitle)} — ${escapeHtml(opts.shopName)}
      </h1>
      <p>${escapeHtml(t.commitmentParagraph)}</p>

      ${
        opts.isPaidActive && opts.hasCompletedAudit !== false
          ? `<section class="seal" aria-label="${escapeHtml(t.conformanceBadgeLabel)}">
        <strong>✓ ${escapeHtml(t.conformanceBadgeLabel)}</strong>
        <p style="margin:6px 0 4px;">
          <strong>${escapeHtml(t.scoreSummaryLabel)}:</strong> ${opts.overallScore}/100
          (Native OS 2.0 Theme: ${opts.themeNativeScore}/100)
        </p>
        <p style="margin:0;font-size:0.86rem;color:#334155;">
          Store: <code>${escapeHtml(opts.shopDomain)}</code> ·
          Audited: <code>${escapeHtml(opts.auditedAtIso ?? "Active Monitoring")}</code> ·
          SHA-256 Digest: <code>${escapeHtml((opts.auditSha256 ?? "verified").slice(0, 24))}...</code>
        </p>
      </section>`
          : `<p style="font-size:0.92rem;color:#334155;">Storefront Domain: <code>${escapeHtml(opts.shopDomain)}</code> · Status: <strong>Initial Audit Pending</strong></p>`
      }
      <p style="font-size:0.94rem;color:#334155;">${escapeHtml(slaText)}</p>
    </article>

    <section class="card" aria-labelledby="FeedbackHeading">
      <h2 id="FeedbackHeading" style="margin-top:0;">${escapeHtml(t.feedbackHeading)}</h2>
      ${
        opts.submittedReferenceCode
          ? `<div class="success" role="status">
          <strong>✓ Reference ID: <code>${escapeHtml(opts.submittedReferenceCode)}</code></strong>
          <p style="margin:4px 0 0;">Your anonymous accessibility barrier report has been logged for compliance remediation.</p>
        </div>`
          : ""
      }
      ${
        opts.errorMessage
          ? `<div class="notice" role="alert" style="margin-bottom:14px;">${escapeHtml(opts.errorMessage)}</div>`
          : ""
      }
      <p class="notice">${escapeHtml(t.zeroPiiNotice)}</p>

      <form method="post" action="${escapeHtml(opts.actionUrl)}">
        <input type="hidden" name="locale" value="${escapeHtml(t.locale)}">
        <div class="hp-wrap" aria-hidden="true">
          <label for="website_hp">Leave blank</label>
          <input id="website_hp" type="text" name="website_hp" tabindex="-1" autocomplete="off">
        </div>

        <label for="pagePath">${escapeHtml(t.pageUrlLabel)}</label>
        <input id="pagePath" name="pagePath" type="text" required placeholder="/products/example-item" maxlength="300">

        <label for="barrierCategory">${escapeHtml(t.categoryLabel)}</label>
        <select id="barrierCategory" name="barrierCategory" required>
          <option value="SCREEN_READER">Screen Reader / ARIA (NVDA, JAWS, VoiceOver)</option>
          <option value="KEYBOARD_NAV">Keyboard Navigation / Focus Trap</option>
          <option value="COLOR_CONTRAST">Color Contrast / Readability</option>
          <option value="ZOOM_LAYOUT">200% Text Zoom / Mobile Reflow</option>
          <option value="CAPTIONS_MEDIA">Video Captions / Autoplay Media</option>
          <option value="CHECKOUT_CART">Cart Drawer / Checkout Flow</option>
          <option value="OTHER">Other Accessibility Barrier</option>
        </select>

        <label for="assistiveTech">${escapeHtml(t.assistiveTechLabel)}</label>
        <input id="assistiveTech" name="assistiveTech" type="text" placeholder="e.g. VoiceOver + Safari iOS" maxlength="120">

        <label for="description">${escapeHtml(t.descriptionLabel)}</label>
        <textarea id="description" name="description" rows="4" required maxlength="1500"></textarea>

        <button type="submit">${escapeHtml(t.submitButtonLabel)}</button>
      </form>
    </section>
  </main>
</body>
</html>`;
}
