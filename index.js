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
    streak: 0,
    markedToday: false,
    points: 0,
    mistakes: [],      // {question, chosen, correct}
    quizAnswered: {},  // questionIndex -> true
    quizCorrectCount: 0,
    flashcardIndex: 0,
    flashcardFlipped: false,
    flashcardsSeen: new Set(),
    badgesUnlocked: new Set(),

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
    timerRunning: false,
    timerInterval: null,
    timerFinished: false,

    // --- flashcard spaced repetition (Leitner-style boxes 0..3) ---
    fcBoxes: {},        // cardIndex -> box level (0 = new/hard, 3 = mastered)
    fcOrder: [],         // current review order of card indices

    // --- extra features state (persisted) ---
    videoProgress: ls.get('by_video_progress', {}),      // "subjIdx:topicIdx" -> percent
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
        items.push({ type: 'Fan', label: s.name, sub: s.count, action: () => { currentSubjectIndex = si; switchTab('fanlar'); renderSubjectPills(); renderSubjectTopics(); } });
        s.topics.forEach((t, ti) => {
            items.push({ type: s.name, label: t, sub: 'Mavzu', action: () => { currentSubjectIndex = si; switchTab('fanlar'); renderSubjectPills(); renderSubjectTopics(); } });
        });
    });
    flashcards.forEach((f, fi) => {
        items.push({ type: f.tag, label: f.front, sub: 'Flashcard', action: () => { jumpToFlashcard(fi); switchTab('flashcard'); } });
    });
    return items;
}
const searchIndex = buildSearchIndex();

function renderSearchResults(query) {
    const q = query.trim().toLowerCase();
    searchResults.innerHTML = '';
    if (!q) return;
    const matches = searchIndex.filter(it => it.label.toLowerCase().includes(q) || it.type.toLowerCase().includes(q)).slice(0, 12);
    if (matches.length === 0) {
        searchResults.innerHTML = `<p class="text-sm px-2 py-3" style="color:var(--text-45);">Hech narsa topilmadi.</p>`;
        return;
    }
    matches.forEach(m => {
        const row = document.createElement('button');
        row.className = 'text-left px-3 py-2.5 rounded-lg flex items-center justify-between gap-3';
        row.style.backgroundColor = 'var(--bg-card-alt)';
        row.innerHTML = `<span style="color:var(--text-primary); font-size:14px;">${m.label}</span><span style="color:var(--text-45); font-size:11px; font-family:'JetBrains Mono',monospace;">${m.type}</span>`;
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
    renderStreak();
    renderBadges();
    renderLeaderboard();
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
          <button class="bookmark-star text-xl" title="Sevimlilarga qo'shish" style="color:${isBookmarked ? '#F2A15C' : 'var(--text-40)'};">${isBookmarked ? '★' : '☆'}</button>
          <button class="dl-btn text-xs font-semibold px-3 py-2 rounded-full whitespace-nowrap" style="background-color:rgba(42,168,158,0.15); color:#2AA89E; border:1px solid rgba(42,168,158,0.3);">Offline yuklash</button>
        </div>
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
        ${pct === 0 ? "▶️ Videoni boshlash" : pct >= 100 ? "✓ Tomosha qilingan" : "▶️ Davom ettirish"}
      </button>
    `;
    const btn = wrap.querySelector('.video-progress-btn');
    btn.addEventListener('click', () => {
        let newPct = Math.min(100, (state.videoProgress[key] || 0) + 25 + Math.floor(Math.random() * 15));
        state.videoProgress[key] = newPct;
        ls.set('by_video_progress', state.videoProgress);
        wrap.querySelector('.video-pct').textContent = newPct + '%';
        wrap.querySelector('.video-fill').style.width = newPct + '%';
        btn.textContent = newPct >= 100 ? '✓ Tomosha qilingan' : '▶️ Davom ettirish';
        if (newPct >= 100) showToast('Video dars tugatildi!', '🎬');
    });
    return wrap;
}

/* ============================================================
   TEST TAB — quiz with mistake log, DTM-style timer, results
   ============================================================ */
const quizWrap = document.getElementById('quiz-wrap');
const mistakeList = document.getElementById('mistake-list');
const mistakeCount = document.getElementById('mistake-count');

state.quizDifficultyFilter = ls.get('by_quiz_diff', 'hammasi');

function renderQuiz() {
    quizWrap.innerHTML = '';
    let visibleCount = 0;
    quizQuestions.forEach((item, qi) => {
        const matches = state.quizDifficultyFilter === 'hammasi' || item.difficulty === state.quizDifficultyFilter;
        const block = document.createElement('div');
        block.className = (visibleCount > 0 && matches ? 'mt-10 pt-10' : '') + ' anim-in' + (matches ? '' : ' hidden');
        block.style.animationDelay = (qi * 0.08) + 's';
        if (visibleCount > 0 && matches) block.style.borderTop = '1px solid var(--border-subtle)';
        if (matches) visibleCount++;
        const diffTag = { oson: '🟢 OSON', orta: "🟡 O'RTA", qiyin: '🔴 QIYIN' }[item.difficulty] || '';
        block.innerHTML = `
      <p style="font-family:'JetBrains Mono',monospace; font-size:12px; color:var(--text-50);" class="mb-2">${item.subject.toUpperCase()} &middot; ${diffTag}</p>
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

function answerQuiz(qi, chosenIdx, block) {
    if (state.quizAnswered[qi] !== undefined) return;
    state.quizAnswered[qi] = chosenIdx;
    const item = quizQuestions[qi];
    const buttons = block.querySelectorAll('button');
    const isCorrect = chosenIdx === item.correct;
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
    showToast("Taymer ishga tushdi — 20 daqiqa!", '⏱️');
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
    const usedSeconds = (20 * 60) - state.timerSeconds;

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
}

/* ---------- certificate (canvas image) + share ---------- */
document.getElementById('cert-download-btn').addEventListener('click', () => {
    const total = quizQuestions.length;
    const correct = state.quizCorrectCount;
    const pct = Math.round(correct / total * 100);
    const canvas = document.createElement('canvas');
    canvas.width = 1000; canvas.height = 700;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 1000, 700);
    grad.addColorStop(0, '#0F1B2D'); grad.addColorStop(1, '#16243B');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 1000, 700);
    ctx.strokeStyle = '#2AA89E'; ctx.lineWidth = 6; ctx.strokeRect(30, 30, 940, 640);
    ctx.strokeStyle = '#C15A2E'; ctx.lineWidth = 2; ctx.strokeRect(46, 46, 908, 608);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#2AA89E'; ctx.font = '20px monospace'; ctx.fillText("BILIM YO'LI · DTM TAYYORGARLIK", 500, 140);
    ctx.fillStyle = '#F2E6C9'; ctx.font = 'bold 46px Georgia, serif'; ctx.fillText('SERTIFIKAT', 500, 220);
    ctx.font = '22px Georgia, serif'; ctx.fillStyle = '#F2E6C9';
    ctx.fillText(`Ushbu sertifikat`, 500, 300);
    ctx.font = 'bold 34px Georgia, serif'; ctx.fillStyle = '#F2A15C';
    ctx.fillText(state.name || "O'quvchi", 500, 350);
    ctx.font = '22px Georgia, serif'; ctx.fillStyle = '#F2E6C9';
    ctx.fillText(`ismiga, aralash testda ${correct}/${total} (${pct}%) natija`, 500, 400);
    ctx.fillText(`ko'rsatgani uchun taqdim etiladi.`, 500, 435);
    ctx.font = '16px monospace'; ctx.fillStyle = 'rgba(242,230,201,0.6)';
    ctx.fillText(new Date().toLocaleDateString('uz-UZ'), 500, 560);
    ctx.font = '14px monospace'; ctx.fillStyle = 'rgba(242,230,201,0.4)';
    ctx.fillText("bilimyoli.uz — namunaviy sertifikat", 500, 600);

    const link = document.createElement('a');
    link.download = `sertifikat-${(state.name || 'oquvchi').replace(/\s+/g, '_')}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    showToast('Sertifikat yuklab olindi!', '🖨️');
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
}
renderQuiz();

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
    badgesEl.innerHTML = '';
    badgeDefs.forEach(b => {
        const unlocked = b.check();
        if (unlocked) state.badgesUnlocked.add(b.id);
        const card = document.createElement('div');
        card.className = 'rounded-xl p-4 text-center';
        card.style.backgroundColor = unlocked ? 'rgba(42,168,158,0.12)' : 'var(--bg-card)';
        card.style.border = unlocked ? '1px solid rgba(42,168,158,0.4)' : '1px solid var(--border-subtle)';
        card.style.opacity = unlocked ? '1' : '0.4';
        card.innerHTML = `
      <p class="text-3xl mb-2">${b.icon}</p>
      <p style="color:var(--text-primary); font-weight:600; font-size:13px;">${b.name}</p>
      <p style="color:var(--text-50); font-size:11px;" class="mt-1">${b.desc}</p>
    `;
        badgesEl.appendChild(card);
    });
}
renderBadges();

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
}
document.querySelectorAll('.more-pill').forEach(b => {
    b.addEventListener('click', () => showMorePanel(b.dataset.more));
});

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
    notifStatus.textContent = perm === 'granted' ? '✅ Yoqilgan' : perm === 'denied' ? '⛔ Rad etilgan — brauzer sozlamalaridan yoqing' : 'Hali yoqilmagan';
}
document.getElementById('notif-enable-btn').addEventListener('click', async () => {
    if (!('Notification' in window)) { showToast("Brauzeringiz bildirishnomani qo'llab-quvvatlamaydi", '⚠️'); return; }
    const perm = await Notification.requestPermission();
    updateNotifStatus();
    if (perm === 'granted') {
        showToast('Eslatmalar yoqildi!', '🔔');
        setTimeout(() => {
            try { new Notification('Bilim Yo\'li', { body: "Bugun hali mavzu belgilamadingiz — kelib davom eting!" }); } catch (e) { /* ignore */ }
        }, 4000);
    }
});
updateNotifStatus();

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

showMorePanel('ozquiz');

/* ============================================================
   INIT
   ============================================================ */
applyTheme(state.theme);
applyFontScale(state.fontScale);
applyLanguage(state.lang);
renderBookmarkBadge();
switchTab('home');
maybeShowOnboarding();