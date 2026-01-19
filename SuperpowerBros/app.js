// app.js


// Games will be loaded from games.json
// const GAMES = []; // Removed hardcoded list


const GRADIENTS = [
    "linear-gradient(135deg, #ff9a9e 0%, #fecfef 99%, #fecfef 100%)",
    "linear-gradient(120deg, #a1c4fd 0%, #c2e9fb 100%)",
    "linear-gradient(120deg, #84fab0 0%, #8fd3f4 100%)",
    "linear-gradient(120deg, #f093fb 0%, #f5576c 100%)",
    "linear-gradient(to top, #cfd9df 0%, #e2ebf0 100%)",
    "linear-gradient(135deg, #667eea 0%, #764ba2 100%)"
];

/* --- AUDIO SYSTEM --- */
class AudioSynth {
    constructor() {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.3; // Volume
        this.master.connect(this.ctx.destination);
    }

    playTone(freq, type, duration) {
        if (this.ctx.state === 'suspended') this.ctx.resume();
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
        gain.gain.setValueAtTime(0.3, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + duration);
        osc.connect(gain);
        gain.connect(this.master);
        osc.start();
        osc.stop(this.ctx.currentTime + duration);
    }

    playHover() {
        this.playTone(400, 'square', 0.1);
        setTimeout(() => this.playTone(600, 'square', 0.1), 50);
    }

    playSelect() {
        this.playTone(800, 'square', 0.1);
        setTimeout(() => this.playTone(1200, 'square', 0.2), 100);
    }

    playStart() {
        this.playTone(200, 'sawtooth', 0.3);
        setTimeout(() => this.playTone(400, 'sawtooth', 0.3), 100);
        setTimeout(() => this.playTone(600, 'sawtooth', 0.5), 200);
    }
}
const sfx = new AudioSynth();

// Background Music
const bgAudio = new Audio('mainMusic/8-bit-retro-game-music-233964.mp3');
bgAudio.loop = true;
bgAudio.volume = 0.5;
let musicStarted = false;

function tryStartMusic() {
    if (musicStarted) return;
    bgAudio.play().then(() => {
        musicStarted = true;
        console.log("Music started");
    }).catch(e => {
        console.log("Music blocked, waiting for interaction");
    });
}

/* --- APP LOGIC --- */
/* --- APP LOGIC --- */
const app = document.getElementById('app');
const searchContainer = document.getElementById('search-container');
const searchInput = document.getElementById('search-input');
const gameCountParams = document.getElementById('game-count');

let GAMES = [];
let filteredGames = [];
let selectedIndex = 0;
let isSearchActive = false;
let idleTimer;

// Initialize
function init() {
    // Fetch Game Data
    fetch('games.json')
        .then(response => response.json())
        .then(data => {
            GAMES = data;
            filteredGames = [...GAMES];
            render();
            updateGameCount();
            focusTile(0);
        })
        .catch(error => console.error('Error loading games:', error));

    document.addEventListener('keydown', (e) => {
        tryStartMusic();
        handleKeyDown(e);
    });
    document.addEventListener('click', tryStartMusic);
    document.addEventListener('mousemove', tryStartMusic);

    searchInput.addEventListener('input', handleSearch);

    // Idle / Screensaver reset on interaction
    ['mousemove', 'keydown', 'click'].forEach(evt =>
        document.addEventListener(evt, resetIdleTimer)
    );
    resetIdleTimer();
}

// Render Grid
function render() {
    app.innerHTML = '';

    filteredGames.forEach((game, index) => {
        const tile = document.createElement('button');
        tile.className = 'game-tile';
        tile.setAttribute('aria-label', `Play ${game.title}`);
        tile.dataset.index = index;
        tile.dataset.id = game.id;

        // Cover
        const coverDiv = document.createElement('div');
        coverDiv.className = 'tile-cover';
        if (game.cover && game.cover.startsWith('http')) {
            coverDiv.style.backgroundImage = `url('${game.cover}')`;
        } else {
            const gradIndex = (game.title.length + parseInt(game.year)) % GRADIENTS.length;
            coverDiv.style.background = GRADIENTS[gradIndex];
        }

        // Info
        const info = document.createElement('div');
        info.className = 'tile-info';
        info.innerHTML = `
            <div class="tile-title">${game.title}</div>
            <div class="tile-year">${game.year}</div>
        `;

        tile.appendChild(coverDiv);
        tile.appendChild(info);

        // --- 3D TILT LOGIC ---
        tile.addEventListener('mousemove', (e) => {
            // Update selection but don't force focus style visually via class
            selectedIndex = index;
            document.querySelectorAll('.game-tile').forEach(t => t.classList.remove('focused'));

            // Tilt Logic
            const rect = tile.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;

            const centerX = rect.width / 2;
            const centerY = rect.height / 2;

            const rotateX = ((y - centerY) / centerY) * -15;
            const rotateY = ((x - centerX) / centerX) * 15;

            tile.style.transform = `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) scale(1.05)`;
        });

        tile.addEventListener('mouseleave', () => {
            // Smooth return
            tile.style.transition = 'transform 0.5s cubic-bezier(0.2, 0.8, 0.2, 1)';
            tile.style.transform = 'perspective(1000px) rotateX(0) rotateY(0) scale(1)';
        });

        tile.addEventListener('mouseenter', () => {
            // Instant response for tilt tracking (remove transition)
            tile.style.transition = 'none';
            sfx.playHover();
        });

        tile.addEventListener('click', () => {
            sfx.playSelect();
            launchGame(game.id);
        });

        app.appendChild(tile);
    });
}

function updateGameCount() {
    gameCountParams.textContent = `+ ${filteredGames.length}`;
}

// Keyboard Navigation
function handleKeyDown(e) {
    resetIdleTimer();

    if (isSearchActive) {
        if (e.key === 'Escape') toggleSearch(false);
        else if (e.key === 'Enter' && filteredGames.length > 0) {
            sfx.playSelect();
            launchGame(filteredGames[0].id);
        }
        return;
    }

    const cols = getColumnCount();
    const total = filteredGames.length;
    let moved = false;

    switch (e.key) {
        case 'ArrowRight': case 'd': selectedIndex = (selectedIndex + 1) % total; moved = true; break;
        case 'ArrowLeft': case 'a': selectedIndex = (selectedIndex - 1 + total) % total; moved = true; break;
        case 'ArrowDown': case 's': if (selectedIndex + cols < total) selectedIndex += cols; moved = true; break;
        case 'ArrowUp': case 'w': if (selectedIndex - cols >= 0) selectedIndex -= cols; moved = true; break;
        case 'Enter': case ' ':
            sfx.playSelect();
            launchGame(filteredGames[selectedIndex].id);
            break;
        case '/': e.preventDefault(); toggleSearch(true); return;
    }

    if (moved) {
        sfx.playHover();
        focusTile(selectedIndex);
    }
}

function focusTile(index) {
    if (filteredGames.length === 0) return;
    if (index < 0) index = 0;
    if (index >= filteredGames.length) index = filteredGames.length - 1;

    selectedIndex = index;

    const tiles = document.querySelectorAll('.game-tile');
    tiles.forEach(t => {
        t.classList.remove('focused');
        t.style.transform = 'perspective(1000px) rotateX(0) rotateY(0) scale(1)';
    });

    if (tiles[selectedIndex]) {
        tiles[selectedIndex].classList.add('focused');
        tiles[selectedIndex].scrollIntoView({ behavior: 'smooth', block: 'center' });
        tiles[selectedIndex].style.transform = 'perspective(1000px) scale(1.05) translateY(-10px)';
    }
}

function getColumnCount() {
    const width = window.innerWidth;
    if (width >= 1300) return 4;
    if (width >= 1000) return 3;
    if (width >= 600) return 2;
    return 1;
}

function launchGame(id) {
    sfx.playStart();
    document.body.classList.add('launching');
    setTimeout(() => {
        window.location.href = `games/${id}/index.html`;
        setTimeout(() => document.body.classList.remove('launching'), 2000);
    }, 1000);
}

function toggleSearch(show) {
    isSearchActive = show;
    if (show) {
        searchContainer.style.display = 'block';
        searchInput.focus();
    } else {
        searchContainer.style.display = 'none';
        searchInput.value = '';
        handleSearch({ target: { value: '' } });
        searchInput.blur();
        app.focus();
    }
}

function handleSearch(e) {
    const query = e.target.value.toLowerCase();
    filteredGames = !query ? [...GAMES] : GAMES.filter(g => g.title.toLowerCase().includes(query));
    render();
    updateGameCount();
    selectedIndex = 0;
    focusTile(0);
}

function resetIdleTimer() {
    document.body.classList.remove('screensaver');
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
        document.body.classList.add('screensaver');
    }, 30000);
}

init();
window.addEventListener('resize', () => { });
