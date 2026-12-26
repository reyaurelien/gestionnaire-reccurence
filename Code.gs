/**
 * Gestionnaire — API Apps Script (Google Sheets = base de données, Google Drive pour les PDF de devis).
 * Autorisations (fichier appsscript.json) : ce classeur seulement, les fichiers Drive créés par l'appli seulement
 * (drive.file), et les appels à l'API Drive (script.external_request).
 * Déployer en « Application Web » : exécuter en tant que « Moi », accès « Tout le monde ».
 * Lecture et écritures passent toutes en POST : le jeton ne figure jamais dans une URL.
 * Le jeton filtre les appels au hasard ; ce n'est pas une sécurité (aucune donnée sensible).
 */
const API_VERSION = 3;
const TZ = 'Europe/Paris';

const SCHEMA = {
  Categories: ['id', 'nom', 'couleur', 'icone', 'ordre', 'active'],
  Compteurs: ['id', 'nom', 'unite', 'ordre', 'actif'],
  Releves: ['id', 'id_compteur', 'date', 'valeur', 'origine', 'id_historique', 'rupture', 'date_saisie'],
  Taches: ['id', 'id_categorie', 'nom', 'consigne', 'declencheur', 'intervalle_nb', 'intervalle_unite', 'mode', 'date_reference',
    'id_compteur', 'intervalle_compteur', 'mois_actifs', 'reporte_le', 'reporte_au', 'active', 'ordre'],
  Historique: ['id', 'id_tache', 'date_realisation', 'id_releve', 'commentaire', 'date_saisie'],
  Parametres: ['cle', 'valeur'],
  Travaux: ['id', 'nom', 'zone', 'description', 'statut', 'priorite', 'budget', 'montant_final', 'date_souhaitee', 'date_debut', 'date_fin', 'notes', 'ordre', 'active', 'mode'],
  Devis: ['id', 'id_travail', 'prestataire', 'contact', 'date_demande', 'date_reception', 'montant', 'statut', 'montant_paye', 'lien', 'notes',
    'numero', 'acompte', 'acompte_paye_le', 'solde_paye_le', 'fichier_id'],
  Elements: ['id', 'id_travail', 'libelle', 'montant', 'paye', 'note', 'ordre']
};
const PARAMS_DEFAUT = { seuil_jaune: '50', seuil_orange: '75', seuil_rouge: '90', moyenne_jours: '90', rappel_releve_jours: '30' };
const DOUBLON_MS = 60 * 1000;
const PDF_MAX_OCTETS = 10 * 1024 * 1024;
const DOSSIER_DEVIS = 'Gestionnaire – Devis';
// Onglets créés et colonnes ajoutées automatiquement (pas de manipulation du classeur lors d'une mise à jour)
const AUTO_SCHEMA = ['Travaux', 'Devis', 'Elements'];

// ======================= Entrées HTTP =======================

// GET : simple test de vie (aucune donnée, aucun jeton dans l'URL)
function doGet() {
  return handle_(function () { return {}; });
}

function doPost(e) {
  return handle_(function () {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    checkToken_(body.jeton);
    assurerSchema_();
    if (body.action === 'tout') return { data: lireTout_() };      // lecture : pas besoin du verrou
    const fn = ACTIONS[body.action];
    if (!fn) throw new Error('Action inconnue : ' + body.action);
    const lock = LockService.getScriptLock();
    lock.waitLock(15000);
    try {
      const res = fn(body.payload || {}) || {};
      SpreadsheetApp.flush();
      return res;
    } finally {
      lock.releaseLock();
    }
  });
}

function handle_(fn) {
  let out;
  try {
    out = Object.assign({ ok: true }, fn());
  } catch (err) {
    out = { ok: false, error: String(err && err.message || err) };
  }
  out.api = API_VERSION;
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

// Le jeton est rangé dans les propriétés du script (Paramètres du projet › Propriétés du script › JETON),
// jamais dans le classeur : il n'apparaît ni dans les copies ni dans les exports.
function checkToken_(jeton) {
  const attendu = PropertiesService.getScriptProperties().getProperty('JETON');
  if (!attendu) throw new Error('Propriété JETON absente du script');
  if (jeton !== attendu) throw new Error('Jeton invalide');
}

// ======================= Actions (toutes sous verrou) =======================

const ACTIONS = {
  // Validation d'une tâche (+ relevé si la tâche a un compteur)
  valider: function (p) {
    const hist = lireTable_('Historique');
    if (hist.some(function (h) { return h.id === p.id; })) return { ignore: 'deja_recu' };     // requête rejouée
    const now = new Date();
    if (isDuplicate_(hist, p.id_tache, p.date_realisation, now.getTime())) return { ignore: 'doublon' };  // validée 2 fois en 1 min
    let idReleve = '';
    if (p.releve) {
      const r = p.releve;
      validateReleve_(dernierBrut_(r.id_compteur, p.date_realisation), r.valeur, r.rupture === true || r.rupture === 'true');
      idReleve = r.id;
      ajouter_('Releves', { id: r.id, id_compteur: r.id_compteur, date: p.date_realisation, valeur: String(r.valeur),
        origine: 'validation', id_historique: p.id, rupture: r.rupture ? 'true' : '', date_saisie: now.toISOString() });
    }
    ajouter_('Historique', { id: p.id, id_tache: p.id_tache, date_realisation: p.date_realisation, id_releve: idReleve,
      commentaire: p.commentaire || '', date_saisie: now.toISOString() });
    modifierParId_('Taches', p.id_tache, { reporte_le: '', reporte_au: '' });                  // une validation efface le report
    return {};
  },

  supprimer_historique: function (p) {
    const h = trouver_('Historique', p.id);
    if (!h) return { ignore: 'absent' };
    if (h.id_releve) supprimerParId_('Releves', h.id_releve);
    supprimerParId_('Historique', p.id);
    return {};
  },

  modifier_historique: function (p) {
    const h = trouver_('Historique', p.id);
    if (!h) throw new Error('Ligne d’historique introuvable');
    modifierParId_('Historique', p.id, { date_realisation: p.date_realisation, commentaire: p.commentaire || '' });
    if (h.id_releve) {
      const maj = { date: p.date_realisation };
      if (p.valeur !== undefined && p.valeur !== null && p.valeur !== '') maj.valeur = String(p.valeur);
      modifierParId_('Releves', h.id_releve, maj);
    }
    return {};
  },

  releve: function (p) {
    if (trouver_('Releves', p.id)) return { ignore: 'deja_recu' };
    validateReleve_(dernierBrut_(p.id_compteur, p.date), p.valeur, p.rupture === true || p.rupture === 'true');
    ajouter_('Releves', { id: p.id, id_compteur: p.id_compteur, date: p.date, valeur: String(p.valeur), origine: 'manuel',
      id_historique: '', rupture: p.rupture ? 'true' : '', date_saisie: new Date().toISOString() });
    return {};
  },

  supprimer_releve: function (p) {
    const r = trouver_('Releves', p.id);
    if (!r) return { ignore: 'absent' };
    if (r.id_historique) throw new Error('Ce relevé vient d’une validation : modifie la ligne d’historique');
    supprimerParId_('Releves', p.id);
    return {};
  },

  // Création ou modification (catégorie, tâche, compteur). Archiver = active/actif à 'false'.
  enregistrer: function (p) {
    const table = p.table;
    if (['Categories', 'Taches', 'Compteurs', 'Travaux', 'Devis', 'Elements'].indexOf(table) < 0) throw new Error('Table interdite');
    if ((table === 'Devis' || table === 'Elements') && p.obj && p.obj.id_travail && !trouver_('Travaux', p.obj.id_travail)) throw new Error('Projet introuvable');
    const obj = filtrer_(table, p.obj || {});
    if (!obj.id) throw new Error('id manquant');
    if (trouver_(table, obj.id)) modifierParId_(table, obj.id, obj);
    else {
      ajouter_(table, obj);
      if (table === 'Compteurs' && p.releve_initial && p.releve_initial.valeur !== '' && !trouver_('Releves', p.releve_initial.id)) {
        ajouter_('Releves', { id: p.releve_initial.id, id_compteur: obj.id, date: p.releve_initial.date, valeur: String(p.releve_initial.valeur),
          origine: 'initial', id_historique: '', rupture: '', date_saisie: new Date().toISOString() });
      }
    }
    return {};
  },

  reordonner: function (p) {
    if (['Categories', 'Taches', 'Compteurs', 'Travaux'].indexOf(p.table) < 0) throw new Error('Table interdite');
    (p.ids || []).forEach(function (id, i) { modifierParId_(p.table, id, { ordre: String(i + 1) }); });
    return {};
  },

  supprimer_definitif: function (p) {
    if (p.table === 'Categories') {
      if (lireTable_('Taches').some(function (t) { return t.id_categorie === p.id; })) throw new Error('Catégorie utilisée par des tâches');
      supprimerParId_('Categories', p.id);
    } else if (p.table === 'Compteurs') {
      if (lireTable_('Taches').some(function (t) { return t.id_compteur === p.id; })) throw new Error('Compteur utilisé par des tâches');
      supprimerOu_('Releves', function (r) { return r.id_compteur === p.id; });
      supprimerParId_('Compteurs', p.id);
    } else if (p.table === 'Taches') {
      const hist = lireTable_('Historique').filter(function (h) { return h.id_tache === p.id; });
      const rel = hist.map(function (h) { return h.id_releve; }).filter(String);
      supprimerOu_('Releves', function (r) { return rel.indexOf(r.id) >= 0; });
      supprimerOu_('Historique', function (h) { return h.id_tache === p.id; });
      supprimerParId_('Taches', p.id);
    } else if (p.table === 'Travaux') {
      lireTable_('Devis').forEach(function (d) { if (d.id_travail === p.id && d.fichier_id) corbeille_(d.fichier_id); });
      supprimerOu_('Devis', function (d) { return d.id_travail === p.id; });
      supprimerOu_('Elements', function (x) { return x.id_travail === p.id; });
      supprimerParId_('Travaux', p.id);
    } else if (p.table === 'Devis') {
      const d = trouver_('Devis', p.id);
      if (d && d.fichier_id) corbeille_(d.fichier_id);
      supprimerParId_('Devis', p.id);
    } else if (p.table === 'Elements') {
      supprimerParId_('Elements', p.id);
    } else throw new Error('Table interdite');
    return {};
  },

  // Lancement d'un projet : avec un prestataire (devis retenu, numéro, acompte ; les autres devis passent en « refusé »)
  // ou fait maison (aucun devis)
  lancer: function (p) {
    const t = trouver_('Travaux', p.id_travail);
    if (!t) throw new Error('Projet introuvable');
    if (p.mode === 'prestataire') {
      const r = trouver_('Devis', p.id_devis);
      if (!r || r.id_travail !== p.id_travail) throw new Error('Devis introuvable');
      lireTable_('Devis').forEach(function (d) {
        if (d.id_travail !== p.id_travail) return;
        if (d.id === p.id_devis) modifierParId_('Devis', d.id, { statut: 'retenu', numero: p.numero || d.numero || '', acompte: String(p.acompte || 0) });
        else if (d.statut !== 'refuse') modifierParId_('Devis', d.id, { statut: 'refuse' });
      });
    } else if (p.mode !== 'maison') throw new Error('Mode inconnu');
    modifierParId_('Travaux', p.id_travail, { statut: 'en_cours', mode: p.mode, date_debut: p.date });
    return {};
  },

  // PDF d'un devis : enregistré dans le dossier « Gestionnaire – Devis » du Drive, renvoie son identifiant et son lien
  joindre_pdf: function (p) {
    const octets = Utilities.base64Decode(String(p.base64 || ''));
    if (!octets.length) throw new Error('Fichier vide');
    if (octets.length > PDF_MAX_OCTETS) throw new Error('PDF trop lourd (10 Mo au plus)');
    if (!(octets[0] === 37 && octets[1] === 80 && octets[2] === 68 && octets[3] === 70)) throw new Error('Ce fichier n’est pas un PDF');
    const nom = String(p.nom || 'devis.pdf').replace(/[\\/:*?"<>|]/g, '-').slice(0, 120);
    const f = televerser_(nom, octets, dossierDevis_());
    return { fichier_id: f.id, lien: f.webViewLink };
  },

  retirer_pdf: function (p) {
    if (p.fichier_id) corbeille_(p.fichier_id);
    return {};
  },

  reporter: function (p) {
    if (!trouver_('Taches', p.id_tache)) throw new Error('Tâche introuvable');
    modifierParId_('Taches', p.id_tache, { reporte_le: p.reporte_le, reporte_au: p.reporte_au });
    return {};
  },

  annuler_report: function (p) {
    modifierParId_('Taches', p.id_tache, { reporte_le: '', reporte_au: '' });
    return {};
  },

  parametres: function (p) {
    const autorisees = Object.keys(PARAMS_DEFAUT);
    const sh = feuille_('Parametres');
    const rows = lireTable_('Parametres');
    Object.keys(p.valeurs || {}).forEach(function (cle) {
      if (autorisees.indexOf(cle) < 0) return;
      const r = rows.filter(function (x) { return x.cle === cle; })[0];
      if (r) sh.getRange(r._row, 2).setValue(String(p.valeurs[cle]));
      else ajouter_('Parametres', { cle: cle, valeur: String(p.valeurs[cle]) });
    });
    return {};
  }
};

// ======================= Règles pures (testées hors Google) =======================

// Même tâche, même date de réalisation, saisie il y a moins d'une minute : doublon (double appui, validation à deux)
function isDuplicate_(hist, idTache, dateReal, nowMs) {
  return hist.some(function (h) {
    if (h.id_tache !== idTache || h.date_realisation !== dateReal || !h.date_saisie) return false;
    const t = Date.parse(h.date_saisie);
    return isFinite(t) && Math.abs(nowMs - t) < DOUBLON_MS;
  });
}

// Relevé inférieur au précédent : refusé, sauf changement de compteur confirmé
function validateReleve_(dernierBrut, valeur, rupture) {
  const v = Number(String(valeur).replace(/\s/g, '').replace(',', '.'));
  if (!isFinite(v) || String(valeur) === '') throw new Error('Valeur de compteur invalide');
  if (dernierBrut !== null && v < dernierBrut && !rupture) throw new Error('Valeur inférieure au dernier relevé (' + dernierBrut + ')');
  return true;
}

// ======================= Accès aux feuilles =======================

function feuille_(nom) {
  const sh = SpreadsheetApp.getActive().getSheetByName(nom);
  if (!sh) throw new Error('Onglet manquant : ' + nom);
  return sh;
}

// Lecture par nom de colonne (l'ordre des colonnes peut changer)
function lireTable_(nom) {
  const sh = feuille_(nom);
  const vals = sh.getDataRange().getDisplayValues();
  const head = vals[0].map(function (h) { return String(h).trim(); });
  const out = [];
  for (let i = 1; i < vals.length; i++) {
    if (vals[i].every(function (v) { return v === ''; })) continue;
    const o = { _row: i + 1 };
    head.forEach(function (h, j) { if (h) o[h] = vals[i][j]; });
    out.push(o);
  }
  return out;
}

function entetes_(sh) {
  return sh.getRange(1, 1, 1, sh.getLastColumn()).getDisplayValues()[0].map(function (h) { return String(h).trim(); });
}

function ajouter_(nom, obj) {
  const sh = feuille_(nom);
  const head = entetes_(sh);
  const ligne = head.map(function (h) { return obj[h] === undefined || obj[h] === null ? '' : String(obj[h]); });
  const r = sh.getRange(sh.getLastRow() + 1, 1, 1, head.length);
  r.setNumberFormat('@');                                 // texte brut : Sheets ne convertit pas les dates
  r.setValues([ligne]);
}

function trouver_(nom, id) {
  return lireTable_(nom).filter(function (r) { return r.id === id; })[0] || null;
}

function modifierParId_(nom, id, champs) {
  const r = trouver_(nom, id);
  if (!r) return false;
  const sh = feuille_(nom);
  const head = entetes_(sh);
  Object.keys(champs).forEach(function (k) {
    const j = head.indexOf(k);
    if (j >= 0 && k !== 'id' && champs[k] !== undefined) sh.getRange(r._row, j + 1).setValue(champs[k] === null ? '' : String(champs[k]));
  });
  return true;
}

function supprimerParId_(nom, id) {
  supprimerOu_(nom, function (r) { return r.id === id; });
}

function supprimerOu_(nom, test) {
  const sh = feuille_(nom);
  lireTable_(nom).filter(test).map(function (r) { return r._row; })
    .sort(function (a, b) { return b - a; })
    .forEach(function (row) { sh.deleteRow(row); });
}

function filtrer_(table, obj) {
  const o = {};
  SCHEMA[table].forEach(function (k) { if (obj[k] !== undefined) o[k] = obj[k] === null ? '' : String(obj[k]); });
  return o;
}

// Dernier relevé à cette date ou avant (une réalisation passée peut avoir une valeur plus basse que le relevé du jour)
function dernierBrut_(idCompteur, date) {
  const rel = lireTable_('Releves').filter(function (r) { return r.id_compteur === idCompteur && (!date || r.date <= date); })
    .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.date_saisie < b.date_saisie ? -1 : 1); });
  if (!rel.length) return null;
  return Number(String(rel[rel.length - 1].valeur).replace(/\s/g, '').replace(',', '.'));
}

function lireParams_() {
  const o = {};
  lireTable_('Parametres').forEach(function (r) { o[r.cle] = r.valeur; });
  return o;
}

function lireTout_() {
  const nettoyer = function (rows) { return rows.map(function (r) { delete r._row; return r; }); };
  const params = lireParams_();
  return {
    categories: nettoyer(lireTable_('Categories')),
    compteurs: nettoyer(lireTable_('Compteurs')),
    releves: nettoyer(lireTable_('Releves')),
    taches: nettoyer(lireTable_('Taches')),
    historique: nettoyer(lireTable_('Historique')),
    travaux: nettoyer(lireTable_('Travaux')),
    devis: nettoyer(lireTable_('Devis')),
    elements: nettoyer(lireTable_('Elements')),
    parametres: params,
    aujourdhui: Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd')
  };
}

// ======================= Schéma automatique =======================

// Crée les onglets Travaux, Devis et Elements s'ils manquent, et ajoute en fin de ligne d'en-tête les colonnes manquantes.
// Les colonnes existantes et leurs données ne sont jamais déplacées.
function assurerSchema_() {
  const ss = SpreadsheetApp.getActive();
  AUTO_SCHEMA.forEach(function (nom) {
    let sh = ss.getSheetByName(nom);
    if (!sh) {
      sh = ss.insertSheet(nom);
      sh.getRange(1, 1, sh.getMaxRows(), Math.max(SCHEMA[nom].length, sh.getMaxColumns())).setNumberFormat('@');
      sh.getRange(1, 1, 1, SCHEMA[nom].length).setValues([SCHEMA[nom]]).setFontWeight('bold');
      sh.setFrozenRows(1);
      return;
    }
    const head = sh.getLastColumn() ? entetes_(sh) : [];
    const manquantes = SCHEMA[nom].filter(function (c) { return head.indexOf(c) < 0; });
    if (!manquantes.length) return;
    const col = head.length + 1;
    if (sh.getMaxColumns() < col + manquantes.length - 1) sh.insertColumnsAfter(sh.getMaxColumns(), col + manquantes.length - 1 - sh.getMaxColumns());
    sh.getRange(1, col, sh.getMaxRows(), manquantes.length).setNumberFormat('@');
    sh.getRange(1, col, 1, manquantes.length).setValues([manquantes]).setFontWeight('bold');
  });
}

// ======================= Google Drive (API REST, scope drive.file) =======================
// DriveApp imposerait l'accès à tout le Drive : on passe par l'API, limitée aux fichiers créés par l'appli.

function driveFetch_(url, options) {
  options = options || {};
  options.headers = Object.assign({ Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, options.headers || {});
  options.muteHttpExceptions = true;
  const r = UrlFetchApp.fetch(url, options);
  const code = r.getResponseCode();
  if (code >= 300) throw new Error('Google Drive a refusé la demande (' + code + '). Vérifie les autorisations du script.');
  return r.getContentText() ? JSON.parse(r.getContentText()) : {};
}

function dossierDevis_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('DOSSIER_DEVIS_ID');
  if (id) {
    try {
      const f = driveFetch_('https://www.googleapis.com/drive/v3/files/' + id + '?fields=id,trashed');
      if (!f.trashed) return id;
    } catch (e) { /* dossier supprimé : on en recrée un */ }
  }
  const nouveau = driveFetch_('https://www.googleapis.com/drive/v3/files?fields=id', {
    method: 'post', contentType: 'application/json',
    payload: JSON.stringify({ name: DOSSIER_DEVIS, mimeType: 'application/vnd.google-apps.folder' })
  });
  props.setProperty('DOSSIER_DEVIS_ID', nouveau.id);
  return nouveau.id;
}

function televerser_(nom, octets, dossierId) {
  const borne = 'gestionnaire' + Date.now();
  const entete = '--' + borne + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' +
    JSON.stringify({ name: nom, mimeType: 'application/pdf', parents: [dossierId] }) +
    '\r\n--' + borne + '\r\nContent-Type: application/pdf\r\n\r\n';
  const corps = Utilities.newBlob(entete).getBytes().concat(octets, Utilities.newBlob('\r\n--' + borne + '--').getBytes());
  return driveFetch_('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink', {
    method: 'post', contentType: 'multipart/related; boundary=' + borne, payload: corps
  });
}

// Mise à la corbeille (récupérable 30 jours dans Drive) ; une erreur ne bloque pas la suppression du devis
function corbeille_(fichierId) {
  try {
    driveFetch_('https://www.googleapis.com/drive/v3/files/' + fichierId, {
      method: 'patch', contentType: 'application/json', payload: JSON.stringify({ trashed: true })
    });
  } catch (e) { /* fichier déjà supprimé ou inaccessible */ }
}

// À lancer une fois depuis l'éditeur (bouton Exécuter) si le déploiement n'a pas demandé les nouvelles autorisations.
// Crée le dossier « Gestionnaire – Devis » et affiche son adresse dans le journal d'exécution.
function autoriser() {
  const id = dossierDevis_();
  Logger.log('Dossier des devis prêt : https://drive.google.com/drive/folders/' + id);
}
