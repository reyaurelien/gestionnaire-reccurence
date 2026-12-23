/* Tâches maison — interface (iPhone 13 mini d'abord, MacBook ensuite). */
const APP_VERSION = '2.1';        // MAJEUR.MINEUR
const APP_DATE = '2026-12-23';    // date de mise en ligne, aaaa-mm-jj
const API_MIN = 2;                // version minimale du script

(function () {
  'use strict';
  const C = window.Calc;
  const K = { data: 'tm_data', outbox: 'tm_outbox', config: 'tm_config', ui: 'tm_ui' };
  const EMPTY = { categories: [], compteurs: [], releves: [], taches: [], historique: [], travaux: [], devis: [], parametres: {} };
  const PARAM_DEF = { seuil_jaune: '50', seuil_orange: '75', seuil_rouge: '90', moyenne_jours: '90', rappel_releve_jours: '30' };
  const PALETTE = ['#C9D7E8', '#D3E4F0', '#D5E3D8', '#DCE3EA', '#DDE8CF', '#E3DDEC', '#EDE0D2', '#D8E6E2', '#E8DCE3', '#E6E1D3'];

  // ---------- Stockage local (protégé : Safari privé peut refuser) ----------
  function load(k, def) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch (e) { return def; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* stockage indisponible */ } }

  const S = {
    data: Object.assign({}, EMPTY, load(K.data, {})),
    outbox: load(K.outbox, []),
    config: load(K.config, { url: '', jeton: '' }),
    sync: 'idle',              // idle | busy | ok | err | off | config
    syncMsg: '',
    lastSync: load('tm_last', null),
    api: load('tm_api', null),
    openCat: load('tm_opencat', null),
    tab: 'accueil', stack: [], sheet: null, filter: 'tout', gestion: 'Taches',
    form: null, toast: null
  };

  // ---------- Utilitaires ----------
  function today() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function uid(p) { return p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
  function params() { return Object.assign({}, PARAM_DEF, S.data.parametres || {}); }
  function byOrder(a, b) { return (Number(a.ordre) || 0) - (Number(b.ordre) || 0); }
  function isOn(v) { return String(v) !== 'false'; }
  function cat(id) { return S.data.categories.find(c => c.id === id) || { nom: '—', couleur: '#DCE3EA' }; }
  function cpt(id) { return S.data.compteurs.find(c => c.id === id) || null; }
  function task(id) { return S.data.taches.find(t => t.id === id) || null; }
  function hasCounter(t) { return t && t.declencheur !== 'date' && t.id_compteur && cpt(t.id_compteur); }
  function status(t) { const s = C.taskStatus(Object.assign({ _unite: (cpt(t.id_compteur) || {}).unite }, t), S.data, params(), today()); return s; }
  function stats(c) { return C.counterStats(c, S.data.releves, params(), today()); }
  function ivLabel(t) { return C.intervalLabel(Object.assign({ _unite: (cpt(t.id_compteur) || {}).unite || '' }, t)); }
  function activeTasks() {
    return S.data.taches.filter(t => isOn(t.active) && isOn(cat(t.id_categorie).active));
  }

  // Pictogrammes Tabler Icons, version outline (licence MIT), trait 2
  const TABLER = {"home": "<path d=\"M5 12l-2 0l9 -9l9 9l-2 0\" /><path d=\"M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2 -2v-7\" /><path d=\"M9 21v-6a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v6\" />", "layout-grid": "<path d=\"M4 5a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -4\" /><path d=\"M14 5a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -4\" /><path d=\"M4 15a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -4\" /><path d=\"M14 15a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -4\" />", "gauge": "<path d=\"M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0\" /><path d=\"M11 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0\" /><path d=\"M13.41 10.59l2.59 -2.59\" /><path d=\"M7 12a5 5 0 0 1 5 -5\" />", "pencil": "<path d=\"M4 20h4l10.5 -10.5a2.828 2.828 0 1 0 -4 -4l-10.5 10.5v4\" /><path d=\"M13.5 6.5l4 4\" />", "refresh": "<path d=\"M20 11a8.1 8.1 0 0 0 -15.5 -2m-.5 -4v4h4\" /><path d=\"M4 13a8.1 8.1 0 0 0 15.5 2m.5 4v-4h-4\" />", "cloud-off": "<path d=\"M9.58 5.548c.24 -.11 .492 -.207 .752 -.286c1.88 -.572 3.956 -.193 5.444 1c1.488 1.19 2.162 3.007 1.77 4.769h.99c1.913 0 3.464 1.56 3.464 3.486c0 .957 -.383 1.824 -1.003 2.454m-2.997 1.033h-11.343c-2.572 -.004 -4.657 -2.011 -4.657 -4.487c0 -2.475 2.085 -4.482 4.657 -4.482c.13 -.582 .37 -1.128 .7 -1.62\" /><path d=\"M3 3l18 18\" />", "hammer": "<path d=\"M11.414 10l-7.383 7.418a2.091 2.091 0 0 0 0 2.967a2.11 2.11 0 0 0 2.976 0l7.407 -7.385\" /><path d=\"M18.121 15.293l2.586 -2.586a1 1 0 0 0 0 -1.414l-7.586 -7.586a1 1 0 0 0 -1.414 0l-2.586 2.586a1 1 0 0 0 0 1.414l7.586 7.586a1 1 0 0 0 1.414 0\" />", "chevron-down": "<path d=\"M6 9l6 6l6 -6\" />", "alert-circle": "<path d=\"M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0\" /><path d=\"M12 8v4\" /><path d=\"M12 16h.01\" />"};
  function tab(n, size) { return '<svg viewBox="0 0 24 24" width="' + (size || 24) + '" height="' + (size || 24) + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + TABLER[n] + '</svg>'; }
  const ICON = {
    settings: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 8h9M19 8h1M4 16h1M11 16h9"/><circle cx="16" cy="8" r="2.6"/><circle cx="8" cy="16" r="2.6"/></svg>',
    back: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
    home: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-6h4v6"/></svg>',
    grid: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/></svg>',
    gauge: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 17a8 8 0 1 1 16 0"/><path d="M12 17l4-5"/></svg>',
    pen: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
    up: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>',
    down: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>'
  };

  // ---------- Application locale des actions (même logique que le script) ----------
  function applyLocal(a, p, d) {
    const now = new Date().toISOString();
    const upsert = (list, obj) => { const i = list.findIndex(x => x.id === obj.id); if (i >= 0) list[i] = Object.assign({}, list[i], obj); else list.push(Object.assign({}, obj)); };
    const listOf = { Categories: 'categories', Taches: 'taches', Compteurs: 'compteurs', Travaux: 'travaux', Devis: 'devis' };
    switch (a) {
      case 'valider':
        if (d.historique.some(h => h.id === p.id)) break;
        if (p.releve) d.releves.push({ id: p.releve.id, id_compteur: p.releve.id_compteur, date: p.date_realisation, valeur: String(p.releve.valeur), origine: 'validation', id_historique: p.id, rupture: p.releve.rupture ? 'true' : '', date_saisie: now });
        d.historique.push({ id: p.id, id_tache: p.id_tache, date_realisation: p.date_realisation, id_releve: p.releve ? p.releve.id : '', commentaire: p.commentaire || '', date_saisie: now });
        upsert(d.taches, { id: p.id_tache, reporte_le: '', reporte_au: '' });
        break;
      case 'supprimer_historique': {
        const h = d.historique.find(x => x.id === p.id);
        if (h && h.id_releve) d.releves = d.releves.filter(r => r.id !== h.id_releve);
        d.historique = d.historique.filter(x => x.id !== p.id);
        break;
      }
      case 'modifier_historique': {
        const h = d.historique.find(x => x.id === p.id); if (!h) break;
        h.date_realisation = p.date_realisation; h.commentaire = p.commentaire || '';
        const r = h.id_releve && d.releves.find(x => x.id === h.id_releve);
        if (r) { r.date = p.date_realisation; if (p.valeur !== undefined && p.valeur !== '') r.valeur = String(p.valeur); }
        break;
      }
      case 'releve':
        if (!d.releves.some(r => r.id === p.id)) d.releves.push({ id: p.id, id_compteur: p.id_compteur, date: p.date, valeur: String(p.valeur), origine: 'manuel', id_historique: '', rupture: p.rupture ? 'true' : '', date_saisie: now });
        break;
      case 'supprimer_releve': d.releves = d.releves.filter(r => r.id !== p.id); break;
      case 'enregistrer':
        upsert(d[listOf[p.table]], p.obj);
        if (p.table === 'Compteurs' && p.releve_initial && p.releve_initial.valeur !== '' && !d.releves.some(r => r.id === p.releve_initial.id))
          d.releves.push({ id: p.releve_initial.id, id_compteur: p.obj.id, date: p.releve_initial.date, valeur: String(p.releve_initial.valeur), origine: 'initial', id_historique: '', rupture: '', date_saisie: now });
        break;
      case 'reordonner': p.ids.forEach((id, i) => { const o = d[listOf[p.table]].find(x => x.id === id); if (o) o.ordre = String(i + 1); }); break;
      case 'supprimer_definitif':
        if (p.table === 'Taches') {
          const ids = d.historique.filter(h => h.id_tache === p.id).map(h => h.id_releve);
          d.releves = d.releves.filter(r => ids.indexOf(r.id) < 0);
          d.historique = d.historique.filter(h => h.id_tache !== p.id);
        }
        if (p.table === 'Compteurs') d.releves = d.releves.filter(r => r.id_compteur !== p.id);
        if (p.table === 'Travaux') d.devis = d.devis.filter(x => x.id_travail !== p.id);
        d[listOf[p.table]] = d[listOf[p.table]].filter(x => x.id !== p.id);
        break;
      case 'reporter': upsert(d.taches, { id: p.id_tache, reporte_le: p.reporte_le, reporte_au: p.reporte_au }); break;
      case 'annuler_report': upsert(d.taches, { id: p.id_tache, reporte_le: '', reporte_au: '' }); break;
      case 'parametres': d.parametres = Object.assign({}, d.parametres, p.valeurs); break;
    }
  }

  function send(action, payload) {
    applyLocal(action, payload, S.data);
    S.outbox.push({ id: uid('q'), action: action, payload: payload });
    save(K.data, S.data); save(K.outbox, S.outbox);
    render();
    sync();
  }

  // ---------- Synchronisation ----------
  let syncing = false, again = false;
  async function sync() {
    if (!S.config.url || !S.config.jeton) { S.sync = 'config'; softRender(); return; }
    if (syncing) { again = true; return; }
    syncing = true; S.sync = 'busy'; renderHeader();
    try {
      while (S.outbox.length) {
        const item = S.outbox[0];
        const res = await post(item.action, item.payload);
        checkApi(res);
        if (!res.ok) {
          if (/Jeton/.test(res.error)) throw new Error(res.error);
          toast('Refusé par le script : ' + res.error);       // action refusée : on l'abandonne, les données serveur font foi
        }
        S.outbox.shift(); save(K.outbox, S.outbox);
      }
      const res = await get();
      checkApi(res);
      if (!res.ok) throw new Error(res.error);
      const d = Object.assign({}, EMPTY, res.data);
      S.outbox.forEach(it => applyLocal(it.action, it.payload, d));  // saisies arrivées pendant la synchro
      S.data = d; save(K.data, d);
      S.lastSync = new Date().toISOString(); save('tm_last', S.lastSync);
      S.sync = 'ok'; S.syncMsg = '';
    } catch (e) {
      const offline = !navigator.onLine || e instanceof TypeError;
      S.sync = offline ? 'off' : 'err';
      S.syncMsg = offline ? 'Hors ligne' : String(e.message || e);
    }
    syncing = false;
    softRender();
    if (again) { again = false; sync(); }
  }
  function checkApi(res) { if (res && res.api !== undefined) { S.api = res.api; save('tm_api', res.api); } }
  function get() { return post('tout', {}); }
  async function post(action, payload) {
    const r = await fetch(S.config.url, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ jeton: S.config.jeton, action: action, payload: payload }) });
    return r.json();
  }

  // ---------- Toast (bandeau Annuler) ----------
  let toastTimer = null;
  function toast(text, actionLabel, fn, ms) {
    S.toast = { text: text, label: actionLabel, fn: fn };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { S.toast = null; renderToast(); }, ms || 4000);
    renderToast();
  }
  function renderToast() {
    let el = document.getElementById('toast');
    if (!S.toast) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.classList.toggle('top', !!S.sheet);                      // fenêtre ouverte : bandeau en haut pour ne rien masquer
    el.innerHTML = '<span>' + esc(S.toast.text) + '</span>' + (S.toast.label ? '<button data-a="toast">' + esc(S.toast.label) + '</button>' : '');
  }

  // ---------- Rendu ----------
  const app = document.getElementById('app');
  function view() { return S.stack.length ? S.stack[S.stack.length - 1] : null; }

  function syncHtml() {
    const n = S.outbox.length;
    const m = { idle: ['', 'Synchronisation…', 'refresh'], busy: ['busy', 'Synchronisation en cours', 'refresh'], ok: ['', 'À jour', 'refresh'],
      err: ['err', 'Échec de la synchronisation', 'alert-circle'], off: ['off', 'Hors ligne', 'cloud-off'], config: ['err', 'Connexion à configurer', 'alert-circle'] }[S.sync] || ['', '', 'refresh'];
    const txt = m[1] + (n ? ' · ' + n + ' en attente' : '');
    return '<button class="sync ' + m[0] + '" id="sync" data-a="sync" aria-label="' + esc(txt) + '" title="' + esc(txt) + '">' + tab(m[2]) + (n ? '<b>' + n + '</b>' : '') + '</button>';
  }
  function renderHeader() { const el = document.getElementById('sync'); if (el) el.outerHTML = syncHtml(); }

  function header(title, sub) {
    const v = view();
    return '<header class="appbar' + (sub ? ' sub' : '') + '">' +
      (sub ? '<button data-a="back" aria-label="Retour">' + ICON.back + '</button>' : '') +
      '<h1>' + esc(title) + '</h1>' + syncHtml() +
      '<button class="' + (v && v.type === 'reglages' ? 'on' : '') + '" data-a="settings" aria-label="Réglages" title="Réglages">' + ICON.settings + '</button>' +
      '</header>';
  }

  // Saisie en cours : formulaire ou fenêtre ouverts, ou champ actif
  function editing() {
    const a = document.activeElement;
    return !!(S.form || S.sheet || (a && a.matches && a.matches('input,textarea,select')));
  }
  // Rendu déclenché par une synchro : pendant une saisie, seul l'indicateur du bandeau change ;
  // l'écran sera redessiné à la prochaine action (navigation, fermeture, enregistrement)
  function softRender() {
    if (editing()) { renderHeader(); S.pendingRender = true; return; }
    render();
  }

  function render() {
    // Ne rien perdre : on recopie ce qui est saisi avant de remplacer l'écran
    if (S.form) readForm();
    if (S.sheet) readSheet();
    const cfg = document.getElementById('cfg');
    if (cfg) { S.cfgDraft = {}; Array.from(cfg.elements).forEach(el => { if (el.name) S.cfgDraft[el.name] = el.value; }); }
    S.pendingRender = false;
    const v = view();
    let html;
    if (!v) {
      html = header('Gestionnaire') + '<main>' + banners() + ({ accueil: vAccueil, categories: vCategories, compteurs: vCompteurs, travaux: vTravaux, gestion: vGestion }[S.tab])() + '</main>';
    } else if (v.type === 'detail') html = vDetail(v.id);
    else if (v.type === 'travail') html = vTravail(v.id);
    else if (v.type === 'form') html = vForm();
    else if (v.type === 'reglages') html = vReglages();
    const y = window.scrollY;
    app.innerHTML = html + (S.sheet ? vSheet() : '');
    renderTabs(!v && !S.sheet);
    if (S.keepScroll) window.scrollTo(0, y);
    S.keepScroll = false;
    renderToast();
  }

  function banners() {
    let h = '';
    if (S.sync === 'config') h += '<div class="banner"><span>Renseigne l’adresse du script et le jeton.</span><button class="btn primary" data-a="settings">Réglages</button></div>';
    if (S.api !== null && S.api < API_MIN) h += '<div class="banner err"><span>Script à mettre à jour (version ' + S.api + ', ' + API_MIN + ' requise)</span></div>';
    if (S.sync === 'off') h += '<div class="banner"><span>Hors ligne' + (S.outbox.length ? ' · ' + S.outbox.length + ' saisie' + (S.outbox.length > 1 ? 's' : '') + ' en attente' : '') + '</span><button class="btn" data-a="sync">Réessayer</button></div>';
    if (S.sync === 'err' && S.syncMsg) h += '<div class="banner err"><span>' + esc(S.syncMsg) + '</span><button class="btn" data-a="sync">Réessayer</button></div>';
    return h;
  }

  function renderTabs(show) {
    const nav = document.getElementById('tabbar'); if (!nav) return;
    nav.hidden = !show;
    if (!show) return;
    const t = [['accueil', 'Accueil', 'home'], ['categories', 'Catégories', 'layout-grid'], ['compteurs', 'Compteurs', 'gauge'], ['travaux', 'Travaux', 'hammer'], ['gestion', 'Gestion', 'pencil']];
    nav.innerHTML = t.map(x => '<button data-a="tab" data-v="' + x[0] + '"' + (S.tab === x[0] ? ' aria-current="page"' : '') + '>' + tab(x[2], 26) + x[1] + '</button>').join('');
  }

  function gauge(st, cls) { return '<div class="' + (cls || 'gauge') + '"><i class="lv-' + st.level + '" style="width:' + Math.round(st.fill * 100) + '%"></i></div>'; }

  function taskCard(t, st) {
    const c = cat(t.id_categorie);
    const cnt = hasCounter(t) ? ' · ' + esc(cpt(t.id_compteur).nom) : '';
    return '<article class="card task' + ((st.paused && !st.reported) || st.uninit ? ' pause' : '') + '">' +
      '<button class="body" data-a="detail" data-id="' + t.id + '">' +
      '<div class="cat"><i class="dot" style="background:' + esc(c.couleur) + '"></i>' + esc(c.nom) + cnt + '</div>' +
      '<div class="name">' + esc(t.nom) + '</div>' + gauge(st) +
      '<div class="meta"><span class="st' + (st.late || st.level === 'rouge' ? ' late' : '') + '">' + esc(st.uninit ? 'À dater' : st.label) + '</span><span class="iv">' + esc(ivLabel(t)) + '</span></div>' +
      '</button><button class="btn fait" data-a="fait" data-id="' + t.id + '">' + (st.uninit ? 'Dater' : 'Fait') + '</button></article>';
  }

  // ----- Accueil -----
  function vAccueil() {
    const td = today();
    const list = activeTasks().map(t => ({ t: t, st: status(t) }));
    const late = list.filter(x => x.st.late && !x.st.paused);
    const week = list.filter(x => C.isThisWeek(x.st, td));
    let h = '<div class="tiles">' +
      '<button class="tile late' + (S.filter === 'retard' ? ' sel' : '') + '" data-a="filter" data-v="retard"><b>' + late.length + '</b><span>En retard</span></button>' +
      '<button class="tile week' + (S.filter === 'semaine' ? ' sel' : '') + '" data-a="filter" data-v="semaine"><b>' + week.length + '</b><span>Cette semaine</span></button></div>';
    S.data.compteurs.filter(c => isOn(c.actif)).forEach(c => {
      const s = stats(c);
      if (s.needsReading) h += '<div class="banner"><span><b>' + esc(c.nom) + '</b> · ' + (s.last ? 'dernier relevé il y a ' + s.daysSince + ' jours' : 'aucun relevé') + '</span><button class="btn primary" data-a="releve" data-id="' + c.id + '">Relever</button></div>';
    });
    const uninit = list.filter(x => x.st.uninit);
    if (uninit.length) h += '<div class="banner warn"><span><b>' + uninit.length + ' tâche' + (uninit.length > 1 ? 's' : '') + ' à dater</b> · indique la dernière réalisation</span>' +
      (S.filter === 'init' ? '<button class="btn" data-a="filter" data-v="tout">Tout voir</button>' : '<button class="btn primary" data-a="filter" data-v="init">Dater</button>') + '</div>';
    const cats = S.data.categories.filter(c => isOn(c.active)).sort(byOrder);
    h += '<div class="chips"><button class="chip' + (S.filter === 'tout' ? ' on' : '') + '" data-a="filter" data-v="tout">Tout</button>' +
      cats.map(c => '<button class="chip' + (S.filter === c.id ? ' on' : '') + '" data-a="filter" data-v="' + c.id + '">' + esc(c.nom) + '</button>').join('') + '</div>';
    let shown = list;
    if (S.filter === 'retard') shown = late; else if (S.filter === 'semaine') shown = week; else if (S.filter === 'init') shown = uninit;
    else if (S.filter !== 'tout') shown = list.filter(x => x.t.id_categorie === S.filter);
    shown.sort((a, b) => C.urgencyCompare(a.st, b.st));
    if (!S.data.taches.length && S.sync !== 'config') h += '<p class="empty">Aucune tâche. Crée-en une dans Gestion.</p>';
    else if (!shown.length) h += '<p class="empty">Rien à afficher pour ce filtre.</p>';
    h += shown.map(x => taskCard(x.t, x.st)).join('');
    return h;
  }

  // ----- Vue par catégorie -----
  // Catégories en accordéon : une seule ouverte à la fois, état mémorisé sur l'appareil
  function vCategories() {
    const td = today();
    const cats = S.data.categories.filter(c => isOn(c.active)).sort(byOrder);
    const h = cats.map(c => {
      const items = S.data.taches.filter(t => t.id_categorie === c.id && isOn(t.active)).map(t => ({ t: t, st: status(t) }))
        .sort((a, b) => C.urgencyCompare(a.st, b.st));
      const nLate = items.filter(x => x.st.late && !x.st.paused).length;
      const nWeek = items.filter(x => C.isThisWeek(x.st, td)).length;
      const nInit = items.filter(x => x.st.uninit).length;
      const open = S.openCat === c.id;
      const sum = [items.length + ' tâche' + (items.length > 1 ? 's' : '')];
      if (nLate) sum.push('<b class="late">' + nLate + ' en retard</b>');
      if (nWeek) sum.push(nWeek + ' cette semaine');
      if (nInit) sum.push(nInit + ' à dater');
      return '<section class="card group' + (open ? ' open' : '') + '"><button class="cat-head" data-a="togglecat" data-id="' + c.id + '" aria-expanded="' + open + '">' +
        '<i class="dot" style="width:12px;height:12px;background:' + esc(c.couleur) + '"></i><span class="cat-name">' + esc(c.nom) + '<small>' + sum.join(' · ') + '</small></span>' +
        '<span class="chev">' + tab('chevron-down') + '</span></button>' +
        (open ? (items.length ? items.map(x => '<button class="row" data-a="detail" data-id="' + x.t.id + '"><span class="t">' + esc(x.t.nom) + '</span>' +
          gauge(x.st, 'mini') + '<span class="s' + (x.st.late ? ' late' : '') + '">' + esc(shortLabel(x.st)) + '</span></button>').join('') :
          '<p class="small" style="padding:6px 0 10px">Aucune tâche</p>') : '') + '</section>';
    }).join('');
    return h || '<p class="empty">Aucune catégorie.</p>';
  }
  function shortLabel(st) {
    if (st.uninit) return 'à dater';
    if (st.paused && !st.reported) return 'en pause';
    if (st.reported) return 'reportée ' + C.fmtDate(st.time.due);
    if (st.late) return st.driver === 'counter' && st.counter && st.counter.late ? '+' + C.fmtNum(-st.counter.remaining) + ' ' + st.counter.unite : '+' + (-st.time.daysLeft) + ' j';
    if (st.driver === 'counter' && st.counter) return '≈ ' + C.fmtNum(st.counter.remaining) + ' ' + st.counter.unite;
    return st.time ? st.time.daysLeft + ' j' : '';
  }

  // ----- Compteurs -----
  function counterValue(c, s) {
    if (!s.last) return 'Aucun relevé';
    return (s.estimated ? '≈ ' : '') + C.fmtNum(s.estimateRaw) + ' ' + esc(c.unite);
  }
  function vCompteurs() {
    const list = S.data.compteurs.filter(c => isOn(c.actif)).sort(byOrder);
    if (!list.length) return '<p class="empty">Aucun compteur. Crée tes véhicules dans Gestion › Compteurs.</p>';
    return list.map(c => {
      const s = stats(c);
      const linked = S.data.taches.filter(t => t.id_compteur === c.id && isOn(t.active) && t.declencheur !== 'date');
      const info = s.last ? (s.estimated ? 'Estimé · ' : '') + 'relevé ' + C.fmtNum(s.last.raw) + ' ' + esc(c.unite) + ' le ' + C.fmtDate(s.last.date) +
        (s.avg !== null ? ' · moyenne ' + (Math.round(s.avg * 10) / 10).toString().replace('.', ',') + ' ' + esc(c.unite) + '/j' : ' · pas de moyenne (1 seul relevé)') : 'Fais un premier relevé.';
      const rel = s.series.slice().reverse().slice(0, 6);
      return '<section class="card sec"><div style="display:flex;justify-content:space-between;align-items:baseline"><h2 style="margin:0;font-size:17px">' + esc(c.nom) + '</h2><span class="small">' + esc(c.unite) + '</span></div>' +
        '<div><div class="big-val">' + counterValue(c, s) + '</div><div class="small">' + info + '</div></div>' +
        '<div class="banner' + (s.needsReading ? ' warn' : '') + '"><span>' + (s.needsReading ? (s.last ? 'Pas de relevé depuis ' + s.daysSince + ' jours' : 'Aucun relevé') : 'Relevé à jour') + '</span><button class="btn primary" data-a="releve" data-id="' + c.id + '">Relever</button></div>' +
        (linked.length ? '<div><h3>Tâches liées</h3>' + linked.map(t => { const st = status(t); return '<button class="row" data-a="detail" data-id="' + t.id + '"><span class="t">' + esc(t.nom) + '</span><span class="s' + (st.late || st.level === 'rouge' ? ' late' : '') + '">' + esc(shortLabel(st)) + '</span></button>'; }).join('') + '</div>' : '') +
        (rel.length ? '<div><h3>Relevés</h3>' + rel.map(r => '<button class="row" data-a="relmenu" data-id="' + r.id + '"><span class="t">' + C.fmtDateLong(r.date) + '</span><span class="s" style="color:var(--ink)">' + C.fmtNum(r.raw) + '</span><span class="s">' + ({ manuel: 'manuel', validation: 'tâche', initial: 'initial' }[r.origine] || '') + '</span></button>').join('') + '</div>' : '') +
        '</section>';
    }).join('');
  }

  // ----- Détail d'une tâche -----
  function vDetail(id) {
    const t = task(id);
    if (!t) return header('Tâche', true) + '<main><p class="empty">Tâche introuvable.</p></main>';
    const st = status(t), c = cat(t.id_categorie);
    const cnt = hasCounter(t) ? cpt(t.id_compteur) : null;
    let h = header(c.nom + (cnt ? ' · ' + cnt.nom : ''), true) + '<main class="has-bar"><div><h1 class="title">' + esc(t.nom) + '</h1>' + (t.consigne ? '<p class="consigne">' + esc(t.consigne) + '</p>' : '') + '</div>';
    h += '<section class="card sec">';
    if (st.uninit) h += '<div class="banner warn"><span>Jamais datée : indique la dernière réalisation, ou démarre le cycle aujourd’hui.</span></div>';
    if (st.reported) h += '<div class="banner"><span>Reportée au ' + C.fmtDateLong(st.time.due) + '</span><button class="btn" data-a="unreport" data-id="' + t.id + '">Annuler le report</button></div>';
    if (st.paused) h += '<div class="small">' + esc(st.reported ? 'Hors saison' : st.label) + '</div>';
    if (t.declencheur === 'premier') h += '<div class="small">Premier atteint · la jauge suit l’échéance la plus proche</div>';
    if (st.counter && !st.reported) {
      const k = st.counter, lv = k.late ? 'rouge' : C.gaugeLevel(Math.min(1, k.fill), params());
      h += '<div><div class="meta" style="margin:0 0 6px;font-size:14px;color:var(--ink)"><b style="font-weight:600">Compteur</b><span class="st' + (k.late ? ' late' : '') + '">' +
        (k.late ? 'Dépassé de ' + C.fmtNum(-k.remaining) + ' ' + k.unite : '≈ ' + C.fmtNum(k.remaining) + ' ' + k.unite + (k.eta ? ' · vers le ' + C.fmtDate(k.eta) : '')) + '</span></div>' +
        '<div class="gauge" style="height:10px"><i class="lv-' + lv + '" style="width:' + Math.round(Math.min(1, k.fill) * 100) + '%"></i></div>' +
        '<div class="small" style="margin-top:6px">Échéance ' + C.fmtNum(k.dueRaw) + ' ' + k.unite + ' · actuel ' + (k.estimated ? '≈ ' : '') + C.fmtNum(k.current - (k.dueCont - k.dueRaw)) + ' ' + k.unite + (k.estimated ? ' (estimé)' : '') + '</div></div>';
    } else if (t.declencheur !== 'date' && !st.reported) h += '<div class="small">Compteur : ' + (cnt ? 'aucun relevé, fais un relevé.' : 'aucun compteur choisi.') + '</div>';
    if (st.time) {
      const k = st.time, lv = k.late ? 'rouge' : st.paused && !st.reported ? 'pause' : C.gaugeLevel(Math.min(1, k.fill), params());
      h += '<div><div class="meta" style="margin:0 0 6px;font-size:14px;color:var(--ink)"><b style="font-weight:600">Temps</b><span class="st' + (k.late ? ' late' : '') + '">' +
        (k.late ? 'En retard de ' + (-k.daysLeft) + ' j' : k.daysLeft === 0 ? 'aujourd’hui' : 'dans ' + k.daysLeft + ' jours') + '</span></div>' +
        '<div class="gauge" style="height:10px"><i class="lv-' + lv + '" style="width:' + Math.round(Math.min(1, k.fill) * 100) + '%"></i></div>' +
        '<div class="small" style="margin-top:6px">Échéance ' + C.fmtDateLong(k.due) + (st.reported ? '' : ' · ' + esc(ivLabel(t))) + '</div></div>';
    }
    h += '</section>';
    const trig = { date: 'Date', compteur: 'Compteur', premier: 'Premier atteint' }[t.declencheur];
    const months = C.parseMonths(t.mois_actifs);
    h += '<section class="card sec" style="padding-bottom:4px"><h3>Réglages</h3><div class="kv"><span>Déclencheur</span><span>' + trig + '</span><span>Intervalle</span><span>' + esc(ivLabel(t)) + '</span>' +
      (t.declencheur !== 'compteur' ? '<span>Récurrence</span><span>' + (t.mode === 'fixe' ? 'Calendrier fixe' : 'Depuis la réalisation') + '</span>' : '') +
      '<span>Mois actifs</span><span>' + (months ? months.map(m => C.MOIS[m - 1].slice(0, 4)).join(', ') : 'Toute l’année') + '</span></div></section>';
    const hist = C.taskHistory(t, S.data).slice().reverse();
    h += '<section class="card sec"><h3>Historique</h3>' + (hist.length ? hist.map(x => {
      const r = x.id_releve && S.data.releves.find(y => y.id === x.id_releve);
      return '<button class="row" data-a="hist" data-id="' + x.id + '" style="flex-direction:column;align-items:stretch;gap:2px;padding:10px 0">' +
        '<span style="display:flex;justify-content:space-between;font-size:15px"><span>' + C.fmtDateLong(x.date_realisation) + '</span><span>' + (r ? C.fmtNum(C.num(r.valeur)) + ' ' + esc(cnt ? cnt.unite : '') : '') + '</span></span>' +
        (x.commentaire ? '<span class="small">' + esc(x.commentaire) + '</span>' : '') + '</button>';
    }).join('') + '<p class="small" style="margin:0">Touche une ligne pour la modifier ou la supprimer.</p>' : '<p class="small" style="margin:0">Jamais réalisée.</p>') + '</section>';
    h += '</main><div class="bar"><button class="btn big" data-a="edit" data-table="Taches" data-id="' + t.id + '">Modifier</button><button class="btn primary big" style="flex:1" data-a="fait" data-id="' + t.id + '">' + (st.uninit ? 'Dater' : 'Fait') + '</button></div>';
    return h;
  }

  // ----- Travaux -----
  const STATUTS = [['en_cours', 'En cours'], ['decide', 'Décidé'], ['devis', 'Devis en cours'], ['idee', 'Idée'], ['termine', 'Terminé'], ['abandonne', 'Abandonné']];
  const STATUT_ORDRE = ['idee', 'devis', 'decide', 'en_cours', 'termine', 'abandonne'];
  const PRIO = { haute: 'Priorité haute', moyenne: 'Priorité moyenne', basse: 'Priorité basse' };
  const DSTATUT = [['demande', 'Demandé'], ['recu', 'Reçu'], ['retenu', 'Retenu'], ['refuse', 'Refusé']];
  function eur(n) { return n === null || n === undefined || !isFinite(n) ? '—' : C.fmtNum(n) + ' €'; }
  function lbl(list, k) { const x = list.find(y => y[0] === k); return x ? x[1] : k; }
  function money(t) {                         // montants d'un projet : devis retenus = engagé
    const dv = S.data.devis.filter(d => d.id_travail === t.id);
    const ret = dv.filter(d => d.statut === 'retenu');
    const engage = ret.reduce((a, d) => a + (C.num(d.montant) || 0), 0);
    const paye = ret.reduce((a, d) => a + (C.num(d.montant_paye) || 0), 0);
    return { dv: dv, ret: ret, budget: C.num(t.budget), engage: ret.length ? engage : null, paye: paye, final: C.num(t.montant_final) };
  }
  function payBar(paid, total) {
    if (!total) return '';
    const pc = Math.min(1, paid / total);
    return '<div class="gauge" style="height:8px"><i class="lv-' + (pc >= 1 ? 'vert' : 'paye') + '" style="width:' + Math.round(pc * 100) + '%"></i></div>' +
      '<div class="meta"><span>Payé ' + eur(paid) + ' / ' + eur(total) + '</span><span>' + Math.round(pc * 100) + ' %</span></div>';
  }
  function vTravaux() {
    const list = S.data.travaux.filter(t => isOn(t.active));
    const vivants = list.filter(t => t.statut !== 'abandonne');
    let prevu = 0, engage = 0, paye = 0;
    vivants.forEach(t => { const m = money(t); prevu += m.budget || 0; engage += m.engage || 0; paye += m.paye; });
    let h = '<section class="card sec"><div class="totals"><div><span class="small">Budget prévu</span><b>' + eur(prevu) + '</b></div><div><span class="small">Engagé</span><b>' + eur(engage) + '</b></div><div><span class="small">Payé</span><b>' + eur(paye) + '</b></div></div>' + payBar(paye, engage) + '</section>';
    h += '<button class="btn primary big" data-a="new" data-table="Travaux">Nouveau projet</button>';
    if (!list.length) return h + '<p class="empty">Aucun projet. Ajoute les travaux que vous envisagez.</p>';
    const prioRank = { haute: 0, moyenne: 1, basse: 2 };
    STATUTS.forEach(([k, l]) => {
      const arr = list.filter(t => (t.statut || 'idee') === k).sort((a, b) => (prioRank[a.priorite] ?? 1) - (prioRank[b.priorite] ?? 1) || byOrder(a, b));
      if (!arr.length) return;
      h += '<h3 class="label" style="margin:6px 2px 0">' + l + ' · ' + arr.length + '</h3>' + arr.map(t => {
        const m = money(t);
        const meta = [t.zone, t.priorite === 'haute' ? 'priorité haute' : ''].filter(Boolean).join(' · ');
        const amounts = ['Budget ' + eur(m.budget)];
        if (m.engage !== null) amounts.push('engagé ' + eur(m.engage));
        if (t.statut === 'termine' && m.final !== null) amounts.push('final ' + eur(m.final));
        const nd = m.dv.length;
        return '<button class="card proj" data-a="travail" data-id="' + t.id + '"><div class="cat">' + esc(meta || '—') + '</div><div class="name">' + esc(t.nom) + '</div>' +
          '<div class="small">' + amounts.join(' · ') + (nd ? ' · ' + nd + ' devis' + (m.ret.length ? ' (' + m.ret.length + ' retenu' + (m.ret.length > 1 ? 's' : '') + ')' : '') : '') + '</div>' +
          (m.engage ? '<div style="margin-top:8px">' + payBar(m.paye, m.engage) + '</div>' : '') + '</button>';
      }).join('');
    });
    const arch = S.data.travaux.filter(t => !isOn(t.active));
    if (arch.length) h += '<section class="card group"><h2>Archivés<small>' + arch.length + '</small></h2>' + arch.map(t => '<button class="row" data-a="travail" data-id="' + t.id + '"><span class="t">' + esc(t.nom) + '</span></button>').join('') + '</section>';
    return h;
  }
  function vTravail(id) {
    const t = S.data.travaux.find(x => x.id === id);
    if (!t) return header('Projet', true) + '<main><p class="empty">Projet introuvable.</p></main>';
    const m = money(t);
    let h = header(t.zone || 'Travaux', true) + '<main class="has-bar"><div><h1 class="title">' + esc(t.nom) + '</h1>' + (t.description ? '<p class="consigne">' + esc(t.description) + '</p>' : '') + '</div>';
    h += '<section class="card sec" style="padding-bottom:4px"><div class="kv"><span>Statut</span><span>' + lbl(STATUTS, t.statut || 'idee') + '</span><span>Priorité</span><span>' + esc((PRIO[t.priorite] || '—').replace('Priorité ', '')) + '</span>' +
      (t.date_souhaitee ? '<span>Souhaité pour</span><span>' + C.fmtDateLong(t.date_souhaitee) + '</span>' : '') +
      (t.date_debut ? '<span>Début</span><span>' + C.fmtDateLong(t.date_debut) + '</span>' : '') + (t.date_fin ? '<span>Fin</span><span>' + C.fmtDateLong(t.date_fin) + '</span>' : '') +
      '<span>Budget estimé</span><span>' + eur(m.budget) + '</span><span>Engagé (devis retenus)</span><span>' + eur(m.engage) + '</span>' +
      (m.final !== null ? '<span>Montant final</span><span>' + eur(m.final) + '</span>' : '') + '</div></section>';
    if (m.engage) h += '<section class="card sec"><h3>Paiements</h3>' + payBar(m.paye, m.engage) + '</section>';
    const dv = m.dv.slice().sort((a, b) => (a.statut === 'refuse') - (b.statut === 'refuse') || (C.num(a.montant) ?? Infinity) - (C.num(b.montant) ?? Infinity));
    h += '<section class="card sec"><h3>Devis · ' + dv.length + '</h3>' + (dv.length ? dv.map(d => {
      const mt = C.num(d.montant);
      const ecart = mt !== null && m.budget ? Math.round((mt - m.budget) / m.budget * 100) : null;
      return '<button class="row devis" data-a="edit" data-table="Devis" data-id="' + d.id + '"><span class="t"><b>' + esc(d.prestataire) + '</b>' +
        '<small>' + esc(lbl(DSTATUT, d.statut)) + (d.date_reception ? ' · reçu le ' + C.fmtDate(d.date_reception) : d.date_demande ? ' · demandé le ' + C.fmtDate(d.date_demande) : '') +
        (d.statut === 'retenu' && C.num(d.montant_paye) ? ' · payé ' + eur(C.num(d.montant_paye)) : '') + '</small></span>' +
        '<span class="s' + (d.statut === 'retenu' ? ' ret' : '') + '">' + (mt !== null ? eur(mt) : '—') + (ecart !== null ? '<small>' + (ecart > 0 ? '+' : '') + ecart + ' % / budget</small>' : '') + '</span></button>';
    }).join('') : '<p class="small" style="margin:0">Aucun devis pour l’instant.</p>') + '</section>';
    const links = dv.filter(d => d.lien || d.contact);
    if (links.length) h += '<section class="card sec"><h3>Contacts et documents</h3>' + links.map(d => '<div class="small"><b style="color:var(--ink)">' + esc(d.prestataire) + '</b>' +
      (d.contact ? ' · ' + (/^[+0-9 .]{8,}$/.test(d.contact) ? '<a href="tel:' + esc(d.contact.replace(/[ .]/g, '')) + '">' + esc(d.contact) + '</a>' : /@/.test(d.contact) ? '<a href="mailto:' + esc(d.contact) + '">' + esc(d.contact) + '</a>' : esc(d.contact)) : '') +
      (d.lien && /^https?:\/\//.test(d.lien) ? ' · <a href="' + esc(d.lien) + '" target="_blank" rel="noopener">devis</a>' : '') + '</div>').join('') + '</section>';
    if (t.notes) h += '<section class="card sec"><h3>Notes</h3><p class="consigne">' + esc(t.notes) + '</p></section>';
    h += '</main><div class="bar"><button class="btn big" data-a="edit" data-table="Travaux" data-id="' + t.id + '">Modifier</button><button class="btn primary big" style="flex:1" data-a="newdevis" data-id="' + t.id + '">Ajouter un devis</button></div>';
    return h;
  }

  // ----- Gestion -----
  function vGestion() {
    const tbl = S.gestion;
    let h = '<div class="seg">' + [['Taches', 'Tâches'], ['Categories', 'Catégories'], ['Compteurs', 'Compteurs']].map(x =>
      '<button class="' + (tbl === x[0] ? 'on' : '') + '" data-a="gtab" data-v="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>';
    h += '<button class="btn primary big" data-a="new" data-table="' + tbl + '">' + { Taches: 'Nouvelle tâche', Categories: 'Nouvelle catégorie', Compteurs: 'Nouveau compteur' }[tbl] + '</button>';
    const flag = tbl === 'Compteurs' ? 'actif' : 'active';
    const list = (tbl === 'Taches' ? S.data.taches : tbl === 'Categories' ? S.data.categories : S.data.compteurs).slice().sort(byOrder);
    const act = list.filter(x => isOn(x[flag])), arch = list.filter(x => !isOn(x[flag]));
    const line = (x, i, arr, reorder) => '<div class="row"><button class="row" style="border:0;flex:1;min-width:0" data-a="edit" data-table="' + tbl + '" data-id="' + x.id + '">' +
      (tbl !== 'Compteurs' ? '<i class="dot" style="width:12px;height:12px;background:' + esc(tbl === 'Taches' ? cat(x.id_categorie).couleur : x.couleur) + '"></i>' : '') +
      '<span class="t">' + esc(x.nom) + '</span>' + (tbl === 'Taches' ? '<span class="s">' + esc(ivLabel(x)) + '</span>' : tbl === 'Compteurs' ? '<span class="s">' + esc(x.unite) + '</span>' : '') + '</button>' +
      (reorder ? '<span class="lst-actions"><button class="icon-btn" aria-label="Monter" data-a="move" data-dir="-1" data-id="' + x.id + '"' + (i === 0 ? ' disabled' : '') + '>' + ICON.up + '</button><button class="icon-btn" aria-label="Descendre" data-a="move" data-dir="1" data-id="' + x.id + '"' + (i === arr.length - 1 ? ' disabled' : '') + '>' + ICON.down + '</button></span>' : '') + '</div>';
    if (tbl === 'Taches') {
      const cats = S.data.categories.slice().sort(byOrder);
      h += cats.map(c => { const arr = act.filter(t => t.id_categorie === c.id); return arr.length ? '<section class="card group"><h2>' + esc(c.nom) + '</h2>' + arr.map((x, i) => line(x, i, arr, true)).join('') + '</section>' : ''; }).join('');
    } else h += act.length ? '<section class="card group">' + act.map((x, i) => line(x, i, act, true)).join('') + '</section>' : '';
    if (arch.length) h += '<section class="card group"><h2>Archivé<small>' + arch.length + '</small></h2>' + arch.map((x, i) => line(x, i, arch, false)).join('') + '</section>';
    return h;
  }
  function move(id, dir) {
    const tbl = S.gestion, flag = tbl === 'Compteurs' ? 'actif' : 'active';
    const all = (tbl === 'Taches' ? S.data.taches : tbl === 'Categories' ? S.data.categories : S.data.compteurs);
    let list = all.filter(x => isOn(x[flag])).sort(byOrder);
    if (tbl === 'Taches') { const t = task(id); list = list.filter(x => x.id_categorie === t.id_categorie); }
    const i = list.findIndex(x => x.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    // on renumérote toute la table pour garder un ordre stable
    const ordered = all.slice().sort(byOrder);
    const a = ordered.indexOf(list[i]), b = ordered.indexOf(list[j]);
    ordered.splice(a, 1); ordered.splice(b, 0, list[i]);
    S.keepScroll = true;
    send('reordonner', { table: tbl, ids: ordered.map(x => x.id) });
  }

  // ----- Formulaires -----
  function tableList(T) { return { Taches: S.data.taches, Categories: S.data.categories, Compteurs: S.data.compteurs, Travaux: S.data.travaux, Devis: S.data.devis }[T]; }
  function openForm(table, id, init) {
    let o;
    if (id) o = Object.assign({}, tableList(table).find(x => x.id === id));
    else if (table === 'Travaux') o = { id: '', nom: '', zone: '', description: '', statut: 'idee', priorite: 'moyenne', budget: '', montant_final: '', date_souhaitee: '', date_debut: '', date_fin: '', notes: '', active: 'true' };
    else if (table === 'Devis') o = Object.assign({ id: '', id_travail: '', prestataire: '', contact: '', date_demande: today(), date_reception: '', montant: '', statut: 'demande', montant_paye: '', lien: '', notes: '' }, init || {});
    else if (table === 'Taches') o = { id: '', id_categorie: (S.data.categories.find(c => isOn(c.active)) || {}).id || '', nom: '', consigne: '', declencheur: 'date', intervalle_nb: '1', intervalle_unite: 'mois', mode: 'realisation', date_reference: '', id_compteur: '', intervalle_compteur: '', mois_actifs: '', active: 'true' };
    else if (table === 'Categories') o = { id: '', nom: '', couleur: PALETTE[S.data.categories.length % PALETTE.length], icone: '', active: 'true' };
    else o = { id: '', nom: '', unite: 'km', actif: 'true' };
    S.form = { key: uid('f'), table: table, isNew: !id, o: o, last_date: '', last_val: '', init_val: '', init_date: today() };
    S.stack.push({ type: 'form' });
    window.scrollTo(0, 0);
    render();
  }
  function vForm() {
    const f = S.form, o = f.o, T = f.table;
    const title = { Taches: f.isNew ? 'Nouvelle tâche' : 'Modifier la tâche', Categories: f.isNew ? 'Nouvelle catégorie' : 'Modifier la catégorie',
      Compteurs: f.isNew ? 'Nouveau compteur' : 'Modifier le compteur', Travaux: f.isNew ? 'Nouveau projet' : 'Modifier le projet', Devis: f.isNew ? 'Nouveau devis' : 'Modifier le devis' }[T];
    let h = header(title, true) + '<main class="has-bar"><form id="frm" data-fk="' + S.form.key + '" onsubmit="return false" style="display:flex;flex-direction:column;gap:14px">';
    const inp = (k, label, type, extra) => '<label class="field">' + label + '<input name="' + k + '" type="' + (type || 'text') + '" value="' + esc(o[k]) + '"' + (extra || '') + '></label>';
    if (T === 'Taches') {
      const cats = S.data.categories.filter(c => isOn(c.active) || c.id === o.id_categorie).sort(byOrder);
      const cpts = S.data.compteurs.filter(c => isOn(c.actif) || c.id === o.id_compteur).sort(byOrder);
      const seg = (k, opts) => '<div class="seg">' + opts.map(x => '<button type="button" class="' + (o[k] === x[0] ? 'on' : '') + '" data-a="fset" data-k="' + k + '" data-v="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>';
      h += '<section class="card sec">' + inp('nom', 'Nom', 'text', ' required') +
        '<label class="field">Catégorie<select name="id_categorie">' + cats.map(c => '<option value="' + c.id + '"' + (c.id === o.id_categorie ? ' selected' : '') + '>' + esc(c.nom) + '</option>').join('') + '</select></label>' +
        '<label class="field">Consigne<textarea name="consigne" rows="2">' + esc(o.consigne) + '</textarea></label></section>';
      h += '<section class="card sec"><div class="label">Déclencheur</div>' + seg('declencheur', [['date', 'Date'], ['compteur', 'Compteur'], ['premier', 'Premier atteint']]);
      if (o.declencheur !== 'compteur') {
        h += '<div class="label">Intervalle de temps</div><div class="inline"><input class="inp" style="width:80px" name="intervalle_nb" inputmode="numeric" aria-label="Nombre" value="' + esc(o.intervalle_nb) + '">' +
          '<select class="inp" name="intervalle_unite" aria-label="Unité">' + [['jour', 'jour(s)'], ['semaine', 'semaine(s)'], ['mois', 'mois'], ['an', 'an(s)']].map(u => '<option value="' + u[0] + '"' + (o.intervalle_unite === u[0] ? ' selected' : '') + '>' + u[1] + '</option>').join('') + '</select></div>' +
          seg('mode', [['realisation', 'Depuis réalisation'], ['fixe', 'Calendrier fixe']]);
      }
      h += inp('date_reference', o.declencheur !== 'compteur' && o.mode === 'fixe' ? 'Première échéance du calendrier (facultatif)' : 'Départ du cycle (facultatif)', 'date');
      if (o.declencheur !== 'date') {
        h += '<div class="label">Compteur</div>' + (cpts.length ? '<div class="inline"><select class="inp" name="id_compteur" aria-label="Compteur"><option value="">—</option>' + cpts.map(c => '<option value="' + c.id + '"' + (c.id === o.id_compteur ? ' selected' : '') + '>' + esc(c.nom) + ' (' + esc(c.unite) + ')</option>').join('') + '</select>' +
          '<input class="inp" style="width:120px" name="intervalle_compteur" inputmode="numeric" aria-label="Intervalle compteur" placeholder="Intervalle" value="' + esc(o.intervalle_compteur) + '"></div>' : '<p class="small" style="margin:0">Crée d’abord un compteur dans Gestion › Compteurs.</p>');
      }
      h += '</section>';
      const ms = C.parseMonths(o.mois_actifs) || [];
      h += '<section class="card sec"><div style="display:flex;justify-content:space-between;align-items:baseline"><span class="label">Mois actifs</span><span class="hint">aucun = toute l’année</span></div><div class="months">' +
        'JFMAMJJASOND'.split('').map((l, i) => '<button type="button" aria-label="' + C.MOIS[i] + '" aria-pressed="' + (ms.indexOf(i + 1) >= 0) + '" class="' + (ms.indexOf(i + 1) >= 0 ? 'on' : '') + '" data-a="month" data-v="' + (i + 1) + '">' + l + '</button>').join('') + '</div></section>';
      if (f.isNew) h += '<section class="card sec"><div class="label">Dernière réalisation connue (facultatif)</div><label class="field">Date<input name="_last_date" type="date" value="' + esc(f.last_date) + '"></label>' +
        (o.declencheur !== 'date' ? '<label class="field">Valeur du compteur à cette date<input name="_last_val" inputmode="numeric" value="' + esc(f.last_val) + '"></label>' : '') + '</section>';
    } else if (T === 'Categories') {
      h += '<section class="card sec">' + inp('nom', 'Nom', 'text', ' required') + '<div class="label">Couleur</div><div class="swatches">' +
        PALETTE.map(p => '<button type="button" aria-label="Couleur ' + p + '" class="' + (o.couleur === p ? 'on' : '') + '" style="background:' + p + '" data-a="fset" data-k="couleur" data-v="' + p + '"></button>').join('') + '</div></section>';
    } else if (T === 'Travaux') {
      const sel = (k, opts) => '<select name="' + k + '">' + opts.map(x => '<option value="' + x[0] + '"' + (o[k] === x[0] ? ' selected' : '') + '>' + x[1] + '</option>').join('') + '</select>';
      h += '<section class="card sec">' + inp('nom', 'Projet (ex. Refaire la salle de bain)', 'text', ' required') + inp('zone', 'Pièce ou zone') +
        '<label class="field">Description<textarea name="description" rows="3">' + esc(o.description) + '</textarea></label></section>' +
        '<section class="card sec"><label class="field">Statut' + sel('statut', STATUT_ORDRE.map(k => [k, lbl(STATUTS, k)])) + '</label>' +
        '<div class="label">Priorité</div><div class="seg">' + [['haute', 'Haute'], ['moyenne', 'Moyenne'], ['basse', 'Basse']].map(x => '<button type="button" class="' + (o.priorite === x[0] ? 'on' : '') + '" data-a="fset" data-k="priorite" data-v="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>' +
        inp('budget', 'Budget estimé (€ TTC)', 'text', ' inputmode="decimal"') + inp('montant_final', 'Montant final (€ TTC, une fois terminé)', 'text', ' inputmode="decimal"') + '</section>' +
        '<section class="card sec">' + inp('date_souhaitee', 'Souhaité pour (facultatif)', 'date') + inp('date_debut', 'Début des travaux', 'date') + inp('date_fin', 'Fin des travaux', 'date') +
        '<label class="field">Notes<textarea name="notes" rows="3">' + esc(o.notes) + '</textarea></label></section>';
    } else if (T === 'Devis') {
      h += '<section class="card sec">' + inp('prestataire', 'Prestataire', 'text', ' required') + inp('contact', 'Contact (téléphone ou e-mail)') +
        inp('montant', 'Montant du devis (€ TTC)', 'text', ' inputmode="decimal"') +
        '<div class="label">Statut</div><div class="seg">' + DSTATUT.map(x => '<button type="button" class="' + (o.statut === x[0] ? 'on' : '') + '" data-a="fset" data-k="statut" data-v="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>' +
        (o.statut === 'retenu' ? inp('montant_paye', 'Déjà payé (acomptes cumulés, € TTC)', 'text', ' inputmode="decimal"') : '') + '</section>' +
        '<section class="card sec">' + inp('date_demande', 'Demandé le', 'date') + inp('date_reception', 'Reçu le', 'date') +
        inp('lien', 'Lien vers le devis (PDF dans le Drive)', 'url', ' placeholder="https://…"') + '<label class="field">Notes<textarea name="notes" rows="3">' + esc(o.notes) + '</textarea></label></section>';
    } else {
      h += '<section class="card sec">' + inp('nom', 'Nom (ex. Clio)', 'text', ' required') +
        '<label class="field">Unité<select name="unite"><option value="km"' + (o.unite === 'km' ? ' selected' : '') + '>km</option><option value="h"' + (o.unite === 'h' ? ' selected' : '') + '>heures</option></select></label></section>';
      if (f.isNew) h += '<section class="card sec"><div class="label">Valeur initiale</div><label class="field">Valeur<input name="_init_val" inputmode="numeric" value="' + esc(f.init_val) + '"></label><label class="field">Date<input name="_init_date" type="date" value="' + esc(f.init_date) + '"></label></section>';
    }
    if (!f.isNew) {
      const flag = T === 'Compteurs' ? 'actif' : 'active';
      if (T !== 'Devis') h += '<div class="inline">' + (T === 'Taches' ? '<button type="button" class="btn" style="flex:1" data-a="dup">Dupliquer</button>' : '') +
        '<button type="button" class="btn" style="flex:1" data-a="archive">' + (isOn(o[flag]) ? 'Archiver' : 'Réactiver') + '</button></div>';
      h += '<button type="button" class="btn danger" data-a="delete">Supprimer définitivement…</button>';
    }
    h += '</form></main><div class="bar"><button class="btn primary big" style="flex:1" data-a="saveform">Enregistrer</button></div>';
    return h;
  }
  function readForm() {   // recopie les champs saisis dans S.form avant un nouveau rendu
    const frm = document.getElementById('frm'); if (!frm || !S.form || frm.dataset.fk !== S.form.key) return;
    const f = S.form;
    Array.from(frm.elements).forEach(el => {
      if (!el.name) return;
      if (el.name === '_last_date') f.last_date = el.value; else if (el.name === '_last_val') f.last_val = el.value;
      else if (el.name === '_init_val') f.init_val = el.value; else if (el.name === '_init_date') f.init_date = el.value;
      else f.o[el.name] = el.value;
    });
  }
  function saveForm() {
    readForm();
    const f = S.form, o = Object.assign({}, f.o), T = f.table;
    const nameKey = T === 'Devis' ? 'prestataire' : 'nom';
    if (!String(o[nameKey] || '').trim()) { alert(T === 'Devis' ? 'Le prestataire est obligatoire.' : 'Le nom est obligatoire.'); return; }
    o[nameKey] = o[nameKey].trim();
    if (T === 'Travaux' || T === 'Devis') {
      for (const k of ['budget', 'montant_final', 'montant', 'montant_paye']) {
        if (o[k] === undefined || String(o[k]).trim() === '') continue;
        const n = C.num(o[k]); if (n === null || n < 0) { alert('Montant invalide.'); return; }
        o[k] = String(Math.round(n * 100) / 100);
      }
      if (T === 'Devis' && o.statut !== 'retenu') o.montant_paye = '';
      if (T === 'Devis' && C.num(o.montant_paye) > C.num(o.montant)) { if (!confirm('Le montant payé dépasse le devis. Enregistrer quand même ?')) return; }
    }
    if (T === 'Taches') {
      if (o.declencheur !== 'compteur' && !(Number(o.intervalle_nb) > 0)) { alert('Intervalle de temps invalide.'); return; }
      if (o.declencheur !== 'date' && (!o.id_compteur || !(C.num(o.intervalle_compteur) > 0))) { alert('Choisis un compteur et un intervalle compteur.'); return; }
      if (o.declencheur === 'compteur') { o.intervalle_nb = ''; o.mode = 'realisation'; }
      if (o.declencheur === 'date') { o.id_compteur = ''; o.intervalle_compteur = ''; }
      if (!o.id_categorie) { alert('Crée d’abord une catégorie.'); return; }
    }
    const list = tableList(T);
    if (f.isNew) { o.id = uid({ Taches: 't', Categories: 'c', Compteurs: 'k', Travaux: 'w', Devis: 'd' }[T]); if (T !== 'Devis') o.ordre = String(list.length + 1); }
    const payload = { table: T, obj: o };
    if (T === 'Compteurs' && f.isNew && f.init_val !== '') {
      if (C.num(f.init_val) === null) { alert('Valeur initiale invalide.'); return; }
      payload.releve_initial = { id: uid('r'), date: f.init_date || today(), valeur: C.num(f.init_val) };
    }
    if (T === 'Taches' && f.isNew && f.last_date && o.declencheur !== 'date' && C.num(f.last_val) === null) { alert('Indique la valeur du compteur à la dernière réalisation.'); return; }
    send('enregistrer', payload);
    if (T === 'Taches' && f.isNew && f.last_date) {
      const p = { id: uid('h'), id_tache: o.id, date_realisation: f.last_date, commentaire: 'Saisie initiale' };
      if (o.declencheur !== 'date') p.releve = { id: uid('r'), id_compteur: o.id_compteur, valeur: C.num(f.last_val), rupture: false };
      send('valider', p);
    }
    S.stack.pop(); S.form = null; render();
  }

  // ----- Réglages -----
  function vReglages() {
    const p = params(), d = S.cfgDraft || {};      // brouillon : valeurs tapées mais pas encore enregistrées
    const ver = 'Version ' + APP_VERSION + ' · ' + C.fmtDateLong(APP_DATE) + (S.api !== null ? ' · script ' + S.api : '');
    return header('Réglages', true) + '<main><form id="cfg" onsubmit="return false" style="display:flex;flex-direction:column;gap:14px">' +
      '<section class="card sec"><h3>Connexion</h3><label class="field">Adresse du script<input name="url" type="url" autocomplete="off" value="' + esc(d.url ?? S.config.url) + '" placeholder="https://script.google.com/macros/s/…/exec"></label>' +
      '<label class="field">Jeton<input name="jeton" autocomplete="off" value="' + esc(d.jeton ?? S.config.jeton) + '"></label><button type="button" class="btn outline" data-a="savecfg">Enregistrer la connexion</button></section>' +
      '<section class="card sec"><h3>Seuils de la jauge</h3><div style="display:flex;height:12px;border-radius:6px;overflow:hidden"><span class="lv-vert" style="width:' + p.seuil_jaune + '%"></span><span class="lv-jaune" style="width:' + (p.seuil_orange - p.seuil_jaune) + '%"></span><span class="lv-orange" style="width:' + (p.seuil_rouge - p.seuil_orange) + '%"></span><span class="lv-rouge" style="flex:1"></span></div>' +
      '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">' + [['seuil_jaune', 'Jaune dès'], ['seuil_orange', 'Orange dès'], ['seuil_rouge', 'Rouge dès']].map(x =>
        '<label class="field" style="font-weight:400;color:var(--ink2);font-size:13px">' + x[1] + ' (%)<input name="' + x[0] + '" inputmode="numeric" value="' + esc(d[x[0]] ?? p[x[0]]) + '"></label>').join('') + '</div>' +
      '<label class="field">Période de la moyenne (jours)<input name="moyenne_jours" inputmode="numeric" value="' + esc(d.moyenne_jours ?? p.moyenne_jours) + '"></label>' +
      '<label class="field">Rappel de relevé après (jours)<input name="rappel_releve_jours" inputmode="numeric" value="' + esc(d.rappel_releve_jours ?? p.rappel_releve_jours) + '"></label>' +
      '<button type="button" class="btn outline" data-a="saveparams">Enregistrer les réglages</button></section>' +
      '<section class="card sec" style="flex-direction:row;align-items:center"><div style="flex:1"><div>Synchronisation</div><div class="small">' +
      (S.lastSync ? 'Dernière réussie le ' + C.fmtDate(S.lastSync.slice(0, 10)) + ' à ' + new Date(S.lastSync).toTimeString().slice(0, 5) : 'Jamais') + ' · ' + S.outbox.length + ' en attente</div></div>' +
      '<button type="button" class="btn outline" data-a="sync">Synchroniser</button></section>' +
      '</form><p class="version">' + esc(ver) + '</p></main>';
  }

  // ----- Fenêtres du bas -----
  function vSheet() {
    const sh = S.sheet;
    let h = '<div class="backdrop"><div class="sheet" role="dialog" aria-modal="true" data-sk="' + (sh.key || (sh.key = uid('s'))) + '"><div class="grip"></div>';
    if (sh.type === 'fait') {
      const t = task(sh.id), c = cat(t.id_categorie);
      const init = sh.init;
      const k = hasCounter(t) ? cpt(t.id_compteur) : null;
      const d = sh.date, td = today(), hier = C.addDays(td, -1);
      h += '<div><div class="small">' + esc(c.nom) + (k ? ' · ' + esc(k.nom) : '') + '</div><h2>' + esc(t.nom) + '</h2></div>';
      if (init) h += '<label class="field">Dernière réalisation<input class="inp" type="date" id="s_date" max="' + td + '" value="' + esc(d) + '"></label>';
      else h += '<div class="field">Date de réalisation<div class="seg"><button type="button" class="' + (d === td ? 'on' : '') + '" data-a="sdate" data-v="' + td + '">Aujourd’hui</button><button type="button" class="' + (d === hier ? 'on' : '') + '" data-a="sdate" data-v="' + hier + '">Hier</button><button type="button" class="' + (d !== td && d !== hier ? 'on' : '') + '" data-a="sdate" data-v="autre">Autre…</button></div>' +
        (d !== td && d !== hier || sh.other ? '<input class="inp" type="date" id="s_date" max="' + td + '" value="' + esc(d) + '">' : '') + '</div>';
      if (k) h += '<label class="field">' + esc(k.nom) + ' (' + esc(k.unite) + ') · obligatoire<input id="s_val" inputmode="numeric" value="' + esc(sh.val) + '" style="border:1.5px solid var(--primary)"><span class="hint">Prérempli avec l’estimation : corrige avec le compteur réel. Crée aussi un relevé.</span></label>';
      h += '<label class="field">Commentaire facultatif<textarea id="s_com" rows="2">' + esc(sh.com) + '</textarea></label>' +
        (init ? '<div class="inline"><button type="button" class="btn outline big" data-a="startnow" data-id="' + t.id + '">Jamais faite</button><button type="button" class="btn primary big" style="flex:1" data-a="dovalider">Valider</button></div>' +
          '<p class="small" style="margin:0">« Jamais faite » démarre le cycle aujourd’hui (calendrier fixe : première échéance dans un intervalle).</p>' :
        '<div class="inline"><button type="button" class="btn big" data-a="closesheet">Annuler</button><button type="button" class="btn outline big" data-a="report" data-id="' + t.id + '">Reporter…</button><button type="button" class="btn primary big" style="flex:1" data-a="dovalider">Valider</button></div>');
    } else if (sh.type === 'report') {
      const t = task(sh.id);
      h += '<div><div class="small">Reporter</div><h2>' + esc(t.nom) + '</h2></div><label class="field">Nouvelle échéance<input class="inp" type="date" id="s_date" min="' + C.addDays(today(), 1) + '" value="' + esc(sh.date) + '"><span class="hint">Préremplie avec l’échéance suivante. Rien n’est noté dans l’historique.</span></label>' +
        '<div class="inline"><button type="button" class="btn big" data-a="closesheet">Annuler</button>' + (t.reporte_au ? '<button type="button" class="btn big" data-a="unreport" data-id="' + t.id + '">Retirer</button>' : '') + '<button type="button" class="btn primary big" style="flex:1" data-a="doreport">Reporter</button></div>';
    } else if (sh.type === 'releve') {
      const k = cpt(sh.id), s = stats(k);
      h += '<div><div class="small">Relevé</div><h2>' + esc(k.nom) + '</h2></div><label class="field">Valeur (' + esc(k.unite) + ')<input id="s_val" inputmode="numeric" value="' + esc(sh.val) + '" style="border:1.5px solid var(--primary)">' +
        (s.last ? '<span class="hint">Dernier relevé : ' + C.fmtNum(s.last.raw) + ' le ' + C.fmtDate(s.last.date) + (s.estimated ? ' · prérempli avec l’estimation' : '') + '</span>' : '') + '</label>' +
        '<label class="field">Date<input class="inp" type="date" id="s_date" max="' + today() + '" value="' + esc(sh.date) + '"></label>' +
        '<div class="inline"><button type="button" class="btn big" data-a="closesheet">Annuler</button><button type="button" class="btn primary big" style="flex:1" data-a="doreleve">Enregistrer</button></div>';
    } else if (sh.type === 'hist') {
      const x = S.data.historique.find(y => y.id === sh.id), t = task(x.id_tache);
      const r = x.id_releve && S.data.releves.find(y => y.id === x.id_releve);
      h += '<div><div class="small">Historique</div><h2>' + esc(t ? t.nom : '') + '</h2></div><label class="field">Date de réalisation<input class="inp" type="date" id="s_date" max="' + today() + '" value="' + esc(x.date_realisation) + '"></label>' +
        (r ? '<label class="field">Valeur du compteur<input id="s_val" inputmode="numeric" value="' + esc(r.valeur) + '"></label>' : '') +
        '<label class="field">Commentaire<textarea id="s_com" rows="2">' + esc(x.commentaire) + '</textarea></label>' +
        '<div class="inline"><button type="button" class="btn danger big" data-a="delhist">Supprimer</button><button type="button" class="btn primary big" style="flex:1" data-a="savehist">Enregistrer</button></div>';
    } else if (sh.type === 'relmenu') {
      const r = S.data.releves.find(y => y.id === sh.id);
      h += '<div><div class="small">Relevé du ' + C.fmtDateLong(r.date) + '</div><h2>' + C.fmtNum(C.num(r.valeur)) + '</h2></div>' +
        (r.id_historique ? '<p class="small" style="margin:0">Ce relevé vient de la validation d’une tâche : modifie-le depuis l’historique de la tâche.</p><button type="button" class="btn big" data-a="closesheet">Fermer</button>' :
          '<div class="inline"><button type="button" class="btn big" style="flex:1" data-a="closesheet">Fermer</button><button type="button" class="btn danger big" data-a="delreleve">Supprimer</button></div>');
    }
    return h + '</div></div>';
  }

  function openFait(id) {
    const t = task(id); let val = '';
    if (hasCounter(t)) { const s = stats(cpt(t.id_compteur)); if (s.last) val = String(Math.round(s.estimateRaw)); }
    const init = status(t).uninit;
    S.sheet = { type: 'fait', id: id, date: init ? '' : today(), val: init ? '' : val, com: '', init: init };
    render();
  }
  function readSheet() {
    const sh = S.sheet; if (!sh) return;
    const box = document.querySelector('.sheet');
    if (!box || box.dataset.sk !== sh.key) return;              // fenêtre affichée ≠ fenêtre en mémoire : rien à relire
    const d = document.getElementById('s_date'), v = document.getElementById('s_val'), c = document.getElementById('s_com');
    if (d) sh.date = d.value; if (v) sh.val = v.value; if (c) sh.com = c.value;
  }

  // Contrôles d'un relevé : inférieur = changement de compteur ? saut > 3 × la moyenne ?
  function confirmReading(k, value, date) {
    const r = C.checkReading(stats(k), value, date);
    if (r.ok) return { ok: true, rupture: false };
    if (r.reason === 'invalide') { alert('Valeur invalide.'); return { ok: false }; }
    if (r.reason === 'inferieur') return confirm('La valeur est inférieure au dernier relevé (' + C.fmtNum(r.lastRaw) + ').\nS’agit-il d’un changement de compteur ?') ? { ok: true, rupture: true } : { ok: false };
    if (r.reason === 'saut') return confirm('Saut anormal : plus de 3 fois la moyenne habituelle. Confirmer cette valeur ?') ? { ok: true, rupture: false } : { ok: false };
    return { ok: false };
  }

  function doValider() {
    readSheet();
    const sh = S.sheet, t = task(sh.id);
    if (!sh.date || sh.date > today()) { alert(sh.init ? 'Indique la date de la dernière réalisation.' : 'Date invalide.'); return; }
    const p = { id: uid('h'), id_tache: t.id, date_realisation: sh.date, commentaire: sh.com.trim() || (sh.init ? 'Saisie initiale' : '') };
    if (hasCounter(t)) {
      const k = cpt(t.id_compteur);
      const chk = confirmReading(k, sh.val, sh.date); if (!chk.ok) return;
      p.releve = { id: uid('r'), id_compteur: k.id, valeur: C.num(sh.val), rupture: chk.rupture };
    }
    // Garde-fou local : même tâche validée il y a moins d'une minute
    const recent = S.data.historique.some(h => h.id_tache === t.id && h.date_realisation === p.date_realisation && h.date_saisie && Date.now() - Date.parse(h.date_saisie) < 60000);
    S.sheet = null;
    if (recent) { render(); toast('Déjà validée à l’instant'); return; }
    send('valider', p);
    toast('« ' + t.nom + ' » ' + (sh.init ? 'datée' : 'faite'), 'Annuler', () => send('supprimer_historique', { id: p.id }), 6000);
  }

  // ---------- Événements ----------
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-a]');
    if (!el) return;
    const a = el.dataset.a, id = el.dataset.id;
    switch (a) {
      case 'tab': S.tab = el.dataset.v; S.stack = []; window.scrollTo(0, 0); render(); break;
      case 'settings': if (!(view() && view().type === 'reglages')) { S.cfgDraft = null; S.stack.push({ type: 'reglages' }); window.scrollTo(0, 0); render(); } break;
      case 'back': S.stack.pop(); S.form = null; render(); break;
      case 'filter': S.filter = S.filter === el.dataset.v && el.dataset.v !== 'tout' ? 'tout' : el.dataset.v; render(); break;
      case 'detail': S.stack.push({ type: 'detail', id: id }); window.scrollTo(0, 0); render(); break;
      case 'fait': openFait(id); break;
      case 'sdate': readSheet(); if (el.dataset.v === 'autre') { S.sheet.other = true; } else { S.sheet.date = el.dataset.v; S.sheet.other = false; } render(); break;
      case 'dovalider': doValider(); break;
      case 'report': { readSheet(); const t = task(id); S.sheet = { type: 'report', id: id, date: C.proposeReport(t, status(t), today()) }; render(); break; }
      case 'doreport': { readSheet(); const sh = S.sheet; if (!sh.date || sh.date <= today()) { alert('Choisis une date future.'); return; } S.sheet = null; send('reporter', { id_tache: sh.id, reporte_le: today(), reporte_au: sh.date }); toast('Reportée au ' + C.fmtDateLong(sh.date)); break; }
      case 'startnow': {
        const t = task(id), td = today();
        const ref = t.mode === 'fixe' && t.declencheur !== 'compteur' ? C.addInterval(td, t.intervalle_nb, t.intervalle_unite, 1) : td;
        S.sheet = null; send('enregistrer', { table: 'Taches', obj: { id: id, date_reference: ref } }); toast('Cycle démarré'); break;
      }
      case 'unreport': S.sheet = null; send('annuler_report', { id_tache: id }); break;
      case 'releve': { const k = cpt(id), s = stats(k); S.sheet = { type: 'releve', id: id, date: today(), val: s.last ? String(Math.round(s.estimateRaw)) : '' }; render(); break; }
      case 'doreleve': {
        readSheet(); const sh = S.sheet, k = cpt(sh.id);
        if (!sh.date || sh.date > today()) { alert('Date invalide.'); return; }
        const chk = confirmReading(k, sh.val, sh.date); if (!chk.ok) return;
        S.sheet = null; send('releve', { id: uid('r'), id_compteur: k.id, date: sh.date, valeur: C.num(sh.val), rupture: chk.rupture }); toast('Relevé enregistré'); break;
      }
      case 'relmenu': S.sheet = { type: 'relmenu', id: id }; render(); break;
      case 'delreleve': { const r = S.sheet.id; if (confirm('Supprimer ce relevé ?')) { S.sheet = null; send('supprimer_releve', { id: r }); } break; }
      case 'hist': S.sheet = { type: 'hist', id: id }; render(); break;
      case 'savehist': {
        readSheet(); const sh = S.sheet;
        if (!sh.date || sh.date > today()) { alert('Date invalide.'); return; }
        const p = { id: sh.id, date_realisation: sh.date, commentaire: (sh.com || '').trim() };
        if (document.getElementById('s_val')) { if (C.num(sh.val) === null) { alert('Valeur invalide.'); return; } p.valeur = C.num(sh.val); }
        S.sheet = null; send('modifier_historique', p); break;
      }
      case 'delhist': if (confirm('Supprimer cette ligne d’historique ? Les échéances seront recalculées.')) { const hid = S.sheet.id; S.sheet = null; send('supprimer_historique', { id: hid }); } break;
      case 'closesheet': S.sheet = null; render(); break;
      case 'toast': { const fn = S.toast && S.toast.fn; S.toast = null; renderToast(); if (fn) fn(); break; }
      case 'travail': S.stack.push({ type: 'travail', id: id }); window.scrollTo(0, 0); render(); break;
      case 'newdevis': openForm('Devis', null, { id_travail: id }); break;
      case 'togglecat': S.openCat = S.openCat === id ? null : id; save('tm_opencat', S.openCat); S.keepScroll = true; render(); break;
      case 'gtab': S.gestion = el.dataset.v; render(); break;
      case 'new': openForm(el.dataset.table, null); break;
      case 'edit': if (S.stack.length && view().type === 'form') S.stack.pop(); openForm(el.dataset.table, id); break;
      case 'move': move(id, Number(el.dataset.dir)); break;
      case 'fset': readForm(); S.form.o[el.dataset.k] = el.dataset.v; S.keepScroll = true; render(); break;
      case 'month': {
        readForm(); const m = Number(el.dataset.v), ms = C.parseMonths(S.form.o.mois_actifs) || [];
        const i = ms.indexOf(m); if (i >= 0) ms.splice(i, 1); else ms.push(m);
        S.form.o.mois_actifs = ms.sort((a, b) => a - b).join(','); S.keepScroll = true; render(); break;
      }
      case 'saveform': saveForm(); break;
      case 'dup': {
        readForm(); const o = Object.assign({}, S.form.o, { id: uid('t'), nom: S.form.o.nom + ' (copie)', ordre: String(S.data.taches.length + 1), reporte_le: '', reporte_au: '' });
        send('enregistrer', { table: 'Taches', obj: o }); S.stack.pop(); openForm('Taches', o.id); toast('Tâche dupliquée'); break;
      }
      case 'archive': {
        const f = S.form, flag = f.table === 'Compteurs' ? 'actif' : 'active', on = isOn(f.o[flag]);
        send('enregistrer', { table: f.table, obj: { id: f.o.id, [flag]: on ? 'false' : 'true' } }); S.stack.pop(); S.form = null; render(); toast(on ? 'Archivé' : 'Réactivé'); break;
      }
      case 'delete': {
        const f = S.form;
        if (f.table === 'Categories' && S.data.taches.some(t => t.id_categorie === f.o.id)) { alert('Cette catégorie contient des tâches : déplace-les ou supprime-les d’abord.'); return; }
        if (f.table === 'Compteurs' && S.data.taches.some(t => t.id_compteur === f.o.id)) { alert('Ce compteur est utilisé par des tâches.'); return; }
        const nm = f.table === 'Devis' ? 'le devis de ' + f.o.prestataire : '« ' + f.o.nom + ' »';
        if (!confirm('Supprimer définitivement ' + nm + ' ' + ({ Taches: 'et tout son historique ', Compteurs: 'et tous ses relevés ', Travaux: 'et tous ses devis ' }[f.table] || '') + '? Cette action est irréversible.')) return;
        send('supprimer_definitif', { table: f.table, id: f.o.id });
        S.stack = S.stack.filter(v => !((v.type === 'detail' || v.type === 'travail') && v.id === f.o.id)); S.stack.pop(); S.form = null; render(); break;
      }
      case 'savecfg': {
        const frm = document.getElementById('cfg');
        S.config = { url: frm.url.value.trim(), jeton: frm.jeton.value.trim() }; save(K.config, S.config);
        toast('Connexion enregistrée'); sync(); break;
      }
      case 'saveparams': {
        const frm = document.getElementById('cfg'), v = {};
        ['seuil_jaune', 'seuil_orange', 'seuil_rouge', 'moyenne_jours', 'rappel_releve_jours'].forEach(k => { v[k] = String(Math.round(Number(frm[k].value))); });
        if (!(v.seuil_jaune > 0 && +v.seuil_jaune < +v.seuil_orange && +v.seuil_orange < +v.seuil_rouge && +v.seuil_rouge <= 100)) { alert('Seuils : jaune < orange < rouge ≤ 100.'); return; }
        if (!(v.moyenne_jours > 0 && v.rappel_releve_jours > 0)) { alert('Durées invalides.'); return; }
        S.keepScroll = true; send('parametres', { valeurs: v }); toast('Réglages enregistrés'); break;
      }
      case 'sync': sync(); break;
    }
  });
  // Clic sur le fond sombre : ferme ; clic dans la fenêtre : rien
  document.addEventListener('click', e => { if (e.target.classList && e.target.classList.contains('backdrop')) { S.sheet = null; render(); } }, true);

  document.addEventListener('focusin', e => { if (e.target.matches('input,textarea,select')) document.body.classList.add('kb'); });
  document.addEventListener('focusout', () => document.body.classList.remove('kb'));
  window.addEventListener('online', sync);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(); });

  render();
  sync();
  setInterval(() => { if (document.visibilityState === 'visible' && !editing()) sync(); }, 5 * 60 * 1000);
})();
