/* ============================================================
   SMALL STORAGE HELPER (localStorage with safe fallback — only
   used for lightweight UI preferences; all learning progress
   stays in-memory only, same as the original demo)
   ============================================================ */
const ls = {
    get(key, fallback) {
        try { const v = localStorage.getItem(key); return v === null ? fallback : JSON.parse(v); }
        catch (e) { return fallback; }
    },
    set(key, value) {
        try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* ignore */ }
    }
};

/* ============================================================
   GLOBAL STATE (learning progress is in-memory only — resets on
   page reload since this is a static front-end demo with no
   backend/database. A few UI preferences persist via localStorage.)
   ============================================================ */
const state = {
    loggedIn: false,
    name: '',
    grade: '',
    streak: ls.get('by_streak', 0),
    markedToday: ls.get('by_marked_date', '') === new Date().toISOString().slice(0, 10),
    points: ls.get('by_points', 0),
    mistakes: [],      // {question, chosen, correct}
    quizAnswered: {},  // questionIndex -> true
    quizCorrectCount: 0,
    flashcardIndex: 0,
    flashcardFlipped: false,
    flashcardsSeen: new Set(),
    badgesUnlocked: new Set(ls.get('by_badges', [])),

    // --- UI preferences (persisted) ---
    theme: ls.get('by_theme', 'dark'),
    fontScale: ls.get('by_font', 1),
    lang: ls.get('by_lang', 'uz'),
    onboardingSeen: ls.get('by_onboarding_seen', false),

    // --- favorites / progress (persisted) ---
    bookmarks: new Set(ls.get('by_bookmarks', [])),      // "subjIdx:topicIdx"
    topicDone: new Set(ls.get('by_topic_done', [])),      // "subjIdx:topicIdx"
    quizHistory: ls.get('by_quiz_history', []),           // [{date, correct, total}]

    // --- timer ---
    timerSeconds: 20 * 60,
    timerTotalSeconds: 20 * 60,
    timerRunning: false,
    timerInterval: null,
    timerFinished: false,

    // --- flashcard spaced repetition (Leitner-style boxes 0..3) ---
    fcBoxes: {},        // cardIndex -> box level (0 = new/hard, 3 = mastered)
    fcOrder: [],         // current review order of card indices

    // --- extra features state (persisted) ---
    videoProgress: ls.get('by_video_progress', {}),      // "subjIdx:topicIdx" -> percent
    topicComments: ls.get('by_topic_comments', {}),       // "subjIdx:topicIdx" -> [{text,date}]
};

/* ============================================================
   DATA
   ============================================================ */
const subjects = [
    {
        name: "Matematika", count: "240 dars", color: "#2C6FA6",
        topics: ["Kvadrat tenglamalar", "Pifagor teoremasi", "Foizlar", "Funksiyalar"]
    },
    {
        name: "Fizika", count: "180 dars", color: "#2AA89E",
        topics: ["Nyuton qonunlari", "Elektr zanjiri", "Optika", "Termodinamika"]
    },
    {
        name: "Kimyo", count: "150 dars", color: "#C15A2E",
        topics: ["Davriy jadval", "Kislotalar", "Ximiyaviy bog'lanish", "Mollar"]
    },
    {
        name: "Ona tili", count: "200 dars", color: "#8E6BB0",
        topics: ["Gap bo'laklari", "Punktuatsiya", "Matn turlari", "Fonetika"]
    },
    {
        name: "Tarix", count: "130 dars", color: "#B0954E",
        topics: ["Amir Temur davri", "Mustaqillik yillari", "Jahon urushlari", "Qadimgi Sharq"]
    },
    {
        name: "Ingliz tili", count: "260 dars", color: "#4E8FB0",
        topics: ["Present Simple", "Irregular Verbs", "Conditionals", "Essay Writing"]
    },
];

const quizQuestions = [
    { subject: "Matematika", q: "3x + 7 = 22 bo'lsa, x nechaga teng?", options: ["3", "5", "7", "9"], correct: 1, difficulty: "oson" },
    { subject: "Fizika", q: "Suyuqlik bosimi qaysi qonun bilan ifodalanadi?", options: ["Om qonuni", "Paskal qonuni", "Nyuton II qonuni", "Bойl-Mariott qonuni"], correct: 1, difficulty: "orta" },
    { subject: "Kimyo", q: "Suvning ximiyaviy formulasi qaysi?", options: ["CO2", "NaCl", "H2O", "O2"], correct: 2, difficulty: "oson" },
    { subject: "Ona tili", q: "\"Kitob\" so'zi qaysi gap bo'lagi bo'la oladi?", options: ["Faqat ega", "Faqat kesim", "Ega yoki to'ldiruvchi", "Ravish"], correct: 2, difficulty: "orta" },
    { subject: "Matematika", q: "Kvadrat tenglama x² - 5x + 6 = 0 ning ildizlari yig'indisi nechaga teng?", options: ["4", "5", "6", "-5"], correct: 1, difficulty: "qiyin" },
    { subject: "Fizika", q: "Yorug'likning vakuumdagi tezligi taxminan nechaga teng?", options: ["3×10⁵ km/s", "3×10⁸ m/s", "300 km/s", "3×10⁸ km/s"], correct: 1, difficulty: "qiyin" },
    { subject: "Tarix", q: "O'zbekiston qachon mustaqillikka erishdi?", options: ["1990", "1991", "1992", "1989"], correct: 1, difficulty: "oson" },
    { subject: "Ingliz tili", q: "Which sentence uses Present Simple correctly?", options: ["She play tennis.", "She playing tennis.", "She plays tennis.", "She played tennis now."], correct: 2, difficulty: "oson" },
];

const flashcards = [
    { tag: "MATEMATIKA", front: "Pifagor teoremasi", back: "a² + b² = c² (to'g'ri burchakli uchburchakda)" },
    { tag: "MATEMATIKA", front: "Doira maydoni", back: "S = πr²" },
    { tag: "FIZIKA", front: "Om qonuni", back: "I = U / R" },
    { tag: "FIZIKA", front: "Tezlik formulasi", back: "v = s / t" },
    { tag: "KIMYO", front: "Avogadro soni", back: "N = 6.022 × 10²³" },
    { tag: "ONA TILI", front: "Sinonim", back: "Ma'nosi bir xil yoki yaqin bo'lgan so'zlar" },
    { tag: "TARIX", front: "Mustaqillik yili", back: "1991-yil 1-sentabr" },
    { tag: "INGLIZ TILI", front: "Present Simple", back: "Doimiy va odatiy harakatlar uchun: I play, she plays" },
];

const leaderboardFriends = [
    { name: "Madina", points: 340 },
    { name: "Jasur", points: 295 },
    { name: "Dilnoza", points: 260 },
    { name: "Sardor", points: 210 },
];

const teacherRows = [
    { name: "Anvar Q.", tests: 14, avg: "91%" },
    { name: "Malika R.", tests: 12, avg: "87%" },
    { name: "Bekzod T.", tests: 9, avg: "76%" },
    { name: "Kamola S.", tests: 15, avg: "94%" },
];

const badgeDefs = [
    { id: 'first', icon: '🌱', name: 'Birinchi qadam', desc: '1 kunlik olov', check: () => state.streak >= 1 },
    { id: 'streak3', icon: '🔥', name: '3 kunlik olov', desc: '3 kun ketma-ket', check: () => state.streak >= 3 },
    { id: 'streak7', icon: '🚀', name: '7 kunlik olov', desc: '7 kun ketma-ket', check: () => state.streak >= 7 },
    { id: 'quizmaster', icon: '🏆', name: 'Test ustasi', desc: 'Testda xatosiz natija', check: () => Object.keys(state.quizAnswered).length === quizQuestions.length && state.mistakes.length === 0 },
    { id: 'flash', icon: '📚', name: 'Bilimdon', desc: 'Barcha flashcardlarni ko\'rish', check: () => state.flashcardsSeen.size >= flashcards.length },
];

/* ============================================================
   I18N — lightweight interface translation (uz / ru / kaa).
   Covers navigation and the main headings/CTAs; quiz questions,
   flashcards, and subject content stay in Uzbek since they are
   the actual curriculum content, not interface chrome.
   ============================================================ */
const i18n = {
    uz: {
        'nav.home': 'Bosh sahifa', 'nav.subjects': 'Fanlar', 'nav.tests': 'Testlar',
        'nav.flashcard': 'Flashcard', 'nav.rating': 'Reyting', 'nav.cabinet': 'Kabinet', 'nav.login': 'Kirish',
        'nav.more': "Ko'proq",
        'i18n-hero-eyebrow': "DTM'ga tayyorgarlik &middot; 5–11-sinf",
        'i18n-hero-title': 'Bilim — <span style="color:#C15A2E;">naqsh kabi</span>,<br> qadamma-qadam to\'qiladi.',
        'i18n-hero-sub': "Har bir fan — o'zining rangi, har bir mavzu — o'zining o'rni bor. Video darslar, testlar va shaxsiy statistika bitta joyda, o'zbek tilida.",
        'i18n-cta-register': "Ro'yxatdan o'tish", 'i18n-cta-demo': 'Demo testni yechish',
        'i18n-stat-students': "faol o'quvchi", 'i18n-stat-lessons': 'video dars', 'i18n-stat-dtm': "DTM natijasi o'sdi",
        'i18n-streak-eyebrow': 'Kunlik reja',
        'i18n-why-eyebrow': "Nima uchun Bilim Yo'li", 'i18n-why-title': 'Uch ustun ustida qurilgan',
        'i18n-feat1-title': 'Video darslar', 'i18n-feat2-title': 'DTM formatidagi testlar', 'i18n-feat3-title': 'Shaxsiy statistika',
        'i18n-help-eyebrow': 'Yordam kerakmi?', 'i18n-help-title': 'Oddiy yordamchi bilan suhbat',
        'i18n-subjects-title': 'Mavzular va offline yuklab olish',
        'i18n-test-eyebrow': 'Bilimingizni tekshiring', 'i18n-test-title': 'Aralash test &middot; 4 savol',
        'i18n-mistakes-title': "📕 Xato daftari",
        'i18n-flash-eyebrow': 'Tez takrorlash', 'i18n-flash-title': 'Flashcard rejimi',
        'i18n-leaderboard-eyebrow': 'Haftalik natija', 'i18n-leaderboard-title': "Do'stlar reytingi",
        'i18n-badges-eyebrow': 'Yutuqlar', 'i18n-badges-title': 'Nishonlaringiz',
        'i18n-kabinet-eyebrow': 'Kuzatuv panellari', 'i18n-kabinet-title': "Ota-ona va o'qituvchi kabineti",
        'i18n-login-title': "Ro'yxatdan o'tish",
    },
    ru: {
        'nav.home': 'Главная', 'nav.subjects': 'Предметы', 'nav.tests': 'Тесты',
        'nav.flashcard': 'Флеш-карты', 'nav.rating': 'Рейтинг', 'nav.cabinet': 'Кабинет', 'nav.login': 'Войти',
        'nav.more': 'Ещё',
        'i18n-hero-eyebrow': 'Подготовка к ДТМ &middot; 5–11 классы',
        'i18n-hero-title': 'Знание — <span style="color:#C15A2E;">как узор</span>,<br> сплетается шаг за шагом.',
        'i18n-hero-sub': 'У каждого предмета — свой цвет, у каждой темы — своё место. Видеоуроки, тесты и личная статистика в одном месте.',
        'i18n-cta-register': 'Зарегистрироваться', 'i18n-cta-demo': 'Пройти демо-тест',
        'i18n-stat-students': 'активных учеников', 'i18n-stat-lessons': 'видеоуроков', 'i18n-stat-dtm': 'рост результатов ДТМ',
        'i18n-streak-eyebrow': 'Дневной план',
        'i18n-why-eyebrow': 'Почему Bilim Yo\'li', 'i18n-why-title': 'Построено на трёх столпах',
        'i18n-feat1-title': 'Видеоуроки', 'i18n-feat2-title': 'Тесты в формате ДТМ', 'i18n-feat3-title': 'Личная статистика',
        'i18n-help-eyebrow': 'Нужна помощь?', 'i18n-help-title': 'Чат с простым помощником',
        'i18n-subjects-title': 'Темы и офлайн-загрузка',
        'i18n-test-eyebrow': 'Проверьте свои знания', 'i18n-test-title': 'Смешанный тест &middot; 4 вопроса',
        'i18n-mistakes-title': '📕 Тетрадь ошибок',
        'i18n-flash-eyebrow': 'Быстрое повторение', 'i18n-flash-title': 'Режим флеш-карт',
        'i18n-leaderboard-eyebrow': 'Результаты недели', 'i18n-leaderboard-title': 'Рейтинг друзей',
        'i18n-badges-eyebrow': 'Достижения', 'i18n-badges-title': 'Ваши значки',
        'i18n-kabinet-eyebrow': 'Панели наблюдения', 'i18n-kabinet-title': 'Кабинет родителя и учителя',
        'i18n-login-title': 'Регистрация',
    },
    kaa: {
        'nav.home': 'Bas bet', 'nav.subjects': 'Pánler', 'nav.tests': 'Testler',
        'nav.flashcard': 'Flesh-kartalar', 'nav.rating': 'Reyting', 'nav.cabinet': 'Kabinet', 'nav.login': 'Kiriw',
        'nav.more': "Kóbirek",
        'i18n-hero-eyebrow': "DTM'ge tayarlıq &middot; 5–11-klass",
        'i18n-hero-title': 'Bilim — <span style="color:#C15A2E;">nag\'ıs sıyaqlı</span>,<br> qádemme-qádem to\'qıladı.',
        'i18n-hero-sub': "Ár bir pán — óz reńi, ár bir tema — óz ornı bar. Video sabaqlar, testler hám shaxsiy statistika bir jerde.",
        'i18n-cta-register': "Dizimnen ótiw", 'i18n-cta-demo': 'Demo testti sheshiw',
        'i18n-stat-students': "belsendi oqıwshı", 'i18n-stat-lessons': 'video sabaq', 'i18n-stat-dtm': "DTM nátiyjesi ósti",
        'i18n-streak-eyebrow': 'Kúnlik reja',
        'i18n-why-eyebrow': "Nege Bilim Jolı", 'i18n-why-title': 'Úsh baǵana negizinde qurılǵan',
        'i18n-feat1-title': 'Video sabaqlar', 'i18n-feat2-title': 'DTM formatındaǵı testler', 'i18n-feat3-title': 'Shaxsiy statistika',
        'i18n-help-eyebrow': 'Járdem kerekpe?', 'i18n-help-title': 'Ápiwayı járdemshi menen sóylesiw',
        'i18n-subjects-title': 'Temalar hám oflayn júklew',
        'i18n-test-eyebrow': 'Bilimińizdi tekseriń', 'i18n-test-title': 'Aralas test &middot; 4 soraw',
        'i18n-mistakes-title': '📕 Qátelik depteri',
        'i18n-flash-eyebrow': 'Tez qaytalaw', 'i18n-flash-title': 'Flesh-karta rejimi',
        'i18n-leaderboard-eyebrow': 'Aptalıq nátiyje', 'i18n-leaderboard-title': 'Dostlar reytingi',
        'i18n-badges-eyebrow': 'Jetiskenlikler', 'i18n-badges-title': 'Belgilerińiz',
        'i18n-kabinet-eyebrow': 'Baqlaw panelleri', 'i18n-kabinet-title': "Ata-ana hám oqıtıwshı kabineti",
        'i18n-login-title': "Dizimnen ótiw",
    },
    en: {
        'nav.home': 'Home', 'nav.subjects': 'Subjects', 'nav.tests': 'Tests',
        'nav.flashcard': 'Flashcards', 'nav.rating': 'Rating', 'nav.cabinet': 'Cabinet', 'nav.login': 'Sign in',
        'nav.more': 'More',
        'i18n-hero-eyebrow': 'DTM exam prep &middot; grades 5–11',
        'i18n-hero-title': 'Knowledge — <span style="color:#C15A2E;">woven like a pattern</span>,<br> one step at a time.',
        'i18n-hero-sub': 'Every subject has its own color, every topic its own place. Video lessons, tests and personal statistics — all in one place.',
        'i18n-cta-register': 'Sign up', 'i18n-cta-demo': 'Try a demo test',
        'i18n-stat-students': 'active students', 'i18n-stat-lessons': 'video lessons', 'i18n-stat-dtm': 'DTM score growth',
        'i18n-streak-eyebrow': 'Daily plan',
        'i18n-why-eyebrow': "Why Bilim Yo'li", 'i18n-why-title': 'Built on three pillars',
        'i18n-feat1-title': 'Video lessons', 'i18n-feat2-title': 'DTM-format tests', 'i18n-feat3-title': 'Personal statistics',
        'i18n-help-eyebrow': 'Need help?', 'i18n-help-title': 'Chat with a simple assistant',
        'i18n-subjects-title': 'Subjects & offline downloads',
        'i18n-test-eyebrow': 'Test your knowledge', 'i18n-test-title': 'Mixed test &middot; 4 questions',
        'i18n-mistakes-title': '📕 Mistake notebook',
        'i18n-flash-eyebrow': 'Quick review', 'i18n-flash-title': 'Flashcard mode',
        'i18n-leaderboard-eyebrow': 'Weekly results', 'i18n-leaderboard-title': 'Friends rating',
        'i18n-badges-eyebrow': 'Achievements', 'i18n-badges-title': 'Your badges',
        'i18n-kabinet-eyebrow': 'Monitoring panels', 'i18n-kabinet-title': 'Parent & teacher cabinet',
        'i18n-login-title': 'Sign up',
    },
};

function applyLanguage(lang) {
    if (!i18n[lang]) lang = 'uz';
    state.lang = lang;
    ls.set('by_lang', lang);
    const dict = i18n[lang];
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.dataset.i18n;
        if (dict[key]) el.textContent = dict[key];
    });
    Object.keys(dict).forEach(key => {
        if (key.startsWith('i18n-')) {
            const el = document.getElementById(key);
            if (el) el.innerHTML = dict[key];
        }
    });
    document.querySelectorAll('.lang-btn').forEach(b => {
        const active = b.dataset.lang === lang;
        b.style.backgroundColor = active ? '#2AA89E' : 'var(--bg-card-alt)';
        b.style.color = active ? '#0B1220' : 'var(--text-primary)';
    });
}

/* ============================================================
   TOAST NOTIFICATIONS
   ============================================================ */
const toastContainer = document.getElementById('toast-container');
function showToast(message, icon = '🔔') {
    const el = document.createElement('div');
    el.className = 'toast-in rounded-xl px-4 py-3 text-sm font-medium flex items-center gap-2.5';
    el.style.backgroundColor = 'var(--bg-card)';
    el.style.color = 'var(--text-primary)';
    el.style.border = '1px solid var(--border-mid)';
    el.style.boxShadow = 'var(--shadow-soft)';
    el.innerHTML = `<span style="font-size:18px;">${icon}</span><span>${message}</span>`;
    toastContainer.appendChild(el);
    setTimeout(() => {
        el.style.transition = 'opacity .4s ease, transform .4s ease';
        el.style.opacity = '0';
        el.style.transform = 'translateX(30px)';
        setTimeout(() => el.remove(), 400);
    }, 3200);
}

/* ============================================================
   THEME + FONT SIZE
   ============================================================ */
function applyTheme(theme) {
    state.theme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    ls.set('by_theme', theme);
    const label = document.getElementById('theme-toggle-label');
    if (label) label.textContent = theme === 'dark' ? "🌙 Qorong'i rejim" : '☀️ Kunduzgi rejim';
}
document.getElementById('theme-toggle-btn').addEventListener('click', () => {
    applyTheme(state.theme === 'dark' ? 'light' : 'dark');
});

function applyFontScale(scale) {
    scale = Math.min(1.3, Math.max(0.85, scale));
    state.fontScale = scale;
    document.documentElement.style.setProperty('--font-scale', scale);
    ls.set('by_font', scale);
    const label = document.getElementById('font-size-label');
    if (label) label.textContent = Math.round(scale * 100) + '%';
}
document.getElementById('font-inc-btn').addEventListener('click', () => applyFontScale(state.fontScale + 0.05));
document.getElementById('font-dec-btn').addEventListener('click', () => applyFontScale(state.fontScale - 0.05));

document.querySelectorAll('.lang-btn').forEach(btn => {
    btn.addEventListener('click', () => applyLanguage(btn.dataset.lang));
});

/* settings panel toggle */
const settingsBtn = document.getElementById('settings-toggle-btn');
const settingsPanel = document.getElementById('settings-panel');
settingsBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    settingsPanel.classList.toggle('hidden');
});
document.addEventListener('click', (e) => {
    if (!settingsPanel.classList.contains('hidden') && !settingsPanel.contains(e.target) && e.target !== settingsBtn) {
        settingsPanel.classList.add('hidden');
    }
});

/* ============================================================
   SEARCH PANEL — searches subjects, topics, and flashcards
   ============================================================ */
const searchToggleBtn = document.getElementById('search-toggle-btn');
const searchPanel = document.getElementById('search-panel');
const searchInput = document.getElementById('search-input');
const searchResults = document.getElementById('search-results');
const searchCloseBtn = document.getElementById('search-close-btn');

function openSearch() {
    searchPanel.classList.remove('hidden');
    requestAnimationFrame(() => { searchPanel.style.opacity = '1'; });
    searchInput.focus();
}
function closeSearch() {
    searchPanel.style.opacity = '0';
    setTimeout(() => searchPanel.classList.add('hidden'), 200);
    searchInput.value = '';
    searchResults.innerHTML = '';
}
searchToggleBtn.addEventListener('click', () => {
    searchPanel.classList.contains('hidden') ? openSearch() : closeSearch();
});
searchCloseBtn.addEventListener('click', closeSearch);

function buildSearchIndex() {
    const items = [];
    subjects.forEach((s, si) => {
        items.push({ type: 'Fan', label: s.name, sub: s.count, subject: s.name, action: () => { currentSubjectIndex = si; switchTab('fanlar'); renderSubjectPills(); renderSubjectTopics(); } });
        s.topics.forEach((t, ti) => {
            items.push({ type: s.name, label: t, sub: 'Mavzu', subject: s.name, action: () => { currentSubjectIndex = si; switchTab('fanlar'); renderSubjectPills(); renderSubjectTopics(); } });
        });
    });
    flashcards.forEach((f, fi) => {
        items.push({ type: f.tag, label: f.front, sub: 'Flashcard', subject: f.tag, action: () => { jumpToFlashcard(fi); switchTab('flashcard'); } });
    });
    quizQuestions.forEach((q, qi) => {
        items.push({ type: q.subject, label: q.q, sub: 'Test savoli', subject: q.subject, difficulty: q.difficulty, action: () => { state.quizDifficultyFilter = 'hammasi'; ls.set('by_quiz_diff', 'hammasi'); styleDiffBtns(); switchTab('test'); renderQuiz(); } });
    });
    return items;
}
const searchIndex = buildSearchIndex();

/* subject filter chips (built dynamically since subjects come from data) */
const searchFilterRow = document.querySelector('.search-filter-chip[data-filtertype="subject"]').parentElement;
[...new Set(subjects.map(s => s.name))].forEach(name => {
    const btn = document.createElement('button');
    btn.className = 'search-filter-chip text-xs font-medium px-3 py-1.5 rounded-full';
    btn.dataset.filtertype = 'subject';
    btn.dataset.filterval = name;
    btn.textContent = name;
    searchFilterRow.appendChild(btn);
});

let searchSubjectFilter = 'hammasi';
let searchDifficultyFilter = 'hammasi';
function styleSearchChips() {
    document.querySelectorAll('.search-filter-chip').forEach(b => {
        const active = (b.dataset.filtertype === 'subject' && b.dataset.filterval === searchSubjectFilter)
            || (b.dataset.filtertype === 'difficulty' && b.dataset.filterval === searchDifficultyFilter);
        b.style.backgroundColor = active ? '#2AA89E' : 'var(--bg-card-alt)';
        b.style.color = active ? '#0B1220' : 'var(--text-primary)';
        b.style.border = '1px solid ' + (active ? '#2AA89E' : 'var(--border-mid)');
    });
}
document.querySelectorAll('.search-filter-chip').forEach(b => {
    b.addEventListener('click', () => {
        if (b.dataset.filtertype === 'subject') searchSubjectFilter = b.dataset.filterval;
        else searchDifficultyFilter = b.dataset.filterval;
        styleSearchChips();
        renderSearchResults(searchInput.value);
    });
});
styleSearchChips();

function renderSearchResults(query) {
    const q = query.trim().toLowerCase();
    searchResults.innerHTML = '';
    const filtersActive = searchSubjectFilter !== 'hammasi' || searchDifficultyFilter !== 'hammasi';
    if (!q && !filtersActive) return;
    let matches = searchIndex.filter(it => !q || it.label.toLowerCase().includes(q) || it.type.toLowerCase().includes(q));
    if (searchSubjectFilter !== 'hammasi') matches = matches.filter(it => it.subject === searchSubjectFilter);
    if (searchDifficultyFilter !== 'hammasi') matches = matches.filter(it => it.difficulty === searchDifficultyFilter);
    // forum threads are dynamic (added/edited at runtime), so search them live instead of via the static index
    if (!filtersActive && q && Array.isArray(state.forum)) {
        const forumMatches = state.forum
            .filter(t => t.question.toLowerCase().includes(q) || (t.tag || '').toLowerCase().includes(q))
            .map(t => ({
                type: t.tag || 'Forum', label: t.question, sub: 'Forum savoli',
                action: () => { switchTab('koproq'); showMorePanel('forum'); }
            }));
        matches = matches.concat(forumMatches);
    }
    matches = matches.slice(0, 20);
    if (matches.length === 0) {
        searchResults.innerHTML = `<p class="text-sm px-2 py-3" style="color:var(--text-45);">Hech narsa topilmadi.</p>`;
        return;
    }
    matches.forEach(m => {
        const row = document.createElement('button');
        row.className = 'text-left px-3 py-2.5 rounded-lg flex items-center justify-between gap-3';
        row.style.backgroundColor = 'var(--bg-card-alt)';
        row.innerHTML = `<span style="color:var(--text-primary); font-size:14px;">${m.label}</span><span style="color:var(--text-45); font-size:11px; font-family:'JetBrains Mono',monospace;">${m.type}${m.difficulty ? ' · ' + m.difficulty : ''}</span>`;
        row.addEventListener('click', () => { m.action(); closeSearch(); });
        searchResults.appendChild(row);
    });
}
searchInput.addEventListener('input', () => renderSearchResults(searchInput.value));

/* ============================================================
   BOOKMARKS / FAVORITES
   ============================================================ */
function bookmarkKey(si, ti) { return `${si}:${ti}`; }
function toggleBookmark(si, ti) {
    const key = bookmarkKey(si, ti);
    if (state.bookmarks.has(key)) { state.bookmarks.delete(key); showToast("Sevimlilardan olib tashlandi", '💔'); }
    else { state.bookmarks.add(key); showToast("Sevimlilarga qo'shildi!", '⭐'); }
    ls.set('by_bookmarks', [...state.bookmarks]);
    renderBookmarkBadge();
    renderSubjectTopics();
}
function renderBookmarkBadge() {
    const badge = document.getElementById('bookmark-badge');
    if (state.bookmarks.size > 0) { badge.textContent = state.bookmarks.size; badge.classList.remove('hidden'); }
    else badge.classList.add('hidden');
}
const bookmarksOverlay = document.getElementById('bookmarks-overlay');
const bookmarksList = document.getElementById('bookmarks-list');
document.getElementById('bookmarks-toggle-btn').addEventListener('click', () => {
    renderBookmarksList();
    bookmarksOverlay.classList.remove('hidden');
});
document.getElementById('bookmarks-close-btn').addEventListener('click', () => bookmarksOverlay.classList.add('hidden'));
bookmarksOverlay.addEventListener('click', (e) => { if (e.target === bookmarksOverlay) bookmarksOverlay.classList.add('hidden'); });

function renderBookmarksList() {
    bookmarksList.innerHTML = '';
    if (state.bookmarks.size === 0) {
        bookmarksList.innerHTML = `<p class="text-sm py-6 text-center" style="color:var(--text-45);">Hozircha sevimli mavzular yo'q. Fanlar bo'limida ⭐ belgisini bosing.</p>`;
        return;
    }
    [...state.bookmarks].forEach(key => {
        const [si, ti] = key.split(':').map(Number);
        const subj = subjects[si]; if (!subj) return;
        const topic = subj.topics[ti]; if (topic === undefined) return;
        const row = document.createElement('div');
        row.className = 'flex items-center justify-between px-3 py-3 rounded-xl';
        row.style.backgroundColor = 'var(--bg-card-alt)';
        row.innerHTML = `
      <div>
        <p style="color:var(--text-primary); font-weight:600; font-size:14px;">${topic}</p>
        <p style="color:var(--text-45); font-size:11px; font-family:'JetBrains Mono',monospace;">${subj.name}</p>
      </div>
      <button class="go-btn text-xs font-semibold px-3 py-1.5 rounded-full" style="background-color:rgba(42,168,158,0.15); color:#2AA89E;">O'tish →</button>
    `;
        row.querySelector('.go-btn').addEventListener('click', () => {
            currentSubjectIndex = si; switchTab('fanlar'); renderSubjectPills(); renderSubjectTopics();
            bookmarksOverlay.classList.add('hidden');
        });
        bookmarksList.appendChild(row);
    });
}

/* ============================================================
   ONBOARDING — 3-step intro for first-time visitors
   ============================================================ */
const onboardingSteps = [
    { icon: '📚', title: "Xush kelibsiz, Bilim Yo'liga!", text: "Video darslar, DTM formatidagi testlar va flashcardlar orqali bilimingizni mustahkamlang." },
    { icon: '🔥', title: 'Har kuni davom eting', text: "Kunlik olovni yoqib, streak saqlang va reytingda ko'tariling. Har topshiriq uchun ball to'planadi." },
    { icon: '⭐', title: "Sozlab oling", text: "Yuqori o'ng burchakdagi ⚙️ orqali til, shrift o'lchami va kunduzgi/qorong'i rejimni tanlashingiz mumkin." },
];
let onboardingStep = 0;
const onboardingOverlay = document.getElementById('onboarding-overlay');
const onboardingContent = document.getElementById('onboarding-content');
const onboardingDots = document.getElementById('onboarding-dots');
const onboardingNextBtn = document.getElementById('onboarding-next');
const onboardingSkipBtn = document.getElementById('onboarding-skip');

function renderOnboarding() {
    const step = onboardingSteps[onboardingStep];
    onboardingContent.innerHTML = `
    <p class="text-5xl mb-4">${step.icon}</p>
    <h3 class="text-2xl font-semibold mb-2" style="font-family:'Fraunces',serif; color:var(--text-primary);">${step.title}</h3>
    <p class="text-sm" style="color:var(--text-60);">${step.text}</p>
  `;
    onboardingDots.innerHTML = onboardingSteps.map((_, i) =>
        `<span style="width:${i === onboardingStep ? '22px' : '8px'}; height:8px; border-radius:999px; background-color:${i === onboardingStep ? '#2AA89E' : 'var(--border-strong)'}; display:inline-block; transition:all .3s ease;"></span>`
    ).join('');
    onboardingNextBtn.textContent = onboardingStep === onboardingSteps.length - 1 ? "Boshlash 🚀" : 'Keyingi →';
}
function closeOnboarding() {
    onboardingOverlay.classList.add('hidden');
    state.onboardingSeen = true;
    ls.set('by_onboarding_seen', true);
}
onboardingNextBtn.addEventListener('click', () => {
    if (onboardingStep === onboardingSteps.length - 1) { closeOnboarding(); return; }
    onboardingStep++;
    renderOnboarding();
});
onboardingSkipBtn.addEventListener('click', closeOnboarding);
function maybeShowOnboarding() {
    if (!state.onboardingSeen) {
        onboardingStep = 0;
        renderOnboarding();
        onboardingOverlay.classList.remove('hidden');
    }
}

/* ============================================================
   TAB NAVIGATION
   ============================================================ */
function switchTab(tab) {
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'));
    const target = document.getElementById('tab-' + tab);
    if (target) target.classList.remove('hidden');

    document.querySelectorAll('.tab-btn[data-tab]').forEach(btn => {
        if (btn.id === 'nav-login-btn') return;
        const active = btn.dataset.tab === tab;
        btn.style.backgroundColor = active ? 'rgba(42,168,158,0.15)' : 'transparent';
        btn.style.color = active ? 'var(--text-primary)' : 'var(--text-75)';
    });

    document.getElementById('mobile-nav').classList.add('hidden');
    const sp = document.getElementById('search-panel');
    if (sp && !sp.classList.contains('hidden')) { sp.style.opacity = '0'; setTimeout(() => sp.classList.add('hidden'), 200); }
    const stp = document.getElementById('settings-panel');
    if (stp) stp.classList.add('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (tab === 'kabinet' && !state.loggedIn) {
        switchTab('kirish');
        return;
    }
    if (tab === 'kabinet') renderKabParentReport();
}

document.addEventListener('click', (e) => {
    const btn = e.target.closest('.tab-btn[data-tab]');
    if (btn) switchTab(btn.dataset.tab);
});

document.getElementById('burger-btn').addEventListener('click', () => {
    const nav = document.getElementById('mobile-nav');
    nav.classList.toggle('hidden');
    nav.classList.toggle('flex');
});

/* ============================================================
   SUBJECT DIAL (home hero)
   ============================================================ */
const dialGroup = document.getElementById('dial-segments');
const dialLabel = document.getElementById('dial-label');
const dialSub = document.getElementById('dial-sub');
const cx = 200, cy = 200, rOuter = 188, rInner = 90;
const n = subjects.length;
const gap = 0.03;

function polar(r, angle) { return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)]; }
function describeArc(rOut, rIn, startAngle, endAngle) {
    const [x1, y1] = polar(rOut, startAngle), [x2, y2] = polar(rOut, endAngle);
    const [x3, y3] = polar(rIn, endAngle), [x4, y4] = polar(rIn, startAngle);
    const large = endAngle - startAngle > Math.PI ? 1 : 0;
    return `M${x1},${y1} A${rOut},${rOut} 0 ${large} 1 ${x2},${y2} L${x3},${y3} A${rIn},${rIn} 0 ${large} 0 ${x4},${y4} Z`;
}
subjects.forEach((s, i) => {
    const start = (i / n) * Math.PI * 2 - Math.PI / 2 + gap;
    const end = ((i + 1) / n) * Math.PI * 2 - Math.PI / 2 - gap;
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', describeArc(rOuter, rInner, start, end));
    path.setAttribute('fill', s.color);
    path.style.cursor = 'pointer';
    path.style.transition = 'opacity .3s ease';
    path.style.opacity = i === 0 ? '1' : '0.45';
    path.addEventListener('mouseenter', () => { if (path.style.opacity !== '1') path.style.opacity = '0.85'; });
    path.addEventListener('mouseleave', () => { if (!path.classList.contains('active')) path.style.opacity = '0.45'; });
    path.addEventListener('click', () => {
        document.querySelectorAll('#dial-segments path').forEach(p => { p.classList.remove('active'); p.style.opacity = '0.45'; });
        path.classList.add('active');
        path.style.opacity = '1';
        dialLabel.textContent = s.name;
        dialSub.textContent = s.count;
    });
    dialGroup.appendChild(path);
});

/* ============================================================
   COUNTERS (animated stats)
   ============================================================ */
const counters = document.querySelectorAll('.counter');
const counterObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
        if (entry.isIntersecting) {
            const el = entry.target;
            const target = parseInt(el.dataset.count, 10);
            let cur = 0;
            const step = Math.max(1, Math.round(target / 40));
            const tick = () => {
                cur += step;
                if (cur >= target) { el.textContent = target; return; }
                el.textContent = cur;
                requestAnimationFrame(tick);
            };
            tick();
            counterObserver.unobserve(el);
        }
    });
}, { threshold: 0.4 });
counters.forEach(c => counterObserver.observe(c));

/* ============================================================
   STREAK / KUNLIK REJA
   ============================================================ */
function renderStreak() {
    document.getElementById('streak-count').textContent = state.streak;
    document.getElementById('streak-count-pill').textContent = state.streak;
    document.getElementById('kab-streak').textContent = state.streak;
    const msg = document.getElementById('streak-msg');
    const btn = document.getElementById('mark-day-btn');
    if (state.markedToday) {
        msg.textContent = "Bugungi mavzu belgilandi. Ertaga yana kelib olovni davom ettiring!";
        btn.textContent = "✓ Bugun belgilandi";
        btn.style.opacity = '0.5';
        btn.style.cursor = 'default';
    } else {
        msg.textContent = state.streak > 0 ? "Olovni o'chirmang — bugungi mavzuni belgilang!" : "Bugungi mavzuni tugatib, olovni yoqing!";
        btn.textContent = "Bugungi mavzuni belgilash";
        btn.style.opacity = '1';
        btn.style.cursor = 'pointer';
    }
}
document.getElementById('mark-day-btn').addEventListener('click', () => {
    if (state.markedToday) return;
    state.streak += 1;
    state.markedToday = true;
    state.points += 5;
    ls.set('by_marked_date', new Date().toISOString().slice(0, 10));
    renderStreak();
    renderBadges();
    renderLeaderboard();
    renderTree();
});
renderStreak();

/* ============================================================
   FANLAR TAB — subject pills + topics with offline download
   ============================================================ */
const subjectPillsEl = document.getElementById('subject-pills');
const subjectTopicsEl = document.getElementById('subject-topics');
let currentSubjectIndex = 0;

function subjectProgress(si) {
    const s = subjects[si];
    const done = s.topics.filter((_, ti) => state.topicDone.has(bookmarkKey(si, ti))).length;
    return Math.round((done / s.topics.length) * 100);
}

function renderSubjectPills() {
    subjectPillsEl.innerHTML = '';
    subjects.forEach((s, i) => {
        const pill = document.createElement('button');
        pill.textContent = s.name;
        pill.className = 'px-4 py-2 rounded-full text-sm font-medium transition-colors duration-200';
        pill.style.backgroundColor = i === currentSubjectIndex ? s.color : 'var(--border-faint)';
        pill.style.color = i === currentSubjectIndex ? '#0B1220' : 'var(--text-primary)';
        pill.addEventListener('click', () => { currentSubjectIndex = i; renderSubjectPills(); renderSubjectTopics(); });
        subjectPillsEl.appendChild(pill);
    });
    renderSubjectProgress();
}

function renderSubjectProgress() {
    const pct = subjectProgress(currentSubjectIndex);
    document.getElementById('subject-progress-fill').style.width = pct + '%';
    document.getElementById('subject-progress-pct').textContent = pct + '%';
    document.getElementById('subject-progress-fill').style.backgroundColor = subjects[currentSubjectIndex].color;
}

function renderSubjectTopics() {
    subjectTopicsEl.innerHTML = '';
    const s = subjects[currentSubjectIndex];
    s.topics.forEach((topic, idx) => {
        const key = bookmarkKey(currentSubjectIndex, idx);
        const isBookmarked = state.bookmarks.has(key);
        const isDone = state.topicDone.has(key);
        const card = document.createElement('div');
        card.className = 'anim-in rounded-xl p-5';
        card.style.backgroundColor = 'var(--bg-card)';
        card.style.border = isDone ? '1px solid rgba(42,168,158,0.4)' : '1px solid var(--border-subtle)';
        card.innerHTML = `
      <div class="flex items-center justify-between gap-4">
        <div class="flex items-start gap-3">
          <button class="done-btn mt-0.5 flex-shrink-0 w-5 h-5 rounded-md flex items-center justify-center text-xs"
            style="border:1.5px solid ${isDone ? '#2AA89E' : 'var(--border-strong)'}; background-color:${isDone ? '#2AA89E' : 'transparent'}; color:#0B1220;" title="Tugatdim">${isDone ? '✓' : ''}</button>
          <div>
            <p style="color:var(--text-primary); font-weight:600;">${topic}</p>
            <p style="color:var(--text-45); font-size:12px; font-family:'JetBrains Mono',monospace;" class="mt-1">${s.name} &middot; ${8 + idx} daq</p>
          </div>
        </div>
        <div class="flex items-center gap-2 flex-shrink-0">
          <button class="comment-btn text-xs font-semibold px-3 py-2 rounded-full whitespace-nowrap" style="background-color:var(--bg-card-alt); color:var(--text-60); border:1px solid var(--border-mid);">💬 <span class="comment-count-label">0</span></button>
          <button class="bookmark-star text-xl" title="Sevimlilarga qo'shish" style="color:${isBookmarked ? '#F2A15C' : 'var(--text-40)'};">${isBookmarked ? '★' : '☆'}</button>
          <button class="dl-btn text-xs font-semibold px-3 py-2 rounded-full whitespace-nowrap" style="background-color:rgba(42,168,158,0.15); color:#2AA89E; border:1px solid rgba(42,168,158,0.3);">Offline yuklash</button>
        </div>
      </div>
      <div class="comment-section hidden mt-4 pt-4" style="border-top:1px solid var(--border-subtle);">
        <div class="flex items-center gap-2 mb-3">
          <input type="text" class="comment-input flex-1 px-3 py-2 rounded-lg text-sm outline-none" placeholder="Fikringizni yozing..." style="background-color:var(--bg-card-alt); border:1px solid var(--border-mid); color:var(--text-primary);">
          <button class="comment-send-btn text-xs font-semibold px-3 py-2 rounded-lg whitespace-nowrap" style="background-color:#2AA89E; color:#0B1220;">Yuborish</button>
        </div>
        <div class="comment-list flex flex-col gap-2"></div>
      </div>
    `;
        card.querySelector('.done-btn').addEventListener('click', () => {
            if (state.topicDone.has(key)) state.topicDone.delete(key);
            else { state.topicDone.add(key); showToast('Mavzu tugatilgan deb belgilandi!', '✅'); }
            ls.set('by_topic_done', [...state.topicDone]);
            renderSubjectTopics();
            renderSubjectProgress();
        });
        card.querySelector('.bookmark-star').addEventListener('click', () => toggleBookmark(currentSubjectIndex, idx));
        card.appendChild(videoProgressBlock(currentSubjectIndex, idx));
        wireTopicComments(card, key);
        const dlBtn = card.querySelector('.dl-btn');
        dlBtn.addEventListener('click', () => {
            if (dlBtn.dataset.done) return;
            dlBtn.textContent = 'Yuklanmoqda...';
            dlBtn.style.opacity = '0.6';
            setTimeout(() => {
                dlBtn.textContent = '✓ Yuklandi';
                dlBtn.style.backgroundColor = 'rgba(42,168,158,0.35)';
                dlBtn.style.opacity = '1';
                dlBtn.dataset.done = '1';
                showToast(`"${topic}" offline saqlandi`, '📥');
            }, 900);
        });
        subjectTopicsEl.appendChild(card);
    });
    renderSubjectProgress();
}
renderSubjectPills();
renderSubjectTopics();

/* ============================================================
   VIDEO PROGRESS TRACKING (per topic)
   ============================================================ */
/* ============================================================
   TOPIC COMMENTS (per-topic discussion, stored locally)
   ============================================================ */
function wireTopicComments(card, key) {
    const list = state.topicComments[key] || [];
    const countLabel = card.querySelector('.comment-count-label');
    countLabel.textContent = list.length;
    const section = card.querySelector('.comment-section');
    const commentList = card.querySelector('.comment-list');
    function renderList() {
        const items = state.topicComments[key] || [];
        commentList.innerHTML = items.length === 0
            ? `<p class="text-xs" style="color:var(--text-45);">Hali izoh yo'q. Birinchi bo'lib yozing!</p>`
            : '';
        items.forEach((c) => {
            const row = document.createElement('div');
            row.className = 'rounded-lg px-3 py-2 text-sm';
            row.style.backgroundColor = 'var(--bg-card-alt)';
            row.innerHTML = `<span style="color:var(--text-primary);">${c.text}</span> <span class="text-[10px]" style="color:var(--text-40);">&middot; ${c.date}</span>`;
            commentList.appendChild(row);
        });
    }
    card.querySelector('.comment-btn').addEventListener('click', () => {
        section.classList.toggle('hidden');
        if (!section.classList.contains('hidden')) renderList();
    });
    const input = card.querySelector('.comment-input');
    const send = () => {
        if (!input.value.trim()) return;
        if (!state.topicComments[key]) state.topicComments[key] = [];
        state.topicComments[key].push({ text: input.value.trim(), date: new Date().toLocaleDateString('uz-UZ') });
        ls.set('by_topic_comments', state.topicComments);
        input.value = '';
        renderList();
        countLabel.textContent = state.topicComments[key].length;
    };
    card.querySelector('.comment-send-btn').addEventListener('click', send);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
}

function videoProgressBlock(subjIdx, topicIdx) {
    const key = subjIdx + ':' + topicIdx;
    const pct = state.videoProgress[key] || 0;
    const wrap = document.createElement('div');
    wrap.className = 'mt-3';
    wrap.innerHTML = `
      <div class="flex items-center justify-between mb-1">
        <span class="text-[11px]" style="color:var(--text-45); font-family:'JetBrains Mono',monospace;">🎥 Video dars</span>
        <span class="text-[11px] video-pct" style="color:var(--text-45); font-family:'JetBrains Mono',monospace;">${pct}%</span>
      </div>
      <div class="progress-track h-1.5 mb-2">
        <div class="progress-fill h-full video-fill" style="width:${pct}%; background-color:#C15A2E;"></div>
      </div>
      <button class="video-progress-btn text-xs font-semibold px-3 py-1.5 rounded-full"
        style="background-color:rgba(193,90,46,0.15); color:#C15A2E; border:1px solid rgba(193,90,46,0.3);">
        ${pct === 0 ? "▶️ Videoni tomosha qilish" : pct >= 100 ? "✓ Tomosha qilingan — qayta ko'rish" : "▶️ Davom ettirish"}
      </button>
    `;
    const btn = wrap.querySelector('.video-progress-btn');
    btn.addEventListener('click', () => openVideoModal(subjIdx, topicIdx, wrap));
    return wrap;
}

/* ============================================================
   HAQIQIY VIDEO PLEER — YouTube IFrame API bilan
   ============================================================ */
let ytPlayer = null;
let ytApiReady = false;
let ytPollInterval = null;
window.onYouTubeIframeAPIReady = function () { ytApiReady = true; };
// Namunaviy ochiq (Khan Academy) video — real backend ulanganda har mavzu uchun
// o'z video ID sini shu joyga qo'yish mumkin.
const DEMO_VIDEO_ID = 'IWigvJcCAJ0';
function openVideoModal(subjIdx, topicIdx, progressWrapEl) {
    const overlay = document.getElementById('video-modal-overlay');
    const subj = subjects[subjIdx];
    const topic = subj.topics[topicIdx];
    document.getElementById('video-modal-subject').textContent = subj.name;
    document.getElementById('video-modal-title').textContent = topic;
    overlay.classList.remove('hidden');

    const key = subjIdx + ':' + topicIdx;
    const finish = () => {
        state.videoProgress[key] = 100;
        ls.set('by_video_progress', state.videoProgress);
        if (progressWrapEl) {
            progressWrapEl.querySelector('.video-pct').textContent = '100%';
            progressWrapEl.querySelector('.video-fill').style.width = '100%';
            progressWrapEl.querySelector('.video-progress-btn').textContent = "✓ Tomosha qilingan — qayta ko'rish";
        }
        showToast('Video dars tugatildi!', '🎬');
        markMissionDone('video');
    };
    const updateProgressFromPlayer = () => {
        if (!ytPlayer || typeof ytPlayer.getDuration !== 'function') return;
        const dur = ytPlayer.getDuration();
        const cur = ytPlayer.getCurrentTime();
        if (!dur) return;
        const pct = Math.min(100, Math.round((cur / dur) * 100));
        if (pct > (state.videoProgress[key] || 0)) {
            state.videoProgress[key] = pct;
            ls.set('by_video_progress', state.videoProgress);
            if (progressWrapEl) {
                progressWrapEl.querySelector('.video-pct').textContent = pct + '%';
                progressWrapEl.querySelector('.video-fill').style.width = pct + '%';
            }
        }
    };

    function createOrLoadPlayer() {
        if (ytPlayer && typeof ytPlayer.loadVideoById === 'function') {
            ytPlayer.loadVideoById(DEMO_VIDEO_ID);
            return;
        }
        ytPlayer = new YT.Player('video-player-el', {
            videoId: DEMO_VIDEO_ID,
            playerVars: { rel: 0, modestbranding: 1 },
            events: {
                onStateChange: (e) => {
                    if (e.data === YT.PlayerState.PLAYING) {
                        clearInterval(ytPollInterval);
                        ytPollInterval = setInterval(updateProgressFromPlayer, 3000);
                    } else {
                        clearInterval(ytPollInterval);
                    }
                    if (e.data === YT.PlayerState.ENDED) finish();
                }
            }
        });
    }

    if (ytApiReady && window.YT && window.YT.Player) {
        createOrLoadPlayer();
    } else {
        // API script still loading — retry shortly
        const waitId = setInterval(() => {
            if (window.YT && window.YT.Player) {
                clearInterval(waitId);
                ytApiReady = true;
                createOrLoadPlayer();
            }
        }, 300);
    }
}
document.getElementById('video-modal-close').addEventListener('click', () => {
    document.getElementById('video-modal-overlay').classList.add('hidden');
    clearInterval(ytPollInterval);
    if (ytPlayer && typeof ytPlayer.pauseVideo === 'function') ytPlayer.pauseVideo();
});

/* ============================================================
   TEST TAB — quiz with mistake log, DTM-style timer, results
   ============================================================ */
const quizWrap = document.getElementById('quiz-wrap');
const mistakeList = document.getElementById('mistake-list');
const mistakeCount = document.getElementById('mistake-count');

state.quizDifficultyFilter = ls.get('by_quiz_diff', 'hammasi');
state.subjectStats = ls.get('by_subject_stats', {}); // subject -> {correct, total}
let adaptiveMode = ls.get('by_adaptive_mode', false);

function quizOrder() {
    const idxs = quizQuestions.map((q, i) => i);
    if (!adaptiveMode) return idxs;
    // weakest subjects first: rank by (total - correct) / max(total,1), descending
    const weakness = (subj) => {
        const s = state.subjectStats[subj];
        if (!s || s.total === 0) return 0.35; // unseen subjects: medium priority
        return (s.total - s.correct) / s.total;
    };
    return [...idxs].sort((a, b) => weakness(quizQuestions[b].subject) - weakness(quizQuestions[a].subject));
}

function renderQuiz() {
    quizWrap.innerHTML = '';
    let visibleCount = 0;
    quizOrder().forEach((qi) => {
        const item = quizQuestions[qi];
        const matches = state.quizDifficultyFilter === 'hammasi' || item.difficulty === state.quizDifficultyFilter;
        const block = document.createElement('div');
        block.className = (visibleCount > 0 && matches ? 'mt-10 pt-10' : '') + ' anim-in' + (matches ? '' : ' hidden');
        block.style.animationDelay = (visibleCount * 0.08) + 's';
        if (visibleCount > 0 && matches) block.style.borderTop = '1px solid var(--border-subtle)';
        if (matches) visibleCount++;
        const diffTag = { oson: '🟢 OSON', orta: "🟡 O'RTA", qiyin: '🔴 QIYIN' }[item.difficulty] || '';
        block.innerHTML = `
      <p style="font-family:'JetBrains Mono',monospace; font-size:12px; color:var(--text-50);" class="mb-2">${item.subject.toUpperCase()} &middot; ${diffTag}${adaptiveMode ? ' &middot; 🧠' : ''}</p>
      <h3 style="font-family:'Fraunces',serif; color:var(--text-primary);" class="text-xl mb-5">${item.q}</h3>
      <div class="grid sm:grid-cols-2 gap-3" data-qidx="${qi}"></div>
      <p class="mt-4 text-sm font-mono" data-feedback="${qi}"></p>
    `;
        const optWrap = block.querySelector(`[data-qidx="${qi}"]`);
        item.options.forEach((opt, oi) => {
            const b = document.createElement('button');
            b.textContent = opt;
            b.className = 'transition-all duration-200 rounded-xl px-5 py-3.5 text-left text-sm';
            b.style.border = '1px solid var(--border-mid)';
            b.style.color = 'var(--text-primary)';
            b.addEventListener('click', () => answerQuiz(qi, oi, block));
            optWrap.appendChild(b);
        });
        quizWrap.appendChild(block);
    });
}

const adaptiveToggleBtn = document.getElementById('adaptive-toggle-btn');
function styleAdaptiveBtn() {
    adaptiveToggleBtn.textContent = `🧠 Adaptiv rejim: ${adaptiveMode ? 'ON' : 'OFF'}`;
    adaptiveToggleBtn.style.backgroundColor = adaptiveMode ? '#2AA89E' : 'var(--bg-card-alt)';
    adaptiveToggleBtn.style.color = adaptiveMode ? '#0B1220' : 'var(--text-primary)';
    adaptiveToggleBtn.style.border = '1px solid ' + (adaptiveMode ? '#2AA89E' : 'var(--border-mid)');
}
adaptiveToggleBtn.addEventListener('click', () => {
    adaptiveMode = !adaptiveMode;
    ls.set('by_adaptive_mode', adaptiveMode);
    styleAdaptiveBtn();
    renderQuiz();
    if (adaptiveMode) showToast("Adaptiv rejim yoqildi — zaif fanlar birinchi chiqadi", '🧠');
});
styleAdaptiveBtn();

function recordSubjectStat(subject, correct) {
    if (!state.subjectStats[subject]) state.subjectStats[subject] = { correct: 0, total: 0 };
    state.subjectStats[subject].total += 1;
    if (correct) state.subjectStats[subject].correct += 1;
    ls.set('by_subject_stats', state.subjectStats);
}

function answerQuiz(qi, chosenIdx, block) {
    if (state.quizAnswered[qi] !== undefined) return;
    state.quizAnswered[qi] = chosenIdx;
    const item = quizQuestions[qi];
    const buttons = block.querySelectorAll('button');
    const isCorrect = chosenIdx === item.correct;
    recordSubjectStat(item.subject, isCorrect);
    buttons.forEach((b, oi) => {
        if (oi === item.correct) { b.style.borderColor = '#2AA89E'; b.style.backgroundColor = 'rgba(42,168,158,0.18)'; }
        else if (oi === chosenIdx) { b.style.borderColor = '#C15A2E'; b.style.backgroundColor = 'rgba(193,90,46,0.18)'; }
    });
    const fb = block.querySelector(`[data-feedback="${qi}"]`);
    if (isCorrect) {
        fb.textContent = '✓ To\'g\'ri javob!';
        fb.style.color = '#2AA89E';
        state.points += 10;
        state.quizCorrectCount += 1;
    } else {
        fb.textContent = `✗ Noto'g'ri. To'g'ri javob: ${item.options[item.correct]}`;
        fb.style.color = '#C15A2E';
        state.mistakes.push({ subject: item.subject, question: item.q, chosen: item.options[chosenIdx], correct: item.options[item.correct], qi });
        renderMistakes();
    }
    renderBadges();
    renderLeaderboard();

    const visibleIdx = quizQuestions.map((q, i) => i).filter(i => state.quizDifficultyFilter === 'hammasi' || quizQuestions[i].difficulty === state.quizDifficultyFilter);
    const answeredVisible = visibleIdx.filter(i => state.quizAnswered[i] !== undefined);
    if (answeredVisible.length === visibleIdx.length) {
        finishQuiz(false);
    }
}

/* ---------- DTM-style countdown timer ---------- */
const timerDisplay = document.getElementById('timer-display');
const timerStartBtn = document.getElementById('timer-start-btn');
const timerBar = document.getElementById('timer-bar');

function formatTime(sec) {
    const m = Math.floor(sec / 60).toString().padStart(2, '0');
    const s = Math.floor(sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
}
function renderTimer() {
    timerDisplay.textContent = formatTime(state.timerSeconds);
    if (state.timerSeconds <= 60 && state.timerRunning) {
        timerDisplay.style.color = '#C15A2E';
        timerBar.style.borderColor = 'rgba(193,90,46,0.5)';
    } else {
        timerDisplay.style.color = 'var(--text-primary)';
        timerBar.style.borderColor = 'rgba(42,168,158,0.25)';
    }
}
function startTimer() {
    if (state.timerRunning || state.timerFinished) return;
    state.timerRunning = true;
    timerStartBtn.textContent = 'Test ketmoqda...';
    timerStartBtn.style.opacity = '0.6';
    timerStartBtn.disabled = true;
    showToast(`Taymer ishga tushdi — ${Math.round(state.timerTotalSeconds / 60)} daqiqa!`, '⏱️');
    state.timerInterval = setInterval(() => {
        state.timerSeconds -= 1;
        renderTimer();
        if (state.timerSeconds <= 0) {
            clearInterval(state.timerInterval);
            finishQuiz(true);
        }
    }, 1000);
}
timerStartBtn.addEventListener('click', startTimer);
renderTimer();

/* ---------- finishing the quiz / results ---------- */
const resultPanel = document.getElementById('result-panel');
function finishQuiz(byTimeout) {
    if (state.timerFinished) return;
    state.timerFinished = true;
    if (state.timerInterval) clearInterval(state.timerInterval);
    state.timerRunning = false;
    timerStartBtn.textContent = byTimeout ? '⏱️ Vaqt tugadi' : '✓ Test yakunlandi';
    timerStartBtn.style.opacity = '0.6';

    // any question left unanswered (only relevant on timeout) counts as a mistake
    quizQuestions.forEach((item, qi) => {
        if (state.quizAnswered[qi] === undefined) {
            state.quizAnswered[qi] = -1;
            state.mistakes.push({ subject: item.subject, question: item.q, chosen: "Javob berilmadi", correct: item.options[item.correct], qi });
        }
    });
    renderMistakes();

    const total = quizQuestions.length;
    const correct = state.quizCorrectCount;
    const usedSeconds = state.timerTotalSeconds - state.timerSeconds;

    resultPanel.classList.remove('hidden');
    document.getElementById('result-score-text').textContent = `${correct} / ${total} to'g'ri (${Math.round(correct / total * 100)}%)`;
    document.getElementById('result-time-text').textContent = byTimeout
        ? "Vaqt tugagani sababli test avtomatik yakunlandi."
        : `Sarflangan vaqt: ${formatTime(usedSeconds)}`;
    if (byTimeout) showToast('Vaqt tugadi! Test yakunlandi.', '⏱️');
    else showToast('Test yakunlandi! Natijangiz saqlandi.', '🎉');

    state.quizHistory.push({ date: new Date().toISOString().slice(0, 10), correct, total });
    if (state.quizHistory.length > 10) state.quizHistory.shift();
    ls.set('by_quiz_history', state.quizHistory);
    renderScoreChart();
    renderBadges();
    renderLeaderboard();
    markMissionDone('test');
    renderRetakeButton();
}

/* ---------- reset / full DTM exam mode ---------- */
function resetQuizState(totalSeconds) {
    state.quizAnswered = {};
    state.quizCorrectCount = 0;
    state.mistakes = [];
    state.timerFinished = false;
    state.timerRunning = false;
    if (state.timerInterval) clearInterval(state.timerInterval);
    state.timerTotalSeconds = totalSeconds;
    state.timerSeconds = totalSeconds;
    timerStartBtn.disabled = false;
    timerStartBtn.style.opacity = '1';
    timerStartBtn.textContent = "⏱️ Testni boshlash";
    resultPanel.classList.add('hidden');
    renderTimer();
    renderMistakes();
    renderRetakeButton();
    renderQuiz();
}

const fullExamBtn = document.getElementById('full-exam-btn');
let examMode = false;
fullExamBtn.addEventListener('click', () => {
    examMode = true;
    state.quizDifficultyFilter = 'hammasi';
    ls.set('by_quiz_diff', 'hammasi');
    styleDiffBtns();
    document.querySelectorAll('.diff-btn').forEach(b => b.disabled = true);
    document.querySelectorAll('.diff-btn').forEach(b => b.style.opacity = '0.5');
    adaptiveMode = false;
    ls.set('by_adaptive_mode', false);
    styleAdaptiveBtn();
    resetQuizState(30 * 60);
    switchTab('test');
    startTimer();
    showToast("To'liq DTM simulyatsiyasi boshlandi — 30 daqiqa, barcha fanlar!", '🎓');
});


/* ---------- certificate (canvas image -> real PDF via jsPDF) + share ---------- */
const certFrames = {
    classic: { outer: '#2AA89E', inner: '#C15A2E' },
    gold: { outer: '#D9B25A', inner: '#F2E6C9' },
    blue: { outer: '#2C6FA6', inner: '#6FA8D6' },
};
function drawCertificate(ctx) {
    const frame = certFrames[state.equippedFrame || 'classic'];
    const total = quizQuestions.length;
    const correct = state.quizCorrectCount;
    const pct = total ? Math.round(correct / total * 100) : 0;
    const grad = ctx.createLinearGradient(0, 0, 1000, 700);
    grad.addColorStop(0, '#0F1B2D'); grad.addColorStop(1, '#16243B');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 1000, 700);
    ctx.strokeStyle = frame.outer; ctx.lineWidth = 6; ctx.strokeRect(30, 30, 940, 640);
    ctx.strokeStyle = frame.inner; ctx.lineWidth = 2; ctx.strokeRect(46, 46, 908, 608);
    ctx.textAlign = 'center';
    ctx.fillStyle = frame.outer; ctx.font = '20px monospace'; ctx.fillText("BILIM YO'LI · DTM TAYYORGARLIK", 500, 140);
    ctx.fillStyle = '#F2E6C9'; ctx.font = 'bold 46px Georgia, serif'; ctx.fillText('SERTIFIKAT', 500, 220);
    ctx.font = '22px Georgia, serif'; ctx.fillStyle = '#F2E6C9';
    ctx.fillText(`Ushbu sertifikat`, 500, 300);
    ctx.font = 'bold 34px Georgia, serif'; ctx.fillStyle = '#F2A15C';
    ctx.fillText((state.equippedAvatar ? state.equippedAvatar + ' ' : '') + (state.name || "O'quvchi"), 500, 350);
    ctx.font = '22px Georgia, serif'; ctx.fillStyle = '#F2E6C9';
    ctx.fillText(`ismiga, aralash testda ${correct}/${total} (${pct}%) natija`, 500, 400);
    ctx.fillText(`ko'rsatgani uchun taqdim etiladi.`, 500, 435);
    ctx.font = '16px monospace'; ctx.fillStyle = 'rgba(242,230,201,0.6)';
    ctx.fillText(new Date().toLocaleDateString('uz-UZ'), 500, 560);
    ctx.font = '14px monospace'; ctx.fillStyle = 'rgba(242,230,201,0.4)';
    ctx.fillText("bilimyoli.uz — namunaviy sertifikat", 500, 600);
}
document.getElementById('cert-download-btn').addEventListener('click', () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1000; canvas.height = 700;
    drawCertificate(canvas.getContext('2d'));

    if (window.jspdf && window.jspdf.jsPDF) {
        const { jsPDF } = window.jspdf;
        const pdf = new jsPDF({ orientation: 'landscape', unit: 'px', format: [1000, 700] });
        pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, 1000, 700);
        pdf.save(`sertifikat-${(state.name || 'oquvchi').replace(/\s+/g, '_')}.pdf`);
        showToast('Sertifikat PDF sifatida yuklab olindi!', '🖨️');
    } else {
        const link = document.createElement('a');
        link.download = `sertifikat-${(state.name || 'oquvchi').replace(/\s+/g, '_')}.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
        showToast('Sertifikat yuklab olindi! (PDF kutubxonasi yuklanmadi, PNG sifatida saqlandi)', '🖨️');
    }
});

document.getElementById('share-result-btn').addEventListener('click', async () => {
    const total = quizQuestions.length;
    const correct = state.quizCorrectCount;
    const pct = Math.round(correct / total * 100);
    const text = `Men Bilim Yo'lida DTM testidan ${pct}% (${correct}/${total}) to'pladim! 🎓`;
    if (navigator.share) {
        try { await navigator.share({ text }); return; } catch (e) { /* user cancelled */ }
    }
    try {
        await navigator.clipboard.writeText(text);
        showToast('Natija matn sifatida nusxalandi!', '📋');
    } catch (e) {
        showToast(text, '📋');
    }
});

/* ---------- score-over-time chart (inline SVG) ---------- */
function renderScoreChart() {
    const svg = document.getElementById('score-chart');
    const emptyMsg = document.getElementById('score-chart-empty');
    const history = state.quizHistory;
    if (!history.length) { svg.innerHTML = ''; emptyMsg.classList.remove('hidden'); return; }
    emptyMsg.classList.add('hidden');
    const w = 600, h = 180, pad = 24;
    const points = history.map((entry, i) => {
        const pct = entry.correct / entry.total * 100;
        const x = pad + (i / Math.max(1, history.length - 1)) * (w - pad * 2);
        const y = pad + (1 - pct / 100) * (h - pad * 2);
        return { x, y, pct };
    });
    let path = `M ${points[0].x} ${points[0].y}`;
    points.slice(1).forEach(p => { path += ` L ${p.x} ${p.y}`; });
    const areaPath = `${path} L ${points[points.length - 1].x} ${h - pad} L ${points[0].x} ${h - pad} Z`;
    svg.innerHTML = `
    <defs>
      <linearGradient id="chartGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#2AA89E" stop-opacity="0.35"/>
        <stop offset="100%" stop-color="#2AA89E" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <path d="${areaPath}" fill="url(#chartGrad)" />
    <path d="${path}" fill="none" stroke="#2AA89E" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
    ${points.map(p => `<circle cx="${p.x}" cy="${p.y}" r="4.5" fill="#0F1B2D" stroke="#2AA89E" stroke-width="2.5" />`).join('')}
    ${points.map(p => `<text x="${p.x}" y="${p.y - 12}" text-anchor="middle" fill="var(--text-primary)" font-size="11" font-family="JetBrains Mono, monospace">${Math.round(p.pct)}%</text>`).join('')}
  `;
}
renderScoreChart();

function renderMistakes() {
    mistakeCount.textContent = state.mistakes.length + ' ta xato';
    if (state.mistakes.length === 0) {
        mistakeList.innerHTML = `<p class="text-sm" style="color:var(--text-50);">Hozircha xatolar yo'q — testni yeching, agar xato qilsangiz shu yerda paydo bo'ladi.</p>`;
        return;
    }
    mistakeList.innerHTML = '';
    state.mistakes.forEach((m) => {
        const card = document.createElement('div');
        card.className = 'rounded-xl p-5';
        card.style.backgroundColor = 'var(--bg-card)';
        card.style.border = '1px solid rgba(193,90,46,0.25)';
        card.innerHTML = `
      <p style="font-family:'JetBrains Mono',monospace; font-size:11px; color:var(--text-50);">${m.subject.toUpperCase()}</p>
      <p style="color:var(--text-primary); font-weight:600;" class="mt-1 mb-2">${m.question}</p>
      <p style="color:#C15A2E; font-size:13px;">Sizning javobingiz: ${m.chosen}</p>
      <p style="color:#2AA89E; font-size:13px;">To'g'ri javob: ${m.correct}</p>
      <button class="retry-btn text-xs font-semibold px-3 py-1.5 rounded-full mt-3" style="background-color:rgba(42,168,158,0.15); color:#2AA89E; border:1px solid rgba(42,168,158,0.3);">Qayta ishlash</button>
    `;
        card.querySelector('.retry-btn').addEventListener('click', () => {
            switchTab('test');
            document.getElementById(`quiz-wrap`).scrollIntoView({ behavior: 'smooth' });
        });
        mistakeList.appendChild(card);
    });
    renderRetakeButton();
}
renderQuiz();

/* ---------- retake-mistakes mini quiz (separate from the main quiz state) ---------- */
const retakeBtn = document.getElementById('retake-mistakes-btn');
const retakePanel = document.getElementById('retake-panel');
function renderRetakeButton() {
    retakeBtn.classList.toggle('hidden', state.mistakes.length === 0);
}
retakeBtn.addEventListener('click', () => {
    const uniqueByQi = [...new Map(state.mistakes.map(m => [m.qi, m])).values()];
    retakePanel.classList.remove('hidden');
    retakePanel.innerHTML = `<h4 class="text-lg font-semibold mb-4" style="font-family:'Fraunces',serif; color:var(--text-primary);">🔁 Xatolaringizni qayta yeching (${uniqueByQi.length} ta savol)</h4>`;
    uniqueByQi.forEach((m) => {
        if (m.qi === undefined) return; // skip legacy entries without index
        const item = quizQuestions[m.qi];
        if (!item) return;
        const block = document.createElement('div');
        block.className = 'mb-6 pb-6';
        block.style.borderBottom = '1px solid var(--border-subtle)';
        block.innerHTML = `
      <p style="font-family:'JetBrains Mono',monospace; font-size:11px; color:var(--text-50);">${item.subject.toUpperCase()}</p>
      <p style="color:var(--text-primary); font-weight:600;" class="mt-1 mb-3">${item.q}</p>
      <div class="grid sm:grid-cols-2 gap-2.5 retake-opts"></div>
      <p class="mt-3 text-sm font-mono retake-fb"></p>
    `;
        const optWrap = block.querySelector('.retake-opts');
        item.options.forEach((opt, oi) => {
            const b = document.createElement('button');
            b.textContent = opt;
            b.className = 'transition-all duration-200 rounded-xl px-4 py-3 text-left text-sm';
            b.style.border = '1px solid var(--border-mid)';
            b.style.color = 'var(--text-primary)';
            b.addEventListener('click', () => {
                const buttons = optWrap.querySelectorAll('button');
                buttons.forEach(x => x.disabled = true);
                const fb = block.querySelector('.retake-fb');
                const correctNow = oi === item.correct;
                buttons.forEach((x, xi) => {
                    if (xi === item.correct) { x.style.borderColor = '#2AA89E'; x.style.backgroundColor = 'rgba(42,168,158,0.18)'; }
                    else if (xi === oi) { x.style.borderColor = '#C15A2E'; x.style.backgroundColor = 'rgba(193,90,46,0.18)'; }
                });
                if (correctNow) {
                    fb.textContent = "✓ To'g'ri! Bu xato ro'yxatdan olib tashlandi. +5 ball";
                    fb.style.color = '#2AA89E';
                    state.points += 5;
                    state.mistakes = state.mistakes.filter(mm => mm.qi !== m.qi);
                    recordSubjectStat(item.subject, true);
                    renderMistakes();
                    renderLeaderboard();
                } else {
                    fb.textContent = `✗ Hali ham noto'g'ri. To'g'ri javob: ${item.options[item.correct]}`;
                    fb.style.color = '#C15A2E';
                }
            });
            optWrap.appendChild(b);
        });
        retakePanel.appendChild(block);
    });
    if (uniqueByQi.every(m => m.qi === undefined)) {
        retakePanel.innerHTML += `<p class="text-sm" style="color:var(--text-50);">Bu xatolar eski formatda saqlangan, qayta ishlash uchun yangi test yeching.</p>`;
    }
});

function styleDiffBtns() {
    document.querySelectorAll('.diff-btn').forEach(b => {
        const active = b.dataset.diff === state.quizDifficultyFilter;
        b.style.backgroundColor = active ? '#2AA89E' : 'var(--bg-card-alt)';
        b.style.color = active ? '#0B1220' : 'var(--text-primary)';
        b.style.border = '1px solid ' + (active ? '#2AA89E' : 'var(--border-mid)');
    });
}
document.querySelectorAll('.diff-btn').forEach(b => {
    b.addEventListener('click', () => {
        state.quizDifficultyFilter = b.dataset.diff;
        ls.set('by_quiz_diff', b.dataset.diff);
        styleDiffBtns();
        renderQuiz();
    });
});
styleDiffBtns();
renderMistakes();

/* ============================================================
   FLASHCARD TAB — spaced repetition (simplified Leitner system).
   Cards you don't know stay in a low "box" and come back sooner;
   cards you know move to higher boxes and appear less often.
   ============================================================ */
const fcEl = document.getElementById('flashcard');
const fcTag = document.getElementById('flashcard-tag');
const fcText = document.getElementById('flashcard-text');
const fcProgress = document.getElementById('fc-progress');
const fcBoxIndicator = document.getElementById('fc-box-indicator');
const fcKnowButtons = document.getElementById('fc-know-buttons');

const boxLabels = [
    { text: 'Yangi', color: '#5C9CD1' },
    { text: "O'rganilmoqda", color: '#F2A15C' },
    { text: 'Yaxshi', color: '#2AA89E' },
    { text: 'Mukammal', color: '#2AA89E' },
];

function buildFcQueue() {
    // cards in a lower box are repeated more often in the shuffled queue
    let pool = [];
    flashcards.forEach((_, idx) => {
        const box = state.fcBoxes[idx] || 0;
        const weight = 4 - box; // box0 -> 4x, box3 -> 1x
        for (let i = 0; i < weight; i++) pool.push(idx);
    });
    // shuffle
    for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool;
}
state.fcOrder = buildFcQueue();
let fcPos = 0;

function currentFcIndex() { return state.fcOrder[fcPos % state.fcOrder.length]; }

function renderFlashcard() {
    const idx = currentFcIndex();
    const card = flashcards[idx];
    fcTag.textContent = card.tag;
    fcText.textContent = state.flashcardFlipped ? card.back : card.front;
    fcProgress.textContent = `${fcPos % state.fcOrder.length + 1} / ${state.fcOrder.length}`;
    state.flashcardsSeen.add(idx);
    if (state.flashcardsSeen.size >= flashcards.length) renderBadges();

    const box = state.fcBoxes[idx] || 0;
    fcBoxIndicator.textContent = boxLabels[box].text;
    fcBoxIndicator.style.color = boxLabels[box].color;
    fcBoxIndicator.style.backgroundColor = boxLabels[box].color + '26';

    fcKnowButtons.classList.toggle('hidden', !state.flashcardFlipped);
    renderLeitnerBoxes(idx);
}
function renderLeitnerBoxes(activeIdx) {
    const wrap = document.getElementById('fc-leitner-boxes');
    if (!wrap) return;
    const boxNames = ['Yangi', "O'rganilmoqda", 'Yaxshi', 'Mukammal'];
    const counts = [0, 0, 0, 0];
    flashcards.forEach((_, i) => { counts[state.fcBoxes[i] || 0] += 1; });
    wrap.innerHTML = boxNames.map((name, bi) => {
        const isActive = (state.fcBoxes[activeIdx] || 0) === bi;
        const color = boxLabels[bi].color;
        return `
            <div class="rounded-xl p-2.5 text-center transition-all" style="background-color:${isActive ? color + '20' : 'var(--bg-card-alt)'}; border:1px solid ${isActive ? color + '60' : 'var(--border-subtle)'};">
                <p class="text-lg font-bold" style="font-family:'JetBrains Mono',monospace; color:${color};">${counts[bi]}</p>
                <p class="text-[10px] mt-0.5" style="color:var(--text-45);">${name}</p>
            </div>`;
    }).join('');
}
fcEl.addEventListener('click', () => {
    state.flashcardFlipped = !state.flashcardFlipped;
    fcEl.classList.add('card-flip');
    setTimeout(() => fcEl.classList.remove('card-flip'), 350);
    renderFlashcard();
});
function fcAdvance() {
    fcPos += 1;
    if (fcPos % state.fcOrder.length === 0) state.fcOrder = buildFcQueue();
    state.flashcardFlipped = false;
    renderFlashcard();
    markMissionDone('flashcard');
}
document.getElementById('fc-next').addEventListener('click', fcAdvance);
document.getElementById('fc-prev').addEventListener('click', () => {
    fcPos = Math.max(0, fcPos - 1);
    state.flashcardFlipped = false;
    renderFlashcard();
});
document.getElementById('fc-know').addEventListener('click', () => {
    const idx = currentFcIndex();
    state.fcBoxes[idx] = Math.min(3, (state.fcBoxes[idx] || 0) + 1);
    showToast('Ajoyib! Bu karta kamroq takrorlanadi.', '✅');
    fcAdvance();
});
document.getElementById('fc-dont-know').addEventListener('click', () => {
    const idx = currentFcIndex();
    state.fcBoxes[idx] = 0;
    showToast('Xop, bu karta yaqin orada yana chiqadi.', '🔁');
    fcAdvance();
});
renderFlashcard();

function jumpToFlashcard(idx) {
    state.fcOrder = [idx, ...state.fcOrder.filter(i => i !== idx)];
    fcPos = 0;
    state.flashcardFlipped = false;
    renderFlashcard();
}

/* ============================================================
   REYTING TAB — leaderboard + badges
   ============================================================ */
const leaderboardEl = document.getElementById('leaderboard');
function renderLeaderboard() {
    const all = [...leaderboardFriends, { name: state.name || 'Siz', points: state.points, isMe: true }];
    all.sort((a, b) => b.points - a.points);
    leaderboardEl.innerHTML = '';
    all.forEach((p, i) => {
        const row = document.createElement('div');
        row.className = 'flex items-center justify-between px-3 py-3 rounded-xl mb-1';
        row.style.backgroundColor = p.isMe ? 'rgba(42,168,158,0.15)' : 'transparent';
        row.innerHTML = `
      <div class="flex items-center gap-3">
        <span style="font-family:'JetBrains Mono',monospace; color:var(--text-50); width:20px;">${i + 1}</span>
        <span style="color:var(--text-primary); font-weight:${p.isMe ? '700' : '500'};">${p.name}${p.isMe ? ' (siz)' : ''}</span>
      </div>
      <span style="font-family:'JetBrains Mono',monospace; color:#2AA89E;">${p.points} ball</span>
    `;
        leaderboardEl.appendChild(row);
    });
}
renderLeaderboard();

const badgesEl = document.getElementById('badges');
function renderBadges() {
    ls.set('by_points', state.points);
    ls.set('by_streak', state.streak);
    ls.set('by_badges', [...state.badgesUnlocked]);
    const prevUnlocked = new Set(state.badgesUnlocked);
    badgesEl.innerHTML = '';
    let newlyUnlocked = [];
    badgeDefs.forEach(b => {
        const unlocked = b.check();
        if (unlocked) {
            if (!prevUnlocked.has(b.id)) newlyUnlocked.push(b);
            state.badgesUnlocked.add(b.id);
        }
        const card = document.createElement('div');
        card.className = 'rounded-xl p-4 text-center relative';
        card.style.backgroundColor = unlocked ? 'rgba(42,168,158,0.12)' : 'var(--bg-card)';
        card.style.border = unlocked ? '1px solid rgba(42,168,158,0.4)' : '1px solid var(--border-subtle)';
        card.style.opacity = unlocked ? '1' : '0.4';
        card.innerHTML = `
      <p class="text-3xl mb-2">${b.icon}</p>
      <p style="color:var(--text-primary); font-weight:600; font-size:13px;">${b.name}</p>
      <p style="color:var(--text-50); font-size:11px;" class="mt-1">${b.desc}</p>
      ${unlocked ? `<button class="badge-share-btn text-[11px] font-semibold mt-2.5 px-2.5 py-1 rounded-full" style="background-color:rgba(42,168,158,0.18); color:#2AA89E; border:1px solid rgba(42,168,158,0.35);">📤 Ulashish</button>` : ''}
    `;
        if (unlocked) {
            card.querySelector('.badge-share-btn').addEventListener('click', (e) => { e.stopPropagation(); shareBadgeCard(b); });
        }
        badgesEl.appendChild(card);
    });
    if (newlyUnlocked.length > 0 && prevUnlocked.size > 0) {
        // avoid firing confetti for badges already unlocked on first load
        launchConfetti();
        showToast(`Yangi nishon: ${newlyUnlocked[0].icon} ${newlyUnlocked[0].name}!`, '🎉');
    }
    ls.set('by_badges', [...state.badgesUnlocked]);
}
renderBadges();

/* ============================================================
   YUTUQ KARTASINI RASM QILIB ULASHISH — canvas -> PNG
   ============================================================ */
function shareBadgeCard(badge) {
    const W = 800, H = 800;
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');

    // background
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#0F1B2D');
    bg.addColorStop(1, '#16243B');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // decorative rainbow strip
    const stripColors = ['#2C6FA6', '#2AA89E', '#C15A2E'];
    stripColors.forEach((c, i) => {
        ctx.fillStyle = c;
        ctx.fillRect(0, H - 24 + i * 8, W, 8);
    });

    // card panel
    ctx.fillStyle = 'rgba(242,230,201,0.05)';
    roundRectPath(ctx, 60, 90, W - 120, H - 260, 32);
    ctx.fill();
    ctx.strokeStyle = 'rgba(42,168,158,0.4)';
    ctx.lineWidth = 2;
    roundRectPath(ctx, 60, 90, W - 120, H - 260, 32);
    ctx.stroke();

    // badge icon
    ctx.font = '150px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(badge.icon, W / 2, 320);

    // badge name
    ctx.fillStyle = '#F2E6C9';
    ctx.font = '600 42px Georgia, serif';
    ctx.fillText(badge.name, W / 2, 420);

    // description
    ctx.fillStyle = 'rgba(242,230,201,0.7)';
    ctx.font = '22px sans-serif';
    wrapCanvasText(ctx, badge.desc, W / 2, 465, W - 220, 30);

    // student name + app label
    ctx.fillStyle = '#2AA89E';
    ctx.font = '600 24px monospace';
    ctx.fillText((state.name || "O'quvchi") + " — Bilim Yo'li", W / 2, H - 60);

    canvas.toBlob(async (blob) => {
        const file = new File([blob], `yutuq-${badge.id}.png`, { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
            try {
                await navigator.share({ files: [file], title: badge.name, text: `Men "${badge.name}" nishonini qo'lga kiritdim! 🎉` });
                return;
            } catch (e) { /* user cancelled or unsupported — fall back to download */ }
        }
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = `yutuq-${badge.id}.png`;
        document.body.appendChild(a); a.click(); a.remove();
        URL.revokeObjectURL(url);
        showToast('Yutuq kartasi yuklab olindi', '📤');
    }, 'image/png');
}
function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}
function wrapCanvasText(ctx, text, x, y, maxWidth, lineHeight) {
    const words = text.split(' ');
    let line = '', curY = y;
    words.forEach(w => {
        const test = line + w + ' ';
        if (ctx.measureText(test).width > maxWidth && line) {
            ctx.fillText(line, x, curY);
            line = w + ' ';
            curY += lineHeight;
        } else line = test;
    });
    ctx.fillText(line, x, curY);
}

/* ============================================================
   CONFETTI — celebration burst on badge unlock / big wins
   ============================================================ */
function launchConfetti() {
    const canvas = document.getElementById('confetti-canvas');
    if (!canvas) return;
    canvas.classList.remove('hidden');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const ctx = canvas.getContext('2d');
    const colors = ['#C15A2E', '#2AA89E', '#2C6FA6', '#F2E6C9', '#F2A15C'];
    const pieces = Array.from({ length: 120 }, () => ({
        x: Math.random() * canvas.width,
        y: -20 - Math.random() * canvas.height * 0.3,
        w: 6 + Math.random() * 6,
        h: 8 + Math.random() * 8,
        color: colors[Math.floor(Math.random() * colors.length)],
        rot: Math.random() * Math.PI,
        vRot: (Math.random() - 0.5) * 0.3,
        vy: 2 + Math.random() * 3,
        vx: (Math.random() - 0.5) * 2,
    }));
    let frame = 0;
    const maxFrames = 130;
    function tick() {
        frame++;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        pieces.forEach(p => {
            p.x += p.vx; p.y += p.vy; p.rot += p.vRot;
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.fillStyle = p.color;
            ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
            ctx.restore();
        });
        if (frame < maxFrames) {
            requestAnimationFrame(tick);
        } else {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            canvas.classList.add('hidden');
        }
    }
    requestAnimationFrame(tick);
}

/* ============================================================
   KABINET TAB — parent / teacher toggle
   ============================================================ */
const kabParentBtn = document.getElementById('kab-parent-btn');
const kabTeacherBtn = document.getElementById('kab-teacher-btn');
const kabParent = document.getElementById('kab-parent');
const kabTeacher = document.getElementById('kab-teacher');

kabParentBtn.addEventListener('click', () => {
    kabParent.classList.remove('hidden');
    kabTeacher.classList.add('hidden');
    kabParentBtn.style.backgroundColor = '#2AA89E'; kabParentBtn.style.color = '#0B1220'; kabParentBtn.style.border = 'none';
    kabTeacherBtn.style.backgroundColor = 'transparent'; kabTeacherBtn.style.color = 'var(--text-primary)'; kabTeacherBtn.style.border = '1px solid var(--border-strong)';
});
kabTeacherBtn.addEventListener('click', () => {
    kabTeacher.classList.remove('hidden');
    kabParent.classList.add('hidden');
    kabTeacherBtn.style.backgroundColor = '#2AA89E'; kabTeacherBtn.style.color = '#0B1220'; kabTeacherBtn.style.border = 'none';
    kabParentBtn.style.backgroundColor = 'transparent'; kabParentBtn.style.color = 'var(--text-primary)'; kabParentBtn.style.border = '1px solid var(--border-strong)';
});

const kabTeacherRows = document.getElementById('kab-teacher-rows');
teacherRows.forEach(r => {
    const tr = document.createElement('tr');
    tr.style.borderTop = '1px solid var(--border-faint)';
    tr.innerHTML = `<td class="py-2">${r.name}</td><td class="py-2">${r.tests}</td><td class="py-2">${r.avg}</td>`;
    kabTeacherRows.appendChild(tr);
});

/* ---------- ota-ona kabineti: real weekly report from quizHistory + subjectStats ---------- */
function renderKabParentReport() {
    const weekAgo = new Date(); weekAgo.setDate(weekAgo.getDate() - 7);
    const weekHistory = state.quizHistory.filter(h => new Date(h.date) >= weekAgo);
    document.getElementById('kab-week-tests').textContent = weekHistory.length;
    if (weekHistory.length > 0) {
        const avgPct = Math.round(weekHistory.reduce((s, h) => s + (h.correct / h.total * 100), 0) / weekHistory.length);
        document.getElementById('kab-week-avg').textContent = avgPct + '%';
    } else {
        document.getElementById('kab-week-avg').textContent = '—';
    }

    const subjEntries = Object.entries(state.subjectStats);
    const summaryEl = document.getElementById('kab-subject-summary');
    const barsEl = document.getElementById('kab-subject-bars');
    barsEl.innerHTML = '';
    if (subjEntries.length === 0) {
        summaryEl.textContent = "Hali test yechilmagan — fan bo'yicha tahlil bu yerda ko'rinadi.";
        return;
    }
    const withPct = subjEntries.map(([name, s]) => ({ name, pct: Math.round(s.correct / s.total * 100) }));
    const strongest = withPct.reduce((a, b) => (b.pct > a.pct ? b : a));
    const weakest = withPct.reduce((a, b) => (b.pct < a.pct ? b : a));
    summaryEl.innerHTML = `Eng ko'p mashq qilingan / kuchli fan: <b style="color:var(--text-primary);">${strongest.name}</b> (${strongest.pct}%). Ko'proq e'tibor talab qiladigan fan: <b style="color:var(--text-primary);">${weakest.name}</b> (${weakest.pct}%).`;
    withPct.sort((a, b) => b.pct - a.pct).forEach(s => {
        const row = document.createElement('div');
        row.className = 'flex items-center gap-3';
        const color = s.pct >= 70 ? '#2AA89E' : s.pct >= 40 ? '#F2A15C' : '#C15A2E';
        row.innerHTML = `
      <span class="text-xs w-28 flex-shrink-0 truncate" style="color:var(--text-60);">${s.name}</span>
      <div class="progress-track h-2 flex-1"><div class="progress-fill h-full" style="width:${s.pct}%; background-color:${color};"></div></div>
      <span class="text-xs w-10 text-right" style="color:var(--text-45); font-family:'JetBrains Mono',monospace;">${s.pct}%</span>
    `;
        barsEl.appendChild(row);
    });
}

/* ============================================================
   KIRISH TAB — login/register (in-memory demo, no backend)
   ============================================================ */
document.getElementById('login-submit').addEventListener('click', () => {
    const nameInput = document.getElementById('login-name');
    const gradeInput = document.getElementById('login-grade');
    const name = nameInput.value.trim();
    if (!name) { nameInput.style.borderColor = '#C15A2E'; nameInput.focus(); return; }
    state.loggedIn = true;
    state.name = name;
    state.grade = gradeInput.value;
    document.getElementById('login-form-wrap').classList.add('hidden');
    document.getElementById('login-success').classList.remove('hidden');
    document.getElementById('welcome-name').textContent = name;
    const navBtn = document.getElementById('nav-login-btn');
    navBtn.textContent = name;
    navBtn.dataset.tab = 'kabinet';
    renderLeaderboard();
});

/* ============================================================
   CHATBOT — simple rule-based assistant (not real AI)
   ============================================================ */
const chatLog = document.getElementById('chat-log');
const chatInput = document.getElementById('chat-input');
const chatSend = document.getElementById('chat-send');

function addChatMessage(text, fromUser) {
    const bubble = document.createElement('div');
    bubble.className = 'px-4 py-2.5 rounded-xl text-sm max-w-[80%]';
    if (fromUser) {
        bubble.style.backgroundColor = 'rgba(193,90,46,0.18)';
        bubble.style.color = 'var(--text-primary)';
        bubble.style.alignSelf = 'flex-end';
        bubble.style.marginLeft = 'auto';
    } else {
        bubble.style.backgroundColor = 'rgba(42,168,158,0.15)';
        bubble.style.color = 'var(--text-primary)';
    }
    bubble.textContent = text;
    chatLog.appendChild(bubble);
    chatLog.scrollTop = chatLog.scrollHeight;
}

function botReply(msg) {
    const m = msg.toLowerCase();
    if (m.includes('salom') || m.includes('assalom')) return "Va alaykum assalom! Qaysi fandan yordam kerak?";
    if (m.includes('matemat')) return "Matematika bo'limida siz kvadrat tenglamalar, Pifagor teoremasi va foizlar bo'yicha darslarni topasiz. \"Fanlar\" bo'limiga o'ting.";
    if (m.includes('fizika')) return "Fizikadan Nyuton qonunlari va elektr zanjiri mavzulari eng ko'p so'raladi. Video darslar \"Fanlar\" bo'limida.";
    if (m.includes('kimyo')) return "Kimyoda davriy jadval va kislotalar mavzusidan boshlashni tavsiya qilaman.";
    if (m.includes('test') || m.includes('dtm')) return "\"Testlar\" bo'limida DTM formatidagi savollarni yechib, xato daftaringizni to'ldirishingiz mumkin.";
    if (m.includes('rahmat')) return "Marhamat! Omad tilayman 💪";
    return "Hozircha bu savolga aniq javobim yo'q — lekin \"Fanlar\" yoki \"Testlar\" bo'limida tegishli mavzuni topishga harakat qiling.";
}

function sendChat() {
    const text = chatInput.value.trim();
    if (!text) return;
    addChatMessage(text, true);
    chatInput.value = '';
    setTimeout(() => addChatMessage(botReply(text), false), 400);
}
chatSend.addEventListener('click', sendChat);
chatInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendChat(); });

/* ============================================================
   KO'PROQ TAB — sub-navigation between the extra feature panels
   ============================================================ */
function styleMorePills(active) {
    document.querySelectorAll('.more-pill').forEach(b => {
        const on = b.dataset.more === active;
        b.style.backgroundColor = on ? '#2AA89E' : 'var(--bg-card-alt)';
        b.style.color = on ? '#0B1220' : 'var(--text-primary)';
        b.style.border = '1px solid ' + (on ? '#2AA89E' : 'var(--border-mid)');
    });
}
function showMorePanel(name) {
    document.querySelectorAll('.more-panel').forEach(p => p.classList.remove('active'));
    const panel = document.getElementById('more-panel-' + name);
    if (panel) panel.classList.add('active');
    styleMorePills(name);
    if (name === 'musobaqa') { renderCompetition(); renderCalendar(); }
    if (name === 'sinf') renderClassList();
    if (name === 'ozquiz') renderMyQuizzes();
    if (name === 'referral') renderReferral();
    if (name === 'hisobot') renderReport();
    if (name === 'missiya') renderMissions();
    if (name === 'dokon') renderShop();
    if (name === 'fokus') renderPomodoro();
    if (name === 'daraxt') renderTree();
    if (name === 'elon') renderAnnouncements();
    if (name === 'mashq') renderMatchExercise();
    if (name === 'konspekt') renderKonspektList();
    if (name === 'tahlil') renderWeakAreas();
    if (name === 'maqsad') renderGoal();
    if (name === 'forum') renderForum();
    if (name === 'insho') { /* static panel, no pre-render needed */ }
    if (name === 'sertifikat') renderCertificateList();
    if (name === 'guruh') renderGroupLeaderboard();
    if (name === 'talaffuz') renderTalaffuz();
    if (name === 'oquvtest') renderOquvTest();
}
document.querySelectorAll('.more-pill').forEach(b => {
    b.addEventListener('click', () => showMorePanel(b.dataset.more));
});

/* ---------- KUNLIK MISSIYA (daily missions, reset every day) ---------- */
const MISSION_TARGETS = { test: 1, flashcard: 3, video: 1 };
const MISSION_LABELS = {
    test: { icon: '📝', text: "Kamida 1 ta testni yakunlang" },
    flashcard: { icon: '📚', text: "3 ta flashcard ko'ring" },
    video: { icon: '🎥', text: "1 ta video darsni tugating" },
};
function todayStr() { return new Date().toISOString().slice(0, 10); }
function loadMissions() {
    let m = ls.get('by_daily_missions', null);
    if (!m || m.date !== todayStr()) {
        m = { date: todayStr(), test: 0, flashcard: 0, video: 0, claimed: false };
        ls.set('by_daily_missions', m);
    }
    return m;
}
state.dailyMissions = loadMissions();
function markMissionDone(type, amount = 1) {
    state.dailyMissions = loadMissions(); // ensure fresh (date rollover safe)
    state.dailyMissions[type] = Math.min(MISSION_TARGETS[type], state.dailyMissions[type] + amount);
    ls.set('by_daily_missions', state.dailyMissions);
    renderMissions();
}
function renderMissions() {
    state.dailyMissions = loadMissions();
    document.getElementById('mission-date').textContent = state.dailyMissions.date;
    const wrap = document.getElementById('mission-list');
    wrap.innerHTML = '';
    let allDone = true;
    Object.keys(MISSION_TARGETS).forEach(type => {
        const cur = state.dailyMissions[type];
        const target = MISSION_TARGETS[type];
        const done = cur >= target;
        if (!done) allDone = false;
        const row = document.createElement('div');
        row.className = 'flex items-center gap-4 rounded-xl px-4 py-3';
        row.style.backgroundColor = 'var(--bg-card-alt)';
        row.style.border = '1px solid ' + (done ? 'rgba(42,168,158,0.4)' : 'var(--border-subtle)');
        row.innerHTML = `
      <span class="text-xl">${done ? '✅' : MISSION_LABELS[type].icon}</span>
      <div class="flex-1">
        <p style="color:var(--text-primary); font-weight:600;">${MISSION_LABELS[type].text}</p>
        <div class="progress-track h-1.5 mt-2"><div class="progress-fill h-full" style="width:${Math.min(100, cur / target * 100)}%; background-color:#2AA89E;"></div></div>
      </div>
      <span class="text-xs font-mono flex-shrink-0" style="color:var(--text-45);">${cur}/${target}</span>
    `;
        wrap.appendChild(row);
    });
    const claimBtn = document.createElement('button');
    claimBtn.className = 'w-full font-semibold py-3 rounded-full mt-2';
    if (state.dailyMissions.claimed) {
        claimBtn.textContent = '✓ Bugungi bonus olindi';
        claimBtn.disabled = true;
        claimBtn.style.backgroundColor = 'var(--bg-card-alt)';
        claimBtn.style.color = 'var(--text-45)';
    } else if (allDone) {
        claimBtn.textContent = '🎁 +30 bonus ball olish';
        claimBtn.style.backgroundColor = '#2AA89E';
        claimBtn.style.color = '#0B1220';
        claimBtn.addEventListener('click', () => {
            state.points += 30;
            state.dailyMissions.claimed = true;
            ls.set('by_daily_missions', state.dailyMissions);
            renderMissions();
            renderLeaderboard();
            showToast('Kunlik bonus olindi: +30 ball!', '🎁');
        });
    } else {
        claimBtn.textContent = "Barcha missiyalarni bajaring";
        claimBtn.disabled = true;
        claimBtn.style.backgroundColor = 'var(--bg-card-alt)';
        claimBtn.style.color = 'var(--text-45)';
    }
    wrap.appendChild(claimBtn);
}

/* ---------- BALL DO'KONI (points shop) ---------- */
state.ownedItems = ls.get('by_owned_items', []);
state.equippedAvatar = ls.get('by_equipped_avatar', '');
state.equippedFrame = ls.get('by_equipped_frame', 'classic');
const shopCatalog = [
    { id: 'avatar-owl', kind: 'avatar', value: '🦉', name: "Boyo'g'li avatar", cost: 20 },
    { id: 'avatar-fox', kind: 'avatar', value: '🦊', name: 'Tulki avatar', cost: 20 },
    { id: 'avatar-panda', kind: 'avatar', value: '🐼', name: 'Panda avatar', cost: 20 },
    { id: 'avatar-lion', kind: 'avatar', value: '🦁', name: 'Arslon avatar', cost: 25 },
    { id: 'frame-gold', kind: 'frame', value: 'gold', name: 'Oltin sertifikat ramkasi', cost: 40 },
    { id: 'frame-blue', kind: 'frame', value: 'blue', name: "Ko'k sertifikat ramkasi", cost: 40 },
];
function renderShop() {
    document.getElementById('shop-points').textContent = state.points;
    const wrap = document.getElementById('shop-items');
    wrap.innerHTML = '';
    shopCatalog.forEach(item => {
        const owned = state.ownedItems.includes(item.id);
        const equipped = (item.kind === 'avatar' && state.equippedAvatar === item.value) || (item.kind === 'frame' && state.equippedFrame === item.value);
        const card = document.createElement('div');
        card.className = 'rounded-xl p-4 flex flex-col items-center text-center gap-2';
        card.style.backgroundColor = 'var(--bg-card-alt)';
        card.style.border = '1px solid ' + (equipped ? '#2AA89E' : 'var(--border-subtle)');
        card.innerHTML = `
      <span class="text-3xl">${item.kind === 'avatar' ? item.value : '🖼️'}</span>
      <p style="color:var(--text-primary); font-weight:600; font-size:13px;">${item.name}</p>
      <p class="text-xs" style="color:var(--text-45);">${owned ? "Sizda bor" : item.cost + ' ball'}</p>
    `;
        const btn = document.createElement('button');
        btn.className = 'text-xs font-semibold px-3 py-1.5 rounded-full mt-1';
        if (equipped) {
            btn.textContent = '✓ Faol';
            btn.style.backgroundColor = 'rgba(42,168,158,0.2)';
            btn.style.color = '#2AA89E';
        } else if (owned) {
            btn.textContent = 'Faollashtirish';
            btn.style.backgroundColor = 'var(--bg-card)';
            btn.style.color = 'var(--text-primary)';
            btn.style.border = '1px solid var(--border-mid)';
            btn.addEventListener('click', () => {
                if (item.kind === 'avatar') { state.equippedAvatar = item.value; ls.set('by_equipped_avatar', item.value); }
                else { state.equippedFrame = item.value; ls.set('by_equipped_frame', item.value); }
                renderShop();
                showToast('Faollashtirildi!', '✨');
            });
        } else {
            btn.textContent = "Sotib olish";
            btn.style.backgroundColor = '#C15A2E';
            btn.style.color = '#0B1220';
            btn.addEventListener('click', () => {
                if (state.points < item.cost) { showToast('Ball yetarli emas', '⚠️'); return; }
                state.points -= item.cost;
                state.ownedItems.push(item.id);
                ls.set('by_owned_items', state.ownedItems);
                if (item.kind === 'avatar') { state.equippedAvatar = item.value; ls.set('by_equipped_avatar', item.value); }
                else { state.equippedFrame = item.value; ls.set('by_equipped_frame', item.value); }
                renderShop();
                renderLeaderboard();
                showToast(`${item.name} sotib olindi!`, '🛍️');
            });
        }
        card.appendChild(btn);
        wrap.appendChild(card);
    });
}

/* ---------- O'Z TESTIM (self-quiz / flashcard creation) ---------- */
state.myQuizzes = ls.get('by_my_quizzes', []); // [{q, a, tag}]

function renderMyQuizzes() {
    const wrap = document.getElementById('oz-quiz-list');
    wrap.innerHTML = '';
    if (state.myQuizzes.length === 0) {
        wrap.innerHTML = '<p class="text-sm" style="color:var(--text-50);">Hali flashcard qo\'shmagansiz. Chapdagi shakl orqali birinchisini yarating.</p>';
        return;
    }
    state.myQuizzes.forEach((item, i) => {
        const card = document.createElement('div');
        card.className = 'rounded-xl p-4 anim-in';
        card.style.backgroundColor = 'var(--bg-card-alt)';
        card.style.border = '1px solid var(--border-subtle)';
        card.innerHTML = `
      <div class="flex items-start justify-between gap-3">
        <div>
          <p class="text-[11px] mb-1" style="color:#2AA89E; font-family:'JetBrains Mono',monospace;">${(item.tag || 'MEN').toUpperCase()}</p>
          <p style="color:var(--text-primary); font-weight:600;">${item.q}</p>
          <p class="reveal-ans hidden text-sm mt-1" style="color:var(--text-60);">${item.a}</p>
        </div>
        <button class="del-oz-btn text-sm flex-shrink-0" style="color:var(--text-40);" title="O'chirish">🗑️</button>
      </div>
      <button class="show-ans-btn text-xs font-semibold mt-2" style="color:#C15A2E;">Javobni ko'rsatish</button>
    `;
        card.querySelector('.show-ans-btn').addEventListener('click', (e) => {
            const ans = card.querySelector('.reveal-ans');
            ans.classList.toggle('hidden');
            e.target.textContent = ans.classList.contains('hidden') ? "Javobni ko'rsatish" : 'Yashirish';
        });
        card.querySelector('.del-oz-btn').addEventListener('click', () => {
            state.myQuizzes.splice(i, 1);
            ls.set('by_my_quizzes', state.myQuizzes);
            renderMyQuizzes();
        });
        wrap.appendChild(card);
    });
}
document.getElementById('oz-add-btn').addEventListener('click', () => {
    const q = document.getElementById('oz-q-input');
    const a = document.getElementById('oz-a-input');
    const tag = document.getElementById('oz-tag-input');
    if (!q.value.trim() || !a.value.trim()) { showToast("Savol va javobni to'ldiring", '⚠️'); return; }
    state.myQuizzes.push({ q: q.value.trim(), a: a.value.trim(), tag: tag.value.trim() || 'Men' });
    ls.set('by_my_quizzes', state.myQuizzes);
    q.value = ''; a.value = ''; tag.value = '';
    renderMyQuizzes();
    showToast('Flashcard saqlandi!', '📝');
});

/* ---------- SINF / GURUH REJIMI ---------- */
state.classGroups = ls.get('by_class_groups', []); // [{name, students:[{name, done, score}]}]
let currentClassIndex = ls.get('by_current_class', -1);

function renderClassList() {
    const wrap = document.getElementById('sinf-list');
    wrap.innerHTML = '';
    if (state.classGroups.length === 0) {
        wrap.innerHTML = '<p class="text-sm" style="color:var(--text-50);">Hali sinf yo\'q.</p>';
    }
    state.classGroups.forEach((c, i) => {
        const row = document.createElement('button');
        row.className = 'w-full text-left rounded-xl px-4 py-3 flex items-center justify-between';
        row.style.backgroundColor = i === currentClassIndex ? 'rgba(44,111,166,0.18)' : 'var(--bg-card-alt)';
        row.style.border = '1px solid ' + (i === currentClassIndex ? '#2C6FA6' : 'var(--border-subtle)');
        row.innerHTML = `<span style="color:var(--text-primary); font-weight:600;">${c.name}</span><span class="text-xs" style="color:var(--text-50);">${c.students.length} o'quvchi</span>`;
        row.addEventListener('click', () => { currentClassIndex = i; ls.set('by_current_class', i); renderClassList(); renderClassDetail(); });
        wrap.appendChild(row);
    });
    renderClassDetail();
}
function renderClassDetail() {
    const wrap = document.getElementById('sinf-detail');
    const c = state.classGroups[currentClassIndex];
    if (!c) { wrap.innerHTML = '<p class="text-sm" style="color:var(--text-50);">Chapdan sinf tanlang yoki yangi sinf yarating.</p>'; return; }
    wrap.innerHTML = `
    <div class="flex items-center gap-2 mb-2">
      <input id="sinf-student-input" type="text" placeholder="O'quvchi ismi..." class="flex-1 px-3 py-2.5 rounded-lg text-sm outline-none" style="background-color:var(--bg-card-alt); border:1px solid var(--border-mid); color:var(--text-primary);">
      <button id="sinf-student-add" class="text-sm font-semibold px-3 py-2.5 rounded-lg whitespace-nowrap" style="background-color:#2AA89E; color:#0B1220;">+ Qo'shish</button>
    </div>
    <button id="sinf-assign-btn" class="text-xs font-semibold mb-3 px-3 py-2 rounded-full self-start" style="background-color:rgba(193,90,46,0.15); color:#C15A2E; border:1px solid rgba(193,90,46,0.3);">📌 "Aralash test"ni sinfga tayinlash</button>
    <div id="sinf-students-list" class="flex flex-col gap-2"></div>
  `;
    const list = wrap.querySelector('#sinf-students-list');
    if (c.students.length === 0) list.innerHTML = '<p class="text-sm" style="color:var(--text-50);">O\'quvchi qo\'shilmagan.</p>';
    c.students.forEach((st, si) => {
        const row = document.createElement('div');
        row.className = 'flex items-center justify-between rounded-lg px-3 py-2.5';
        row.style.backgroundColor = 'var(--bg-card-alt)';
        row.innerHTML = `<span style="color:var(--text-primary);">${st.name}</span>
      <button class="text-xs font-semibold px-2.5 py-1.5 rounded-full mark-done-btn" style="background-color:${st.done ? 'rgba(42,168,158,0.25)' : 'transparent'}; color:${st.done ? '#2AA89E' : 'var(--text-45)'}; border:1px solid ${st.done ? '#2AA89E' : 'var(--border-mid)'};">${st.done ? `✓ ${st.score}%` : 'Kutilmoqda'}</button>`;
        row.querySelector('.mark-done-btn').addEventListener('click', () => {
            st.done = true;
            st.score = 60 + Math.floor(Math.random() * 40);
            ls.set('by_class_groups', state.classGroups);
            renderClassDetail();
        });
        list.appendChild(row);
    });
    wrap.querySelector('#sinf-student-add').addEventListener('click', () => {
        const input = wrap.querySelector('#sinf-student-input');
        if (!input.value.trim()) return;
        c.students.push({ name: input.value.trim(), done: false, score: 0 });
        ls.set('by_class_groups', state.classGroups);
        renderClassDetail();
        renderClassList();
    });
    wrap.querySelector('#sinf-assign-btn').addEventListener('click', () => {
        showToast(`"${c.name}" sinfiga test tayinlandi`, '📌');
    });
}
document.getElementById('sinf-add-btn').addEventListener('click', () => {
    const input = document.getElementById('sinf-name-input');
    if (!input.value.trim()) return;
    state.classGroups.push({ name: input.value.trim(), students: [] });
    ls.set('by_class_groups', state.classGroups);
    currentClassIndex = state.classGroups.length - 1;
    ls.set('by_current_class', currentClassIndex);
    input.value = '';
    renderClassList();
    showToast('Sinf yaratildi!', '👥');
});

/* ---------- MUSOBAQA (weekly/monthly leaderboard) ---------- */
let compPeriod = 'hafta';
function renderCompetition() {
    const wrap = document.getElementById('comp-leaderboard');
    wrap.innerHTML = '';
    const mult = compPeriod === 'oy' ? 3.6 : 1;
    const rows = [...leaderboardFriends.map(f => ({ name: f.name, points: Math.round(f.points * mult) })),
    { name: state.name || 'Siz', points: Math.round(state.points * mult), self: true }]
        .sort((a, b) => b.points - a.points);
    rows.forEach((r, i) => {
        const row = document.createElement('div');
        row.className = 'flex items-center justify-between rounded-xl px-4 py-3';
        row.style.backgroundColor = r.self ? 'rgba(42,168,158,0.15)' : 'var(--bg-card-alt)';
        row.style.border = r.self ? '1px solid rgba(42,168,158,0.35)' : '1px solid var(--border-subtle)';
        const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : (i + 1) + '.';
        row.innerHTML = `<span style="color:var(--text-primary); font-weight:${r.self ? 700 : 500};">${medal} ${r.name}</span><span style="font-family:'JetBrains Mono',monospace; color:#2AA89E;">${r.points} ball</span>`;
        wrap.appendChild(row);
    });
}
document.querySelectorAll('.period-btn').forEach(b => {
    b.addEventListener('click', () => {
        compPeriod = b.dataset.period;
        document.querySelectorAll('.period-btn').forEach(x => {
            const on = x === b;
            x.style.backgroundColor = on ? '#2AA89E' : 'transparent';
            x.style.color = on ? '#0B1220' : 'var(--text-primary)';
        });
        renderCompetition();
    });
});
document.querySelector('.period-btn[data-period="hafta"]').style.backgroundColor = '#2AA89E';
document.querySelector('.period-btn[data-period="hafta"]').style.color = '#0B1220';

/* ---------- STREAK CALENDAR ---------- */
state.streakHistory = ls.get('by_streak_history', {}); // 'YYYY-MM-DD' -> true
function seedStreakHistory() {
    if (Object.keys(state.streakHistory).length > 0 || state.streak === 0) return;
    const today = new Date();
    for (let i = 0; i < state.streak; i++) {
        const d = new Date(today); d.setDate(d.getDate() - i);
        state.streakHistory[d.toISOString().slice(0, 10)] = true;
    }
    ls.set('by_streak_history', state.streakHistory);
}
function renderCalendar() {
    seedStreakHistory();
    const now = new Date();
    const year = now.getFullYear(), month = now.getMonth();
    const monthNames = ["Yanvar", "Fevral", "Mart", "Aprel", "May", "Iyun", "Iyul", "Avgust", "Sentabr", "Oktabr", "Noyabr", "Dekabr"];
    document.getElementById('cal-month-label').textContent = monthNames[month] + ' ' + year;
    const grid = document.getElementById('cal-grid');
    grid.innerHTML = '';
    ['D', 'S', 'C', 'P', 'J', 'S', 'Y'].forEach(d => {
        const el = document.createElement('div');
        el.className = 'text-[11px] py-1'; el.style.color = 'var(--text-40)'; el.textContent = d;
        grid.appendChild(el);
    });
    const firstDay = new Date(year, month, 1);
    let startOffset = firstDay.getDay(); // 0=Sun
    startOffset = (startOffset + 6) % 7; // make Monday first
    for (let i = 0; i < startOffset; i++) grid.appendChild(document.createElement('div'));
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    for (let d = 1; d <= daysInMonth; d++) {
        const dateStr = new Date(year, month, d).toISOString().slice(0, 10);
        const isToday = d === now.getDate();
        const active = !!state.streakHistory[dateStr];
        const cell = document.createElement('div');
        cell.className = 'text-xs rounded-lg py-1.5';
        cell.textContent = d;
        cell.style.backgroundColor = active ? 'rgba(193,90,46,0.7)' : 'var(--bg-card-alt)';
        cell.style.color = active ? '#0B1220' : 'var(--text-55)';
        cell.style.fontWeight = active ? '700' : '400';
        if (isToday) cell.style.outline = '1.5px solid #2AA89E';
        grid.appendChild(cell);
    }
}

/* ---------- REFERAL ---------- */
if (!state.referralCode) {
    state.referralCode = 'BY-' + Math.random().toString(36).slice(2, 8).toUpperCase();
    ls.set('by_referral_code', state.referralCode);
}
state.referralCode = ls.get('by_referral_code', state.referralCode);
state.referralCount = ls.get('by_referral_count', 0);
function renderReferral() {
    document.getElementById('ref-link-input').value = `https://bilimyoli.uz/join?ref=${state.referralCode}`;
    document.getElementById('ref-count').textContent = state.referralCount;
    document.getElementById('ref-bonus').textContent = state.referralCount * 50;
}
document.getElementById('ref-copy-btn').addEventListener('click', () => {
    const input = document.getElementById('ref-link-input');
    input.select();
    navigator.clipboard?.writeText(input.value).then(() => showToast('Havola nusxalandi!', '📋')).catch(() => showToast('Havola tanlandi, endi nusxalang', '📋'));
});
document.getElementById('ref-simulate-btn').addEventListener('click', () => {
    state.referralCount++;
    ls.set('by_referral_count', state.referralCount);
    state.points += 50;
    renderReferral();
    showToast("Yangi do'st qo'shildi, +50 ball!", '🎉');
});

/* ---------- OVOZLI MASHQ (voice Q&A via Web Speech API) ---------- */
const voicePool = [...quizQuestions.map(q => ({ subject: q.subject, q: q.q, a: q.options[q.correct] })), ...flashcards.map(f => ({ subject: f.tag, q: f.front, a: f.back }))];
let voiceCurrent = null;
function pickVoiceQuestion() {
    voiceCurrent = voicePool[Math.floor(Math.random() * voicePool.length)];
    document.getElementById('voice-subject-tag').textContent = voiceCurrent.subject.toUpperCase();
    document.getElementById('voice-question-text').textContent = voiceCurrent.q;
    document.getElementById('voice-feedback').textContent = '';
}
document.getElementById('voice-next-btn').addEventListener('click', pickVoiceQuestion);
document.getElementById('voice-play-btn').addEventListener('click', () => {
    if (!voiceCurrent) pickVoiceQuestion();
    if (!('speechSynthesis' in window)) { showToast('Brauzeringiz ovozli o\'qishni qo\'llab-quvvatlamaydi', '⚠️'); return; }
    const utter = new SpeechSynthesisUtterance(voiceCurrent.q);
    utter.lang = 'ru-RU';
    speechSynthesis.cancel();
    speechSynthesis.speak(utter);
});
document.getElementById('voice-listen-btn').addEventListener('click', () => {
    if (!voiceCurrent) pickVoiceQuestion();
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const feedback = document.getElementById('voice-feedback');
    if (!SR) { feedback.textContent = "⚠️ Brauzeringiz ovoz tanishni qo'llab-quvvatlamaydi (Chrome'da sinab ko'ring)."; feedback.style.color = '#F2A15C'; return; }
    const rec = new SR();
    rec.lang = 'uz-UZ';
    feedback.textContent = '🎙️ Tinglanmoqda...';
    feedback.style.color = 'var(--text-60)';
    rec.onresult = (e) => {
        const said = e.results[0][0].transcript.toLowerCase();
        const answerWords = voiceCurrent.a.toLowerCase().split(/\W+/).filter(w => w.length > 2);
        const hit = answerWords.some(w => said.includes(w));
        if (hit) { feedback.textContent = `✅ To'g'ri! Siz aytdingiz: "${said}"`; feedback.style.color = '#2AA89E'; }
        else { feedback.textContent = `❌ Deyarli emas. Siz aytdingiz: "${said}" — to'g'ri javob: "${voiceCurrent.a}"`; feedback.style.color = '#C15A2E'; }
    };
    rec.onerror = () => { feedback.textContent = '⚠️ Ovoz aniqlanmadi, qaytadan urinib ko\'ring.'; feedback.style.color = '#F2A15C'; };
    rec.start();
});

/* ---------- PWA INSTALL + PUSH-STYLE NOTIFICATION ---------- */
let deferredInstallPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    const btn = document.getElementById('pwa-install-btn');
    btn.disabled = false;
    btn.style.opacity = '1';
    btn.textContent = "📲 Ilovani o'rnatish";
});
document.getElementById('pwa-install-btn').addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
});
if (window.matchMedia('(display-mode: standalone)').matches) {
    const btn = document.getElementById('pwa-install-btn');
    btn.textContent = '✓ Ilova sifatida ishlamoqda';
}

const notifStatus = document.getElementById('notif-status');
function updateNotifStatus() {
    if (!('Notification' in window)) { notifStatus.textContent = "Brauzeringiz bildirishnomani qo'llab-quvvatlamaydi."; return; }
    const perm = Notification.permission;
    notifStatus.textContent = perm === 'granted' ? '✅ Yoqilgan — kunlik eslatmalar faol' : perm === 'denied' ? '⛔ Rad etilgan — brauzer sozlamalaridan yoqing' : 'Hali yoqilmagan';
}
function fireNotification(title, body) {
    try {
        if (navigator.serviceWorker && navigator.serviceWorker.ready) {
            navigator.serviceWorker.ready.then(reg => reg.showNotification(title, { body, icon: 'icon-192.png' })).catch(() => new Notification(title, { body }));
        } else {
            new Notification(title, { body });
        }
    } catch (e) { /* ignore — permission may have changed */ }
}
// Local daily-reminder check: runs once per app load and every 30 min while the
// tab stays open. NOTE: this is a local, in-browser reminder — not a true server
// push notification, since that would require a push server + subscription.
function checkDailyReminder() {
    if (Notification.permission !== 'granted') return;
    const today = new Date().toISOString().slice(0, 10);
    const lastNotified = ls.get('by_last_notif_date', '');
    const hour = new Date().getHours();
    if (!state.markedToday && hour >= 18 && lastNotified !== today) {
        fireNotification("Bilim Yo'li — eslatma", "Bugun hali mavzu belgilamadingiz — olovingizni o'chirmang, hoziroq kirib davom eting! 🔥");
        ls.set('by_last_notif_date', today);
    }
}
document.getElementById('notif-enable-btn').addEventListener('click', async () => {
    if (!('Notification' in window)) { showToast("Brauzeringiz bildirishnomani qo'llab-quvvatlamaydi", '⚠️'); return; }
    const perm = await Notification.requestPermission();
    updateNotifStatus();
    if (perm === 'granted') {
        showToast('Eslatmalar yoqildi! (lokal, brauzer darajasida)', '🔔');
        setTimeout(() => fireNotification('Bilim Yo\'li', "Ajoyib! Endi kunlik eslatmalar shu qurilmada ko'rinadi."), 3000);
        checkDailyReminder();
    }
});
updateNotifStatus();
checkDailyReminder();
setInterval(checkDailyReminder, 30 * 60 * 1000);

if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch(() => { /* offline demo — ignore if unavailable */ });
    });
}

/* ---------- HISOBOT / PDF (teacher report, exported via print) ---------- */
function renderReport() {
    document.getElementById('report-date').textContent = new Date().toLocaleDateString('uz-UZ');
    const rows = document.getElementById('report-rows');
    rows.innerHTML = '';
    teacherRows.forEach(r => {
        const tr = document.createElement('tr');
        tr.style.borderTop = '1px solid var(--border-faint)';
        tr.innerHTML = `<td class="py-2">${r.name}</td><td class="py-2">${r.tests}</td><td class="py-2">${r.avg}</td>`;
        rows.appendChild(tr);
    });
}
document.getElementById('report-pdf-btn').addEventListener('click', () => {
    renderReport();
    window.print();
});

/* ============================================================
   FOKUS / POMODORO TAYMER
   ============================================================ */
state.pomo = {
    minutes: 25,
    secondsLeft: 25 * 60,
    running: false,
    interval: null,
};
state.pomoSessions = ls.get('by_pomo_sessions', []); // [{date, minutes}]

const pomoRingCircumference = 603; // 2*pi*96, matches stroke-dasharray in HTML
function renderPomodoro() {
    const min = Math.floor(state.pomo.secondsLeft / 60).toString().padStart(2, '0');
    const sec = (state.pomo.secondsLeft % 60).toString().padStart(2, '0');
    const displayEl = document.getElementById('pomo-display');
    if (displayEl) displayEl.textContent = `${min}:${sec}`;
    const ring = document.getElementById('pomo-ring');
    if (ring) {
        const total = state.pomo.minutes * 60;
        const frac = total > 0 ? state.pomo.secondsLeft / total : 0;
        ring.style.strokeDashoffset = String(pomoRingCircumference * (1 - frac));
    }
    document.querySelectorAll('.pomo-len-btn').forEach(b => {
        const on = Number(b.dataset.min) === state.pomo.minutes;
        b.style.backgroundColor = on ? '#C15A2E' : 'var(--bg-card-alt)';
        b.style.color = on ? '#0B1220' : 'var(--text-primary)';
        b.style.border = '1px solid ' + (on ? '#C15A2E' : 'var(--border-mid)');
    });
    const today = new Date().toISOString().slice(0, 10);
    const todaySessions = state.pomoSessions.filter(s => s.date === today);
    const totalMin = state.pomoSessions.reduce((a, s) => a + s.minutes, 0);
    const cEl = document.getElementById('pomo-today-count');
    const tEl = document.getElementById('pomo-total-min');
    if (cEl) cEl.textContent = todaySessions.length;
    if (tEl) tEl.textContent = totalMin;
    const listEl = document.getElementById('pomo-session-list');
    if (listEl) {
        if (state.pomoSessions.length === 0) {
            listEl.innerHTML = `<p class="text-sm" style="color:var(--text-45);">Hali sessiya yo'q. Taymerni ishga tushiring!</p>`;
        } else {
            listEl.innerHTML = [...state.pomoSessions].reverse().slice(0, 12).map(s => `
                <div class="flex items-center justify-between rounded-lg px-3 py-2" style="background-color:var(--bg-card-alt);">
                    <span class="text-sm" style="color:var(--text-primary);">🍅 ${s.minutes} daqiqa</span>
                    <span class="text-xs" style="color:var(--text-45); font-family:'JetBrains Mono',monospace;">${s.date}</span>
                </div>`).join('');
        }
    }
}
document.querySelectorAll('.pomo-len-btn').forEach(b => {
    b.addEventListener('click', () => {
        if (state.pomo.running) return;
        state.pomo.minutes = Number(b.dataset.min);
        state.pomo.secondsLeft = state.pomo.minutes * 60;
        renderPomodoro();
    });
});
function startPomodoro() {
    if (state.pomo.running) return;
    state.pomo.running = true;
    const btn = document.getElementById('pomo-start-btn');
    if (btn) btn.textContent = '⏸️ Davom etmoqda...';
    showToast("Fokus sessiyasi boshlandi — omad!", '🍅');
    state.pomo.interval = setInterval(() => {
        state.pomo.secondsLeft -= 1;
        if (state.pomo.secondsLeft <= 0) {
            clearInterval(state.pomo.interval);
            state.pomo.running = false;
            state.pomo.secondsLeft = 0;
            renderPomodoro();
            completePomodoroSession();
            return;
        }
        renderPomodoro();
    }, 1000);
}
function completePomodoroSession() {
    state.pomoSessions.push({ date: new Date().toISOString().slice(0, 10), minutes: state.pomo.minutes });
    ls.set('by_pomo_sessions', state.pomoSessions);
    state.points += 8;
    renderBadges();
    renderTree();
    renderLeaderboard();
    showToast(`Fokus sessiyasi tugadi! +8 ball 🎉`, '✅');
    const btn = document.getElementById('pomo-start-btn');
    if (btn) btn.textContent = '▶️ Boshlash';
    state.pomo.secondsLeft = state.pomo.minutes * 60;
    renderPomodoro();
}
const pomoStartBtn = document.getElementById('pomo-start-btn');
if (pomoStartBtn) pomoStartBtn.addEventListener('click', startPomodoro);
const pomoResetBtn = document.getElementById('pomo-reset-btn');
if (pomoResetBtn) pomoResetBtn.addEventListener('click', () => {
    clearInterval(state.pomo.interval);
    state.pomo.running = false;
    state.pomo.secondsLeft = state.pomo.minutes * 60;
    const btn = document.getElementById('pomo-start-btn');
    if (btn) btn.textContent = '▶️ Boshlash';
    renderPomodoro();
});

/* ============================================================
   O'SISH DARAXTI — visual growth tied to total points
   ============================================================ */
const treeStages = [
    { min: 0, icon: '🌰', name: "Urug'", desc: "Endi boshladingiz — birinchi ballaringizni to'plang." },
    { min: 40, icon: '🌱', name: "Nihol", desc: "Yaxshi boshlanish! Davom eting." },
    { min: 120, icon: '🌿', name: "Yosh o'simlik", desc: "Ildizlar mustahkamlanmoqda." },
    { min: 250, icon: '🪴', name: "Barra daraxtcha", desc: "Bilimingiz shakllanmoqda." },
    { min: 450, icon: '🌳', name: "Yashil daraxt", desc: "Ajoyib — siz izchilsiz!" },
    { min: 700, icon: '🌳✨', name: "Gullagan daraxt", desc: "Sizning mehnatingiz meva bermoqda." },
    { min: 1000, icon: '🌸🌳🌸', name: "Buyuk bilim bog'i", desc: "Eng yuqori bosqich — siz ustozsiz!" },
];
function treeStageIndex(points) {
    let idx = 0;
    treeStages.forEach((s, i) => { if (points >= s.min) idx = i; });
    return idx;
}
function renderTree() {
    const wrap = document.getElementById('tree-svg-wrap');
    if (!wrap) return;
    const idx = treeStageIndex(state.points);
    const stage = treeStages[idx];
    const next = treeStages[idx + 1];
    wrap.innerHTML = `<span class="bk-grow" style="font-size:96px; line-height:1; filter:drop-shadow(0 12px 20px rgba(42,168,158,0.25));">${stage.icon}</span>`;
    document.getElementById('tree-stage-name').textContent = stage.name;
    document.getElementById('tree-stage-desc').textContent = stage.desc;
    const curEl = document.getElementById('tree-points-current');
    const nextEl = document.getElementById('tree-points-next');
    const fillEl = document.getElementById('tree-progress-fill');
    if (curEl) curEl.textContent = state.points;
    if (next) {
        if (nextEl) nextEl.textContent = next.min;
        const span = next.min - stage.min;
        const pct = span > 0 ? Math.min(100, Math.round(((state.points - stage.min) / span) * 100)) : 100;
        if (fillEl) fillEl.style.width = pct + '%';
    } else {
        if (nextEl) nextEl.textContent = stage.min;
        if (fillEl) fillEl.style.width = '100%';
    }
    const listEl = document.getElementById('tree-stage-list');
    if (listEl) {
        listEl.innerHTML = treeStages.map((s, i) => `
            <div class="flex items-center gap-3 rounded-xl px-3 py-2.5" style="background-color:${i === idx ? 'rgba(42,168,158,0.12)' : 'var(--bg-card-alt)'}; border:1px solid ${i === idx ? 'rgba(42,168,158,0.35)' : 'var(--border-subtle)'};">
                <span class="text-2xl">${s.icon}</span>
                <div class="flex-1">
                    <p class="text-sm font-semibold" style="color:var(--text-primary);">${s.name}</p>
                    <p class="text-xs" style="color:var(--text-45);">${s.min}+ ball</p>
                </div>
                ${i <= idx ? '<span style="color:#2AA89E;">✓</span>' : ''}
            </div>`).join('');
    }
}

/* ============================================================
   DO'ST BILAN DUEL — same-device turn-based quiz race
   ============================================================ */
state.duel = null;
function pickDuelQuestions() {
    const shuffled = [...quizQuestions].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, 5);
}
const duelStartBtn = document.getElementById('duel-start-btn');
if (duelStartBtn) duelStartBtn.addEventListener('click', () => {
    const p1 = document.getElementById('duel-p1-name').value.trim() || "O'yinchi 1";
    const p2 = document.getElementById('duel-p2-name').value.trim() || "O'yinchi 2";
    state.duel = {
        names: { 1: p1, 2: p2 },
        questions: pickDuelQuestions(),
        qIdx: 0,
        turn: 1,
        scores: { 1: 0, 2: 0 },
        qStart: Date.now(),
        times: { 1: 0, 2: 0 },
    };
    document.getElementById('duel-setup').classList.add('hidden');
    document.getElementById('duel-result').classList.add('hidden');
    document.getElementById('duel-play').classList.remove('hidden');
    renderDuelQuestion();
});
function renderDuelQuestion() {
    const d = state.duel;
    if (!d) return;
    const q = d.questions[d.qIdx];
    document.getElementById('duel-turn-label').textContent = `🎯 ${d.names[d.turn]} navbati`;
    document.getElementById('duel-progress-label').textContent = `${d.qIdx + 1} / ${d.questions.length}-savol`;
    document.getElementById('duel-question').textContent = q.q;
    const optsEl = document.getElementById('duel-options');
    optsEl.innerHTML = '';
    d.qStart = Date.now();
    q.options.forEach((opt, oi) => {
        const btn = document.createElement('button');
        btn.className = 'text-left px-4 py-3 rounded-xl text-sm font-medium';
        btn.style.backgroundColor = 'var(--bg-card-alt)';
        btn.style.border = '1px solid var(--border-mid)';
        btn.style.color = 'var(--text-primary)';
        btn.textContent = opt;
        btn.addEventListener('click', () => answerDuel(oi));
        optsEl.appendChild(btn);
    });
}
function answerDuel(oi) {
    const d = state.duel;
    if (!d) return;
    const q = d.questions[d.qIdx];
    const elapsed = (Date.now() - d.qStart) / 1000;
    d.times[d.turn] += elapsed;
    if (oi === q.correct) d.scores[d.turn] += 1;
    if (d.turn === 1) {
        d.turn = 2;
        renderDuelQuestion();
    } else {
        d.turn = 1;
        d.qIdx += 1;
        if (d.qIdx >= d.questions.length) { finishDuel(); return; }
        renderDuelQuestion();
    }
}
function finishDuel() {
    const d = state.duel;
    document.getElementById('duel-play').classList.add('hidden');
    document.getElementById('duel-result').classList.remove('hidden');
    let winner, text;
    if (d.scores[1] > d.scores[2]) { winner = d.names[1]; }
    else if (d.scores[2] > d.scores[1]) { winner = d.names[2]; }
    else { winner = d.times[1] <= d.times[2] ? d.names[1] : d.names[2]; }
    document.getElementById('duel-winner-text').textContent = `🎉 G'olib: ${winner}!`;
    document.getElementById('duel-score-text').textContent =
        `${d.names[1]}: ${d.scores[1]}/${d.questions.length} to'g'ri (${d.times[1].toFixed(1)}s) · ${d.names[2]}: ${d.scores[2]}/${d.questions.length} to'g'ri (${d.times[2].toFixed(1)}s)`;
    state.points += 15;
    renderBadges();
    renderTree();
    showToast("Duel yakunlandi! Ishtirok uchun +15 ball", '⚔️');
}
const duelAgainBtn = document.getElementById('duel-again-btn');
if (duelAgainBtn) duelAgainBtn.addEventListener('click', () => {
    document.getElementById('duel-result').classList.add('hidden');
    document.getElementById('duel-setup').classList.remove('hidden');
});

/* ============================================================
   E'LONLAR TAXTASI — teacher announcements board (localStorage)
   ============================================================ */
state.announcements = ls.get('by_announcements', []); // [{title, text, date}]
function renderAnnouncements() {
    const listEl = document.getElementById('elon-list');
    if (!listEl) return;
    if (state.announcements.length === 0) {
        listEl.innerHTML = `<p class="text-sm" style="color:var(--text-45);">Hozircha e'lonlar yo'q.</p>`;
        return;
    }
    listEl.innerHTML = [...state.announcements].reverse().map((a, i) => `
        <div class="rounded-xl p-4" style="background-color:var(--bg-card-alt); border:1px solid var(--border-subtle);">
            <div class="flex items-start justify-between gap-2">
                <p class="font-semibold text-sm" style="color:var(--text-primary);">📢 ${a.title}</p>
                <span class="text-xs whitespace-nowrap" style="color:var(--text-40); font-family:'JetBrains Mono',monospace;">${a.date}</span>
            </div>
            <p class="text-sm mt-1.5" style="color:var(--text-60);">${a.text}</p>
        </div>`).join('');
}
const elonAddBtn = document.getElementById('elon-add-btn');
if (elonAddBtn) elonAddBtn.addEventListener('click', () => {
    const title = document.getElementById('elon-title-input').value.trim();
    const text = document.getElementById('elon-text-input').value.trim();
    if (!title || !text) { showToast("Sarlavha va matnni to'ldiring", '⚠️'); return; }
    state.announcements.push({ title, text, date: new Date().toLocaleDateString('uz-UZ') });
    ls.set('by_announcements', state.announcements);
    document.getElementById('elon-title-input').value = '';
    document.getElementById('elon-text-input').value = '';
    renderAnnouncements();
    showToast("E'lon joylandi!", '📢');
});

/* ============================================================
   SUDRAB MOSLASHTIRISH MASHQI — drag & drop term matching
   (tap-to-select fallback works on touch devices)
   ============================================================ */
state.mashq = { selectedTerm: null, matched: new Set(), pairs: [] };
function buildMashqPairs() {
    const pool = [...flashcards].sort(() => Math.random() - 0.5).slice(0, 5);
    state.mashq.pairs = pool.map((f, i) => ({ id: i, term: f.front, def: f.back }));
    state.mashq.matched = new Set();
    state.mashq.selectedTerm = null;
}
function renderMatchExercise() {
    if (state.mashq.pairs.length === 0) buildMashqPairs();
    const termsEl = document.getElementById('mashq-terms');
    const defsEl = document.getElementById('mashq-defs');
    if (!termsEl || !defsEl) return;
    const shuffledDefs = [...state.mashq.pairs].sort(() => Math.random() - 0.5);
    termsEl.innerHTML = '';
    state.mashq.pairs.forEach(p => {
        const isMatched = state.mashq.matched.has(p.id);
        const isSelected = state.mashq.selectedTerm === p.id;
        const el = document.createElement('div');
        el.draggable = !isMatched;
        el.className = 'px-4 py-3 rounded-xl text-sm font-medium cursor-pointer select-none';
        el.style.backgroundColor = isMatched ? 'rgba(42,168,158,0.15)' : (isSelected ? 'rgba(193,90,46,0.18)' : 'var(--bg-card-alt)');
        el.style.border = '1px solid ' + (isMatched ? 'rgba(42,168,158,0.4)' : (isSelected ? '#C15A2E' : 'var(--border-mid)'));
        el.style.color = 'var(--text-primary)';
        el.style.opacity = isMatched ? '0.55' : '1';
        el.textContent = (isMatched ? '✓ ' : '') + p.term;
        if (!isMatched) {
            el.addEventListener('click', () => { state.mashq.selectedTerm = p.id; renderMatchExercise(); });
            el.addEventListener('dragstart', (e) => e.dataTransfer.setData('text/plain', String(p.id)));
        }
        termsEl.appendChild(el);
    });
    defsEl.innerHTML = '';
    shuffledDefs.forEach(p => {
        const isMatched = state.mashq.matched.has(p.id);
        const el = document.createElement('div');
        el.className = 'px-4 py-3 rounded-xl text-sm';
        el.style.backgroundColor = isMatched ? 'rgba(42,168,158,0.15)' : 'var(--bg-card-alt)';
        el.style.border = '1px solid ' + (isMatched ? 'rgba(42,168,158,0.4)' : 'var(--border-mid)');
        el.style.color = isMatched ? 'var(--text-50)' : 'var(--text-70)';
        el.style.opacity = isMatched ? '0.55' : '1';
        el.textContent = (isMatched ? '✓ ' : '') + p.def;
        if (!isMatched) {
            el.addEventListener('click', () => tryMashqMatch(p.id));
            el.addEventListener('dragover', (e) => e.preventDefault());
            el.addEventListener('drop', (e) => { e.preventDefault(); const id = Number(e.dataTransfer.getData('text/plain')); tryMashqMatch(id, p.id); });
        }
        defsEl.appendChild(el);
    });
    const total = state.mashq.pairs.length;
    const done = state.mashq.matched.size;
    const statusEl = document.getElementById('mashq-status');
    if (statusEl) statusEl.textContent = done >= total ? `🎉 Barchasi to'g'ri moslashtirildi! +${total * 2} ball` : `${done} / ${total} juftlik topildi`;
}
function tryMashqMatch(defId, dragTermId) {
    const termId = dragTermId !== undefined ? dragTermId : state.mashq.selectedTerm;
    if (termId === null || termId === undefined) { showToast("Avval atamani tanlang", '⚠️'); return; }
    if (termId === defId) {
        state.mashq.matched.add(termId);
        state.mashq.selectedTerm = null;
        if (state.mashq.matched.size === state.mashq.pairs.length) {
            state.points += state.mashq.pairs.length * 2;
            renderBadges();
            renderTree();
            showToast("Mashq yakunlandi! Ball qo'shildi 🎉", '✅');
        }
    } else {
        state.mashq.selectedTerm = null;
        showToast("To'g'ri kelmadi, qaytadan urinib ko'ring", '❌');
    }
    renderMatchExercise();
}
const mashqShuffleBtn = document.getElementById('mashq-shuffle-btn');
if (mashqShuffleBtn) mashqShuffleBtn.addEventListener('click', () => { buildMashqPairs(); renderMatchExercise(); });

/* ============================================================
   PDF KONSPEKT — one-page downloadable summary per topic
   ============================================================ */
function renderKonspektList() {
    const wrap = document.getElementById('konspekt-list');
    if (!wrap) return;
    wrap.innerHTML = '';
    subjects.forEach((s) => {
        s.topics.forEach((t) => {
            const card = document.createElement('div');
            card.className = 'rounded-xl p-4';
            card.style.backgroundColor = 'var(--bg-card-alt)';
            card.style.border = '1px solid var(--border-subtle)';
            card.innerHTML = `
                <p class="text-xs mb-1" style="color:${s.color}; font-family:'JetBrains Mono',monospace;">${s.name}</p>
                <p class="text-sm font-semibold mb-3" style="color:var(--text-primary);">${t}</p>
                <button class="konspekt-dl-btn text-xs font-semibold px-3 py-2 rounded-full w-full" style="background-color:${s.color}22; color:${s.color}; border:1px solid ${s.color}55;">⬇️ PDF yuklab olish</button>
            `;
            card.querySelector('.konspekt-dl-btn').addEventListener('click', () => downloadKonspektPdf(s, t));
            wrap.appendChild(card);
        });
    });
}
function downloadKonspektPdf(subject, topic) {
    if (!window.jspdf) { showToast("PDF generatori yuklanmadi", '⚠️'); return; }
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text(topic, 15, 20);
    doc.setFontSize(11);
    doc.setTextColor(120);
    doc.text(`Fan: ${subject.name}  ·  Bilim Yo'li konspekti`, 15, 28);
    doc.setDrawColor(200);
    doc.line(15, 32, 195, 32);
    doc.setFontSize(12);
    doc.setTextColor(30);
    const bodyLines = doc.splitTextToSize(
        `Ushbu konspekt "${topic}" mavzusi bo'yicha asosiy tushunchalarni qisqacha eslatib turish uchun mo'ljallangan.\n\n` +
        `• Mavzuning ta'rifi va asosiy tushunchalarini o'z so'zlaringiz bilan qayta yozib chiqing.\n` +
        `• Har bir formulani kamida 2-3 misolda qo'llab ko'ring.\n` +
        `• Video darsdagi asosiy fikrlarni shu yerga qo'shimcha qilib yozib qo'ying.\n` +
        `• DTM testlarida bu mavzu bo'yicha uchraydigan tipik savol turlarini eslang.\n\n` +
        `Eslatma: bu — o'quvchi o'zi to'ldirishi mumkin bo'lgan shablon konspekt.`,
        180);
    doc.text(bodyLines, 15, 45);
    doc.save(`${subject.name}_${topic}.pdf`.replace(/\s+/g, '_'));
    showToast("PDF yuklab olindi", '🗂️');
}

/* ============================================================
   ZAXIRA — export / import full local progress as JSON
   ============================================================ */
function collectBackupData() {
    const data = {};
    try {
        Object.keys(localStorage).forEach(k => { if (k.startsWith('by_')) data[k] = localStorage.getItem(k); });
    } catch (e) { /* ignore */ }
    return { exportedAt: new Date().toISOString(), app: "Bilim Yo'li", data };
}
const backupExportBtn = document.getElementById('backup-export-btn');
if (backupExportBtn) backupExportBtn.addEventListener('click', () => {
    const payload = collectBackupData();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bilim-yoli-zaxira-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast("Zaxira fayli yuklab olindi", '💾');
});
const backupImportBtn = document.getElementById('backup-import-btn');
const backupImportInput = document.getElementById('backup-import-input');
if (backupImportBtn && backupImportInput) {
    backupImportBtn.addEventListener('click', () => backupImportInput.click());
    backupImportInput.addEventListener('change', () => {
        const file = backupImportInput.files[0];
        if (!file) return;
        const statusEl = document.getElementById('backup-import-status');
        const reader = new FileReader();
        reader.onload = () => {
            try {
                const parsed = JSON.parse(reader.result);
                if (!parsed.data) throw new Error('invalid');
                Object.entries(parsed.data).forEach(([k, v]) => { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } });
                if (statusEl) statusEl.textContent = "✅ Muvaffaqiyatli tiklandi! Sahifa qayta yuklanmoqda...";
                showToast("Zaxira tiklandi!", '✅');
                setTimeout(() => location.reload(), 1200);
            } catch (e) {
                if (statusEl) statusEl.textContent = "⚠️ Fayl noto'g'ri formatda.";
                showToast("Faylni o'qib bo'lmadi", '⚠️');
            }
        };
        reader.readAsText(file);
    });
}

showMorePanel('ozquiz');
renderTree();

/* ============================================================
   ZAIF JOYLAR TAHLILI — accuracy per subject from quiz history
   ============================================================ */
function renderWeakAreas() {
    const barsEl = document.getElementById('tahlil-bars');
    const emptyEl = document.getElementById('tahlil-empty');
    const recEl = document.getElementById('tahlil-recommend');
    if (!barsEl) return;
    const entries = Object.entries(state.subjectStats).filter(([, s]) => s.total > 0);
    if (entries.length === 0) {
        barsEl.innerHTML = '';
        emptyEl.classList.remove('hidden');
        recEl.innerHTML = `<p class="text-sm" style="color:var(--text-55);">Test yechganingizdan so'ng, eng ko'p e'tibor talab qiladigan fanlar shu yerda tavsiya qilinadi.</p>`;
        return;
    }
    emptyEl.classList.add('hidden');
    const withPct = entries.map(([name, s]) => ({ name, pct: Math.round((s.correct / s.total) * 100), total: s.total }))
        .sort((a, b) => a.pct - b.pct);
    barsEl.innerHTML = withPct.map(s => {
        const color = s.pct >= 70 ? '#2AA89E' : s.pct >= 40 ? '#F2A15C' : '#C15A2E';
        return `
            <div>
                <div class="flex items-center justify-between mb-1.5">
                    <span class="text-sm font-medium" style="color:var(--text-primary);">${s.name}</span>
                    <span class="text-xs" style="color:var(--text-45); font-family:'JetBrains Mono',monospace;">${s.pct}% · ${s.total} savol</span>
                </div>
                <div class="progress-track h-2.5"><div class="progress-fill h-2.5" style="width:${s.pct}%; background-color:${color};"></div></div>
            </div>`;
    }).join('');
    const weakest = withPct.slice(0, 2);
    recEl.innerHTML = weakest.map(s => {
        const si = subjects.findIndex(sub => sub.name === s.name);
        return `
            <div class="rounded-xl p-4" style="background-color:rgba(11,18,32,0.25); border:1px solid rgba(255,255,255,0.12);">
                <p class="text-sm font-semibold mb-1" style="color:#fff;">🎯 ${s.name}</p>
                <p class="text-xs mb-3" style="color:rgba(255,255,255,0.75);">Hozirgi aniqlik: ${s.pct}% — bu mavzularni takrorlab chiqish foydali bo'ladi.</p>
                <button class="tahlil-goto-btn text-xs font-semibold px-4 py-2 rounded-full" data-si="${si}"
                    style="background-color:#0B1220; color:#F2E6C9;">📚 Mavzularni ko'rish</button>
            </div>`;
    }).join('');
    recEl.querySelectorAll('.tahlil-goto-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const si = Number(btn.dataset.si);
            if (si >= 0) { currentSubjectIndex = si; }
            switchTab('fanlar');
            renderSubjectPills();
            renderSubjectTopics();
        });
    });
}

/* ============================================================
   SHAXSIY MAQSAD — monthly point goal tracker
   ============================================================ */
function currentMonthKey() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }
state.goal = ls.get('by_goal', null); // {target, baseline, month}
if (state.goal && state.goal.month !== currentMonthKey()) state.goal = null; // auto-reset each new month
function renderGoal() {
    const monthLabel = document.getElementById('goal-month-label');
    if (monthLabel) monthLabel.textContent = new Date().toLocaleDateString('uz-UZ', { month: 'long', year: 'numeric' }).toUpperCase();
    document.querySelectorAll('.goal-preset-btn').forEach(b => {
        const on = state.goal && Number(b.dataset.goal) === state.goal.target;
        b.style.backgroundColor = on ? '#C15A2E' : 'var(--bg-card-alt)';
        b.style.color = on ? '#0B1220' : 'var(--text-primary)';
        b.style.border = '1px solid ' + (on ? '#C15A2E' : 'var(--border-mid)');
    });
    const curEl = document.getElementById('goal-current-points');
    const targetEl = document.getElementById('goal-target-points');
    const fillEl = document.getElementById('goal-progress-fill');
    const statusEl = document.getElementById('goal-status-text');
    if (!state.goal) {
        if (curEl) curEl.textContent = '0';
        if (targetEl) targetEl.textContent = '—';
        if (fillEl) fillEl.style.width = '0%';
        if (statusEl) statusEl.textContent = "Hali maqsad belgilanmagan — chapdan sonni tanlang.";
        return;
    }
    const current = Math.max(0, state.points - state.goal.baseline);
    const pct = Math.min(100, Math.round((current / state.goal.target) * 100));
    if (curEl) curEl.textContent = current;
    if (targetEl) targetEl.textContent = state.goal.target;
    if (fillEl) fillEl.style.width = pct + '%';
    if (statusEl) statusEl.textContent = current >= state.goal.target
        ? "🎉 Tabriklaymiz — bu oylik maqsadga erishdingiz!"
        : `${state.goal.target - current} ball qoldi — davom eting!`;
}
function setGoal(target) {
    if (!target || target < 10) { showToast("Kamida 10 ball kiriting", '⚠️'); return; }
    state.goal = { target, baseline: state.points, month: currentMonthKey() };
    ls.set('by_goal', state.goal);
    renderGoal();
    showToast(`Maqsad belgilandi: ${target} ball!`, '🎯');
}
const goalSetBtn = document.getElementById('goal-set-btn');
if (goalSetBtn) goalSetBtn.addEventListener('click', () => setGoal(Number(document.getElementById('goal-input').value)));
document.querySelectorAll('.goal-preset-btn').forEach(b => b.addEventListener('click', () => setGoal(Number(b.dataset.goal))));

/* ============================================================
   FORUM / SAVOL-JAVOB — simple Q&A board (localStorage)
   ============================================================ */
state.forum = ls.get('by_forum', []); // [{id, author, tag, question, date, replies:[{author,text,date}]}]
function renderForum() {
    const listEl = document.getElementById('forum-list');
    const countEl = document.getElementById('forum-count');
    if (!listEl) return;
    if (countEl) countEl.textContent = state.forum.length;
    if (state.forum.length === 0) {
        listEl.innerHTML = `<p class="text-sm" style="color:var(--text-45);">Hali savollar yo'q — birinchi bo'lib savol bering!</p>`;
        return;
    }
    listEl.innerHTML = [...state.forum].reverse().map(t => `
        <div class="rounded-xl p-4" style="background-color:var(--bg-card-alt); border:1px solid var(--border-subtle);">
            <div class="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
                <span class="text-xs font-semibold px-2.5 py-1 rounded-full" style="background-color:rgba(44,111,166,0.18); color:#2C6FA6;">${t.tag || 'Umumiy'}</span>
                <span class="text-xs" style="color:var(--text-40); font-family:'JetBrains Mono',monospace;">${t.date}</span>
            </div>
            <p class="text-sm font-semibold mb-1" style="color:var(--text-primary);">${t.question}</p>
            <p class="text-xs mb-3" style="color:var(--text-45);">— ${t.author}</p>
            <div class="flex flex-col gap-2 mb-3">
                ${(t.replies || []).map(r => `
                    <div class="rounded-lg px-3 py-2" style="background-color:var(--bg-page);">
                        <p class="text-xs" style="color:var(--text-primary);">${r.text}</p>
                        <p class="text-[11px] mt-0.5" style="color:var(--text-40);">— ${r.author}, ${r.date}</p>
                    </div>`).join('')}
            </div>
            <div class="flex gap-2">
                <input class="forum-reply-input flex-1 px-3 py-2 rounded-lg text-xs outline-none" data-id="${t.id}"
                    placeholder="Javob yozish..." style="background-color:var(--bg-page); border:1px solid var(--border-mid); color:var(--text-primary);">
                <button class="forum-reply-btn text-xs font-semibold px-3 py-2 rounded-full" data-id="${t.id}"
                    style="background-color:#2AA89E; color:#0B1220;">Yuborish</button>
            </div>
        </div>`).join('');
    listEl.querySelectorAll('.forum-reply-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const id = btn.dataset.id;
            const input = listEl.querySelector(`.forum-reply-input[data-id="${id}"]`);
            const text = input.value.trim();
            if (!text) return;
            const thread = state.forum.find(t => String(t.id) === String(id));
            if (!thread) return;
            if (!thread.replies) thread.replies = [];
            thread.replies.push({ author: state.name || 'Mehmon', text, date: new Date().toLocaleDateString('uz-UZ') });
            ls.set('by_forum', state.forum);
            renderForum();
            showToast('Javob qo\'shildi', '💭');
        });
    });
}
const forumPostBtn = document.getElementById('forum-post-btn');
if (forumPostBtn) forumPostBtn.addEventListener('click', () => {
    const author = document.getElementById('forum-author-input').value.trim() || 'Mehmon';
    const tag = document.getElementById('forum-tag-input').value.trim();
    const question = document.getElementById('forum-question-input').value.trim();
    if (!question) { showToast("Savol matnini kiriting", '⚠️'); return; }
    state.forum.push({ id: Date.now(), author, tag, question, date: new Date().toLocaleDateString('uz-UZ'), replies: [] });
    ls.set('by_forum', state.forum);
    document.getElementById('forum-question-input').value = '';
    renderForum();
    showToast("Savolingiz joylandi!", '✅');
});

/* ============================================================
   HAFTALIK "KUN QAHRAMONI" — most active learner this week
   ============================================================ */
function renderWeekHero() {
    const nameEl = document.getElementById('week-hero-name');
    const subEl = document.getElementById('week-hero-sub');
    if (!nameEl) return;
    const all = [...leaderboardFriends, { name: state.name || 'Siz', points: state.points }];
    all.sort((a, b) => b.points - a.points);
    const top = all[0];
    nameEl.textContent = top.name === (state.name || 'Siz') ? `${top.name} — bu sizsiz! 🎉` : top.name;
    subEl.textContent = `${top.points} ball bilan bu hafta yetakchi. Uni quvib yetish uchun testlar yeching va streak'ni saqlang!`;
}
renderWeekHero();

/* ============================================================
   INSHO / MATN TEKSHIRUVI — rule-based writing feedback
   (NOT real AI grammar checking — heuristic only, clearly labeled in UI)
   ============================================================ */
function analyzeEssay(text) {
    const trimmed = text.trim();
    const words = trimmed.length ? trimmed.split(/\s+/) : [];
    const sentences = trimmed.split(/[.!?]+/).map(s => s.trim()).filter(Boolean);
    const wordCount = words.length;
    const sentCount = sentences.length || 1;
    const avgSentenceLen = Math.round((wordCount / sentCount) * 10) / 10;

    const freq = {};
    words.forEach(w => {
        const clean = w.toLowerCase().replace(/[.,!?;:()"']/g, '');
        if (clean.length < 4) return;
        freq[clean] = (freq[clean] || 0) + 1;
    });
    const repeated = Object.entries(freq).filter(([, c]) => c >= 4).sort((a, b) => b[1] - a[1]).slice(0, 5);

    const longSentences = sentences.filter(s => s.split(/\s+/).length > 28).length;
    const veryShortSentences = sentences.filter(s => s.split(/\s+/).length < 4 && s.length > 0).length;

    const notes = [];
    if (wordCount < 60) notes.push({ type: 'warn', text: "Matn juda qisqa — DTM insholari odatda kamida 150-200 so'zdan iborat bo'ladi." });
    else if (wordCount < 150) notes.push({ type: 'info', text: "Matn hajmi o'rtacha — fikrlaringizni yanada kengaytirsangiz bo'ladi." });
    else notes.push({ type: 'good', text: "Matn hajmi yetarli darajada." });

    if (avgSentenceLen > 22) notes.push({ type: 'warn', text: `O'rtacha gap uzunligi ${avgSentenceLen} so'z — juda uzun gaplar o'qishni qiyinlashtiradi, ularni ikkiga bo'lib yozib ko'ring.` });
    else notes.push({ type: 'good', text: `O'rtacha gap uzunligi (${avgSentenceLen} so'z) o'qish uchun qulay.` });

    if (longSentences > 0) notes.push({ type: 'warn', text: `${longSentences} ta gap 28 so'zdan uzun — ularni qisqartirish tavsiya etiladi.` });
    if (veryShortSentences > 2) notes.push({ type: 'info', text: `${veryShortSentences} ta juda qisqa gap bor — bu ba'zan uslub uchun yaxshi, lekin ko'p bo'lsa matn "uzuq-yuluq" ko'rinishi mumkin.` });

    if (repeated.length > 0) notes.push({ type: 'warn', text: `Ko'p takrorlanayotgan so'zlar: ${repeated.map(([w, c]) => `"${w}" (${c}x)`).join(', ')} — sinonimlardan foydalanib ko'ring.` });
    else notes.push({ type: 'good', text: "So'z takrorlanishi sezilarli emas." });

    const hasConclusionWord = /(xulosa|shunday qilib|demak|umuman olganda)/i.test(trimmed);
    if (sentCount >= 4 && !hasConclusionWord) notes.push({ type: 'info', text: "Matningizda aniq xulosa jumlasi sezilmadi — \"xulosa qilib aytganda...\" kabi ibora bilan yakunlab ko'ring." });

    return { wordCount, sentCount, avgSentenceLen, notes };
}
const inshoCheckBtn = document.getElementById('insho-check-btn');
if (inshoCheckBtn) inshoCheckBtn.addEventListener('click', () => {
    const text = document.getElementById('insho-text-input').value;
    const resultEl = document.getElementById('insho-result');
    if (!text.trim()) { showToast("Avval matn yozing", '⚠️'); return; }
    const r = analyzeEssay(text);
    const iconFor = { good: '✅', warn: '⚠️', info: 'ℹ️' };
    const colorFor = { good: '#2AA89E', warn: '#C15A2E', info: '#2C6FA6' };
    resultEl.innerHTML = `
        <div class="grid grid-cols-3 gap-2 mb-2">
            <div class="rounded-lg p-3 text-center" style="background-color:var(--bg-card-alt);">
                <p class="text-lg font-bold" style="font-family:'JetBrains Mono',monospace; color:var(--text-primary);">${r.wordCount}</p>
                <p class="text-[10px]" style="color:var(--text-45);">so'z</p>
            </div>
            <div class="rounded-lg p-3 text-center" style="background-color:var(--bg-card-alt);">
                <p class="text-lg font-bold" style="font-family:'JetBrains Mono',monospace; color:var(--text-primary);">${r.sentCount}</p>
                <p class="text-[10px]" style="color:var(--text-45);">gap</p>
            </div>
            <div class="rounded-lg p-3 text-center" style="background-color:var(--bg-card-alt);">
                <p class="text-lg font-bold" style="font-family:'JetBrains Mono',monospace; color:var(--text-primary);">${r.avgSentenceLen}</p>
                <p class="text-[10px]" style="color:var(--text-45);">o'rt. gap uzunligi</p>
            </div>
        </div>
        ${r.notes.map(n => `
            <div class="rounded-lg px-3 py-2.5 flex gap-2 items-start" style="background-color:${colorFor[n.type]}14; border:1px solid ${colorFor[n.type]}35;">
                <span>${iconFor[n.type]}</span>
                <span class="text-xs" style="color:var(--text-primary);">${n.text}</span>
            </div>`).join('')}
    `;
    state.points += 5;
    renderBadges();
    renderTree();
    showToast("Matn tahlil qilindi! +5 ball", '📝');
});

/* ============================================================
   OTA-ONA UCHUN HAFTALIK HISOBOT — send simulation (demo) + real PDF export
   ============================================================ */
const kabSendReportBtn = document.getElementById('kab-send-report-btn');
if (kabSendReportBtn) kabSendReportBtn.addEventListener('click', () => {
    kabSendReportBtn.disabled = true;
    const original = kabSendReportBtn.textContent;
    kabSendReportBtn.textContent = '⏳ Yuborilmoqda...';
    setTimeout(() => {
        kabSendReportBtn.textContent = '✅ Yuborildi (demo)';
        showToast("Haftalik hisobot ota-onaga yuborildi (demo simulyatsiya)", '✉️');
        setTimeout(() => { kabSendReportBtn.textContent = original; kabSendReportBtn.disabled = false; }, 2500);
    }, 900);
});

const kabPdfReportBtn = document.getElementById('kab-pdf-report-btn');
if (kabPdfReportBtn) kabPdfReportBtn.addEventListener('click', () => {
    if (!window.jspdf) { showToast("PDF generatori yuklanmadi", '⚠️'); return; }
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    const studentName = state.name || "O'quvchi";
    const today = new Date().toLocaleDateString('uz-UZ');

    doc.setFontSize(20);
    doc.text("Bilim Yo'li — Haftalik hisobot", 15, 20);
    doc.setFontSize(11);
    doc.setTextColor(120);
    doc.text(`O'quvchi: ${studentName}   ·   Sana: ${today}`, 15, 28);
    doc.setDrawColor(200);
    doc.line(15, 33, 195, 33);

    const weekAgo = new Date(); weekAgo.setDate(weekAgo.getDate() - 7);
    const weekHistory = state.quizHistory.filter(h => new Date(h.date) >= weekAgo);
    const avgPct = weekHistory.length > 0
        ? Math.round(weekHistory.reduce((s, h) => s + (h.correct / h.total * 100), 0) / weekHistory.length)
        : null;

    doc.setFontSize(13);
    doc.setTextColor(30);
    doc.text('Umumiy ko\'rsatkichlar', 15, 45);
    doc.setFontSize(11);
    doc.setTextColor(60);
    doc.text(`• Shu hafta yechilgan testlar soni: ${weekHistory.length}`, 18, 53);
    doc.text(`• Haftalik o'rtacha aniqlik: ${avgPct !== null ? avgPct + '%' : "ma'lumot yo'q"}`, 18, 60);
    doc.text(`• Jami ball: ${state.points}`, 18, 67);
    doc.text(`• Kunlik olov (streak): ${state.streak} kun`, 18, 74);

    const subjEntries = Object.entries(state.subjectStats).filter(([, s]) => s.total > 0);
    doc.setFontSize(13);
    doc.setTextColor(30);
    doc.text("Fanlar bo'yicha aniqlik", 15, 88);
    doc.setFontSize(11);
    doc.setTextColor(60);
    let y = 96;
    if (subjEntries.length === 0) {
        doc.text("Hali test yechilmagan.", 18, y);
        y += 7;
    } else {
        subjEntries.map(([name, s]) => ({ name, pct: Math.round((s.correct / s.total) * 100), total: s.total }))
            .sort((a, b) => b.pct - a.pct)
            .forEach(s => {
                doc.text(`• ${s.name}: ${s.pct}% to'g'ri (${s.total} savol)`, 18, y);
                y += 7;
            });
    }

    y += 6;
    doc.setFontSize(13);
    doc.setTextColor(30);
    doc.text('Tavsiya', 15, y);
    y += 8;
    doc.setFontSize(11);
    doc.setTextColor(60);
    const recText = subjEntries.length > 0
        ? `Eng ko'p e'tibor talab qiladigan fan — ${subjEntries.map(([name, s]) => ({ name, pct: Math.round(s.correct / s.total * 100) })).sort((a, b) => a.pct - b.pct)[0].name}. Shu fan bo'yicha qo'shimcha mashqlar tavsiya etiladi.`
        : "Farzandingiz hali test yechmagan — testlar orqali bilim darajasini kuzatib borishni tavsiya qilamiz.";
    doc.text(doc.splitTextToSize(recText, 175), 18, y);

    doc.setFontSize(9);
    doc.setTextColor(150);
    doc.text("Ushbu hisobot Bilim Yo'li ilovasi tomonidan avtomatik yaratildi.", 15, 285);

    doc.save(`hisobot-${studentName}-${today}.pdf`.replace(/\s+/g, '_'));
    showToast('Hisobot PDF yuklab olindi', '📄');
});

/* ============================================================
   INIT
   ============================================================ */
applyTheme(state.theme);
applyFontScale(state.fontScale);
applyLanguage(state.lang);
renderBookmarkBadge();
switchTab('home');
maybeShowOnboarding();

/* ============================================================
   SCROLL-REVEAL — fade+rise section headers & cards into view
   ============================================================ */
(function setupScrollReveal() {
    const targets = document.querySelectorAll('.reveal');
    if (!('IntersectionObserver' in window) || targets.length === 0) {
        targets.forEach(el => el.classList.add('revealed'));
        return;
    }
    const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry, i) => {
            if (entry.isIntersecting) {
                setTimeout(() => entry.target.classList.add('revealed'), (i % 4) * 70);
                observer.unobserve(entry.target);
            }
        });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    targets.forEach(el => observer.observe(el));
    // reveal anything already in view on first paint (e.g. above-the-fold content
    // right after switching tabs) without waiting for a scroll event
    setTimeout(() => {
        targets.forEach(el => {
            const r = el.getBoundingClientRect();
            if (r.top < window.innerHeight && r.bottom > 0) el.classList.add('revealed');
        });
    }, 50);
})();

// re-run reveal check whenever a tab switches, since newly-shown panels'
// .reveal elements may already sit in the viewport
const _origSwitchTab = switchTab;
switchTab = function (name) {
    _origSwitchTab(name);
    requestAnimationFrame(() => {
        document.querySelectorAll('.tab-panel:not(.hidden) .reveal:not(.revealed)').forEach(el => {
            const r = el.getBoundingClientRect();
            if (r.top < window.innerHeight && r.bottom > 0) el.classList.add('revealed');
        });
    });
};

/* ============================================================
   DTM'GACHA COUNTDOWN — homepage exam countdown widget
   ============================================================ */
function defaultDtmDate() {
    // default to the next 1-June if no date has been set yet
    const now = new Date();
    let year = now.getFullYear();
    if (now > new Date(year, 5, 1)) year += 1;
    return `${year}-06-01`;
}
state.dtmDate = ls.get('by_dtm_date', defaultDtmDate());
function renderDtmCountdown() {
    const display = document.getElementById('dtm-countdown-display');
    const input = document.getElementById('dtm-date-input');
    if (!display) return;
    input.value = state.dtmDate;
    const target = new Date(state.dtmDate + 'T00:00:00');
    const now = new Date();
    const diffMs = target - now;
    if (diffMs <= 0) {
        display.innerHTML = `<span style="color:var(--text-primary); font-family:'Fraunces',serif; font-size:18px;">Omad tilaymiz! 🍀</span>`;
        return;
    }
    const days = Math.floor(diffMs / 86400000);
    const hours = Math.floor((diffMs % 86400000) / 3600000);
    const blocks = [{ v: days, l: 'kun' }, { v: hours, l: 'soat' }];
    display.innerHTML = blocks.map(b => `
        <div>
            <p class="text-2xl font-bold" style="font-family:'JetBrains Mono',monospace; color:var(--text-primary);">${b.v}</p>
            <p class="text-[10px]" style="color:var(--text-45);">${b.l}</p>
        </div>`).join('<span style="color:var(--text-40); font-size:20px; align-self:flex-start; margin-top:2px;">:</span>');
}
const dtmSaveBtn = document.getElementById('dtm-date-save-btn');
if (dtmSaveBtn) dtmSaveBtn.addEventListener('click', () => {
    const val = document.getElementById('dtm-date-input').value;
    if (!val) { showToast("Sanani tanlang", '⚠️'); return; }
    state.dtmDate = val;
    ls.set('by_dtm_date', val);
    renderDtmCountdown();
    showToast('DTM sanasi saqlandi', '⏳');
});
renderDtmCountdown();
setInterval(renderDtmCountdown, 60 * 60 * 1000);

/* ============================================================
   SERTIFIKAT GENERATORI — subject-completion PDF certificate
   ============================================================ */
function subjectCompletionPct(si) {
    const subj = subjects[si];
    const total = subj.topics.length;
    let sum = 0;
    subj.topics.forEach((_, ti) => { sum += (state.videoProgress[si + ':' + ti] || 0); });
    return Math.round(sum / total);
}
function renderCertificateList() {
    const wrap = document.getElementById('sertifikat-list');
    if (!wrap) return;
    wrap.innerHTML = subjects.map((s, si) => {
        const pct = subjectCompletionPct(si);
        const done = pct >= 100;
        return `
        <div class="rounded-xl p-4" style="background-color:var(--bg-card-alt); border:1px solid var(--border-subtle);">
            <p class="text-sm font-semibold mb-2" style="color:var(--text-primary);">${s.name}</p>
            <div class="progress-track h-2 mb-2"><div class="progress-fill h-2" style="width:${pct}%; background-color:${s.color};"></div></div>
            <p class="text-xs mb-3" style="color:var(--text-45);">${pct}% tugallangan</p>
            <button class="cert-dl-btn text-xs font-semibold px-3 py-2 rounded-full w-full" data-si="${si}"
                ${done ? '' : 'disabled'}
                style="background-color:${done ? s.color + '22' : 'var(--bg-page)'}; color:${done ? s.color : 'var(--text-40)'}; border:1px solid ${done ? s.color + '55' : 'var(--border-mid)'};">
                ${done ? '🎓 Sertifikatni yuklab olish' : "Video darslarni tugating"}
            </button>
        </div>`;
    }).join('');
    wrap.querySelectorAll('.cert-dl-btn:not(:disabled)').forEach(btn => {
        btn.addEventListener('click', () => downloadCertificate(subjects[Number(btn.dataset.si)]));
    });
}
function downloadCertificate(subject) {
    if (!window.jspdf) { showToast("PDF generatori yuklanmadi", '⚠️'); return; }
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'landscape' });
    const W = doc.internal.pageSize.getWidth();
    const H = doc.internal.pageSize.getHeight();
    const studentName = state.name || "O'quvchi";

    // background
    doc.setFillColor(15, 27, 45);
    doc.rect(0, 0, W, H, 'F');
    // decorative border
    doc.setDrawColor(242, 230, 201);
    doc.setLineWidth(1.2);
    doc.rect(10, 10, W - 20, H - 20);
    doc.setDrawColor(193, 90, 46);
    doc.setLineWidth(0.6);
    doc.rect(14, 14, W - 28, H - 28);
    // rainbow strip
    const stripColors = [[44, 111, 166], [42, 168, 158], [193, 90, 46]];
    stripColors.forEach((c, i) => { doc.setFillColor(...c); doc.rect(14 + i * ((W - 28) / 3), H - 20, (W - 28) / 3, 4, 'F'); });

    doc.setTextColor(242, 230, 201);
    doc.setFont('times', 'bold');
    doc.setFontSize(14);
    doc.text("BILIM YO'LI", W / 2, 32, { align: 'center' });
    doc.setFontSize(28);
    doc.text('SERTIFIKAT', W / 2, 48, { align: 'center' });

    doc.setFont('times', 'normal');
    doc.setFontSize(12);
    doc.text('ushbu sertifikat quyidagi shaxsga topshiriladi:', W / 2, 66, { align: 'center' });

    doc.setFont('times', 'bolditalic');
    doc.setFontSize(26);
    doc.setTextColor(42, 168, 158);
    doc.text(studentName, W / 2, 84, { align: 'center' });

    doc.setFont('times', 'normal');
    doc.setFontSize(13);
    doc.setTextColor(242, 230, 201);
    doc.text(`"${subject.name}" fani bo'yicha barcha video darslarni muvaffaqiyatli`, W / 2, 100, { align: 'center' });
    doc.text("tugatgani uchun mazkur sertifikat bilan taqdirlanadi.", W / 2, 108, { align: 'center' });

    doc.setFontSize(10);
    doc.setTextColor(180, 180, 180);
    doc.text(new Date().toLocaleDateString('uz-UZ'), W / 2, 130, { align: 'center' });

    doc.save(`sertifikat-${subject.name}-${studentName}.pdf`.replace(/\s+/g, '_'));
    showToast('Sertifikat yuklab olindi! 🎓', '🎓');
    state.points += 25;
    renderBadges();
    renderTree();
}

/* ============================================================
   YOPIQ GURUH / SINF REYTINGI — local private leaderboard
   ============================================================ */
state.guruh = ls.get('by_guruh', { name: '', members: [] }); // members: [{name, points}]
function renderGroupMembers() {
    const listEl = document.getElementById('guruh-member-list');
    if (!listEl) return;
    document.getElementById('guruh-name-input').value = state.guruh.name || '';
    if (state.guruh.members.length === 0) {
        listEl.innerHTML = `<p class="text-sm" style="color:var(--text-45);">Hali a'zo qo'shilmagan.</p>`;
        return;
    }
    listEl.innerHTML = state.guruh.members.map((m, i) => `
        <div class="flex items-center justify-between px-3 py-2 rounded-lg" style="background-color:var(--bg-card-alt);">
            <span class="text-sm" style="color:var(--text-primary);">${m.name}</span>
            <button class="guruh-remove-btn text-xs" data-i="${i}" style="color:var(--text-40);">✕</button>
        </div>`).join('');
    listEl.querySelectorAll('.guruh-remove-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            state.guruh.members.splice(Number(btn.dataset.i), 1);
            ls.set('by_guruh', state.guruh);
            renderGroupMembers();
            renderGroupLeaderboard();
        });
    });
}
function renderGroupLeaderboard() {
    renderGroupMembers();
    const titleEl = document.getElementById('guruh-title');
    const boardEl = document.getElementById('guruh-leaderboard');
    if (!boardEl) return;
    titleEl.textContent = state.guruh.name ? `"${state.guruh.name}" reytingi` : 'Guruh reytingi';
    if (state.guruh.members.length === 0) {
        boardEl.innerHTML = `<p class="text-sm" style="color:var(--text-45);">Reytingni ko'rish uchun avval a'zolar qo'shing.</p>`;
        return;
    }
    const all = [...state.guruh.members, { name: state.name || 'Siz', points: state.points, isMe: true }];
    all.sort((a, b) => b.points - a.points);
    boardEl.innerHTML = all.map((p, i) => `
        <div class="flex items-center justify-between px-3 py-3 rounded-xl mb-1" style="background-color:${p.isMe ? 'rgba(42,168,158,0.15)' : 'transparent'};">
            <div class="flex items-center gap-3">
                <span style="font-family:'JetBrains Mono',monospace; color:var(--text-50); width:20px;">${i + 1}</span>
                <span style="color:var(--text-primary); font-weight:${p.isMe ? '700' : '500'};">${p.name}${p.isMe ? ' (siz)' : ''}</span>
            </div>
            <span style="font-family:'JetBrains Mono',monospace; color:#2AA89E;">${p.points} ball</span>
        </div>`).join('');
}
const guruhAddBtn = document.getElementById('guruh-add-btn');
if (guruhAddBtn) guruhAddBtn.addEventListener('click', () => {
    const nameInput = document.getElementById('guruh-member-input');
    const name = nameInput.value.trim();
    if (!name) { showToast("Ism kiriting", '⚠️'); return; }
    state.guruh.members.push({ name, points: 20 + Math.floor(Math.random() * 180) });
    ls.set('by_guruh', state.guruh);
    nameInput.value = '';
    renderGroupMembers();
    renderGroupLeaderboard();
    showToast(`${name} guruhga qo'shildi`, '👥');
});
const guruhNameInput = document.getElementById('guruh-name-input');
if (guruhNameInput) guruhNameInput.addEventListener('change', () => {
    state.guruh.name = guruhNameInput.value.trim();
    ls.set('by_guruh', state.guruh);
    renderGroupLeaderboard();
});
const guruhShuffleBtn = document.getElementById('guruh-shuffle-btn');
if (guruhShuffleBtn) guruhShuffleBtn.addEventListener('click', () => {
    state.guruh.members.forEach(m => { m.points = Math.max(0, m.points + Math.floor(Math.random() * 41) - 20); });
    ls.set('by_guruh', state.guruh);
    renderGroupLeaderboard();
    showToast("Guruh reytingi yangilandi (simulyatsiya)", '↺');
});

/* ============================================================
   TALAFFUZ MASHQI — Web Speech API (browser-native, no backend)
   ============================================================ */
const talaffuzWords = flashcards.map(f => f.front);
state.talaffuzIdx = 0;
let talaffuzRecognition = null;
function renderTalaffuz() {
    const wordEl = document.getElementById('talaffuz-word');
    const warnEl = document.getElementById('talaffuz-support-warning');
    if (!wordEl) return;
    wordEl.textContent = talaffuzWords[state.talaffuzIdx % talaffuzWords.length];
    document.getElementById('talaffuz-heard').textContent = "Mikrofon tugmasini bosib, so'zni ayting...";
    document.getElementById('talaffuz-result').textContent = '';
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    warnEl.classList.toggle('hidden', !!Recognition);
    document.getElementById('talaffuz-mic-btn').disabled = !Recognition;
}
function normalizeForCompare(s) {
    return s.toLowerCase().replace(/[.,!?;:()"']/g, '').trim();
}
document.getElementById('talaffuz-next-btn').addEventListener('click', () => {
    state.talaffuzIdx = (state.talaffuzIdx + 1) % talaffuzWords.length;
    renderTalaffuz();
});
document.getElementById('talaffuz-mic-btn').addEventListener('click', () => {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) { showToast("Brauzeringiz bu funksiyani qo'llab-quvvatlamaydi", '⚠️'); return; }
    const heardEl = document.getElementById('talaffuz-heard');
    const resultEl = document.getElementById('talaffuz-result');
    const micBtn = document.getElementById('talaffuz-mic-btn');
    talaffuzRecognition = new Recognition();
    talaffuzRecognition.lang = 'uz-UZ';
    talaffuzRecognition.interimResults = false;
    talaffuzRecognition.maxAlternatives = 3;
    micBtn.textContent = '🔴';
    heardEl.textContent = 'Tinglanmoqda...';
    resultEl.textContent = '';
    talaffuzRecognition.onresult = (e) => {
        const transcripts = Array.from(e.results[0]).map(r => r.transcript);
        heardEl.textContent = `Eshitilgan: "${transcripts[0]}"`;
        const target = normalizeForCompare(talaffuzWords[state.talaffuzIdx % talaffuzWords.length]);
        const match = transcripts.some(t => normalizeForCompare(t).includes(target) || target.includes(normalizeForCompare(t)));
        if (match) {
            resultEl.textContent = "✅ To'g'ri talaffuz qildingiz!";
            resultEl.style.color = '#2AA89E';
            state.points += 3;
            renderBadges();
            renderTree();
        } else {
            resultEl.textContent = "❌ Mos kelmadi — yana urinib ko'ring.";
            resultEl.style.color = '#C15A2E';
        }
    };
    talaffuzRecognition.onerror = () => {
        heardEl.textContent = "Ovozni aniqlab bo'lmadi — mikrofonga ruxsat berilganini tekshiring.";
    };
    talaffuzRecognition.onend = () => { micBtn.textContent = '🎤'; };
    try { talaffuzRecognition.start(); } catch (e) { /* already running */ }
});

/* ============================================================
   O'QITUVCHI UCHUN TEST YARATISH VOSITASI
   ============================================================ */
state.customQuiz = ls.get('by_custom_quiz', []); // [{q, options:[4], correct}]
function renderOquvTestOptionsInputs() {
    const wrap = document.getElementById('oquvtest-options-wrap');
    const select = document.getElementById('oquvtest-correct-select');
    wrap.innerHTML = [0, 1, 2, 3].map(i => `
        <input type="text" class="oquvtest-opt-input w-full px-4 py-2.5 rounded-lg text-sm outline-none" data-i="${i}"
            placeholder="${i + 1}-variant" style="background-color:var(--bg-card-alt); border:1px solid var(--border-mid); color:var(--text-primary);">
    `).join('');
    select.innerHTML = [0, 1, 2, 3].map(i => `<option value="${i}">${i + 1}-variant</option>`).join('');
}
function renderOquvTest() {
    renderOquvTestOptionsInputs();
    const listEl = document.getElementById('oquvtest-list');
    const countEl = document.getElementById('oquvtest-count');
    countEl.textContent = state.customQuiz.length;
    if (state.customQuiz.length === 0) {
        listEl.innerHTML = `<p class="text-sm" style="color:var(--text-45);">Hali savol qo'shilmagan.</p>`;
        return;
    }
    listEl.innerHTML = state.customQuiz.map((q, i) => `
        <div class="rounded-lg px-3 py-2.5 flex items-start justify-between gap-2" style="background-color:var(--bg-card-alt);">
            <div>
                <p class="text-sm font-medium" style="color:var(--text-primary);">${i + 1}. ${q.q}</p>
                <p class="text-xs mt-0.5" style="color:#2AA89E;">✓ ${q.options[q.correct]}</p>
            </div>
            <button class="oquvtest-del-btn text-xs" data-i="${i}" style="color:var(--text-40);">✕</button>
        </div>`).join('');
    listEl.querySelectorAll('.oquvtest-del-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            state.customQuiz.splice(Number(btn.dataset.i), 1);
            ls.set('by_custom_quiz', state.customQuiz);
            renderOquvTest();
        });
    });
}
document.getElementById('oquvtest-add-btn').addEventListener('click', () => {
    const q = document.getElementById('oquvtest-q-input').value.trim();
    const options = Array.from(document.querySelectorAll('.oquvtest-opt-input')).map(i => i.value.trim());
    const correct = Number(document.getElementById('oquvtest-correct-select').value);
    if (!q || options.some(o => !o)) { showToast("Savol va barcha 4 variantni to'ldiring", '⚠️'); return; }
    state.customQuiz.push({ q, options, correct });
    ls.set('by_custom_quiz', state.customQuiz);
    document.getElementById('oquvtest-q-input').value = '';
    renderOquvTestOptionsInputs();
    renderOquvTest();
    showToast("Savol qo'shildi!", '✅');
});
document.getElementById('oquvtest-export-btn').addEventListener('click', () => {
    if (state.customQuiz.length === 0) { showToast("Avval savol qo'shing", '⚠️'); return; }
    const blob = new Blob([JSON.stringify({ app: "Bilim Yo'li custom quiz", questions: state.customQuiz }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `test-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
    showToast('Test JSON fayl qilib yuklab olindi', '📤');
});
const oquvtestImportInput = document.getElementById('oquvtest-import-input');
document.getElementById('oquvtest-import-btn').addEventListener('click', () => oquvtestImportInput.click());
oquvtestImportInput.addEventListener('change', () => {
    const file = oquvtestImportInput.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
        try {
            const parsed = JSON.parse(reader.result);
            if (!Array.isArray(parsed.questions)) throw new Error('invalid');
            state.customQuiz = state.customQuiz.concat(parsed.questions);
            ls.set('by_custom_quiz', state.customQuiz);
            renderOquvTest();
            showToast(`${parsed.questions.length} ta savol import qilindi`, '📥');
        } catch (e) {
            showToast("Fayl noto'g'ri formatda", '⚠️');
        }
    };
    reader.readAsText(file);
});
let oquvtestPlayState = null;
document.getElementById('oquvtest-start-btn').addEventListener('click', () => {
    if (state.customQuiz.length === 0) { showToast("Avval savol qo'shing yoki import qiling", '⚠️'); return; }
    oquvtestPlayState = { idx: 0, correct: 0, questions: [...state.customQuiz].sort(() => Math.random() - 0.5) };
    document.getElementById('oquvtest-result').classList.add('hidden');
    document.getElementById('oquvtest-play').classList.remove('hidden');
    renderOquvTestQuestion();
});
function renderOquvTestQuestion() {
    const s = oquvtestPlayState;
    const q = s.questions[s.idx];
    document.getElementById('oquvtest-play-progress').textContent = `${s.idx + 1} / ${s.questions.length}-savol`;
    document.getElementById('oquvtest-play-question').textContent = q.q;
    const optsEl = document.getElementById('oquvtest-play-options');
    optsEl.innerHTML = '';
    q.options.forEach((opt, oi) => {
        const btn = document.createElement('button');
        btn.className = 'text-left px-4 py-3 rounded-xl text-sm font-medium';
        btn.style.backgroundColor = 'var(--bg-card-alt)';
        btn.style.border = '1px solid var(--border-mid)';
        btn.style.color = 'var(--text-primary)';
        btn.textContent = opt;
        btn.addEventListener('click', () => {
            if (oi === q.correct) s.correct += 1;
            s.idx += 1;
            if (s.idx >= s.questions.length) finishOquvTest(); else renderOquvTestQuestion();
        });
        optsEl.appendChild(btn);
    });
}
function finishOquvTest() {
    const s = oquvtestPlayState;
    document.getElementById('oquvtest-play').classList.add('hidden');
    document.getElementById('oquvtest-result').classList.remove('hidden');
    document.getElementById('oquvtest-result-text').textContent = `Natija: ${s.correct} / ${s.questions.length} to'g'ri javob`;
    state.points += s.correct * 4;
    renderBadges();
    renderTree();
}

/* ============================================================
   RIPPLE — global click feedback on rounded-full buttons
   ============================================================ */
document.addEventListener('click', (e) => {
    const btn = e.target.closest('button[class*="rounded-full"], .btn');
    if (!btn || btn.disabled) return;
    btn.classList.add('bk-ripple');
    const rect = btn.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height);
    const circle = document.createElement('span');
    circle.className = 'bk-ripple-circle';
    circle.style.width = circle.style.height = size + 'px';
    circle.style.left = (e.clientX - rect.left - size / 2) + 'px';
    circle.style.top = (e.clientY - rect.top - size / 2) + 'px';
    btn.appendChild(circle);
    setTimeout(() => circle.remove(), 650);
});

/* ============================================================
   ACCESSIBILITY — keyboard arrow navigation for main nav + ESC to close modals
   ============================================================ */
const mainNavEl = document.getElementById('main-nav');
if (mainNavEl) {
    mainNavEl.addEventListener('keydown', (e) => {
        if (!['ArrowRight', 'ArrowLeft'].includes(e.key)) return;
        const btns = Array.from(mainNavEl.querySelectorAll('.tab-btn'));
        const curIdx = btns.indexOf(document.activeElement);
        if (curIdx === -1) return;
        e.preventDefault();
        const nextIdx = e.key === 'ArrowRight' ? (curIdx + 1) % btns.length : (curIdx - 1 + btns.length) % btns.length;
        btns[nextIdx].focus();
    });
    mainNavEl.addEventListener('click', (e) => {
        const btn = e.target.closest('.tab-btn');
        if (!btn) return;
        mainNavEl.querySelectorAll('.tab-btn').forEach(b => b.setAttribute('aria-selected', String(b === btn)));
    });
}
document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    ['video-modal-overlay', 'onboarding-overlay'].forEach(id => {
        const el = document.getElementById(id);
        if (el && !el.classList.contains('hidden')) el.classList.add('hidden');
    });
});

/* local-only backup shortcut on the Bulut panel (reuses the export logic above) */
const backupExportBtn2 = document.getElementById('backup-export-btn-2');
if (backupExportBtn2) backupExportBtn2.addEventListener('click', () => document.getElementById('backup-export-btn').click());   