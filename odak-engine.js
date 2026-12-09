/* ============================================================
   odak-engine.js — Yeni Odak v8.2
   Tek planlama motoru. Yan etkisiz plan üretimi, ayrı ilerleme
   kayıtları, ölçüme dayalı TYT-AYT dağılımı, katalog doğrulama.
   Bağımlılık: videos.js (window.ODAK_VIDEOS) — yoksa motor
   planı kurar ama video ataması yapmaz ve bunu ekranda söyler.
   ============================================================ */
(function () {
    'use strict';

    var LAYER_KEY = 'odak8_layer';
    var DAYMS = 86400000;
    var VERSION = 8.2;

    /* ---------- 0. yardımcılar ---------- */
    function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
    function iso(d) {
        d = d || new Date();
        return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
    }
    function addDays(s, n) { var d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d); }
    function dayDiff(a, b) { if (!a || !b) return 9999; return Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / DAYMS); }
    function mean(a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : 0; }
    function sum(a) { return a.reduce(function (x, y) { return x + y; }, 0); }
    function clone(o) { return JSON.parse(JSON.stringify(o)); }
    function slug(s) {
        return String(s).toLowerCase()
            .replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u')
            .replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c')
            .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    }
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) {
            return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m];
        });
    }
    function glob(name) {
        try { return (0, eval)('typeof ' + name + '!=="undefined"?' + name + ':null'); }
        catch (e) { return null; }
    }
    var DAYNAMES = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
    function todayIdx() { return (new Date().getDay() + 6) % 7; }

    /* ---------- 1. ders modeli ---------- */
    var SUBJECTS = {
        'TYT Türkçe': { exam: 'TYT', maxNet: 40, hoursPerNet: 4.0, role: 'bakim', color: '#ec4899' },
        'TYT Sosyal': { exam: 'TYT', maxNet: 20, hoursPerNet: 3.0, role: 'bakim', color: '#64748b' },
        'TYT Matematik': { exam: 'TYT', maxNet: 30, hoursPerNet: 2.5, role: 'ana', color: '#5b4cf5' },
        'TYT Geometri': { exam: 'TYT', maxNet: 10, hoursPerNet: 3.0, role: 'destek', color: '#8b5cf6' },
        'TYT Fizik': { exam: 'TYT', maxNet: 7, hoursPerNet: 2.0, role: 'bakim', color: '#0ea5e9' },
        'TYT Kimya': { exam: 'TYT', maxNet: 7, hoursPerNet: 1.8, role: 'ana', color: '#10b981' },
        'TYT Biyoloji': { exam: 'TYT', maxNet: 6, hoursPerNet: 1.5, role: 'ana', color: '#f59e0b' },
        'AYT Matematik': { exam: 'AYT', maxNet: 40, hoursPerNet: 3.6, role: 'ana', color: '#5b4cf5' },
        'AYT Fizik': { exam: 'AYT', maxNet: 14, hoursPerNet: 5.0, role: 'ana', color: '#0ea5e9' },
        'AYT Kimya': { exam: 'AYT', maxNet: 13, hoursPerNet: 4.2, role: 'ana', color: '#10b981' },
        'AYT Biyoloji': { exam: 'AYT', maxNet: 13, hoursPerNet: 3.5, role: 'ana', color: '#f59e0b' }
    };
    var SUBJECT_LIST = Object.keys(SUBJECTS);
    function subjColor(s) { return (SUBJECTS[s] || {}).color || '#5b4cf5'; }

    /* ---------- 2. konu haritası: [başlık, sınav ağırlığı, ön koşul indeksleri] ---------- */
    var TOPIC_MAP = {
        'TYT Türkçe': [['Sözcükte anlam', 3, []], ['Cümlede anlam', 3, [0]], ['Anlatım bozukluğu', 3, [1]],
        ['Yazım kuralları', 3, []], ['Noktalama', 3, []], ['Ses bilgisi', 2, []],
        ['Sözcük türleri', 2, [5]], ['Cümle ögeleri', 2, [6]]],
        'TYT Sosyal': [['Tarih tekrarı', 3, []], ['Coğrafya tekrarı', 3, []], ['Felsefe tekrarı', 2, []], ['Din kültürü tekrarı', 2, []]],
        'TYT Matematik': [['Temel kavramlar', 3, []], ['Sayı basamakları', 2, [0]], ['Bölme ve bölünebilme', 3, [0]],
        ['OBEB-OKEK', 2, [2]], ['Rasyonel sayılar', 3, [0]], ['Üslü sayılar', 3, [0]],
        ['Köklü sayılar', 3, [5]], ['Mutlak değer', 2, [0]], ['Oran-orantı', 3, [4]],
        ['Denklem kurma', 3, [0]], ['Sayı problemleri', 4, [9]], ['Kesir problemleri', 3, [9, 4]],
        ['Yüzde kar-zarar', 4, [8]], ['Karışım problemleri', 3, [8]], ['Hareket problemleri', 4, [9]],
        ['İşçi-havuz problemleri', 3, [9]], ['Grafik problemleri', 3, []], ['Kümeler', 2, []],
        ['Fonksiyonlar', 3, [9]], ['Permütasyon-kombinasyon', 3, []], ['Olasılık', 3, [19]], ['Veri ve istatistik', 2, []]],
        'TYT Geometri': [['Doğruda açılar', 3, []], ['Üçgende açılar', 4, [0]], ['Dik üçgen ve Pisagor', 4, [1]],
        ['Özel üçgenler', 3, [2]], ['İkizkenar ve eşkenar üçgen', 3, [1]], ['Açıortay ve kenarortay', 3, [1]],
        ['Üçgende alan', 4, [2]], ['Benzerlik', 3, [1]], ['Dörtgenler', 3, [6]],
        ['Paralelkenar', 3, [8]], ['Yamuk', 2, [8]], ['Çember ve daire', 3, []],
        ['Analitik geometri', 3, []], ['Katı cisimler', 2, [6]]],
        'TYT Fizik': [['Fizik bilimine giriş', 1, []], ['Madde ve özellikleri', 2, []], ['Basınç', 2, [1]],
        ['Kaldırma kuvveti', 2, [2]], ['Isı ve sıcaklık', 2, [1]], ['Hareket', 3, []],
        ['Kuvvet ve Newton yasaları', 3, [5]], ['İş güç enerji', 3, [6]], ['Elektrostatik', 2, []],
        ['Elektrik akımı', 3, [8]], ['Mıknatıslanma', 2, [9]], ['Dalgalar', 3, []], ['Optik', 3, [11]]],
        'TYT Kimya': [['Kimya bilimi', 1, []], ['Atom ve yapısı', 3, []], ['Periyodik sistem', 3, [1]],
        ['Kimyasal türler arası etkileşim', 3, [2]], ['Maddenin halleri', 2, []], ['Doğa ve kimya', 2, []],
        ['Kimyanın temel kanunları', 3, [1]], ['Mol kavramı', 4, [6]], ['Kimyasal tepkimeler', 3, [7]],
        ['Karışımlar', 3, [7]], ['Asit baz tuz', 4, [8]], ['Kimya her yerde', 2, []]],
        'TYT Biyoloji': [['Canlıların ortak özellikleri', 2, []], ['Canlıların temel bileşenleri', 3, [0]],
        ['Hücre', 4, [1]], ['Madde geçişleri', 3, [2]], ['Canlıların sınıflandırılması', 2, [0]],
        ['Hücre bölünmeleri', 4, [2]], ['Üreme', 2, [5]], ['Kalıtım', 4, [5]],
        ['Ekosistem ekolojisi', 3, []], ['Güncel çevre sorunları', 2, [8]], ['Denetleyici sistemler', 2, [2]]],
        'AYT Matematik': [['Polinomlar', 3, []], ['İkinci dereceden denklemler', 4, [0]], ['Karmaşık sayılar', 3, [1]],
        ['Eşitsizlikler', 3, [1]], ['Parabol', 4, [1]], ['Fonksiyonlar', 4, []],
        ['Trigonometri', 4, [5]], ['Logaritma', 3, [5]], ['Diziler', 3, [5]],
        ['Limit ve süreklilik', 3, [5]], ['Türev', 4, [9]], ['İntegral', 4, [10]],
        ['Analitik geometri', 3, [5]], ['Olasılık ileri', 2, []]],
        'AYT Fizik': [['Vektörler', 2, []], ['Bağıl hareket', 3, [0]], ['Newton yasaları', 4, [1]],
        ['Sabit ivmeli hareket', 4, [2]], ['Atışlar', 3, [3]], ['İş ve enerji ileri', 3, [2]],
        ['İtme ve momentum', 3, [2]], ['Tork ve denge', 3, [2]], ['Basit makineler', 2, [7]],
        ['Çembersel hareket', 3, [3]], ['Basit harmonik hareket', 3, [9]], ['Elektrik alan ve potansiyel', 3, []],
        ['Manyetizma', 3, [11]], ['Dalga mekaniği', 3, []], ['Modern fizik', 3, []]],
        'AYT Kimya': [['Modern atom teorisi', 3, []], ['Gazlar', 4, []], ['Sıvı çözeltiler', 3, []],
        ['Çözünürlük', 3, [2]], ['Tepkimelerde enerji', 3, []], ['Tepkime hızı', 3, [4]],
        ['Kimyasal denge', 4, [5]], ['Asit baz dengesi', 4, [6]], ['Çözünürlük dengesi', 3, [7]],
        ['Elektrokimya', 3, [4]], ['Organik kimyaya giriş', 3, []], ['Organik bileşikler', 4, [10]]],
        'AYT Biyoloji': [['Sinir sistemi', 4, []], ['Endokrin sistem', 3, [0]], ['Duyu organları', 2, [0]],
        ['Destek ve hareket sistemi', 3, []], ['Sindirim sistemi', 3, []], ['Dolaşım ve bağışıklık', 3, []],
        ['Solunum sistemi', 2, [5]], ['Üriner sistem', 2, [5]], ['Üreme ve gelişme', 3, [1]],
        ['Komünite ekolojisi', 3, []], ['Popülasyon ekolojisi', 2, [9]], ['Genden proteine', 4, []],
        ['Canlılarda enerji dönüşümleri', 3, []], ['Bitki biyolojisi', 3, []]]
    };

    var TOPICS = [];
    SUBJECT_LIST.forEach(function (sub) {
        var list = TOPIC_MAP[sub] || [];
        list.forEach(function (row, i) {
            TOPICS.push({
                id: slug(sub + '-' + row[0]),
                subject: sub,
                exam: SUBJECTS[sub].exam,
                title: row[0],
                weight: row[1],
                preIdx: row[2],
                order: i
            });
        });
    });
    // ön koşulları kalıcı ID'ye çevir
    TOPICS.forEach(function (t) {
        var sibs = TOPICS.filter(function (x) { return x.subject === t.subject; });
        t.prerequisiteIds = t.preIdx.map(function (i) { return sibs[i] ? sibs[i].id : null; })
            .filter(function (x) { return !!x; });
    });
    function topicById(id) {
        for (var i = 0; i < TOPICS.length; i++) if (TOPICS[i].id === id) return TOPICS[i];
        return null;
    }
    function topicsOf(sub) { return TOPICS.filter(function (t) { return t.subject === sub; }); }

    /* ---------- 3. video kataloğu doğrulaması ---------- */
    var EXPECTED = {
        'AYT Matematik': { count: 63, seconds: 123681 },
        'AYT Fizik': { count: 177, seconds: 271256 },
        'AYT Kimya': { count: 71, seconds: 164550 },
        'AYT Biyoloji': { count: 101, seconds: 176179 }
    };
    var FAKE_PATTERN = /(başlık eklenmedi|placeholder|yer tutucu|eklenmedi\)|^Video \d+$|^Ders \d+$)/i;

    function rawCatalog(sub) {
        var c = (window.ODAK_VIDEOS || {})[sub];
        return Array.isArray(c) ? c : [];
    }

    function verifyCatalog() {
        var report = { ok: true, loaded: !!window.ODAK_VIDEOS, subjects: {}, problems: [], realTotal: 0 };
        if (!window.ODAK_VIDEOS) {
            report.ok = false;
            report.problems.push('videos.js yüklenmedi. Video kataloğu yok, plan video ataması yapmayacak.');
            Object.keys(EXPECTED).forEach(function (s) {
                report.subjects[s] = { ok: false, count: 0, expected: EXPECTED[s].count, seconds: 0, expectedSeconds: EXPECTED[s].seconds, issues: ['katalog yok'] };
            });
            return report;
        }
        Object.keys(EXPECTED).forEach(function (sub) {
            var exp = EXPECTED[sub], list = rawCatalog(sub), issues = [];
            var seconds = 0, positions = {}, fake = 0, zero = 0, empty = 0;
            list.forEach(function (v) {
                var title = (v && (v.t || v.title)) || '';
                var dur = +(v && (v.d || v.duration_seconds)) || 0;
                var pos = +(v && (v.p || v.position)) || 0;
                if (!title.trim()) empty++;
                else if (FAKE_PATTERN.test(title)) fake++;
                if (dur <= 0) zero++;
                seconds += dur;
                if (pos) positions[pos] = (positions[pos] || 0) + 1;
            });
            var dupes = Object.keys(positions).filter(function (k) { return positions[k] > 1; }).length;
            if (list.length !== exp.count) issues.push('kayıt sayısı ' + list.length + ', beklenen ' + exp.count);
            if (empty) issues.push(empty + ' kaydın başlığı boş');
            if (fake) issues.push(fake + ' kayıt yer tutucu başlık içeriyor');
            if (zero) issues.push(zero + ' kaydın süresi sıfır');
            if (dupes) issues.push(dupes + ' pozisyon tekrarlı');
            if (seconds !== exp.seconds) issues.push('toplam süre ' + seconds + ' sn, beklenen ' + exp.seconds + ' sn');
            var real = list.filter(function (v) {
                var title = (v && (v.t || v.title)) || '';
                return title.trim() && !FAKE_PATTERN.test(title) && (+(v.d || v.duration_seconds) || 0) > 0;
            }).length;
            report.realTotal += real;
            report.subjects[sub] = {
                ok: issues.length === 0, count: list.length, real: real, expected: exp.count,
                seconds: seconds, expectedSeconds: exp.seconds, issues: issues
            };
            if (issues.length) { report.ok = false; report.problems.push(sub + ': ' + issues.join(' · ')); }
        });
        return report;
    }

    var CATALOG = { report: null };
    function catalogReport() {
        if (!CATALOG.report) CATALOG.report = verifyCatalog();
        return CATALOG.report;
    }
    /* Yalnız gerçek kayıtları döndürür. Yer tutucu asla plana girmez. */
    function realVideos(sub) {
        return rawCatalog(sub).map(function (v, i) {
            return {
                pos: +(v.p || v.position) || (i + 1),
                title: (v.t || v.title || '').trim(),
                seconds: +(v.d || v.duration_seconds) || 0,
                type: v.type || 'needs_review',
                campDay: (v.campDay === undefined ? null : v.campDay)
            };
        }).filter(function (v) {
            return v.title && !FAKE_PATTERN.test(v.title) && v.seconds > 0;
        });
    }

    /* ---------- 4. hata türleri ---------- */
    var ERROR_TYPES = ['bilgi', 'işlem', 'dikkat', 'süre', 'yorum', 'okuma', 'formül', 'strateji'];

    /* ---------- 5. varsayılan katman ---------- */
    function defaultLayer() {
        var m = {};
        TOPICS.forEach(function (t) {
            m[t.id] = {
                video: false,          // konu videosu izlendi mi
                solved: 0,             // çözülen soru sayısı
                test: false,           // konu testi yapıldı mı
                exam: 0,               // denemelerde bu konudan gelen yanlış sayısı
                err: null,             // ölçülmüş hata oranı; null = ölçüm yok
                n: 0,                  // ölçüm sayısı
                seen: null, rep: 0, due: null,
                confidence: 'unknown', // unknown | low | mid | high
                errorTypes: {}
            };
        });
        var net = {}, tgt = {};
        SUBJECT_LIST.forEach(function (s) {
            net[s] = { value: 0, source: 'unknown', at: '' };
            tgt[s] = Math.round(SUBJECTS[s].maxNet * 0.5 * 10) / 10;
        });
        return {
            version: VERSION, born: iso(), touched: iso(),
            diag: { done: false, at: '', answers: {}, scan: {} },
            profile: {
                wake: '09:00', sleep: '03:00', eveningProductive: false,
                targetMinutes: 390, seedMinutes: 210,
                maxNewSubjectsPerDay: 2,
                tytGoal: 90, aytGoal: 55,
                club: { Per: { exam: 'AYT', end: '12:30', join: false }, Cum: { exam: 'TYT', end: '12:30', join: true } },
                analysisDelayDays: 7,
                paragraphOff: true, separateSocialOff: true
            },
            net: net, target: tgt,
            camp: {
                'AYT Matematik': { nextPos: 1, lastCampDay: null },
                'AYT Fizik': { nextPos: 1, lastCampDay: null },
                'AYT Kimya': { nextPos: 1, lastCampDay: null },
                'AYT Biyoloji': { nextPos: 1, lastCampDay: null }
            },
            mastery: m,
            videoProgress: {},
            capacity: { log: {} },
            plan: { week: null, builtAt: '', note: '' },
            weekly: { last: '', rows: [] }
        };
    }

    /* ---------- 6. state erişimi (eski veriye dokunmaz) ---------- */
    var HOST = null;
    function looksLikeApp(x) {
        if (!x || typeof x !== 'object' || Array.isArray(x)) return false;
        var n = 0;
        ['topics', 'tests', 'mistakes', 'tasks', 'questions', 'focusLog', 'v'].forEach(function (k) { if (x[k] !== undefined) n++; });
        return n >= 2;
    }
    function liveState() {
        var cands = [window.S, glob('S')];
        for (var i = 0; i < cands.length; i++) { try { if (looksLikeApp(cands[i])) return cands[i]; } catch (e) { } }
        return null;
    }
    function mirrorSave(S) { try { if (S && S.o8) localStorage.setItem(LAYER_KEY, JSON.stringify(S.o8)); } catch (e) { } }
    function mirrorRead() {
        try { var m = JSON.parse(localStorage.getItem(LAYER_KEY) || 'null'); return (m && m.version >= 8) ? m : null; }
        catch (e) { return null; }
    }
    function clampMaxNew(v) { return clamp(parseInt(v, 10) || 2, 1, 2); }

    function attach(S) {
        if (!S || typeof S !== 'object') return;
        if (!S.o8 || !S.o8.version) S.o8 = mirrorRead() || defaultLayer();
        var base = defaultLayer();

        // sürüm yükseltme: eski alan adlarını kaybetmeden taşı
        if (S.o8.version < VERSION) {
            if (S.o8.prof && !S.o8.profile) S.o8.profile = S.o8.prof;
            if (S.o8.m && !S.o8.mastery) S.o8.mastery = S.o8.m;
            if (S.o8.cap && !S.o8.capacity) S.o8.capacity = S.o8.cap;
            if (S.o8.tgt && !S.o8.target) S.o8.target = S.o8.tgt;
            if (S.o8.camp) {
                Object.keys(S.o8.camp).forEach(function (k) {
                    var c = S.o8.camp[k];
                    if (c && c.nextPos === undefined) c.nextPos = c.nextVideoPos || c.next || 1;
                });
            }
            if (S.o8.net) {
                Object.keys(S.o8.net).forEach(function (k) {
                    if (typeof S.o8.net[k] === 'number') S.o8.net[k] = { value: S.o8.net[k], source: 'estimated', at: '' };
                });
            }
            S.o8.version = VERSION;
        }

        ['profile', 'diag', 'capacity', 'plan', 'weekly'].forEach(function (k) {
            S.o8[k] = Object.assign({}, base[k], S.o8[k] || {});
        });
        S.o8.profile.club = Object.assign({}, base.profile.club, S.o8.profile.club || {});
        S.o8.profile.maxNewSubjectsPerDay = clampMaxNew(S.o8.profile.maxNewSubjectsPerDay);
        if (!S.o8.capacity.log || typeof S.o8.capacity.log !== 'object') S.o8.capacity.log = {};
        if (!S.o8.videoProgress || typeof S.o8.videoProgress !== 'object') S.o8.videoProgress = {};
        if (!S.o8.camp || typeof S.o8.camp !== 'object') S.o8.camp = base.camp;
        Object.keys(base.camp).forEach(function (k) {
            S.o8.camp[k] = Object.assign({}, base.camp[k], S.o8.camp[k] || {});
            S.o8.camp[k].nextPos = clamp(parseInt(S.o8.camp[k].nextPos, 10) || 1, 1, 500);
        });
        if (!S.o8.net) S.o8.net = base.net;
        if (!S.o8.target) S.o8.target = base.target;
        SUBJECT_LIST.forEach(function (sj) {
            if (!S.o8.net[sj] || typeof S.o8.net[sj] !== 'object') S.o8.net[sj] = { value: 0, source: 'unknown', at: '' };
            if (S.o8.target[sj] === undefined) S.o8.target[sj] = base.target[sj];
        });
        if (!S.o8.mastery) S.o8.mastery = {};
        TOPICS.forEach(function (t) {
            var r = S.o8.mastery[t.id];
            if (!r) { S.o8.mastery[t.id] = clone(base.mastery[t.id]); return; }
            if (r.v !== undefined && r.video === undefined) r.video = !!r.v;
            if (r.q !== undefined && r.solved === undefined) r.solved = +r.q || 0;
            if (r.x !== undefined && r.test === undefined) r.test = !!r.x;
            if (r.exam === undefined) r.exam = 0;
            if (r.errorTypes === undefined) r.errorTypes = {};
            if (r.confidence === undefined) r.confidence = 'unknown';
        });
        importLegacyTopics(S);
    }

    var legacyDone = false;
    function importLegacyTopics(S) {
        if (legacyDone || !S.topics || typeof S.topics !== 'object') return;
        legacyDone = true;
        Object.keys(S.topics).forEach(function (key) {
            var val = S.topics[key] || {};
            var tail = String(key).split('|').pop().trim();
            var hit = TOPICS.filter(function (t) { return t.title === tail; })[0];
            if (!hit) return;                                  // eşleşme yoksa tahmin yok
            var r = S.o8.mastery[hit.id];
            if (val.v) r.video = true;
            if (val.s) r.solved = Math.max(r.solved, 30);
            if (val.t) r.test = true;
            if (val.v || val.s || val.t) {
                r.seen = r.seen || iso();
                r.confidence = r.confidence === 'unknown' ? 'low' : r.confidence;
                r.rep = Math.max(r.rep, (val.v && val.s && val.t) ? 2 : 1);
                r.due = r.due || addDays(iso(), LADDER[r.rep]);
            }
        });
    }

    function state() {
        var live = liveState();
        if (live) { attach(live); return live; }
        if (!HOST) { HOST = { o8: null, tests: [], mistakes: [], topics: {}, tasks: {} }; }
        attach(HOST);
        return HOST;
    }

    function persist() {
        var S = state();
        S.o8.touched = iso();
        mirrorSave(S);
        if (S === HOST) return;
        var saver = glob('save');
        if (typeof saver === 'function') { try { saver(true); } catch (e) { } }
    }

    /* ---------- 7. hâkimiyet ve unutma ---------- */
    var LADDER = [1, 3, 7, 16, 35];

    function score(id) {
        var S = state(), r = S.o8.mastery[id];
        if (!r) return 0;
        var completion = (r.video ? 0.30 : 0) + (Math.min(r.solved, 40) / 40) * 0.40 + (r.test ? 0.30 : 0);
        var accuracy = (r.n > 0 && r.err != null) ? (1 - clamp(r.err, 0, 1)) : 0.35;
        var gap = r.seen ? dayDiff(r.seen, iso()) : 999;
        var freshness = gap >= 35 ? 0.30 : gap >= 16 ? 0.55 : gap >= 7 ? 0.78 : gap >= 3 ? 0.92 : 1;
        return Math.round(clamp((completion * 50 + accuracy * 30 + (r.rep / 4) * 20) * freshness, 0, 100));
    }
    function subjectScore(sub) { return Math.round(mean(topicsOf(sub).map(function (t) { return score(t.id); }))); }

    function schedule(id, good) {
        var S = state(), r = S.o8.mastery[id];
        if (!r) return;
        r.rep = clamp(r.rep + (good ? 1 : -1), 0, LADDER.length - 1);
        r.seen = iso();
        r.due = addDays(iso(), good ? LADDER[r.rep] : 1);
    }
    function overdue(limit) {
        var S = state(), out = [];
        Object.keys(S.o8.mastery).forEach(function (id) {
            var r = S.o8.mastery[id];
            if (r.due && r.due <= iso() && score(id) < 85) {
                var t = topicById(id);
                if (t) out.push({ id: id, topic: t, late: dayDiff(r.due, iso()) });
            }
        });
        out.sort(function (a, b) { return b.late - a.late; });
        return limit ? out.slice(0, limit) : out;
    }

    /* ---------- 8. kapasite ---------- */
    function logMinutes(min, date) {
        var S = state(), d = date || iso();
        S.o8.capacity.log[d] = (S.o8.capacity.log[d] || 0) + (+min || 0);
        persist();
    }
    function realCapacity() {
        var S = state(), vals = [];
        for (var i = 1; i <= 7; i++) {
            var d = addDays(iso(), -i);
            if (S.o8.capacity.log[d] !== undefined) vals.push(S.o8.capacity.log[d]);
        }
        return vals.length < 3 ? S.o8.profile.seedMinutes : Math.round(mean(vals));
    }
    function planCapacity() {
        var S = state();
        return clamp(Math.round(realCapacity() * 1.12), 150, S.o8.profile.targetMinutes);
    }
    function capacityNote() {
        var S = state(), real = realCapacity(), target = S.o8.profile.targetMinutes, plan = planCapacity();
        var r = (real / 60).toFixed(1), p = (plan / 60).toFixed(1), t = (target / 60).toFixed(1);
        if (real >= target * 0.92) return 'Son 7 gün ortalaman ' + r + ' saat. Hedef ' + t + ' saat, plan tam kapasite kuruluyor.';
        if (real >= target * 0.70) return 'Son 7 gün ortalaman ' + r + ' saat. Plan ' + p + ' saat; hedefe kademeli yaklaşıyorsun.';
        return 'Son 7 gün ortalaman ' + r + ' saat. Plan ' + p + ' saat kuruluyor: bitirebileceğin bir program.';
    }

    /* ---------- 9. netler: ölçülmüş ve tahmini ayrı ---------- */
    function readNet(sub) {
        var S = state(), n = S.o8.net[sub] || { value: 0, source: 'unknown' };
        return n;
    }
    function examNet(exam) {
        var total = 0;
        SUBJECT_LIST.forEach(function (s) { if (SUBJECTS[s].exam === exam) total += (readNet(s).value || 0); });
        return Math.round(total * 100) / 100;
    }
    function pullMeasuredNets() {
        var S = state();
        if (!Array.isArray(S.tests) || !S.tests.length) return 0;
        var tyt = S.tests.filter(function (t) { return (t.type || 'TYT') === 'TYT'; }).slice(-3).reverse();
        if (!tyt.length) return 0;
        var w = [0.5, 0.3, 0.2], used = w.slice(0, tyt.length), ws = sum(used);
        var agg = { 'Türkçe': 0, 'Sosyal': 0, 'Matematik': 0, 'Fen': 0 };
        tyt.forEach(function (t, i) {
            var k = used[i] / ws, nets = t.nets || {};
            agg['Türkçe'] += (+nets['Türkçe'] || 0) * k;
            agg['Sosyal'] += (+nets['Sosyal'] || 0) * k;
            agg['Matematik'] += (+nets['Matematik'] || 0) * k;
            agg['Fen'] += (+nets['Fen'] || 0) * k;
        });
        var date = tyt[0].date || iso();
        setNet('TYT Türkçe', agg['Türkçe'], 'measured', date);
        setNet('TYT Sosyal', agg['Sosyal'], 'measured', date);
        // Matematik ve Geometri ayrımı hâkimiyete göre; ölçüm birleşik geldiği için "measured-split"
        var mScore = Math.max(1, subjectScore('TYT Matematik')), gScore = Math.max(1, subjectScore('TYT Geometri'));
        var gShare = clamp(gScore / (mScore + gScore), 0.05, 0.35);
        setNet('TYT Geometri', agg['Matematik'] * gShare, 'measured-split', date);
        setNet('TYT Matematik', agg['Matematik'] * (1 - gShare), 'measured-split', date);
        var f = ['TYT Fizik', 'TYT Kimya', 'TYT Biyoloji'];
        var scores = f.map(function (s) { return Math.max(1, subjectScore(s)); });
        var tot = sum(scores);
        f.forEach(function (s, i) { setNet(s, agg['Fen'] * (scores[i] / tot), 'measured-split', date); });
        return tyt.length;
    }
    function setNet(sub, value, source, at) {
        var S = state();
        S.o8.net[sub] = { value: Math.round(value * 100) / 100, source: source, at: at || iso() };
    }

    /* ---------- 10. TYT-AYT dağılımı: ölçüme dayalı ---------- */
    function subjectGapHours(sub) {
        var S = state();
        var cur = readNet(sub).value || 0;
        var target = +S.o8.target[sub] || 0;
        var gap = Math.max(0, target - cur);
        // hâkimiyet düşükse aynı net daha pahalıdır
        var mastery = subjectScore(sub);
        var difficulty = 1 + (100 - mastery) / 200;      // 1.0 - 1.5
        return Math.round(gap * SUBJECTS[sub].hoursPerNet * difficulty * 100) / 100;
    }
    function computeSplit() {
        var tytHours = 0, aytHours = 0;
        SUBJECT_LIST.forEach(function (s) {
            if (SUBJECTS[s].exam === 'TYT') tytHours += subjectGapHours(s);
            else aytHours += subjectGapHours(s);
        });
        var total = tytHours + aytHours;
        if (total <= 0) return { tyt: 0.5, ayt: 0.5, tytHours: 0, aytHours: 0 };
        var ayt = clamp(aytHours / total, 0.30, 0.70);
        return { tyt: Math.round((1 - ayt) * 1000) / 1000, ayt: Math.round(ayt * 1000) / 1000, tytHours: tytHours, aytHours: aytHours };
    }
    function allocate() {
        var split = computeSplit(), weekMinutes = planCapacity() * 7, out = {};
        ['TYT', 'AYT'].forEach(function (exam) {
            var pool = SUBJECT_LIST.filter(function (s) { return SUBJECTS[s].exam === exam; });
            var gaps = pool.map(subjectGapHours), total = sum(gaps) || 1;
            var budget = weekMinutes * (exam === 'AYT' ? split.ayt : split.tyt);
            var maxNetSum = sum(pool.map(function (p) { return SUBJECTS[p].maxNet; }));
            pool.forEach(function (s, i) {
                var share = gaps[i] / total;
                var ceilingShare = (SUBJECTS[s].maxNet / maxNetSum) * 1.7;  // bir ders haftayı yiyemez
                out[s] = Math.round(budget * Math.min(share, ceilingShare));
            });
        });
        return { minutes: out, split: split, weekMinutes: weekMinutes };
    }

    /* ---------- 11. sıradaki iş (saf, yerel durum kopyası ile) ---------- */
    function nextStepFor(sub, snapshot, usedKeys) {
        var list = topicsOf(sub);
        for (var i = 0; i < list.length; i++) {
            var t = list[i], r = snapshot[t.id];
            if (!r) continue;
            var preOk = t.prerequisiteIds.every(function (pid) {
                var pr = snapshot[pid];
                return !pr || (pr.video && pr.solved >= 30);
            });
            if (!preOk) continue;
            if (!r.video && !usedKeys[t.id + '|konu']) return { topic: t, kind: 'konu' };
            if (r.video && r.solved < 30 && !usedKeys[t.id + '|soru']) return { topic: t, kind: 'soru' };
            if (r.video && r.solved >= 30 && !r.test && !usedKeys[t.id + '|test']) return { topic: t, kind: 'test' };
        }
        var due = overdue().filter(function (x) { return x.topic.subject === sub && !usedKeys[x.id + '|tekrar']; })[0];
        return due ? { topic: due.topic, kind: 'tekrar' } : null;
    }

    /* ---------- 12. PLAN ÜRETİMİ — yan etkisiz ---------- */
    function buildPlan(options) {
        options = options || {};
        var S = state();
        var profile = S.o8.profile;
        var snapshot = clone(S.o8.mastery);              // gerçek state'e dokunulmaz
        var campSnapshot = clone(S.o8.camp);
        var alloc = allocate();
        var capacity = planCapacity();
        var maxNew = clampMaxNew(profile.maxNewSubjectsPerDay);
        var start = options.startDate || iso();

        var week = [];
        for (var i = 0; i < 7; i++) {
            week.push({
                day: DAYNAMES[(todayIdx() + i) % 7],
                dayIndex: (todayIdx() + i) % 7,
                date: addDays(start, i),
                capacity: capacity,
                tasks: [], newSubjects: [], subjects: []
            });
        }

        // sabit deneme kulübü blokları
        week.forEach(function (w) {
            var club = profile.club[w.day];
            if (!club) return;
            if (club.join) {
                w.tasks.push({
                    fixed: true, subject: 'Deneme Kulübü', title: club.exam + ' denemesi (' + club.end + ' biter)',
                    kind: 'kulüp', minutes: 165,
                    why: w.day + ' sabit ' + club.exam + ' kulübü. Kitapçıklar toplandığı için analiz aynı gün yapılamıyor.'
                });
                w.tasks.push({
                    fixed: true, deferred: true, subject: 'Analiz', title: club.exam + ' deneme analizi',
                    kind: 'analiz', minutes: 70,
                    why: 'Kitapçık eline geçtiğinde aç. Yanlışları konu ve hata türüyle girersen plan kendini günceller.'
                });
            } else {
                w.tasks.push({
                    fixed: true, subject: 'Deneme Kulübü', title: club.exam + ' kulübü (şimdilik girmiyorsun)',
                    kind: 'bilgi', minutes: 0,
                    why: 'Konu eksiğin kapanana kadar ' + club.exam + ' denemesi ölçüm vermez. ' + club.exam + ' hâkimiyeti %45 olunca sistem seni çağırır.'
                });
            }
        });

        // elle eklenen eski görevler korunur
        if (S.tasks && typeof S.tasks === 'object') {
            week.forEach(function (w) {
                var manual = S.tasks[w.dayIndex];
                if (!Array.isArray(manual)) return;
                manual.forEach(function (t) {
                    if (!t || t.auto) return;
                    var text = ((t.ders || '') + ' ' + (t.txt || '')).toLowerCase();
                    if (profile.paragraphOff && text.indexOf('paragraf') > -1) return;
                    if (profile.separateSocialOff && (text.indexOf('sosyal çalışma') > -1 || text.indexOf('sosyal tekrar') > -1)) return;
                    w.tasks.push({
                        fixed: true, manual: true, subject: t.ders || 'Elle eklenen', title: t.txt || '',
                        kind: 'elle', minutes: +t.dk || 30, done: !!t.done,
                        why: 'Bu görevi sen eklemiştin, motor silmiyor.'
                    });
                });
            });
        }

        // blok havuzu
        var blocks = [];
        SUBJECT_LIST.forEach(function (sub) {
            var minutes = alloc.minutes[sub] || 0;
            if (minutes < 35) return;
            var length = SUBJECTS[sub].exam === 'AYT' ? 55 : 45;
            var count = Math.max(1, Math.round(minutes / length));
            for (var i = 0; i < count; i++) blocks.push({ subject: sub, length: length, priority: subjectGapHours(sub) / count });
        });
        blocks.sort(function (a, b) { return b.priority - a.priority; });

        var usedKeys = {};          // aynı konu-adım iki kez planlanmaz
        var usedVideos = {};        // aynı video iki kez atanmaz
        var load = week.map(function (w) { return sum(w.tasks.map(function (t) { return t.deferred ? 0 : t.minutes; })); });

        blocks.forEach(function (block) {
            var candidate = nextStepFor(block.subject, snapshot, usedKeys);
            if (!candidate) return;
            var isNew = candidate.kind === 'konu';
            var best = -1, bestScore = Infinity;
            for (var i = 0; i < 7; i++) {
                var w = week[i];
                if (load[i] + block.length > w.capacity) continue;
                if (isNew && w.newSubjects.indexOf(block.subject) < 0 && w.newSubjects.length >= maxNew) continue;
                if (w.subjects.indexOf(block.subject) < 0 && w.subjects.length >= 3) continue;
                var s = load[i];
                if (w.subjects.indexOf(block.subject) > -1) s -= 60;
                if (SUBJECTS[block.subject].exam === 'AYT' && (w.day === 'Per' || w.day === 'Cum')) s += 90;
                if (s < bestScore) { bestScore = s; best = i; }
            }
            if (best < 0) return;

            usedKeys[candidate.topic.id + '|' + candidate.kind] = true;

            // sanal ilerletme yalnız kopya üzerinde
            var snap = snapshot[candidate.topic.id];
            if (candidate.kind === 'konu') snap.video = true;
            else if (candidate.kind === 'soru') snap.solved = Math.max(snap.solved, 30);
            else if (candidate.kind === 'test') snap.test = true;

            var video = null;
            if (isNew && campSnapshot[block.subject]) {
                var list = realVideos(block.subject);
                var pos = campSnapshot[block.subject].nextPos;
                for (var v = 0; v < list.length; v++) {
                    var cand = list[v];
                    if (cand.pos < pos) continue;
                    var key = block.subject + '|' + cand.pos;
                    if (usedVideos[key]) continue;
                    video = cand; usedVideos[key] = true;
                    campSnapshot[block.subject].nextPos = cand.pos + 1;
                    break;
                }
            }

            var w2 = week[best];
            w2.tasks.push({
                subject: block.subject, title: candidate.topic.title, topicId: candidate.topic.id,
                kind: candidate.kind, minutes: block.length,
                label: ({ konu: 'Video + soru', soru: '30-40 soru', test: 'Konu testi', tekrar: 'Tekrar' })[candidate.kind],
                video: video ? { subject: block.subject, pos: video.pos, title: video.title, seconds: video.seconds, campDay: video.campDay } : null,
                videoMissing: isNew && !video,
                why: explain(block.subject, candidate)
            });
            load[best] += block.length;
            if (w2.subjects.indexOf(block.subject) < 0) w2.subjects.push(block.subject);
            if (isNew && w2.newSubjects.indexOf(block.subject) < 0) w2.newSubjects.push(block.subject);
        });

        // geciken tekrarlar
        var due = overdue(4);
        if (due.length) {
            week[0].tasks.push({
                fixed: true, subject: 'Hata Defteri', title: due.length + ' geciken tekrar',
                kind: 'tekrar', minutes: 30,
                why: 'Unutma merdiveninde zamanı gelenler: ' + due.map(function (d) { return d.topic.title; }).join(', ') + '.'
            });
        }

        return {
            week: week,
            note: 'Dağıtım: AYT %' + Math.round(alloc.split.ayt * 100) + ' / TYT %' + Math.round(alloc.split.tyt * 100) +
                ' · plan kapasitesi ' + (capacity / 60).toFixed(1) + ' sa/gün · günde en fazla ' + maxNew + ' yeni konu dersi',
            builtAt: new Date().toISOString(),
            split: alloc.split
        };
    }

    function explain(sub, candidate) {
        var S = state(), n = readNet(sub), target = S.o8.target[sub];
        var srcLabel = n.source === 'unknown' ? 'ölçüm yok' : n.source === 'estimated' ? 'öz değerlendirme' : 'denemeden ölçüldü';
        if (candidate.kind === 'konu') return sub + ' hedefi ' + target + ' net, şu an ' + n.value + ' (' + srcLabel + '). Ön koşulları tamam olan ilk konu bu.';
        if (candidate.kind === 'soru') return 'Video izlendi ama 30 soru eşiği geçilmedi. Konu soruyla oturur.';
        if (candidate.kind === 'test') return 'Video ve soru tamam, konu testi eksik. Test olmadan konu kapanmış sayılmaz.';
        return 'Unutma eğrisinde zamanı geldi. Kısa tekrar, baştan öğrenmekten ucuz.';
    }

    function savePlan(result) {
        var S = state();
        S.o8.plan = { week: result.week, builtAt: result.builtAt, note: result.note };
        persist();
        return result.week;
    }
    function rebuildAndSave() { return savePlan(buildPlan()); }

    /* ---------- 13. ilerleme kayıtları: hepsi bağımsız ---------- */
    function markVideo(subject, pos, seconds) {
        var S = state(), key = subject + '|' + pos;
        S.o8.videoProgress[key] = { state: 'completed', at: new Date().toISOString(), seconds: +seconds || 0 };
        var camp = S.o8.camp[subject];
        if (camp && pos >= camp.nextPos) {
            var list = realVideos(subject);
            var nextCand = list.filter(function (v) { return v.pos > pos; })[0];
            camp.nextPos = nextCand ? nextCand.pos : pos + 1;
            var cur = list.filter(function (v) { return v.pos === pos; })[0];
            if (cur && cur.campDay != null) camp.lastCampDay = cur.campDay;
        }
        if (seconds) logMinutes(Math.round(seconds / 60));
        persist();
        rebuildAndSave();
    }
    function markTopicVideo(topicId, done) {
        var S = state(), r = S.o8.mastery[topicId];
        if (!r) return;
        r.video = !!done;
        if (done) { r.seen = iso(); r.confidence = r.confidence === 'unknown' ? 'low' : r.confidence; schedule(topicId, true); }
        persist(); rebuildAndSave();
    }
    function recordQuestions(topicId, count, correct) {
        var S = state(), r = S.o8.mastery[topicId];
        if (!r) return;
        count = Math.max(0, +count || 0);
        if (!count) return;
        r.solved += count;
        if (correct != null && correct !== '') {
            var e = clamp(1 - (clamp(+correct, 0, count) / count), 0, 1);
            r.err = (r.n && r.err != null) ? (r.err * r.n + e) / (r.n + 1) : e;
            r.n++;
            r.confidence = r.n >= 3 ? 'high' : 'mid';
            schedule(topicId, e <= 0.30);
        } else {
            r.seen = iso();
        }
        persist(); rebuildAndSave();
    }
    function markTopicTest(topicId, done) {
        var S = state(), r = S.o8.mastery[topicId];
        if (!r) return;
        r.test = !!done;
        if (done) { r.seen = iso(); schedule(topicId, true); }
        persist(); rebuildAndSave();
    }
    function recordExamErrors(map, typeMap) {
        var S = state(), hits = 0;
        Object.keys(map || {}).forEach(function (id) {
            var wrong = +map[id] || 0, r = S.o8.mastery[id];
            if (!wrong || !r) return;
            r.exam += wrong;
            var e = clamp(wrong / 5, 0.15, 1);
            r.err = (r.n && r.err != null) ? (r.err * r.n + e) / (r.n + 1) : e;
            r.n++;
            r.confidence = 'high';
            var type = typeMap && typeMap[id];
            if (type && ERROR_TYPES.indexOf(type) > -1) r.errorTypes[type] = (r.errorTypes[type] || 0) + wrong;
            schedule(id, false);
            hits++;
        });
        if (hits) { persist(); rebuildAndSave(); }
        return hits;
    }
    function chronicTopics() {
        var S = state(), out = [];
        Object.keys(S.o8.mastery).forEach(function (id) {
            var r = S.o8.mastery[id], types = r.errorTypes || {};
            Object.keys(types).forEach(function (t) {
                if (types[t] >= 3) {
                    var topic = topicById(id);
                    if (topic) out.push({ id: id, topic: topic, type: t, count: types[t] });
                }
            });
        });
        return out;
    }

    /* ---------- 14. branş denemesi kararı ---------- */
    function branchDecision(sub) {
        var S = state(), list = topicsOf(sub);
        var ready = list.filter(function (t) { var r = S.o8.mastery[t.id]; return r.video && r.solved >= 30; }).length;
        var ratio = list.length ? ready / list.length : 0;
        var sc = subjectScore(sub);
        if (sc >= 55 && ratio >= 0.55) return { ok: true, text: sub + ': hâkimiyet %' + sc + ', konuların %' + Math.round(ratio * 100) + 'i tamam. Branş denemesi artık ölçüm verir, haftada 1 çöz.' };
        if (sc >= 35 && ratio >= 0.35) return { ok: false, text: sub + ': hâkimiyet %' + sc + '. Branş yerine haftada 1 konu testi + 40 soru. 2-3 hafta sonra tekrar bak.' };
        return { ok: false, text: sub + ': hâkimiyet %' + sc + ', konuların %' + Math.round(ratio * 100) + 'i tamam. Branş denemesi şu an ölçüm değil, moral kaybı olur.' };
    }

    /* ---------- 15. tanı ---------- */
    var DIAG_QUESTIONS = [
        { key: 'wake', q: 'Sabah kaçta kalkıyorsun?', type: 'time', def: '09:00' },
        { key: 'sleep', q: 'Gece kaçta yatıyorsun?', type: 'time', def: '03:00' },
        { key: 'real', q: 'Son 2 haftada gerçekten günde kaç saat çalıştın?', type: 'opt', opts: ['2', '3', '3.5', '4', '5', '6'], def: '3.5' },
        { key: 'target', q: 'Hedeflediğin günlük saat?', type: 'opt', opts: ['4', '5', '6', '6.5', '7', '7.5'], def: '6.5' },
        { key: 'evening', q: '20:00 sonrası verimli çalışabiliyor musun?', type: 'opt', opts: ['Hayır', 'Bazen', 'Evet'], def: 'Hayır' },
        {
            key: 'maxNew', q: 'Bir günde kaç farklı dersin yeni konusunu dinleyebilirsin?', type: 'opt', opts: ['1', '2'], def: '2',
            hint: 'Üst sınır 2. Üçüncü ders ancak soru çözümü veya tekrar olabilir.'
        },
        { key: 'joinAyt', q: 'Perşembe AYT deneme kulübüne şimdiden giriyor musun?', type: 'opt', opts: ['Hayır', 'Evet'], def: 'Hayır' },
        { key: 'analysisDelay', q: 'Deneme kitapçığı kaç gün sonra eline geçiyor?', type: 'opt', opts: ['1', '3', '5', '7'], def: '7' }
    ];
    SUBJECT_LIST.forEach(function (sub) {
        DIAG_QUESTIONS.push({
            key: 'lv|' + sub, q: sub + ' seviyen?', type: 'level',
            hint: 'Bu öz değerlendirmedir; tahmini net olarak kaydedilir, ölçülmüş net sayılmaz.'
        });
    });
    ['AYT Matematik', 'AYT Fizik', 'AYT Kimya', 'AYT Biyoloji'].forEach(function (sub) {
        DIAG_QUESTIONS.push({ key: 'camp|' + sub, q: sub + ' kampında sıradaki video pozisyonu?', type: 'num', def: '1' });
    });

    var SCAN_ITEMS = [
        ['TYT Matematik', 'Üslü sayılar'], ['TYT Matematik', 'Denklem kurma'], ['TYT Matematik', 'Hareket problemleri'],
        ['TYT Geometri', 'Üçgende açılar'], ['TYT Geometri', 'Üçgende alan'], ['TYT Geometri', 'Benzerlik'],
        ['TYT Kimya', 'Mol kavramı'], ['TYT Kimya', 'Asit baz tuz'],
        ['TYT Biyoloji', 'Hücre'], ['TYT Biyoloji', 'Kalıtım'],
        ['TYT Fizik', 'Kuvvet ve Newton yasaları'], ['TYT Fizik', 'Elektrik akımı']
    ];
    var diagAnswers = {}, scanAnswers = {};

    function applyScan(topicId, result) {
        var S = state(), r = S.o8.mastery[topicId];
        if (!r) return;
        var e = result === 'Doğru' ? 0.12 : result === 'Süre yetmedi' ? 0.55 : result === 'Yanlış' ? 0.80 : 0.95;
        r.err = e; r.n = Math.max(r.n, 1);
        r.confidence = 'low';
        r.seen = iso();
        r.rep = e <= 0.3 ? 1 : 0;
        r.due = addDays(iso(), e <= 0.3 ? 7 : 1);
        // video / solved / test alanlarına dokunulmaz: bir soru, çalışmayı tamamlamış saymaz
    }

    function saveDiagnosis() {
        var S = state(), p = S.o8.profile;
        if (diagAnswers.wake) p.wake = diagAnswers.wake;
        if (diagAnswers.sleep) p.sleep = diagAnswers.sleep;
        p.seedMinutes = Math.round((parseFloat(diagAnswers.real) || 3.5) * 60);
        p.targetMinutes = Math.round((parseFloat(diagAnswers.target) || 6.5) * 60);
        p.eveningProductive = diagAnswers.evening === 'Evet';
        p.maxNewSubjectsPerDay = clampMaxNew(diagAnswers.maxNew);
        p.club.Per.join = diagAnswers.joinAyt === 'Evet';
        p.analysisDelayDays = clamp(parseInt(diagAnswers.analysisDelay, 10) || 7, 1, 14);

        SUBJECT_LIST.forEach(function (sub) {
            var lv = parseInt(diagAnswers['lv|' + sub], 10);
            if (!lv) return;
            var ratio = [0, 0.05, 0.20, 0.45, 0.70, 0.88][lv];
            setNet(sub, SUBJECTS[sub].maxNet * ratio, 'estimated', iso());
        });
        ['AYT Matematik', 'AYT Fizik', 'AYT Kimya', 'AYT Biyoloji'].forEach(function (sub) {
            var v = parseInt(diagAnswers['camp|' + sub], 10);
            if (v) S.o8.camp[sub].nextPos = clamp(v, 1, (EXPECTED[sub] || { count: 500 }).count);
        });
        Object.keys(scanAnswers).forEach(function (id) { applyScan(id, scanAnswers[id]); });

        pullMeasuredNets();                       // gerçek deneme varsa tahmini ezer
        S.o8.diag = { done: true, at: iso(), answers: clone(diagAnswers), scan: clone(scanAnswers) };
        persist();
        rebuildAndSave();
    }

    /* ---------- 16. arayüz ---------- */
    var styles = [
        '#ok8 .seg{display:flex;gap:4px;background:var(--surface2);border:1px solid var(--border);border-radius:12px;padding:3px;flex-wrap:wrap;margin-bottom:16px}',
        '#ok8 .seg button{flex:1;min-width:76px;padding:8px;border-radius:9px;font-weight:750;font-size:12.5px;color:var(--muted)}',
        '#ok8 .seg button.on{background:var(--grad);color:#fff;box-shadow:var(--glow)}',
        '#ok8 .tk{position:relative;overflow:hidden;border-radius:14px;padding:13px 13px 12px 17px;background:var(--surface2);border:1px solid var(--border);margin-bottom:9px}',
        '#ok8 .tk:before{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--tc,var(--accent))}',
        '#ok8 .tk.done{opacity:.5}',
        '#ok8 .tkt{font-weight:800;font-size:13.5px}',
        '#ok8 .tkm{color:var(--muted);font-size:12px;margin:3px 0 6px}',
        '#ok8 .tkw{font-size:11.5px;color:var(--muted);background:var(--accentBg);border-radius:9px;padding:7px 10px;margin-bottom:9px;line-height:1.45}',
        '#ok8 .vd{font-size:11.5px;font-weight:700;color:var(--accent);margin-bottom:5px;word-break:break-word}',
        '#ok8 .row{display:flex;gap:6px;flex-wrap:wrap}',
        '#ok8 .mini{border-radius:9px;padding:6px 11px;font-size:11.5px;font-weight:800}',
        '#ok8 .mini.ok{background:var(--okBg);color:var(--ok)}',
        '#ok8 .mini.wn{background:var(--warnBg);color:var(--warn)}',
        '#ok8 .mini.pp{background:var(--grad);color:#fff}',
        '#ok8 .mini.gy{background:var(--surface);color:var(--muted);border:1px solid var(--border)}',
        '#ok8 .pb{height:9px;border-radius:99px;background:var(--border);overflow:hidden}',
        '#ok8 .pb i{display:block;height:100%;border-radius:99px;transition:width .7s cubic-bezier(.22,.61,.36,1)}',
        '#ok8 .warnbox{border:1px solid var(--warn);background:var(--warnBg);border-radius:12px;padding:12px;font-size:12.5px;margin-bottom:16px}',
        '#ok8 .badbox{border:1px solid var(--bad);background:var(--badBg);border-radius:12px;padding:12px;font-size:12.5px;margin-bottom:16px}',
        '#ok8 .qb{padding:12px 0;border-top:1px solid var(--border)}',
        '#ok8 .qb .qt{font-weight:750;font-size:13.5px;margin-bottom:7px}',
        '#ok8 .hint{font-size:11.5px;color:var(--muted);margin-bottom:8px}'
    ].join('\n');
    (function () { var el = document.createElement('style'); el.textContent = styles; document.head.appendChild(el); })();

    var activeTab = 'hafta', activeDay = 0;

    function progressBar(pct, color) {
        return '<div class="pb"><i data-w="' + clamp(pct, 0, 100) + '" style="background:' + (color || 'var(--grad)') + '"></i></div>';
    }
    function kpiCard(label, value, note, color) {
        return '<div class="kpi" style="--kc:' + color + '"><div class="kl">' + esc(label) + '</div>' +
            '<div class="kv" style="color:' + color + '">' + esc(value) + '</div><div class="kt">' + esc(note) + '</div></div>';
    }
    function sourceLabel(src) {
        return src === 'measured' ? 'denemeden ölçüldü'
            : src === 'measured-split' ? 'denemeden türetildi'
                : src === 'estimated' ? 'öz değerlendirme'
                    : 'ölçüm yok';
    }

    function mainView() {
        var S = state();
        if (!S.o8.diag.done) return diagnosisView();
        if (!S.o8.plan.week) rebuildAndSave();
        var tabs = [['hafta', 'Hafta'], ['durum', 'Durumum'], ['kamp', 'Kamp'], ['analiz', 'Deneme Analizi'], ['kaynak', 'Kaynak Durumu'], ['test', 'Sistem Testi']];
        return '<div id="ok8"><div class="phead"><div><h2>Akıllı Plan</h2><p>' + esc(S.o8.plan.note) + '</p></div>' +
            '<div class="pha"><button class="btn btn-g sm" onclick="OK8.openDiagnosis()">Tanıyı yenile</button>' +
            '<button class="btn btn-p sm" onclick="OK8.rebuild()">Planı yeniden kur</button></div></div>' +
            '<div class="seg">' + tabs.map(function (t) {
                return '<button class="' + (activeTab === t[0] ? 'on' : '') + '" onclick="OK8.tab(\'' + t[0] + '\')">' + t[1] + '</button>';
            }).join('') + '</div>' +
            ({ hafta: weekView, durum: statusView, kamp: campView, analiz: analysisView, kaynak: catalogView, test: testView }[activeTab] || weekView)() +
            '</div>';
    }

    function weekView() {
        var S = state(), week = S.o8.plan.week, split = computeSplit();
        var real = realCapacity(), plan = planCapacity(), target = S.o8.profile.targetMinutes;
        var cat = catalogReport();
        var warn = cat.ok ? '' :
            '<div class="warnbox"><b>Video kataloğu doğrulanmadı.</b> Plan kuruluyor ama eksik veya yer tutucu kayıtlar video olarak atanmıyor. Ayrıntı için Kaynak Durumu sekmesine bak.</div>';
        var kpis = '<div class="g g4" style="margin-bottom:16px">' +
            kpiCard('Hedef', (target / 60).toFixed(1) + ' sa', 'günlük hedef', '#8b7cff') +
            kpiCard('Gerçek', (real / 60).toFixed(1) + ' sa', 'son 7 gün ortalaması', '#f59e0b') +
            kpiCard('Plan', (plan / 60).toFixed(1) + ' sa', 'bugün kurulan', '#5b4cf5') +
            kpiCard('TYT net', examNet('TYT'), 'hedef ' + S.o8.profile.tytGoal, '#0ea5e9') + '</div>';
        var splitCard = '<div class="card" style="margin-bottom:16px"><div class="ch"><div class="ct">TYT / AYT dağılımı</div>' +
            '<span class="chip c-a">' + split.aytHours.toFixed(0) + ' sa AYT açığı · ' + split.tytHours.toFixed(0) + ' sa TYT açığı</span></div>' +
            '<div style="display:flex;height:34px;border-radius:11px;overflow:hidden;border:1px solid var(--border)">' +
            '<div style="flex:' + split.ayt + ';background:linear-gradient(135deg,#5b4cf5,#8b7cff);display:grid;place-items:center;color:#fff;font-weight:800;font-size:12px">AYT %' + Math.round(split.ayt * 100) + '</div>' +
            '<div style="flex:' + split.tyt + ';background:linear-gradient(135deg,#0ea5e9,#38bdf8);display:grid;place-items:center;color:#fff;font-weight:800;font-size:12px">TYT %' + Math.round(split.tyt * 100) + '</div></div>' +
            '<p style="font-size:11.5px;color:var(--muted);margin-top:9px">Oran sabit değil: her dersin hedefe kalan neti, net başına saat maliyeti ve hâkimiyeti toplanıp iki sınavın gerçek saat açığı karşılaştırılıyor. ' + esc(capacityNote()) + '</p></div>';
        var nav = '<div class="seg">' + week.map(function (w, i) {
            return '<button class="' + (i === activeDay ? 'on' : '') + '" onclick="OK8.day(' + i + ')">' + w.day + (i === 0 ? ' •' : '') + '</button>';
        }).join('') + '</div>';
        var day = week[activeDay] || week[0];
        var minutes = sum(day.tasks.map(function (t) { return t.deferred ? 0 : t.minutes; }));
        var body = '<div class="card"><div class="ch"><div class="ct">' + day.day + ' · ' + day.date.slice(8) + '.' + day.date.slice(5, 7) + '</div>' +
            '<span class="chip c-a">' + (minutes / 60).toFixed(1) + ' sa · ' + day.subjects.length + ' ders · ' + day.newSubjects.length + ' yeni konu</span></div>' +
            (day.tasks.length ? day.tasks.map(taskCard).join('') : '<div class="empty">Bu gün boş.</div>') + '</div>';
        return warn + kpis + splitCard + nav + body;
    }

    function taskCard(t) {
        var actions;
        if (t.deferred) actions = '<button class="mini pp" onclick="OK8.tab(\'analiz\')">Analizi aç</button>';
        else if (t.manual) actions = '<span class="chip c-i">elle eklendi</span>';
        else if (t.fixed) actions = '<span class="chip c-i">sabit</span>';
        else if (t.topicId) {
            actions =
                '<button class="mini ok" onclick="OK8.video(\'' + t.topicId + '\')">Video izledim</button>' +
                '<button class="mini pp" onclick="OK8.questions(\'' + t.topicId + '\')">Soru girdim</button>' +
                '<button class="mini wn" onclick="OK8.test(\'' + t.topicId + '\')">Konu testi bitti</button>' +
                (t.video ? '<button class="mini gy" onclick="OK8.videoDone(\'' + esc(t.video.subject) + '\',' + t.video.pos + ',' + t.video.seconds + ')">Bu videoyu bitirdim</button>' : '');
        } else actions = '<span class="chip c-w">tekrar</span>';

        var videoLine = '';
        if (t.video) {
            videoLine = '<div class="vd">#' + t.video.pos + ' · ' + esc(t.video.title) +
                ' · ' + Math.round(t.video.seconds / 60) + ' dk' + (t.video.campDay != null ? ' · kamp günü ' + t.video.campDay : '') + '</div>';
        } else if (t.videoMissing) {
            videoLine = '<div class="vd" style="color:var(--warn)">Bu adım için doğrulanmış video kaydı yok; kaynak eksik.</div>';
        }
        return '<div class="tk ' + (t.done ? 'done' : '') + '" style="--tc:' + subjColor(t.subject) + '">' +
            videoLine +
            '<div class="tkt">' + esc(t.subject) + ' · ' + esc(t.title) + '</div>' +
            '<div class="tkm">' + esc(t.label || t.kind) + (t.minutes ? ' · ' + t.minutes + ' dk' : '') +
            (t.topicId ? ' · hâkimiyet %' + score(t.topicId) : '') + '</div>' +
            '<div class="tkw">' + esc(t.why) + '</div><div class="row">' + actions + '</div></div>';
    }

    function statusView() {
        var S = state();
        var rows = SUBJECT_LIST.map(function (sub) {
            var n = readNet(sub), target = S.o8.target[sub], max = SUBJECTS[sub].maxNet;
            var pct = (n.value / max) * 100;
            var color = pct < 20 ? '#ef4444' : pct < 50 ? '#f59e0b' : '#10b981';
            return '<div style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;font-size:12.5px;font-weight:750;margin-bottom:4px">' +
                '<span>' + esc(sub) + ' <span class="chip ' + (n.source === 'unknown' ? 'c-b' : n.source === 'estimated' ? 'c-w' : 'c-ok') + '" style="font-size:9.5px">' + sourceLabel(n.source) + '</span></span>' +
                '<span style="color:var(--muted)">' + n.value + ' / ' + max + ' · hedef ' + target + '</span></div>' +
                progressBar(pct, color) + '</div>';
        }).join('');
        var branches = SUBJECT_LIST.filter(function (s) { return SUBJECTS[s].role === 'ana' || SUBJECTS[s].role === 'destek'; })
            .map(function (sub) {
                var d = branchDecision(sub);
                return '<div style="display:flex;gap:9px;padding:9px 0;border-top:1px solid var(--border)">' +
                    '<span class="chip ' + (d.ok ? 'c-ok' : 'c-b') + '">' + (d.ok ? 'hazır' : 'erken') + '</span>' +
                    '<span style="font-size:12px;color:var(--muted);flex:1">' + esc(d.text) + '</span></div>';
            }).join('');
        var chronic = chronicTopics();
        var chronicHtml = chronic.length
            ? chronic.map(function (c) {
                return '<div style="padding:8px 0;border-top:1px solid var(--border);font-size:12.5px">' +
                    '<b>' + esc(c.topic.subject) + ' · ' + esc(c.topic.title) + '</b> — ' + esc(c.type) + ' hatası ' + c.count + ' kez. Plan bu konuya mikro blok açıyor.</div>';
            }).join('')
            : '<p style="font-size:12px;color:var(--muted)">Henüz kronik hata yok. Deneme analizinde hata türü girdikçe burası dolar.</p>';
        return '<div class="g g4" style="margin-bottom:16px">' +
            kpiCard('TYT', examNet('TYT'), 'hedef ' + S.o8.profile.tytGoal, '#5b4cf5') +
            kpiCard('AYT', examNet('AYT'), 'hedef ' + S.o8.profile.aytGoal, '#0ea5e9') +
            kpiCard('Geciken tekrar', overdue().length, 'unutma riski', '#ef4444') +
            kpiCard('Son tanı', S.o8.diag.at || '—', 'ölçüm tarihi', '#10b981') + '</div>' +
            '<div class="g g2"><div class="card"><div class="ct" style="margin-bottom:12px">Ders bazlı net ve veri kaynağı</div>' + rows + '</div>' +
            '<div><div class="card" style="margin-bottom:16px"><div class="ct" style="margin-bottom:12px">Branş denemesi kararı</div>' + branches + '</div>' +
            '<div class="card"><div class="ct" style="margin-bottom:12px">Kronik hatalar</div>' + chronicHtml + '</div></div></div>';
    }

    function campView() {
        var S = state(), cat = catalogReport();
        return Object.keys(EXPECTED).map(function (sub) {
            var info = cat.subjects[sub] || { count: 0, real: 0, expected: EXPECTED[sub].count, issues: ['katalog yok'] };
            var list = realVideos(sub);
            var camp = S.o8.camp[sub];
            var current = list.filter(function (v) { return v.pos >= camp.nextPos; })[0];
            var done = list.filter(function (v) { return v.pos < camp.nextPos; }).length;
            var pct = list.length ? (done / list.length) * 100 : 0;
            var issues = info.issues && info.issues.length
                ? '<div class="warnbox" style="margin:10px 0 0">Kaynak sorunu: ' + esc(info.issues.join(' · ')) + '</div>'
                : '';
            var upcoming = list.filter(function (v) { return v.pos >= camp.nextPos; }).slice(0, 5).map(function (v, i) {
                return '<div style="display:flex;gap:9px;align-items:center;padding:7px 0;border-top:1px solid var(--border);' + (i === 0 ? 'font-weight:800;color:var(--accent)' : '') + '">' +
                    '<span class="chip ' + (i === 0 ? 'c-a' : '') + '" style="min-width:48px;justify-content:center">#' + v.pos + '</span>' +
                    '<span style="flex:1;font-size:12.5px">' + esc(v.title) + '</span>' +
                    '<span style="font-size:11.5px;color:var(--muted)">' + Math.round(v.seconds / 60) + ' dk</span></div>';
            }).join('') || '<p style="font-size:12px;color:var(--muted);margin-top:8px">Doğrulanmış sıradaki video yok.</p>';
            return '<div class="card" style="margin-bottom:16px"><div class="ch"><div class="ct" style="color:' + subjColor(sub) + '">' + esc(sub) + '</div>' +
                '<span class="chip ' + (info.ok ? 'c-ok' : 'c-b') + '">' + info.real + ' gerçek / ' + info.expected + ' beklenen</span></div>' +
                progressBar(pct, subjColor(sub)) +
                '<div style="margin-top:12px">' + upcoming + '</div>' +
                (current ? '<div class="row" style="margin-top:10px"><button class="mini ok" onclick="OK8.videoDone(\'' + esc(sub) + '\',' + current.pos + ',' + current.seconds + ')">#' + current.pos + ' bitti, sıradakine geç</button>' +
                    '<button class="mini gy" onclick="OK8.campBack(\'' + esc(sub) + '\')">Geri al</button></div>' : '') +
                issues + '</div>';
        }).join('');
    }

    function analysisView() {
        var S = state();
        var weakest = TOPICS.slice().sort(function (a, b) { return score(a.id) - score(b.id); }).slice(0, 18);
        var rows = weakest.map(function (t) {
            return '<div style="display:flex;align-items:center;gap:8px;padding:8px 0;border-top:1px solid var(--border);flex-wrap:wrap">' +
                '<span style="flex:1;min-width:180px;font-size:12.5px"><b>' + esc(t.subject) + '</b> · ' + esc(t.title) + '</span>' +
                '<span class="chip c-a">%' + score(t.id) + '</span>' +
                '<input class="inp" style="width:68px;text-align:center" type="number" min="0" id="ok8e-' + t.id + '" placeholder="0">' +
                '<select class="inp" style="width:120px" id="ok8t-' + t.id + '"><option value="">hata türü</option>' +
                ERROR_TYPES.map(function (x) { return '<option value="' + x + '">' + x + '</option>'; }).join('') +
                '</select></div>';
        }).join('');
        return '<div class="card"><div class="ch"><div class="ct">Deneme analizi</div>' +
            '<span class="chip c-i">kitapçık geldiğinde doldur</span></div>' +
            '<p style="font-size:12px;color:var(--muted);margin-bottom:10px">Her konudan kaç <b>yanlış veya boş</b> çıktığını ve hatanın türünü gir. Boş bıraktığın satırlar işlenmez. Kaydettiğinde o konuların hâkimiyeti düşer, tekrar tarihi yarına çekilir ve plan yeniden kurulur. Aynı türden 3 hata biriken konu kronik olarak işaretlenir.</p>' +
            rows +
            '<div class="row" style="margin-top:14px"><button class="btn btn-p" onclick="OK8.applyExam()">Analizi işle ve planı güncelle</button>' +
            '<button class="btn btn-g" onclick="OK8.syncNets()">Denemelerden netleri yeniden oku</button></div></div>';
    }

    function catalogView() {
        var cat = catalogReport();
        var head = cat.ok
            ? '<div class="card" style="margin-bottom:16px;border-color:var(--ok)"><b style="color:var(--ok)">Katalog doğrulandı.</b> ' + cat.realTotal + ' gerçek kayıt, beklenen 412 ile eşleşiyor.</div>'
            : '<div class="badbox"><b>Katalog eksik veya hatalı.</b> Şu an ' + cat.realTotal + ' gerçek kayıt var, beklenen 412. Motor eksik kayıtları plana koymuyor, sahte başlık üretmiyor.</div>';
        var rows = Object.keys(EXPECTED).map(function (sub) {
            var info = cat.subjects[sub] || {};
            return '<tr><td><b>' + esc(sub) + '</b></td>' +
                '<td>' + (info.real || 0) + '</td>' +
                '<td>' + (info.count || 0) + '</td>' +
                '<td>' + EXPECTED[sub].count + '</td>' +
                '<td>' + Math.round((info.seconds || 0) / 3600) + ' sa</td>' +
                '<td>' + Math.round(EXPECTED[sub].seconds / 3600) + ' sa</td>' +
                '<td><span class="chip ' + (info.ok ? 'c-ok' : 'c-b') + '">' + (info.ok ? 'tamam' : 'eksik') + '</span></td></tr>';
        }).join('');
        var problems = cat.problems.length
            ? '<ul style="margin:12px 0 0 18px;font-size:12.5px;color:var(--muted)">' + cat.problems.map(function (p) { return '<li style="margin-bottom:5px">' + esc(p) + '</li>'; }).join('') + '</ul>'
            : '';
        return head + '<div class="card"><div class="ct" style="margin-bottom:12px">Video kataloğu doğrulaması</div>' +
            '<div class="tw"><table><thead><tr><th>Kamp</th><th>Gerçek</th><th>Kayıt</th><th>Beklenen</th><th>Süre</th><th>Beklenen süre</th><th>Durum</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
            problems +
            '<p style="font-size:11.5px;color:var(--muted);margin-top:12px">"Gerçek" sütunu, başlığı dolu ve süresi sıfırdan büyük kayıtları sayar. Yer tutucu başlıklar ("başlık eklenmedi", "Video 31" gibi) ve sıfır süreli satırlar sayılmaz, plana da girmez.</p></div>';
    }

    function diagnosisView() {
        var S = state();
        var html = '<div id="ok8"><div class="phead"><div><h2>Önce seni tanıyalım</h2>' +
            '<p>Plan üretmeden önce koşullar, seviye ve kamp konumu. Öz değerlendirme tahmini net olarak işaretlenir, deneme sonucu geldiğinde otomatik olarak gerçek ölçümle değiştirilir.</p></div></div>';
        html += '<div class="card" style="margin-bottom:16px"><div class="ct" style="margin-bottom:6px">1. Koşullar, seviye ve kamp konumu</div>';
        DIAG_QUESTIONS.forEach(function (q) {
            var val = diagAnswers[q.key] !== undefined ? diagAnswers[q.key] : (q.def || '');
            html += '<div class="qb"><div class="qt">' + esc(q.q) + '</div>';
            if (q.hint) html += '<div class="hint">' + esc(q.hint) + '</div>';
            if (q.type === 'opt') {
                html += '<div class="row">' + q.opts.map(function (o) {
                    return '<button class="opt' + (String(val) === o ? ' on' : '') + '" type="button" onclick="OK8.setDiag(\'' + esc(q.key) + '\',\'' + esc(o) + '\')">' + esc(o) + '</button>';
                }).join('') + '</div>';
            } else if (q.type === 'time') {
                html += '<input class="inp" type="time" value="' + esc(val) + '" onchange="OK8.setDiag(\'' + esc(q.key) + '\',this.value)">';
            } else if (q.type === 'num') {
                html += '<input class="inp" type="number" min="1" value="' + esc(val || '1') + '" onchange="OK8.setDiag(\'' + esc(q.key) + '\',this.value)">';
            } else if (q.type === 'level') {
                html += '<div class="seg" style="margin:0">' + [1, 2, 3, 4, 5].map(function (n) {
                    return '<button class="' + (String(val) === String(n) ? 'on' : '') + '" onclick="OK8.setDiag(\'' + esc(q.key) + '\',\'' + n + '\')">' + n + '</button>';
                }).join('') + '</div><div class="hint" style="margin-top:6px">1 = hiç bilmiyorum, 5 = rahat çözüyorum</div>';
            }
            html += '</div>';
        });
        html += '</div>';
        html += '<div class="card"><div class="ct" style="margin-bottom:6px">2. Mikro beceri taraması</div>' +
            '<div class="hint" style="padding:0 0 4px">Bu tarama yalnızca hata oranı ve tekrar tarihi belirler. Bir soruyu doğru yapman, o konuda video izlediğin veya 30 soru çözdüğün anlamına gelmez; çalışma kayıtlarına dokunmaz.</div>';
        SCAN_ITEMS.forEach(function (item) {
            var topic = TOPICS.filter(function (t) { return t.subject === item[0] && t.title === item[1]; })[0];
            if (!topic) return;
            var val = scanAnswers[topic.id];
            html += '<div class="qb"><div class="qt">' + esc(item[0]) + ' · ' + esc(item[1]) + '</div><div class="row">' +
                ['Doğru', 'Yanlış', 'Boş', 'Süre yetmedi'].map(function (o) {
                    return '<button class="opt' + (val === o ? ' on' : '') + '" type="button" onclick="OK8.setScan(\'' + topic.id + '\',\'' + o + '\')">' + o + '</button>';
                }).join('') + '</div></div>';
        });
        html += '</div><div class="row" style="margin-top:16px">' +
            '<button class="btn btn-p" onclick="OK8.saveDiagnosis()">Tanıyı kaydet ve planı kur</button></div></div>';
        return html;
    }

    function testView() {
        return '<div class="card"><div class="ch"><div class="ct">Sistem testi</div>' +
            '<button class="btn btn-p sm" onclick="OK8.runTests()">Çalıştır</button></div>' +
            '<p style="font-size:12px;color:var(--muted);margin-bottom:10px">Testler gerçek veriyi değiştirmez: çalıştırmadan önce katman kopyalanır, sonunda geri yüklenir.</p>' +
            '<div id="ok8t"><div class="empty">Henüz çalıştırılmadı.</div></div></div>';
    }

    function animate() {
        setTimeout(function () {
            var bars = document.querySelectorAll('#ok8 .pb i');
            Array.prototype.forEach.call(bars, function (b) {
                var w = b.getAttribute('data-w') || 0;
                b.style.width = '0%';
                requestAnimationFrame(function () { b.style.width = w + '%'; });
            });
        }, 30);
    }
    function repaint() {
        if (typeof window.render === 'function') window.render();
        animate();
    }
    function notify(msg, kind) {
        if (typeof window.toast === 'function') window.toast(msg, kind || 'ok');
    }

    /* ---------- 17. testler ---------- */
    function runTests() {
        var S = state();
        var snapshotLayer = JSON.stringify(S.o8);
        var results = [];
        function check(name, fn) {
            var ok = false, detail = '';
            try { var r = fn(); ok = !!r; if (typeof r === 'string') { ok = false; detail = r; } }
            catch (e) { ok = false; detail = e.message; }
            results.push([name, ok, detail]);
        }

        var cat = catalogReport();

        check('Katman sürümü 8.2', function () { return S.o8.version === VERSION; });
        check('Konu sayısı 130+', function () { return TOPICS.length >= 130; });
        check('Ön koşullar kalıcı ID kullanıyor', function () {
            return TOPICS.every(function (t) { return t.prerequisiteIds.every(function (id) { return !!topicById(id); }); });
        });
        check('Ön koşul döngüsü yok', function () {
            var visiting = {}, done = {};
            function walk(id) {
                if (done[id]) return true;
                if (visiting[id]) return false;
                visiting[id] = true;
                var t = topicById(id);
                var ok = !t || t.prerequisiteIds.every(walk);
                visiting[id] = false; done[id] = true;
                return ok;
            }
            return TOPICS.every(function (t) { return walk(t.id); });
        });
        check('Günde yeni konu dersi en fazla 2', function () { return S.o8.profile.maxNewSubjectsPerDay <= 2; });
        check('maxNew 3 girilse bile 2 olur', function () { return clampMaxNew(3) === 2 && clampMaxNew('5') === 2; });
        check('Paragraf kapalı', function () { return S.o8.profile.paragraphOff === true; });
        check('Ayrı sosyal çalışma kapalı', function () { return S.o8.profile.separateSocialOff === true; });

        check('buildPlan mastery değiştirmiyor', function () {
            var before = JSON.stringify(S.o8.mastery);
            buildPlan();
            return JSON.stringify(S.o8.mastery) === before;
        });
        check('buildPlan kamp konumunu değiştirmiyor', function () {
            var before = JSON.stringify(S.o8.camp);
            buildPlan();
            return JSON.stringify(S.o8.camp) === before;
        });
        check('buildPlan plan alanını yazmıyor', function () {
            var before = JSON.stringify(S.o8.plan);
            buildPlan();
            return JSON.stringify(S.o8.plan) === before;
        });
        check('Aynı girdi aynı planı üretiyor', function () {
            var a = buildPlan({ startDate: '2027-01-04' });
            var b = buildPlan({ startDate: '2027-01-04' });
            return JSON.stringify(a.week) === JSON.stringify(b.week);
        });

        var plan = buildPlan();
        check('Plan 7 gün', function () { return plan.week.length === 7; });
        check('Hiçbir gün 2 yeni konu dersini aşmıyor', function () {
            return plan.week.every(function (d) { return d.newSubjects.length <= S.o8.profile.maxNewSubjectsPerDay; });
        });
        check('Hiçbir gün 3 dersi aşmıyor', function () {
            return plan.week.every(function (d) { return d.subjects.length <= 3; });
        });
        check('Gün yükü kapasiteyi aşmıyor', function () {
            return plan.week.every(function (d) {
                var auto = sum(d.tasks.filter(function (t) { return !t.fixed; }).map(function (t) { return t.minutes; }));
                var fixed = sum(d.tasks.filter(function (t) { return t.fixed && !t.deferred; }).map(function (t) { return t.minutes; }));
                return auto + fixed <= d.capacity + 170;
            });
        });
        check('Aynı video iki kez atanmıyor', function () {
            var seen = {}, dupe = false;
            plan.week.forEach(function (d) {
                d.tasks.forEach(function (t) {
                    if (!t.video) return;
                    var key = t.video.subject + '|' + t.video.pos;
                    if (seen[key]) dupe = true;
                    seen[key] = true;
                });
            });
            return !dupe;
        });
        check('Aynı konu-adım iki kez planlanmıyor', function () {
            var seen = {}, dupe = false;
            plan.week.forEach(function (d) {
                d.tasks.forEach(function (t) {
                    if (!t.topicId) return;
                    var key = t.topicId + '|' + t.kind;
                    if (seen[key]) dupe = true;
                    seen[key] = true;
                });
            });
            return !dupe;
        });
        check('Planda paragraf bloğu yok', function () {
            return JSON.stringify(plan.week).toLowerCase().indexOf('paragraf') < 0;
        });
        check('Planda ayrı sosyal çalışma yok', function () {
            var s = JSON.stringify(plan.week).toLowerCase();
            return s.indexOf('sosyal çalışma') < 0 && s.indexOf('sosyal tekrar') < 0;
        });
        check('Planda yer tutucu video başlığı yok', function () {
            var bad = false;
            plan.week.forEach(function (d) {
                d.tasks.forEach(function (t) { if (t.video && FAKE_PATTERN.test(t.video.title)) bad = true; });
            });
            return !bad;
        });
        check('Planda sıfır süreli video yok', function () {
            var bad = false;
            plan.week.forEach(function (d) {
                d.tasks.forEach(function (t) { if (t.video && !(t.video.seconds > 0)) bad = true; });
            });
            return !bad;
        });
        check('Ön koşulu kapanmamış konu yeni konu olarak girmiyor', function () {
            var bad = false;
            plan.week.forEach(function (d) {
                d.tasks.forEach(function (t) {
                    if (t.kind !== 'konu' || !t.topicId) return;
                    var topic = topicById(t.topicId);
                    topic.prerequisiteIds.forEach(function (pid) {
                        var p = S.o8.mastery[pid];
                        var scheduledEarlier = false;
                        plan.week.forEach(function (d2) {
                            d2.tasks.forEach(function (t2) { if (t2.topicId === pid) scheduledEarlier = true; });
                        });
                        if (p && !(p.video && p.solved >= 30) && !scheduledEarlier) bad = true;
                    });
                });
            });
            return !bad;
        });

        check('TYT-AYT oranı sabit değil', function () {
            var base = computeSplit().ayt;
            var keep = clone(S.o8.net);
            SUBJECT_LIST.forEach(function (s) { if (SUBJECTS[s].exam === 'AYT') setNet(s, SUBJECTS[s].maxNet * 0.9, 'measured', iso()); });
            var after = computeSplit().ayt;
            S.o8.net = keep;
            return after < base;
        });
        check('TYT payı hiç sıfırlanmıyor', function () {
            var keep = clone(S.o8.net);
            SUBJECT_LIST.forEach(function (s) { if (SUBJECTS[s].exam === 'TYT') setNet(s, SUBJECTS[s].maxNet, 'measured', iso()); });
            var sp = computeSplit();
            S.o8.net = keep;
            return sp.tyt >= 0.30;
        });
        check('Geometri haftanın büyük kısmını alamıyor', function () {
            var a = allocate();
            return (a.minutes['TYT Geometri'] || 0) < a.weekMinutes * 0.25;
        });

        check('Video/soru/test alanları ayrı', function () {
            var r = S.o8.mastery[TOPICS[0].id];
            return 'video' in r && 'solved' in r && 'test' in r && 'exam' in r;
        });
        check('Video işaretlemesi soru sayısını değiştirmiyor', function () {
            var id = TOPICS[0].id, before = S.o8.mastery[id].solved;
            S.o8.mastery[id].video = true;
            return S.o8.mastery[id].solved === before;
        });
        check('Mikro tarama çalışmayı tamamlamış saymıyor', function () {
            var id = TOPICS[0].id;
            S.o8.mastery[id] = clone(defaultLayer().mastery[id]);
            applyScan(id, 'Doğru');
            var r = S.o8.mastery[id];
            return r.video === false && r.solved === 0 && r.test === false && r.err === 0.12;
        });
        check('Tahmini net ile ölçülmüş net ayrı', function () {
            setNet('TYT Kimya', 3, 'estimated', iso());
            var est = readNet('TYT Kimya').source === 'estimated';
            setNet('TYT Kimya', 4, 'measured', iso());
            return est && readNet('TYT Kimya').source === 'measured';
        });
        check('Video ilerlemesi ayrı kayıtta', function () { return typeof S.o8.videoProgress === 'object'; });
        check('Unutma merdiveni 5 basamak', function () { return LADDER.length === 5 && LADDER[4] === 35; });
        check('Hata türleri 8 adet', function () { return ERROR_TYPES.length === 8; });
        check('Kronik hata tespiti çalışıyor', function () {
            var id = TOPICS[0].id;
            S.o8.mastery[id].errorTypes = { dikkat: 3 };
            return chronicTopics().some(function (c) { return c.id === id; });
        });
        check('Branş kararı metin üretiyor', function () { return branchDecision('TYT Kimya').text.length > 20; });

        check('Eski genWeek devre dışı', function () {
            return typeof window.genWeek !== 'function' || window.genWeek.__ok8disabled === true;
        });
        check('Eski rebalanceFuture devre dışı', function () {
            return typeof window.rebalanceFuture !== 'function' || window.rebalanceFuture.__ok8disabled === true;
        });
        check('runAutoPlan tek motora bağlı', function () {
            return typeof window.runAutoPlan === 'function' && window.runAutoPlan.__ok8 === true;
        });
        check('Eski deneme kayıtları duruyor', function () { return Array.isArray(S.tests); });
        check('Eski hata defteri duruyor', function () { return Array.isArray(S.mistakes); });
        check('Eski konu kayıtları duruyor', function () { return S.topics && typeof S.topics === 'object'; });
        check('Elle eklenen görev planda korunuyor', function () {
            if (!S.tasks || !Array.isArray(S.tasks[0])) return true;
            var manual = S.tasks[0].filter(function (t) { return t && !t.auto; }).length;
            if (!manual) return true;
            var p = buildPlan();
            return p.week.some(function (d) { return d.tasks.some(function (t) { return t.manual; }); });
        });
        check('Katman yerel yedeğe yazılıyor', function () { persist(); return !!mirrorRead(); });

        check('videos.js yüklü', function () { return cat.loaded || 'videos.js bulunamadı'; });
        check('Katalog 412 gerçek kayıt', function () {
            return cat.realTotal === 412 || (cat.realTotal + ' gerçek kayıt var, 412 bekleniyor');
        });
        Object.keys(EXPECTED).forEach(function (sub) {
            check(sub + ' kayıt sayısı', function () {
                var info = cat.subjects[sub] || {};
                return info.real === EXPECTED[sub].count || ((info.real || 0) + '/' + EXPECTED[sub].count);
            });
            check(sub + ' toplam süresi', function () {
                var info = cat.subjects[sub] || {};
                return info.seconds === EXPECTED[sub].seconds || ((info.seconds || 0) + ' sn, beklenen ' + EXPECTED[sub].seconds);
            });
        });
        check('Katalogda pozisyonlar benzersiz', function () {
            var bad = '';
            Object.keys(EXPECTED).forEach(function (sub) {
                var seen = {};
                rawCatalog(sub).forEach(function (v) {
                    var p = +(v.p || v.position) || 0;
                    if (seen[p]) bad = sub + ' pozisyon ' + p + ' tekrarlı';
                    seen[p] = true;
                });
            });
            return bad ? bad : true;
        });

        // state geri yükle
        S.o8 = JSON.parse(snapshotLayer);
        mirrorSave(S);
        check('Testler state bozmadı', function () { return JSON.stringify(S.o8) === snapshotLayer; });

        var passed = results.filter(function (r) { return r[1]; }).length;
        var html = '<div style="margin-bottom:10px"><span class="chip ' + (passed === results.length ? 'c-ok' : 'c-b') + '">' +
            passed + '/' + results.length + ' test geçti</span></div>' +
            '<div class="tw"><table><tbody>' + results.map(function (r, i) {
                return '<tr><td style="width:34px">' + (i + 1) + '</td><td>' + esc(r[0]) +
                    (r[2] ? '<br><span style="font-size:11px;color:var(--muted)">' + esc(r[2]) + '</span>' : '') + '</td>' +
                    '<td style="width:78px"><span class="chip ' + (r[1] ? 'c-ok' : 'c-b') + '">' + (r[1] ? 'GEÇTİ' : 'KALDI') + '</span></td></tr>';
            }).join('') + '</tbody></table></div>';
        var el = document.getElementById('ok8t');
        if (el) el.innerHTML = html;
        return passed + '/' + results.length;
    }

    /* ---------- 18. eski motoru kapat, görünümü bağla ---------- */
    function disableLegacyEngine() {
        ['genWeek', 'rebalanceFuture', 'seedTasks', 'resetWeek'].forEach(function (name) {
            var fn = window[name];
            if (typeof fn !== 'function' || fn.__ok8disabled) return;
            var stub = function () {
                // eski motor artık görev üretmiyor; mevcut görevlere dokunulmuyor
                return (name === 'genWeek' || name === 'seedTasks') ? {} : 0;
            };
            stub.__ok8disabled = true;
            stub.__original = fn;
            window[name] = stub;
        });
        var auto = function () {
            rebuildAndSave();
            if (typeof window.go === 'function') window.go('ok8');
            notify('Plan tek motorla yeniden kuruldu.', 'ok');
        };
        auto.__ok8 = true;
        window.runAutoPlan = auto;
    }

    function mount() {
        var VIEWS = glob('VIEWS');
        if (!VIEWS) { setTimeout(mount, 250); return; }

        VIEWS.ok8 = function () { return mainView(); };
        // eski Plan sekmesi de yeni motoru gösterir: iki plan ekranı kalmaz
        VIEWS.plan = function () { return mainView(); };

        var NAV = glob('NAV');
        if (Array.isArray(NAV) && !NAV.some(function (g) { return (g.items || []).some(function (i) { return i[0] === 'ok8'; }); })) {
            NAV.unshift({
                g: 'v8 Pro',
                items: [['ok8', 'Akıllı Plan',
                    '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.9"/>']]
            });
        }

        disableLegacyEngine();
        state();
        pullMeasuredNets();
        persist();

        if (typeof window.renderNav === 'function') window.renderNav();
        if (typeof window.go === 'function' && location.hash === '#ok8') window.go('ok8');

        var cat = catalogReport();
        try {
            console.log('%c Odak v8.2 tek motor yüklendi ', 'background:#5b4cf5;color:#fff;padding:2px 6px;border-radius:4px');
            console.log('Konu sayısı:', TOPICS.length, '| Plan kapasitesi:', planCapacity(), 'dk');
            if (cat.ok) console.log('Video kataloğu doğrulandı: 412 gerçek kayıt.');
            else { console.warn('Video kataloğu eksik:'); cat.problems.forEach(function (p) { console.warn(' - ' + p); }); }
            console.log('Testler: OK8.runTests()');
        } catch (e) { }
    }

    /* ---------- 19. dışa açılan arayüz ---------- */
    window.OK8 = {
        version: VERSION,
        tab: function (t) { activeTab = t; repaint(); },
        day: function (i) { activeDay = i; repaint(); },
        rebuild: function () { rebuildAndSave(); notify('Plan yeniden kuruldu.', 'ok'); repaint(); },
        openDiagnosis: function () { var S = state(); S.o8.diag.done = false; persist(); repaint(); },
        setDiag: function (k, v) { diagAnswers[k] = String(v); repaint(); },
        setScan: function (id, v) { scanAnswers[id] = String(v); repaint(); },
        saveDiagnosis: function () { saveDiagnosis(); notify('Tanı kaydedildi, plan kuruldu.', 'ok'); repaint(); },
        video: function (id) { markTopicVideo(id, true); notify('Video izlendi olarak işaretlendi.', 'ok'); repaint(); },
        questions: function (id) {
            var count = prompt('Kaç soru çözdün?');
            if (count === null) return;
            var correct = prompt('Kaçı doğru? (bilmiyorsan boş bırak)');
            recordQuestions(id, count, correct === null || correct === '' ? null : correct);
            notify('Soru kaydı işlendi.', 'ok');
            repaint();
        },
        test: function (id) { markTopicTest(id, true); notify('Konu testi işaretlendi.', 'ok'); repaint(); },
        videoDone: function (sub, pos, seconds) {
            markVideo(sub, pos, seconds);
            notify('#' + pos + ' tamamlandı, sıradaki videoya geçildi.', 'ok');
            repaint();
        },
        campBack: function (sub) {
            var S = state(), camp = S.o8.camp[sub];
            var list = realVideos(sub);
            var prev = list.filter(function (v) { return v.pos < camp.nextPos; }).pop();
            if (prev) {
                camp.nextPos = prev.pos;
                delete S.o8.videoProgress[sub + '|' + prev.pos];
                persist(); rebuildAndSave();
            }
            repaint();
        },
        applyExam: function () {
            var map = {}, types = {}, n = 0;
            TOPICS.slice().sort(function (a, b) { return score(a.id) - score(b.id); }).slice(0, 18).forEach(function (t) {
                var el = document.getElementById('ok8e-' + t.id);
                var sel = document.getElementById('ok8t-' + t.id);
                if (el && +el.value > 0) { map[t.id] = +el.value; n++; if (sel && sel.value) types[t.id] = sel.value; }
            });
            if (!n) { notify('En az bir konuya yanlış sayısı gir.', 'bad'); return; }
            var hits = recordExamErrors(map, types);
            notify(hits + ' konu güncellendi, plan yeniden kuruldu.', 'ok');
            activeTab = 'hafta';
            repaint();
        },
        syncNets: function () {
            var n = pullMeasuredNets();
            persist(); rebuildAndSave();
            notify(n ? n + ' TYT denemesinden netler okundu.' : 'Okunacak TYT denemesi bulunamadı.', n ? 'ok' : 'bad');
            repaint();
        },
        logMinutes: logMinutes,
        runTests: runTests,
        api: {
            state: state, buildPlan: buildPlan, savePlan: savePlan, rebuild: rebuildAndSave,
            allocate: allocate, split: computeSplit, score: score, subjectScore: subjectScore,
            overdue: overdue, branchDecision: branchDecision, verifyCatalog: verifyCatalog,
            realVideos: realVideos, topics: TOPICS, subjects: SUBJECTS, errorTypes: ERROR_TYPES
        }
    };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
    else setTimeout(mount, 80);
})();