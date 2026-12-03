// === CONFIGURAÇÕES E FIREBASE ===
const firebaseConfig = { apiKey: "AIzaSyCzpjTiIGzIPrLjgCCLJDb1HW260gjxloE", authDomain: "jogo-da-cobrinha-de1c1.firebaseapp.com", databaseURL: "https://jogo-da-cobrinha-de1c1-default-rtdb.firebaseio.com", projectId: "jogo-da-cobrinha-de1c1", storageBucket: "jogo-da-cobrinha-de1c1.firebasestorage.app", messagingSenderId: "456703044496", appId: "1:456703044496:web:3c4874f60f90e205dea115" };
firebase.initializeApp(firebaseConfig); 
const database = firebase.database();

let authUser = null;
let playerId = localStorage.getItem('snakePlayerId');
if (!playerId) { playerId = 'player_' + Math.random().toString(36).substr(2, 9); localStorage.setItem('snakePlayerId', playerId); }

let currentLbView = 'desktop';

// === ELEMENTOS DA TELA ===
const mobileControls = document.getElementById("mobileControls");
const startScreen = document.getElementById("startScreen");
const startMsg = document.getElementById("startMsg");
const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const scoreDisplay = document.getElementById("scoreVal");
const timeDisplay = document.getElementById("timeVal");
const magicAlert = document.getElementById("magicAlert");
const magicText = document.getElementById("magicText");
const poisonAlert = document.getElementById("poisonAlert");
const poisonText = document.getElementById("poisonText");
const passiveAlert = document.getElementById("passiveAlert");
const passiveText = document.getElementById("passiveText");
const gameMusicContainer = document.getElementById("gameMusicContainer");
const musicToggleBtn = document.getElementById("musicToggleBtn");
const musicIcon = document.getElementById("musicIcon");
const musicStatus = document.getElementById("musicStatus");
const gameOverModal = document.getElementById("gameOverModal");
const finalScore = document.getElementById("finalScore");
const finalTime = document.getElementById("finalTime");
const victoryModal = document.getElementById("victoryModal");
const victoryTitle = document.getElementById("victoryTitle");
const victoryText = document.getElementById("victoryText");

// === ÁUDIOS E PLAYLIST ===
const playlist = [
    "https://files.catbox.moe/hcpxnm.mp3",
    "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3",
    "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3"
];
let currentTrackIndex = Math.floor(Math.random() * playlist.length);
const bgMusic = new Audio(playlist[currentTrackIndex]); 
bgMusic.volume = 0.3; 

function nextTrack() {
    currentTrackIndex = (currentTrackIndex + 1) % playlist.length;
    bgMusic.src = playlist[currentTrackIndex];
    if (!isMusicPausedManually && !over) bgMusic.play().catch(() => {});
}
bgMusic.addEventListener('ended', nextTrack);
// CARREGA A PRÓXIMA FAIXA AUTOMATICAMENTE SE UMA FALHAR (URL quebrada/offline)
bgMusic.addEventListener('error', () => { if (!isMusicPausedManually && !over) nextTrack(); });

// === EFEITOS SONOROS (WebAudio - sem arquivos externos) ===
let sfxCtx = null;
function getSfxCtx() {
    if (!sfxCtx) {
        try { sfxCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
    }
    if (sfxCtx.state === 'suspended') sfxCtx.resume();
    return sfxCtx;
}
function playTone(freq, duration, type = 'square', volume = 0.15, slideTo = null, delay = 0) {
    const ctx = getSfxCtx(); if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator(); const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + duration);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain); gain.connect(ctx.destination);
    osc.start(t0); osc.stop(t0 + duration + 0.02);
}
const sfx = {
    eat: () => playTone(660, 0.09, 'square', 0.1, 880),
    trap: () => playTone(300, 0.25, 'sawtooth', 0.1, 120),
    mushroom: () => playTone(500, 0.3, 'triangle', 0.1, 900),
    lucky: () => { playTone(988, 0.08, 'square', 0.09); playTone(1319, 0.12, 'square', 0.09, null, 0.07); },
    shoot: () => playTone(880, 0.06, 'square', 0.07, 220),
    ult: () => { playTone(200, 0.5, 'sawtooth', 0.1, 800); playTone(400, 0.5, 'square', 0.07, 1200, 0.05); },
    hit: () => playTone(180, 0.2, 'sawtooth', 0.13, 80),
    heal: () => { playTone(523, 0.12, 'triangle', 0.1); playTone(659, 0.12, 'triangle', 0.1, null, 0.1); },
    wave: () => { playTone(440, 0.15, 'triangle', 0.1, 660); playTone(660, 0.2, 'triangle', 0.1, 880, 0.1); },
    die: () => { playTone(400, 0.4, 'sawtooth', 0.13, 60); playTone(300, 0.5, 'square', 0.1, 50, 0.1); },
    victory: () => { [523, 659, 784, 1047].forEach((f, i) => playTone(f, 0.18, 'triangle', 0.12, null, i * 0.12)); }
};
 
const gachaSound = new Audio("https://actions.google.com/sounds/v1/foley/spinning_wheel.ogg"); gachaSound.volume = 0.8;

function startBackgroundMusic() { 
    if (bgMusic.paused && !isMusicPausedManually && !over) { 
        bgMusic.play().then(() => {
            document.removeEventListener("click", startBackgroundMusic);
            document.removeEventListener("keydown", startBackgroundMusic);
        }).catch(e => console.log("Aguardando clique na tela...")); 
    } 
}
document.addEventListener("click", startBackgroundMusic);
document.addEventListener("keydown", startBackgroundMusic);

// === VARIÁVEIS GLOBAIS DO JOGO ===
let isMusicPausedManually = false, isMobile = false, isPaused = false; 
let size = 26; 

let score = 0, x = 0, y = 0, vx = 0, vy = 0, baseSpeed = 3.5, curSpeed = baseSpeed;
let path = [], snakeLen = 5; const spacing = 4; 
let trip = false, tripEnd = 0, isPoisoned = false, poisonEnd = 0;

let p2_score = 0, p2_x = 0, p2_y = 0, p2_vx = 0, p2_vy = 0, p2_curSpeed = baseSpeed;
let p2_path = [], p2_snakeLen = 5, p2_trip = false, p2_tripEnd = 0, p2_isPoisoned = false, p2_poisonEnd = 0;

let foods = [], mushroom = null, rotten = null;
let mTimer = null, rTimer = null, startMatch = null, started = false, over = false; 
let gameMode = 'normal', isTurbo = false; 
let pauseStartTime = 0, totalPausedTime = 0;

// === VARIÁVEIS MODO BOSS ===
let hp = 3;
let currentWave = 1;
let ammo = 0; 
let enemies = [];
let projectiles = [];
let weaponItem = null;
let invulnerableEnd = 0;
let waveState = 'playing'; 
let waveTransitionEnd = 0;
let ultCharge = 0; 
let isUltActive = false; 
let ultEndTime = 0; 
let lastUltShotTime = 0;
let ultAngleOffset = 0;

// === VARIÁVEIS INFINITO E TIMERS ===
let luckyTimerTimeout = null; 
let nextPassiveTime = 0; 
let isPassiveActive = false;
let passives = { trap: 0, fever: 0, curse: 0, jackpot: 0, jackpotMult: 1, king: 0, chaos: 0, bleed: 0, confusion: 0 };
let isReversed = false, isDark = false;
let lastFrameTime = 0; const fpsInterval = 1000 / 60;

// === NOTIFICAÇÕES MODERNAS (TOAST) ===
function showCustomAlert(msg, isSuccess = true) {
    let container = document.getElementById('toastContainer');
    if (!container) {
        container = document.createElement('div'); container.id = 'toastContainer';
        container.style.cssText = 'position: fixed; top: 20px; left: 50%; transform: translateX(-50%); z-index: 99999; display: flex; flex-direction: column; gap: 10px; pointer-events: none;';
        document.body.appendChild(container);
    }
    let toast = document.createElement('div');
    toast.style.cssText = `background: ${isSuccess ? 'linear-gradient(135deg, #10b981, #059669)' : 'linear-gradient(135deg, #ef4444, #b91c1c)'}; color: white; padding: 15px 25px; border-radius: 8px; font-family: 'Poppins', sans-serif; font-weight: bold; font-size: 15px; box-shadow: 0 5px 20px rgba(0,0,0,0.5); animation: fadeInDown 0.3s ease-out forwards; border: 1px solid rgba(255,255,255,0.2); text-align: center; white-space: nowrap;`;
    toast.innerHTML = msg; container.appendChild(toast);
    setTimeout(() => { toast.style.animation = 'fadeOutUp 0.3s ease-in forwards'; setTimeout(() => toast.remove(), 300); }, 3500);
    
    if (!document.getElementById('toastStyles')) {
        let style = document.createElement('style'); style.id = 'toastStyles';
        style.innerHTML = `@keyframes fadeInDown { from { opacity: 0; transform: translateY(-20px); } to { opacity: 1; transform: translateY(0); } } @keyframes fadeOutUp { from { opacity: 1; transform: translateY(0); } to { opacity: 0; transform: translateY(-20px); } }`;
        document.head.appendChild(style);
    }
}

// === SISTEMA DE TÍTULOS E PROGRESSÃO ===
let stats = JSON.parse(localStorage.getItem('snakeStats')) || { arenaKills: 0, bossWins: 0, normalWins: 0, highestInfinite: 0 };
let unlockedTitles = JSON.parse(localStorage.getItem('snakeUnlockedTitles')) || [];
let currentTitle = localStorage.getItem('snakeEquippedTitle') || '';

const allTitles = [
    { id: 'cacador', name: 'Caçador de Cobras', desc: '1.5x valor da maçã (exceto Arena/Multi)', req: '10 Abates na Arena', max: 10, current: () => stats.arenaKills, condition: () => stats.arenaKills >= 10 },
    { id: 'reicobra', name: 'Rei Cobra', desc: '3x pontos da maçã em todos os modos', req: '15 Vitórias no Boss', max: 15, current: () => stats.bossWins, condition: () => stats.bossWins >= 15 },
    { id: 'afortunado', name: 'Afortunado', desc: '2x mais Sorte na Loja', req: '5 Vitórias no Normal', max: 5, current: () => stats.normalWins, condition: () => stats.normalWins >= 5 },
    { id: 'indomavel', name: 'O Indomável', desc: '2x Velocidade da Cobra', req: '10.000 pts no Infinito', max: 10000, current: () => stats.highestInfinite, condition: () => stats.highestInfinite >= 10000 },
    { id: 'betatester', name: 'Beta Tester', desc: '2x Maçã e 1.5x Velocidade', req: 'Código Secreto', max: 1, current: () => unlockedTitles.includes('betatester')?1:0, condition: () => false, isSecret: true }
];

function checkTitles() {
    let newUnlock = false;
    allTitles.forEach(t => {
        if (!unlockedTitles.includes(t.id) && t.condition()) {
            unlockedTitles.push(t.id); newUnlock = true;
            setTimeout(() => { showCustomAlert(`🏆 NOVO TÍTULO DESBLOQUEADO: ${t.name}!`, true); }, 500);
        }
    });
    if (newUnlock) syncDataToCloud();
}

function getTitleIcon(id) {
    const icons = {
        cacador: 'fa-crosshairs',
        reicobra: 'fa-crown',
        afortunado: 'fa-clover',
        indomavel: 'fa-bolt',
        betatester: 'fa-flask'
    };
    return icons[id] || 'fa-award';
}

function renderTitles() {
    const grid = document.getElementById('titlesGrid');
    const summaryLabel = document.getElementById('equippedTitleLabel');
    if (!grid) return;
    grid.innerHTML = '';

    const activeObj = allTitles.find(x => x.id === currentTitle);
    if (summaryLabel) {
        summaryLabel.innerText = activeObj ? activeObj.name : 'Sem Título';
    }

    const isNoneActive = currentTitle === '';
    const noneCard = document.createElement('div');
    noneCard.className = `title-card-modern unlocked ${isNoneActive ? 'equipped' : ''}`;
    noneCard.innerHTML = `
        <div class="title-card-top">
            <div class="title-card-identity">
                <div class="title-icon-badge"><i class="fa-solid fa-user-slash"></i></div>
                <div>
                    <div class="title-name-row">
                        <span class="title-name-text">Sem Título</span>
                        <span class="title-effect-badge" style="background: rgba(148,163,184,0.14); color: #cbd5e1; border-color: rgba(148,163,184,0.25);">Padrão</span>
                    </div>
                    <div class="title-desc-text">Jogue sem modificadores extras de título.</div>
                </div>
            </div>
            <button type="button" class="title-action-btn ${isNoneActive ? 'is-equipped' : ''}">
                ${isNoneActive ? '<i class="fa-solid fa-check"></i> Equipado' : 'Equipar'}
            </button>
        </div>
    `;
    noneCard.onclick = () => {
        currentTitle = '';
        syncDataToCloud();
        renderTitles();
    };
    grid.appendChild(noneCard);

    allTitles.forEach(t => {
        const isUnlocked = unlockedTitles.includes(t.id);
        if (t.isSecret && !isUnlocked) return;

        const isActive = currentTitle === t.id;
        const currentVal = Math.min(t.current(), t.max);
        const percent = Math.max(0, Math.min(100, (currentVal / t.max) * 100));
        const barGradient = isActive
            ? 'linear-gradient(90deg, #10b981, #34d399)'
            : (isUnlocked ? 'linear-gradient(90deg, #a855f7, #ec4899)' : 'linear-gradient(90deg, #3b82f6, #6366f1)');

        const card = document.createElement('div');
        card.className = `title-card-modern ${isUnlocked ? 'unlocked' : 'locked'} ${isActive ? 'equipped' : ''}`;
        card.innerHTML = `
            <div class="title-card-top">
                <div class="title-card-identity">
                    <div class="title-icon-badge">
                        <i class="fa-solid ${isUnlocked ? getTitleIcon(t.id) : 'fa-lock'}"></i>
                    </div>
                    <div>
                        <div class="title-name-row">
                            <span class="title-name-text">${t.name}</span>
                            <span class="title-effect-badge">${t.desc}</span>
                        </div>
                        <div class="title-desc-text">
                            ${isUnlocked ? '<i class="fa-solid fa-circle-check" style="color:#10b981;"></i> Desbloqueado' : `<i class="fa-solid fa-bullseye" style="color:#f59e0b;"></i> Missão: ${t.req}`}
                        </div>
                    </div>
                </div>
                <button type="button" class="title-action-btn ${isActive ? 'is-equipped' : ''}" ${!isUnlocked ? 'disabled' : ''}>
                    ${isActive ? '<i class="fa-solid fa-check"></i> Equipado' : (isUnlocked ? 'Equipar' : '<i class="fa-solid fa-lock"></i> Bloqueado')}
                </button>
            </div>
            <div class="title-progress-wrap">
                <div class="title-progress-meta">
                    <span>Progresso</span>
                    <span>${t.isSecret && isUnlocked ? '1 / 1' : `${currentVal} / ${t.max}`} (${Math.round(percent)}%)</span>
                </div>
                <div class="title-progress-track">
                    <div class="title-progress-fill" style="width: ${percent}%; background: ${barGradient};"></div>
                </div>
            </div>
        `;

        if (isUnlocked) {
            card.onclick = () => {
                currentTitle = t.id;
                syncDataToCloud();
                renderTitles();
            };
        }
        grid.appendChild(card);
    });
}

// === SISTEMA DE SKINS E INVENTÁRIO ===
const allSkins = [
    { id: 'classic',    name: 'Clássica',   rarity: 'Comum',    rarityColor: '#94a3b8', skinColor: '#10b981' },
    { id: 'preto',      name: 'Preto',      rarity: 'Comum',    rarityColor: '#94a3b8', skinColor: '#171717' },
    { id: 'marrom',     name: 'Marrom',     rarity: 'Comum',    rarityColor: '#94a3b8', skinColor: '#78350f' },
    { id: 'azul',       name: 'Azul',       rarity: 'Comum',    rarityColor: '#94a3b8', skinColor: '#3b82f6' },
    { id: 'rosa',       name: 'Rosa',       rarity: 'Comum',    rarityColor: '#94a3b8', skinColor: '#ec4899' },
    { id: 'amarelo',    name: 'Amarelo',    rarity: 'Comum',    rarityColor: '#94a3b8', skinColor: '#eab308' },
    { id: 'laranja',    name: 'Laranja',    rarity: 'Comum',    rarityColor: '#94a3b8', skinColor: '#f97316' },
    { id: 'santa',      name: 'Papai Noel', rarity: 'Rara',     rarityColor: '#38bdf8', skinColor: '#ef4444' },
    { id: 'brasil',     name: 'Brasil',     rarity: 'Rara',     rarityColor: '#38bdf8', skinColor: '#22c55e' },
    { id: 'alemanha',   name: 'Alemanha',   rarity: 'Rara',     rarityColor: '#38bdf8', skinColor: '#000000' },
    { id: 'galaxia',    name: 'Galáxia',    rarity: 'Rara',     rarityColor: '#38bdf8', skinColor: '#2e1065' },
    { id: 'roxa',       name: 'Roxa',       rarity: 'Épica',    rarityColor: '#a855f7', skinColor: '#a855f7' },
    { id: 'morango',    name: 'Morango',    rarity: 'Épica',    rarityColor: '#a855f7', skinColor: '#ef4444' },
    { id: 'robo',       name: 'Robô',       rarity: 'Épica',    rarityColor: '#a855f7', skinColor: '#94a3b8' },
    { id: 'lava',       name: 'Lava',       rarity: 'Épica',    rarityColor: '#a855f7', skinColor: '#ea580c' },
    { id: 'alien',      name: 'Alien',      rarity: 'Lendária', rarityColor: '#fbbf24', skinColor: '#84cc16' },
    { id: 'radioativa', name: 'Radioativa', rarity: 'Lendária', rarityColor: '#fbbf24', skinColor: '#111827' },
    { id: 'fantasma',   name: 'Fantasma',   rarity: 'Lendária', rarityColor: '#fbbf24', skinColor: '#f8fafc' },
    { id: 'ouro',       name: 'Ouro Puro',  rarity: 'Lendária', rarityColor: '#fbbf24', skinColor: '#facc15' },
    { id: 'glitch',     name: 'Glitch',     rarity: 'Secreta',  rarityColor: '#ef4444', skinColor: '#06b6d4', isSecret: true },
    { id: 'arcoiris',   name: 'Arco-íris',  rarity: 'Secreta',  rarityColor: '#ef4444', skinColor: '#a855f7', isSecret: true }
];

function getSkinBadgeSVG(skin) {
    const id = skin.id;
    let c1 = skin.skinColor, c2 = skin.skinColor, c3 = skin.skinColor;
    let stroke = '#0f172a', extra = '', eyeColor = '#ffffff', pupilColor = '#000000';

    if (id === 'brasil') { c1 = '#22c55e'; c2 = '#eab308'; c3 = '#3b82f6'; }
    else if (id === 'alemanha') { c1 = '#171717'; c2 = '#ef4444'; c3 = '#eab308'; }
    else if (id === 'radioativa') { c1 = '#111827'; c2 = '#111827'; c3 = '#111827'; stroke = '#39ff14'; eyeColor = '#39ff14'; }
    else if (id === 'ouro') { c1 = '#fde047'; c2 = '#facc15'; c3 = '#ca8a04'; stroke = '#fef08a'; extra = `<polygon points="24,4 28,11 33,6 31,14 17,14 15,6 20,11" fill="#fef08a" stroke="#ca8a04" stroke-width="1"/>`; }
    else if (id === 'lava') { c1 = '#f97316'; c2 = '#ef4444'; c3 = '#991b1b'; stroke = '#fed7aa'; }
    else if (id === 'galaxia') { c1 = '#312e81'; c2 = '#1e1b4b'; c3 = '#4c1d95'; stroke = '#8b5cf6'; extra = `<circle cx="15" cy="30" r="1.3" fill="#fff"/><circle cx="24" cy="36" r="1.5" fill="#38bdf8"/><circle cx="33" cy="27" r="1.2" fill="#fff"/>`; }
    else if (id === 'morango') { c1 = '#ef4444'; c2 = '#dc2626'; c3 = '#b91c1c'; extra = `<polygon points="18,12 24,16 30,12 27,8 21,8" fill="#22c55e"/><circle cx="16" cy="29" r="1" fill="#facc15"/><circle cx="24" cy="35" r="1" fill="#facc15"/><circle cx="32" cy="29" r="1" fill="#facc15"/>`; }
    else if (id === 'santa') { c1 = '#ef4444'; c2 = '#dc2626'; c3 = '#ffffff'; extra = `<polygon points="17,14 25,4 32,14" fill="#ef4444"/><rect x="16" y="13" width="16" height="3.5" rx="2" fill="#fff"/><circle cx="25" cy="4" r="2.3" fill="#fff"/>`; }
    else if (id === 'robo') { c1 = '#94a3b8'; c2 = '#64748b'; c3 = '#475569'; stroke = '#1e293b'; eyeColor = '#38bdf8'; pupilColor = '#0284c7'; extra = `<line x1="24" y1="6" x2="24" y2="12" stroke="#94a3b8" stroke-width="2"/><circle cx="24" cy="5" r="2" fill="#ef4444"/>`; }
    else if (id === 'alien') { c1 = '#84cc16'; c2 = '#65a30d'; c3 = '#4d7c0f'; stroke = '#bef264'; eyeColor = '#000000'; pupilColor = '#84cc16'; }
    else if (id === 'fantasma') { c1 = '#f8fafc'; c2 = '#e2e8f0'; c3 = '#cbd5e1'; stroke = '#ffffff'; eyeColor = '#0f172a'; pupilColor = '#0f172a'; }
    else if (id === 'preto') { c1 = '#1f2937'; c2 = '#111827'; c3 = '#030712'; stroke = '#6b7280'; }
    else if (id === 'glitch') { c1 = '#06b6d4'; c2 = '#ef4444'; c3 = '#facc15'; stroke = '#ffffff'; eyeColor = '#06b6d4'; pupilColor = '#ef4444'; }
    else if (id === 'arcoiris') { c1 = '#ef4444'; c2 = '#22c55e'; c3 = '#3b82f6'; stroke = '#facc15'; }

    return `
    <svg viewBox="0 0 48 48" width="44" height="44" xmlns="http://www.w3.org/2000/svg">
        <circle cx="15" cy="31" r="7.5" fill="${c3}" stroke="${stroke}" stroke-width="1.8"/>
        <circle cx="24" cy="34" r="8" fill="${c2}" stroke="${stroke}" stroke-width="1.8"/>
        <circle cx="33" cy="29" r="7.5" fill="${c2}" stroke="${stroke}" stroke-width="1.8"/>
        <circle cx="24" cy="20" r="10.5" fill="${c1}" stroke="${stroke}" stroke-width="2"/>
        <circle cx="20" cy="18.5" r="2.6" fill="${eyeColor}"/>
        <circle cx="28" cy="18.5" r="2.6" fill="${eyeColor}"/>
        <circle cx="20.4" cy="18.5" r="1.2" fill="${pupilColor}"/>
        <circle cx="28.4" cy="18.5" r="1.2" fill="${pupilColor}"/>
        ${extra}
    </svg>`;
}

let unlockedSkins = ['classic'];
try { let savedSkins = JSON.parse(localStorage.getItem('snakeUnlockedSkins')); if (Array.isArray(savedSkins)) unlockedSkins = savedSkins; } catch (e) {}

let currentSkin = localStorage.getItem('snakeEquippedSkin') || 'classic';
let p2_currentSkin = localStorage.getItem('snakeEquippedSkinP2') || 'classic';

if (localStorage.getItem('snakeCoins') === null) { localStorage.setItem('snakeCoins', 2000); }
let coins = parseInt(localStorage.getItem('snakeCoins'));
let isRolling = false;

let snakeColor = "#10b981", snakeOutlineColor = "#022c22"; 
let p2_snakeColor = "#3b82f6", p2_snakeOutlineColor = "#1e3a8a";

function isSecretSkin(skinId) { let s = allSkins.find(x => x.id === skinId); return s ? s.isSecret : false; }
const promoCodes = { "GACHA2500": 2500 };
let usedCodes = [];
try { usedCodes = JSON.parse(localStorage.getItem('snakeUsedCodes')) || []; } catch(e) {}

// === CARREGAMENTO INICIAL ===
document.addEventListener("DOMContentLoaded", () => {
    const lbTabs = document.querySelector('.leaderboard-tabs');
    if (lbTabs && !document.getElementById('btnLbBoss')) {
        let btn = document.createElement('button'); btn.id = 'btnLbBoss'; btn.className = 'lb-tab-btn'; btn.innerHTML = '<i class="fa-solid fa-dragon"></i> Boss';
        btn.onclick = () => changeLeaderboardView('boss'); lbTabs.appendChild(btn);
    }
    
    const tBtn = document.getElementById('titlesBtn');
    if (tBtn) {
        tBtn.onclick = () => {
            if (!authUser) return showCustomAlert("Crie uma conta para acessar Títulos!", false);
            document.getElementById('titlesModal').style.display = 'flex';
            renderTitles();
        };
    }
    if (document.getElementById('closeTitlesBtn')) {
        document.getElementById('closeTitlesBtn').onclick = () => { document.getElementById('titlesModal').style.display = 'none'; };
    }

    document.getElementById("inventoryBtn").onclick = () => { 
        if (!authUser) return showCustomAlert("Crie uma conta para acessar o Inventário!", false);
        document.getElementById("inventoryModal").style.display = "flex"; renderInventory(); 
    };
    document.getElementById("storeBtn").onclick = () => { 
        if (!authUser) return showCustomAlert("Crie uma conta para acessar a Loja!", false);
        document.getElementById("storeModal").style.display = "flex"; updateCoinsDisplay(); initGachaPreview();
    };

    loadLeaderboard(); renderInventory(); updateCoinsDisplay(); 
    const userAgent = navigator.userAgent || navigator.vendor || window.opera;
    const isMobileDevice = /android|ipad|playbook|silk|iphone|ipod|blackberry|iemobile|opera mini/i.test(userAgent.toLowerCase()) || (window.matchMedia && window.matchMedia("(max-width: 768px)").matches);
    if (isMobileDevice) document.body.classList.add('is-mobile-device');
    selectDevice(isMobileDevice ? 'mobile' : 'desktop');
});

// === AUTENTICAÇÃO E NUVEM ===
let authMode = 'login';
function openAuthModal() { document.getElementById('authModal').style.display = 'flex'; document.getElementById('authError').innerText = ''; }
function closeAuthModal() { document.getElementById('authModal').style.display = 'none'; }
function setAuthMode(mode) {
    authMode = mode;
    document.getElementById('tabLogin').classList.toggle('active', mode === 'login');
    document.getElementById('tabRegister').classList.toggle('active', mode === 'register');
    document.getElementById('authSubmitBtn').innerText = mode === 'register' ? 'Criar Conta' : 'Entrar';
    document.getElementById('authError').innerText = '';
}

function processAuth() {
    const username = document.getElementById('authUsername').value.trim();
    const pass = document.getElementById('authPassword').value.trim();
    const errorP = document.getElementById('authError');
    const btn = document.getElementById('authSubmitBtn');
    
    if (!username || !pass) { errorP.style.color = "#ef4444"; errorP.innerText = "Preencha usuário e senha!"; return; }
    if (username.length < 3) { errorP.style.color = "#ef4444"; errorP.innerText = "Usuário muito curto!"; return; }
    if (username.includes(" ")) { errorP.style.color = "#ef4444"; errorP.innerText = "Usuário sem espaços!"; return; }
    
    const fakeEmail = username.toLowerCase() + "@cobrinha.com";
    btn.disabled = true; btn.style.opacity = "0.5"; errorP.style.color = "#fff"; errorP.innerText = "Aguarde...";

    if (authMode === 'login') {
        firebase.auth().signInWithEmailAndPassword(fakeEmail, pass)
            .then(() => { errorP.style.color = "#10b981"; errorP.innerText = "Conectado!"; setTimeout(() => { closeAuthModal(); btn.disabled = false; btn.style.opacity = "1"; }, 1000); })
            .catch(err => { errorP.style.color = "#ef4444"; errorP.innerText = "Usuário ou senha incorretos."; btn.disabled = false; btn.style.opacity = "1"; });
    } else {
        firebase.auth().createUserWithEmailAndPassword(fakeEmail, pass)
            .then(cred => {
                return cred.user.updateProfile({ displayName: username }).then(() => {
                    database.ref('users/' + cred.user.uid).set({ name: username, coins: coins, unlockedSkins: unlockedSkins, currentSkin: currentSkin, p2_currentSkin: p2_currentSkin, stats: stats, unlockedTitles: unlockedTitles, currentTitle: currentTitle });
                });
            })
            .then(() => { errorP.style.color = "#10b981"; errorP.innerText = "Conta criada!"; setTimeout(() => { closeAuthModal(); btn.disabled = false; btn.style.opacity = "1"; }, 1000); })
            .catch(err => { errorP.style.color = "#ef4444"; if(err.code === 'auth/email-already-in-use') errorP.innerText = 'Este usuário já existe.'; else errorP.innerText = 'Erro ao criar conta.'; btn.disabled = false; btn.style.opacity = "1"; });
    }
}

firebase.auth().onAuthStateChanged(user => {
    const loginBtn = document.getElementById('loginTopBtn');
    const nameInput = document.getElementById('playerNameInput');
    if (user) {
        authUser = user;
        loginBtn.innerHTML = `<i class="fa-solid fa-user"></i> Sair`;
        loginBtn.onclick = () => { firebase.auth().signOut().then(() => window.location.reload()); };
        if (nameInput) { nameInput.value = user.displayName || "Jogador"; nameInput.disabled = true; }
        
        database.ref('users/' + user.uid).once('value').then(snap => {
            const data = snap.val();
            if (data) {
                coins = data.coins !== undefined ? data.coins : coins;
                unlockedSkins = data.unlockedSkins || unlockedSkins;
                currentSkin = data.currentSkin || currentSkin;
                p2_currentSkin = data.p2_currentSkin || p2_currentSkin;
                if(data.stats) stats = data.stats;
                if(data.unlockedTitles) unlockedTitles = data.unlockedTitles;
                if(data.currentTitle !== undefined) currentTitle = data.currentTitle;
                syncDataToCloud(); updateCoinsDisplay(); renderInventory();
            }
        });
    } else {
        authUser = null;
        loginBtn.innerHTML = `<i class="fa-solid fa-cloud"></i> Login `;
        loginBtn.onclick = openAuthModal;
        if (nameInput) { nameInput.value = "Convidado"; nameInput.disabled = true; }
        unlockedSkins = ['classic']; currentSkin = 'classic'; p2_currentSkin = 'classic';
        unlockedTitles = []; currentTitle = ''; coins = 0;
    }
});

function syncDataToCloud() {
    localStorage.setItem('snakeCoins', coins);
    localStorage.setItem('snakeUnlockedSkins', JSON.stringify(unlockedSkins));
    localStorage.setItem('snakeEquippedSkin', currentSkin);
    localStorage.setItem('snakeEquippedSkinP2', p2_currentSkin);
    localStorage.setItem('snakeStats', JSON.stringify(stats));
    localStorage.setItem('snakeUnlockedTitles', JSON.stringify(unlockedTitles));
    localStorage.setItem('snakeEquippedTitle', currentTitle);
    
    if (authUser) {
        database.ref('users/' + authUser.uid).update({ coins: coins, unlockedSkins: unlockedSkins, currentSkin: currentSkin, p2_currentSkin: p2_currentSkin, stats: stats, unlockedTitles: unlockedTitles, currentTitle: currentTitle });
    }
}

// === PLACAR E LEADERBOARD ===
function saveGlobalScore(finalScore) {
    if (!authUser) return;
    if (gameMode !== 'infinite') return; 
    
    let playerName = authUser.displayName || "Anônimo";
    let bestLocalScoreKey = isMobile ? 'snakeBestScore_mobile' : 'snakeBestScore_desktop';
    let bestLocalScore = parseInt(localStorage.getItem(bestLocalScoreKey)) || 0;
    let refPath = isMobile ? 'leaderboard_v1_7_mobile' : 'leaderboard_v1_7_desktop';

    if (finalScore > bestLocalScore) {
        localStorage.setItem(bestLocalScoreKey, finalScore);
        database.ref(refPath + '/' + authUser.uid).set({ name: playerName, score: finalScore, timestamp: Date.now() });
    } else if (finalScore > 0 && finalScore === bestLocalScore) {
         database.ref(refPath + '/' + authUser.uid).update({ name: playerName });
    }
}

function saveBossScore(timeInMs) {
    if (!authUser) return;
    if (gameMode !== 'boss') return;
    let name = authUser.displayName || "Anônimo";
    database.ref('leaderboard_boss/' + authUser.uid).set({ name: name, time: timeInMs, timestamp: Date.now() });
}

function changeLeaderboardView(type) {
    currentLbView = type;
    if(document.getElementById("btnLbDesktop")) document.getElementById("btnLbDesktop").classList.toggle("active", type === 'desktop');
    if(document.getElementById("btnLbMobile")) document.getElementById("btnLbMobile").classList.toggle("active", type === 'mobile');
    if(document.getElementById("btnLbBoss")) document.getElementById("btnLbBoss").classList.toggle("active", type === 'boss');
    loadLeaderboard();
}

function loadLeaderboard() {
    const listContainer = document.getElementById("leaderboardList");
    listContainer.innerHTML = "<li style='justify-content:center; color:#94a3b8;'>Carregando...</li>";
    
    let refPath = currentLbView === 'mobile' ? 'leaderboard_v1_7_mobile' : (currentLbView === 'boss' ? 'leaderboard_boss' : 'leaderboard_v1_7_desktop');
    database.ref('leaderboard_v1_7_desktop').off(); database.ref('leaderboard_v1_7_mobile').off(); database.ref('leaderboard_boss').off();

    let query = database.ref(refPath).orderByChild(currentLbView === 'boss' ? 'time' : 'score');
    if (currentLbView !== 'boss') query = query.limitToLast(10);

    query.on('value', snapshot => {
        let scores = []; snapshot.forEach(child => { scores.push(child.val()); });
        if (currentLbView !== 'boss') scores.reverse(); else scores.sort((a, b) => a.time - b.time); 

        listContainer.innerHTML = "";
        if (scores.length === 0) { listContainer.innerHTML = "<li style='justify-content:center; color:#94a3b8;'>Sem registros ainda!</li>"; } 
        else {
            scores.slice(0, 10).forEach((s, index) => {
                let li = document.createElement("li");
                let rankColor = index === 0 ? "#eab308" : index === 1 ? "#94a3b8" : index === 2 ? "#b45309" : "#f59e0b";
                let displayValue = currentLbView === 'boss' ? format(s.time) : (s.score + " pts");
                li.innerHTML = `<span class="lb-rank" style="color: ${rankColor}">#${index + 1}</span> <span class="lb-name">${s.name}</span> <span class="lb-score">${displayValue}</span>`;
                listContainer.appendChild(li);
            });
        }
    });
}

function redeemPromoCode() {
    const input = document.getElementById('promoInput'); const code = input.value.trim().toUpperCase();
    if (code === "") return;
    
    if (code === "1BETA") {
        if (unlockedTitles.includes('betatester')) { showCustomAlert("⚠️ Você já resgatou este Título!", false); input.value = ""; return; }
        unlockedTitles.push('betatester'); syncDataToCloud(); showCustomAlert("🎉 TÍTULO DESBLOQUEADO: Beta Tester!", true);
        if(document.getElementById('titlesModal') && document.getElementById('titlesModal').style.display === 'flex') renderTitles();
        input.value = ""; return;
    }

    if (code === "DEVTESTER") {
        allSkins.forEach(skin => { if (!unlockedSkins.includes(skin.id)) unlockedSkins.push(skin.id); });
        syncDataToCloud(); renderInventory(); showCustomAlert("🛠️ MODO DEV: Skins desbloqueadas!", true); input.value = ""; return;
    }
    if (!promoCodes.hasOwnProperty(code)) { showCustomAlert("❌ Código inválido.", false); input.value = ""; return; }
    if (usedCodes.includes(code)) { showCustomAlert("⚠️ Código já resgatado!", false); input.value = ""; return; }
    let reward = promoCodes[code]; coins += reward; syncDataToCloud(); updateCoinsDisplay(); usedCodes.push(code); localStorage.setItem('snakeUsedCodes', JSON.stringify(usedCodes));
    showCustomAlert(`🎉 Sucesso! Ganhou ${reward} Coins!`, true); input.value = "";
}
function updateCoinsDisplay() { document.getElementById('coinCount').innerText = coins; }

let pendingEquipSkin = null;
function renderInventory() {
    const grid = document.getElementById('inventoryGrid');
    grid.innerHTML = '';
    unlockedSkins.forEach(skinId => {
        let skinData = allSkins.find(s => s.id === skinId);
        if (!skinData) return;
        let div = document.createElement('div');
        let isP1 = currentSkin === skinId, isP2 = p2_currentSkin === skinId;
        div.className = `skin-card ${isP1 || isP2 ? 'active' : ''}`;
        div.style.borderColor = (isP1 || isP2) ? '#10b981' : skinData.rarityColor;
        div.onclick = () => equipSkin(skinId);

        let statusText = (isP1 && isP2) ? "Equipado (P1 & P2)" : isP1 ? "Equipado (P1)" : isP2 ? "Equipado (P2)" : "Clique p/ Equipar";
        div.innerHTML = `
            <div class="skin-preview" style="border-color: ${skinData.rarityColor};">
                ${getSkinBadgeSVG(skinData)}
            </div>
            <div class="skin-name">${skinData.name}</div>
            <span class="skin-rarity-tag" style="color: ${skinData.rarityColor}; border: 1px solid ${skinData.rarityColor}55;">
                ${skinData.rarity}
            </span>
            <div class="skin-status">${statusText}</div>
        `;
        grid.appendChild(div);
    });
}

function equipSkin(skinId) { pendingEquipSkin = skinId; document.getElementById('equipModal').style.display = 'flex'; }
function closeEquipModal() { document.getElementById('equipModal').style.display = 'none'; pendingEquipSkin = null; }
function confirmEquip(player) {
    if (!pendingEquipSkin) return; 
    let skinId = pendingEquipSkin; let skinData = allSkins.find(s => s.id === skinId);
    if (!skinData) { skinId = 'classic'; skinData = allSkins.find(s => s.id === 'classic'); }
    if (player === "1") {
        currentSkin = skinId; 
        if (skinId === 'classic') { snakeColor = "#10b981"; snakeOutlineColor = shadeColor(snakeColor, 0.25); } else { snakeColor = skinData.skinColor; snakeOutlineColor = shadeColor(snakeColor, 0.5); }
        if(gameMode === 'multiplayer' || gameMode === 'arena') { document.getElementById('scoreVal').style.color = snakeColor; document.getElementById('iconP1').style.color = snakeColor; }
    } else if (player === "2") {
        p2_currentSkin = skinId; 
        if (skinId === 'classic') { p2_snakeColor = "#3b82f6"; p2_snakeOutlineColor = shadeColor(p2_snakeColor, 0.25); } else { p2_snakeColor = skinData.skinColor; p2_snakeOutlineColor = shadeColor(p2_snakeColor, 0.5); }
        if(gameMode === 'multiplayer' || gameMode === 'arena') { document.getElementById('p2ScoreVal').style.color = p2_snakeColor; document.getElementById('hudP2').querySelector('.fa-gamepad').style.color = p2_snakeColor; document.getElementById('hudP2').style.borderColor = p2_snakeOutlineColor; }
    }
    syncDataToCloud(); renderInventory(); closeEquipModal();
}

function initGachaPreview() {
    const track = document.getElementById('gachaTrack');
    if (!track) return;
    track.innerHTML = '';
    track.style.transition = 'none';
    track.style.transform = 'translateX(0px)';
    const previewList = [...allSkins, ...allSkins].sort(() => Math.random() - 0.5).slice(0, 14);
    previewList.forEach(skin => {
        track.appendChild(createGachaCard(skin));
    });
}

function createGachaCard(skin) {
    const div = document.createElement('div');
    div.className = 'gacha-item-box';
    div.dataset.skinId = skin.id;
    div.style.borderColor = skin.rarityColor;
    if (skin.isSecret) {
        div.style.boxShadow = '0 0 16px rgba(239, 68, 68, 0.65)';
    }
    div.innerHTML = `
        <span class="gacha-item-rarity" style="color: ${skin.rarityColor};">${skin.rarity}</span>
        <div class="gacha-item-icon">${getSkinBadgeSVG(skin)}</div>
        <div class="gacha-item-name" title="${skin.name}">${skin.name}</div>
    `;
    return div;
}

function rollGacha() {
    if (coins < 500) { showCustomAlert("Coins insuficientes! (Precisa de 500)", false); return; }
    if (isRolling) return;
    isRolling = true;
    coins -= 500;
    syncDataToCloud();
    updateCoinsDisplay();
    document.getElementById('rollBtn').disabled = true;

    gachaSound.currentTime = 0;
    gachaSound.play().catch(() => {});

    const track = document.getElementById('gachaTrack');
    const windowEl = document.querySelector('.gacha-window');
    track.innerHTML = '';
    track.style.transition = 'none';
    track.style.transform = 'translateX(0px)';

    const totalItems = 60;
    const winningIndex = 50;
    const rand = Math.random();
    const chanceSecreta = (currentTitle === 'afortunado') ? 0.10 : 0.05;

    let winner;
    if (rand < chanceSecreta) {
        const secretSkins = allSkins.filter(s => s.isSecret);
        winner = secretSkins[Math.floor(Math.random() * secretSkins.length)];
    } else {
        const normalSkins = allSkins.filter(s => !s.isSecret);
        winner = normalSkins[Math.floor(Math.random() * normalSkins.length)];
    }

    for (let i = 0; i < totalItems; i++) {
        const itemSkin = (i === winningIndex)
            ? winner
            : allSkins[Math.floor(Math.random() * allSkins.length)];
        track.appendChild(createGachaCard(itemSkin));
    }

    track.offsetWidth;

    const firstBox = track.children[0];
    const boxWidth = firstBox ? firstBox.offsetWidth : 104;
    const style = getComputedStyle(track);
    const gap = parseFloat(style.gap) || 10;
    const padLeft = parseFloat(style.paddingLeft) || 8;
    const step = boxWidth + gap;

    const containerCenter = windowEl.offsetWidth / 2;
    const winningCenter = padLeft + (winningIndex * step) + (boxWidth / 2);
    const stopPos = Math.max(0, winningCenter - containerCenter);

    track.style.transition = 'transform 6.5s cubic-bezier(0.12, 0.85, 0.22, 1)';
    track.style.transform = `translateX(-${stopPos}px)`;

    setTimeout(() => {
        gachaSound.pause();
        isRolling = false;
        document.getElementById('rollBtn').disabled = false;

        if (!unlockedSkins.includes(winner.id)) {
            unlockedSkins.push(winner.id);
            syncDataToCloud();
            renderInventory();
            showCustomAlert(`🎉 VOCÊ GANHOU: ${winner.name} (${winner.rarity})!`, true);
        } else {
            coins += 250;
            syncDataToCloud();
            updateCoinsDisplay();
            showCustomAlert(`♻️ Skin Repetida (${winner.name}). +250 Coins de reembolso!`, false);
        }
    }, 6500);
}

function shadeColor(hex, factor) {
    let num = parseInt(hex.replace("#",""), 16), R = (num >> 16), G = (num >> 8 & 0x00FF), B = (num & 0x0000FF);
    R = Math.floor(R * factor); G = Math.floor(G * factor); B = Math.floor(B * factor);
    return "#" + (0x1000000 + R * 0x10000 + G * 0x100 + B).toString(16).slice(1);
}
function format(ms) { let s = Math.floor(ms/1000); return `${Math.floor(s/60).toString().padStart(2,'0')}:${(s%60).toString().padStart(2,'0')}`; }

function spawnWave(wave) {
    enemies = []; projectiles = []; weaponItem = null;
    let eCount = isMobile ? wave : wave + 1; 
    let isBossWave = (wave === 5 || wave === 10);
    
    if (isBossWave) {
        if (wave === 10) {
            enemies.push({ x: canvas.width/3, y: 100, vx: 3, vy: 0, type: 'boss', hp: 120, maxHp: 120, radius: 40, lastShot: 0 });
            enemies.push({ x: (canvas.width/3)*2, y: 100, vx: -3, vy: 0, type: 'boss', hp: 80, maxHp: 80, radius: 40, lastShot: 0 });
        } else {
            enemies.push({ x: canvas.width/2, y: 100, vx: 3, vy: 0, type: 'boss', hp: 40, maxHp: 40, radius: 40, lastShot: 0 });
        }
    } else {
        for (let i = 0; i < eCount; i++) {
            let type = (wave === 1 && i === 0) ? 'chaser' : (Math.random() > 0.5 ? 'chaser' : 'shooter');
            let marginX = Math.max(60, canvas.width * 0.15);
            let maxTopY = Math.max(80, canvas.height * 0.35);
            let ex = marginX + ((i + 0.5) / eCount) * Math.max(40, canvas.width - marginX * 2);
            let ey = Math.min(maxTopY, 65 + i * 24);
            enemies.push({ x: ex, y: ey, vx: 0, vy: 0, type: type, hp: 3, radius: isMobile ? 15 : 18, lastShot: 0 });
        }
    }
}

function updateHpDisplay() { let hStr = ''; for(let i=0; i<3; i++) { hStr += i < hp ? '❤️' : '🖤'; } document.getElementById('hpVal').innerText = hStr; }
function takeDamage() { hp--; updateHpDisplay(); sfx.hit(); invulnerableEnd = Date.now() + 1500; canvas.style.filter = "brightness(200%) sepia(1) hue-rotate(300deg)"; setTimeout(() => { canvas.style.filter = "none"; }, 200); if (hp <= 0) triggerGameOver(); }
function tryShoot() { if (gameMode !== 'boss' || ammo <= 0) return; ammo--; sfx.shoot(); let angle = Math.atan2(vy, vx); if (vx === 0 && vy === 0) angle = -Math.PI / 2; projectiles.push({ x: x, y: y, vx: Math.cos(angle) * 8, vy: Math.sin(angle) * 8, isPlayer: true, radius: 5, color: "#f97316" }); }
function tryUlt() { if (gameMode !== 'boss' || ultCharge < 100) return; isUltActive = true; ultEndTime = Date.now() + 3000; ultCharge = 0; sfx.ult(); }

function startPassiveTimeoutChain() { clearPassiveTimers(); nextPassiveTime = Date.now() + 40000; }
function clearPassiveTimers() { nextPassiveTime = 0; }
function triggerRandomPassive() { for (let key in passives) passives[key] = 0; isReversed = false; isDark = false; clearPassiveTimers(); let roll = Math.floor(Math.random() * 8) + 1; applyPassive(roll); }

function applyPassive(roll, overrideDuration = null) {
    let now = Date.now();
    if (roll === 1) passives.trap = now + (overrideDuration || 10000); if (roll === 2) passives.fever = now + (overrideDuration || 10000); if (roll === 3) passives.curse = now + (overrideDuration || 7000);
    if (roll === 4) { passives.jackpot = 3; passives.jackpotMult = [5, 10, 20][Math.floor(Math.random() * 3)]; } if (roll === 5) passives.king = now + (overrideDuration || 15000);
    if (roll === 6) { passives.chaos = now + 7000; let pool = [1, 2, 3, 5, 7, 8]; let num = Math.random() > 0.5 ? 2 : 3; for(let i=0; i<num; i++) { let r = pool.splice(Math.floor(Math.random()*pool.length), 1)[0]; applyPassive(r, 7000); } }
    if (roll === 7) passives.bleed = now + (overrideDuration || 10000); if (roll === 8) passives.confusion = now + (overrideDuration || 7000);
}

let musicPressTimer; let isLongPress = false;
function changeMusic() {
    currentTrackIndex = (currentTrackIndex + 1) % playlist.length; bgMusic.src = playlist[currentTrackIndex];
    if (!isMusicPausedManually) { bgMusic.play().catch(e => console.log(e)); musicIcon.className = "fa-solid fa-volume-high"; musicIcon.style.color = "#10b981"; }
    musicStatus.innerText = "TROCADA"; setTimeout(() => { if(!isMusicPausedManually) musicStatus.innerText = "LIGADA"; else musicStatus.innerText = "PAUSADA"; }, 1000);
}

musicToggleBtn.addEventListener("pointerdown", () => { isLongPress = false; musicPressTimer = setTimeout(() => { isLongPress = true; changeMusic(); }, 500); });
musicToggleBtn.addEventListener("pointerup", () => clearTimeout(musicPressTimer)); musicToggleBtn.addEventListener("pointerleave", () => clearTimeout(musicPressTimer));
musicToggleBtn.addEventListener("click", (e) => {
    if (isLongPress) return;
    if (bgMusic.paused) { bgMusic.play().then(() => { isMusicPausedManually = false; musicIcon.className = "fa-solid fa-volume-high"; musicIcon.style.color = "#10b981"; musicStatus.innerText = "LIGADA"; }).catch(e => console.log(e));
    } else { bgMusic.pause(); isMusicPausedManually = true; musicIcon.className = "fa-solid fa-volume-xmark"; musicIcon.style.color = "#ef4444"; musicStatus.innerText = "PAUSADA"; }
});

function togglePause() {
    if (over || !started) return; isPaused = !isPaused;
    if (isPaused) { 
        document.getElementById('pauseIcon').className = 'fa-solid fa-play'; document.getElementById('pauseText').innerText = 'RETOMAR'; bgMusic.pause(); pauseStartTime = Date.now(); 
    } else { 
        document.getElementById('pauseIcon').className = 'fa-solid fa-pause'; document.getElementById('pauseText').innerText = 'PAUSA'; lastFrameTime = performance.now(); if (!isMusicPausedManually) bgMusic.play(); 
        
        let pTime = Date.now() - pauseStartTime;
        totalPausedTime += pTime;
        if (typeof nextPassiveTime !== 'undefined' && nextPassiveTime > 0) nextPassiveTime += pTime;
        for (let key in passives) { if (passives[key] > 0) passives[key] += pTime; }
        if (typeof invulnerableEnd !== 'undefined' && invulnerableEnd > 0) invulnerableEnd += pTime;
        if (typeof ultEndTime !== 'undefined' && ultEndTime > 0) ultEndTime += pTime;
        if (tripEnd > 0) tripEnd += pTime; if (poisonEnd > 0) poisonEnd += pTime;
        if (p2_tripEnd > 0) p2_tripEnd += pTime; if (p2_poisonEnd > 0) p2_poisonEnd += pTime;
    }
}

function toggleTurbo() {
    if (over || !started || isPaused || isMobile || (gameMode !== 'normal' && gameMode !== 'infinite')) return;
    if (score < 100) { const sv = document.getElementById('scoreVal'); sv.style.color = "#ef4444"; setTimeout(() => { sv.style.color = '#fff'; }, 300); return; }
    score -= 100; scoreDisplay.innerText = score;
    if (!isSecretSkin(currentSkin)) { snakeLen = Math.max(5, snakeLen - 5); }
    isTurbo = !isTurbo;
    if (isTurbo) { document.getElementById('turboText').innerText = "NORMAL"; document.getElementById('turboIcon').style.color = "#fcd34d"; document.getElementById('turboBtn').style.borderColor = "rgba(252, 211, 77, 0.4)"; if (!isPoisoned && !trip) { curSpeed = baseSpeed * 1.8; resetVelocity(); }
    } else { document.getElementById('turboText').innerText = "TURBO"; document.getElementById('turboIcon').style.color = "#a855f7"; document.getElementById('turboBtn').style.borderColor = "rgba(168, 85, 247, 0.4)"; if (!isPoisoned && !trip) { curSpeed = baseSpeed; resetVelocity(); } }
}

function selectDevice(type) {
    const mpBtn = document.getElementById("multiplayerBtn"), arenaBtn = document.getElementById("arenaBtn");
    const grid2 = document.querySelector(".modes-grid-2");
    if (type === 'mobile') {
        isMobile = true; size = 14; baseSpeed = 2.0; curSpeed = baseSpeed;
        document.body.classList.add('is-mobile-device');
        if (mpBtn) mpBtn.style.display = "none";
        if (arenaBtn) arenaBtn.style.display = "none";
        if (grid2) grid2.style.display = "none";
        changeLeaderboardView('mobile');
    } else {
        isMobile = false; size = 26; baseSpeed = 3.5; curSpeed = baseSpeed;
        document.body.classList.remove('is-mobile-device');
        if (mpBtn) mpBtn.style.display = "flex";
        if (arenaBtn) arenaBtn.style.display = "flex";
        if (grid2) grid2.style.display = "grid";
        changeLeaderboardView('desktop');
    }
}

function handleInput(keyCode) {
    if (over) return; if (startScreen.style.display !== "none") return;
    if (keyCode === 27) { togglePause(); return; } if (keyCode === 84) { toggleTurbo(); return; } if (keyCode === 79) { tryShoot(); return; } if (keyCode === 80) { tryUlt(); return; } 
    if (isPaused) return; 
    let mappedCode = keyCode;
    if (isReversed && gameMode === 'infinite') {
        if (keyCode == 37) mappedCode = 39; else if (keyCode == 39) mappedCode = 37; else if (keyCode == 38) mappedCode = 40; else if (keyCode == 40) mappedCode = 38; else if (keyCode == 65) mappedCode = 68; else if (keyCode == 68) mappedCode = 65; else if (keyCode == 87) mappedCode = 83; else if (keyCode == 83) mappedCode = 87; 
    }
    const validKeys = [37, 38, 39, 40, 65, 68, 83, 87, 73, 74, 75, 76, 84, 79, 80]; 
    if(validKeys.includes(mappedCode)) {
        if(!started) {
            started = true; startMatch = Date.now(); totalPausedTime = 0; startMsg.style.display = "none"; document.getElementById('pauseBtn').style.display = 'flex'; 
            if (gameMode === 'normal' || gameMode === 'multiplayer') { mTimer = setInterval(() => { if(!mushroom) mushroom = spawn(); }, 20000); rTimer = setInterval(() => { if(!rotten) rotten = spawn(); }, 15000); } 
            else if (gameMode === 'infinite') { startPassiveTimeoutChain(); }
        }
        if (gameMode === 'multiplayer' || gameMode === 'arena') {
            if ((mappedCode == 37 || mappedCode == 65) && vx <= 0) { vx = -curSpeed; vy = 0; } if ((mappedCode == 38 || mappedCode == 87) && vy <= 0) { vx = 0; vy = -curSpeed; } if ((mappedCode == 39 || mappedCode == 68) && vx >= 0) { vx = curSpeed; vy = 0; } if ((mappedCode == 40 || mappedCode == 83) && vy >= 0) { vx = 0; vy = curSpeed; } 
            if (keyCode == 74 && p2_vx <= 0) { p2_vx = -p2_curSpeed; p2_vy = 0; } if (keyCode == 73 && p2_vy <= 0) { p2_vx = 0; p2_vy = -p2_curSpeed; } if (keyCode == 76 && p2_vx >= 0) { p2_vx = p2_curSpeed; p2_vy = 0; } if (keyCode == 75 && p2_vy >= 0) { p2_vx = 0; p2_vy = p2_curSpeed; } 
        } else {
            if ((mappedCode == 37 || mappedCode == 65) && vx <= 0) { vx = -curSpeed; vy = 0; } if ((mappedCode == 38 || mappedCode == 87) && vy <= 0) { vx = 0; vy = -curSpeed; } if ((mappedCode == 39 || mappedCode == 68) && vx >= 0) { vx = curSpeed; vy = 0; } if ((mappedCode == 40 || mappedCode == 83) && vy >= 0) { vx = 0; vy = curSpeed; } 
        }
    }
}
document.addEventListener("keydown", e => { if (document.activeElement === document.getElementById("playerNameInput") || document.activeElement === document.getElementById("promoInput") || document.activeElement.tagName === "INPUT") return; const validKeys = [27, 37, 38, 39, 40, 65, 68, 83, 87, 73, 74, 75, 76, 84, 79, 80]; if(validKeys.includes(e.keyCode)) e.preventDefault(); handleInput(e.keyCode); });

function iniciarJogoCompleto(mode) {
    hideUpdateMarquee();

    // ALTERAÇÃO: Agora esconde o Modal de Títulos também caso inicie a partida
    const titlesModal = document.getElementById('titlesModal');
    if (titlesModal) titlesModal.style.display = 'none';

    let savedS1 = localStorage.getItem('snakeEquippedSkin') || 'classic', savedS2 = localStorage.getItem('snakeEquippedSkinP2') || 'classic';
    pendingEquipSkin = savedS1; confirmEquip('1'); pendingEquipSkin = savedS2; confirmEquip('2');
    let skinData1 = allSkins.find(s => s.id === currentSkin), skinData2 = allSkins.find(s => s.id === p2_currentSkin);
    if ((skinData1 && skinData1.isSecret) || (skinData2 && skinData2.isSecret)) {
        if (mode === 'multiplayer' || mode === 'arena') { showCustomAlert("As skins secretas não podem ser usadas na Arena ou Multiplayer. Equipando skin Clássica.", false); if (skinData1 && skinData1.isSecret) { pendingEquipSkin = 'classic'; confirmEquip('1'); } if (skinData2 && skinData2.isSecret) { pendingEquipSkin = 'classic'; confirmEquip('2'); } }
    }
    if (isMobile && (mode === 'multiplayer' || mode === 'arena')) {
        showCustomAlert("📱 Modos Multiplayer e Arena estão disponíveis apenas no PC!", false);
        return;
    }
    gameMode = mode; let pNameInput = document.getElementById("playerNameInput");
    if(pNameInput && !authUser) { localStorage.setItem("snakePlayerName", pNameInput.value.trim() !== "" ? pNameInput.value.trim() : "Anônimo"); }
    const musicContainer = document.getElementById('gameMusicContainer'), musicBtn = document.getElementById('musicToggleBtn');
    if (musicContainer && musicBtn) { musicContainer.appendChild(musicBtn); musicBtn.style.display = "flex"; }
    document.getElementById('hudBoss').style.display = 'none'; document.getElementById('hudWave').style.display = 'none'; document.getElementById('hudP1').style.display = 'flex';
    if (mode === 'multiplayer' || mode === 'arena') {
        document.getElementById('hudP2').style.display = 'flex'; document.getElementById('labelP1').innerText = 'PONTOS (P1)';
        document.getElementById('scoreVal').style.color = snakeColor; document.getElementById('iconP1').style.color = snakeColor;
        document.getElementById('p2ScoreVal').style.color = p2_snakeColor; document.getElementById('hudP2').querySelector('.fa-gamepad').style.color = p2_snakeColor; document.getElementById('hudP2').style.borderColor = p2_snakeOutlineColor;
        document.getElementById("hudTitle").innerText = mode === 'arena' ? "Arena Multiplayer" : "Multiplayer";
    } else if (mode === 'boss') {
        document.getElementById('hudP2').style.display = 'none'; document.getElementById('hudP1').style.display = 'none';
        document.getElementById('hudBoss').style.display = 'flex'; document.getElementById('hudWave').style.display = 'flex';
        document.getElementById("hudTitle").innerText = "Modo Boss";
    } else {
        document.getElementById('hudP2').style.display = 'none'; document.getElementById('labelP1').innerText = 'PONTOS';
        document.getElementById('scoreVal').style.color = '#fff'; document.getElementById('iconP1').style.color = '#10b981';
        document.getElementById("hudTitle").innerText = mode === 'normal' ? "Cobrinha (Normal)" : "Cobrinha (Infinito)";
    }
    if (!isMobile && (mode === 'normal' || mode === 'infinite')) { document.getElementById('turboBtn').style.display = 'flex'; } else { document.getElementById('turboBtn').style.display = 'none'; }
    document.getElementById('backToMenuBtn').style.display = 'flex'; document.getElementById("hudOverlay").style.display = "flex"; document.getElementById("arenaContainer").style.display = "flex";
    resize(); startScreen.style.opacity = 0; setTimeout(() => { startScreen.style.display = "none"; }, 500);
    if (isMobile) mobileControls.style.display = "flex";
    const bossMobCtrl = document.getElementById("bossActionControls");
    if (bossMobCtrl) {
        bossMobCtrl.style.display = (isMobile && mode === 'boss') ? "flex" : "none";
    }
    setTimeout(() => {
        if (mode === 'boss') showCustomAlert(isMobile ? "🎯 Use os botões TIRO e ULT na tela!" : "🎯 O = Atirar  •  P = ULTIMATE", true);
        else if (mode === 'infinite' && !isMobile) showCustomAlert("⚡ T = TURBO (custa 100 pts)", true);
        else if ((mode === 'multiplayer' || mode === 'arena') && !isMobile) showCustomAlert("🎮 P1: Setas/WASD  •  P2: I J K L", true);
    }, 800);
    initSnake(); if (!isMusicPausedManually) { bgMusic.play().catch(e => console.log("Áudio aguardando interação do usuário")); }
}

function resize() { 
    const container = document.getElementById("arenaContainer");
    if (container && container.style.display !== "none") {
        const paddingX = isMobile ? 10 : 40, paddingY = isMobile ? 10 : 40; 
        canvas.width = Math.floor(container.clientWidth - paddingX); canvas.height = Math.floor(container.clientHeight - paddingY); 
    } else { canvas.width = window.innerWidth; canvas.height = window.innerHeight; }
    if (typeof x !== 'undefined' && x > canvas.width) x = Math.max(0, canvas.width - size); if (typeof y !== 'undefined' && y > canvas.height) y = Math.max(0, canvas.height - size);
    if (typeof p2_x !== 'undefined' && p2_x > canvas.width) p2_x = Math.max(0, canvas.width - size); if (typeof p2_y !== 'undefined' && p2_y > canvas.height) p2_y = Math.max(0, canvas.height - size);
}
window.addEventListener('resize', resize); resize();

function initSnake() {
    baseSpeed = isMobile ? 2.0 : 3.5; 
    if (currentTitle === 'indomavel') baseSpeed *= 2.0;
    else if (currentTitle === 'betatester') baseSpeed *= 1.5;

    curSpeed = baseSpeed; isTurbo = false;
    if (document.getElementById('turboText')) { document.getElementById('turboText').innerText = "TURBO"; document.getElementById('turboIcon').style.color = "#a855f7"; document.getElementById('turboBtn').style.borderColor = "rgba(168, 85, 247, 0.4)"; }

    if (gameMode === 'multiplayer' || gameMode === 'arena') {
        x = canvas.width / 3; y = canvas.height / 2; p2_x = (canvas.width / 3) * 2; p2_y = canvas.height / 2;
        p2_vx = 0; p2_vy = 0; p2_curSpeed = baseSpeed; p2_snakeLen = 5; p2_path = [];
        for (let i = 0; i < p2_snakeLen * spacing; i++) { p2_path.push({x: p2_x, y: p2_y}); }
        p2_score = 0; p2_trip = false; p2_isPoisoned = false; document.getElementById('p2ScoreVal').innerText = "0";
    } else { x = canvas.width / 2; y = canvas.height / 2; }
    vx = 0; vy = 0; snakeLen = 5; path = [];
    for (let i = 0; i < snakeLen * spacing; i++) { path.push({x: x, y: y}); } foods = [spawn()];

    if (gameMode === 'boss') {
        hp = 3; currentWave = 1; ammo = 0; waveState = 'playing'; ultCharge = 0; isUltActive = false;
        updateHpDisplay(); document.getElementById('waveVal').innerText = currentWave + '/10'; spawnWave(currentWave);
    }
}

function spawn() { 
    const margin = isMobile ? 30 : 60; let newX, newY, isOnSnake;
    do {
        isOnSnake = false; newX = Math.random() * (canvas.width - margin * 2) + margin; newY = Math.random() * (canvas.height - margin * 2) + margin;
        for (let i = 0; i < path.length; i++) { if (Math.hypot(path[i].x - newX, path[i].y - newY) < size) { isOnSnake = true; break; } }
        if (!isOnSnake && (gameMode === 'multiplayer' || gameMode === 'arena')) {
            for (let i = 0; i < p2_path.length; i++) { if (Math.hypot(p2_path[i].x - newX, p2_path[i].y - newY) < size) { isOnSnake = true; break; } }
        }
    } while (isOnSnake);
    return { x: newX, y: newY }; 
}

function gameLoop(timestamp) {
    if (over) return; requestAnimationFrame(gameLoop);
    if (!timestamp) timestamp = 0; let deltaTime = timestamp - lastFrameTime;
    if (deltaTime > fpsInterval) { lastFrameTime = timestamp - (deltaTime % fpsInterval); if (isPaused) { drawPauseScreen(); return; } updateLogic(); drawScene(); }
}

function drawPauseScreen() { drawScene(); ctx.fillStyle = "rgba(12, 17, 29, 0.6)"; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.fillStyle = "#fff"; ctx.font = "bold 40px Poppins"; ctx.textAlign = "center"; ctx.fillText("JOGO PAUSADO", canvas.width / 2, canvas.height / 2); }

function checkVictory() {
    if (gameMode === 'normal' && score >= 1000 && !over) { 
        stats.normalWins++; checkTitles(); 
        triggerVictory("Você"); 
    } else if (gameMode === 'multiplayer') { 
        if (score >= 500 && !over) { triggerVictory("Jogador 1 (Verde)"); } else if (p2_score >= 500 && !over) { triggerVictory("Jogador 2 (Azul)"); } 
    }
}

function triggerVictory(winnerName) {
    over = true; started = false; clearInterval(mTimer); clearInterval(rTimer); clearPassiveTimers(); bgMusic.pause(); sfx.victory();
    let earned = gameMode === 'boss' ? (currentWave * 200) : Math.floor(score / 5); coins += earned; syncDataToCloud(); document.getElementById('victoryCoins').innerText = earned;
    let realDuration = Date.now() - startMatch - totalPausedTime;
    
    if (gameMode === 'multiplayer' || gameMode === 'arena') {
        if (winnerName === "EMPATE") { victoryTitle.innerText = `⚖️ EMPATE! ⚖️`; victoryText.innerHTML = `As duas cobras bateram as cabeças!<br><br>Tempo: <span>${format(realDuration)}</span>`; } else { victoryTitle.innerText = `🏆 O ${winnerName.toUpperCase()} VENCEU! 🏆`; victoryText.innerHTML = `O jogo durou <span>${format(realDuration)}</span>!`; }
    } else if (gameMode === 'boss') {
        saveBossScore(realDuration); victoryTitle.innerText = `🏆 MUNDO SALVO! 🏆`; victoryText.innerHTML = `Você derrotou todos os chefões em <span>${format(realDuration)}</span>!`;
    } else { saveGlobalScore(score); victoryTitle.innerText = `🏆 VOCÊ GANHOU! 🏆`; victoryText.innerHTML = `Você fez <span id="victoryScore">${score}</span> pontos em <span>${format(realDuration)}</span>!`; }
    
    document.getElementById('pauseBtn').style.display = 'none'; document.getElementById('turboBtn').style.display = 'none'; victoryModal.style.display = "block";
}

function triggerGameOver() {
    over = true; started = false; clearInterval(mTimer); clearInterval(rTimer); clearPassiveTimers(); bgMusic.pause(); sfx.die(); saveGlobalScore(score);
    let earned = gameMode === 'boss' ? (currentWave * 50) : Math.floor(score / 10); coins += earned; syncDataToCloud(); document.getElementById('earnedCoins').innerText = earned;
    let realDuration = Date.now() - startMatch - totalPausedTime; 
    finalScore.innerText = gameMode === 'boss' ? `Wave ${currentWave}` : score; finalTime.innerText = format(realDuration); 
    document.getElementById('pauseBtn').style.display = 'none'; document.getElementById('turboBtn').style.display = 'none'; gameOverModal.style.display = "block";
}

function resetVelocity() {
    if (vx > 0) vx = curSpeed; else if (vx < 0) vx = -curSpeed;
    if (vy > 0) vy = curSpeed; else if (vy < 0) vy = -curSpeed;
}
function resetVelocityP2() {
    if (p2_vx > 0) p2_vx = p2_curSpeed; else if (p2_vx < 0) p2_vx = -p2_curSpeed;
    if (p2_vy > 0) p2_vy = p2_curSpeed; else if (p2_vy < 0) p2_vy = -p2_curSpeed;
}

function updateLogic() {
    if(!started) return;
    let now = Date.now(); 
    let realDuration = now - startMatch - totalPausedTime; 
    timeDisplay.innerText = format(realDuration);

    if (gameMode === 'boss') {
        
        if (isUltActive) {
            if (now > ultEndTime) {
                isUltActive = false;
            } else if (now - lastUltShotTime > 150) { 
                lastUltShotTime = now;
                ultAngleOffset += 0.2; 
                for (let a = 0; a < Math.PI * 2; a += Math.PI / 4) { 
                    projectiles.push({ x: x, y: y, vx: Math.cos(a + ultAngleOffset) * 10, vy: Math.sin(a + ultAngleOffset) * 10, isPlayer: true, radius: 6, color: '#a855f7' });
                }
            }
        }

        for (let i = projectiles.length - 1; i >= 0; i--) {
            let p = projectiles[i]; p.x += p.vx; p.y += p.vy;
            if (p.x < 0 || p.x > canvas.width || p.y < 0 || p.y > canvas.height) { projectiles.splice(i, 1); continue; }
            
            if (p.isPlayer) {
                for (let j = enemies.length - 1; j >= 0; j--) {
                    let e = enemies[j];
                    // ALTERAÇÃO 3: Hitbox do inimigo aumentada em 20 pixels para garantir o acerto
                    if (Math.hypot(p.x - e.x, p.y - e.y) < e.radius + p.radius + 20) {
                        e.hp--; projectiles.splice(i, 1);
                        if (e.hp <= 0) {
                            enemies.splice(j, 1);
                            if (!isUltActive) {
                                ultCharge += (e.type === 'boss' ? 30 : 10);
                                if (ultCharge > 100) ultCharge = 100;
                            }
                        }
                        break;
                    }
                }
            } else {
                if (now > invulnerableEnd && !isUltActive && Math.hypot(p.x - x, p.y - y) < size/2 + p.radius) { takeDamage(); projectiles.splice(i, 1); }
            }
        }

        for (let i = enemies.length - 1; i >= 0; i--) {
            let e = enemies[i];
            
            // ALTERAÇÃO 1: Limites (bordas) para Zumbis e Esqueletos não sairem da tela
            if (e.type === 'chaser') {
                let angle = Math.atan2(y - e.y, x - e.x); e.x += Math.cos(angle) * (isMobile?1.0:1.5); e.y += Math.sin(angle) * (isMobile?1.0:1.5);
                if (e.x < e.radius) e.x = e.radius; if (e.x > canvas.width - e.radius) e.x = canvas.width - e.radius;
                if (e.y < e.radius) e.y = e.radius; if (e.y > canvas.height - e.radius) e.y = canvas.height - e.radius;
            } else if (e.type === 'shooter') {
                e.x += Math.sin(now / 1000 + i) * 1.0;
                
                // Colisão do Esqueleto com a parede
                if (e.x < e.radius) e.x = e.radius; if (e.x > canvas.width - e.radius) e.x = canvas.width - e.radius;
                if (e.y < e.radius) e.y = e.radius; if (e.y > canvas.height - e.radius) e.y = canvas.height - e.radius;
                
                if (now - e.lastShot > 1500) {
                    e.lastShot = now; let angle = Math.atan2(y - e.y, x - e.x);
                    projectiles.push({ x: e.x, y: e.y, vx: Math.cos(angle)*4, vy: Math.sin(angle)*4, isPlayer: false, radius: 6, color: '#ef4444' });
                }
            } else if (e.type === 'boss') {
                e.x += e.vx; if (e.x < 50 || e.x > canvas.width - 50) e.vx *= -1;
                if (now - e.lastShot > 800) {
                    e.lastShot = now;
                    for (let a = 0; a < Math.PI*2; a += Math.PI/4) { projectiles.push({ x: e.x, y: e.y, vx: Math.cos(a)*4, vy: Math.sin(a)*4, isPlayer: false, radius: 8, color: '#f59e0b' }); }
                }
            }
            if (now > invulnerableEnd && !isUltActive && Math.hypot(x - e.x, y - e.y) < size/2 + e.radius) { takeDamage(); }
        }

        if (enemies.length === 0 && waveState === 'playing') { waveState = 'transition'; waveTransitionEnd = now + 3000; sfx.wave(); }
        if (waveState === 'transition' && now > waveTransitionEnd) {
            currentWave++;
            if (currentWave > 10) { 
                stats.bossWins++; checkTitles(); 
                triggerVictory("Você"); 
            } else { 
                waveState = 'playing'; document.getElementById('waveVal').innerText = currentWave + '/10'; spawnWave(currentWave); 
            }
        }

        if (!weaponItem && Math.random() < 0.006 && waveState === 'playing') { weaponItem = { x: Math.random()*(canvas.width-60)+30, y: Math.random()*(canvas.height-60)+30 }; }
        if (weaponItem && Math.hypot(x - weaponItem.x, y - weaponItem.y) < size) { weaponItem = null; ammo += 20; }

        for (let i = foods.length - 1; i >= 0; i--) { let f = foods[i]; if (Math.hypot(x - f.x, y - f.y) < size/2 + 5) { if (hp < 3) { hp++; updateHpDisplay(); sfx.heal(); showCustomAlert("❤️ +1 Vida!", true); } else { sfx.eat(); } foods.splice(i, 1); } }
        if (foods.length === 0 && Math.random() < 0.003 && waveState === 'playing') { foods.push(spawn()); }
    } 
    else if (gameMode === 'infinite') {
        if (!isPassiveActive && nextPassiveTime > 0) {
            if (now >= nextPassiveTime) { triggerRandomPassive(); }
        }

        let pDisplay = []; let pTimeLeft = 0; let currentlyActive = false;
        if (passives.chaos > now) { pDisplay.push("🎲 CAOS"); pTimeLeft = passives.chaos - now; currentlyActive = true;
        } else {
            if (passives.trap > now) { pDisplay.push("🪤 ARMADILHA"); pTimeLeft = Math.max(pTimeLeft, passives.trap - now); currentlyActive = true; }
            if (passives.fever > now) { pDisplay.push("🔥 FEBRE"); pTimeLeft = Math.max(pTimeLeft, passives.fever - now); currentlyActive = true; }
            if (passives.curse > now) { pDisplay.push("💀 MALDIÇÃO"); pTimeLeft = Math.max(pTimeLeft, passives.curse - now); currentlyActive = true; }
            if (passives.king > now) { pDisplay.push("👑 REI DAS COBRAS"); pTimeLeft = Math.max(pTimeLeft, passives.king - now); currentlyActive = true; }
            if (passives.bleed > now) { pDisplay.push("🩸 HEMORRAGIA"); pTimeLeft = Math.max(pTimeLeft, passives.bleed - now); currentlyActive = true; }
            if (passives.confusion > now) { pDisplay.push("🌀 CONFUSÃO"); pTimeLeft = Math.max(pTimeLeft, passives.confusion - now); currentlyActive = true; }
        }
        if (passives.jackpot > 0) { if (passives.chaos <= now) { pDisplay.push(`🎰 JACKPOT (${passives.jackpotMult}X)`); } currentlyActive = true; }
        
        if (currentlyActive) {
            isPassiveActive = true; passiveAlert.style.display = "flex";
            if (passives.jackpot > 0 && pDisplay.length === 1) { passiveText.innerText = `🎰 JACKPOT (${passives.jackpot} RESTANTES - ${passives.jackpotMult}X)`;
            } else { passiveText.innerText = `${pDisplay.join(" + ")}: ${(pTimeLeft/1000).toFixed(1)}s`; }
            
            if (passives.fever > now && foods.length < 10) foods.push(spawn());
            
            if (passives.curse > now) { 
                isDark = true; 
                if (Math.random() < 0.015) { score -= 2; score = Math.max(0, score); scoreDisplay.innerText = score; if (!isSecretSkin(currentSkin) && snakeLen > 5) snakeLen--; }
            } else { isDark = false; }
            
            if (passives.bleed > now) { 
                if (Math.random() < 0.015) { score -= 1; score = Math.max(0, score); scoreDisplay.innerText = score; if (!isSecretSkin(currentSkin) && snakeLen > 5 && Math.random() < 0.2) snakeLen--; } 
            }
            
            isReversed = (passives.confusion > now);
        } else {
            if (isPassiveActive) { isPassiveActive = false; passiveAlert.style.display = "none"; isDark = false; isReversed = false; while (foods.length > 1) foods.pop(); startPassiveTimeoutChain(); }
        }
    }

    if (gameMode !== 'infinite' && gameMode !== 'boss') {
        if(trip) { if(tripEnd - now <= 0) { trip = false; curSpeed = isTurbo ? baseSpeed * 1.8 : baseSpeed; resetVelocity(); } }
        if(isPoisoned) { if(poisonEnd - now <= 0) { isPoisoned = false; curSpeed = trip ? baseSpeed * 1.6 : (isTurbo ? baseSpeed * 1.8 : baseSpeed); resetVelocity(); } }
        if (gameMode === 'multiplayer') {
            if(p2_trip) { if(p2_tripEnd - now <= 0) { p2_trip = false; p2_curSpeed = baseSpeed; resetVelocityP2(); } }
            if(p2_isPoisoned) { if(p2_poisonEnd - now <= 0) { p2_isPoisoned = false; p2_curSpeed = p2_trip ? baseSpeed * 1.6 : baseSpeed; resetVelocityP2(); } }
            if (trip || p2_trip) { magicAlert.style.display = "flex"; if (trip && p2_trip) { magicText.innerText = `P1: ${(Math.max(0, tripEnd - now)/1000).toFixed(1)}s | P2: ${(Math.max(0, p2_tripEnd - now)/1000).toFixed(1)}s`; } else if (trip) { magicText.innerText = `P1 DEUS: ${(Math.max(0, tripEnd - now)/1000).toFixed(1)}s`; } else { magicText.innerText = `P2 DEUS: ${(Math.max(0, p2_tripEnd - now)/1000).toFixed(1)}s`; } } else { magicAlert.style.display = "none"; }
            if (isPoisoned || p2_isPoisoned) { poisonAlert.style.display = "flex"; canvas.classList.add("poisoned-canvas"); if (isPoisoned && p2_isPoisoned) { document.getElementById('poisonText').innerText = `P1: ${(Math.max(0, poisonEnd - now)/1000).toFixed(1)}s | P2: ${(Math.max(0, p2_poisonEnd - now)/1000).toFixed(1)}s`; } else if (isPoisoned) { document.getElementById('poisonText').innerText = `P1 VENENO: ${(Math.max(0, poisonEnd - now)/1000).toFixed(1)}s`; } else { document.getElementById('poisonText').innerText = `P2 VENENO: ${(Math.max(0, p2_poisonEnd - now)/1000).toFixed(1)}s`; } } else { poisonAlert.style.display = "none"; canvas.classList.remove("poisoned-canvas"); }
        } else if (gameMode === 'normal') {
            if (trip) { magicAlert.style.display = "flex"; magicText.innerText = `MODO DEUS: ${(Math.max(0, tripEnd - now)/1000).toFixed(1)}s`; } else { magicAlert.style.display = "none"; }
            if (isPoisoned) { poisonAlert.style.display = "flex"; document.getElementById('poisonText').innerText = `VENENO (LENTO): ${(Math.max(0, poisonEnd - now)/1000).toFixed(1)}s`; canvas.classList.add("poisoned-canvas"); } else { poisonAlert.style.display = "none"; canvas.classList.remove("poisoned-canvas"); }
        }
    }

    let p1_t = gameMode === 'arena' ? size + (snakeLen - 5) * 0.6 : size;
    let p2_t = gameMode === 'arena' ? size + (p2_snakeLen - 5) * 0.6 : size;

    if (gameMode === 'multiplayer' || gameMode === 'arena') {
        if (x + vx < p1_t/2) { x = p1_t/2; vx = 0; } else if (x + vx > canvas.width - p1_t/2) { x = canvas.width - p1_t/2; vx = 0; } else x += vx;
        if (y + vy < p1_t/2) { y = p1_t/2; vy = 0; } else if (y + vy > canvas.height - p1_t/2) { y = canvas.height - p1_t/2; vy = 0; } else y += vy;
    } else {
        x += vx; y += vy;
        let isInvincible = trip || (gameMode === 'infinite' && (passives.chaos > now || false)) || (gameMode === 'boss' && isUltActive);
        if (isInvincible) {
            let teleported = false; let dx = 0; let dy = 0;
            if(x < 0) { x = canvas.width; dx = canvas.width; teleported = true; } else if(x > canvas.width) { x = 0; dx = -canvas.width; teleported = true; }
            if(y < 0) { y = canvas.height; dy = canvas.height; teleported = true; } else if(y > canvas.height) { y = 0; dy = -canvas.height; teleported = true; }
            if(teleported) { path = path.map(p => ({ x: p.x + dx, y: p.y + dy })); }
        } else if(x < 0 || y < 0 || x > canvas.width || y > canvas.height) { triggerGameOver(); return; }
        
        if (!isInvincible && (gameMode === 'normal' || gameMode === 'infinite') && realDuration > 1000) {
            // Colisão por SEGMENTO (anti-tunelamento): evita atravessar o próprio corpo em alta velocidade
            const minDist = (p1_t / 2) * 0.75;
            for (let i = 14; i < path.length - 1; i++) {
                const ax = path[i].x, ay = path[i].y, bx = path[i+1].x, by = path[i+1].y;
                const abx = bx - ax, aby = by - ay;
                const segLen2 = abx * abx + aby * aby;
                const t = segLen2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * abx + (y - ay) * aby) / segLen2)) : 0;
                const dist = Math.hypot(x - (ax + t * abx), y - (ay + t * aby));
                if (dist < minDist) { triggerGameOver(); return; }
            }
        }
    }
    path.unshift({x, y}); if(path.length > snakeLen * spacing) path.pop();

    if (gameMode === 'multiplayer' || gameMode === 'arena') {
        if (p2_x + p2_vx < p2_t/2) { p2_x = p2_t/2; p2_vx = 0; } else if (p2_x + p2_vx > canvas.width - p2_t/2) { p2_x = canvas.width - p2_t/2; p2_vx = 0; } else p2_x += p2_vx;
        if (p2_y + p2_vy < p2_t/2) { p2_y = p2_t/2; p2_vy = 0; } else if (p2_y + p2_vy > canvas.height - p2_t/2) { p2_y = canvas.height - p2_t/2; p2_vy = 0; } else p2_y += p2_vy;
        p2_path.unshift({x: p2_x, y: p2_y}); if(p2_path.length > p2_snakeLen * spacing) p2_path.pop();
    }

    if (gameMode !== 'boss') {
        for (let i = foods.length - 1; i >= 0; i--) {
            let f = foods[i];
            if(Math.hypot(x-f.x, y-f.y) < p1_t/2 + 5) { 
                let applePoints = 10;
                if (gameMode === 'normal') applePoints = 25; else if (gameMode === 'multiplayer') applePoints = 20;
                else if (gameMode === 'infinite') {
                    applePoints = 25; let isTrapTriggered = false;
                    if (passives.trap > now) { if (Math.random() < 0.5) { applePoints = -[25, 70, 100, 200][Math.floor(Math.random()*4)]; isTrapTriggered = true; } } 
                    if (!isTrapTriggered) { if (passives.king > now) applePoints *= 2; if (passives.jackpot > 0) { applePoints *= passives.jackpotMult; passives.jackpot--; } }
                }

                if (applePoints > 0) {
                    if (currentTitle === 'reicobra') { applePoints *= 3; } 
                    else if (currentTitle === 'cacador' && gameMode !== 'arena' && gameMode !== 'multiplayer') { applePoints *= 1.5; }
                    else if (currentTitle === 'betatester') { applePoints *= 2; }
                    applePoints = Math.round(applePoints);
                }

                score += applePoints; score = Math.max(0, score); scoreDisplay.innerText = score; 
                if (applePoints > 0) { sfx.eat(); } else if (applePoints < 0) { sfx.trap(); }

                if (gameMode === 'infinite' && score > stats.highestInfinite) { stats.highestInfinite = score; checkTitles(); }

                if (!isSecretSkin(currentSkin)) {
                    if (applePoints > 0) { snakeLen += 4; } else if (applePoints < 0) { let perdaTamanho = Math.ceil(Math.abs(applePoints) / 10); snakeLen = Math.max(5, snakeLen - perdaTamanho); }
                }
                foods.splice(i, 1); if (foods.length === 0 || gameMode !== 'infinite') foods.push(spawn()); checkVictory(); 
            }
        }

        if (gameMode === 'normal' || gameMode === 'multiplayer') {
            if (mushroom && Math.hypot(x - mushroom.x, y - mushroom.y) < p1_t/2 + 5) {
                mushroom = null; trip = true; tripEnd = now + 10000; sfx.mushroom();
                if (!isPoisoned) { curSpeed = baseSpeed * 1.6; resetVelocity(); }
            }
            if (rotten && Math.hypot(x - rotten.x, y - rotten.y) < p1_t/2 + 5) {
                rotten = null; 
                let chance = Math.random();
                if (chance < 0.3) {
                    score += 100; scoreDisplay.innerText = score; sfx.lucky();
                    showCustomAlert("🍏 QUE SORTE! Você ganhou 100 pontos!", true);
                } else {
                    isPoisoned = true; poisonEnd = now + 5000; sfx.trap();
                    curSpeed = baseSpeed * 0.6; resetVelocity();
                }
            }
        }

        if(gameMode === 'multiplayer' || gameMode === 'arena') {
            for (let i = foods.length - 1; i >= 0; i--) {
                let f = foods[i];
                if(Math.hypot(p2_x-f.x, p2_y-f.y) < p2_t/2 + 5) { 
                    let p2ApplePoints = (gameMode === 'multiplayer') ? 20 : 10;
                    p2_score += p2ApplePoints; document.getElementById('p2ScoreVal').innerText = p2_score; sfx.eat(); 
                    p2_snakeLen += 4; foods.splice(i, 1); if (foods.length === 0) foods.push(spawn()); checkVictory(); 
                }
            }

            if (mushroom && Math.hypot(p2_x - mushroom.x, p2_y - mushroom.y) < p2_t/2 + 5) {
                mushroom = null; p2_trip = true; p2_tripEnd = now + 10000; sfx.mushroom();
                if (!p2_isPoisoned) { p2_curSpeed = baseSpeed * 1.6; resetVelocityP2(); }
            }
            if (rotten && Math.hypot(p2_x - rotten.x, p2_y - rotten.y) < p2_t/2 + 5) {
                rotten = null; 
                let chance = Math.random();
                if (chance < 0.3) {
                    p2_score += 100; document.getElementById('p2ScoreVal').innerText = p2_score; sfx.lucky();
                    showCustomAlert("🍏 QUE SORTE! Player 2 ganhou 100 pontos!", true);
                } else {
                    p2_isPoisoned = true; p2_poisonEnd = now + 5000; sfx.trap();
                    p2_curSpeed = baseSpeed * 0.6; resetVelocityP2();
                }
            }
        }
    }

    if (gameMode === 'arena' && path.length > 5 && p2_path.length > 5) {
        let p1_dead = false; let p2_dead = false;
        for (let i = 2; i < p2_path.length; i += 2) { if (Math.hypot(x - p2_path[i].x, y - p2_path[i].y) < (p1_t / 2 + p2_t / 2) * 0.75) { p1_dead = true; break; } }
        for (let i = 2; i < path.length; i += 2) { if (Math.hypot(p2_x - path[i].x, p2_y - path[i].y) < (p2_t / 2 + p1_t / 2) * 0.75) { p2_dead = true; break; } }
        if (p1_dead && p2_dead) { triggerVictory("EMPATE"); } 
        else if (p1_dead) { triggerVictory("Jogador 2 (Azul)"); } 
        else if (p2_dead) { 
            stats.arenaKills++; checkTitles(); 
            let pName = document.getElementById("playerNameInput").value.trim(); 
            triggerVictory(pName !== "" ? pName : "Jogador 1 (Verde)"); 
        }
    }
}

// === RENDERIZAÇÃO DA TELA (DESENHOS & SKINS) ===
function getSkinStyle(skinId, index, defaultColor, defaultOutline) {
    let fill = defaultColor, stroke = defaultOutline, shadow = null;
    
    if (skinId === 'azul') { fill = '#3b82f6'; stroke = '#1d4ed8'; }
    else if (skinId === 'rosa') { fill = '#ec4899'; stroke = '#be185d'; }
    else if (skinId === 'amarelo') { fill = '#eab308'; stroke = '#a16207'; }
    else if (skinId === 'laranja') { fill = '#f97316'; stroke = '#c2410c'; }
    else if (skinId === 'brasil') { const colors = ['#22c55e', '#eab308', '#3b82f6']; fill = colors[index % 3]; stroke = shadeColor(fill, 0.5); }
    else if (skinId === 'alemanha') { const colors = ['#000000', '#ef4444', '#eab308']; fill = colors[index % 3]; stroke = shadeColor(fill, 0.5); }
    else if (skinId === 'radioativa') { fill = '#111827'; stroke = '#39ff14'; shadow = '#39ff14'; } 
    else if (skinId === 'glitch') { const colors = ['#ef4444', '#06b6d4', '#facc15']; fill = colors[Math.floor(Math.random() * 3)]; stroke = '#ffffff'; } 
    else if (skinId === 'arcoiris') { const hue = (index * -15 + Date.now()/10) % 360; fill = `hsl(${hue}, 80%, 45%)`; stroke = `hsl(${hue}, 80%, 25%)`; shadow = null; }
    else if (skinId === 'ouro') { fill = '#facc15'; stroke = '#ca8a04'; shadow = '#fef08a'; }
    else if (skinId === 'lava') { const hue = (index * 5 + Date.now()/15) % 40; fill = `hsl(${hue}, 100%, 50%)`; stroke = '#7f1d1d'; shadow = '#ea580c'; }
    else if (skinId === 'galaxia') { fill = '#1e1b4b'; stroke = '#0f172a'; shadow = '#8b5cf6'; } 
    else if (skinId === 'preto') { fill = '#171717'; stroke = '#404040'; }
    else if (skinId === 'morango') { fill = '#ef4444'; stroke = '#991b1b'; }
    else if (skinId === 'roxa') { fill = '#9333ea'; stroke = '#4c1d95'; }
    else if (skinId === 'marrom') { fill = '#78350f'; stroke = '#451a03'; }
    else if (skinId === 'alien') { fill = '#84cc16'; stroke = '#3f6212'; shadow = '#bef264'; }
    else if (skinId === 'robo') { fill = '#94a3b8'; stroke = '#334155'; }
    else if (skinId === 'fantasma') { fill = '#f8fafc'; stroke = '#cbd5e1'; shadow = 'rgba(255,255,255,0.5)'; }
    
    return { fill, stroke, shadow };
}

function drawScene() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.font = isMobile ? "16px Arial" : "24px Arial"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    foods.forEach(f => ctx.fillText(gameMode === 'boss' ? "❤️" : "🍎", f.x, f.y));
    if (gameMode === 'normal' || gameMode === 'multiplayer') {
        if(mushroom) ctx.fillText("🍄", mushroom.x, mushroom.y);
        if(rotten) ctx.fillText("🍏", rotten.x, rotten.y);
    }

    let p1_t = gameMode === 'arena' ? size + (snakeLen - 5) * 0.6 : size;
    let p2_t = gameMode === 'arena' ? size + (p2_snakeLen - 5) * 0.6 : size;

    if(!started) { 
        if (startScreen.style.display !== "none") return;
        let headStyle = getSkinStyle(currentSkin, 0, snakeColor, snakeOutlineColor);
        ctx.fillStyle = headStyle.stroke; ctx.beginPath(); ctx.arc(x, y, (p1_t/2) + 2.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = headStyle.fill; ctx.beginPath(); ctx.arc(x, y, p1_t/2, 0, Math.PI * 2); ctx.fill();
        if (gameMode === 'multiplayer' || gameMode === 'arena') {
            let headStyle2 = getSkinStyle(p2_currentSkin, 0, p2_snakeColor, p2_snakeOutlineColor);
            ctx.fillStyle = headStyle2.stroke; ctx.beginPath(); ctx.arc(p2_x, p2_y, (p2_t/2) + 2.5, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = headStyle2.fill; ctx.beginPath(); ctx.arc(p2_x, p2_y, p2_t/2, 0, Math.PI * 2); ctx.fill();
        }
        return; 
    }

    let isInvincible = trip || (gameMode === 'infinite' && passives.chaos > Date.now()) || (gameMode === 'boss' && isUltActive); 
    if (gameMode === 'boss' && Date.now() < invulnerableEnd && !isUltActive) { if (Math.floor(Date.now() / 100) % 2 === 0) ctx.globalAlpha = 0.5; }
    
    let cobras = [ { id: currentSkin, isP1: true, len: snakeLen, p: path, rad: p1_t/2, defC: snakeColor, defO: snakeOutlineColor, vx: vx, vy: vy, trip: trip, poisoned: isPoisoned } ];
    if (gameMode === 'multiplayer' || gameMode === 'arena') { cobras.push({ id: p2_currentSkin, isP1: false, len: p2_snakeLen, p: p2_path, rad: p2_t/2, defC: p2_snakeColor, defO: p2_snakeOutlineColor, vx: p2_vx, vy: p2_vy, trip: p2_trip, poisoned: p2_isPoisoned }); }

    cobras.forEach(c => {
        if (c.p.length === 0) return;
        ctx.save();
        
        let isFantasma = c.id === 'fantasma';
        if (isFantasma) ctx.globalAlpha = 0.6; 
        
        let points = []; 
        for (let i = 0; i < c.len; i++) { 
            let idx = i * spacing; 
            if (idx >= c.p.length) idx = c.p.length - 1; 
            points.push(c.p[idx]); 
        }

        ctx.beginPath(); 
        ctx.lineWidth = (c.rad*2) + 2; 
        ctx.lineCap = "round"; 
        ctx.lineJoin = "round";
        let mainStyle = getSkinStyle(c.id, 0, c.defC, c.defO);
        ctx.strokeStyle = c.poisoned ? "#022c22" : mainStyle.stroke;
        
        if (mainStyle.shadow && !isFantasma) { ctx.shadowColor = mainStyle.shadow; ctx.shadowBlur = 15; } 
        else if (isFantasma) { ctx.shadowColor = "#ffffff"; ctx.shadowBlur = 20; }
        else { ctx.shadowBlur = 0; }

        if (c.id === 'glitch') {
            for(let i = points.length - 1; i > 0; i--) {
                let dx = (Math.random()-0.5)*8; let dy = (Math.random()-0.5)*8;
                ctx.beginPath(); ctx.moveTo(points[i].x + dx, points[i].y + dy); ctx.lineTo(points[i-1].x + dx, points[i-1].y + dy); ctx.stroke();
            }
        } else {
            ctx.moveTo(points[0].x, points[0].y); 
            for(let i=1; i<points.length; i++) ctx.lineTo(points[i].x, points[i].y); 
            ctx.stroke();
        }
        ctx.shadowBlur = 0; 

        for (let i = points.length - 1; i > 0; i--) {
            let style = getSkinStyle(c.id, i, c.defC, c.defO);
            ctx.beginPath(); 
            ctx.lineWidth = c.rad*2 - 2; 
            ctx.lineCap = "round"; 
            ctx.lineJoin = "round";
            
            if (isFantasma) { ctx.globalAlpha = Math.max(0, 0.8 - (i / points.length)); }
            
            let strokeColor = style.fill;
            if (c.poisoned) strokeColor = "#84cc16";
            else if (c.trip || (isInvincible && c.isP1)) strokeColor = `hsl(${(Date.now() / 3 + i * 10) % 360}, 100%, 50%)`;
            
            ctx.strokeStyle = strokeColor;
            
            if (c.id === 'glitch') {
                let dx = (Math.random()-0.5)*6, dy = (Math.random()-0.5)*6;
                ctx.moveTo(points[i].x + dx, points[i].y + dy); ctx.lineTo(points[i-1].x + dx, points[i-1].y + dy);
            } else {
                ctx.moveTo(points[i].x, points[i].y); ctx.lineTo(points[i-1].x, points[i-1].y);
            }
            ctx.stroke();
        }
        ctx.globalAlpha = 1.0; 

        for (let i = points.length - 1; i > 0; i--) {
            let p1 = points[i];
            let pPrev = points[i-1];
            let segAngle = Math.atan2(pPrev.y - p1.y, pPrev.x - p1.x);

            if (c.id === 'galaxia') { 
                for(let s=0; s<2; s++) { 
                    let starX = p1.x + (Math.random()*c.rad*1.8 - c.rad*0.9);
                    let starY = p1.y + (Math.random()*c.rad*1.8 - c.rad*0.9);
                    ctx.fillStyle = Math.random() > 0.8 ? "#06b6d4" : "#ffffff"; 
                    ctx.beginPath(); ctx.arc(starX, starY, Math.random()*1.5 + 0.5, 0, Math.PI*2); ctx.fill();
                }
            } else if (c.id === 'morango') { 
                ctx.fillStyle = "#facc15"; 
                let ox = Math.cos(segAngle + Math.PI/2) * c.rad * 0.5;
                let oy = Math.sin(segAngle + Math.PI/2) * c.rad * 0.5;
                if (i % 2 === 0) {
                    ctx.beginPath(); ctx.arc(p1.x + ox, p1.y + oy, c.rad*0.12, 0, Math.PI*2); ctx.fill();
                    ctx.beginPath(); ctx.arc(p1.x - ox, p1.y - oy, c.rad*0.12, 0, Math.PI*2); ctx.fill();
                } else {
                    ctx.beginPath(); ctx.arc(p1.x, p1.y, c.rad*0.12, 0, Math.PI*2); ctx.fill();
                }
            } else if (c.id === 'robo') {
                ctx.save(); ctx.translate(p1.x, p1.y); ctx.rotate(segAngle);
                ctx.fillStyle = "#64748b"; ctx.strokeStyle = "#1e293b"; ctx.lineWidth = 2;
                ctx.fillRect(-c.rad*0.5, -c.rad*0.7, c.rad*1.0, c.rad*1.4);
                ctx.strokeRect(-c.rad*0.5, -c.rad*0.7, c.rad*1.0, c.rad*1.4);
                ctx.fillStyle = "#0f172a";
                ctx.beginPath(); ctx.arc(-c.rad*0.3, -c.rad*0.5, 2, 0, Math.PI*2); ctx.fill();
                ctx.beginPath(); ctx.arc(c.rad*0.3, -c.rad*0.5, 2, 0, Math.PI*2); ctx.fill();
                ctx.beginPath(); ctx.arc(-c.rad*0.3, c.rad*0.5, 2, 0, Math.PI*2); ctx.fill();
                ctx.beginPath(); ctx.arc(c.rad*0.3, c.rad*0.5, 2, 0, Math.PI*2); ctx.fill();
                if (i % 2 === 0) { ctx.fillStyle = Math.random() > 0.1 ? "#38bdf8" : "#0284c7"; ctx.fillRect(-c.rad*0.15, -c.rad*0.15, c.rad*0.3, c.rad*0.3); }
                ctx.restore();
            }
        }

        let head = points[0]; 
        let angle = Math.atan2(c.vy, c.vx); 
        if (c.vx === 0 && c.vy === 0) angle = -Math.PI/2;
        ctx.save(); ctx.translate(head.x, head.y); ctx.rotate(angle);
        
        if (c.id === 'santa') {
            ctx.fillStyle = "#ef4444"; ctx.strokeStyle = "#000000"; ctx.lineWidth = 2; 
            ctx.beginPath(); ctx.moveTo(-c.rad*0.2, -c.rad*0.9); ctx.lineTo(-c.rad*2.0, 0); ctx.lineTo(-c.rad*0.2, c.rad*0.9); ctx.closePath(); ctx.fill(); ctx.stroke(); 
            ctx.fillStyle = "#ffffff"; 
            ctx.beginPath(); ctx.arc(-c.rad*2.0, 0, c.rad*0.35, 0, Math.PI*2); ctx.fill(); ctx.stroke(); 
            ctx.beginPath(); ctx.ellipse(-c.rad*0.2, 0, c.rad*0.35, c.rad*1.1, 0, 0, Math.PI*2); ctx.fill(); ctx.stroke();
        } else if (c.id === 'robo') {
            ctx.fillStyle = "#64748b"; ctx.strokeStyle = "#1e293b"; ctx.lineWidth = 2;
            ctx.fillRect(-c.rad*0.6, -c.rad*0.8, c.rad*1.4, c.rad*1.6);
            ctx.strokeRect(-c.rad*0.6, -c.rad*0.8, c.rad*1.4, c.rad*1.6);
        } else if (c.id === 'morango') {
            ctx.fillStyle = "#22c55e";
            ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-c.rad*1.5, -c.rad); ctx.lineTo(-c.rad*0.5, 0); ctx.lineTo(-c.rad*1.5, c.rad); ctx.closePath(); ctx.fill();
        } 
        ctx.restore();

        let eyeOffsetAngle = 0.55, eyeDist = c.rad * 0.5, eyeRadius = c.rad * 0.28, pupilRadius = eyeRadius * 0.5;
        let scleraColor = "#ffffff", pupilColor = "#000000", drawEyes = true;

        if (c.id === 'alien') { eyeRadius *= 1.15; scleraColor = "#000000"; pupilRadius = 0; eyeOffsetAngle = 0.6; }
        else if (c.id === 'fantasma') { scleraColor = "#000000"; pupilRadius = 0; } 
        else if (c.id === 'preto') { scleraColor = "#ffffff"; pupilColor = "#ffffff"; }
        else if (c.id === 'robo') { scleraColor = "#000000"; pupilRadius = 0; eyeRadius *= 0.8; } 
        else if (c.id === 'glitch') { scleraColor = "#06b6d4"; pupilColor = "#ef4444"; }

        if (drawEyes) {
            let eyes = [eyeOffsetAngle, -eyeOffsetAngle];
            eyes.forEach(offset => {
                let ex = head.x + Math.cos(angle + offset) * eyeDist; let ey = head.y + Math.sin(angle + offset) * eyeDist;
                ctx.beginPath(); ctx.fillStyle = c.poisoned ? "#022c22" : mainStyle.stroke; ctx.arc(ex, ey, eyeRadius + 1, 0, Math.PI * 2); ctx.fill();
                ctx.beginPath(); ctx.fillStyle = scleraColor; ctx.arc(ex, ey, eyeRadius, 0, Math.PI * 2); ctx.fill();
                if (pupilRadius > 0) {
                    ctx.beginPath(); ctx.fillStyle = pupilColor; 
                    let px = ex + Math.cos(angle) * (eyeRadius * 0.3); let py = ey + Math.sin(angle) * (eyeRadius * 0.3); 
                    ctx.arc(px, py, pupilRadius, 0, Math.PI * 2);
                    ctx.fill();
                }
            });
        }
        ctx.restore();
    });
    ctx.globalAlpha = 1.0;

    if (gameMode === 'infinite' && isDark) {
        let gradient = ctx.createRadialGradient(x, y, size * 1.5, x, y, size * 6);
        gradient.addColorStop(0, "rgba(0, 0, 0, 0)");
        gradient.addColorStop(1, "rgba(0, 0, 0, 0.98)");
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    if (gameMode === 'infinite' && typeof nextPassiveTime !== 'undefined' && nextPassiveTime > 0 && !isPassiveActive && !isPaused) {
        let timeToNext = nextPassiveTime - Date.now();
        if (timeToNext <= 5000 && timeToNext > 0) {
            ctx.save();
            ctx.fillStyle = "#facc15";
            ctx.font = "bold 28px Poppins, Arial";
            ctx.textAlign = "center";
            ctx.shadowColor = "#ca8a04";
            ctx.shadowBlur = 10;
            ctx.fillText(`Passiva em: ${Math.ceil(timeToNext / 1000)}...`, canvas.width / 2, 100);
            ctx.restore();
        }
    }

    if (gameMode === 'boss') {
        ctx.fillStyle = "#f97316"; 
        ctx.font = "bold 20px Poppins, Arial"; 
        ctx.textAlign = "left"; 
        ctx.fillText(`🔫 Balas: ${ammo}`, 20, 30);
        
        const ultBarWidth = 240;
        const ultBarHeight = 22;
        const ultBarX = canvas.width / 2 - ultBarWidth / 2;
        const ultBarY = canvas.height - 45;
        
        ctx.save();
        ctx.fillStyle = "rgba(15, 23, 42, 0.7)";
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(ultBarX, ultBarY, ultBarWidth, ultBarHeight, 5); else ctx.rect(ultBarX, ultBarY, ultBarWidth, ultBarHeight);
        ctx.fill();
        ctx.strokeStyle = "#334155";
        ctx.lineWidth = 2;
        ctx.stroke();
        
        if (ultCharge > 0) {
            let fillWidth = (ultCharge / 100) * ultBarWidth;
            let grad = ctx.createLinearGradient(ultBarX, 0, ultBarX + ultBarWidth, 0);
            const mobUltBtn = document.getElementById("mobUltBtn");
        if (mobUltBtn) {
            mobUltBtn.classList.toggle("ult-ready", ultCharge >= 100);
        }
        if (ultCharge >= 100) {
                grad.addColorStop(0, "#c084fc");
                grad.addColorStop(1, "#7e22ce");
                ctx.shadowColor = "#a855f7";
                ctx.shadowBlur = 15;
            } else {
                grad.addColorStop(0, "#38bdf8");
                grad.addColorStop(1, "#1d4ed8");
                ctx.shadowColor = "#3b82f6";
                ctx.shadowBlur = 8;
            }
            ctx.fillStyle = grad;
            ctx.beginPath();
            if (ctx.roundRect) ctx.roundRect(ultBarX, ultBarY, fillWidth, ultBarHeight, 5); else ctx.rect(ultBarX, ultBarY, fillWidth, ultBarHeight);
            ctx.fill();
            ctx.shadowBlur = 0; 
        }

        ctx.fillStyle = "rgba(255, 255, 255, 0.15)";
        for(let i=1; i<4; i++) {
            ctx.fillRect(ultBarX + (ultBarWidth/4)*i, ultBarY, 2, ultBarHeight);
        }
        
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 14px Poppins, Arial";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        
        if (ultCharge >= 100) {
            ctx.shadowColor = "#c084fc";
            ctx.shadowBlur = 10;
            ctx.globalAlpha = 0.7 + Math.sin(Date.now() / 150) * 0.3; 
            ctx.fillText("🔥 PRESSIONE 'P' PARA ULTIMATE 🔥", canvas.width / 2, ultBarY - 15);
            ctx.globalAlpha = 1.0;
            ctx.shadowBlur = 0;
            ctx.fillText("100%", canvas.width / 2, ultBarY + ultBarHeight/2 + 1);
        } else {
            ctx.fillText(`ULT: ${Math.floor(ultCharge)}%`, canvas.width / 2, ultBarY + ultBarHeight/2 + 1);
        }
        ctx.restore();

        if (weaponItem) { ctx.font = "24px Arial"; ctx.fillText("🔫", weaponItem.x, weaponItem.y); }
        
        projectiles.forEach(p => {
            ctx.beginPath(); ctx.arc(p.x, p.y, p.radius, 0, Math.PI*2);
            ctx.fillStyle = p.color; ctx.fill(); ctx.shadowBlur = 10; ctx.shadowColor = p.color; ctx.stroke(); ctx.shadowBlur = 0;
        });
        
        enemies.forEach(e => {
            ctx.font = `${e.radius * 2}px Arial`;
            if (e.type === 'chaser') ctx.fillText("🧟", e.x, e.y);
            else if (e.type === 'shooter') ctx.fillText("💀", e.x, e.y);
            else if (e.type === 'boss') {
                ctx.fillText("👹", e.x, e.y);
                ctx.fillStyle = "red"; ctx.fillRect(e.x - 30, e.y - e.radius - 15, 60 * (e.hp/e.maxHp), 5);
                ctx.strokeStyle = "white"; ctx.strokeRect(e.x - 30, e.y - e.radius - 15, 60, 5);
            }
        });
        
        if (waveState === 'transition') {
            ctx.fillStyle = "#fff"; ctx.font = "bold 40px Poppins"; ctx.textAlign = "center";
            ctx.fillText(currentWave === 4 || currentWave === 9 ? "PREPARE-SE PARA O CHEFÃO..." : `WAVE ${currentWave} CONCLUÍDA`, canvas.width/2, canvas.height/2);
        }
    }
}

// === INTERAÇÕES DO MENU ===
function restartGame(goToMenu = false) {
    gameOverModal.style.display = "none"; victoryModal.style.display = "none";
    over = false; started = false; isPaused = false;
    score = 0; scoreDisplay.innerText = "0"; p2_score = 0; document.getElementById('p2ScoreVal').innerText = "0";
    hp = 3; currentWave = 1; ammo = 0; enemies = []; projectiles = []; weaponItem = null;
    timeDisplay.innerText = "00:00"; startMatch = null; totalPausedTime = 0; pauseStartTime = 0;
    
    ultCharge = 0; isUltActive = false;
    
    initSnake(); mushroom = null; rotten = null;
    clearInterval(mTimer); clearInterval(rTimer); clearPassiveTimers(); mTimer = null; rTimer = null;
    for (let key in passives) passives[key] = 0;
    isPassiveActive = false; isReversed = false; isDark = false; passiveAlert.style.display = "none";
    trip = false; tripEnd = 0; magicAlert.style.display = "none";
    isPoisoned = false; poisonEnd = 0; poisonAlert.style.display = "none"; canvas.classList.remove("poisoned-canvas");
    p2_trip = false; p2_tripEnd = 0; p2_isPoisoned = false; p2_poisonEnd = 0;
    
    bgMusic.pause(); bgMusic.currentTime = 0;
    
    document.getElementById('pauseIcon').className = 'fa-solid fa-pause'; document.getElementById('pauseText').innerText = 'PAUSA';
    document.getElementById('pauseBtn').style.display = 'none'; document.getElementById('turboBtn').style.display = 'none';

    if (goToMenu) {
        hideUpdateMarquee();

        const group = document.querySelector('.info-pills-row'); 
        if (group && musicToggleBtn.parentNode !== group) { group.appendChild(musicToggleBtn); }
        
        const bossMobCtrl = document.getElementById("bossActionControls");
        if (bossMobCtrl) bossMobCtrl.style.display = "none";
        document.getElementById("hudOverlay").style.display = "none"; document.getElementById("arenaContainer").style.display = "none";
        startScreen.style.display = "flex"; startScreen.style.opacity = 1; startMsg.style.display = "block"; mobileControls.style.display = "none"; loadLeaderboard(); 
    } else { iniciarJogoCompleto(gameMode); }
    requestAnimationFrame(gameLoop);
}

document.getElementById("patchNotesBtn").onclick = () => { hideUpdateMarquee();  document.getElementById("patchNotesModal").style.display = "flex"; };
document.getElementById("patchNotesModal").onclick = function(e) { if (e.target === this) this.style.display = "none"; };
document.getElementById("inventoryBtn").onclick = () => { if (!authUser) return showCustomAlert("Crie uma conta para acessar as Skins!", false); document.getElementById("inventoryModal").style.display = "flex"; renderInventory(); };
document.getElementById("closeInventoryBtn").onclick = () => { document.getElementById("inventoryModal").style.display = "none"; };
document.getElementById("storeBtn").onclick = () => { hideUpdateMarquee();  if (!authUser) return showCustomAlert("Crie uma conta para acessar a Loja!", false); document.getElementById("storeModal").style.display = "flex"; updateCoinsDisplay(); initGachaPreview(); };
document.getElementById("closeStoreBtn").onclick = () => { document.getElementById("storeModal").style.display = "none"; };

document.getElementById("aboutModal").onclick = function(e) { if (e.target === this) this.style.display = "none"; };
document.getElementById("privacyModal").onclick = function(e) { if (e.target === this) this.style.display = "none"; };


let marqueeAutoHideTimer = null;
function hideUpdateMarquee() {
    const um = document.querySelector('.update-marquee');
    if (!um) return;
    um.classList.add('marquee-hidden');
    clearTimeout(marqueeAutoHideTimer);
    setTimeout(() => {
        if (um.classList.contains('marquee-hidden')) {
            um.style.display = 'none';
        }
    }, 450);
}
function scheduleUpdateMarqueeLimit(ms = 12000) {
    const um = document.querySelector('.update-marquee');
    if (!um) return;
    clearTimeout(marqueeAutoHideTimer);
    marqueeAutoHideTimer = setTimeout(() => {
        hideUpdateMarquee();
    }, ms);
}

scheduleUpdateMarqueeLimit(12000);
requestAnimationFrame(gameLoop);