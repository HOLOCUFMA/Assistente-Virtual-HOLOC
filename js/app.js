const firebaseConfig = {
    apiKey: "AIzaSyBVXgtWCflU3lcnOF0hPa_xVgzHxLRJq3I",
    authDomain: "holocponto.firebaseapp.com",
    databaseURL: "https://holocponto-default-rtdb.firebaseio.com",
    projectId: "holocponto",
    storageBucket: "holocponto.firebasestorage.app",
    messagingSenderId: "956673310647",
    appId: "1:956673310647:web:10153381174019f0a27232"
};
const ADMIN_UID_AUTORIZADO = 'HpXAqgOMXUeXoGl5005DO2Tmzbv2';
const FIREBASE_DB_URL = "https://holocponto-default-rtdb.firebaseio.com";
const PONTO_APP_URL = "https://holoc-ponto.vercel.app";
const STORAGE_KEY = 'holoc_ia_state_v3';
const SESSION_PIN_KEY = 'holoc_ia_active_pin_hash';
const PIN_ATTEMPTS_KEY = 'holoc_ia_pin_attempts_v1';
const FIREBASE_FREE_LIMIT_BYTES = 1024 * 1024 * 1024; // 1 GB (Plano Spark gratuito)
const GROQ_FREE_TPD_LIMIT = 500000;

const VISITOR_MAX_CHARS = 500;
const TEAM_MAX_CHARS = 1500;

if (typeof firebase !== 'undefined' && !firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}

const DEFAULT_TEAM_HINT = "Dica: mesma senha dos computadores do HOLOC";
const DEFAULT_TEAM_PASS_HASH = "a87113b8685c49ef02a74d6c4dc2f661714f4bc58f48bc3050cf2b91ca86c8be";

// ================= MONITORAMENTO DE CAPS LOCK =================
let isCapsLockActive = false;

function updateCapsLockIndicators() {
    const ids = [
        'chatCapsWarning',
        'createCapsWarning',
        'pinCapsWarning',
        'changePinCapsWarning',
        'orgCapsWarning'
    ];
    ids.forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        if (isCapsLockActive) {
            el.classList.add('visible');
        } else {
            el.classList.remove('visible');
        }
    });
}

function detectCapsLockEvent(e) {
    if (e && typeof e.getModifierState === 'function') {
        isCapsLockActive = Boolean(e.getModifierState('CapsLock'));
        updateCapsLockIndicators();
    }
}

window.addEventListener('keydown', detectCapsLockEvent, true);
window.addEventListener('keyup', detectCapsLockEvent, true);
window.addEventListener('mousedown', detectCapsLockEvent, true);

// ================= CONTROLE DE CARACTERES E TEXTAREA =================
function getMaxCharsForCurrentMode() {
    return currentMode === 'equipe' ? TEAM_MAX_CHARS : VISITOR_MAX_CHARS;
}

function handleChatInputResizeAndCount() {
    const inputEl = document.getElementById('userInput');
    const counterEl = document.getElementById('charCounterBadge');
    if (!inputEl || !counterEl) return;

    const maxChars = getMaxCharsForCurrentMode();
    inputEl.maxLength = maxChars;

    if (inputEl.value.length > maxChars) {
        inputEl.value = inputEl.value.slice(0, maxChars);
    }

    inputEl.style.height = 'auto';
    inputEl.style.height = Math.min(inputEl.scrollHeight, 130) + 'px';

    const len = inputEl.value.length;
    const ratio = len / maxChars;

    if (ratio >= 0.75) {
        counterEl.textContent = `${len} / ${maxChars}`;
        counterEl.classList.add('visible');
        counterEl.classList.remove('warn', 'limit');
        if (ratio >= 1) {
            counterEl.classList.add('limit');
        } else if (ratio >= 0.9) {
            counterEl.classList.add('warn');
        }
    } else {
        counterEl.classList.remove('visible', 'warn', 'limit');
    }
}

function toggleMobileSidebar() {
    document.getElementById('appSidebar').classList.toggle('open');
    document.getElementById('sidebarBackdrop').classList.toggle('open');
}

function closeMobileSidebar() {
    document.getElementById('appSidebar').classList.remove('open');
    document.getElementById('sidebarBackdrop').classList.remove('open');
}

function updateResponsivePlaceholder() {
    const inputEl = document.getElementById('userInput');
    if (!inputEl) return;
    const isMobile = window.innerWidth <= 768;
    inputEl.maxLength = getMaxCharsForCurrentMode();
    if (currentMode === 'equipe') {
        inputEl.placeholder = isMobile
            ? 'Pergunte suas horas ou peça ideias...'
            : 'Pergunte suas horas, metas semanais, quem está no HOLOC ou peça ideias...';
    } else {
        inputEl.placeholder = isMobile
            ? 'Digite sua dúvida sobre o HOLOC...'
            : 'Digite a sua dúvida sobre os projetos ou equipe...';
    }
    handleChatInputResizeAndCount();
}

window.addEventListener('resize', updateResponsivePlaceholder);

function normalizeCompare(str) {
    return String(str || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
}

function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    let i = 0;
    let val = bytes;
    while (val >= 1024 && i < units.length - 1) {
        val /= 1024;
        i++;
    }
    return `${val.toLocaleString('pt-BR', { minimumFractionDigits: i === 0 ? 0 : 2, maximumFractionDigits: 2 })} ${units[i]}`;
}

function formatMinutesToHours(totalMinutes) {
    const safeMins = Math.max(0, Math.round(totalMinutes || 0));
    const h = Math.floor(safeMins / 60);
    const m = safeMins % 60;
    return `${h}h ${String(m).padStart(2, '0')}min`;
}

function formatShortTime(timeStr) {
    const s = String(timeStr || '').trim();
    if (!s || s === '--') return '';
    const match = s.match(/^(\d{1,2}:\d{2})(?::\d{2})?$/);
    return match ? match[1] : s;
}

function extractBRDatePart(dateStr) {
    const s = String(dateStr || '').trim();
    if (!s) return '';
    const part = s.includes(', ') ? s.split(', ')[1].trim() : s;
    const br = part.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (br) {
        return `${String(br[1]).padStart(2, '0')}/${String(br[2]).padStart(2, '0')}/${br[3]}`;
    }
    const iso = part.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) {
        return `${iso[3]}/${iso[2]}/${iso[1]}`;
    }
    return part;
}

function parseRecordDateToISO(dateStr) {
    const s = String(dateStr || '').trim();
    if (!s) return null;
    const part = s.includes(', ') ? s.split(', ')[1].trim() : s;
    const br = part.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (br) {
        return `${br[3]}-${String(br[2]).padStart(2, '0')}-${String(br[1]).padStart(2, '0')}`;
    }
    const iso = part.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) {
        return `${iso[1]}-${iso[2]}-${iso[3]}`;
    }
    return null;
}

function formatISODateToBR(isoStr) {
    const s = String(isoStr || '').trim();
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return s;
    return `${m[3]}/${m[2]}/${m[1]}`;
}

function getTodayFortalezaBR() {
    const nowFortaleza = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Fortaleza' }));
    const d = String(nowFortaleza.getDate()).padStart(2, '0');
    const m = String(nowFortaleza.getMonth() + 1).padStart(2, '0');
    const y = nowFortaleza.getFullYear();
    return `${d}/${m}/${y}`;
}

function sha256(str) {
    let ascii = unescape(encodeURIComponent(String(str)));
    function rightRotate(value, amount) {
        return (value >>> amount) | (value << (32 - amount));
    }
    const mathPow = Math.pow;
    const maxWord = mathPow(2, 32);
    let result = '';
    const words = [];
    const asciiBitLength = ascii.length * 8;
    const hash = [];
    const k = [];
    let primeCounter = 0;
    const isComposite = {};
    for (let candidate = 2; primeCounter < 64; candidate++) {
        if (!isComposite[candidate]) {
            for (let i = 0; i < 313; i += candidate) {
                isComposite[i] = candidate;
            }
            hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
            k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
        }
    }
    ascii += '\x80';
    while ((ascii.length % 64) - 56) ascii += '\x00';
    for (let i = 0; i < ascii.length; i++) {
        const j = ascii.charCodeAt(i);
        words[i >> 2] |= j << (((3 - i) % 4) * 8);
    }
    words[words.length] = (asciiBitLength / maxWord) | 0;
    words[words.length] = asciiBitLength;
    for (let j = 0; j < words.length; ) {
        const w = words.slice(j, (j += 16));
        const oldHash = hash.slice(0);
        for (let i = 0; i < 64; i++) {
            const w15 = w[i - 15], w2 = w[i - 2];
            const a = hash[0], e = hash[4];
            const temp1 = hash[7]
                + (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25))
                + ((e & hash[5]) ^ (~e & hash[6]))
                + k[i]
                + (w[i] = i < 16 ? w[i] : (
                    w[i - 16]
                    + (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3))
                    + w[i - 7]
                    + (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))
                ) | 0);
            const temp2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22))
                + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
            hash.unshift((temp1 + temp2) | 0);
            hash.pop();
            hash[4] = (hash[4] + temp1) | 0;
        }
        for (let i = 0; i < 8; i++) {
            hash[i] = (hash[i] + oldHash[i]) | 0;
        }
    }
    for (let i = 0; i < 8; i++) {
        for (let j = 3; j + 1; j--) {
            const b = (hash[i] >> (j * 8)) & 255;
            result += (b < 16 ? '0' : '') + b.toString(16);
        }
    }
    return result;
}

const DEFAULT_MEMBERS = [
    "Prof. Cairo Cezar Braga de Sousa",
    "Profa. Cristiane Rego Oliveira"
];

let appState = {
    members: [...DEFAULT_MEMBERS],
    profiles: {},
    knowledge: [],
    logs: [],
    feedback: [],
    config: {
        teamPasswordHash: DEFAULT_TEAM_PASS_HASH,
        teamHint: DEFAULT_TEAM_HINT
    }
};

let orgSecretKnowledge = [];
let lastGeneratedResetPin = '';
let pontoMembers = [];
let pontoRegistros = [];
let pontoPeriodos = [];

let currentMode = 'visitante';
let activeProfileId = null;
let activeProfilePinHash = '';
let activeChatId = null;
let pendingProfileId = null;
let selectedCreateName = '';
let currentMessages = [];

async function getAdminAuthQuery() {
    try {
        if (typeof firebase === 'undefined' || !firebase.auth) return '';
        const user = firebase.auth().currentUser;
        if (!user || user.uid !== ADMIN_UID_AUTORIZADO) return '';
        const token = await user.getIdToken();
        return token ? `?auth=${encodeURIComponent(token)}` : '';
    } catch (e) {
        return '';
    }
}

// ================= FAQ INSTANTÂNEO (0 TOKENS DA GROQ) =================
function tryInstantFaqResponse(rawQuestion) {
    const q = normalizeCompare(rawQuestion).replace(/[?!.,;:]/g, '');
    if (!q || q.length > 75) return null;

    if (q === 'o que e o holoc' || q === 'o que significa holoc' || q === 'oque e o holoc') {
        return 'O **HOLOC** (**Espaço Transdisciplinar de Desenvolvimento Humano e Profissional**) é um laboratório vinculado à **Universidade Federal do Maranhão (UFMA)**.\n\n• **Atuação:** reúne iniciativas de **Extensão** e **Pesquisa** voltadas ao desenvolvimento humano, profissional e comunitário.\n• **Localização:** funciona na **Fábrica Santa Amélia**, em São Luís - MA.';
    }

    if (q === 'projetos de extensao e pesquisa' || q === 'quais sao os projetos do holoc' || q === 'quais projetos o holoc tem') {
        return 'O **HOLOC** desenvolve ações integradas nas frentes de **Extensão** e **Pesquisa**, incluindo subprojetos como:\n\n• **QualificaTUR:** ações de qualificação e desenvolvimento profissional no setor de turismo e hospitalidade.\n• **EnvelheSER 60+:** atividades voltadas ao bem-estar, protagonismo e inclusão da pessoa idosa.\n• **FloreSER:** iniciativas socioeducativas e de desenvolvimento humano e comunitário.';
    }

    if (q === 'quem coordena o laboratorio' || q === 'quem coordena o holoc' || q === 'quem sao os coordenadores' || q === 'quem sao os coordenadores do holoc') {
        return 'O **HOLOC** foi idealizado e é coordenado pelos docentes da UFMA:\n\n• **Prof. Cairo Cezar Braga de Sousa**\n• **Profa. Cristiane Rego Oliveira**';
    }

    if (q === 'onde fica na fabrica santa amelia' || q === 'onde fica o holoc' || q === 'qual o endereco do holoc' || q === 'como chegar no holoc') {
        return 'O **HOLOC** está localizado nas dependências da **Fábrica Santa Amélia** (UFMA), no Centro de São Luís - MA.\n\n• **E-mail institucional:** holoc.canva@gmail.com\n• **Instagram:** @holoc.ufma';
    }

    if (q === 'qual o instagram do holoc' || q === 'qual o contato do holoc' || q === 'instagram do holoc') {
        return 'Os canais oficiais de contato do **HOLOC (UFMA)** são:\n\n• **Instagram:** @holoc.ufma\n• **E-mail:** holoc.canva@gmail.com';
    }

    return null;
}

function normalizeCategory(rawDetail, name = '') {
    const d = normalizeCompare(rawDetail);
    const n = normalizeCompare(name);
    if (d.includes('prof') || d.includes('coord') || d.includes('docent') || n.startsWith('prof')) {
        return 'professores';
    }
    if (d.includes('extens')) return 'extensao';
    if (d.includes('pesquis')) return 'pesquisa';
    return 'outros';
}

function formatDetailLabel(rawDetail, name = '') {
    const cat = normalizeCategory(rawDetail, name);
    if (cat === 'extensao') return 'Extensão';
    if (cat === 'pesquisa') return 'Pesquisa';
    if (cat === 'professores') return 'Professores / Coordenação';
    return String(rawDetail || 'Equipe HOLOC').trim();
}

function getUserMemberInfo(userName) {
    const norm = normalizeCompare(userName);
    return pontoMembers.find(m => normalizeCompare(m.name) === norm) || null;
}

function getUserCategoryKey(userName) {
    const found = getUserMemberInfo(userName);
    if (found) {
        return found.category || normalizeCategory(found.detail, found.name);
    }
    const norm = normalizeCompare(userName);
    const inProfs = appState.members.some(m => normalizeCompare(m) === norm);
    if (inProfs) return 'professores';
    return 'outros';
}

function getUserCurrentCategory(userName) {
    const key = getUserCategoryKey(userName);
    if (key === 'extensao') return 'Extensão';
    if (key === 'pesquisa') return 'Pesquisa';
    if (key === 'professores') return 'Professores / Coordenação';
    return 'Equipe HOLOC';
}

function isCategoryLabel(str) {
    const norm = normalizeCompare(str);
    return [
        'extensao', 'pesquisa', 'professores', 'coordenacao',
        'bolsista', 'voluntario', 'voluntaria', 'ativo', 'inativo',
        'true', 'false', 'sim', 'nao'
    ].includes(norm);
}

function parsePontoFuncionarios(raw) {
    const list = [];
    const seen = new Set();

    function addEntry(name, detail = '', vinculo = '') {
        const cleanName = String(name || '').trim();
        const norm = normalizeCompare(cleanName);
        if (!cleanName || cleanName.startsWith('-') || isCategoryLabel(cleanName) || seen.has(norm)) return;
        seen.add(norm);
        const vincNorm = normalizeCompare(vinculo).includes('bolsista') ? 'bolsista' : 'voluntario';
        list.push({
            name: cleanName,
            detail: String(detail || '').trim(),
            vinculo: vincNorm,
            category: normalizeCategory(detail, cleanName)
        });
    }

    function walk(node, inheritedTeam = '') {
        if (!node) return;
        if (typeof node === 'string') {
            if (isCategoryLabel(node) && inheritedTeam && !isCategoryLabel(inheritedTeam)) {
                addEntry(inheritedTeam, node);
            } else {
                addEntry(node, inheritedTeam);
            }
            return;
        }
        if (Array.isArray(node)) {
            node.forEach(item => walk(item, inheritedTeam));
            return;
        }
        if (typeof node === 'object') {
            // Ignora integrantes arquivados no Sistema de Ponto
            if (node.arquivado === true) return;

            const directName = node.nome || node.name || node.nomeCompleto || node.fullName || node.aluno || node.bolsista || node.membro || node.funcionario;
            const directDetail = node.equipe || node.team || node.categoria || node.tipo || node.cargo || node.funcao || node.frente || node.area || inheritedTeam;
            const directVinculo = node.vinculo || '';
            if (directName) {
                addEntry(directName, directDetail, directVinculo);
                return;
            }
            Object.entries(node).forEach(([key, val]) => {
                if (key.startsWith('-')) {
                    walk(val, inheritedTeam);
                    return;
                }
                if (typeof val === 'boolean') {
                    if (val === true) addEntry(key, inheritedTeam);
                    return;
                }
                if (typeof val === 'string') {
                    if (isCategoryLabel(val) && !isCategoryLabel(key)) {
                        addEntry(key, val);
                    } else {
                        addEntry(val, isCategoryLabel(key) ? key : inheritedTeam);
                    }
                    return;
                }
                if (val && typeof val === 'object' && !Array.isArray(val)) {
                    if (val.arquivado === true) return;
                    const nestedName = val.nome || val.name || val.nomeCompleto || val.fullName || val.aluno || val.bolsista || val.membro || val.funcionario;
                    const nestedDetail = val.equipe || val.team || val.categoria || val.tipo || val.cargo || val.funcao || val.frente || val.area || inheritedTeam;
                    const nestedVinculo = val.vinculo || '';
                    if (nestedName) {
                        addEntry(nestedName, nestedDetail, nestedVinculo);
                        return;
                    }
                    if (!isCategoryLabel(key) && nestedDetail) {
                        addEntry(key, nestedDetail, nestedVinculo);
                        return;
                    }
                }
                const nextTeam = isCategoryLabel(key) ? key : inheritedTeam;
                walk(val, nextTeam);
            });
        }
    }

    walk(raw);
    return list.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

function parsePontoRegistros(raw) {
    const pairedList = [];
    const singlePunches = [];

    function walk(node, inheritedDate = '', inheritedName = '') {
        if (!node) return;
        if (Array.isArray(node)) {
            node.forEach(item => walk(item, inheritedDate, inheritedName));
            return;
        }
        if (typeof node === 'object') {
            const candidateName = node.nome || node.name || node.nomeCompleto || node.funcionario || node.membro || inheritedName;
            const candidateDate = String(node.data || node.date || node.dia || inheritedDate || '').trim();

            const hasPairedFields = Boolean(
                node.entrada || node.horaEntrada || node.checkIn ||
                node.saida || node.horaSaida || node.checkOut
            );
            if (hasPairedFields && candidateName) {
                const rawEnt = String(node.entrada || node.horaEntrada || node.checkIn || '').trim();
                const rawSai = String(node.saida || node.horaSaida || node.checkOut || '').trim();
                pairedList.push({
                    nome: String(candidateName).trim(),
                    data: candidateDate,
                    entrada: rawEnt === '--' ? '' : rawEnt,
                    saida: rawSai === '--' ? '' : rawSai,
                    horas: node.horas || node.duracao || node.totalHoras || '',
                    timestamp: typeof node.timestamp === 'number' && !Number.isNaN(node.timestamp) ? node.timestamp : null,
                    entradaAuto: Boolean(node.entradaAuto),
                    minutosCreditados: typeof node.minutosCreditados === 'number' ? node.minutosCreditados : null
                });
                return;
            }

            const punchTime = String(node.hora || node.horario || node.time || '').trim();
            const punchType = normalizeCompare(node.tipo || node.type || node.acao || node.registro || '');
            if (punchTime && (punchType.includes('entrada') || punchType.includes('saida') || punchType.includes('in') || punchType.includes('out')) && candidateName) {
                singlePunches.push({
                    nome: String(candidateName).trim(),
                    data: candidateDate,
                    tipo: (punchType.includes('saida') || punchType.includes('out')) ? 'saida' : 'entrada',
                    hora: punchTime,
                    timestamp: typeof node.timestamp === 'number' ? node.timestamp : null
                });
                return;
            }

            Object.entries(node).forEach(([key, val]) => {
                if (key.startsWith('-')) {
                    walk(val, inheritedDate, inheritedName);
                } else if (/^\d{2}[\/\-]\d{2}[\/\-]\d{4}$/.test(key) || /^\d{4}[\/\-]\d{2}[\/\-]\d{2}$/.test(key)) {
                    walk(val, key.replace(/-/g, '/'), inheritedName);
                } else {
                    walk(val, inheritedDate, inheritedName || key);
                }
            });
        }
    }

    walk(raw);

    if (singlePunches.length > 0) {
        const grouped = {};
        singlePunches.forEach(p => {
            const key = `${normalizeCompare(p.nome)}__${p.data}`;
            if (!grouped[key]) grouped[key] = { nome: p.nome, data: p.data, items: [] };
            grouped[key].items.push(p);
        });

        Object.values(grouped).forEach(group => {
            group.items.sort((a, b) => (parseTimeToMinutes(a.hora) ?? 0) - (parseTimeToMinutes(b.hora) ?? 0));
            let openEntrada = null;
            let openTs = null;
            group.items.forEach(item => {
                if (item.tipo === 'entrada') {
                    if (openEntrada !== null) {
                        pairedList.push({ nome: group.nome, data: group.data, entrada: openEntrada, saida: '', horas: '', timestamp: openTs });
                    }
                    openEntrada = item.hora;
                    openTs = item.timestamp;
                } else {
                    pairedList.push({ nome: group.nome, data: group.data, entrada: openEntrada || '', saida: item.hora, horas: '', timestamp: openTs || item.timestamp });
                    openEntrada = null;
                    openTs = null;
                }
            });
            if (openEntrada !== null) {
                pairedList.push({ nome: group.nome, data: group.data, entrada: openEntrada, saida: '', horas: '', timestamp: openTs });
            }
        });
    }

    return pairedList;
}

function parsePontoPeriodos(raw) {
    if (!raw || typeof raw !== 'object') return [];
    const list = [];
    Object.entries(raw).forEach(([id, item]) => {
        if (item && typeof item === 'object' && item.nome) {
            list.push({
                id,
                nome: String(item.nome).trim(),
                dataInicioISO: String(item.dataInicioISO || '').trim(),
                dataCriacaoISO: String(item.dataCriacaoISO || '').trim(),
                timestampInicio: Number(item.timestampInicio) || 0,
                criadoEm: Number(item.criadoEm) || 0
            });
        }
    });
    return list.sort((a, b) => {
        const diff = a.timestampInicio - b.timestampInicio;
        if (diff !== 0) return diff;
        return a.criadoEm - b.criadoEm;
    });
}

function isRecordBeforePeriod(rec, periodo) {
    if (!periodo) return false;
    if (typeof rec.timestamp === 'number' && !Number.isNaN(rec.timestamp) && periodo.timestampInicio > 0) {
        return rec.timestamp < periodo.timestampInicio;
    }
    const regISO = parseRecordDateToISO(rec.data);
    if (!regISO || !periodo.dataInicioISO) return false;
    if (regISO < periodo.dataInicioISO) return true;
    if (regISO > periodo.dataInicioISO) return false;
    return periodo.dataCriacaoISO === regISO;
}

function filterRecordsByPeriod(records, periodFilter) {
    if (pontoPeriodos.length === 0 || periodFilter === 'todos') return records;
    const targetId = (periodFilter === 'atual')
        ? pontoPeriodos[pontoPeriodos.length - 1].id
        : periodFilter;

    if (targetId === 'anterior') {
        const firstPeriod = pontoPeriodos[0];
        return records.filter(r => isRecordBeforePeriod(r, firstPeriod));
    }

    const idx = pontoPeriodos.findIndex(p => p.id === targetId);
    if (idx === -1) return records;

    const pCurrent = pontoPeriodos[idx];
    const pNext = pontoPeriodos[idx + 1] || null;

    return records.filter(r => {
        const afterStart = !isRecordBeforePeriod(r, pCurrent);
        const beforeNext = !pNext || isRecordBeforePeriod(r, pNext);
        return afterStart && beforeNext;
    });
}

function buildPeriodsTimeline() {
    if (pontoPeriodos.length === 0) return [];
    const timeline = [];

    const preRecords = pontoRegistros.filter(r => isRecordBeforePeriod(r, pontoPeriodos[0]));
    if (preRecords.length > 0) {
        const sortedDates = preRecords.map(r => parseRecordDateToISO(r.data)).filter(Boolean).sort();
        const startBR = sortedDates.length > 0 ? formatISODateToBR(sortedDates[0]) : 'Início dos registros';
        const endBR = sortedDates.length > 0
            ? formatISODateToBR(sortedDates[sortedDates.length - 1])
            : formatISODateToBR(pontoPeriodos[0].dataInicioISO);

        timeline.push({
            id: 'anterior',
            nome: 'Período Inicial (anterior ao 1º marco)',
            startBR,
            endBR,
            isCurrent: false,
            recordCount: preRecords.length
        });
    }

    pontoPeriodos.forEach((p, idx) => {
        const isCurrent = (idx === pontoPeriodos.length - 1);
        const pNext = pontoPeriodos[idx + 1] || null;
        const regsInPeriod = filterRecordsByPeriod(pontoRegistros, p.id);
        const sortedDates = regsInPeriod.map(r => parseRecordDateToISO(r.data)).filter(Boolean).sort();

        const startBR = formatISODateToBR(p.dataInicioISO);
        let endBR = '';

        if (isCurrent) {
            endBR = sortedDates.length > 0
                ? `Em andamento (última chamada registrada em ${formatISODateToBR(sortedDates[sortedDates.length - 1])})`
                : 'Em andamento';
        } else {
            endBR = sortedDates.length > 0
                ? formatISODateToBR(sortedDates[sortedDates.length - 1])
                : (pNext ? formatISODateToBR(pNext.dataInicioISO) : 'Encerrado');
        }

        timeline.push({
            id: p.id,
            nome: p.nome,
            startBR,
            endBR,
            isCurrent,
            recordCount: regsInPeriod.length
        });
    });

    return timeline;
}

function parseTimeToMinutes(timeStr) {
    const s = String(timeStr || '').trim();
    if (!s || s === '--') return null;

    const hmMatch = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (hmMatch) {
        const h = parseInt(hmMatch[1], 10);
        const m = parseInt(hmMatch[2], 10);
        const sec = hmMatch[3] ? parseInt(hmMatch[3], 10) : 0;
        return h * 60 + m + sec / 60;
    }

    const parsedDate = new Date(s);
    if (!Number.isNaN(parsedDate.getTime())) {
        return parsedDate.getHours() * 60 + parsedDate.getMinutes() + parsedDate.getSeconds() / 60;
    }
    return null;
}

function parseDateSortKey(dateStr) {
    const iso = parseRecordDateToISO(dateStr);
    if (iso) return iso;
    return String(dateStr || '').trim();
}

function calculateUserAttendance(userName, logsSource = pontoRegistros) {
    const targetNorm = normalizeCompare(userName);
    const userLogs = logsSource.filter(r => normalizeCompare(r.nome) === targetNorm);
    const todayBR = getTodayFortalezaBR();

    let totalMinutes = 0;
    let openShifts = 0;
    const openShiftDates = [];
    const autoAdjustments = [];
    const byDate = {};

    userLogs.forEach(rec => {
        const dayKey = extractBRDatePart(rec.data) || rec.data || 'Data não informada';
        if (!byDate[dayKey]) {
            byDate[dayKey] = {
                date: dayKey,
                rawDate: rec.data || dayKey,
                sortKey: parseDateSortKey(rec.data || dayKey),
                shifts: [],
                dayMinutes: 0
            };
        }

        const cleanEntrada = (rec.entrada && rec.entrada !== '--') ? rec.entrada : '';
        const cleanSaida = (rec.saida && rec.saida !== '--') ? rec.saida : '';
        const startMin = parseTimeToMinutes(cleanEntrada);
        const endMin = parseTimeToMinutes(cleanSaida);
        const ent = formatShortTime(cleanEntrada);
        const sai = formatShortTime(cleanSaida);
        let shiftMins = 0;
        let statusText = '';

        if (typeof rec.minutosCreditados === 'number') {
            shiftMins = rec.minutosCreditados;
            const autoTag = rec.entradaAuto ? ' [entrada automática por esquecimento]' : '';
            statusText = `${ent || '--'} às ${sai || '--'} (${formatMinutesToHours(shiftMins)})${autoTag}`;
            if (rec.entradaAuto) {
                autoAdjustments.push(`${dayKey} (${Math.round(shiftMins)} min)`);
            }
        } else if (startMin !== null && endMin !== null) {
            shiftMins = endMin >= startMin ? (endMin - startMin) : ((endMin + 24 * 60) - startMin);
            statusText = `${ent} às ${sai} (${formatMinutesToHours(shiftMins)})`;
        } else if (cleanEntrada && !cleanSaida) {
            if (dayKey !== todayBR) {
                openShifts += 1;
                openShiftDates.push(dayKey);
                statusText = `Entrada às ${ent} (saída pendente de dia anterior)`;
            } else {
                statusText = `Entrada às ${ent} (em andamento hoje)`;
            }
        } else if (rec.horas) {
            const numH = parseFloat(String(rec.horas).replace(',', '.'));
            if (!Number.isNaN(numH)) {
                shiftMins = numH * 60;
                statusText = `${ent || '--'} às ${sai || '--'} (${formatMinutesToHours(shiftMins)})`;
            } else {
                statusText = `${ent || '--'} às ${sai || '--'}`;
            }
        } else {
            statusText = `${ent || '--'} às ${sai || '--'}`;
        }

        totalMinutes += shiftMins;
        byDate[dayKey].dayMinutes += shiftMins;
        byDate[dayKey].shifts.push(statusText);
    });

    const daysList = Object.values(byDate).sort((a, b) => a.sortKey.localeCompare(b.sortKey));
    // Regra oficial do ponto: dia válido >= 180 minutos (3 horas)
    const validDays = daysList.filter(d => Math.round(d.dayMinutes) >= 180).length;

    return {
        totalRecords: userLogs.length,
        totalDays: daysList.length,
        validDays,
        totalMinutes,
        formattedTotalHours: formatMinutesToHours(totalMinutes),
        openShifts,
        openShiftDates,
        autoAdjustments,
        daysList
    };
}

function getOnlineNowList() {
    const todayBR = getTodayFortalezaBR();
    const online = [];
    pontoRegistros.forEach(rec => {
        const dayKey = extractBRDatePart(rec.data);
        const hasIn = rec.entrada && rec.entrada !== '--';
        const hasOut = rec.saida && rec.saida !== '--';
        if (dayKey === todayBR && hasIn && !hasOut) {
            online.push(`${rec.nome} (entrou às ${formatShortTime(rec.entrada)})`);
        }
    });
    return online;
}

function getTopWeekdaysSummary(daysList) {
    if (!daysList || daysList.length === 0) return 'sem dias registrados';
    const dayNames = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
    const counts = {};
    daysList.forEach(d => {
        const iso = parseRecordDateToISO(d.date);
        if (iso) {
            const [y, m, day] = iso.split('-').map(Number);
            const dt = new Date(y, m - 1, day);
            if (!Number.isNaN(dt.getTime())) {
                const w = dayNames[dt.getDay()];
                counts[w] = (counts[w] || 0) + 1;
            }
        }
    });
    const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    if (sorted.length === 0) return 'dias variados';
    return sorted.map(([w, c]) => `${w} (${c}x)`).join(', ');
}

async function fetchPontoMembers() {
    if (!FIREBASE_DB_URL) return;
    const endpoints = ['/funcionarios.json', '/membros.json', '/equipe.json', '/integrantes.json'];
    for (const path of endpoints) {
        try {
            const res = await fetch(`${FIREBASE_DB_URL.replace(/\/$/, '')}${path}`);
            if (res.ok) {
                const data = await res.json();
                const parsed = parsePontoFuncionarios(data);
                if (parsed.length > 0) {
                    pontoMembers = parsed;
                    return;
                }
            }
        } catch (e) {}
    }
}

async function fetchPontoRegistros() {
    if (!FIREBASE_DB_URL) return;
    const endpoints = ['/registros.json', '/pontos.json'];
    for (const path of endpoints) {
        try {
            const res = await fetch(`${FIREBASE_DB_URL.replace(/\/$/, '')}${path}`);
            if (res.ok) {
                const data = await res.json();
                if (data) {
                    pontoRegistros = parsePontoRegistros(data);
                    return;
                }
            }
        } catch (e) {}
    }
}

async function fetchPontoPeriodos() {
    if (!FIREBASE_DB_URL) return;
    try {
        const res = await fetch(`${FIREBASE_DB_URL.replace(/\/$/, '')}/periodos.json`);
        if (res.ok) {
            const data = await res.json();
            pontoPeriodos = parsePontoPeriodos(data);
        }
    } catch (e) {}
}

async function fetchSecretKnowledgeForOrg() {
    if (!FIREBASE_DB_URL) return;
    try {
        const authQ = await getAdminAuthQuery();
        const res = await fetch(`${FIREBASE_DB_URL.replace(/\/$/, '')}/ia_holoc_secreto.json${authQ}`);
        if (res.ok) {
            const data = await res.json();
            const rawList = Array.isArray(data)
                ? data
                : (data && typeof data === 'object' ? Object.values(data) : []);
            orgSecretKnowledge = rawList.filter(
                item => item && typeof item.title === 'string' && typeof item.content === 'string'
            );
        } else {
            orgSecretKnowledge = [];
        }
    } catch (e) {
        orgSecretKnowledge = [];
    }
}

async function saveSecretKnowledge() {
    if (!FIREBASE_DB_URL) return;
    try {
        const authQ = await getAdminAuthQuery();
        await fetch(`${FIREBASE_DB_URL.replace(/\/$/, '')}/ia_holoc_secreto.json${authQ}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(orgSecretKnowledge)
        });
    } catch (e) {}
}

function getCategorizedMembers() {
    const seen = new Set();
    const groups = {
        extensao: [],
        pesquisa: [],
        outros: [],
        professores: []
    };

    pontoMembers.forEach(m => {
        const clean = String(m.name || '').trim();
        const norm = normalizeCompare(clean);
        if (!clean || seen.has(norm)) return;
        seen.add(norm);
        const cat = m.category || normalizeCategory(m.detail, clean);
        groups[cat].push(clean);
    });

    appState.members.forEach(name => {
        const clean = String(name || '').trim();
        const norm = normalizeCompare(clean);
        if (!clean || seen.has(norm)) return;
        seen.add(norm);
        groups.professores.push(clean);
    });

    Object.keys(groups).forEach(key => {
        groups[key].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    });

    return groups;
}

function getAuthorizedMembers() {
    const groups = getCategorizedMembers();
    return [
        ...groups.extensao,
        ...groups.pesquisa,
        ...groups.outros,
        ...groups.professores
    ];
}

// ================= FILTROS SOB DEMANDA PARA ECONOMIA DE TOKENS =================
function questionNeedsTeamDirectory(questionText) {
    const q = normalizeCompare(questionText);
    const keywords = [
        'equipe', 'membro', 'membros', 'integrante', 'integrantes',
        'bolsista', 'bolsistas', 'voluntario', 'voluntarios',
        'professor', 'professores', 'coordena', 'coordenador', 'coordenadora',
        'quem faz parte', 'quem trabalha', 'quem e', 'quem sao',
        'extensao', 'pesquisa', 'nome', 'nomes', 'colega', 'colegas',
        'aluno', 'alunos', 'docente', 'docentes'
    ];
    return keywords.some(k => q.includes(k));
}

function questionNeedsAttendanceDetails(questionText) {
    const q = normalizeCompare(questionText);
    const keywords = [
        'hora', 'horas', 'dia', 'dias', 'frequencia', 'presenca',
        'ponto', 'chamada', 'entrada', 'saida', 'periodo', 'periodos',
        'ranking', 'acumulado', 'historico', 'falta', 'faltas',
        'semana', 'segunda', 'terca', 'quarta', 'quinta', 'sexta',
        'sabado', 'domingo', 'quem vai', 'quem tem', 'colega', 'equipe',
        'meta', 'carga', 'valido', 'validos', 'laboratorio', 'agora',
        'online', 'esquec', 'automatic', '30 min', 'senha'
    ];
    return keywords.some(k => q.includes(k));
}

function shouldIncludeKnowledgeItem(item, searchContextText) {
    if (!item || !item.content) return false;
    if (item.alwaysActive === true) return true;

    const normalizedContext = normalizeCompare(searchContextText);
    if (!normalizedContext) return false;

    const stopWords = new Set([
        'para', 'pelo', 'pela', 'pelos', 'pelas', 'com', 'sem', 'sob',
        'sobre', 'entre', 'apos', 'desde', 'contra', 'como', 'mais',
        'menos', 'muito', 'essa', 'esse', 'esta', 'este', 'isso', 'isto',
        'qual', 'quais', 'onde', 'quando', 'quem', 'ufma', 'holoc'
    ]);

    const terms = [];

    if (item.keywords) {
        String(item.keywords)
            .split(/[,;]+/)
            .map(k => normalizeCompare(k))
            .filter(k => k.length >= 3)
            .forEach(k => terms.push(k));
    }

    if (item.title) {
        normalizeCompare(item.title)
            .replace(/[^a-z0-9\s]/g, ' ')
            .split(/\s+/)
            .filter(w => w.length >= 4 && !stopWords.has(w))
            .forEach(w => terms.push(w));
    }

    if (terms.length === 0) return true;
    return terms.some(term => normalizedContext.includes(term));
}

function buildDynamicExtraContext(currentQuestion = '') {
    const blocks = [];
    const needsTeam = questionNeedsTeamDirectory(currentQuestion);
    const needsAttendance = questionNeedsAttendanceDetails(currentQuestion);

    const userMsgs = currentMessages.filter(m => m.role === 'user');
    const prevUserMsg = userMsgs.length >= 2 ? userMsgs[userMsgs.length - 2].content : '';
    const searchContextText = `${currentQuestion} ${prevUserMsg}`.trim();

    const matchingKnowledge = appState.knowledge.filter(k =>
        shouldIncludeKnowledgeItem(k, searchContextText)
    );

    if (matchingKnowledge.length > 0) {
        blocks.push(
            "=== INFORMAÇÕES INSTITUCIONAIS ADICIONAIS DO HOLOC ===\n" +
            matchingKnowledge.map(k => `[${k.title}]\n${k.content}`).join('\n\n')
        );
    }

    if (needsTeam) {
        const groups = getCategorizedMembers();
        const directoryLines = [
            "=== EQUIPE ATUAL DO HOLOC ===",
            `Coordenação e Professores: ${groups.professores.length > 0 ? groups.professores.join(', ') : 'Prof. Cairo Cezar Braga de Sousa, Profa. Cristiane Rego Oliveira'}`
        ];
        if (groups.extensao.length > 0) directoryLines.push(`Integrantes de Extensão: ${groups.extensao.join(', ')}`);
        if (groups.pesquisa.length > 0) directoryLines.push(`Integrantes de Pesquisa: ${groups.pesquisa.join(', ')}`);
        if (groups.outros.length > 0) directoryLines.push(`Integrantes da Equipe: ${groups.outros.join(', ')}`);
        blocks.push(directoryLines.join('\n'));
    }

    blocks.push(
        "[DIRETRIZ DE FORMATAÇÃO]\n" +
        "- Responda de forma natural, objetiva e sem usar tabelas em Markdown (com barras |). Prefira parágrafos curtos ou listas simples com marcador (•)."
    );

    if (currentMode === 'visitante') {
        if (needsAttendance) {
            blocks.push(
                "=== PRIVACIDADE (MODO VISITANTE) ===\n" +
                "Nunca informe dias em que qualquer pessoa vai ao HOLOC, quem está online no laboratório, horários, carga horária acumulada ou senhas do ponto. Responda educadamente que essas informações são restritas à equipe."
            );
        }
    } else if (currentMode === 'equipe' && activeProfileId && appState.profiles[activeProfileId]) {
        const memberName = appState.profiles[activeProfileId].name;
        const category = getUserCurrentCategory(memberName);
        const memberInfo = getUserMemberInfo(memberName);
        const vinculo = memberInfo?.vinculo || 'voluntario';
        const metaDias = vinculo === 'bolsista' ? 4 : 2;
        const metaHoras = vinculo === 'bolsista' ? 12 : 6;

        let attendanceText =
            `=== CONTEXTO DO INTEGRANTE AUTENTICADO ===\n` +
            `Integrante: ${memberName} (${category} | Vínculo: ${vinculo} | Meta semanal oficial: ${metaDias} dias válidos >= 3h = ${metaHoras}h/semana)\n`;

        if (needsAttendance) {
            const onlineNow = getOnlineNowList();
            attendanceText += `Presentes no laboratório agora (${getTodayFortalezaBR()}): ${onlineNow.length > 0 ? onlineNow.join(', ') : 'Ninguém com ponto aberto no momento.'}\n`;

            const timeline = buildPeriodsTimeline();
            if (timeline.length > 0) {
                const activePeriod = timeline[timeline.length - 1];
                attendanceText += `Período vigente atual: ${activePeriod.nome} (iniciado em ${activePeriod.startBR})\n`;
                timeline.forEach((p, idx) => {
                    attendanceText += `${idx + 1}. ${p.nome}${p.isCurrent ? ' [ATUAL]' : ''}: ${p.startBR} até ${p.endBR}\n`;
                });
            }

            const hasPeriods = pontoPeriodos.length > 0;
            const activePeriodObj = hasPeriods ? pontoPeriodos[pontoPeriodos.length - 1] : null;
            const currentLogs = hasPeriods ? filterRecordsByPeriod(pontoRegistros, 'atual') : pontoRegistros;
            const statsCurrent = calculateUserAttendance(memberName, currentLogs);
            const statsAllTime = calculateUserAttendance(memberName, pontoRegistros);

            if (hasPeriods) {
                attendanceText +=
                    `Período Atual (${activePeriodObj.nome}): ${statsCurrent.formattedTotalHours} | ${statsCurrent.validDays} dia(s) válido(s) (>= 3h) de ${statsCurrent.totalDays} dia(s) registrado(s)\n` +
                    `Acumulado Geral: ${statsAllTime.formattedTotalHours} | ${statsAllTime.validDays} dia(s) válido(s) de ${statsAllTime.totalDays} dia(s) registrado(s)\n`;
            } else {
                attendanceText +=
                    `Total acumulado: ${statsAllTime.formattedTotalHours} | ${statsAllTime.validDays} dia(s) válido(s) (>= 3h) de ${statsAllTime.totalDays} dia(s) registrado(s)\n`;
            }

            if (statsCurrent.openShifts > 0) {
                attendanceText += `ALERTA DE SAÍDA PENDENTE: Há ${statsCurrent.openShifts} entrada(s) de dias anteriores sem saída finalizada (${statsCurrent.openShiftDates.join(', ')}). Oriente falar com a coordenação para ajustar.\n`;
            }

            if (statsCurrent.autoAdjustments.length > 0) {
                attendanceText += `Registros automáticos por esquecimento de entrada (crédito reduzido): ${statsCurrent.autoAdjustments.join(', ')}.\n`;
            }

            if (statsCurrent.daysList.length > 0) {
                attendanceText += `Detalhamento por dia (${hasPeriods ? 'Período Atual' : 'Geral'}):\n` +
                    statsCurrent.daysList.map(d =>
                        `- ${d.date} (${formatMinutesToHours(d.dayMinutes)}${Math.round(d.dayMinutes) >= 180 ? ' • Dia válido' : ' • Abaixo de 3h'}): ${d.shifts.join(' | ')}`
                    ).join('\n') + '\n';
            }

            const allNamesMap = new Map();
            pontoMembers.forEach(m => allNamesMap.set(normalizeCompare(m.name), m.name));
            pontoRegistros.forEach(r => {
                const norm = normalizeCompare(r.nome);
                if (norm && !allNamesMap.has(norm)) allNamesMap.set(norm, r.nome);
            });

            const teamStatsList = Array.from(allNamesMap.values())
                .map(name => ({
                    name,
                    category: getUserCurrentCategory(name),
                    currentStats: calculateUserAttendance(name, currentLogs),
                    allTimeStats: calculateUserAttendance(name, pontoRegistros)
                }))
                .sort((a, b) => b.currentStats.totalMinutes - a.currentStats.totalMinutes);

            if (teamStatsList.length > 0) {
                attendanceText +=
                    `\n=== DADOS DA EQUIPE (USAR APENAS SE PERGUNTAREM SOBRE COLEGAS/RANKING) ===\n` +
                    teamStatsList.map((item, idx) =>
                        `${idx + 1}. ${item.name} (${item.category}): Atual = ${item.currentStats.formattedTotalHours} (${item.currentStats.validDays}d válidos / ${item.currentStats.totalDays}d) | Geral = ${item.allTimeStats.formattedTotalHours} (${item.allTimeStats.validDays}d válidos) | Dias: ${getTopWeekdaysSummary(item.allTimeStats.daysList)}`
                    ).join('\n') + '\n';
            }

            attendanceText +=
                `\n[REGRAS DE FREQUÊNCIA E SEGURANÇA DO PONTO]\n` +
                `- NUNCA informe ou dê dicas sobre a senha coletiva do sistema de ponto. Se perguntarem, oriente a confirmar diretamente com a coordenação ou equipe presente no laboratório.\n` +
                `- Dia válido = acumulado >= 3h (180 min). Bolsista = meta 4 dias válidos/semana (12h). Voluntário = meta 2 dias válidos/semana (6h).\n` +
                `- Responda apenas com os dados de ${memberName}, salvo se perguntar explicitamente sobre outra pessoa, quem está no HOLOC agora ou ranking.\n` +
                `- Se perguntar "quais dias eu costumo ir?", cite primeiro os dias da semana mais frequentes e o total de horas.`;
        }

        blocks.push(attendanceText);
    }

    return blocks.join('\n\n');
}

function normalizeState(raw) {
    const safe = raw && typeof raw === 'object' ? raw : {};

    const savedTeamHash = safe.config?.teamPasswordHash;
    const legacyTeamPass = safe.config?.teamPassword;
    const resolvedTeamHash = savedTeamHash
        ? savedTeamHash
        : (legacyTeamPass ? sha256(String(legacyTeamPass)) : DEFAULT_TEAM_PASS_HASH);

    const savedTeamHint = safe.config?.teamHint;
    const resolvedTeamHint = savedTeamHint ? savedTeamHint : DEFAULT_TEAM_HINT;

    const normalizedProfiles = {};
    if (safe.profiles && typeof safe.profiles === 'object') {
        Object.entries(safe.profiles).forEach(([id, p]) => {
            if (!p || typeof p !== 'object' || !p.name) return;
            const copy = { ...p };
            if (copy.pin && !copy.pinHash) {
                copy.pinHash = sha256(String(copy.pin));
            }
            delete copy.pin;
            normalizedProfiles[id] = copy;
        });
    }

    const rawLogs = safe.logs
        ? (Array.isArray(safe.logs) ? safe.logs : Object.values(safe.logs))
        : [];

    const rawFeedback = safe.feedback
        ? (Array.isArray(safe.feedback) ? safe.feedback : Object.values(safe.feedback))
        : [];

    return {
        members: Array.isArray(safe.members) && safe.members.length > 0 ? safe.members : [...DEFAULT_MEMBERS],
        profiles: normalizedProfiles,
        knowledge: Array.isArray(safe.knowledge) ? safe.knowledge : [],
        logs: rawLogs.filter(Boolean),
        feedback: rawFeedback.filter(Boolean),
        config: {
            teamPasswordHash: resolvedTeamHash,
            teamHint: resolvedTeamHint
        }
    };
}

async function loadAppState() {
    const localRaw = localStorage.getItem(STORAGE_KEY);
    if (localRaw) {
        try {
            appState = normalizeState(JSON.parse(localRaw));
        } catch (e) {
            appState = normalizeState({});
        }
    }

    if (FIREBASE_DB_URL) {
        try {
            const res = await fetch(`${FIREBASE_DB_URL.replace(/\/$/, '')}/ia_holoc.json`);
            if (res.ok) {
                const cloudData = await res.json();
                if (cloudData) {
                    appState = normalizeState(cloudData);
                    localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
                }
            }
        } catch (e) {}
    }

    await Promise.all([fetchPontoMembers(), fetchPontoPeriodos()]);
}

function saveLocalCache() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
}

async function saveSingleProfileToFirebase(profileId, isAdminAction = false) {
    saveLocalCache();
    if (!FIREBASE_DB_URL || !profileId) return;
    try {
        const authQ = isAdminAction ? await getAdminAuthQuery() : '';
        const payload = appState.profiles[profileId] || null;
        await fetch(`${FIREBASE_DB_URL.replace(/\/$/, '')}/ia_holoc/profiles/${encodeURIComponent(profileId)}.json${authQ}`, {
            method: payload ? 'PUT' : 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: payload ? JSON.stringify(payload) : undefined
        });
    } catch (e) {}
}

async function saveOwnPinHashToFirebase(profileId, newPinHash) {
    saveLocalCache();
    if (!FIREBASE_DB_URL || !profileId) return;
    const res = await fetch(`${FIREBASE_DB_URL.replace(/\/$/, '')}/ia_holoc/profiles/${encodeURIComponent(profileId)}/pinHash.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newPinHash)
    });
    if (!res.ok) {
        throw new Error('Falha ao atualizar PIN no servidor.');
    }
}

async function saveProfileChatsToFirebase(profileId) {
    saveLocalCache();
    if (!FIREBASE_DB_URL || !profileId || !appState.profiles[profileId]) return;
    try {
        await fetch(`${FIREBASE_DB_URL.replace(/\/$/, '')}/ia_holoc/profiles/${encodeURIComponent(profileId)}/chats.json`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(appState.profiles[profileId].chats || {})
        });
    } catch (e) {}
}

async function appendLogToFirebase(logEntry) {
    saveLocalCache();
    if (!FIREBASE_DB_URL) return;
    try {
        await fetch(`${FIREBASE_DB_URL.replace(/\/$/, '')}/ia_holoc/logs.json`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(logEntry)
        });
    } catch (e) {}
}

async function appendFeedbackToFirebase(feedbackEntry) {
    appState.feedback.push(feedbackEntry);
    if (appState.feedback.length > 150) appState.feedback.shift();
    saveLocalCache();
    if (!FIREBASE_DB_URL) return;
    try {
        await fetch(`${FIREBASE_DB_URL.replace(/\/$/, '')}/ia_holoc/feedback.json`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(feedbackEntry)
        });
    } catch (e) {}
}

async function saveAdminNode(subPath, data) {
    saveLocalCache();
    if (!FIREBASE_DB_URL) return;
    const authQ = await getAdminAuthQuery();
    await fetch(`${FIREBASE_DB_URL.replace(/\/$/, '')}/ia_holoc/${subPath}.json${authQ}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
    });
}

// ================= MEDIDORES DE COTA GROQ, ARMAZENAMENTO E BACKUP JSON =================
async function updateGroqQuotaMeter() {
    const usedEl = document.getElementById('groqTokensUsedText');
    const reqEl = document.getElementById('groqReqRemainingText');
    const barEl = document.getElementById('groqBarFill');
    const metaEl = document.getElementById('groqMetaText');
    const percentEl = document.getElementById('groqPercentText');

    if (!usedEl) return;

    usedEl.textContent = 'Consultando...';
    reqEl.textContent = '--';

    try {
        const authQ = await getAdminAuthQuery();
        const res = await fetch(`${FIREBASE_DB_URL.replace(/\/$/, '')}/ia_holoc/groq_stats.json${authQ}`);
        const stats = res.ok ? await res.json() : null;

        const todayIso = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

        if (!stats || stats.date !== todayIso) {
            usedEl.textContent = '0 tokens';
            reqEl.textContent = '14.400 / 14.400';
            percentEl.textContent = '0,0% de 500.000 tokens/dia';
            barEl.style.width = '0%';
            barEl.style.background = 'var(--accent-gradient)';
            metaEl.textContent = 'Nenhuma mensagem contabilizada hoje ainda. Os dados atualizam a cada pergunta no chat.';
            return;
        }

        const tokensToday = Number(stats.tokensToday) || 0;
        const reqsToday = Number(stats.requestsToday) || 0;
        const remReq = stats.remainingRequests !== undefined && stats.remainingRequests !== null
            ? Number(stats.remainingRequests).toLocaleString('pt-BR')
            : '--';
        const limReq = stats.limitRequests ? Number(stats.limitRequests).toLocaleString('pt-BR') : '14.400';
        const remTpm = stats.remainingTokensMin !== undefined && stats.remainingTokensMin !== null
            ? Number(stats.remainingTokensMin).toLocaleString('pt-BR')
            : '--';
        const lastModel = stats.lastModel || 'llama-3.3-70b-versatile';

        const pct = Math.min(100, (tokensToday / GROQ_FREE_TPD_LIMIT) * 100);
        const pctFormatted = pct.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

        usedEl.textContent = `${tokensToday.toLocaleString('pt-BR')} tokens (${reqsToday} msg)`;
        reqEl.textContent = `${remReq} / ${limReq}`;
        percentEl.textContent = `${pctFormatted}% de 500.000 tokens/dia`;

        const visualW = tokensToday > 0 ? Math.max(2, pct) : 0;
        barEl.style.width = `${visualW}%`;
        barEl.style.background = pct > 85 ? '#ef4444' : 'var(--accent-gradient)';

        metaEl.textContent = `Motor: ${lastModel} • Fôlego por minuto: ${remTpm} tokens livres.`;
    } catch (e) {
        usedEl.textContent = 'Indisponível';
        metaEl.textContent = 'Não foi possível ler os dados de cota da Groq no momento.';
    }
}

async function updateFirebaseStorageMeter() {
    const usedEl = document.getElementById('storageUsedText');
    const freeEl = document.getElementById('storageFreeText');
    const barEl = document.getElementById('storageBarFill');
    const breakdownEl = document.getElementById('storageBreakdownText');
    const percentEl = document.getElementById('storagePercentText');

    if (!usedEl) return;

    usedEl.textContent = 'Calculando...';
    freeEl.textContent = '--';
    breakdownEl.textContent = 'Consultando tamanho real dos dados no Firebase...';

    const baseUrl = FIREBASE_DB_URL.replace(/\/$/, '');
    const authQ = await getAdminAuthQuery();
    let totalBytes = 0;
    let iaBytes = 0;
    let otherBytes = 0;
    let isFullRoot = false;

    try {
        const rootRes = await fetch(`${baseUrl}/.json${authQ}`);
        if (rootRes.ok) {
            const rootData = await rootRes.json();
            if (rootData && typeof rootData === 'object') {
                totalBytes = new Blob([JSON.stringify(rootData)]).size;
                const iaPublicBytes = rootData.ia_holoc ? new Blob([JSON.stringify(rootData.ia_holoc)]).size : 0;
                const iaSecretBytes = rootData.ia_holoc_secreto ? new Blob([JSON.stringify(rootData.ia_holoc_secreto)]).size : 0;
                iaBytes = iaPublicBytes + iaSecretBytes;
                otherBytes = Math.max(0, totalBytes - iaBytes);
                isFullRoot = true;
            }
        }
    } catch (e) {}

    if (!isFullRoot) {
        const nodes = ['/ia_holoc.json', '/ia_holoc_secreto.json', '/funcionarios.json', '/registros.json', '/periodos.json'];
        const results = await Promise.allSettled(
            nodes.map(async path => {
                const r = await fetch(`${baseUrl}${path}${authQ}`);
                if (!r.ok) return { path, size: 0 };
                const d = await r.json();
                return { path, size: d ? new Blob([JSON.stringify(d)]).size : 0 };
            })
        );

        results.forEach(item => {
            if (item.status === 'fulfilled') {
                totalBytes += item.value.size;
                if (item.value.path === '/ia_holoc.json' || item.value.path === '/ia_holoc_secreto.json') {
                    iaBytes += item.value.size;
                } else {
                    otherBytes += item.value.size;
                }
            }
        });
    }

    const availableBytes = Math.max(0, FIREBASE_FREE_LIMIT_BYTES - totalBytes);
    const rawPercent = (totalBytes / FIREBASE_FREE_LIMIT_BYTES) * 100;
    const formattedPercent = rawPercent.toLocaleString('pt-BR', {
        minimumFractionDigits: rawPercent < 0.1 ? 3 : 2,
        maximumFractionDigits: rawPercent < 0.1 ? 3 : 2
    });

    usedEl.textContent = formatBytes(totalBytes);
    freeEl.textContent = `${formatBytes(availableBytes)} livres`;
    percentEl.textContent = `${formattedPercent}% de 1 GB`;

    const visualWidth = totalBytes > 0 ? Math.min(100, Math.max(2, rawPercent)) : 0;
    barEl.style.width = `${visualWidth}%`;
    barEl.style.background = rawPercent > 90 ? '#ef4444' : 'var(--accent-gradient)';

    breakdownEl.textContent = `IA do HOLOC: ${formatBytes(iaBytes)} • Demais nós: ${formatBytes(otherBytes)} (Plano gratuito Spark: 1 GB).`;
}

async function downloadFullJsonBackup() {
    const baseUrl = FIREBASE_DB_URL.replace(/\/$/, '');
    const authQ = await getAdminAuthQuery();
    const nodes = [
        'ia_holoc',
        'ia_holoc_secreto',
        'funcionarios',
        'categorias',
        'periodos',
        'configuracoes',
        'registros'
    ];

    const backupData = {
        exportedAt: new Date().toISOString(),
        project: 'HOLOC / UFMA',
        data: {}
    };

    await Promise.all(
        nodes.map(async node => {
            try {
                const res = await fetch(`${baseUrl}/${node}.json${authQ}`);
                backupData.data[node] = res.ok ? await res.json() : null;
            } catch (e) {
                backupData.data[node] = null;
            }
        })
    );

    const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup_holoc_completo_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
}

loadAppState();
updateResponsivePlaceholder();

// ================= PROTEÇÃO CONTRA TENTATIVAS SEGUIDAS DE PIN =================
function getPinAttemptRecord(profileId) {
    try {
        const all = JSON.parse(localStorage.getItem(PIN_ATTEMPTS_KEY) || '{}');
        return all[profileId] || { count: 0, lockUntil: 0 };
    } catch (e) {
        return { count: 0, lockUntil: 0 };
    }
}

function setPinAttemptRecord(profileId, rec) {
    try {
        const all = JSON.parse(localStorage.getItem(PIN_ATTEMPTS_KEY) || '{}');
        all[profileId] = rec;
        localStorage.setItem(PIN_ATTEMPTS_KEY, JSON.stringify(all));
    } catch (e) {}
}

// ================= NAVEGAÇÃO TELA INICIAL =================
function hideAllWelcomeSteps() {
    document.getElementById('roleCardsStep').style.display = 'none';
    document.getElementById('orgEntryBtn').style.display = 'none';
    document.getElementById('profileSelectStep').style.display = 'none';
    document.getElementById('profilePinStep').style.display = 'none';
    document.getElementById('orgLoginStep').style.display = 'none';
}

function openWelcomeScreen() {
    closeMobileSidebar();
    document.getElementById('welcomeOverlay').style.display = 'flex';
    backToRoles();
}

function backToRoles() {
    hideAllWelcomeSteps();
    document.getElementById('roleCardsStep').style.display = 'flex';
    document.getElementById('orgEntryBtn').style.display = 'flex';
}

async function enterAsVisitor() {
    currentMode = 'visitante';
    activeProfileId = null;
    activeProfilePinHash = '';
    sessionStorage.removeItem(SESSION_PIN_KEY);
    activeChatId = null;
    currentMessages = [];
    pontoRegistros = [];
    orgSecretKnowledge = [];

    document.getElementById('sidebarUserName').textContent = 'Visitante';
    document.getElementById('sidebarUserRole').textContent = 'Modo Institucional';
    document.getElementById('modeBadge').textContent = 'Visitante';
    document.getElementById('changePinSidebarBtn').style.display = 'none';
    document.getElementById('openPontoShortcutBtn').style.display = 'none';
    document.getElementById('pontoOpenShiftAlert').style.display = 'none';
    updateResponsivePlaceholder();
    document.getElementById('historySection').style.display = 'none';
    document.getElementById('pontoMiniCard').style.display = 'none';
    document.getElementById('welcomeOverlay').style.display = 'none';

    renderWelcomeMessage(
        'Olá! Sou a <b>IA do HOLOC (UFMA)</b>. Posso ajudar você a conhecer nossos projetos de extensão e pesquisa, nossa equipe e nossa localização na Fábrica Santa Amélia.',
        [
            '🏛️ O que é o HOLOC?',
            '🌱 Projetos de Extensão e Pesquisa',
            '👩‍🏫 Quem coordena o laboratório?',
            '📍 Onde fica na Fábrica Santa Amélia?'
        ]
    );
    await Promise.all([fetchPontoMembers(), fetchPontoPeriodos()]);
}

function buildProfileCardElement(id, prof, catKey, idx) {
    const initials = prof.name.split(' ').slice(0, 2).map(n => n[0]).join('').toUpperCase();
    const item = document.createElement('div');
    const themeClass = catKey === 'extensao' ? 'ext-card' : (catKey === 'pesquisa' ? 'pesq-card' : '');
    const avatarClass = catKey === 'extensao' ? 'ext-av' : (catKey === 'pesquisa' ? 'pesq-av' : '');
    const chatCount = Object.keys(prof.chats || {}).length;

    item.className = `profile-item ${themeClass}`;
    item.dataset.searchName = normalizeCompare(prof.name);
    item.style.animationDelay = `${idx * 0.03}s`;
    item.onclick = () => selectProfile(id);
    item.innerHTML = `
        <div class="profile-avatar ${avatarClass}">${escapeHtml(initials)}</div>
        <div class="profile-item-meta">
            <span class="profile-item-name">${escapeHtml(prof.name)}</span>
            <span class="profile-item-sub">${chatCount > 0 ? `${chatCount} conversa(s) • ` : ''}Clique para acessar →</span>
        </div>
    `;
    return item;
}

async function showTeamProfiles() {
    await loadAppState();
    hideAllWelcomeSteps();
    clearCandidateSelection();
    document.getElementById('teamHubSearch').value = '';
    document.getElementById('profileSelectStep').style.display = 'flex';

    const extCol = document.getElementById('extensaoProfilesCol');
    const pesqCol = document.getElementById('pesquisaProfilesCol');
    const coordStrip = document.getElementById('coordProfilesStrip');
    const coordList = document.getElementById('coordProfilesList');
    const availList = document.getElementById('availableMembersList');

    extCol.innerHTML = '';
    pesqCol.innerHTML = '';
    coordList.innerHTML = '';
    availList.innerHTML = '';

    let extCount = 0;
    let pesqCount = 0;
    let coordCount = 0;

    const sortedEntries = Object.entries(appState.profiles).sort((a, b) =>
        String(a[1].name || '').localeCompare(String(b[1].name || ''), 'pt-BR')
    );

    sortedEntries.forEach(([id, prof], idx) => {
        const catKey = getUserCategoryKey(prof.name);
        const card = buildProfileCardElement(id, prof, catKey, idx);
        if (catKey === 'extensao') {
            extCol.appendChild(card);
            extCount++;
        } else if (catKey === 'pesquisa') {
            pesqCol.appendChild(card);
            pesqCount++;
        } else {
            coordList.appendChild(card);
            coordCount++;
        }
    });

    if (extCount === 0) {
        extCol.innerHTML = `<p style="text-align:center; color:var(--text-secondary); font-size:0.84rem; padding:24px 8px;">Nenhuma conta de Extensão criada ainda.</p>`;
    }
    if (pesqCount === 0) {
        pesqCol.innerHTML = `<p style="text-align:center; color:var(--text-secondary); font-size:0.84rem; padding:24px 8px;">Nenhuma conta de Pesquisa criada ainda.</p>`;
    }

    coordStrip.style.display = coordCount > 0 ? 'flex' : 'none';
    document.getElementById('extCountBadge').textContent = extCount;
    document.getElementById('pesqCountBadge').textContent = pesqCount;

    const existingNames = new Set(
        Object.values(appState.profiles).map(p => normalizeCompare(p.name))
    );

    const allAuthorized = getAuthorizedMembers();
    const availableMembers = allAuthorized.filter(
        name => !existingNames.has(normalizeCompare(name))
    );

    document.getElementById('availableCountBadge').textContent = availableMembers.length;

    if (availableMembers.length === 0) {
        availList.innerHTML = `<p style="text-align:center; color:var(--text-secondary); font-size:0.84rem; padding:22px 8px;">Todos os integrantes cadastrados já possuem conta ativa!</p>`;
    } else {
        availableMembers.forEach(name => {
            const catKey = getUserCategoryKey(name);
            const catLabel = catKey === 'extensao'
                ? '🌱 Extensão'
                : (catKey === 'pesquisa' ? '🔬 Pesquisa' : '🎓 Coordenação');
            const item = document.createElement('div');
            item.className = 'candidate-item';
            item.dataset.searchName = normalizeCompare(name);
            item.onclick = () => selectCandidateForCreate(name);
            item.innerHTML = `
                <span class="candidate-name">${escapeHtml(name)}</span>
                <span class="frente-pill ${catKey}">${catLabel}</span>
            `;
            availList.appendChild(item);
        });
    }
}

function filterTeamHub() {
    const term = normalizeCompare(document.getElementById('teamHubSearch').value);
    document.querySelectorAll('#profileSelectStep .profile-item, #profileSelectStep .candidate-item').forEach(el => {
        const target = el.dataset.searchName || '';
        el.style.display = (!term || target.includes(term)) ? '' : 'none';
    });
}

function selectCandidateForCreate(name) {
    selectedCreateName = name;
    const catKey = getUserCategoryKey(name);
    const catLabel = catKey === 'extensao'
        ? '🌱 Extensão'
        : (catKey === 'pesquisa' ? '🔬 Pesquisa' : '🎓 Professores / Coordenação');

    document.getElementById('selectedCandidateName').textContent = name;
    const badgeEl = document.getElementById('selectedCandidateBadge');
    badgeEl.textContent = catLabel;
    badgeEl.className = `frente-pill ${catKey}`;

    document.getElementById('newProfileTeamPass').value = '';
    document.getElementById('newProfilePin').value = '';
    document.getElementById('createError').style.display = 'none';
    document.getElementById('teamPassHintDisplay').textContent = appState.config.teamHint || '';

    document.getElementById('candidateListBox').style.display = 'none';
    document.getElementById('candidateCreateForm').style.display = 'flex';
    document.getElementById('newProfileTeamPass').focus();
}

function clearCandidateSelection() {
    selectedCreateName = '';
    document.getElementById('candidateCreateForm').style.display = 'none';
    document.getElementById('candidateListBox').style.display = 'flex';
    document.getElementById('createError').style.display = 'none';
}

async function createProfile() {
    const name = String(selectedCreateName || '').trim();
    const teamPass = document.getElementById('newProfileTeamPass').value.trim();
    const pin = document.getElementById('newProfilePin').value.trim();
    const errEl = document.getElementById('createError');

    if (!name) {
        errEl.textContent = 'Selecione o seu nome na lista central do HOLOC.';
        errEl.style.display = 'block';
        return;
    }

    await loadAppState();

    const authorizedLower = new Set(getAuthorizedMembers().map(n => normalizeCompare(n)));
    if (!authorizedLower.has(normalizeCompare(name))) {
        errEl.textContent = 'Apenas integrantes cadastrados na equipe podem criar perfil.';
        errEl.style.display = 'block';
        return;
    }

    const duplicate = Object.values(appState.profiles).some(
        p => normalizeCompare(p.name) === normalizeCompare(name)
    );
    if (duplicate) {
        errEl.textContent = 'Já existe um perfil criado para este nome. Clique no seu cartão lateral.';
        errEl.style.display = 'block';
        return;
    }

    const expectedHash = appState.config.teamPasswordHash || DEFAULT_TEAM_PASS_HASH;
    if (!teamPass || sha256(teamPass) !== expectedHash) {
        errEl.textContent = 'Senha da equipe incorreta. Verifique a dica ou confirme com a coordenação.';
        errEl.style.display = 'block';
        return;
    }

    if (!/^\d{6}$/.test(pin)) {
        errEl.textContent = 'O PIN pessoal deve conter exatamente 6 números.';
        errEl.style.display = 'block';
        return;
    }

    const id = 'prof_' + Date.now();
    const pinHash = sha256(pin);
    appState.profiles[id] = {
        name,
        pinHash,
        chats: {}
    };

    await saveSingleProfileToFirebase(id, false);
    enterTeamProfile(id, pinHash);
}

function selectProfile(id) {
    pendingProfileId = id;
    const prof = appState.profiles[id];
    if (!prof) return;

    const catKey = getUserCategoryKey(prof.name);
    const catLabel = catKey === 'extensao'
        ? '🌱 Extensão'
        : (catKey === 'pesquisa' ? '🔬 Pesquisa' : '🎓 Coordenação');

    hideAllWelcomeSteps();
    document.getElementById('profilePinStep').style.display = 'flex';
    document.getElementById('pinProfileTitle').textContent = `Olá, ${prof.name.split(' ')[0]}`;
    const roleBadge = document.getElementById('pinProfileRoleBadge');
    roleBadge.textContent = catLabel;
    roleBadge.className = `frente-pill ${catKey}`;

    document.getElementById('loginPinInput').value = '';
    document.getElementById('pinError').style.display = 'none';
    document.getElementById('loginPinInput').focus();
}

function confirmLoginPin() {
    const prof = appState.profiles[pendingProfileId];
    if (!prof) return;

    const errEl = document.getElementById('pinError');
    const now = Date.now();
    const attemptRec = getPinAttemptRecord(pendingProfileId);

    if (attemptRec.lockUntil && now < attemptRec.lockUntil) {
        const secsLeft = Math.ceil((attemptRec.lockUntil - now) / 1000);
        const mins = Math.floor(secsLeft / 60);
        const secs = secsLeft % 60;
        errEl.textContent = `Muitas tentativas incorretas. Aguarde ${mins > 0 ? `${mins}m ` : ''}${secs}s para tentar novamente.`;
        errEl.style.display = 'block';
        return;
    }

    const enteredPin = document.getElementById('loginPinInput').value.trim();
    const enteredHash = sha256(enteredPin);
    const isValid = prof.pinHash
        ? enteredHash === prof.pinHash
        : prof.pin === enteredPin;

    if (isValid) {
        setPinAttemptRecord(pendingProfileId, { count: 0, lockUntil: 0 });
        enterTeamProfile(pendingProfileId, prof.pinHash || enteredHash);
    } else {
        const nextCount = (attemptRec.count || 0) + 1;
        if (nextCount >= 5) {
            const lockUntil = now + 3 * 60 * 1000;
            setPinAttemptRecord(pendingProfileId, { count: 0, lockUntil });
            errEl.textContent = '5 tentativas incorretas. Acesso a este perfil bloqueado por 3 minutos.';
        } else {
            setPinAttemptRecord(pendingProfileId, { count: nextCount, lockUntil: 0 });
            errEl.textContent = `PIN incorreto (${nextCount}/5 tentativas). Tente novamente.`;
        }
        errEl.style.display = 'block';
    }
}

// ================= ALTERAR PRÓPRIO PIN NO PERFIL =================
function openChangePinModal() {
    if (currentMode !== 'equipe' || !activeProfileId || !appState.profiles[activeProfileId]) return;
    closeMobileSidebar();
    document.getElementById('changePinUserName').textContent = appState.profiles[activeProfileId].name;
    document.getElementById('currentPinInput').value = '';
    document.getElementById('newChangedPinInput').value = '';
    document.getElementById('confirmChangedPinInput').value = '';
    document.getElementById('changePinError').style.display = 'none';
    document.getElementById('changePinSuccess').style.display = 'none';
    document.getElementById('changePinModal').style.display = 'flex';
    document.getElementById('currentPinInput').focus();
}

function closeChangePinModal() {
    document.getElementById('changePinModal').style.display = 'none';
}

async function submitChangeOwnPin() {
    if (currentMode !== 'equipe' || !activeProfileId || !appState.profiles[activeProfileId]) return;

    const currentPin = document.getElementById('currentPinInput').value.trim();
    const newPin = document.getElementById('newChangedPinInput').value.trim();
    const confirmPin = document.getElementById('confirmChangedPinInput').value.trim();
    const errEl = document.getElementById('changePinError');
    const okEl = document.getElementById('changePinSuccess');
    const btnEl = document.getElementById('saveChangedPinBtn');

    errEl.style.display = 'none';
    okEl.style.display = 'none';

    const prof = appState.profiles[activeProfileId];
    const currentHash = sha256(currentPin);
    const expectedHash = prof.pinHash || (prof.pin ? sha256(prof.pin) : '');

    if (!currentPin || currentHash !== expectedHash) {
        errEl.textContent = 'O PIN atual informado está incorreto.';
        errEl.style.display = 'block';
        return;
    }

    if (!/^\d{6}$/.test(newPin)) {
        errEl.textContent = 'O novo PIN deve conter exatamente 6 números.';
        errEl.style.display = 'block';
        return;
    }

    if (newPin !== confirmPin) {
        errEl.textContent = 'A confirmação do novo PIN não confere.';
        errEl.style.display = 'block';
        return;
    }

    if (newPin === currentPin) {
        errEl.textContent = 'Escolha um PIN diferente do atual.';
        errEl.style.display = 'block';
        return;
    }

    btnEl.disabled = true;
    btnEl.textContent = 'Salvando...';

    try {
        const newHash = sha256(newPin);
        await saveOwnPinHashToFirebase(activeProfileId, newHash);

        prof.pinHash = newHash;
        delete prof.pin;
        activeProfilePinHash = newHash;
        sessionStorage.setItem(SESSION_PIN_KEY, newHash);
        saveLocalCache();

        okEl.style.display = 'block';
        setTimeout(() => {
            closeChangePinModal();
        }, 1200);
    } catch (e) {
        errEl.textContent = 'Erro ao salvar novo PIN no banco. Tente novamente.';
        errEl.style.display = 'block';
    } finally {
        btnEl.disabled = false;
        btnEl.textContent = 'Salvar Novo PIN';
    }
}

// ================= ATALHO PARA SISTEMA DE CHAMADA =================
function openPontoWithUser() {
    if (currentMode !== 'equipe' || !activeProfileId || !appState.profiles[activeProfileId]) return;
    const rawName = appState.profiles[activeProfileId].name;
    // Busca o nome exato atualizado no ponto caso tenha havido edição em cascata
    const syncedMember = getUserMemberInfo(rawName);
    const memberName = syncedMember ? syncedMember.name : rawName;
    const targetUrl = `${PONTO_APP_URL}/?nome=${encodeURIComponent(memberName)}`;
    window.open(targetUrl, '_blank', 'noopener,noreferrer');
}

async function refreshTeamSidebarStats() {
    if (currentMode !== 'equipe' || !activeProfileId || !appState.profiles[activeProfileId]) return;
    const memberName = appState.profiles[activeProfileId].name;

    document.getElementById('pontoMiniHours').textContent = '...';
    document.getElementById('pontoMiniDays').textContent = '...';

    await Promise.all([fetchPontoMembers(), fetchPontoRegistros(), fetchPontoPeriodos()]);

    const catKey = getUserCategoryKey(memberName);
    const cat = getUserCurrentCategory(memberName);
    const hasPeriods = pontoPeriodos.length > 0;
    const currentLogs = hasPeriods ? filterRecordsByPeriod(pontoRegistros, 'atual') : pontoRegistros;
    const statsCurrent = calculateUserAttendance(memberName, currentLogs);
    const statsAllTime = calculateUserAttendance(memberName, pontoRegistros);

    document.getElementById('sidebarUserRole').textContent = `Equipe • ${cat}`;

    // Exibe o botão de abrir chamada apenas para integrantes ativos em Extensão ou Pesquisa
    const pontoShortcutBtn = document.getElementById('openPontoShortcutBtn');
    pontoShortcutBtn.style.display = (catKey === 'extensao' || catKey === 'pesquisa') ? 'block' : 'none';

    // Aviso visual se houver entrada de dia anterior sem saída registrada
    const openAlertEl = document.getElementById('pontoOpenShiftAlert');
    if (statsCurrent.openShifts > 0) {
        const lastOpenDate = statsCurrent.openShiftDates[statsCurrent.openShiftDates.length - 1] || '';
        openAlertEl.textContent = `⚠️ Saída pendente (${lastOpenDate}). Avise a coordenação para ajustar!`;
        openAlertEl.style.display = 'block';
    } else {
        openAlertEl.style.display = 'none';
    }

    if (hasPeriods) {
        const activePeriodName = pontoPeriodos[pontoPeriodos.length - 1].nome;
        document.getElementById('pontoMiniCategory').textContent = `⏱️ ${cat} • ${activePeriodName}`;
        document.getElementById('pontoMiniHours').textContent = statsCurrent.formattedTotalHours;
        document.getElementById('pontoMiniDays').textContent = `${statsCurrent.validDays}/${statsCurrent.totalDays} dia(s)`;

        const allTimeRow = document.getElementById('pontoMiniAllTimeRow');
        allTimeRow.style.display = 'block';
        document.getElementById('pontoMiniAllTimeHours').textContent = statsAllTime.formattedTotalHours;
        document.getElementById('pontoMiniAllTimeDays').textContent = `${statsAllTime.validDays} válido(s)`;
    } else {
        document.getElementById('pontoMiniCategory').textContent = `⏱️ ${cat}`;
        document.getElementById('pontoMiniHours').textContent = statsAllTime.formattedTotalHours;
        document.getElementById('pontoMiniDays').textContent = `${statsAllTime.validDays}/${statsAllTime.totalDays} dia(s)`;
        document.getElementById('pontoMiniAllTimeRow').style.display = 'none';
    }
}

async function enterTeamProfile(profileId, verifiedPinHash) {
    currentMode = 'equipe';
    activeProfileId = profileId;
    activeProfilePinHash = verifiedPinHash || '';
    sessionStorage.setItem(SESSION_PIN_KEY, activeProfilePinHash);
    orgSecretKnowledge = [];
    const prof = appState.profiles[profileId];

    document.getElementById('sidebarUserName').textContent = prof.name;
    document.getElementById('sidebarUserRole').textContent = 'Equipe HOLOC';
    document.getElementById('modeBadge').textContent = 'Equipe';
    document.getElementById('changePinSidebarBtn').style.display = 'block';
    updateResponsivePlaceholder();
    document.getElementById('historySection').style.display = 'flex';
    document.getElementById('pontoMiniCard').style.display = 'flex';
    document.getElementById('welcomeOverlay').style.display = 'none';

    renderHistorySidebar();

    const chatIds = Object.keys(prof.chats || {});
    if (chatIds.length > 0) {
        loadChat(chatIds[chatIds.length - 1]);
    } else {
        startNewChat();
    }

    await refreshTeamSidebarStats();
}

// ================= ABA DE ORGANIZAÇÃO (FIREBASE AUTH) =================
async function openOrgLogin() {
    closeMobileSidebar();
    await loadAppState();
    document.getElementById('welcomeOverlay').style.display = 'flex';
    hideAllWelcomeSteps();
    document.getElementById('orgLoginStep').style.display = 'flex';
    document.getElementById('orgPasswordInput').value = '';
    document.getElementById('orgLoginError').style.display = 'none';
    document.getElementById('orgPasswordInput').focus();
}

async function confirmOrgLogin() {
    const email = document.getElementById('orgEmailInput').value.trim();
    const pass = document.getElementById('orgPasswordInput').value;
    const errEl = document.getElementById('orgLoginError');
    const btnEl = document.getElementById('orgLoginSubmitBtn');

    errEl.style.display = 'none';

    if (!email || !pass) {
        errEl.textContent = 'Informe o e-mail e a senha administrativa.';
        errEl.style.display = 'block';
        return;
    }

    if (typeof firebase === 'undefined' || !firebase.auth) {
        errEl.textContent = 'Serviço de autenticação indisponível no momento.';
        errEl.style.display = 'block';
        return;
    }

    btnEl.disabled = true;
    btnEl.textContent = 'Autenticando...';

    try {
        const cred = await firebase.auth().signInWithEmailAndPassword(email, pass);
        if (!cred.user || cred.user.uid !== ADMIN_UID_AUTORIZADO) {
            await firebase.auth().signOut();
            errEl.textContent = 'Esta conta não possui permissão de administração do HOLOC.';
            errEl.style.display = 'block';
            return;
        }

        document.getElementById('welcomeOverlay').style.display = 'none';
        document.getElementById('orgOverlay').style.display = 'flex';
        document.getElementById('pinResetBanner').style.display = 'none';
        cancelEditKnowledgeBlock();
        await fetchSecretKnowledgeForOrg();
        renderOrgPanel();
    } catch (e) {
        errEl.textContent = 'E-mail ou senha administrativa incorretos.';
        errEl.style.display = 'block';
    } finally {
        btnEl.disabled = false;
        btnEl.textContent = 'Entrar na Organização';
    }
}

function closeOrgPanel() {
    orgSecretKnowledge = [];
    lastGeneratedResetPin = '';
    cancelEditKnowledgeBlock();
    document.getElementById('orgOverlay').style.display = 'none';
    if (!activeProfileId && currentMode === 'visitante') {
        const hasMessages = document.getElementById('chatMessages').children.length > 0;
        if (!hasMessages) openWelcomeScreen();
    }
}

function switchOrgTab(tabName, btnEl) {
    document.querySelectorAll('.org-tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.org-section').forEach(s => s.classList.remove('active'));
    btnEl.classList.add('active');
    document.getElementById('orgTab-' + tabName).classList.add('active');
    if (tabName === 'config') {
        updateGroqQuotaMeter();
        updateFirebaseStorageMeter();
    }
}

function togglePassVisibility(inputId, btnEl) {
    const inp = document.getElementById(inputId);
    if (inp.type === 'password') {
        inp.type = 'text';
        btnEl.textContent = 'Ocultar';
    } else {
        inp.type = 'password';
        btnEl.textContent = 'Mostrar';
    }
}

async function syncFromPontoNow() {
    await Promise.all([fetchPontoMembers(), fetchPontoRegistros(), fetchPontoPeriodos(), fetchSecretKnowledgeForOrg()]);
    renderOrgPanel();
}

function renderOrgPanel() {
    const pontoEl = document.getElementById('pontoSyncedList');
    if (pontoMembers.length === 0) {
        pontoEl.innerHTML = `<p style="color:var(--text-secondary); font-size:0.85rem;">Nenhum integrante ativo encontrado no momento.</p>`;
    } else {
        pontoEl.innerHTML = pontoMembers.map(m => {
            const label = formatDetailLabel(m.detail, m.name);
            return `
                <div class="list-row">
                    <div class="list-row-info">
                        <span>${escapeHtml(m.name)}</span>
                        ${label ? `<small style="color:var(--accent-secondary);">${escapeHtml(label)} (${escapeHtml(m.vinculo)})</small>` : ''}
                    </div>
                    <span class="sync-badge"><span class="pulse-dot"></span> Ativo</span>
                </div>
            `;
        }).join('');
    }

    const membersEl = document.getElementById('officialMembersList');
    const sortedMembers = appState.members.slice().sort((a, b) => a.localeCompare(b, 'pt-BR'));
    membersEl.innerHTML = sortedMembers.map(name => `
        <div class="list-row">
            <span>${escapeHtml(name)}</span>
            <button class="danger-btn" onclick="removeOfficialMember('${escapeHtml(name).replace(/'/g, "\\'")}')">Remover</button>
        </div>
    `).join('');

    const profsEl = document.getElementById('orgProfilesList');
    const profIds = Object.keys(appState.profiles);
    if (profIds.length === 0) {
        profsEl.innerHTML = `<p style="color:var(--text-secondary); font-size:0.85rem;">Nenhum perfil criado até o momento.</p>`;
    } else {
        profsEl.innerHTML = profIds.map(id => {
            const p = appState.profiles[id];
            const count = Object.keys(p.chats || {}).length;
            const catLabel = getUserCurrentCategory(p.name);
            return `
                <div class="list-row">
                    <div class="list-row-info">
                        <strong>${escapeHtml(p.name)}</strong>
                        <small style="color:var(--text-secondary);">${escapeHtml(catLabel)} • ${count} conversa(s) salva(s) • PIN SHA-256</small>
                    </div>
                    <div class="list-row-actions">
                        <button class="secondary-btn" onclick="resetProfilePin('${id}')">Gerar PIN Provisório</button>
                        <button class="danger-btn" onclick="deleteProfileOrg('${id}')">Excluir</button>
                    </div>
                </div>
            `;
        }).join('');
    }

    const knowEl = document.getElementById('knowledgeBlocksList');
    const totalKnowledgeCount = appState.knowledge.length + orgSecretKnowledge.length;

    if (totalKnowledgeCount === 0) {
        knowEl.innerHTML = `<p style="color:var(--text-secondary); font-size:0.85rem;">Nenhum documento ou aviso extra cadastrado ainda.</p>`;
    } else {
        const secretHtml = orgSecretKnowledge.map((item, idx) => {
            const modeBadge = item.alwaysActive
                ? `<span class="vis-badge secreto">⚡ Sempre ativo</span>`
                : `<span class="vis-badge ondemand">🎯 Sob demanda</span>`;
            const kwLine = item.keywords
                ? `<small style="color:#7dd3fc;">Palavras-chave: ${escapeHtml(item.keywords)}</small>`
                : '';
            return `
                <div class="list-row" style="border-color: rgba(255, 145, 0, 0.35);">
                    <div class="list-row-info">
                        <div>
                            <strong>${escapeHtml(item.title)}</strong>
                            <span class="vis-badge secreto">🔒 Secreto (Só Equipe)</span>
                            ${modeBadge}
                        </div>
                        ${kwLine}
                        <small style="color:var(--text-secondary);">${escapeHtml(item.content.slice(0, 110))}${item.content.length > 110 ? '...' : ''}</small>
                    </div>
                    <div class="list-row-actions">
                        <button class="secondary-btn" onclick="editKnowledgeBlock('secreto', ${idx})">✏️ Editar</button>
                        <button class="public-btn" title="Liberar este conteúdo também para visitantes" onclick="toggleKnowledgePrivacy('secreto', ${idx})">🌐 Tornar Público</button>
                        <button class="danger-btn" onclick="deleteSecretKnowledgeBlock(${idx})">Remover</button>
                    </div>
                </div>
            `;
        }).join('');

        const publicHtml = appState.knowledge.map((item, idx) => {
            const modeBadge = item.alwaysActive
                ? `<span class="vis-badge secreto">⚡ Sempre ativo</span>`
                : `<span class="vis-badge ondemand">🎯 Sob demanda</span>`;
            const kwLine = item.keywords
                ? `<small style="color:#7dd3fc;">Palavras-chave: ${escapeHtml(item.keywords)}</small>`
                : '';
            return `
                <div class="list-row">
                    <div class="list-row-info">
                        <div>
                            <strong>${escapeHtml(item.title)}</strong>
                            <span class="vis-badge publico">🌐 Público</span>
                            ${modeBadge}
                        </div>
                        ${kwLine}
                        <small style="color:var(--text-secondary);">${escapeHtml(item.content.slice(0, 110))}${item.content.length > 110 ? '...' : ''}</small>
                    </div>
                    <div class="list-row-actions">
                        <button class="secondary-btn" onclick="editKnowledgeBlock('publico', ${idx})">✏️ Editar</button>
                        <button class="secret-btn" title="Restringir este conteúdo apenas para a Equipe HOLOC" onclick="toggleKnowledgePrivacy('publico', ${idx})">🔒 Deixar Secreto</button>
                        <button class="danger-btn" onclick="deleteKnowledgeBlock(${idx})">Remover</button>
                    </div>
                </div>
            `;
        }).join('');

        knowEl.innerHTML = secretHtml + publicHtml;
    }

    const fbEl = document.getElementById('feedbackNegativeList');
    if (!appState.feedback || appState.feedback.length === 0) {
        fbEl.innerHTML = `<p style="color:var(--text-secondary); font-size:0.85rem;">Nenhuma resposta marcada com 👎 até o momento.</p>`;
    } else {
        fbEl.innerHTML = appState.feedback.slice().reverse().map(fb => `
            <div class="list-row" style="border-color: rgba(245, 158, 11, 0.35);">
                <div class="list-row-info">
                    <strong>${escapeHtml(fb.question)}</strong>
                    <small style="color:var(--text-secondary);">${escapeHtml(fb.date)} • ${escapeHtml(fb.mode)} (${escapeHtml(fb.user)})</small>
                </div>
            </div>
        `).join('');
    }

    const logsBody = document.getElementById('logsTableBody');
    if (appState.logs.length === 0) {
        logsBody.innerHTML = `<tr><td colspan="4" style="color:var(--text-secondary); text-align:center;">Nenhuma pergunta registrada ainda.</td></tr>`;
    } else {
        logsBody.innerHTML = appState.logs.slice().reverse().map(log => `
            <tr>
                <td>${escapeHtml(log.date)}</td>
                <td>${escapeHtml(log.mode)}</td>
                <td>${escapeHtml(log.user)}</td>
                <td>${escapeHtml(log.question)}</td>
            </tr>
        `).join('');
    }

    document.getElementById('newTeamPassInput').value = '';
    document.getElementById('newTeamPassInput').type = 'password';
    document.getElementById('newTeamHintInput').value = appState.config.teamHint || '';

    document.getElementById('configSavedMsg').style.display = 'none';
    document.getElementById('configErrorMsg').style.display = 'none';
    document.getElementById('firebaseStatusText').innerHTML = `<span class="pulse-dot"></span> <b>Conectado ao Firebase:</b> ${escapeHtml(FIREBASE_DB_URL)} (Auth Admin ativo: <code>holoc.canva@gmail.com</code>).`;

    updateGroqQuotaMeter();
    updateFirebaseStorageMeter();
}

async function addOfficialMember() {
    const input = document.getElementById('addMemberInput');
    const name = input.value.trim();
    if (!name) return;
    if (!appState.members.includes(name)) {
        appState.members.push(name);
        await saveAdminNode('members', appState.members);
        renderOrgPanel();
    }
    input.value = '';
}

async function removeOfficialMember(name) {
    appState.members = appState.members.filter(m => m !== name);
    await saveAdminNode('members', appState.members);
    renderOrgPanel();
}

async function resetProfilePin(id) {
    if (!appState.profiles[id]) return;
    const randomTempPin = String(Math.floor(100000 + Math.random() * 900000));
    appState.profiles[id].pinHash = sha256(randomTempPin);
    delete appState.profiles[id].pin;
    await saveSingleProfileToFirebase(id, true);

    lastGeneratedResetPin = randomTempPin;
    document.getElementById('pinResetBannerText').innerHTML =
        `✅ PIN provisório gerado para <b>${escapeHtml(appState.profiles[id].name)}</b> (peça para alterar em <i>"🔑 Alterar meu PIN"</i>):`;
    document.getElementById('pinResetCodeDisplay').textContent = randomTempPin;
    document.getElementById('pinResetBanner').style.display = 'flex';
    renderOrgPanel();
}

function copyResetPinCode() {
    if (!lastGeneratedResetPin) return;
    navigator.clipboard.writeText(lastGeneratedResetPin);
}

async function deleteProfileOrg(id) {
    if (!appState.profiles[id]) return;
    delete appState.profiles[id];
    if (activeProfileId === id) {
        activeProfileId = null;
        activeProfilePinHash = '';
        currentMode = 'visitante';
    }
    await saveSingleProfileToFirebase(id, true);
    renderOrgPanel();
}

function editKnowledgeBlock(scope, index) {
    const list = scope === 'secreto' ? orgSecretKnowledge : appState.knowledge;
    const item = list[index];
    if (!item) return;

    document.getElementById('knowEditScopeInput').value = scope;
    document.getElementById('knowEditIndexInput').value = String(index);
    document.getElementById('knowTitleInput').value = item.title || '';
    document.getElementById('knowKeywordsInput').value = item.keywords || '';
    document.getElementById('knowContentInput').value = item.content || '';
    document.getElementById('knowAlwaysActiveCheckbox').checked = Boolean(item.alwaysActive);
    document.getElementById('knowSecretCheckbox').checked = (scope === 'secreto');

    document.getElementById('knowFormHeading').textContent = '✏️ Editando Conteúdo da Base de Conhecimento';
    document.getElementById('knowSaveBtn').textContent = '💾 Atualizar Conteúdo';
    document.getElementById('knowCancelEditBtn').style.display = 'inline-flex';
    document.getElementById('knowTitleInput').focus();
}

function cancelEditKnowledgeBlock() {
    const scopeEl = document.getElementById('knowEditScopeInput');
    if (!scopeEl) return;
    scopeEl.value = '';
    document.getElementById('knowEditIndexInput').value = '-1';
    document.getElementById('knowTitleInput').value = '';
    document.getElementById('knowKeywordsInput').value = '';
    document.getElementById('knowContentInput').value = '';
    document.getElementById('knowAlwaysActiveCheckbox').checked = false;
    document.getElementById('knowSecretCheckbox').checked = false;
    document.getElementById('knowFormHeading').textContent = 'Adicionar Informações Extras, Editais ou Grades';
    document.getElementById('knowSaveBtn').textContent = 'Salvar na Memória da IA';
    document.getElementById('knowCancelEditBtn').style.display = 'none';
}

async function addKnowledgeBlock() {
    const title = document.getElementById('knowTitleInput').value.trim();
    const keywords = document.getElementById('knowKeywordsInput').value.trim();
    const content = document.getElementById('knowContentInput').value.trim();
    const alwaysActive = Boolean(document.getElementById('knowAlwaysActiveCheckbox')?.checked);
    const isSecret = Boolean(document.getElementById('knowSecretCheckbox')?.checked);
    if (!title || !content) return;

    const editScope = document.getElementById('knowEditScopeInput').value;
    const editIndex = parseInt(document.getElementById('knowEditIndexInput').value, 10);

    const entryObj = {
        title,
        keywords,
        content,
        alwaysActive,
        updatedAt: Date.now()
    };

    if ((editScope === 'publico' || editScope === 'secreto') && editIndex >= 0) {
        const oldList = editScope === 'secreto' ? orgSecretKnowledge : appState.knowledge;
        const prevItem = oldList[editIndex];
        entryObj.createdAt = prevItem?.createdAt || Date.now();
        oldList.splice(editIndex, 1);

        if (isSecret) {
            orgSecretKnowledge.push(entryObj);
        } else {
            appState.knowledge.push(entryObj);
        }

        await Promise.all([
            saveAdminNode('knowledge', appState.knowledge),
            saveSecretKnowledge()
        ]);
    } else {
        entryObj.createdAt = Date.now();
        if (isSecret) {
            orgSecretKnowledge.push(entryObj);
            await saveSecretKnowledge();
        } else {
            appState.knowledge.push(entryObj);
            await saveAdminNode('knowledge', appState.knowledge);
        }
    }

    cancelEditKnowledgeBlock();
    renderOrgPanel();
}

async function toggleKnowledgePrivacy(currentVisibility, index) {
    cancelEditKnowledgeBlock();
    if (currentVisibility === 'publico') {
        const item = appState.knowledge[index];
        if (!item) return;
        appState.knowledge.splice(index, 1);
        orgSecretKnowledge.push(item);
    } else {
        const item = orgSecretKnowledge[index];
        if (!item) return;
        orgSecretKnowledge.splice(index, 1);
        appState.knowledge.push(item);
    }

    await Promise.all([
        saveAdminNode('knowledge', appState.knowledge),
        saveSecretKnowledge()
    ]);
    renderOrgPanel();
}

async function deleteKnowledgeBlock(index) {
    cancelEditKnowledgeBlock();
    appState.knowledge.splice(index, 1);
    await saveAdminNode('knowledge', appState.knowledge);
    renderOrgPanel();
}

async function deleteSecretKnowledgeBlock(index) {
    cancelEditKnowledgeBlock();
    orgSecretKnowledge.splice(index, 1);
    await saveSecretKnowledge();
    renderOrgPanel();
}

async function saveTeamSecurity() {
    const newTeamPass = document.getElementById('newTeamPassInput').value.trim();
    const newTeamHint = document.getElementById('newTeamHintInput').value.trim();

    const savedEl = document.getElementById('configSavedMsg');
    const errEl = document.getElementById('configErrorMsg');
    savedEl.style.display = 'none';
    errEl.style.display = 'none';

    try {
        if (newTeamPass) {
            appState.config.teamPasswordHash = sha256(newTeamPass);
        }
        appState.config.teamHint = newTeamHint;

        await saveAdminNode('config', appState.config);
        document.getElementById('newTeamPassInput').value = '';
        savedEl.style.display = 'block';
    } catch (e) {
        errEl.style.display = 'block';
    }
}

function sanitizeCsvCell(val) {
    let s = String(val || '').replace(/"/g, '""');
    if (/^[=+\-@\t\r]/.test(s.trim())) {
        s = "'" + s;
    }
    return `"${s}"`;
}

function exportLogsCSV() {
    if (appState.logs.length === 0) {
        alert("Não há perguntas registradas para exportar.");
        return;
    }
    const rows = [["Data e Hora", "Modo", "Usuário", "Pergunta"]];
    appState.logs.forEach(l => {
        rows.push([
            sanitizeCsvCell(l.date),
            sanitizeCsvCell(l.mode),
            sanitizeCsvCell(l.user),
            sanitizeCsvCell(l.question)
        ]);
    });
    const csvContent = "\uFEFF" + rows.map(r => r.join(";")).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `relatorio_ia_holoc_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
}

async function clearLogs() {
    appState.logs = [];
    await saveAdminNode('logs', []);
    renderOrgPanel();
}

async function clearFeedbackList() {
    appState.feedback = [];
    await saveAdminNode('feedback', []);
    renderOrgPanel();
}

// ================= GESTÃO DE CHATS =================
function startNewChat() {
    closeMobileSidebar();
    activeChatId = 'chat_' + Date.now();
    currentMessages = [];

    if (currentMode === 'equipe' && activeProfileId) {
        renderHistorySidebar();
        const firstName = appState.profiles[activeProfileId].name.split(' ')[0];
        renderWelcomeMessage(
            `Olá, <b>${escapeHtml(firstName)}</b>! Estou no <b>Modo Equipe</b>. Você pode consultar suas horas, dias válidos ($\ge 3\text{h}$), meta semanal, quem está no laboratório agora e pedir ideias para oficinas e dinâmicas.`,
            [
                '⏱️ Quantas horas e dias válidos eu tenho?',
                '🏢 Quem está no HOLOC agora?',
                '📅 Quais dias eu costumo ir ao HOLOC?',
                '💡 Sugira uma dinâmica para oficina'
            ]
        );
    } else {
        renderWelcomeMessage(
            'Nova conversa iniciada! Como posso ajudar você hoje?',
            [
                '🏛️ O que é o HOLOC?',
                '🌱 Projetos de Extensão e Pesquisa',
                '📍 Onde fica o HOLOC?'
            ]
        );
    }
}

function sendSuggestion(text) {
    const input = document.getElementById('userInput');
    input.value = text;
    handleChatInputResizeAndCount();
    sendMessage();
}

function loadChat(chatId) {
    if (!activeProfileId || !appState.profiles[activeProfileId]?.chats?.[chatId]) return;
    closeMobileSidebar();
    activeChatId = chatId;
    const chat = appState.profiles[activeProfileId].chats[chatId];
    currentMessages = [...(chat.messages || [])];

    const container = document.getElementById('chatMessages');
    container.innerHTML = '';
    currentMessages.forEach((msg, idx) => {
        const prevUserMsg = msg.role === 'assistant' && idx > 0 && currentMessages[idx - 1].role === 'user'
            ? currentMessages[idx - 1].content
            : '';
        appendMessageDOM(msg.role, msg.content, { questionText: prevUserMsg, isInstantFaq: Boolean(msg.isInstantFaq) });
    });

    renderHistorySidebar();
    container.scrollTop = container.scrollHeight;
}

async function deleteChat(event, chatId) {
    event.stopPropagation();
    if (!activeProfileId || !appState.profiles[activeProfileId]?.chats?.[chatId]) return;

    delete appState.profiles[activeProfileId].chats[chatId];
    await saveProfileChatsToFirebase(activeProfileId);

    if (activeChatId === chatId) {
        startNewChat();
    } else {
        renderHistorySidebar();
    }
}

function renderHistorySidebar() {
    const listEl = document.getElementById('chatHistoryList');
    listEl.innerHTML = '';

    if (!activeProfileId || !appState.profiles[activeProfileId]) return;
    const chats = appState.profiles[activeProfileId].chats || {};
    const ids = Object.keys(chats).reverse();

    if (ids.length === 0) {
        listEl.innerHTML = `<div style="padding:8px; font-size:0.8rem; color:var(--text-secondary);">Nenhuma conversa salva ainda.</div>`;
        return;
    }

    ids.forEach(id => {
        const chat = chats[id];
        const item = document.createElement('div');
        item.className = 'chat-history-item' + (id === activeChatId ? ' active' : '');
        item.onclick = () => loadChat(id);
        item.innerHTML = `
            <span class="chat-title-text" title="${escapeHtml(chat.title)}">💬 ${escapeHtml(chat.title)}</span>
            <button class="delete-chat-btn" title="Excluir conversa" onclick="deleteChat(event, '${id}')">&times;</button>
        `;
        listEl.appendChild(item);
    });
}

function renderWelcomeMessage(htmlText, suggestions = []) {
    const container = document.getElementById('chatMessages');
    const chipsHtml = suggestions.length > 0
        ? `<div class="quick-suggestions" id="quickSuggestionsBar">${suggestions.map(s =>
            `<button type="button" class="suggestion-chip" onclick="sendSuggestion('${escapeHtml(s).replace(/'/g, "\\'")}')">${escapeHtml(s)}</button>`
          ).join('')}</div>`
        : '';

    container.innerHTML = `
        <div class="msg-row bot">
            <div class="avatar bot">H</div>
            <div class="bot-msg-wrap">
                <div class="bubble">${htmlText}</div>
            </div>
        </div>
        ${chipsHtml}
    `;
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function formatBotText(text) {
    return escapeHtml(text)
        .replace(/^\|[\s\-:|]+\|\s*$/gm, '')
        .replace(/^\|(.+)\|\s*$/gm, (_, row) =>
            '• ' + row.split('|').map(c => c.trim()).filter(Boolean).join(' • ')
        )
        .replace(/^#{1,3}\s+(.*)$/gm, '<b>$1</b>')
        .replace(/^[\-\*]\s+(.*)$/gm, '• $1')
        .replace(/\*\*(.*?)\*\*/g, '<b>$1</b>')
        .replace(/\n{3,}/g, '\n\n')
        .replace(/\n/g, '<br>');
}

function copyBotMessage(btn) {
    const wrap = btn.closest('.bot-msg-wrap');
    const bubble = wrap ? wrap.querySelector('.bubble') : null;
    if (!bubble) return;
    const plainText = bubble.innerText || bubble.textContent || '';
    navigator.clipboard.writeText(plainText).then(() => {
        const oldLabel = btn.textContent;
        btn.textContent = '✅ Copiado!';
        setTimeout(() => { btn.textContent = oldLabel; }, 1800);
    });
}

async function rateBotMessage(btn, rating) {
    const bar = btn.closest('.bot-actions-bar');
    if (!bar || bar.dataset.rated === 'true') return;
    bar.dataset.rated = 'true';

    const questionText = bar.dataset.question || 'Pergunta não identificada';
    if (rating === 'up') {
        btn.classList.add('rated-up');
        btn.textContent = '👍 Útil';
    } else {
        btn.classList.add('rated-down');
        btn.textContent = '👎 Registrado';

        const userNameLog = (currentMode === 'equipe' && activeProfileId && appState.profiles[activeProfileId])
            ? appState.profiles[activeProfileId].name
            : 'Visitante';

        await appendFeedbackToFirebase({
            date: new Date().toLocaleString('pt-BR'),
            mode: currentMode === 'equipe' ? 'Equipe' : 'Visitante',
            user: userNameLog,
            question: questionText
        });
    }
}

function buildBotActionsHtml(questionText = '', isInstantFaq = false) {
    const instantTag = isInstantFaq
        ? `<span class="instant-faq-tag" title="Respondido direto pelo FAQ sem gastar cota da IA">⚡ Instantâneo</span>`
        : '';
    return `
        <div class="bot-actions-bar" data-question="${escapeHtml(questionText)}">
            <button type="button" class="copy-msg-btn" onclick="copyBotMessage(this)">📋 Copiar</button>
            <button type="button" class="rate-msg-btn" title="Resposta útil" onclick="rateBotMessage(this, 'up')">👍</button>
            <button type="button" class="rate-msg-btn" title="Resposta incompleta ou incorreta" onclick="rateBotMessage(this, 'down')">👎</button>
            ${instantTag}
        </div>
    `;
}

function appendMessageDOM(role, content, meta = {}) {
    const container = document.getElementById('chatMessages');
    const row = document.createElement('div');
    row.className = `msg-row ${role}`;
    if (role === 'user') {
        row.innerHTML = `
            <div class="avatar user">U</div>
            <div class="bubble">${escapeHtml(content).replace(/\n/g, '<br>')}</div>
        `;
    } else {
        row.innerHTML = `
            <div class="avatar bot">H</div>
            <div class="bot-msg-wrap">
                <div class="bubble">${formatBotText(content)}</div>
                ${buildBotActionsHtml(meta.questionText || '', Boolean(meta.isInstantFaq))}
            </div>
        `;
    }
    container.appendChild(row);
}

function handleChatKeyDown(event) {
    detectCapsLockEvent(event);
    if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        sendMessage();
    }
}

async function persistTeamChatTurn(firstQuestionText) {
    if (currentMode === 'equipe' && activeProfileId && appState.profiles[activeProfileId]) {
        const prof = appState.profiles[activeProfileId];
        if (!prof.chats) prof.chats = {};
        const existingTitle = prof.chats[activeChatId]?.title;
        const title = existingTitle || (firstQuestionText.length > 34 ? firstQuestionText.slice(0, 34) + '...' : firstQuestionText);

        prof.chats[activeChatId] = {
            title,
            updatedAt: Date.now(),
            messages: currentMessages
        };
        await saveProfileChatsToFirebase(activeProfileId);
        renderHistorySidebar();
    }
}

async function sendMessage() {
    const input = document.getElementById('userInput');
    const messagesContainer = document.getElementById('chatMessages');
    const maxChars = getMaxCharsForCurrentMode();
    const text = input.value.trim().slice(0, maxChars);

    if (!text) return;

    const sugBar = document.getElementById('quickSuggestionsBar');
    if (sugBar) sugBar.remove();

    appendMessageDOM('user', text);
    input.value = '';
    input.style.height = 'auto';
    handleChatInputResizeAndCount();
    messagesContainer.scrollTop = messagesContainer.scrollHeight;

    const userNameLog = (currentMode === 'equipe' && activeProfileId && appState.profiles[activeProfileId])
        ? appState.profiles[activeProfileId].name
        : 'Visitante';

    const logEntry = {
        date: new Date().toLocaleString('pt-BR'),
        mode: currentMode === 'equipe' ? 'Equipe' : 'Visitante',
        user: userNameLog,
        question: text
    };
    appState.logs.push(logEntry);
    if (appState.logs.length > 300) appState.logs.shift();
    appendLogToFirebase(logEntry);

    // Envia apenas as últimas 4 mensagens para economizar tokens por minuto
    const historyToSend = currentMessages.slice(-4);
    currentMessages.push({ role: 'user', content: text });

    // FAQ instantâneo (0 tokens gastos na Groq)
    const instantReply = tryInstantFaqResponse(text);
    if (instantReply) {
        appendMessageDOM('assistant', instantReply, { questionText: text, isInstantFaq: true });
        currentMessages.push({ role: 'assistant', content: instantReply, isInstantFaq: true });
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
        await persistTeamChatTurn(text);
        return;
    }

    const loadingId = 'loading-' + Date.now();
    const loadingRow = document.createElement('div');
    loadingRow.className = 'msg-row bot';
    loadingRow.id = loadingId;
    loadingRow.innerHTML = `
        <div class="avatar bot">H</div>
        <div class="bot-msg-wrap">
            <div class="bubble">
                <div class="typing-dots"><span></span><span></span><span></span></div>
            </div>
        </div>
    `;
    messagesContainer.appendChild(loadingRow);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;

    const needsAttendance = questionNeedsAttendanceDetails(text);
    const needsTeam = questionNeedsTeamDirectory(text);

    if (currentMode === 'equipe' && needsAttendance) {
        await Promise.all([fetchPontoMembers(), fetchPontoRegistros(), fetchPontoPeriodos()]);
        refreshTeamSidebarStats();
    } else {
        pontoRegistros = [];
        if (needsTeam && pontoMembers.length === 0) {
            await fetchPontoMembers();
        }
    }

    const extraContext = buildDynamicExtraContext(text);
    const pinHashToSend = currentMode === 'equipe'
        ? (activeProfilePinHash || sessionStorage.getItem(SESSION_PIN_KEY) || '')
        : '';

    try {
        const response = await fetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                message: text,
                mode: currentMode,
                profileId: currentMode === 'equipe' ? (activeProfileId || '') : '',
                pinHash: pinHashToSend,
                history: historyToSend,
                extraContext
            })
        });

        const data = await response.json();
        const loadingEl = document.getElementById(loadingId);

        if (response.ok && data.reply) {
            loadingEl.querySelector('.bot-msg-wrap').innerHTML = `
                <div class="bubble">${formatBotText(data.reply)}</div>
                ${buildBotActionsHtml(text, false)}
            `;

            currentMessages.push({ role: 'assistant', content: data.reply });
            await persistTeamChatTurn(text);
        } else {
            loadingEl.querySelector('.bubble').innerHTML = `<b style="color:var(--accent-secondary);">Aviso:</b> ${escapeHtml(data.error || 'Erro ao conectar com o servidor.')}`;
        }
    } catch (error) {
        const loadingEl = document.getElementById(loadingId);
        loadingEl.querySelector('.bubble').innerHTML = `<b style="color:var(--accent-secondary);">Aviso:</b> Falha de rede ao tentar acessar o servidor.`;
    }

    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}
