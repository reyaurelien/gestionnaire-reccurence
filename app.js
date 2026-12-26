/* Tâches maison — interface (iPhone 13 mini d'abord, MacBook ensuite). */
const APP_VERSION = '3.1';        // MAJEUR.MINEUR
const APP_DATE = '2026-12-26';    // date de mise en ligne, aaaa-mm-jj
const API_MIN = 3;                // version minimale du script

(function () {
  'use strict';
  const C = window.Calc;
  const K = { data: 'tm_data', outbox: 'tm_outbox', config: 'tm_config', ui: 'tm_ui' };
  const EMPTY = { categories: [], compteurs: [], releves: [], taches: [], historique: [], travaux: [], devis: [], elements: [], parametres: {} };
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
  const TABLER = {"home": "<path d=\"M5 12l-2 0l9 -9l9 9l-2 0\" /><path d=\"M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2 -2v-7\" /><path d=\"M9 21v-6a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v6\" />", "layout-grid": "<path d=\"M4 5a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -4\" /><path d=\"M14 5a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -4\" /><path d=\"M4 15a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -4\" /><path d=\"M14 15a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -4\" />", "gauge": "<path d=\"M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0\" /><path d=\"M11 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0\" /><path d=\"M13.41 10.59l2.59 -2.59\" /><path d=\"M7 12a5 5 0 0 1 5 -5\" />", "pencil": "<path d=\"M4 20h4l10.5 -10.5a2.828 2.828 0 1 0 -4 -4l-10.5 10.5v4\" /><path d=\"M13.5 6.5l4 4\" />", "refresh": "<path d=\"M20 11a8.1 8.1 0 0 0 -15.5 -2m-.5 -4v4h4\" /><path d=\"M4 13a8.1 8.1 0 0 0 15.5 2m.5 4v-4h-4\" />", "cloud-off": "<path d=\"M9.58 5.548c.24 -.11 .492 -.207 .752 -.286c1.88 -.572 3.956 -.193 5.444 1c1.488 1.19 2.162 3.007 1.77 4.769h.99c1.913 0 3.464 1.56 3.464 3.486c0 .957 -.383 1.824 -1.003 2.454m-2.997 1.033h-11.343c-2.572 -.004 -4.657 -2.011 -4.657 -4.487c0 -2.475 2.085 -4.482 4.657 -4.482c.13 -.582 .37 -1.128 .7 -1.62\" /><path d=\"M3 3l18 18\" />", "hammer": "<path d=\"M11.414 10l-7.383 7.418a2.091 2.091 0 0 0 0 2.967a2.11 2.11 0 0 0 2.976 0l7.407 -7.385\" /><path d=\"M18.121 15.293l2.586 -2.586a1 1 0 0 0 0 -1.414l-7.586 -7.586a1 1 0 0 0 -1.414 0l-2.586 2.586a1 1 0 0 0 0 1.414l7.586 7.586a1 1 0 0 0 1.414 0\" />", "plus": "<path d=\"M12 5l0 14\" /><path d=\"M5 12l14 0\" />", "chevron-down": "<path d=\"M6 9l6 6l6 -6\" />", "alert-circle": "<path d=\"M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0\" /><path d=\"M12 8v4\" /><path d=\"M12 16h.01\" />"};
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
    const listOf = { Categories: 'categories', Taches: 'taches', Compteurs: 'compteurs', Travaux: 'travaux', Devis: 'devis', Elements: 'elements' };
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
        if (p.table === 'Travaux') { d.devis = d.devis.filter(x => x.id_travail !== p.id); d.elements = d.elements.filter(x => x.id_travail !== p.id); }
        d[listOf[p.table]] = d[listOf[p.table]].filter(x => x.id !== p.id);
        break;
      case 'reporter': upsert(d.taches, { id: p.id_tache, reporte_le: p.reporte_le, reporte_au: p.reporte_au }); break;
      case 'annuler_report': upsert(d.taches, { id: p.id_tache, reporte_le: '', reporte_au: '' }); break;
      case 'lancer': {
        const t = d.travaux.find(x => x.id === p.id_travail); if (!t) break;
        if (p.mode === 'prestataire') d.devis.forEach(x => { if (x.id_travail !== p.id_travail) return;
          if (x.id === p.id_devis) Object.assign(x, { statut: 'retenu', numero: p.numero || x.numero || '', acompte: String(p.acompte || 0) });
          else if (x.statut !== 'refuse') x.statut = 'refuse'; });
        Object.assign(t, { statut: 'en_cours', mode: p.mode, date_debut: p.date }); break;
      }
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
  // Groupes : En cours, À venir (idée, devis en cours, décidé), Réalisés, Abandonnés.
  const STATUTS = [['idee', 'Idée'], ['devis', 'Devis en cours'], ['decide', 'Décidé'], ['en_cours', 'En cours'], ['termine', 'Terminé'], ['abandonne', 'Abandonné']];
  const STATUT_ORDRE = STATUTS.map(x => x[0]);
  const DSTATUT = [['demande', 'Demandé'], ['recu', 'Reçu'], ['retenu', 'Retenu'], ['refuse', 'Refusé']];
  const MODE = { maison: 'Fait maison', prestataire: 'Avec un prestataire' };
  function eur(n) { return n === null || n === undefined || !isFinite(n) ? '—' : (Math.round(n * 100) / 100).toLocaleString('fr-FR', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }).replace(/\u202f/g, '\u00a0') + ' €'; }
  function lbl(list, k) { const x = list.find(y => y[0] === k); return x ? x[1] : k; }
  function money(t) { return C.travailMoney(t, S.data.devis, S.data.elements); }
  function bar(paid, total) {
    const pc = total ? Math.min(1, paid / total) : 0;
    return '<div class="gauge"><i class="lv-paye" style="width:' + Math.round(pc * 100) + '%"></i></div>';
  }
  function trioHtml(total, paid, rest) {
    return '<div class="totals"><div><span class="small">Total</span><b>' + eur(total) + '</b></div><div><span class="small">Payé</span><b class="paid">' + eur(paid) + '</b></div><div><span class="small">Reste</span><b>' + eur(rest) + '</b></div></div>';
  }
  function budgetLine(m) {
    if (m.budget === null) return '';
    if (m.total === null) return '<div class="small">Budget estimé ' + eur(m.budget) + '</div>';
    const d = m.budget - m.total;
    return '<div class="small">Budget estimé ' + eur(m.budget) + ' · ' + (d >= 0 ? eur(d) + ' de marge' : eur(-d) + ' de dépassement') + '</div>';
  }
  function circle(on, action, id, label) {
    return '<button class="tick' + (on ? ' on' : '') + '" data-a="' + action + '" data-id="' + id + '" aria-pressed="' + on + '" aria-label="' + esc(label) + '"><span>' +
      (on ? '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5l10 -10"/></svg>' : '') + '</span></button>';
  }
  function vTravaux() {
    const list = S.data.travaux.filter(t => isOn(t.active));
    const g = { en_cours: [], a_venir: [], realise: [], abandonne: [] };
    list.forEach(t => g[C.travailGroupe(t)].push(t));
    let tot = 0, paid = 0;
    g.en_cours.forEach(t => { const m = money(t); tot += m.total || 0; paid += m.paye; });
    const year = today().slice(0, 4);
    const doneYear = g.realise.filter(t => (t.date_fin || '').slice(0, 4) === year);
    const doneSum = doneYear.reduce((s, t) => s + money(t).paye, 0);
    let h = '<section class="card sec"><h3>Chantiers en cours</h3>' + trioHtml(tot, paid, Math.max(0, tot - paid)) + bar(paid, tot) +
      '<div class="small">Réalisé en ' + year + ' : ' + eur(doneSum) + ' · ' + doneYear.length + ' projet' + (doneYear.length > 1 ? 's' : '') + '</div></section>';
    h += '<button class="btn primary big" data-a="new" data-table="Travaux">Nouveau projet</button>';
    if (!list.length) return h + '<p class="empty">Aucun projet. Ajoute les travaux que vous envisagez.</p>';
    const byOrd = (a, b) => byOrder(a, b);
    if (g.en_cours.length) h += '<h3 class="label grp">En cours · ' + g.en_cours.length + '</h3>' + g.en_cours.sort(byOrd).map(t => {
      const m = money(t);
      const meta = t.mode === 'prestataire' ? (m.retenu ? esc(m.retenu.prestataire) + (m.retenu.numero ? ' · devis n° ' + esc(m.retenu.numero) : '') : 'Avec un prestataire')
        : 'Fait maison · ' + m.el.length + ' élément' + (m.el.length > 1 ? 's' : '');
      const metaEl = t.mode === 'prestataire' && m.el.length ? ' · + ' + m.el.length + ' achat' + (m.el.length > 1 ? 's' : '') : '';
      const left = t.mode === 'prestataire' && !m.el.length && m.retenu && m.retenu.acompte_paye_le && !m.retenu.solde_paye_le ? 'Acompte payé · ' + eur(m.paye) + ' / ' + eur(m.total) : 'Payé ' + eur(m.paye) + ' / ' + eur(m.total);
      return '<button class="card proj" data-a="travail" data-id="' + t.id + '"><div class="cat">' + meta + metaEl + '</div><div class="name">' + esc(t.nom) + '</div>' + bar(m.paye, m.total) +
        '<div class="meta"><span>' + left + '</span><span class="rest">Reste ' + eur(m.reste) + '</span></div></button>';
    }).join('');
    const rows = (arr, sub, right) => '<section class="card group">' + arr.map(t => '<button class="row two" data-a="travail" data-id="' + t.id + '"><span class="t">' + esc(t.nom) + '<small>' + sub(t) + '</small></span><span class="s">' + right(t) + '</span></button>').join('') + '</section>';
    if (g.a_venir.length) h += '<h3 class="label grp">À venir · ' + g.a_venir.length + '</h3>' + rows(g.a_venir.sort(byOrd),
      t => { const m = money(t); return lbl(STATUTS, t.statut || 'idee') + (m.dv.length ? ' · ' + m.dv.length + ' devis' : '') + (m.el.length ? ' · ' + m.el.length + ' élément' + (m.el.length > 1 ? 's' : '') : ''); },
      t => { const m = money(t); return m.estimation !== null ? '≈ ' + eur(m.estimation) : '—'; });
    if (g.realise.length) h += '<h3 class="label grp">Réalisés · ' + g.realise.length + '</h3>' + rows(g.realise.sort((a, b) => (b.date_fin || '') < (a.date_fin || '') ? -1 : 1),
      t => t.date_fin ? 'Terminé en ' + C.MOIS[Number(t.date_fin.slice(5, 7)) - 1] + ' ' + t.date_fin.slice(0, 4) : 'Terminé',
      t => '<span class="paid">' + eur(money(t).paye) + ' payés</span>');
    if (g.abandonne.length) h += '<h3 class="label grp">Abandonnés · ' + g.abandonne.length + '</h3>' + rows(g.abandonne, t => esc(t.zone || ''), () => '');
    const arch = S.data.travaux.filter(t => !isOn(t.active));
    if (arch.length) h += '<h3 class="label grp">Archivés · ' + arch.length + '</h3>' + rows(arch, t => esc(t.zone || ''), () => '');
    return h;
  }
  function devisRow(d, ref, action) {
    const mt = C.num(d.montant);
    const pct = mt !== null && ref ? Math.round((mt - ref) / ref * 100) : null;
    const sub = lbl(DSTATUT, d.statut) + (pct !== null && pct !== 0 ? ' · ' + (pct > 0 ? '+ ' : '− ') + Math.abs(pct) + ' %' : '') +
      (d.date_reception ? ' · reçu le ' + C.fmtDate(d.date_reception) : d.date_demande ? ' · demandé le ' + C.fmtDate(d.date_demande) : '') + (d.fichier_id || d.lien ? ' · PDF' : '');
    return '<button class="row two" data-a="' + (action || 'edit') + '" data-table="Devis" data-id="' + d.id + '"><span class="t">' + esc(d.prestataire) + '<small>' + sub + '</small></span><span class="s">' + eur(mt) + '</span></button>';
  }
  function pdfLink(d) {
    const url = d.lien && /^https?:\/\//.test(d.lien) ? d.lien : '';
    return url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener">Ouvrir le devis (PDF)</a>' : '';
  }
  function contactLink(c) {
    if (!c) return '';
    if (/^[+0-9 .]{8,}$/.test(c)) return '<a href="tel:' + esc(c.replace(/[ .]/g, '')) + '">' + esc(c) + '</a>';
    if (/@/.test(c)) return '<a href="mailto:' + esc(c) + '">' + esc(c) + '</a>';
    return esc(c);
  }
  // Liste des éléments : prévus (à venir), achats à ta charge (prestataire) ou éléments (fait maison)
  function elementsSection(t, m, grp, titre, vide) {
    const els = m.el.slice().sort(byOrder), nPaid = els.filter(e => String(e.paye) === 'true').length;
    return '<section class="card group"><h2>' + titre + ' · ' + els.length + '<small>' + (els.length ? eur(m.elTotal) + ' · ' + nPaid + ' payé' + (nPaid > 1 ? 's' : '') : '') + '</small></h2>' +
      (els.length ? '' : vide ? '<p class="small" style="padding:4px 0 10px;margin:0">' + vide + '</p>' : '') +
      els.map(e => { const on = String(e.paye) === 'true'; return '<div class="row two pay">' + circle(on, 'elpaye', e.id, (on ? 'Payé : ' : 'Marquer comme payé : ') + e.libelle) +
        '<button class="t elbtn" data-a="edit" data-table="Elements" data-id="' + e.id + '">' + esc(e.libelle) + (e.note ? '<small>' + esc(e.note) + '</small>' : '') + '</button><span class="s' + (on ? ' paid' : '') + '">' + eur(C.num(e.montant)) + '</span></div>'; }).join('') +
      (grp !== 'realise' ? '<button class="row add" data-a="newelem" data-id="' + t.id + '">' + tab('plus') + 'Ajouter un élément</button>' : '') + '</section>';
  }
  function vTravail(id) {
    const t = S.data.travaux.find(x => x.id === id);
    if (!t) return header('Projet', true) + '<main><p class="empty">Projet introuvable.</p></main>';
    const m = money(t), grp = C.travailGroupe(t), st = t.statut || 'idee';
    const pill = '<span class="pill' + (grp === 'en_cours' ? ' on' : '') + '">' + lbl(STATUTS, st) + '</span>';
    let sub = '';
    if (t.mode) sub = MODE[t.mode] + (t.date_debut ? ' · lancé le ' + C.fmtDateLong(t.date_debut) : '') + (t.date_fin ? ' · terminé le ' + C.fmtDateLong(t.date_fin) : '');
    else if (t.date_souhaitee) sub = 'Souhaité pour le ' + C.fmtDateLong(t.date_souhaitee);
    let h = header(t.zone || 'Travaux', true) + '<main class="has-bar"><div class="proj-head"><h1 class="title">' + esc(t.nom) + '</h1>' + pill + '</div>' +
      (sub ? '<div class="small" style="margin-top:-8px">' + sub + '</div>' : '') + (t.description ? '<p class="consigne">' + esc(t.description) + '</p>' : '');
    let barHtml = '';
    if (grp === 'a_venir' || grp === 'abandonne') {
      // Projet pas encore lancé : devis consultés
      h += '<section class="card sec"><div class="totals"><div><span class="small">Estimation</span><b>' + eur(m.estimation) + '</b></div><div><span class="small">Devis</span><b>' + m.dv.length + '</b></div><div><span class="small">Éléments</span><b>' + m.el.length + '</b></div></div>' +
        '<div class="small">' + (m.budget !== null ? 'Budget estimé saisi' : m.dv.length || m.el.length ? 'Devis le moins cher + éléments prévus' : 'Ajoute un budget, des devis ou des éléments') + '</div></section>';
      const recus = m.dv.map(d => C.num(d.montant)).filter(x => x !== null && x > 0), ref = recus.length ? Math.min.apply(null, recus) : null;
      h += '<section class="card group"><h2>Devis consultés<small>' + m.dv.length + '</small></h2>' +
        (m.dv.length ? m.dv.slice().sort((a, b) => (C.num(a.montant) ?? Infinity) - (C.num(b.montant) ?? Infinity)).map(d => devisRow(d, ref)).join('') : '<p class="small" style="padding:4px 0 10px;margin:0">Aucun devis. Ajoute ceux que vous demandez, ou lance directement le projet en fait maison.</p>') +
        '<button class="row add" data-a="newdevis" data-id="' + t.id + '">' + tab('plus') + 'Ajouter un devis</button></section>';
      h += elementsSection(t, m, grp, 'Éléments prévus', 'Matériel ou achats à prévoir (vasque, peinture…). Ils seront repris au lancement, avec ou sans prestataire.');
      barHtml = grp === 'a_venir' ? '<button class="btn big" data-a="edit" data-table="Travaux" data-id="' + t.id + '">Modifier</button><button class="btn primary big" style="flex:1" data-a="lancer" data-id="' + t.id + '">Lancer le projet</button>'
        : '<button class="btn primary big" style="flex:1" data-a="edit" data-table="Travaux" data-id="' + t.id + '">Modifier</button>';
    } else if (t.mode === 'prestataire' || m.retenu) {
      const r = m.retenu;
      h += '<section class="card sec">' + trioHtml(m.total, m.paye, m.reste) + bar(m.paye, m.total) + budgetLine(m) + '</section>';
      if (r) {
        h += '<section class="card sec"><h3>Devis retenu</h3><div class="line-b"><b>' + esc(r.prestataire) + '</b><b>' + eur(m.devisTotal) + '</b></div>' +
          '<div class="small">' + (r.numero ? 'Devis n° ' + esc(r.numero) : 'Devis sans numéro') + (r.date_reception ? ' du ' + C.fmtDateLong(r.date_reception) : '') + ' · TTC</div>' +
          '<div class="links">' + [contactLink(r.contact), pdfLink(r)].filter(Boolean).join('') + '<button class="linkbtn" data-a="edit" data-table="Devis" data-id="' + r.id + '">Modifier le devis</button></div></section>';
        const pctA = m.devisTotal ? Math.round(m.acompte / m.devisTotal * 100) : 0;
        h += '<section class="card group"><h2>Paiements</h2>' +
          (m.acompte > 0 ? '<div class="row two pay">' + circle(!!r.acompte_paye_le, 'acpaye', r.id, r.acompte_paye_le ? 'Acompte payé' : 'Marquer l’acompte comme payé') +
            '<span class="t">Acompte ' + pctA + ' %<small>' + (r.acompte_paye_le ? 'Payé le ' + C.fmtDateLong(r.acompte_paye_le) : 'À payer au lancement') + '</small></span><span class="s' + (r.acompte_paye_le ? ' paid' : '') + '">' + eur(m.acompte) + '</span></div>' : '') +
          '<div class="row two pay">' + circle(!!r.solde_paye_le, 'soldepaye', r.id, r.solde_paye_le ? 'Solde payé' : 'Marquer le solde comme payé') +
            '<span class="t">' + (m.acompte > 0 ? 'Solde' : 'Paiement') + '<small>' + (r.solde_paye_le ? 'Payé le ' + C.fmtDateLong(r.solde_paye_le) : m.acompte > 0 ? 'Calculé : devis − acompte · à la fin du chantier' : 'À la fin du chantier') + '</small></span><span class="s' + (r.solde_paye_le ? ' paid' : '') + '">' + eur(m.solde) + '</span></div></section>';
        if (m.el.length || grp !== 'realise') h += elementsSection(t, m, grp, 'Achats à ta charge', 'Ce que tu achètes toi-même en plus du devis (vasque, meuble…).');
        const autres = m.dv.filter(d => d.id !== r.id);
        if (autres.length) h += '<section class="card group"><h2>Autres devis consultés<small>' + autres.length + '</small></h2>' + autres.map(d => devisRow(d, m.devisTotal)).join('') + '</section>';
      } else { h += '<p class="empty">Aucun devis retenu.</p>'; h += elementsSection(t, m, grp, 'Achats à ta charge'); }
      const fini = r && r.solde_paye_le;
      barHtml = '<button class="btn big" data-a="edit" data-table="Travaux" data-id="' + t.id + '">Modifier</button>' +
        (grp === 'realise' ? '' : fini ? '<button class="btn primary big" style="flex:1" data-a="terminer" data-id="' + t.id + '">Projet terminé</button>'
          : r ? '<button class="btn primary big" style="flex:1" data-a="soldepaye" data-id="' + r.id + '">' + (m.acompte > 0 && !r.acompte_paye_le ? 'Acompte payé' : 'Solde payé') + '</button>' : '');
      if (r && m.acompte > 0 && !r.acompte_paye_le) barHtml = barHtml.replace('data-a="soldepaye"', 'data-a="acpaye"');
    } else {
      // Fait maison : éléments
      h += '<section class="card sec">' + trioHtml(m.total, m.paye, m.reste) + bar(m.paye, m.total) + budgetLine(m) + '</section>';
      h += elementsSection(t, m, grp, 'Éléments', 'Ajoute les achats et matériaux du projet.');
      const els = m.el, nPaid = els.filter(e => String(e.paye) === 'true').length;
      const allPaid = els.length && nPaid === els.length;
      if (grp !== 'realise' && allPaid) h += '<button class="btn outline big" data-a="terminer" data-id="' + t.id + '">Tout est payé : marquer le projet terminé</button>';
      barHtml = '<button class="btn big" data-a="edit" data-table="Travaux" data-id="' + t.id + '">Modifier</button>' +
        (grp === 'realise' ? '' : '<button class="btn primary big" style="flex:1" data-a="newelem" data-id="' + t.id + '">Ajouter un élément</button>');
    }
    if (t.notes) h += '<section class="card sec"><h3>Notes</h3><p class="consigne">' + esc(t.notes) + '</p></section>';
    h += '</main><div class="bar">' + barHtml + '</div>';
    return h;
  }
  // Fenêtre « Lancer le projet »
  function lancerSheet(sh) {
    const t = S.data.travaux.find(x => x.id === sh.id), m = money(t);
    const cands = m.dv.filter(d => d.statut !== 'refuse' && C.num(d.montant) > 0);
    let h = '<div><div class="small">Lancer le projet</div><h2>' + esc(t.nom) + '</h2></div>' +
      '<div class="seg"><button type="button" class="' + (sh.mode === 'prestataire' ? 'on' : '') + '" data-a="lmode" data-v="prestataire">Avec un prestataire</button><button type="button" class="' + (sh.mode === 'maison' ? 'on' : '') + '" data-a="lmode" data-v="maison">Fait maison</button></div>';
    if (sh.mode === 'maison') {
      h += '<p class="small" style="margin:0">' + (m.el.length ? 'Pas de devis : les ' + m.el.length + ' élément' + (m.el.length > 1 ? 's' : '') + ' déjà saisi' + (m.el.length > 1 ? 's' : '') + ' (' + eur(m.elTotal) + ') sont repris.' : 'Pas de devis : tu ajouteras les éléments (achats, matériaux) dans la fiche du projet.') + '</p>';
    } else if (!cands.length) {
      h += '<p class="small" style="margin:0">Aucun devis reçu avec un montant. Ajoute d’abord le devis du prestataire.</p><button type="button" class="btn outline big" data-a="newdevis" data-id="' + t.id + '">Ajouter un devis</button>';
    } else {
      const sel = cands.find(d => d.id === sh.devis) || cands[0]; sh.devis = sel.id;
      const a = C.acompteEuros(sel.montant, sh.acompte, sh.unit), mt = C.num(sel.montant);
      h += '<fieldset class="field" style="border:0;margin:0;padding:0"><legend style="margin-bottom:8px">Devis retenu</legend>' + cands.map(d =>
        '<button type="button" class="choice' + (d.id === sel.id ? ' on' : '') + '" data-a="ldevis" data-v="' + d.id + '"><span class="t">' + esc(d.prestataire) + '<small>' + (d.date_reception ? 'Reçu le ' + C.fmtDate(d.date_reception) : lbl(DSTATUT, d.statut)) + '</small></span><b>' + eur(C.num(d.montant)) + '</b></button>').join('') + '</fieldset>' +
        '<label class="field">Numéro du devis<input class="inp" id="l_num" value="' + esc(sh.numero ?? sel.numero ?? '') + '"></label>' +
        '<div class="field">Acompte demandé<div class="inline"><input class="inp" id="l_ac" inputmode="decimal" value="' + esc(sh.acompte) + '" placeholder="0"><div class="seg" style="width:120px;flex:none"><button type="button" class="' + (sh.unit === '%' ? 'on' : '') + '" data-a="lunit" data-v="%">%</button><button type="button" class="' + (sh.unit === '€' ? 'on' : '') + '" data-a="lunit" data-v="€">€</button></div></div>' +
        '<div class="calc"><span>Acompte <b>' + eur(a || 0) + '</b></span><span>Solde <b>' + eur(mt - (a || 0)) + '</b></span></div><span class="hint">Le solde se calcule tout seul. ' + (cands.length > 1 ? 'Les autres devis passent en « refusé ». ' : '') + (m.el.length ? 'Les éléments déjà saisis restent, comme achats à ta charge (' + eur(m.elTotal) + ').' : '') + '</span></div>';
    }
    h += '<div class="inline"><button type="button" class="btn big" data-a="closesheet">Annuler</button><button type="button" class="btn primary big" style="flex:1" data-a="dolancer"' + (sh.mode === 'prestataire' && !cands.length ? ' disabled' : '') + '>Lancer le projet</button></div>';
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
  function tableList(T) { return { Taches: S.data.taches, Categories: S.data.categories, Compteurs: S.data.compteurs, Travaux: S.data.travaux, Devis: S.data.devis, Elements: S.data.elements }[T]; }
  function openForm(table, id, init) {
    let o;
    if (id) o = Object.assign({}, tableList(table).find(x => x.id === id));
    else if (table === 'Travaux') o = { id: '', nom: '', zone: '', description: '', statut: 'idee', priorite: 'moyenne', budget: '', montant_final: '', date_souhaitee: '', date_debut: '', date_fin: '', notes: '', active: 'true', mode: '' };
    else if (table === 'Elements') o = Object.assign({ id: '', id_travail: '', libelle: '', montant: '', paye: 'false', note: '' }, init || {});
    else if (table === 'Devis') o = Object.assign({ id: '', id_travail: '', prestataire: '', contact: '', date_demande: today(), date_reception: '', montant: '', statut: 'demande', montant_paye: '', lien: '', notes: '', numero: '', acompte: '', acompte_paye_le: '', solde_paye_le: '', fichier_id: '' }, init || {});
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
      Compteurs: f.isNew ? 'Nouveau compteur' : 'Modifier le compteur', Travaux: f.isNew ? 'Nouveau projet' : 'Modifier le projet', Devis: f.isNew ? 'Nouveau devis' : 'Modifier le devis', Elements: f.isNew ? 'Nouvel élément' : 'Modifier l’élément' }[T];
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
      const lance = o.statut === 'en_cours' || o.statut === 'termine';
      const opts = lance ? [['en_cours', 'En cours'], ['termine', 'Terminé']] : [['idee', 'Idée'], ['devis', 'Devis en cours'], ['decide', 'Décidé'], ['abandonne', 'Abandonné']];
      h += '<section class="card sec">' + inp('nom', 'Projet (ex. Refaire la salle de bain)', 'text', ' required') + inp('zone', 'Pièce ou zone') +
        '<label class="field">Description<textarea name="description" rows="3">' + esc(o.description) + '</textarea></label></section>' +
        '<section class="card sec"><div class="label">Statut</div><div class="seg">' + opts.map(x => '<button type="button" class="' + (o.statut === x[0] ? 'on' : '') + '" data-a="fset" data-k="statut" data-v="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>' +
        (f.isNew ? '<span class="hint">Le projet passe « en cours » avec le bouton Lancer le projet, dans sa fiche.</span>' : '') +
        (lance ? '<div class="label">Réalisation</div><div class="seg">' + [['prestataire', 'Avec un prestataire'], ['maison', 'Fait maison']].map(x => '<button type="button" class="' + (o.mode === x[0] ? 'on' : '') + '" data-a="fset" data-k="mode" data-v="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>' : '') +
        inp('budget', 'Budget estimé (€ TTC, facultatif)', 'text', ' inputmode="decimal"') + '</section>' +
        '<section class="card sec">' + (lance ? inp('date_debut', 'Lancé le', 'date') + inp('date_fin', 'Terminé le', 'date') : inp('date_souhaitee', 'Souhaité pour (facultatif)', 'date')) +
        '<label class="field">Notes<textarea name="notes" rows="3">' + esc(o.notes) + '</textarea></label></section>';
    } else if (T === 'Elements') {
      h += '<section class="card sec">' + inp('libelle', 'Élément (ex. Peinture, meuble vasque)', 'text', ' required') + inp('montant', 'Montant (€ TTC)', 'text', ' inputmode="decimal"') +
        '<div class="label">Paiement</div><div class="seg">' + [['false', 'À payer'], ['true', 'Payé']].map(x => '<button type="button" class="' + (String(o.paye) === x[0] ? 'on' : '') + '" data-a="fset" data-k="paye" data-v="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>' +
        inp('note', 'Note (magasin, référence…)') + '</section>';
    } else if (T === 'Devis') {
      const ret = o.statut === 'retenu', pdf = f.pdf, cur = !f.removePdf && (o.fichier_id || o.lien);
      h += '<section class="card sec">' + inp('prestataire', 'Prestataire', 'text', ' required') + inp('contact', 'Contact (téléphone ou e-mail)') +
        inp('montant', 'Montant du devis (€ TTC)', 'text', ' inputmode="decimal"') + inp('numero', 'Numéro du devis') +
        '<div class="label">Statut</div><div class="seg">' + DSTATUT.map(x => '<button type="button" class="' + (o.statut === x[0] ? 'on' : '') + '" data-a="fset" data-k="statut" data-v="' + x[0] + '">' + x[1] + '</button>').join('') + '</div></section>';
      if (ret) h += '<section class="card sec"><div class="label">Acompte et solde</div>' + inp('acompte', 'Acompte (€ TTC, 0 si aucun)', 'text', ' inputmode="decimal"') +
        inp('acompte_paye_le', 'Acompte payé le', 'date') + inp('solde_paye_le', 'Solde payé le', 'date') + '<span class="hint">Le solde = montant du devis − acompte.</span></section>';
      h += '<section class="card sec"><div class="label">Devis en PDF</div>' +
        (pdf ? '<div class="line-b"><span>' + esc(pdf.nom) + '</span><span class="small">' + (pdf.size < 1048576 ? Math.max(1, Math.round(pdf.size / 1024)) + ' Ko' : (pdf.size / 1048576).toFixed(1).replace('.', ',') + ' Mo') + '</span></div><span class="hint">Envoyé dans le Drive à l’enregistrement' + (cur ? ', il remplacera le PDF actuel' : '') + '.</span><button type="button" class="btn" data-a="pdfcancel">Ne pas envoyer ce fichier</button>'
          : cur ? '<div class="links">' + pdfLink(o) + '<button type="button" class="linkbtn" data-a="pdfremove">Retirer le PDF</button></div>'
          : f.removePdf ? '<span class="hint">Le PDF sera mis à la corbeille du Drive à l’enregistrement.</span>' : '') +
        '<label class="btn outline filebtn">' + (cur || pdf ? 'Choisir un autre PDF' : 'Joindre le PDF') + '<input type="file" id="f_pdf" accept="application/pdf,.pdf" hidden></label>' +
        '<span class="hint">PDF uniquement, 10 Mo au plus. Une connexion est nécessaire.</span></section>' +
        '<section class="card sec">' + inp('date_demande', 'Demandé le', 'date') + inp('date_reception', 'Reçu le', 'date') +
        '<label class="field">Notes<textarea name="notes" rows="3">' + esc(o.notes) + '</textarea></label></section>';
    } else {
      h += '<section class="card sec">' + inp('nom', 'Nom (ex. Clio)', 'text', ' required') +
        '<label class="field">Unité<select name="unite"><option value="km"' + (o.unite === 'km' ? ' selected' : '') + '>km</option><option value="h"' + (o.unite === 'h' ? ' selected' : '') + '>heures</option></select></label></section>';
      if (f.isNew) h += '<section class="card sec"><div class="label">Valeur initiale</div><label class="field">Valeur<input name="_init_val" inputmode="numeric" value="' + esc(f.init_val) + '"></label><label class="field">Date<input name="_init_date" type="date" value="' + esc(f.init_date) + '"></label></section>';
    }
    if (!f.isNew) {
      const flag = T === 'Compteurs' ? 'actif' : 'active';
      if (T !== 'Devis' && T !== 'Elements') h += '<div class="inline">' + (T === 'Taches' ? '<button type="button" class="btn" style="flex:1" data-a="dup">Dupliquer</button>' : '') +
        '<button type="button" class="btn" style="flex:1" data-a="archive">' + (isOn(o[flag]) ? 'Archiver' : 'Réactiver') + '</button></div>';
      h += '<button type="button" class="btn danger" data-a="delete">Supprimer définitivement…</button>';
    }
    h += '</form></main><div class="bar"><button class="btn primary big" style="flex:1" data-a="saveform"' + (f.busy ? ' disabled' : '') + '>' + (f.busy ? 'Envoi du PDF…' : 'Enregistrer') + '</button></div>';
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
  async function saveForm() {
    if (S.form.busy) return;
    readForm();
    const f = S.form, o = Object.assign({}, f.o), T = f.table;
    const nameKey = { Devis: 'prestataire', Elements: 'libelle' }[T] || 'nom';
    if (!String(o[nameKey] || '').trim()) { alert({ Devis: 'Le prestataire est obligatoire.', Elements: 'Le libellé est obligatoire.' }[T] || 'Le nom est obligatoire.'); return; }
    o[nameKey] = o[nameKey].trim();
    if (T === 'Travaux' || T === 'Devis' || T === 'Elements') {
      for (const k of ['budget', 'montant_final', 'montant', 'montant_paye', 'acompte']) {
        if (o[k] === undefined || String(o[k]).trim() === '') continue;
        const n = C.num(o[k]); if (n === null || n < 0) { alert('Montant invalide.'); return; }
        o[k] = String(Math.round(n * 100) / 100);
      }
      if (T === 'Devis' && o.statut === 'retenu' && C.num(o.acompte) > C.num(o.montant)) { alert('L’acompte dépasse le montant du devis.'); return; }
      if (T === 'Elements' && C.num(o.montant) === null) { alert('Indique le montant.'); return; }
    }
    if (T === 'Taches') {
      if (o.declencheur !== 'compteur' && !(Number(o.intervalle_nb) > 0)) { alert('Intervalle de temps invalide.'); return; }
      if (o.declencheur !== 'date' && (!o.id_compteur || !(C.num(o.intervalle_compteur) > 0))) { alert('Choisis un compteur et un intervalle compteur.'); return; }
      if (o.declencheur === 'compteur') { o.intervalle_nb = ''; o.mode = 'realisation'; }
      if (o.declencheur === 'date') { o.id_compteur = ''; o.intervalle_compteur = ''; }
      if (!o.id_categorie) { alert('Crée d’abord une catégorie.'); return; }
    }
    const list = tableList(T);
    if (f.isNew) { o.id = uid({ Taches: 't', Categories: 'c', Compteurs: 'k', Travaux: 'w', Devis: 'd', Elements: 'e' }[T]); if (T !== 'Devis') o.ordre = String(list.length + 1); }
    if (T === 'Devis' && (f.pdf || f.removePdf)) {
      const ancien = o.fichier_id;
      if (f.pdf) {
        // Envoi direct (pas de file d'attente : un PDF ne doit pas rester des jours dans le stockage du téléphone)
        if (!S.config.url) { alert('Configure d’abord l’URL du script dans Réglages.'); return; }
        f.busy = true; render();
        let r;
        try { r = await post('joindre_pdf', { nom: f.pdf.nom, base64: f.pdf.base64 }); } catch (e) { r = { ok: false, error: 'Pas de connexion. Le PDF n’a pas été envoyé.' }; }
        if (S.form !== f) return;
        f.busy = false;
        checkApi(r);
        if (!r || !r.ok) { render(); alert((r && r.error) || 'Envoi du PDF impossible.'); return; }
        o.fichier_id = r.fichier_id; o.lien = r.lien; f.pdf = null;
      } else { o.fichier_id = ''; o.lien = ''; }
      if (ancien && ancien !== o.fichier_id) send('retirer_pdf', { fichier_id: ancien });
    }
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
    if (sh.type === 'lancer') {
      h += lancerSheet(sh);
    } else if (sh.type === 'fait') {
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
    const ln = document.getElementById('l_num'), la = document.getElementById('l_ac');
    if (ln) sh.numero = ln.value; if (la) sh.acompte = la.value;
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
      case 'newdevis': S.sheet = null; openForm('Devis', null, { id_travail: id }); break;
      case 'newelem': openForm('Elements', null, { id_travail: id }); break;
      case 'lancer': {
        const m = money(S.data.travaux.find(x => x.id === id));
        S.sheet = { type: 'lancer', key: uid('s'), id: id, mode: m.dv.length ? 'prestataire' : 'maison', devis: null, numero: null, acompte: '30', unit: '%' }; render(); break;
      }
      case 'lmode': readSheet(); S.sheet.mode = el.dataset.v; render(); break;
      case 'ldevis': readSheet(); S.sheet.devis = el.dataset.v; S.sheet.numero = null; render(); break;
      case 'lunit': readSheet(); S.sheet.unit = el.dataset.v; render(); break;
      case 'dolancer': {
        readSheet(); const sh = S.sheet, p = { id_travail: sh.id, mode: sh.mode, date: today() };
        if (sh.mode === 'prestataire') {
          const d = S.data.devis.find(x => x.id === sh.devis); if (!d) return;
          const a = C.acompteEuros(d.montant, sh.acompte, sh.unit);
          if (a === null) { alert('Acompte invalide (entre 0 et le montant du devis).'); return; }
          Object.assign(p, { id_devis: d.id, numero: (sh.numero ?? d.numero ?? '').trim(), acompte: a });
        }
        send('lancer', p); S.sheet = null; render(); toast('Projet lancé'); break;
      }
      case 'acpaye': case 'soldepaye': {
        const d = S.data.devis.find(x => x.id === id); if (!d) return;
        const k = a === 'acpaye' ? 'acompte_paye_le' : 'solde_paye_le', o = Object.assign({}, d);
        o[k] = d[k] ? '' : today();
        if (k === 'solde_paye_le' && o[k] && C.num(d.acompte) > 0 && !d.acompte_paye_le) o.acompte_paye_le = today();
        send('enregistrer', { table: 'Devis', obj: o }); render();
        toast(o[k] ? (k === 'acompte_paye_le' ? 'Acompte payé' : 'Solde payé') : 'Paiement annulé', 'Annuler', () => send('enregistrer', { table: 'Devis', obj: d }));
        break;
      }
      case 'elpaye': {
        const e0 = S.data.elements.find(x => x.id === id); if (!e0) return;
        send('enregistrer', { table: 'Elements', obj: Object.assign({}, e0, { paye: String(e0.paye) === 'true' ? 'false' : 'true' }) }); render(); break;
      }
      case 'terminer': {
        const t0 = S.data.travaux.find(x => x.id === id); if (!t0) return;
        send('enregistrer', { table: 'Travaux', obj: Object.assign({}, t0, { statut: 'termine', date_fin: today() }) }); render();
        toast('Projet terminé', 'Annuler', () => send('enregistrer', { table: 'Travaux', obj: t0 })); break;
      }
      case 'pdfcancel': readForm(); S.form.pdf = null; S.keepScroll = true; render(); break;
      case 'pdfremove': readForm(); S.form.removePdf = true; S.form.pdf = null; S.keepScroll = true; render(); break;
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
        const nm = f.table === 'Devis' ? 'le devis de ' + f.o.prestataire : f.table === 'Elements' ? '« ' + f.o.libelle + ' »' : '« ' + f.o.nom + ' »';
        if (!confirm('Supprimer définitivement ' + nm + ' ' + ({ Taches: 'et tout son historique ', Compteurs: 'et tous ses relevés ', Travaux: 'avec ses devis, ses éléments et ses PDF ', Devis: (f.o.fichier_id ? 'et son PDF ' : '') }[f.table] || '') + '? Cette action est irréversible.')) return;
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
  // Aperçu du calcul acompte / solde pendant la saisie, sans redessiner (le champ garde le focus)
  document.addEventListener('input', e => {
    if (e.target.id !== 'l_ac' || !S.sheet || S.sheet.type !== 'lancer') return;
    S.sheet.acompte = e.target.value;
    const d = S.data.devis.find(x => x.id === S.sheet.devis), box = document.querySelector('.sheet .calc');
    if (!d || !box) return;
    const a = C.acompteEuros(d.montant, S.sheet.acompte, S.sheet.unit), mt = C.num(d.montant);
    box.innerHTML = '<span>Acompte <b>' + (a === null ? '—' : eur(a)) + '</b></span><span>Solde <b>' + (a === null ? '—' : eur(mt - a)) + '</b></span>';
  });
  // PDF du devis : lu en base64, envoyé à l'enregistrement du devis
  document.addEventListener('change', e => {
    if (e.target.id !== 'f_pdf' || !S.form) return;
    const file = e.target.files && e.target.files[0]; e.target.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { alert('PDF trop lourd : 10 Mo au plus.'); return; }
    const f = S.form; readForm();
    const rd = new FileReader();
    rd.onload = () => {
      const u8 = new Uint8Array(rd.result);
      if (!(u8[0] === 0x25 && u8[1] === 0x50 && u8[2] === 0x44 && u8[3] === 0x46)) { alert('Ce fichier n’est pas un PDF.'); return; }
      let bin = ''; for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
      if (S.form !== f) return;
      f.pdf = { nom: /\.pdf$/i.test(file.name) ? file.name : file.name + '.pdf', size: file.size, base64: btoa(bin) }; f.removePdf = false;
      S.keepScroll = true; render();
    };
    rd.onerror = () => alert('Lecture du fichier impossible.');
    rd.readAsArrayBuffer(file);
  });
  window.addEventListener('online', sync);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(); });

  render();
  sync();
  setInterval(() => { if (document.visibilityState === 'visible' && !editing()) sync(); }, 5 * 60 * 1000);
})();
