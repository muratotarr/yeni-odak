// ─────────────────────────────────────────────────────────────────────────────
// planner.js — Yeni Odak v7 · Akıllı Plan Motoru
// window.OdakPlanner olarak dışa açık API sağlar.
// ─────────────────────────────────────────────────────────────────────────────
(function (global) {
  'use strict';

  // ── 1. Dersler ───────────────────────────────────────────────────────────────

  const SUBJECTS = [
    { id: 'turkce',   label: 'Türkçe',       scope: 'TYT' },
    { id: 'tytmat',   label: 'TYT Mat',      scope: 'TYT' },
    { id: 'geo',      label: 'Geometri',     scope: 'TYT' },
    { id: 'tytfiz',   label: 'TYT Fizik',    scope: 'TYT' },
    { id: 'tytkimya', label: 'TYT Kimya',    scope: 'TYT' },
    { id: 'tytbio',   label: 'TYT Biyoloji', scope: 'TYT' },
    { id: 'aytmat',   label: 'AYT Mat',      scope: 'AYT' },
    { id: 'aytfiz',   label: 'AYT Fizik',    scope: 'AYT' },
    { id: 'aytkimya', label: 'AYT Kimya',    scope: 'AYT' },
    { id: 'aytbio',   label: 'AYT Biyoloji', scope: 'AYT' },
  ];

  // ── 2. Maksimum net tablosu ──────────────────────────────────────────────────

  const MAXNET = {
    turkce:   40,
    tytmat:   30,
    geo:      10,
    tytfiz:    7,
    tytkimya:  7,
    tytbio:    6,
    aytmat:   40,
    aytfiz:   14,
    aytkimya: 13,
    aytbio:   13,
  };

  // ── 3. Verim katsayıları ─────────────────────────────────────────────────────

  const YIELD = {
    geo:      1.00,
    tytkimya: 0.95,
    tytbio:   0.95,
    aytbio:   0.85,
    tytfiz:   0.80,
    aytkimya: 0.80,
    aytfiz:   0.75,
    tytmat:   0.70,
    aytmat:   0.60,
    turkce:   0.30,
  };

  // ── 4. Seviye → net oranı ────────────────────────────────────────────────────

  const LVL2FRAC = { 1: 0.08, 2: 0.28, 3: 0.48, 4: 0.68, 5: 0.85 };

  // ── 5. Yardımcı sabitler ─────────────────────────────────────────────────────

  const HARD = new Set(['aytmat', 'aytfiz', 'aytkimya']);

  const CAMP_OF = {
    aytfiz:   'Gün 3',
    aytkimya: 'Ders 11',
    aytmat:   'Gün 4',
    aytbio:   'Gün 1',
  };

  const DEFAULT_LEVELS = {
    turkce:   5,
    tytmat:   2,
    geo:      1,
    tytfiz:   3,
    tytkimya: 1,
    tytbio:   2,
    aytmat:   2,
    aytfiz:   1,
    aytkimya: 1,
    aytbio:   1,
  };

  const DEFAULT_CAMPPOS = { ...CAMP_OF };

  // ── 6. Faz sistemi ───────────────────────────────────────────────────────────

  const PHASE_DEFS = [
    { id: 0, start: '2026-12-08', end: '2027-01-31', tytW: 1.15, aytW: 0.85 },
    { id: 1, start: '2026-12-21', end: '2027-01-31', tytW: 1.15, aytW: 0.85 },
    { id: 2, start: '2027-02-01', end: '2027-03-15', tytW: 0.70, aytW: 1.30 },
    { id: 3, start: '2027-03-16', end: '2027-04-15', tytW: 0.50, aytW: 1.50 },
    { id: 4, start: '2027-04-16', end: '2027-06-18', tytW: 0.90, aytW: 1.10 },
  ];

  function currentPhase() {
    const now = new Date();
    let found = PHASE_DEFS[0];
    for (const p of PHASE_DEFS) {
      if (now >= new Date(p.start)) found = p;
    }
    return found;
  }

  function phaseWeights() {
    const p = currentPhase();
    return { tyt: p.tytW, ayt: p.aytW };
  }

  // ── 7. Profil ────────────────────────────────────────────────────────────────

  function defaultProfile() {
    return {
      done:          false,
      hours:         6,
      freeEvenings:  ['thu', 'fri', 'sat'],
      weekDays:      ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
      energyPeak:    'morning',
      warmup:        30,
      hardWhen:      'peak',
      videoRatio:    0.33,
      sessionLen:    50,
      interleave:    true,
      phone:         'moderate',
      procrast:      'moderate',
      consistency:   'moderate',
      priorityScope: 'balanced',
      tgoal:         90,
      agoal:         58,
      levels:        { ...DEFAULT_LEVELS },
      campPos:       { ...DEFAULT_CAMPPOS },
    };
  }

  function applyDiagnostic(profile, answers) {
    Object.assign(profile, answers);
    profile.done = true;
    return profile;
  }

  // ── 8. Kamp / video zinciri ──────────────────────────────────────────────────

  /**
   * Kamp pozisyonuna göre o pozisyondan önceki tüm videoları
   * state.campWatched[subjectId][position] = true olarak işaretler.
   */
  function seedCamps(state, profile) {
    const campPos = (profile && profile.campPos) ? profile.campPos : DEFAULT_CAMPPOS;
    if (!state.campWatched) state.campWatched = {};

    for (const [subId, posStr] of Object.entries(campPos)) {
      if (!state.campWatched[subId]) state.campWatched[subId] = {};
      const m = String(posStr).match(/\d+/);
      if (!m) continue;
      const pos = parseInt(m[0], 10);
      for (let i = 1; i < pos; i++) {
        state.campWatched[subId][i] = true;
      }
    }
    return state;
  }

  /**
   * Playlist sırasında ilk izlenmemiş videoyu döndürür.
   * Atlama yok; önceki izlenmeden sonrakine geçilmez.
   */
  function nextVideo(subjectId, playlist, watched) {
    if (!playlist || playlist.length === 0) return null;
    const w = watched || {};
    const sorted = [...playlist].sort(
      (a, b) => a.original_playlist_position - b.original_playlist_position
    );
    for (const v of sorted) {
      if (!w[v.original_playlist_position]) return v;
    }
    return null; // hepsi izlenmiş
  }

  // ── 9. Konu tamamlanma ───────────────────────────────────────────────────────

  /**
   * Bir dersteki konu tamamlanma oranı (0–1).
   * Her konu: video (1p) + soru≥30 (1p) + test (1p) → max 3 puan.
   * Üçü de bitmeden konu "bitti" sayılmaz.
   */
  function completion(subjectId, state) {
    const topics = (state.topics && state.topics[subjectId])
      ? Object.values(state.topics[subjectId])
      : [];
    if (topics.length === 0) return 0;
    const total = topics.reduce((sum, t) => {
      const v = t.video ? 1 : 0;
      const s = (t.questions || 0) >= 30 ? 1 : 0;
      const q = t.test ? 1 : 0;
      return sum + (v + s + q) / 3;
    }, 0);
    return total / topics.length;
  }

  // ── 10. Öncelik analizi ──────────────────────────────────────────────────────

  /**
   * Her ders için öncelik skoru:
   *   raw_s      = 0.40*gap_s + 0.32*incomplete_s + 0.28*yield_s
   *   priority_s = raw_s * scopeW * pref
   */
  function analyze(state, profile) {
    const weights = phaseWeights();
    const levels  = (profile && profile.levels) ? profile.levels : DEFAULT_LEVELS;
    const scope   = (profile && profile.priorityScope) || 'balanced';

    const results = SUBJECTS.map(sub => {
      const id    = sub.id;
      const level = levels[id] || 1;
      const frac  = LVL2FRAC[level] || 0.08;
      const maxN  = MAXNET[id] || 10;
      const curN  = frac * maxN;
      const tgtN  = maxN * 0.80;

      const gap_s        = Math.max(0, tgtN - curN) / maxN;
      const incomplete_s = 1 - completion(id, state);
      const yield_s      = YIELD[id] || 0.5;

      const raw_s  = 0.40 * gap_s + 0.32 * incomplete_s + 0.28 * yield_s;
      const scopeW = sub.scope === 'TYT' ? weights.tyt : weights.ayt;
      const pref   = (scope === 'tyt_focus' && sub.scope === 'TYT') ? 1.3
                   : (scope === 'ayt_focus' && sub.scope === 'AYT') ? 1.3
                   : 1.0;

      return {
        id,
        label:         sub.label,
        scope:         sub.scope,
        level,
        currentNet:    Math.round(curN * 10) / 10,
        maxNet:        maxN,
        gap_s,
        incomplete_s,
        yield_s,
        raw_s,
        scopeW,
        priority:      raw_s * scopeW * pref,
        priorityNorm:  0, // normalize sonrası doldurulur
      };
    });

    const sum = results.reduce((s, r) => s + r.priority, 0) || 1;
    results.forEach(r => { r.priorityNorm = r.priority / sum; });

    return results;
  }

  // ── 11. Fizibilite kontrolü ──────────────────────────────────────────────────

  function feasibility(profile, analysis) {
    const hours   = (profile && profile.hours) || 6;
    const days    = ((profile && profile.weekDays) || ['mon','tue','wed','thu','fri','sat','sun']).length;
    const freeEve = ((profile && profile.freeEvenings) || []).length;
    const avail   = hours * days - freeEve * hours * 0.3;
    const needed  = analysis.reduce((s, r) => s + r.priorityNorm * avail, 0);
    const ratio   = needed / (avail || 1);

    return {
      feasible:       ratio <= 1.1,
      ratio:          Math.round(ratio * 100) / 100,
      availableHours: Math.round(avail * 10) / 10,
      warning: ratio > 1.1
        ? `Haftalık ${Math.round(avail)} saat müsait, plan ${Math.round(needed)} saat gerektiriyor. Bazı bloklar kesilebilir.`
        : null,
    };
  }

  // ── 12. Haftalık plan üretici ────────────────────────────────────────────────

  const DAY_TR = {
    mon: 'Pazartesi', tue: 'Salı',  wed: 'Çarşamba',
    thu: 'Perşembe',  fri: 'Cuma',  sat: 'Cumartesi', sun: 'Pazar',
  };
  const WEEK_ORDER = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

  /**
   * Deterministik haftalık plan üretir.
   * Aynı profil → aynı plan (rastgelelik yok).
   *
   * @param {Object} state       — uygulama durumu (topics, campWatched, …)
   * @param {Object} profile     — tanıma testinden gelen profil
   * @param {Array}  doneTasks   — tamamlanmış görevler (korunur, üzerine yazılmaz)
   */
  function generateWeek(state, profile, doneTasks) {
    doneTasks = doneTasks || [];
    const p        = profile ? profile : defaultProfile();
    const hours    = p.hours || 6;
    const weekDays = p.weekDays || WEEK_ORDER;
    const freeEve  = new Set(p.freeEvenings || ['thu', 'fri', 'sat']);
    const videoRat = typeof p.videoRatio === 'number' ? p.videoRatio : 0.33;

    const analysis = analyze(state, p);
    const totalH   = hours * weekDays.length;

    // Derse haftalık saat ata
    const subHours = {};
    analysis.forEach(r => {
      subHours[r.id] = Math.max(0.5, Math.round(r.priorityNorm * totalH * 10) / 10);
    });

    const days = [];

    for (const dayKey of WEEK_ORDER) {
      if (!weekDays.includes(dayKey)) continue;

      const isFree = freeEve.has(dayKey);
      const dayH   = isFree
        ? Math.round(hours * 0.70 * 4) / 4
        : hours;

      const isExam = dayKey === 'thu' || dayKey === 'fri';
      const blocks = [];

      if (isExam) {
        blocks.push({
          type:     'exam',
          label:    dayKey === 'thu' ? 'AYT Kurum Denemesi' : 'TYT Kurum Denemesi',
          duration: 3,
          fixed:    true,
        });
        blocks.push({ type: 'analysis', label: 'Deneme Analizi', duration: 2 });
        const rem = dayH - 5;
        if (rem >= 0.5) {
          const sub = analysis.find(r => r.scope === (dayKey === 'thu' ? 'AYT' : 'TYT'));
          if (sub) blocks.push({
            type: 'study', subjectId: sub.id,
            label: sub.label + ' Eksik Konu', scope: sub.scope, duration: rem,
          });
        }
      } else {
        let rem = dayH;
        const sorted = [...analysis].sort((a, b) => b.priority - a.priority);

        for (const sub of sorted) {
          if (rem < 0.25) break;
          const perDay  = (subHours[sub.id] || 0) / (weekDays.length || 1);
          const want    = Math.min(perDay * 1.6, 2.5, rem);
          const blockH  = Math.round(want * 4) / 4;
          if (blockH < 0.25) continue;

          const videoH = Math.round(blockH * videoRat * 4) / 4;
          const soruH  = Math.round((blockH - videoH) * 4) / 4;

          if (videoH >= 0.25) blocks.push({
            type: 'video', subjectId: sub.id,
            label: sub.label + ' Video', scope: sub.scope, duration: videoH,
          });
          if (soruH >= 0.25) blocks.push({
            type: 'study', subjectId: sub.id,
            label: sub.label + ' Soru', scope: sub.scope, duration: soruH,
          });

          rem -= blockH;
        }

        if (rem >= 0.5) {
          blocks.push({ type: 'review', label: 'Hata Defteri + Paragraf', duration: Math.min(rem, 1) });
        }
      }

      // Tamamlanmış görevlerin durumunu koru
      const doneForDay = doneTasks.filter(t => t.dayKey === dayKey);
      blocks.forEach(b => {
        const done = doneForDay.find(t => t.subjectId === b.subjectId && t.type === b.type);
        if (done) b.done = true;
      });

      days.push({
        key:          dayKey,
        label:        DAY_TR[dayKey],
        isFreeEvening: isFree,
        hours:        dayH,
        blocks,
      });
    }

    return {
      days,
      analysis,
      feasibility:  feasibility(p, analysis),
      subjectHours: subHours,
      phase:        currentPhase().id,
      generatedAt:  new Date().toISOString(),
    };
  }

  // ── Dışa açık API ────────────────────────────────────────────────────────────

  global.OdakPlanner = {
    SUBJECTS, MAXNET, YIELD, LVL2FRAC, HARD, CAMP_OF,
    DEFAULT_LEVELS, DEFAULT_CAMPPOS,
    currentPhase, phaseWeights,
    defaultProfile, applyDiagnostic,
    seedCamps, nextVideo,
    completion, analyze, feasibility,
    generateWeek,
  };

}(typeof window !== 'undefined' ? window : global));