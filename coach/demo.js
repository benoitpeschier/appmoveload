// Des athlètes, des séances et des tests du matin entièrement inventés.
//
// **Pourquoi ça existe** : le tableau de bord ne sait lire que Firestore, et
// Firestore ne rend rien sans compte. Il n'y avait donc aucun moyen de montrer
// la page — ni sur le site, ni à quelqu'un qui hésite — sans y mettre les
// données réelles d'athlètes réels. Ce fichier donne de quoi remplir la page
// sans toucher à personne.
//
// **Rien n'est une maquette.** Les séances passent par le même `deriveAthlete`,
// les mêmes records, les mêmes règles de charge et le même calcul VFC que les
// vraies : ce qu'on voit à l'écran est ce que le tableau de bord sait faire.
// Seule la source des nombres change.
//
// **Le générateur est déterministe.** Même graine, mêmes séances : une capture
// d'écran du site peut être refaite à l'identique six mois plus tard, et une
// différence entre deux captures veut alors dire que la page a changé.
//
// Chargé seulement quand `?demo` est demandé sur localhost — voir le garde-fou
// dans index.html. La page publiée ne le télécharge jamais.

/// Un générateur pseudo-aléatoire à état, pour que la suite soit reproductible.
/// `Math.random()` ne l'est pas, et des captures qui bougent à chaque rendu ne
/// se comparent pas.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/// Les huit fenêtres de la courbe d'accélération, comme dans le tableau de bord.
const WINDOWS = [3, 6, 9, 15, 30, 45, 90, 180];

/// Six athlètes, dans l'ordre des couleurs de la palette : `--a-lea`,
/// `--a-karim`, `--a-sofia`, `--a-tom`, `--a-nina`, `--a-hugo`. Les noms de ces
/// variables CSS existaient déjà ; les reprendre évite une deuxième liste de
/// prénoms qui dirait la même chose.
///
/// `level` multiplie la hauteur de la courbe d'accélération, `ref45` est la
/// référence 45 s de l'athlète — celle contre laquelle ses trois zones
/// mécaniques sont lues.
/// `shocks` place les accidents du matin, en jours avant aujourd'hui, et
/// `unreliable` les mesures dont l'app se méfie — la case orange de la grille.
/// Une équipe entièrement verte serait aussi fausse qu'une équipe entièrement
/// rouge, et elle ne montrerait pas ce que la grille sert à voir.
const ROSTER = [
  { id: "demo-lea",   name: "Léa Vasseur",      gender: "F", boat: "K1", level: 1.00, ref45: 1.74, hrRest: 48, hrMax: 192, seed: 11,
    shocks: { 3: "stress", 24: "peripherique" }, unreliable: [] },
  { id: "demo-karim", name: "Karim Belkacem",   gender: "H", boat: "C1", level: 1.14, ref45: 1.96, hrRest: 44, hrMax: 188, seed: 23,
    shocks: { 5: "effondrement", 31: "stress" }, unreliable: [12] },
  { id: "demo-sofia", name: "Sofia Ricci",      gender: "F", boat: "K1", level: 0.93, ref45: 1.61, hrRest: 52, hrMax: 196, seed: 37,
    shocks: { 17: "frein" }, unreliable: [4] },
  { id: "demo-tom",   name: "Tom Hervieu",      gender: "H", boat: "KX", level: 1.08, ref45: 1.88, hrRest: 46, hrMax: 190, seed: 53,
    shocks: { 2: "peripherique", 20: "effondrement" }, unreliable: [] },
  { id: "demo-nina",  name: "Nina Charpentier", gender: "F", boat: "C1", level: 0.89, ref45: 1.54, hrRest: 51, hrMax: 194, seed: 67,
    shocks: { 6: "frein", 27: "stress" }, unreliable: [] },
  { id: "demo-hugo",  name: "Hugo Lantier",     gender: "H", boat: "K1", level: 1.05, ref45: 1.82, hrRest: 45, hrMax: 186, seed: 83,
    shocks: { 11: "effondrement" }, unreliable: [1] },
];

/// Les séances types d'une semaine de slalom.
///
/// `hr` et `mech` sont les parts de temps dans les trois zones — elles sont
/// normalisées plus bas, donc elles se lisent comme des proportions, pas comme
/// des pourcentages à faire tomber juste. `effort` tire la hauteur de la courbe
/// d'accélération : une séance technique ne produit pas les pics d'un parcours.
const TEMPLATES = [
  { name: "Technique",             en: "Technique",              kind: "boat", min: [70, 110], hr: [78, 18,  4], mech: [66, 22, 12], effort: 0.90, rpe: [3, 6] },
  { name: "Parcours chronométrés", en: "Timed runs",             kind: "boat", min: [75, 105], hr: [46, 33, 21], mech: [42, 30, 28], effort: 1.04, rpe: [6, 9] },
  { name: "Tiers",                 en: "Thirds",                 kind: "boat", min: [60,  95], hr: [52, 34, 14], mech: [50, 31, 19], effort: 0.98, rpe: [5, 8] },
  { name: "Portes à portes",       en: "Gate to gate",           kind: "boat", min: [55,  85], hr: [62, 28, 10], mech: [58, 28, 14], effort: 0.94, rpe: [4, 7] },
  { name: "Reprise d'appui",       en: "Catch work",             kind: "boat", min: [50,  75], hr: [72, 22,  6], mech: [64, 24, 12], effort: 0.91, rpe: [3, 6] },
  { name: "Test 45 secondes",      en: "45-second test",         kind: "test", min: [40,  55], hr: [40, 32, 28], mech: [34, 28, 38], effort: 1.08, rpe: [7, 9] },
  { name: "PPG Footing",           en: "Fitness run",            kind: "ppg",  min: [40,  70], hr: [88, 11,  1], mech: [0, 0, 0],    effort: 0,    rpe: [2, 4] },
  { name: "PPG Spé cross",         en: "Cross-specific fitness", kind: "ppg",  min: [55,  85], hr: [58, 30, 12], mech: [0, 0, 0],    effort: 0,    rpe: [5, 8] },
  { name: "Musculation",           en: "Strength",               kind: "ppg",  min: [50,  80], hr: [80, 17,  3], mech: [0, 0, 0],    effort: 0,    rpe: [4, 7] },
];

/// Le jour local au format `YYYY-MM-DD`, comme `isoDate` dans le tableau de bord.
function isoDay(d) {
  const p = n => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}

/// La courbe d'accélération d'une séance : huit fenêtres, décroissantes.
///
/// Un athlète tient plus fort sur trois secondes que sur trois minutes, et la
/// décroissance suit une loi de puissance — c'est la forme qu'ont les vraies
/// courbes, et c'est ce qui fait que la comparaison aux records a un sens.
/// `jitter` donne à chaque séance sa petite différence, sans quoi toutes les
/// courbes se superposeraient et aucun record ne tomberait jamais.
function peaksFor(ref45, effort, rnd) {
  if (effort <= 0) return {};
  // La valeur à 45 s commande tout le reste : c'est la référence de l'athlète.
  // L'écart entre séances reste modeste : un athlète ne bat pas son record
  // toutes les semaines, mais il n'en est pas non plus à la moitié.
  const base45 = ref45 * effort * (0.94 + rnd() * 0.12);
  const peaks = {};
  WINDOWS.forEach(w => {
    // (45/w)^0.24 : la pente mesurée sur les vraies courbes de l'app.
    const shape = Math.pow(45 / w, 0.24);
    const jitter = 0.96 + rnd() * 0.08;
    peaks[String(w)] = Math.round(base45 * shape * jitter * 1000) / 1000;
  });
  return peaks;
}

/// Un découpage du temps en trois zones, à partir de proportions.
///
/// Le temps compté est plus court que la durée de la séance : la marche
/// jusqu'à l'eau et les plages sans effort en sortent, exactement comme dans
/// l'app. C'est ce qui fait que la somme des zones ne retombe pas sur la durée,
/// et c'est voulu.
function splitZones(countedSeconds, parts) {
  const total = parts[0] + parts[1] + parts[2];
  if (total <= 0) return [0, 0, 0];
  const z = parts.map(p => Math.round((countedSeconds * p) / total));
  // Le dernier absorbe l'arrondi, pour que la somme tombe juste.
  z[0] = countedSeconds - z[1] - z[2];
  return z;
}

/// Une courbe cardiaque plausible, un point par seconde.
///
/// Des blocs d'effort séparés par de la récupération, avec une dérive lente et
/// du bruit battement à battement. Elle n'est produite que pour les séances
/// récentes : au-delà, l'app elle-même n'en envoyait pas, et le tableau de bord
/// sait déjà dire « pas de courbe pour celle-ci ».
function heartRateCurve(seconds, athlete, template, rnd) {
  const lo = athlete.hrRest + 46;                       // le bas d'une sortie en bateau
  const hi = Math.round(athlete.hrMax * 0.94);
  const out = new Array(seconds);
  // Combien de blocs d'effort, et de quelle longueur.
  const blocks = [];
  let t = 60 + Math.floor(rnd() * 120);
  while (t < seconds - 120) {
    const len = 90 + Math.floor(rnd() * 240);
    blocks.push([t, Math.min(t + len, seconds - 30)]);
    t += len + 120 + Math.floor(rnd() * 300);
  }
  let hr = lo - 12;
  for (let i = 0; i < seconds; i++) {
    const inBlock = blocks.some(b => i >= b[0] && i < b[1]);
    // Une cible, et une montée progressive vers elle : le cœur ne saute pas.
    const target = inBlock
      ? hi - (1 - template.effort) * 18 - rnd() * 8
      : lo - 6 + rnd() * 10;
    hr += (target - hr) * 0.012 + (rnd() - 0.5) * 1.6;
    hr = Math.max(athlete.hrRest + 20, Math.min(athlete.hrMax, hr));
    out[i] = Math.round(hr);
  }
  return out;
}

/// Neuf secondes d'accélération à 52 Hz : les meilleures de la séance.
///
/// Chaque bosse est un coup de pagaie — la montée en charge, le pic, puis la
/// décélération entre deux coups. C'est la courbe que le tableau de bord ne
/// dessine que sur les séances de test.
function strokeSignal(peak, rnd) {
  const hz = 52, secs = 9, period = 0.70;               // ~86 coups par minute
  const n = hz * secs;
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    const phase = ((i / hz) % period) / period;
    // Une montée nette, un retour plus lent : la forme d'un coup propre.
    const shape = phase < 0.42
      ? Math.sin((phase / 0.42) * Math.PI)
      : -0.34 * Math.sin(((phase - 0.42) / 0.58) * Math.PI);
    const fatigue = 1 - 0.06 * (i / n);                 // la fin de la série coûte
    out[i] = Math.round(peak * shape * fatigue * (0.97 + rnd() * 0.06) * 1000) / 1000;
  }
  return out;
}

/// Des intervalles R-R construits à partir de **deux** oscillations.
///
/// Une lente autour de 0,1 Hz — la bande LF — et une respiratoire autour de
/// 0,25 Hz — la bande HF. Les deux amplitudes sont les vraies commandes de ce
/// générateur : les puissances LF et HF rendues plus bas sont celles de ces
/// ondes-là, calculées et non posées. C'est ce qui garde la courbe de
/// battements et les chiffres d'accord entre eux.
function rrSeries(meanBPM, lfAmp, hfAmp, seconds, rnd) {
  const out = [];
  const base = 60000 / meanBPM;
  let elapsed = 0;                                      // en secondes
  while (elapsed < seconds) {
    const lf = Math.sin(2 * Math.PI * 0.10 * elapsed) * lfAmp;
    const hf = Math.sin(2 * Math.PI * 0.25 * elapsed) * hfAmp;
    const noise = (rnd() - 0.5) * 12;
    const rr = Math.max(300, base + lf + hf + noise);
    out.push(Math.round(rr));
    elapsed += rr / 1000;
  }
  return out;
}

/// Le pouls moyen et le rMSSD, tirés de la série elle-même.
/// Le vrai calcul sur les vrais intervalles : ce que l'app ferait.
function hrvMetrics(rr) {
  const mean = rr.reduce((s, x) => s + x, 0) / rr.length;
  let sq = 0;
  for (let i = 1; i < rr.length; i++) sq += Math.pow(rr[i] - rr[i - 1], 2);
  return { hr: 60000 / mean, rmssd: Math.sqrt(sq / (rr.length - 1)) };
}

/// Les accidents d'un matin, en multiplicateurs d'**amplitude**.
///
/// Les règles de Schmitt lisent des pourcentages de puissance contre la médiane
/// des six matins précédents, et une puissance va comme le carré de
/// l'amplitude : ×0,48 sur l'amplitude fait −77 % sur la puissance. Sans
/// accident franc, rien ne se déclenche jamais — une dérive lente entraîne sa
/// propre médiane avec elle, et c'est voulu : ces règles cherchent l'aigu.
///
/// Les noms sont ceux des motifs de la cascade, mais rien n'est décidé ici :
/// on déplace les quatre puissances, et c'est le tableau de bord qui nomme ce
/// qu'il trouve. Si un jour la cascade change, ces matins changeront de nom
/// tout seuls — ou ne diront plus rien, ce qui serait l'information.
const SHOCKS = {
  // Les quatre puissances s'effondrent ensemble.
  effondrement:  { suLF: 0.48, suHF: 0.45, stLF: 0.52, stHF: 0.50 },
  // LF couché qui s'envole, LF debout qui s'écroule.
  stress:        { suLF: 1.60, suHF: 0.90, stLF: 0.38, stHF: 0.95 },
  // HF couché bas, HF debout très haut.
  frein:         { suLF: 0.95, suHF: 0.58, stLF: 1.00, stHF: 2.20 },
  // LF debout seul, très bas.
  peripherique:  { suLF: 1.00, suHF: 1.00, stLF: 0.38, stHF: 1.00 },
};

/// Un test du matin complet : quatre minutes allongé, quatre minutes debout.
///
/// `fatigue` va de 0 (frais) à 1 (chargé) et déplace lentement les amplitudes.
/// `shock` est le nom d'un accident ponctuel, ou `null` pour un matin ordinaire.
function morningTest(athlete, day, fatigue, wellness, shock, rnd) {
  // L'usure lente : la variabilité couchée baisse, le pouls monte un peu.
  const worn = 1 - fatigue * 0.22;
  const k = SHOCKS[shock] || { suLF: 1, suHF: 1, stLF: 1, stHF: 1 };

  const suLFAmp = 45 * worn * k.suLF * (0.94 + rnd() * 0.12);
  const suHFAmp = 55 * worn * k.suHF * (0.94 + rnd() * 0.12);
  const stLFAmp = 70 * worn * k.stLF * (0.94 + rnd() * 0.12);
  const stHFAmp = 12 * k.stHF * (0.94 + rnd() * 0.12);

  const supineBPM = athlete.hrRest + 2 + fatigue * 7 + rnd() * 2;
  const standingBPM = athlete.hrRest + 20 + fatigue * 9 + rnd() * 3;

  const supineRR = rrSeries(supineBPM, suLFAmp, suHFAmp, 240, rnd);
  const standingRR = rrSeries(standingBPM, stLFAmp, stHFAmp, 240, rnd);
  const s = hrvMetrics(supineRR);
  const d = hrvMetrics(standingRR);

  // La puissance d'une sinusoïde d'amplitude A vaut A²/2. LF et HF séparément,
  // pas seulement leur rapport : chacune des règles de Schmitt s'exprime sur
  // l'une ou l'autre, et un rapport ne se redécoupe pas.
  const p = A => (A * A) / 2;
  const suLF = p(suLFAmp), suHF = p(suHFAmp);
  const stLF = p(stLFAmp), stHF = p(stHFAmp);
  const noise = 12;                                     // la variance du bruit

  const r = n => Math.round(n * 100) / 100;
  return {
    id: "demo-hrv-" + day,
    date: day,
    complete: true,
    supine:   { hr: r(s.hr), rmssd: r(s.rmssd), tp: Math.round(suLF + suHF + noise),
                lfhf: r(suLF / suHF), lf: Math.round(suLF), hf: Math.round(suHF) },
    standing: { hr: r(d.hr), rmssd: r(d.rmssd), tp: Math.round(stLF + stHF + noise),
                lfhf: r(stLF / stHF), lf: Math.round(stLF), hf: Math.round(stHF) },
    wellness,
    reliable: true,
    supineRR,
    standingRR,
  };
}

/// Le roster complet, prêt à être versé dans `athletes`.
///
/// `locale` sert aux étiquettes d'heure, que le tableau de bord formate
/// autrement lui-même.
export function demoAthletes(locale = "fr-FR", weeks = 22) {
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  // Le nom d'une séance est une donnée d'athlète, pas une chaîne d'interface :
  // il ne passe pas par `t()`. Sur la page anglaise, une équipe qui nomme ses
  // séances en français ne dirait pourtant rien de bon, d'où la traduction ici.
  const en = locale.toLowerCase().startsWith("en");

  return ROSTER.map((who, athleteIndex) => {
    const rnd = mulberry32(who.seed);
    const sessions = [];

    for (let w = weeks; w >= 0; w--) {
      // Trois à cinq séances par semaine, jamais toutes les mêmes.
      const count = 3 + Math.floor(rnd() * 2.6);
      const days = [1, 2, 3, 4, 5, 6].sort(() => rnd() - 0.5).slice(0, count).sort();
      days.forEach(dow => {
        const when = new Date(today);
        when.setDate(when.getDate() - w * 7 - (7 - dow));
        if (when > today) return;

        // Un test toutes les quatre semaines environ, sinon le tirage ordinaire.
        const wantTest = w % 4 === 1 && dow === 2;
        const pool = wantTest
          ? TEMPLATES.filter(x => x.kind === "test")
          : TEMPLATES.filter(x => x.kind !== "test");
        const tpl = pool[Math.floor(rnd() * pool.length)];

        const minutes = Math.round(tpl.min[0] + rnd() * (tpl.min[1] - tpl.min[0]));
        const hour = 8 + Math.floor(rnd() * 3) * 3;      // 8 h, 11 h ou 14 h
        when.setHours(hour, Math.floor(rnd() * 50), 0, 0);

        // La marche jusqu'à l'eau et les plages sans effort sortent du temps
        // compté : sur une séance de slalom elles pèsent lourd.
        const walking = tpl.kind === "ppg" ? 0 : Math.round((1 + rnd() * 3) * 60);
        const inactive = tpl.kind === "ppg"
          ? Math.round(minutes * 60 * (0.04 + rnd() * 0.06))
          : Math.round(minutes * 60 * (0.22 + rnd() * 0.20));
        const counted = Math.max(300, minutes * 60 - walking - inactive);

        const isPPG = tpl.kind === "ppg";
        const effort = tpl.effort * who.level;
        const peaks = isPPG ? {} : peaksFor(who.ref45, effort, rnd);
        const anchor = isPPG ? 0 : Math.round(who.ref45 * 1000) / 1000;

        const boatType = isPPG ? null : who.boat;
        const flat = !isPPG && rnd() < 0.18;

        const lowT = Math.round(who.hrMax * 0.72);
        const highT = Math.round(who.hrMax * 0.86);

        sessions.push({
          id: "demo-s-" + who.id + "-" + isoDay(when) + "-" + hour,
          date: isoDay(when),
          startedAt: when.getTime(),
          startedAtLabel: when.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" }),
          duration: minutes,
          hr: splitZones(counted, tpl.hr),
          mech: isPPG ? [0, 0, 0] : splitZones(counted, tpl.mech),
          mechAnchorUsed: anchor,
          aboveAnchor: isPPG ? 0 : Math.round(counted * (0.06 + rnd() * 0.12)),
          excludedWalking: walking,
          inactive,
          rpe: Math.round(tpl.rpe[0] + rnd() * (tpl.rpe[1] - tpl.rpe[0])),
          feeling: 2 + Math.floor(rnd() * 4),
          rampJumpPeaksG: [],
          boatType,
          isFlatwater: flat,
          isTest: tpl.kind === "test",
          isConditioning: isPPG,
          strokeSignal: tpl.kind === "test" ? strokeSignal((peaks["3"] || 2) * 1.1, rnd) : null,
          strokeRateHz: tpl.kind === "test" ? 52 : 0,
          heartRate: null,                                // rempli plus bas sur les récentes
          hrThresholds: [lowT, highT],
          name: isPPG ? (en ? tpl.en : tpl.name) : (en ? tpl.en : tpl.name) + " " + who.boat,
          mechanicalPeaks: peaks,
          _template: tpl,
        });
      });
    }

    sessions.sort((a, b) => a.startedAt - b.startedAt);

    // La courbe cardiaque ne tient que sur les séances récentes : une seconde
    // par point sur cinq mois ferait des millions de nombres pour rien, et
    // l'app elle-même n'en envoyait pas avant le build 88.
    sessions.slice(-12).forEach(s => {
      const counted = s.hr[0] + s.hr[1] + s.hr[2];
      s.heartRate = heartRateCurve(counted, who, s._template, rnd);
    });
    sessions.forEach(s => { delete s._template; });

    // Les matins. Pas tous les jours — personne ne tient un test quotidien sur
    // cinq mois — et la fatigue suit les semaines de charge. Un jour marqué
    // par un accident est toujours testé : sans lui l'accident n'existe pas.
    const hrv = [];
    for (let back = 95; back >= 0; back--) {
      const shock = who.shocks[back] || null;
      const forced = !!shock || who.unreliable.includes(back);
      if (!forced && rnd() > (back < 30 ? 0.62 : 0.34)) continue;
      const d = new Date(today);
      d.setDate(d.getDate() - back);
      const day = isoDay(d);
      // Une charge qui monte sur trois semaines puis retombe : le cycle
      // classique, et de quoi faire bouger les médianes sans rien déclencher.
      const phase = ((95 - back) % 28) / 28;
      const fatigue = Math.max(0, Math.min(1, phase < 0.75 ? phase * 1.2 : (1 - phase) * 1.6))
        * (0.7 + (athleteIndex % 3) * 0.15) + rnd() * 0.12;
      // Le tableau de bord affiche ce nombre tel quel, suivi d'un « % » : il
      // se lit donc sur cent, et non sur l'échelle brute du questionnaire.
      // `null` les jours où l'athlète ne l'a pas rempli — c'est la moitié des
      // matins, et le tableau de bord sait dire « pas de questionnaire ».
      const wellness = rnd() < 0.55 ? Math.round(62 + (1 - fatigue) * 28 + rnd() * 8) : null;
      const test = morningTest(who, day, Math.min(1, fatigue), wellness, shock, rnd);
      if (who.unreliable.includes(back)) test.reliable = false;
      hrv.push(test);
    }

    return {
      id: who.id,
      name: who.name,
      gender: who.gender,
      sessions,
      hrv,
      hrvPartial: [],
      hrvThresholds: null,
    };
  });
}

/// Le nom d'équipe affiché en mode démonstration.
export function demoTeamName(locale = "fr-FR") {
  return locale.toLowerCase().startsWith("en") ? "Demonstration squad" : "Équipe de démonstration";
}
