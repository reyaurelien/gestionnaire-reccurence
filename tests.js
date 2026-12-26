/* Tests obligatoires — lancer depuis la racine du dépôt :  node tests/tests.js
   Ils couvrent calc.js (calculs du site) et les règles pures de Code.gs (doublon, relevé inférieur). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const C = require('../calc.js');

// Code.gs chargé hors Google : seules les fonctions pures sont appelées
const gs = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'Code.gs'), 'utf8'), gs);

const P = { seuil_jaune: '50', seuil_orange: '75', seuil_rouge: '90', moyenne_jours: '90', rappel_releve_jours: '30' };
const data = (o) => Object.assign({ categories: [], compteurs: [], releves: [], taches: [], historique: [], parametres: P }, o);
const tache = (o) => Object.assign({ id: 't1', declencheur: 'date', intervalle_nb: '1', intervalle_unite: 'mois', mode: 'realisation',
  date_reference: '2026-01-01', id_compteur: '', intervalle_compteur: '', mois_actifs: '', reporte_le: '', reporte_au: '', active: 'true' }, o);
const hist = (date, o) => Object.assign({ id: 'h' + date, id_tache: 't1', date_realisation: date, id_releve: '', commentaire: '', date_saisie: date + 'T10:00:00Z' }, o);
const rel = (id, date, valeur, o) => Object.assign({ id: id, id_compteur: 'k1', date: date, valeur: String(valeur), origine: 'manuel', id_historique: '', rupture: '', date_saisie: date + 'T10:00:00Z' }, o);
const K1 = { id: 'k1', nom: 'Clio', unite: 'km', actif: 'true' };

test('1. Fin de mois et année bissextile', () => {
  assert.equal(C.addMonths('2027-01-31', 1), '2027-02-28');
  assert.equal(C.addMonths('2028-01-31', 1), '2028-02-29');              // 2028 bissextile
  assert.equal(C.addMonths('2026-03-31', 1), '2026-04-30');
  assert.equal(C.addInterval('2028-02-29', 1, 'an', 1), '2029-02-28');
  assert.equal(C.addInterval('2028-02-29', 1, 'an', 4), '2032-02-29');   // recalculé depuis la référence : pas de dérive
  assert.equal(C.addInterval('2026-01-31', 1, 'mois', 3), '2026-04-30');
  // Tâche mensuelle faite un 31 janvier : échéance au dernier jour de février
  const st = C.taskStatus(tache({}), data({ historique: [hist('2027-01-31')] }), P, '2027-02-10');
  assert.equal(st.time.due, '2027-02-28');
});

test('2. Retard en calendrier fixe : le calendrier ne glisse pas', () => {
  const t = tache({ intervalle_unite: 'an', mode: 'fixe', date_reference: '2026-10-15' });
  // Jamais faite, en retard
  let st = C.taskStatus(t, data({}), P, '2026-12-20');
  assert.equal(st.time.due, '2026-10-15'); assert.equal(st.late, true); assert.equal(st.label, 'En retard de 66 jours'); assert.equal(st.fill, 1);
  // Faite en retard (20/10) : prochaine échéance 15/10/2027, pas 20/10/2027
  st = C.taskStatus(t, data({ historique: [hist('2026-10-20')] }), P, '2026-12-20');
  assert.equal(st.time.due, '2027-10-15'); assert.equal(st.late, false);
  // Faite en avance (10/10/2027) : prochaine échéance 15/10/2028
  st = C.taskStatus(t, data({ historique: [hist('2027-10-10')] }), P, '2027-10-12');
  assert.equal(st.time.due, '2028-10-15');
  // Mode « depuis la réalisation » : le retard décale le cycle
  st = C.taskStatus(tache({ intervalle_unite: 'an' }), data({ historique: [hist('2026-10-20')] }), P, '2026-12-20');
  assert.equal(st.time.due, '2027-10-20');
});

test('3. Tâche jamais faite', () => {
  let st = C.taskStatus(tache({ date_reference: '2026-12-01' }), data({}), P, '2026-12-20');
  assert.equal(st.time.due, '2027-01-01');                                  // départ du cycle + intervalle
  assert.ok(Math.abs(st.fill - 19 / 31) < 1e-9);
  st = C.taskStatus(tache({ mode: 'fixe', intervalle_unite: 'an', date_reference: '2027-09-15' }), data({}), P, '2026-12-20');
  assert.equal(st.time.due, '2027-09-15');                                  // fixe : 1re échéance = date de référence
  assert.equal(st.late, false);
});

test('4. Tâche saisonnière dont l’échéance tombe hors saison', () => {
  const t = tache({ intervalle_nb: '2', intervalle_unite: 'semaine', mois_actifs: '3,4,5,6,7,8,9' });
  const st = C.taskStatus(t, data({ historique: [hist('2026-09-25')] }), P, '2026-12-20');
  assert.equal(st.time.due, '2027-03-01');                                  // 09/10 hors saison -> 1er mars
  assert.equal(st.paused, true); assert.equal(st.level, 'pause'); assert.equal(st.late, false);
  assert.equal(st.label, 'En pause jusqu’en mars');
  // En saison, échéance normale
  const st2 = C.taskStatus(t, data({ historique: [hist('2027-05-01')] }), P, '2027-05-06');
  assert.equal(st2.time.due, '2027-05-15'); assert.equal(st2.paused, false);
  // Saison à cheval sur l'année (oct. -> avr.)
  assert.equal(C.applySeason('2027-05-03', C.parseMonths('10,11,12,1,2,3,4')), '2027-10-01');
});

test('5. « Premier atteint » : compteur d’abord, puis date d’abord', () => {
  const t = tache({ declencheur: 'premier', intervalle_unite: 'an', id_compteur: 'k1', intervalle_compteur: '15000' });
  const h = [hist('2026-03-15', { id_releve: 'r1' })];
  // Gros rouleur : ≈ 100 km/j -> le compteur arrive avant la date
  let d = data({ compteurs: [K1], historique: h, releves: [rel('r1', '2026-03-15', 34500, { origine: 'validation' }), rel('r2', '2026-12-10', 48000)] });
  let st = C.taskStatus(t, d, P, '2026-12-20');
  assert.equal(st.driver, 'counter');
  assert.ok(st.counter.fill > st.time.fill);
  assert.ok(st.counter.eta && st.counter.eta < st.time.due);
  assert.match(st.label, /^Dans ≈ .* km, vers le /);
  // Petit rouleur : la date arrive avant
  d = data({ compteurs: [K1], historique: h, releves: [rel('r1', '2026-03-15', 34500), rel('r2', '2026-12-10', 37000)] });
  st = C.taskStatus(t, d, P, '2026-12-20');
  assert.equal(st.driver, 'time'); assert.equal(st.label, 'Dans 85 jours');
  // Date dépassée, compteur pas encore : en retard par la date
  st = C.taskStatus(t, d, P, '2027-03-20');
  assert.equal(st.late, true); assert.match(st.label, /^En retard de 5 jours/);
  // Compteur dépassé
  d = data({ compteurs: [K1], historique: h, releves: [rel('r1', '2026-03-15', 34500), rel('r2', '2026-12-19', 50000)] });
  st = C.taskStatus(t, d, P, '2026-12-19');
  assert.equal(st.late, true); assert.equal(st.label, 'Dépassé de 500 km');
});

test('6. Relevé inférieur au précédent', () => {
  const s = C.counterStats(K1, [rel('r1', '2026-11-01', 45000), rel('r2', '2026-12-01', 46000)], P, '2026-12-20');
  assert.equal(C.checkReading(s, 45500, '2026-12-20').reason, 'inferieur');
  assert.equal(C.checkReading(s, 46500, '2026-12-20').ok, true);
  assert.equal(C.checkReading(s, 60000, '2026-12-20').reason, 'saut');         // > 3 × la moyenne
  assert.equal(C.checkReading(s, 45500, '2026-11-15').ok, true);               // réalisation passée : comparée au relevé de sa date
  // Côté script : refusé sans changement de compteur, accepté avec
  assert.throws(() => gs.validateReleve_(46000, 45500, false), /inférieure/);
  assert.equal(gs.validateReleve_(46000, 120, true), true);
  // Changement de compteur : la série reste continue
  const s2 = C.counterStats(K1, [rel('r1', '2026-11-01', 45000), rel('r2', '2026-12-01', 46000), rel('r3', '2026-12-02', 0, { rupture: 'true' }), rel('r4', '2026-12-12', 400)], P, '2026-12-12');
  assert.equal(s2.last.cont, 46400); assert.equal(s2.estimateRaw, 400);
});

test('7. Compteur sans relevé depuis 60 jours', () => {
  const s = C.counterStats(K1, [rel('r1', '2026-08-22', 40000), rel('r2', '2026-10-21', 42000)], P, '2026-12-20');
  assert.equal(s.daysSince, 60); assert.equal(s.needsReading, true);
  assert.equal(s.estimated, true);
  assert.ok(Math.abs(s.estimateRaw - (42000 + 2000 / 60 * 60)) < 1e-6);       // estimation affichée « ≈ »
  const s2 = C.counterStats(K1, [rel('r1', '2026-12-01', 42000)], P, '2026-12-20');
  assert.equal(s2.avg, null); assert.equal(s2.estimated, false);              // 1 seul relevé : pas d'estimation
});

test('8. Historique modifié puis recalculé', () => {
  const t = tache({});
  const d = data({ historique: [hist('2026-11-01')] });
  assert.equal(C.taskStatus(t, d, P, '2026-12-20').late, true);
  d.historique[0].date_realisation = '2026-12-15';                               // correction de la date
  const st = C.taskStatus(t, d, P, '2026-12-20');
  assert.equal(st.late, false); assert.equal(st.time.due, '2027-01-15');
  d.historique = [];                                                             // suppression : retour à la date de référence
  assert.equal(C.taskStatus(t, d, P, '2026-12-20').time.due, '2026-02-01');
});

test('9. Double validation simultanée', () => {
  const h = [{ id: 'h1', id_tache: 't1', date_realisation: '2026-12-20', date_saisie: '2026-12-20T09:00:00.000Z' }];
  const t0 = Date.parse('2026-12-20T09:00:00.000Z');
  assert.equal(gs.isDuplicate_(h, 't1', '2026-12-20', t0 + 30 * 1000), true);  // 2e validation 30 s plus tard : ignorée
  assert.equal(gs.isDuplicate_(h, 't1', '2026-12-20', t0 + 61 * 1000), false);
  assert.equal(gs.isDuplicate_(h, 't2', '2026-12-20', t0 + 5 * 1000), false);  // autre tâche : acceptée
  assert.equal(gs.isDuplicate_(h, 't1', '2026-12-19', t0 + 5 * 1000), false);  // autre date (« fait hier » en plus) : acceptée
});

test('10. Report : date proposée et jauge', () => {
  const t = tache({ intervalle_unite: 'mois' });
  const d = data({ historique: [hist('2026-11-10')] });
  let st = C.taskStatus(t, d, P, '2026-12-20');                                  // échéance 10/12, en retard
  assert.equal(C.proposeReport(t, st, '2026-12-20'), '2027-01-10');             // échéance suivante
  t.reporte_le = '2026-12-20'; t.reporte_au = '2027-01-10';
  st = C.taskStatus(t, d, P, '2026-12-30');
  assert.equal(st.reported, true); assert.equal(st.late, false); assert.equal(st.time.due, '2027-01-10');
  assert.equal(st.label, 'Reportée au 10/01');
  // Fixe très en retard : la proposition n'est jamais dans le passé
  const f = tache({ mode: 'fixe', intervalle_unite: 'mois', date_reference: '2026-06-01' });
  const sf = C.taskStatus(f, data({}), P, '2026-12-20');
  assert.ok(C.proposeReport(f, sf, '2026-12-20') > '2026-12-20');
  // « Premier atteint » : la plus proche des deux échéances suivantes
  const v = tache({ declencheur: 'premier', intervalle_unite: 'an', id_compteur: 'k1', intervalle_compteur: '15000' });
  const dv = data({ compteurs: [K1], historique: [hist('2026-03-15', { id_releve: 'r1' })], releves: [rel('r1', '2026-03-15', 34500), rel('r2', '2026-12-10', 48000)] });
  const sv = C.taskStatus(v, dv, P, '2026-12-20');
  const pv = C.proposeReport(v, sv, '2026-12-20');
  assert.ok(pv <= '2028-03-15' && pv > '2026-12-20');
});

test('11. Tâche à dater (ni historique ni date de référence)', () => {
  const t = tache({ date_reference: '' });
  let st = C.taskStatus(t, data({}), P, '2026-12-20');
  assert.equal(st.uninit, true); assert.equal(st.late, false); assert.equal(st.fill, 0); assert.equal(C.isThisWeek(st, '2026-12-20'), false);
  st = C.taskStatus(t, data({ historique: [hist('2026-12-01')] }), P, '2026-12-20');
  assert.equal(st.uninit, undefined); assert.equal(st.time.due, '2027-01-01');
  // Calendrier fixe sans référence : calé sur la réalisation saisie
  const f = tache({ date_reference: '', mode: 'fixe', intervalle_unite: 'an' });
  st = C.taskStatus(f, data({ historique: [hist('2026-10-03')] }), P, '2026-12-20');
  assert.equal(st.time.due, '2027-10-03');
  st = C.taskStatus(f, data({ historique: [hist('2026-10-03'), hist('2027-10-20')] }), P, '2027-10-21');
  assert.equal(st.time.due, '2028-10-03');                                       // le retard ne décale pas le calendrier
});

test('12. Travaux : fait maison, prestataire, acompte, solde et éléments', () => {
  const el = [{ id_travail: 'w1', montant: '100', paye: 'true' }, { id_travail: 'w1', montant: '500', paye: 'true' }, { id_travail: 'w1', montant: '850', paye: '' }, { id_travail: 'w9', montant: '999', paye: 'true' }];
  let m = C.travailMoney({ id: 'w1', statut: 'en_cours', mode: 'maison', budget: '1500' }, [], el);
  assert.equal(m.total, 1450); assert.equal(m.paye, 600); assert.equal(m.reste, 850); assert.equal(m.budget, 1500);
  const dv = [{ id_travail: 'w2', statut: 'retenu', montant: '2200', acompte: '660', acompte_paye_le: '2026-12-05', solde_paye_le: '' },
              { id_travail: 'w2', statut: 'refuse', montant: '2650' }];
  m = C.travailMoney({ id: 'w2', statut: 'en_cours', mode: 'prestataire' }, dv, []);
  assert.equal(m.total, 2200); assert.equal(m.acompte, 660); assert.equal(m.solde, 1540); assert.equal(m.paye, 660); assert.equal(m.reste, 1540);
  dv[0].solde_paye_le = '2027-01-20';
  assert.equal(C.travailMoney({ id: 'w2', statut: 'en_cours', mode: 'prestataire' }, dv, []).reste, 0);
  // Données 2.0 : montant payé cumulé, sans dates
  m = C.travailMoney({ id: 'w3', statut: 'en_cours' }, [{ id_travail: 'w3', statut: 'retenu', montant: '8400', montant_paye: '2500' }], []);
  assert.equal(m.paye, 2500); assert.equal(m.reste, 5900);
  // À venir : budget, sinon devis le moins cher
  assert.equal(C.travailMoney({ id: 'w4', statut: 'devis' }, [{ id_travail: 'w4', montant: '4200' }, { id_travail: 'w4', montant: '3900' }], []).estimation, 3900);
  assert.equal(C.travailMoney({ id: 'w4', statut: 'devis', budget: '4000' }, [{ id_travail: 'w4', montant: '3900' }], []).estimation, 4000);
  // Éléments prévus avant le lancement, puis conservés avec un prestataire
  const elp = [{ id_travail: 'w5', montant: '450', paye: 'true' }, { id_travail: 'w5', montant: '120', paye: 'false' }];
  assert.equal(C.travailMoney({ id: 'w5', statut: 'idee' }, [], elp).estimation, 570);
  assert.equal(C.travailMoney({ id: 'w5', statut: 'devis' }, [{ id_travail: 'w5', montant: '2000' }], elp).estimation, 2570);
  assert.equal(C.travailMoney({ id: 'w5', statut: 'devis', budget: '3000' }, [], elp).estimation, 3000);
  m = C.travailMoney({ id: 'w5', statut: 'en_cours', mode: 'prestataire' }, [{ id_travail: 'w5', statut: 'retenu', montant: '2000', acompte: '600', acompte_paye_le: '2027-01-05' }], elp);
  assert.equal(m.devisTotal, 2000); assert.equal(m.total, 2570); assert.equal(m.paye, 1050); assert.equal(m.reste, 1520); assert.equal(m.solde, 1400);
  assert.equal(C.acompteEuros('3900', '30', '%'), 1170); assert.equal(C.acompteEuros('3900', '500', '€'), 500); assert.equal(C.acompteEuros('3900', '5000', '€'), 3900);
  assert.equal(C.travailGroupe({ statut: 'decide' }), 'a_venir'); assert.equal(C.travailGroupe({ statut: 'termine' }), 'realise');
});

test('Divers : champ vide = pas de valeur', () => {
  assert.equal(C.num(''), null); assert.equal(C.num(' '), null); assert.equal(C.num('8 400,50'), 8400.5);
});

test('Divers : semaine civile, tri par urgence', () => {
  assert.equal(C.weekEnd('2026-12-14'), '2026-12-20');                           // lundi -> dimanche
  assert.equal(C.weekEnd('2026-12-20'), '2026-12-20');                           // dimanche
  const a = { paused: false, late: true, dueDate: '2026-12-01', fill: 1 }, b = { paused: false, late: false, fill: 0.9 }, c = { paused: true, late: false, fill: 0 };
  assert.deepEqual([c, b, a].sort(C.urgencyCompare), [a, b, c]);
});
