import { describe, expect, it } from "vitest";

import { parseTitleDates } from "./parse-title-dates";

const WEDNESDAY = "2026-03-18";

/** [text, title, date], read on Wednesday 18 March 2026 or the day given. */
type Case = [text: string, title: string, date: string, today?: string];

const planned = (cases: Case[]) =>
  it.each(cases)("%s", (text, title, date, today = WEDNESDAY) => {
    expect(parseTitleDates(text, today)).toMatchObject({
      title,
      plannedOn: date,
      dueOn: null,
    });
  });

const due = (cases: Case[]) =>
  it.each(cases)("%s", (text, title, date, today = WEDNESDAY) => {
    expect(parseTitleDates(text, today)).toMatchObject({
      title,
      plannedOn: null,
      dueOn: date,
    });
  });

const nothing = (texts: string[], today = WEDNESDAY) =>
  it.each(texts)("%s", (text) => {
    expect(parseTitleDates(text, today)).toEqual({
      title: text,
      plannedOn: null,
      dueOn: null,
      matches: [],
    });
  });

describe("relative days", () => {
  planned([
    ["appeler Paul aujourd'hui", "appeler Paul", "2026-03-18"],
    ["appeler Paul aujourd’hui", "appeler Paul", "2026-03-18"],
    ["appeler Paul auj.", "appeler Paul", "2026-03-18"],
    ["appeler Paul demain", "appeler Paul", "2026-03-19"],
    ["appeler demain Paul", "appeler Paul", "2026-03-19"],
    ["appeler Paul après-demain", "appeler Paul", "2026-03-20"],
    ["appeler Paul apres demain", "appeler Paul", "2026-03-20"],
    ["appeler Paul dans 3 jours", "appeler Paul", "2026-03-21"],
    ["appeler Paul dans 3j", "appeler Paul", "2026-03-21"],
    ["appeler Paul dans trois jours", "appeler Paul", "2026-03-21"],
    ["appeler Paul dans 15 jours", "appeler Paul", "2026-04-02"],
    ["appeler Paul dans une semaine", "appeler Paul", "2026-03-25"],
    ["appeler Paul dans 2 mois", "appeler Paul", "2026-05-18"],
    ["appeler Paul demain", "appeler Paul", "2027-01-01", "2026-12-31"],
    ["appeler Paul dans un mois", "appeler Paul", "2026-02-28", "2026-01-31"],
  ]);
});

describe("next week", () => {
  planned([
    ["appeler Paul semaine prochaine", "appeler Paul", "2026-03-23"],
    ["appeler Paul la semaine prochaine", "appeler Paul", "2026-03-23"],
    ["appeler Paul sem. prochaine", "appeler Paul", "2026-03-23"],
    ["voir Paul semaine prochaine", "voir Paul", "2026-03-23", "2026-03-16"],
    ["voir Paul semaine prochaine", "voir Paul", "2026-03-23", "2026-03-22"],
  ]);
});

describe("dès", () => {
  planned([
    ["Relancer Paul dès demain", "Relancer Paul", "2026-03-19"],
    ["Relancer Paul dès lundi", "Relancer Paul", "2026-03-23"],
    ["Dès demain, relancer Paul", "Relancer Paul", "2026-03-19"],
    ["Relancer Paul de\u0300s demain", "Relancer Paul", "2026-03-19"],
  ]);
  nothing(["Ranger des demain"]);
});

describe("leaves alone what already took place", () => {
  nothing([
    "Corriger le bug signalé lundi",
    "Rembourser le café payé mardi par Léa",
    "Classer le devis signé le 12",
    "Répondre aux mails reçus vendredi",
    "Relire les notes publiées lundi",
    "Envoyer le reçu lundi",
    "Corriger le bug signale\u0301 lundi",
  ]);

  describe("but not what is still to come", () => {
    planned([
      [
        "Vérifier le bug signalé demain",
        "Vérifier le bug signalé",
        "2026-03-19",
      ],
      ["Prendre un café lundi", "Prendre un café", "2026-03-23"],
      ["Appeler Zoé lundi", "Appeler Zoé", "2026-03-23"],
    ]);
    // Nouns that are participles once their accents are gone.
    planned([
      ["Rendre le livre lundi", "Rendre le livre", "2026-03-23"],
      ["Passer la commande mardi", "Passer la commande", "2026-03-24"],
      ["Envoyer la demande le 20", "Envoyer la demande", "2026-03-20"],
      ["Relire la note vendredi", "Relire la note", "2026-03-20"],
      ["Publier l’annonce lundi", "Publier l’annonce", "2026-03-23"],
      ["Changer la règle lundi", "Changer la règle", "2026-03-23"],
      ["Prendre la vue lundi", "Prendre la vue", "2026-03-23"],
    ]);
    due([
      ["Rendre le livre avant lundi", "Rendre le livre", "2026-03-23"],
      [
        "Corriger le bug signalé avant lundi",
        "Corriger le bug signalé",
        "2026-03-23",
      ],
    ]);
  });
});

describe("weekdays", () => {
  planned([
    ["appeler Paul lundi", "appeler Paul", "2026-03-23"],
    ["appeler Paul ce vendredi", "appeler Paul", "2026-03-20"],
    ["appeler Paul ven.", "appeler Paul", "2026-03-20"],
    // On the same weekday: in 7 days, never today.
    ["appeler Paul lundi", "appeler Paul", "2026-03-23", "2026-03-16"],
    ["appeler Paul lundi", "appeler Paul", "2026-03-23", "2026-03-22"],
    // "Prochain": the one of the next calendar week.
    ["appeler Paul lundi prochain", "appeler Paul", "2026-03-23"],
    ["appeler Paul vendredi prochain", "appeler Paul", "2026-03-27"],
    ["voir Paul lundi prochain", "voir Paul", "2026-03-23", "2026-03-16"],
    ["voir Paul lundi prochain", "voir Paul", "2026-03-23", "2026-03-22"],
    ["voir Paul vendredi de la semaine prochaine", "voir Paul", "2026-03-27"],
  ]);
});

describe("days of the month", () => {
  planned([
    ["appeler Paul le 25", "appeler Paul", "2026-03-25"],
    ["appeler Paul le 18", "appeler Paul", "2026-03-18"],
    ["appeler Paul le 12", "appeler Paul", "2026-04-12"],
    ["appeler Paul le 1er", "appeler Paul", "2026-04-01"],
    ["appeler Paul vendredi 20", "appeler Paul", "2026-03-20"],
    ["appeler Paul jeu. 19", "appeler Paul", "2026-03-19"],
    // Months that do not have this day are skipped.
    ["appeler Paul le 31", "appeler Paul", "2026-05-31", "2026-04-02"],
    ["appeler Paul le 30", "appeler Paul", "2026-03-30", "2026-01-31"],
    ["appeler Paul le 29", "appeler Paul", "2028-02-29", "2028-01-30"],
    ["appeler Paul le 5", "appeler Paul", "2027-01-05", "2026-12-20"],
  ]);
});

describe("full dates", () => {
  planned([
    ["appeler Paul 25 mars", "appeler Paul", "2026-03-25"],
    ["appeler Paul le 2 févr. 2027", "appeler Paul", "2027-02-02"],
    ["appeler Paul le 14 juil", "appeler Paul", "2026-07-14"],
    ["appeler Paul le 3 juin", "appeler Paul", "2026-06-03"],
    ["appeler Paul mercredi 25 mars", "appeler Paul", "2026-03-25"],
    ["voir la mer 25 mars", "voir la mer", "2026-03-25"],
    ["appeler Paul 25/03", "appeler Paul", "2026-03-25"],
    ["appeler Paul le 2/4", "appeler Paul", "2026-04-02"],
    ["appeler Paul 2/4/27", "appeler Paul", "2027-04-02"],
    ["appeler Paul 02/04/2027", "appeler Paul", "2027-04-02"],
    // Past for three months or more: next year.
    ["appeler Paul 18/03", "appeler Paul", "2026-03-18"],
    ["appeler Paul 18 mars", "appeler Paul", "2026-03-18"],
    ["appeler Paul 5 janvier", "appeler Paul", "2027-01-05", "2026-12-20"],
    ["appeler Paul 05/01", "appeler Paul", "2027-01-05", "2026-12-20"],
    ["appeler Paul 18 décembre", "appeler Paul", "2026-12-18"],
    ["appeler Paul 12 mars", "appeler Paul", "2027-03-12", "2026-06-12"],
    ["appeler Paul 12/03", "appeler Paul", "2027-03-12", "2026-06-12"],
    ["appeler Paul 29 février", "appeler Paul", "2028-02-29", "2027-06-01"],
  ]);
});

describe("due dates", () => {
  due([
    ["envoyer le devis pour vendredi", "envoyer le devis", "2026-03-20"],
    ["envoyer le devis avant vendredi", "envoyer le devis", "2026-03-20"],
    ["envoyer le devis pour demain", "envoyer le devis", "2026-03-19"],
    ["envoyer le devis avant le 25", "envoyer le devis", "2026-03-25"],
    ["envoyer le devis pour le 25/03", "envoyer le devis", "2026-03-25"],
    ["envoyer le devis d'ici lundi", "envoyer le devis", "2026-03-23"],
    ["envoyer le devis d’ici le 25", "envoyer le devis", "2026-03-25"],
    ["envoyer le devis d'ici 3 jours", "envoyer le devis", "2026-03-21"],
    [
      "envoyer le devis vendredi au plus tard",
      "envoyer le devis",
      "2026-03-20",
    ],
    [
      "envoyer le devis au plus tard vendredi",
      "envoyer le devis",
      "2026-03-20",
    ],
  ]);

  due([
    ["Payer l'URSSAF, échéance 5 avril", "Payer l'URSSAF", "2026-04-05"],
    ["Payer l'URSSAF échéance : 5 avril", "Payer l'URSSAF", "2026-04-05"],
    ["Payer l'URSSAF, échéance le 05/04", "Payer l'URSSAF", "2026-04-05"],
    ["Payer l'URSSAF (échéance vendredi)", "Payer l'URSSAF", "2026-03-20"],
  ]);

  describe("not when the échéance is what the todo is about", () => {
    planned([
      ["Payer l'échéance demain", "Payer l'échéance", "2026-03-19"],
      [
        "Payer la prochaine échéance demain",
        "Payer la prochaine échéance",
        "2026-03-19",
      ],
    ]);
  });

  it("reads a planned date and a due date in the same title", () => {
    const text = "envoyer le devis demain pour vendredi";
    expect(parseTitleDates(text, WEDNESDAY)).toEqual({
      title: "envoyer le devis",
      plannedOn: "2026-03-19",
      dueOn: "2026-03-20",
      matches: [
        {
          kind: "planned",
          date: "2026-03-19",
          start: 17,
          end: 23,
          text: "demain",
        },
        {
          kind: "due",
          date: "2026-03-20",
          start: 24,
          end: 37,
          text: "pour vendredi",
        },
      ],
    });
  });
});

describe("what is left in the title", () => {
  planned([
    ["Demain, appeler Paul", "Appeler Paul", "2026-03-19"],
    ["demain appeler Paul", "appeler Paul", "2026-03-19"],
    ["Appeler Paul, demain", "Appeler Paul", "2026-03-19"],
    [
      "Appeler Paul, demain, pour le devis",
      "Appeler Paul, pour le devis",
      "2026-03-19",
    ],
    ["Appeler Paul (demain)", "Appeler Paul", "2026-03-19"],
    ["Appeler Paul demain !", "Appeler Paul !", "2026-03-19"],
    ["Appeler Paul demain.", "Appeler Paul.", "2026-03-19"],
    ["  Appeler   Paul demain  ", "Appeler   Paul", "2026-03-19"],
    ["Appeler Paul demain?", "Appeler Paul?", "2026-03-19"],
    ["À faire demain : appeler Paul", "À faire : appeler Paul", "2026-03-19"],
    ["Voir (demain) Paul", "Voir Paul", "2026-03-19"],
    // Times stay.
    ["Appeler Paul demain à 14h", "Appeler Paul à 14h", "2026-03-19"],
    ["Appeler Paul lundi 14 h", "Appeler Paul 14 h", "2026-03-23"],
    [
      "Appeler Paul lundi de 14h à 15h",
      "Appeler Paul de 14h à 15h",
      "2026-03-23",
    ],
    ["Appeler Paul demain matin", "Appeler Paul le matin", "2026-03-19"],
    ["Demain matin, appeler Paul", "Le matin, appeler Paul", "2026-03-19"],
    [
      "Appeler Paul demain Après-midi",
      "Appeler Paul l’Après-midi",
      "2026-03-19",
    ],
    ["Appeler Paul demain midi", "Appeler Paul à midi", "2026-03-19"],
    ["Appeler Paul [demain]", "Appeler Paul", "2026-03-19"],
    // What is not a date does not hide the one that is.
    [
      "Relire le compte rendu du 12 demain",
      "Relire le compte rendu du 12",
      "2026-03-19",
    ],
  ]);
});

describe("capitals and accents", () => {
  planned([
    ["APPELER PAUL DEMAIN", "APPELER PAUL", "2026-03-19"],
    ["Appeler Paul Lundi", "Appeler Paul", "2026-03-23"],
    ["Appeler Paul le 14 AOÛT", "Appeler Paul", "2026-08-14"],
    ["Appeler Paul le 14 aout", "Appeler Paul", "2026-08-14"],
    ["Appeler Paul le\u00a014\u00a0août", "Appeler Paul", "2026-08-14"],
  ]);

  it("reads a non-breaking hyphen", () => {
    expect(
      parseTitleDates("Appeler Paul après\u2011demain", WEDNESDAY),
    ).toMatchObject({ title: "Appeler Paul", plannedOn: "2026-03-20" });
  });

  it("gives positions in the original text, whatever the encoding", () => {
    // Emoji and accents written as separate characters.
    const text = "🎂 Fête de Zoé après-demain midi".normalize("NFD");
    const { title, matches } = parseTitleDates(text, WEDNESDAY);
    expect(title).toBe(`${"🎂 Fête de Zoé".normalize("NFD")} à midi`);
    expect(matches).toHaveLength(1);
    const [{ start, end }] = matches;
    expect(text.slice(start, end)).toBe("après-demain".normalize("NFD"));
  });
});

describe("leaves alone what is not a plan", () => {
  nothing([
    "",
    "appeler Paul",
    "lire Vendredi de Tournier",
    "lire « Vendredi »",
    'écouter "On verra demain"',
    "réunion du 12",
    "compte rendu du 12 mars",
    "facture du 12/03",
    "ordre du jour de lundi",
    "acheter le pain de demain",
    "lire le journal d'aujourd'hui",
    "le Journal du dimanche",
    "musée fermé le lundi",
    "piscine tous les lundis",
    "sport chaque lundi",
    "préparer le lundi de Pâques",
    "retrouver le mail de lundi dernier",
    "retrouver la photo lundi dernier",
    "voir Paul lundi en huit",
    "premier lundi du mois",
    "pas avant lundi",
    "dire à demain",
    "fêter les 12",
    "préparer la semaine prochaine",
    "boucler le budget pour la semaine prochaine",
    "revenir le mois prochain",
    "appeler Paul ce soir",
    "voir le 12 rue de la Paix",
    "regarder le 13 heures",
    "visiter le 3 pièces",
    "arriver le 12 du mois prochain",
    "acheter 1/2 baguette",
    "assistance 24/7",
    "note 9/10",
    "version 12.03",
    "lire le tome 12-03",
    "acheter un jeu",
    "photos de la mer",
    "appeler Sam",
    "vérifier demain.example",
    "ouvrir https://example.test/demain",
    "écouter lundi-mardi",
    "dans 0 jours",
    "livrer dans 3 jours ouvrés",
    "table pour 12",
    "marche de mars",
    "Finir dans 2 jours et demi",
    "Rappeler Mme Dimanche",
  ]);
});

describe("leaves alone a date that belongs to a sentence", () => {
  nothing([
    "Prévenir que demain je suis absent",
    "Prévenir que, demain, je suis absent",
    "Prévenir Paul que je suis absent demain",
    "Rappeler que le 25 mars est férié",
    "Demander si demain convient",
    "Demander à Paul s'il vient demain",
    "Dire à Léa qu'aujourd'hui tout est fermé",
    "Dire à Léa qu'on part vendredi",
    "Demander quand demain on se retrouve",
    "Demander où on dîne demain",
    "Demander ou\u0300 on dîne demain",
    "Appeler le client qui vient lundi",
    "Dire à Paul : demain je suis absent",
    "Vérifier si le rapport part avant vendredi",
  ]);

  describe("but reads one outside of it", () => {
    planned([
      [
        "Demain, prévenir que je suis absent",
        "Prévenir que je suis absent",
        "2026-03-19",
      ],
      [
        "Prévenir que je suis absent, demain",
        "Prévenir que je suis absent",
        "2026-03-19",
      ],
      ["S'inscrire au cours demain", "S'inscrire au cours", "2026-03-19"],
      [
        "Rappeler Paul si besoin demain",
        "Rappeler Paul si besoin",
        "2026-03-19",
      ],
      [
        "Relancer presque dix clients demain",
        "Relancer presque dix clients",
        "2026-03-19",
      ],
    ]);
  });
});

describe("leaves alone a part of next week", () => {
  nothing([
    "Rendre le rapport fin semaine prochaine",
    "Rendre le rapport en fin de semaine prochaine",
    "Rendre le rapport pour fin semaine prochaine",
    "Rendre le rapport début semaine prochaine",
    "Rendre le rapport milieu semaine prochaine",
    "Rendre le rapport courant semaine prochaine",
    "Absent toute la semaine prochaine",
    "Absent pendant la semaine prochaine",
  ]);

  describe("but the same words do not hide a day", () => {
    planned([
      ["Mettre Paul au courant demain", "Mettre Paul au courant", "2026-03-19"],
      ["Regarder la fin demain", "Regarder la fin", "2026-03-19"],
    ]);
  });
});

describe("leaves alone a day past for less than three months", () => {
  nothing([
    "Scanner le contrat signé le 12 mars",
    "Répondre au mail reçu le 16 mars",
    "Classer le relevé 28 février",
    "Classer le relevé 12/03",
    "Classer le relevé 17 mars",
    "Classer le relevé 19 décembre",
  ]);
  nothing(
    ["Classer le relevé 12 mars", "Classer le relevé 12/03"],
    "2026-06-11",
  );
  // The last one was a few weeks ago, the next one is in eleven months.
  nothing(["Classer le relevé du mois, 20 décembre"], "2027-01-10");
});

describe("leaves alone a day that does not exist or contradicts itself", () => {
  nothing([
    "appeler Paul 31 avril",
    "appeler Paul le 32",
    "appeler Paul le 0",
    "appeler Paul 25/13",
    "appeler Paul 29 février",
    "appeler Paul 12 mars 2025",
    "appeler Paul 12/03/2026",
    "appeler Paul lundi 25 mars",
    "appeler Paul lundi 20",
  ]);
});

describe("leaves alone ranges, choices and two dates of the same kind", () => {
  nothing([
    "vacances du 12 au 15 avril",
    "absent du lundi au vendredi",
    "congés entre le 12 et le 15",
    "congés du 12/04 au 15/04",
    "réserver 3 et 5 avril",
    "réserver les 3, 4 et 5 avril",
    "voir Paul lundi ou mardi",
    "voir Paul lundi et mardi",
    "voir Paul avant lundi ou mardi",
    "voir Paul lundi, mardi",
    "voir Paul lundi - mardi",
    "voir Paul demain, déjeuner vendredi",
  ]);
});

describe("leaves alone a title made of a date only", () => {
  nothing(["demain", "Vendredi", "le 12 !", "demain pour vendredi"]);
});

describe("refused expressions", () => {
  it("keeps the words in the title", () => {
    const text = "Appeler Paul Demain";
    expect(parseTitleDates(text, WEDNESDAY, { ignored: ["demain"] })).toEqual({
      title: text,
      plannedOn: null,
      dueOn: null,
      matches: [],
    });
  });

  it("does not read a part of what was refused", () => {
    expect(
      parseTitleDates("Devis pour vendredi", WEDNESDAY, {
        ignored: ["pour vendredi"],
      }).matches,
    ).toEqual([]);
  });

  it("still reads another date", () => {
    expect(
      parseTitleDates("Lire Vendredi demain", WEDNESDAY, {
        ignored: ["Vendredi"],
      }),
    ).toMatchObject({ title: "Lire Vendredi", plannedOn: "2026-03-19" });
  });
});
