/* Tâches maison — calculs purs (échéances, compteurs, jauges).
   Aucune dépendance au navigateur : chargé par index.html et par les tests Node. */
(function (root) {
  'use strict';

  // ---------- Dates (chaînes ISO aaaa-mm-jj, calcul en jours UTC : pas de piège d'heure d'été) ----------
  function dn(iso) {                       // ISO -> numéro de jour
    const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
    return Math.round(Date.UTC(y, m - 1, d) / 86400000);
  }
  function iso(n) {                        // numéro de jour -> ISO
    return new Date(n * 86400000).toISOString().slice(0, 10);
  }
  function addDays(d, n) { return iso(dn(d) + n); }
  function daysBetween(a, b) { return dn(b) - dn(a); }
  function daysInMonth(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); } // m : 1..12
  function addMonths(d, n) {               // 31/01 + 1 mois = dernier jour de février
    const [y, m, day] = d.split('-').map(Number);
    const t = (y * 12 + (m - 1)) + n;
    const ny = Math.floor(t / 12), nm = t - ny * 12 + 1;
    const nd = Math.min(day, daysInMonth(ny, nm));
    return ny + '-' + String(nm).padStart(2, '0') + '-' + String(nd).padStart(2, '0');
  }
  // k intervalles à partir de d, toujours recalculé depuis d (pas de dérive en fin de mois)
  function addInterval(d, nb, unit, k) {
    k = k === undefined ? 1 : k;
    nb = Number(nb) || 0;
    switch (unit) {
      case 'jour': return addDays(d, nb * k);
      case 'semaine': return addDays(d, 7 * nb * k);
      case 'mois': return addMonths(d, nb * k);
      case 'an': return addMonths(d, 12 * nb * k);
      default: throw new Error('Unité inconnue : ' + unit);
    }
  }
  function intervalDays(nb, unit) {        // ordre de grandeur, pour les recherches
    return { jour: 1, semaine: 7, mois: 30.44, an: 365.25 }[unit] * Number(nb);
  }
  function weekEnd(today) {                // dimanche de la semaine civile (lundi -> dimanche)
    const dow = (new Date(dn(today) * 86400000).getUTCDay() + 6) % 7; // lundi = 0
    return addDays(today, 6 - dow);
  }

  // ---------- Saisons ----------
  function parseMonths(s) {
    if (!s) return null;
    const a = String(s).split(',').map(x => Number(x.trim())).filter(x => x >= 1 && x <= 12);
    return a.length ? a : null;
  }
  function monthOf(d) { return Number(d.slice(5, 7)); }
  function inSeason(d, months) { return !months || months.indexOf(monthOf(d)) >= 0; }
  // Échéance hors saison : reportée au 1er jour du premier mois actif qui suit
  function applySeason(due, months) {
    if (!months || inSeason(due, months)) return due;
    let d = due.slice(0, 8) + '01';
    for (let i = 0; i < 12; i++) {
      d = addMonths(d, 1);
      if (inSeason(d, months)) return d;
    }
    return due;
  }

  // ---------- Calendrier fixe : l'occurrence soldée est la plus proche de la réalisation ----------
  function closestOccurrenceIndex(ref, nb, unit, real) {
    const est = Math.round(daysBetween(ref, real) / intervalDays(nb, unit));
    let best = est, bestDist = Infinity;
    for (let k = est - 2; k <= est + 2; k++) {
      const dist = Math.abs(daysBetween(addInterval(ref, nb, unit, k), real));
      if (dist < bestDist) { bestDist = dist; best = k; }   // égalité : on garde la plus ancienne
    }
    return best;
  }

  // ---------- Compteurs ----------
  function num(v) { if (v === null || v === undefined || String(v).trim() === '') return null; const n = Number(String(v).replace(/\s/g, '').replace(',', '.')); return isFinite(n) ? n : null; }

  // Relevés triés, avec valeur continue (une « rupture » = compteur remplacé : on garde la continuité)
  function counterSeries(idCompteur, releves) {
    const list = releves.filter(r => r.id_compteur === idCompteur && num(r.valeur) !== null)
      .slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : String(a.date_saisie) < String(b.date_saisie) ? -1 : 1));
    let offset = 0, prev = null;
    return list.map(r => {
      const v = num(r.valeur);
      if (prev !== null && String(r.rupture) === 'true') offset = prev - v;
      const cont = v + offset;
      prev = cont;
      return { id: r.id, date: r.date, raw: v, cont: cont, offset: offset, origine: r.origine, id_historique: r.id_historique || '' };
    });
  }

  function counterStats(compteur, releves, params, today) {
    const s = counterSeries(compteur.id, releves);
    const res = { series: s, last: null, avg: null, estimate: null, estimateRaw: null, estimated: false, daysSince: null, needsReading: false };
    if (!s.length) { res.needsReading = true; return res; }
    const last = s[s.length - 1];
    res.last = last;
    res.daysSince = daysBetween(last.date, today);
    const win = Number(params.moyenne_jours) || 90;
    let pts = s.filter(p => daysBetween(p.date, last.date) <= win);
    if (pts.length < 2 || daysBetween(pts[0].date, last.date) <= 0) pts = s;     // sinon tout l'historique
    const span = daysBetween(pts[0].date, last.date);
    if (pts.length >= 2 && span > 0) res.avg = (last.cont - pts[0].cont) / span;
    res.estimate = last.cont;
    if (res.avg !== null && res.daysSince > 0) { res.estimate = last.cont + res.avg * res.daysSince; res.estimated = true; }
    res.estimateRaw = res.estimate - last.offset;
    res.needsReading = res.daysSince > (Number(params.rappel_releve_jours) || 30);
    return res;
  }

  // Valeur continue à une date (relevé lié en priorité, sinon dernier relevé à cette date ou avant)
  function contAt(series, dateISO, idReleve) {
    if (idReleve) { const p = series.find(x => x.id === idReleve); if (p) return p.cont; }
    let v = null;
    series.forEach(p => { if (p.date <= dateISO) v = p.cont; });
    if (v === null && series.length) v = series[0].cont;
    return v;
  }

  // Contrôle d'une saisie de compteur : 'inferieur' (exige un changement de compteur) ou 'saut' (> 3 × la moyenne)
  function checkReading(stats, value, dateISO) {
    const v = num(value);
    if (v === null) return { ok: false, reason: 'invalide' };
    const before = stats.series.filter(p => p.date <= dateISO);          // relevés à cette date ou avant
    if (!before.length) return { ok: true };
    const prev = before[before.length - 1];
    if (v < prev.raw) return { ok: false, reason: 'inferieur', lastRaw: prev.raw };
    const days = Math.max(1, daysBetween(prev.date, dateISO));
    if (stats.avg && stats.avg > 0 && (v - prev.raw) / days > 3 * stats.avg) return { ok: false, reason: 'saut' };
    return { ok: true };
  }

  // ---------- Historique ----------
  function taskHistory(task, data) {
    return data.historique.filter(h => h.id_tache === task.id)
      .slice().sort((a, b) => (a.date_realisation < b.date_realisation ? -1 : a.date_realisation > b.date_realisation ? 1 : String(a.date_saisie) < String(b.date_saisie) ? -1 : 1));
  }

  // ---------- Couleur de jauge ----------
  function gaugeLevel(fill, params) {
    const j = (Number(params.seuil_jaune) || 50) / 100, o = (Number(params.seuil_orange) || 75) / 100, r = (Number(params.seuil_rouge) || 90) / 100;
    if (fill >= r) return 'rouge';
    if (fill >= o) return 'orange';
    if (fill >= j) return 'jaune';
    return 'vert';
  }

  const UNITS = { jour: ['jour', 'jours'], semaine: ['semaine', 'semaines'], mois: ['mois', 'mois'], an: ['an', 'ans'] };
  function intervalLabel(task) {
    const parts = [];
    if (task.declencheur !== 'compteur' && task.intervalle_nb) {
      const n = Number(task.intervalle_nb);
      parts.push(n + ' ' + UNITS[task.intervalle_unite][n > 1 ? 1 : 0]);
    }
    if (task.declencheur !== 'date' && task.intervalle_compteur) parts.push(fmtNum(num(task.intervalle_compteur)) + ' ' + (task._unite || ''));
    let s = parts.join(' / ');
    if (task.declencheur !== 'compteur' && task.mode === 'fixe') s += ' · fixe';
    return s.trim();
  }
  function fmtNum(n) {
    if (n === null || n === undefined || !isFinite(n)) return '—';
    return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f');
  }
  function fmtDate(d) { return d ? d.slice(8, 10) + '/' + d.slice(5, 7) : ''; }
  function fmtDateLong(d) { return d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : ''; }

  // ---------- Statut d'une tâche ----------
  function taskStatus(task, data, params, today) {
    const hist = taskHistory(task, data);
    const last = hist.length ? hist[hist.length - 1] : null;
    const months = parseMonths(task.mois_actifs);
    const st = { id: task.id, last: last, paused: !inSeason(today, months), months: months, time: null, counter: null, reported: false };
    const useTime = task.declencheur !== 'compteur';
    const useCounter = task.declencheur !== 'date' && task.id_compteur;

    // Ni historique ni date de référence : tâche « à dater », aucun calcul tant que la dernière réalisation n'est pas saisie
    if (!last && !task.date_reference && !(task.reporte_au && task.reporte_le)) {
      return Object.assign(st, { uninit: true, fill: 0, late: false, level: 'pause', driver: 'time', label: 'À dater : saisis la dernière réalisation', dueDate: null });
    }

    // Report en cours : il remplace l'échéance (date seule), jusqu'à la prochaine validation
    if (task.reporte_au && task.reporte_le) {
      st.reported = true;
      const start = task.reporte_le, due = task.reporte_au;
      st.time = timePart(start, due, today);
      return finish(st, task, params, today);
    }

    if (useTime) {
      let start, due;
      if (task.mode === 'fixe') {
        const ref = task.date_reference || (hist.length ? hist[0].date_realisation : today);   // sans référence : calé sur la 1re réalisation saisie
        if (last) {
          const k = closestOccurrenceIndex(ref, task.intervalle_nb, task.intervalle_unite, last.date_realisation);
          due = addInterval(ref, task.intervalle_nb, task.intervalle_unite, k + 1);
        } else {
          due = ref;                                    // jamais faite : la date de référence est la 1re échéance
        }
        start = addInterval(due, task.intervalle_nb, task.intervalle_unite, -1);
      } else {
        start = last ? last.date_realisation : (task.date_reference || today);
        due = addInterval(start, task.intervalle_nb, task.intervalle_unite, 1);
      }
      due = applySeason(due, months);
      st.time = timePart(start, due, today);
    }

    if (useCounter) {
      const c = data.compteurs.find(x => x.id === task.id_compteur);
      if (c) {
        const cs = counterStats(c, data.releves, params, today);
        const lastRel = last ? (data.releves.find(r => r.id === last.id_releve) || null) : null;
        const base = last ? contAt(cs.series, last.date_realisation, lastRel ? lastRel.id : null)
          : contAt(cs.series, task.date_reference || today, null);
        const interval = num(task.intervalle_compteur);
        if (base !== null && interval) {
          const dueCont = base + interval;
          const cur = cs.estimate;
          const remaining = dueCont - cur;
          const eta = cs.avg && cs.avg > 0 && remaining > 0 ? addDays(today, Math.round(remaining / cs.avg)) : null;
          st.counter = { unite: c.unite, base: base, dueCont: dueCont, dueRaw: dueCont - cs.last.offset, current: cur, estimated: cs.estimated,
            remaining: remaining, eta: eta, avg: cs.avg, interval: interval, fill: Math.max(0, (cur - base) / interval), late: remaining <= 0 };
        }
      }
    }
    return finish(st, task, params, today);
  }

  function timePart(start, due, today) {
    const total = Math.max(1, daysBetween(start, due));
    const left = daysBetween(today, due);
    return { start: start, due: due, daysLeft: left, fill: Math.max(0, daysBetween(start, today) / total), late: left < 0 };
  }

  function finish(st, task, params, today) {
    const t = st.time, c = st.counter;
    const tf = t ? t.fill : -1, cf = c ? c.fill : -1;
    st.driver = cf > tf ? 'counter' : 'time';
    st.fill = Math.min(1, Math.max(0, Math.max(tf, cf)));
    st.late = !!((t && t.late) || (c && c.late));
    if (st.late) st.fill = 1;
    st.level = st.paused ? 'pause' : (st.late ? 'rouge' : gaugeLevel(st.fill, params));
    // Libellé sous la jauge
    if (st.paused && !st.reported) {
      const next = st.months ? applySeason(today.slice(0, 8) + '01', st.months) : today;
      st.label = 'En pause jusqu’en ' + MOIS[monthOf(next) - 1];
    } else if (st.late) {
      if (c && c.late && (!t || !t.late || st.driver === 'counter')) st.label = 'Dépassé de ' + fmtNum(-c.remaining) + ' ' + c.unite;
      else st.label = 'En retard de ' + (-t.daysLeft) + ' jour' + (-t.daysLeft > 1 ? 's' : '');
    } else if (st.driver === 'counter' && c) {
      st.label = 'Dans ≈ ' + fmtNum(c.remaining) + ' ' + c.unite + (c.eta ? ', vers le ' + fmtDate(c.eta) : '');
    } else if (t) {
      st.label = t.daysLeft === 0 ? 'Aujourd’hui' : t.daysLeft === 1 ? 'Demain' : 'Dans ' + t.daysLeft + ' jours';
    } else st.label = 'Compteur sans relevé';
    if (st.reported) st.label = 'Reportée au ' + fmtDate(t.due) + (t.late ? ' · en retard de ' + (-t.daysLeft) + ' j' : '');
    // Date d'échéance la plus proche (pour « cette semaine » et le tri)
    st.dueDate = t ? t.due : (c && c.eta) || null;
    if (c && c.eta && t && st.driver === 'counter') st.dueDate = c.eta < t.due ? c.eta : t.due;
    return st;
  }

  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

  // Tri par urgence : retard d'abord (le plus ancien en premier), puis remplissage décroissant, pauses à la fin
  function urgencyCompare(a, b) {
    if (!!a.uninit !== !!b.uninit) return a.uninit ? 1 : -1;
    if (a.paused !== b.paused) return a.paused ? 1 : -1;
    if (a.late !== b.late) return a.late ? -1 : 1;
    if (a.late && b.late) return (a.dueDate || '') < (b.dueDate || '') ? -1 : 1;
    return b.fill - a.fill;
  }

  function isThisWeek(st, today) {
    return !st.uninit && !st.paused && !st.late && st.dueDate && st.dueDate >= today && st.dueDate <= weekEnd(today);
  }

  // Date proposée pour un report : l'échéance suivante (modifiable)
  function proposeReport(task, st, today) {
    const cands = [];
    const c = st.counter;
    if (c && task.declencheur !== 'date' && c.avg && c.avg > 0 && !st.reported) {
      let target = c.dueCont + c.interval;                   // l'échéance compteur suivante
      while (target <= c.current) target += c.interval;
      cands.push(addDays(today, Math.max(1, Math.round((target - c.current) / c.avg))));
    }
    if (st.time && task.declencheur !== 'compteur' && task.intervalle_nb) {
      let d = addInterval(st.time.due, task.intervalle_nb, task.intervalle_unite, 1);   // l'échéance de temps suivante
      if (d <= today) d = addInterval(today, task.intervalle_nb, task.intervalle_unite, 1);
      cands.push(d);
    }
    cands.sort();
    return cands[0] || addDays(today, 30);                   // « premier atteint » : la plus proche des deux
  }

  // ---------- Travaux : total, payé, reste ----------
  // Fait maison : total = somme des éléments, payé = éléments cochés.
  // Prestataire : total = devis retenu ; payé = acompte (si payé) + solde (si payé), solde = devis − acompte.
  // À venir : estimation = budget, sinon le devis le moins cher reçu.
  const A_VENIR = ['idee', 'devis', 'decide'];
  function travailMoney(t, devis, elements) {
    const dv = devis.filter(d => d.id_travail === t.id);
    const el = elements.filter(e => e.id_travail === t.id);
    const budget = num(t.budget);
    const elTotal = el.reduce((s, e) => s + (num(e.montant) || 0), 0);
    const elPaye = el.filter(e => String(e.paye) === 'true').reduce((s, e) => s + (num(e.montant) || 0), 0);
    const res = { dv: dv, el: el, budget: budget, total: null, paye: 0, reste: null, retenu: null, acompte: null, solde: null, estimation: null,
      devisTotal: null, elTotal: elTotal, elPaye: elPaye };
    const started = A_VENIR.indexOf(t.statut || 'idee') < 0 && t.statut !== 'abandonne';
    if (t.mode === 'prestataire' || (!t.mode && dv.some(d => d.statut === 'retenu'))) {
      const r = dv.find(d => d.statut === 'retenu') || null;
      res.retenu = r;
      if (r) {
        const m = num(r.montant) || 0, a = Math.min(m, num(r.acompte) || 0);
        res.devisTotal = m; res.acompte = a; res.solde = m - a;
        if (r.acompte_paye_le || r.solde_paye_le) res.paye = (r.acompte_paye_le ? a : 0) + (r.solde_paye_le ? m - a : 0);
        else res.paye = Math.min(m, num(r.montant_paye) || 0);       // données de la 2.0 : montant payé cumulé
      }
      // Achats à ta charge (éléments) en plus du devis
      if (r || el.length) { res.total = (res.devisTotal || 0) + elTotal; res.paye += elPaye; }
    } else if (t.mode === 'maison' || el.length) {
      res.total = elTotal; res.paye = elPaye;
    }
    if (res.total !== null) res.reste = Math.max(0, res.total - res.paye);
    if (!started) {
      const recus = dv.map(d => num(d.montant)).filter(x => x !== null && x > 0);
      // Budget s'il est saisi, sinon devis le moins cher + éléments prévus
      res.estimation = budget !== null ? budget : recus.length || el.length ? (recus.length ? Math.min.apply(null, recus) : 0) + elTotal : null;
    }
    return res;
  }
  function travailGroupe(t) {
    const s = t.statut || 'idee';
    return s === 'en_cours' ? 'en_cours' : s === 'termine' ? 'realise' : s === 'abandonne' ? 'abandonne' : 'a_venir';
  }
  // Acompte saisi en % ou en € → montant en €, arrondi au centime
  function acompteEuros(montant, valeur, unite) {
    const m = num(montant), v = num(valeur);
    if (m === null || v === null || v < 0) return null;
    const a = unite === '%' ? m * v / 100 : v;
    return Math.round(Math.min(a, m) * 100) / 100;
  }

  const api = { dn, iso, addDays, daysBetween, addMonths, addInterval, weekEnd, parseMonths, inSeason, applySeason,
    closestOccurrenceIndex, num, counterSeries, counterStats, contAt, checkReading, taskHistory, gaugeLevel,
    intervalLabel, fmtNum, fmtDate, fmtDateLong, taskStatus, urgencyCompare, isThisWeek, proposeReport, MOIS,
    travailMoney, travailGroupe, acompteEuros, A_VENIR };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Calc = api;
})(this);
