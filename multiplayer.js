// === FIREBASE IMPORTS ===
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-app.js";
import { getDatabase, ref, set, get, update, onValue, onDisconnect, remove } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-database.js";

// === FIREBASE CONFIG (PLACEHOLDER - Replace with your own keys) ===
const firebaseConfig = {
    apiKey: "AIzaSyBRVYIMTjkrUbm4h92lgc3ATMr44W3Od28",
    authDomain: "khub-multiplayer.firebaseapp.com",
    databaseURL: "https://khub-multiplayer-default-rtdb.firebaseio.com",
    projectId: "khub-multiplayer",
    storageBucket: "khub-multiplayer.firebasestorage.app",
    messagingSenderId: "902192680645",
    appId: "1:902192680645:web:37f5870810fdaa4e6caaac",
    measurementId: "G-XWFE0QTK07"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

// === GLOBAL VARIABLES ===
let currentTurn = 1;
let currentBrandIndex = 0;
let superstars = [];
let selectedRoster = '';
let selectedRosterName = '';
let brandsConfig = [
    { id: 'brand-0', name: 'Red Show', color: '#e10600' },
    { id: 'brand-1', name: 'Blue Show', color: '#006bb6' }
];

// Firebase room management
let currentRoomCode = null;
let userId = null;
let isHost = false;


// === NOTIFICATION HELPERS ===
function showToast(message, type = 'info') {
    const container = document.getElementById('site-notifications');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = 'toast' + (type !== 'info' ? ' toast-' + type : '');
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => { toast.remove(); }, 3500);
}

function showConfirm(options, onConfirm, onCancel) {
    const modal = document.getElementById('site-modal');
    if (!modal) { if (onConfirm) onConfirm(); return; }
    const titleEl = modal.querySelector('.modal-title');
    const messageEl = modal.querySelector('.modal-message');
    const inputEl = document.getElementById('modal-input');
    const okBtn = modal.querySelector('.btn-modal-ok');
    const cancelBtn = modal.querySelector('.btn-modal-cancel');
    if (inputEl) inputEl.style.display = 'none';
    if (titleEl) titleEl.textContent = options.title || 'Confirm';
    if (messageEl) messageEl.textContent = options.message || '';
    if (okBtn) okBtn.textContent = options.okLabel || 'OK';
    if (cancelBtn) cancelBtn.style.display = '';
    const hide = () => { modal.hidden = true; };
    if (okBtn) okBtn.onclick = () => { hide(); if (onConfirm) onConfirm(); };
    if (cancelBtn) cancelBtn.onclick = () => { hide(); if (onCancel) onCancel(); };
    const backdrop = modal.querySelector('.modal-backdrop');
    if (backdrop) backdrop.onclick = () => { hide(); if (onCancel) onCancel(); };
    modal.hidden = false;
}

// === UTILITY FUNCTIONS ===
function getUserId() {
    let id = localStorage.getItem('multiplayerUserId');
    if (!id) {
        id = 'user_' + Math.random().toString(36).substr(2, 9) + Date.now().toString(36);
        localStorage.setItem('multiplayerUserId', id);
    }
    return id;
}

userId = getUserId();

function switchState(stateId) {
    const allStates = document.querySelectorAll('.screen-state');
    allStates.forEach(state => state.classList.remove('active'));
    
    const targetState = document.getElementById(stateId);
    if (targetState) {
        targetState.classList.add('active');
    }
}

// roster step above "Host a draft": your recent rosters + Browse rosters. A roster must be picked before hosting.
let rosterChoices = [];
// tag teams are drafted together as one pick, like a superstar: Men / Women / Teams are the three kinds of pick
let roomTeams = [];
let poolView = 'all';
function asList(x) { return Array.isArray(x) ? x : Object.values(x || {}); }
function teamsOfRoster() { return (window.TagTeams && selectedRoster) ? window.TagTeams.list(selectedRoster) : []; }
function updateTeamInfo() {
    const info = document.getElementById('mp-team-info');
    const btn = document.getElementById('btn-teams');
    const n = teamsOfRoster().length;
    if (info) info.textContent = n ? n + ' tag team' + (n === 1 ? '' : 's') + ' in this roster. Teams are drafted together, like one superstar.' : 'No tag teams yet. Teams are drafted together, like one superstar.';
    if (btn) btn.disabled = !selectedRoster;
}
function openTeamsManager() {
    const TT = window.TagTeams;
    if (!TT || !selectedRoster) { showToast('Pick a roster first.', 'warning'); return; }
    const body = document.createElement('div');
    body.className = 'mp-tm';
    function draw() {
        const list = TT.list(selectedRoster);
        body.innerHTML = (list.length ? list.map(t => '<div class="mp-tm-row" data-id="' + HC.esc(t.id) + '">' + TT.facesHTML(t) + '<span class="mp-tm-nm">' + HC.esc(TT.displayName(t)) + '</span>' +
            '<button type="button" class="btn btn-steel btn-sm" data-a="edit">Edit</button><button type="button" class="btn btn-steel btn-sm" data-a="del">Delete</button></div>').join('')
            : '<p class="muted">No tag teams yet. A team is 2 or more superstars drafted together in one pick.</p>') +
            '<button type="button" class="btn btn-primary btn-sm" data-a="new">+ New team or faction</button>';
    }
    draw();
    body.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-a]'); if (!b) return;
        const row = b.closest('.mp-tm-row'), id = row && row.dataset.id;
        const done = () => { draw(); updateTeamInfo(); };
        if (b.dataset.a === 'new') TT.openBuilder({ rosterId: selectedRoster, pool: superstars, onSave: done });
        else if (b.dataset.a === 'edit') TT.openBuilder({ rosterId: selectedRoster, pool: superstars, team: TT.find(selectedRoster, id), onSave: done });
        else if (b.dataset.a === 'del') {
            const t = TT.find(selectedRoster, id);
            if (t) HC.confirm({ title: 'Delete tag team?', message: 'Delete "' + TT.displayName(t) + '"? The superstars are not affected.', okLabel: 'Delete', kind: 'danger' }).then(ok => { if (ok) { TT.remove(selectedRoster, id); done(); } });
        }
    });
    HC.openModal({ title: 'Teams and factions', body: body, actions: [{ label: 'Done', kind: 'primary' }] });
}

function renderRosterPicker() {
    const grid = document.getElementById('mp-roster-grid');
    const input = document.getElementById('mp-roster-select');
    const title = document.getElementById('mp-roster-title');
    const info = document.getElementById('mp-roster-info');
    const hostBtn = document.getElementById('btn-host');
    if (!grid || !input) return;
    const byId = {};
    rosterChoices.forEach(r => { byId[r.id] = r; });
    const recent = HC.recentRosters().filter(id => byId[id]);
    let ids = recent.slice(0, 5);
    if (input.value && byId[input.value] && !ids.includes(input.value)) ids = [input.value].concat(ids.slice(0, 4));
    title.textContent = recent.length ? 'Recent rosters' : 'Browse rosters';
    grid.innerHTML = ids.map(id => {
        const r = byId[id];
        return '<button type="button" class="game-tile' + (id === input.value ? ' on' : '') + '" data-id="' + HC.esc(id) + '" role="radio" aria-checked="' + (id === input.value) + '"><span>' + HC.esc(r.name) + '</span></button>';
    }).join('') + '<a class="browse-tile" href="rosters?for=multiplayer"><span>+ Browse rosters</span></a>';
    if (hostBtn) hostBtn.disabled = !input.value;
    if (!input.value) info.textContent = rosterChoices.length ? 'Pick a roster to host.' : 'No roster yet.';
}

async function pickRoster(id) {
    const input = document.getElementById('mp-roster-select');
    const info = document.getElementById('mp-roster-info');
    input.value = id;
    renderRosterPicker();
    info.textContent = 'Loading roster…';
    await loadRosterData(id);
    if (input.value !== id) return; // picked something else meanwhile
    const men = superstars.filter(s => s.sex === 'man').length;
    info.textContent = superstars.length + ' superstars · ' + men + ' men · ' + (superstars.length - men) + ' women';
}

function initRosterPicker() {
    const grid = document.getElementById('mp-roster-grid');
    if (grid) {
        grid.addEventListener('click', (e) => {
            const tile = e.target.closest('.game-tile');
            if (tile) pickRoster(tile.dataset.id);
        });
    }
    return HC.loadMyRosterList().then(list => {
        rosterChoices = list || [];
        const input = document.getElementById('mp-roster-select');
        input.value = '';
        renderRosterPicker();
        const first = HC.recentRosters().find(id => rosterChoices.some(r => r.id === id)) || (rosterChoices[0] && rosterChoices[0].id);
        if (first) return pickRoster(first);
    }).catch(() => {
        console.error('Could not load roster list.');
        const info = document.getElementById('mp-roster-info');
        if (info) info.textContent = 'Could not load rosters.';
    });
}

async function loadRosterData(rosterId) {
    try {
        const data = await HC.loadRoster(rosterId);
        superstars = data.roster.slice();
        superstars.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
        selectedRoster = rosterId;
        selectedRosterName = data.name || '';
        renderSuperstarList();
        updateTeamInfo();

    } catch (e) {
        console.error(e);
        showToast("Error loading roster data. Check console.", "error");
    }
}

function renderBrandsBuilder() {
    const container = document.getElementById('mp-brands-builder');
    if (!container) return;
    
    container.innerHTML = '';
    
    brandsConfig.forEach((brand, index) => {
        const brandItem = document.createElement('div');
        brandItem.className = 'mp-brand-item';
        brandItem.innerHTML = `
            <input type="text" class="mp-brand-name-input" value="${brand.name}" 
                   data-brand-id="${brand.id}" placeholder="Brand Name">
            <input type="color" class="mp-brand-color-input" value="${brand.color}" 
                   data-brand-id="${brand.id}" title="Brand Color">
            ${brandsConfig.length > 2 ? `<button class="mp-brand-remove" data-brand-id="${brand.id}">×</button>` : ''}
        `;
        container.appendChild(brandItem);
    });

    container.querySelectorAll('.mp-brand-name-input').forEach(input => {
        input.addEventListener('change', (e) => {
            const brandId = e.target.dataset.brandId;
            const brand = brandsConfig.find(b => b.id === brandId);
            if (brand) brand.name = e.target.value.trim() || brand.name;
        });
    });

    container.querySelectorAll('.mp-brand-color-input').forEach(input => {
        input.addEventListener('change', (e) => {
            const brandId = e.target.dataset.brandId;
            const brand = brandsConfig.find(b => b.id === brandId);
            if (brand) brand.color = e.target.value;
        });
    });

    container.querySelectorAll('.mp-brand-remove').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const brandId = e.target.dataset.brandId;
            brandsConfig = brandsConfig.filter(b => b.id !== brandId);
            renderBrandsBuilder();
        });
    });
}

function addBrand() {
    const newId = `brand-${brandsConfig.length}`;
    brandsConfig.push({
        id: newId,
        name: `Brand ${brandsConfig.length + 1}`,
        color: '#' + Math.floor(Math.random()*16777215).toString(16)
    });
    renderBrandsBuilder();
}

function renderDraftBrands() {
    const container = document.getElementById('mp-brands-area');
    if (!container) return;
    
    container.innerHTML = '';
    
    brandsConfig.forEach(brand => {
        const col = document.createElement('div');
        col.className = 'brand-col';
        col.id = brand.id;
        col.style.borderTopColor = brand.color;
        col.style.setProperty('--brand-color', brand.color);
        col.style.boxShadow = `0 -5px 15px ${brand.color}33`;
        
        col.innerHTML = `
            <div class="brand-header">
                <input type="text" value="${brand.name}" class="brand-title" readonly>
            </div>
            <div class="draft-picks-banner" style="background: ${brand.color};">DRAFT PICKS</div>
            <ul id="${brand.id}-list" class="draft-list"></ul>
        `;
        
        container.appendChild(col);
    });
}

function renderSuperstarList() {
    const container = document.getElementById("superstar-list");
    const countSpan = document.getElementById("roster-count");
    const searchInput = document.getElementById("search-input");
    
    if (!container) return;
    
    container.innerHTML = "";

    const tierLabels = { "high": "Main Event", "mid": "Mid Card", "low": "Jobber" };
    const searchTerm = searchInput ? searchInput.value.toLowerCase().trim() : "";

    if (poolView === 'teams') { renderTeamCards(container, countSpan, searchTerm); return; }
    let filtered = superstars.slice();

    if (poolView === 'man' || poolView === 'woman') filtered = filtered.filter(s => s.sex === poolView);
    if (searchTerm) {
        filtered = filtered.filter(s => s.name.toLowerCase().includes(searchTerm));
    }

    filtered.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));

    if (countSpan) countSpan.textContent = filtered.length;

    filtered.forEach((s, index) => {
        // ... (rest of the card creation logic)
        const card = document.createElement("div");
        card.className = "roster-card";
        // removed animation delay for smoother search feeling, or keep it
        // card.style.animationDelay = `${Math.min(index * 0.02, 0.4)}s`; 

        let borderCol = "#555";
        if (s.tier === 'mid') borderCol = "#3498db";
        if (s.tier === 'high') borderCol = "#f1c40f";
        card.style.borderLeft = `4px solid ${borderCol}`;

        card.onclick = () => handleCardClick(card, s);

        const sexDisplay = s.sex ? (s.sex.charAt(0).toUpperCase() + s.sex.slice(1)) : '';
        const tierDisplay = tierLabels[s.tier] || s.tier || '';

        card.innerHTML = `
            <img src="${s.img}" loading="lazy" alt="${s.name}" onerror="this.style.display='none'">
            <div class="card-info">
                <div class="card-name">${s.name}</div>
                <div class="card-meta">${sexDisplay}${sexDisplay && tierDisplay ? ' • ' : ''}<span style="color:${borderCol}">${tierDisplay}</span></div>
            </div>
        `;
        container.appendChild(card);
    });
}

// the teams that can still be drafted: every member is still in the pool
function availableTeams() {
    const names = new Set(superstars.map(s => s.name));
    return roomTeams.map(t => ({ id: t.id, name: t.name, members: asList(t.members) })).filter(t => t.members.length >= 2 && t.members.every(m => names.has(m.name)));
}
function renderTeamCards(container, countSpan, searchTerm) {
    const list = availableTeams().filter(t => !searchTerm || t.name.toLowerCase().includes(searchTerm) || t.members.some(m => m.name.toLowerCase().includes(searchTerm)))
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
    if (countSpan) countSpan.textContent = list.length;
    if (!list.length) {
        container.innerHTML = '<div class="mp-none">' + (roomTeams.length ? 'No tag team is left.' : 'This room has no tag teams.') + '</div>';
        return;
    }
    list.forEach(t => {
        const card = document.createElement('div');
        card.className = 'roster-card team-card';
        card.onclick = () => handleTeamClick(card, t);
        card.innerHTML = '<span class="team-faces">' + t.members.slice(0, 4).map(m => '<img src="' + HC.esc(m.img || HC.FALLBACK_IMG) + '" alt="" loading="lazy" onerror="this.style.display=\'none\'">').join('') + '</span>' +
            '<div class="card-info"><div class="card-name">' + HC.esc(t.name) + '</div><div class="card-meta">' + (t.members.length > 2 ? 'Faction' : 'Tag team') + ' \u2022 ' + t.members.map(m => HC.esc(m.name)).join(' \u00b7 ') + '</div></div>';
        container.appendChild(card);
    });
}
async function handleTeamClick(card, team) {
    if (card.classList.contains('drafted') || !currentRoomCode) return;
    const roomRef = ref(db, `rooms/${currentRoomCode}`);
    const snapshot = await get(roomRef);
    const roomData = snapshot.val();
    if (!roomData || roomData.currentTurn !== userId) return;
    const available = asList(roomData.availableRoster);
    const names = team.members.map(m => m.name);
    if (!names.every(n => available.some(s => s.name === n))) { showToast('A member of that team is no longer available.', 'warning'); return; }
    const myPlayerData = roomData.players[userId];
    if (!myPlayerData) return;
    card.classList.add('drafted');
    const brandId = myPlayerData.brandId || userId;
    const brandConfig = brandsConfig.find(b => b.id === brandId);
    const brandName = brandConfig ? brandConfig.name : myPlayerData.brandName;
    const brandColor = brandConfig ? brandConfig.color : myPlayerData.brandColor;
    playDraftAnimation(team.name, brandName, brandColor, team.members[0].img);
    team.members.forEach(m => addToDraftedList(m.name, m.img, brandId));
    const updatedDrafted = [...asList(myPlayerData.draftedSuperstars), ...team.members.map(m => ({ name: m.name, img: m.img || '' }))];
    const updatedAvailable = available.filter(s => !names.includes(s.name));
    const playerIds = Object.keys(roomData.players);
    const nextTurn = playerIds[(playerIds.indexOf(userId) + 1) % playerIds.length];
    await update(roomRef, {
        [`players/${userId}/draftedSuperstars`]: updatedDrafted,
        availableRoster: updatedAvailable,
        currentTurn: nextTurn
    });
}

function renderSuperstarListFromFirebase(rosterData) {
    // Sync local superstars with firebase data for search to work if we use global superstars
    superstars = rosterData; 
    renderSuperstarList();
}

// ...

function playDraftAnimation(superstarName, brandName, brandColor, imgSrc) {
    const box = document.getElementById('animation-area');
    if (!box) return;
    
    // Structure matching style.css .tv-graphic-container
    box.innerHTML = `
        <div class="tv-graphic-container">
            <div class="tv-graphic-text">
                <span class="tv-drafted-to">DRAFTED TO</span>
                <h2 class="tv-brand-name" style="color: ${brandColor}">${brandName}</h2>
                <h3 class="tv-superstar-name">${superstarName}</h3>
            </div>
            <div class="tv-graphic-image">
                <img src="${imgSrc || HC.FALLBACK_IMG}" alt="${superstarName}" onerror="this.style.display='none'">
            </div>
        </div>
    `;
    
    // Ensure box is visible
    box.style.display = 'block';
    box.classList.add('show');
    
    // Hide after 2.5 seconds
    setTimeout(() => {
        box.style.display = 'none';
        box.classList.remove('show');
        box.innerHTML = ''; // Clear it out to keep DOM clean
    }, 2500);
}

function addToDraftedList(superstarName, imgSrc, brandId) {
    const list = document.getElementById(`${brandId}-list`);
    if (!list) return;
    
    const li = document.createElement('li');
    li.className = 'animate-in';
    
    const thumb = document.createElement('img');
    thumb.className = 'list-thumb';
    thumb.src = imgSrc || HC.FALLBACK_IMG;
    thumb.alt = superstarName;
    thumb.onerror = function() { this.style.display = 'none'; };
    
    const nameSpan = document.createElement('span');
    nameSpan.textContent = superstarName;
    
    li.appendChild(thumb);
    li.appendChild(nameSpan);
    list.appendChild(li);
    
    const brand = brandsConfig.find(b => b.id === brandId);
    if (brand) {
        if (!brand.picks) brand.picks = [];
        brand.picks.push({ name: superstarName, img: imgSrc });
    }
    
    updateRosterCount();
}

function updateRosterCount() {
    const rosterCount = document.getElementById('roster-count');
    if (!rosterCount) return;
    const remainingCards = document.querySelectorAll('.roster-card:not(.drafted)').length;
    rosterCount.textContent = remainingCards;
}

function simulateTurnChange() {
    const cardsGrid = document.getElementById('superstar-list');
    cardsGrid.classList.add('disabled-turn');
    
    setTimeout(() => {
        currentTurn++;
        currentBrandIndex = (currentBrandIndex + 1) % brandsConfig.length;
        updateTurnBanner();
        cardsGrid.classList.remove('disabled-turn');
    }, 2500);
}

async function handleCardClick(card, superstar) {
    if (card.classList.contains('drafted')) {
        return;
    }
    
    if (!currentRoomCode) {
        return;
    }
    
    const roomRef = ref(db, `rooms/${currentRoomCode}`);
    const snapshot = await get(roomRef);
    const roomData = snapshot.val();
    
    if (!roomData || roomData.currentTurn !== userId) {
        return;
    }
    
    card.classList.add('drafted');
    
    const myPlayerData = roomData.players[userId];
    if (!myPlayerData) return;
    
    const brandId = myPlayerData.brandId || userId;
    const brandConfig = brandsConfig.find(b => b.id === brandId);
    const brandName = brandConfig ? brandConfig.name : myPlayerData.brandName;
    const brandColor = brandConfig ? brandConfig.color : myPlayerData.brandColor;
    
    playDraftAnimation(superstar.name, brandName, brandColor, superstar.img);
    addToDraftedList(superstar.name, superstar.img, brandId);
    
    const updatedDraftedSuperstars = [...(myPlayerData.draftedSuperstars || []), { name: superstar.name, img: superstar.img }];
    const updatedAvailableRoster = (roomData.availableRoster || []).filter(s => s.name !== superstar.name);
    
    const playerIds = Object.keys(roomData.players);
    const currentIndex = playerIds.indexOf(userId);
    const nextIndex = (currentIndex + 1) % playerIds.length;
    const nextTurn = playerIds[nextIndex];
    
    await update(roomRef, {
        [`players/${userId}/draftedSuperstars`]: updatedDraftedSuperstars,
        availableRoster: updatedAvailableRoster,
        currentTurn: nextTurn
    });
}

function hostRoom() {
    isHost = true;
    if (!document.getElementById('mp-roster-select').value) { showToast('Pick a roster first.', 'warning'); return; }
    switchState('state-brand-setup');
}

function joinRoom(code) {
    if (!code || code.length !== 5) {
        showToast('Please enter a valid 5-character code.', 'warning');
        return;
    }
    currentRoomCode = code.toUpperCase();
    isHost = false;

    // Verify room exists before letting them setup brand
    const roomRef = ref(db, `rooms/${currentRoomCode}`);
    get(roomRef).then((snapshot) => {
        if (snapshot.exists()) {
            switchState('state-brand-setup');
        } else {
            showToast('Room not found. Please check the code.', 'error');
            currentRoomCode = null;
        }
    }).catch(err => {
        console.error(err);
        showToast('Error connecting to room.', 'error');
        currentRoomCode = null;
    });
}

async function createRoomInFirebase(brandName, brandColor) {
    const code = Math.random().toString(36).substring(2, 7).toUpperCase();
    currentRoomCode = code;
    
    // Get selected roster
    const rosterSelect = document.getElementById('mp-roster-select');
    const selectedRosterVal = rosterSelect ? rosterSelect.value : '';
    
    const roomRef = ref(db, `rooms/${code}`);
    
    const playerData = {
        id: userId,
        brandName: brandName,
        brandColor: brandColor,
        isHost: true,
        draftedSuperstars: []
    };

    const initialData = {
        code: code,
        status: 'lobby',
        created: Date.now(),
        hostId: userId,
        selectedRoster: selectedRosterVal,
        players: {
            [userId]: playerData
        },
        currentTurn: userId,
        availableRoster: []
    };
    
    await set(roomRef, initialData);
    HC.touchRecent(selectedRosterVal);
    onDisconnect(roomRef).remove();
    listenToRoom(code);
    
    const roomCodeEl = document.getElementById('room-code');
    if (roomCodeEl) roomCodeEl.textContent = code;
    
    switchState('state-lobby');
}

// A finished room is deleted a few minutes later, so nothing is left behind in the database.
// Every player starts the same timer when they see the results; removing a room twice does nothing.
const RESULTS_MINUTES = 5;
let closeTimer = null;
function scheduleRoomClose(code) {
    if (closeTimer) return;
    showToast('Save your results. This room closes in ' + RESULTS_MINUTES + ' minutes.', 'info');
    closeTimer = setTimeout(() => {
        remove(ref(db, `rooms/${code}`)).catch(err => console.error(err));
    }, RESULTS_MINUTES * 60 * 1000);
}

function listenToRoom(code) {
    const roomRef = ref(db, `rooms/${code}`);
    
    onValue(roomRef, (snapshot) => {
        const data = snapshot.val();
        if (!data) {
            if (closeTimer) { clearTimeout(closeTimer); closeTimer = null; }
            currentRoomCode = null;
            isHost = false;
            showToast('The Host has left or the room was closed.', 'warning');
            switchState('state-start');
            return;
        }

        // Handle Players Update
        if (data.players) {
            updateLobbyPlayers(data.players);
        }
        
        // Handle Status Change
        const currentStateId = document.querySelector('.screen-state.active')?.id;
        
        if (data.status === 'drafting') {
            if (currentStateId !== 'state-draft') {
                switchState('state-draft');
                if (data.brandsConfig) {
                    brandsConfig = data.brandsConfig;
                    renderDraftBrands();
                }
            }
            
            roomTeams = asList(data.teams);
            // ALWAYS update available roster if provided
            if (data.availableRoster) {
                renderSuperstarListFromFirebase(data.availableRoster);
                updateRosterCount();
            }
            
            // ALWAYS sync picks (clearing lists first to avoid duplicates)
            if (data.players && brandsConfig) {
                brandsConfig.forEach(b => {
                    const list = document.getElementById(`${b.id}-list`);
                    if (list) list.innerHTML = '';
                });
                
                Object.values(data.players).forEach(p => {
                    if (p.draftedSuperstars) {
                        p.draftedSuperstars.forEach(s => {
                            addToDraftedList(s.name, s.img, p.brandId || p.id, true);
                        });
                    }
                });
            }
            
        } else if (data.status === 'finished' && currentStateId !== 'state-end') {
            if (data.selectedRoster) selectedRoster = data.selectedRoster;
            switchState('state-end');
            if (data.players) renderEndScreen(data.players);
            scheduleRoomClose(code);
        }
        
        // Handle Turn Change
        if (data.currentTurn) {
            const isMyTurn = data.currentTurn === userId;
            const turnBanner = document.getElementById('turn-banner');
            if (turnBanner) {
                if (isMyTurn) {
                    turnBanner.textContent = "Your pick";
                    turnBanner.classList.add('mine');
                } else {
                    const currentPlayer = data.players ? data.players[data.currentTurn] : null;
                    const name = currentPlayer ? currentPlayer.brandName : 'Opponent';
                    turnBanner.textContent = `${name}'s pick`;
                    turnBanner.classList.remove('mine');
                }
            }
            
            const grid = document.getElementById('superstar-list');
            if (grid) {
                if (isMyTurn) grid.classList.remove('disabled-turn');
                else grid.classList.add('disabled-turn');
            }
        }
    });
}

function updateLobbyPlayers(players) {
    const list = document.getElementById('player-list');
    if (!list) return;
    list.innerHTML = '';
    
    Object.values(players).forEach(p => {
        const li = document.createElement('li');
        li.className = 'mp-player-item';
        if (p.isHost) li.classList.add('mp-host');
        li.textContent = `${p.brandName}${p.isHost ? ' (Host)' : ''}`;
        li.style.borderLeft = `4px solid ${p.brandColor}`;
        list.appendChild(li);
    });
}

function updateTurnBanner() {
    const banner = document.getElementById('turn-banner');
    if (banner) banner.textContent = "Waiting for game to start...";
}

// === EXPORT FUNCTIONS ===

function getDraftResultsHTML(players) {
    const gameId = selectedRoster || 'roster';
    
    const gameTitle = (selectedRosterName ? selectedRosterName.toUpperCase() + ' ' : '') + 'DRAFT RESULTS';
    
    const watermarkLogoUrl = "images/px/logo.png";
    
    let htmlContent = `
        <div class="export-header">
            <div class="logo-wrapper">
                <div class="export-watermark-inline">
                    <span>Generated on </span>
                    <img src="${watermarkLogoUrl}" class="watermark-logo-img" crossorigin="anonymous">
                    <span>.com</span>
                </div>
            </div>
            <h1 class="export-title">${gameTitle}</h1>
        </div>
        <div class="export-grid">
    `;
    
    Object.values(players).forEach(player => {
        htmlContent += `
            <div class="export-brand-col" style="border-top-color: ${player.brandColor}">
                <h2 class="export-brand-title" style="color: ${player.brandColor}">${player.brandName}</h2>
                <div class="export-list">
        `;
        
        if (player.draftedSuperstars) {
            player.draftedSuperstars.forEach(s => {
                htmlContent += `
                    <div class="export-item">
                        <img src="${s.img}" crossorigin="anonymous" onerror="this.style.display='none'">
                        <span>${s.name}</span>
                    </div>
                `;
            });
        }
        
        htmlContent += `</div></div>`;
    });
    
    htmlContent += `</div>`;
    return htmlContent;
}

function downloadDraftImage() {
    if (typeof html2canvas === 'undefined') {
        showToast('Image library not loaded!', 'error');
        return;
    }
    if (!currentRoomPlayers) return;
    
    const gameId = selectedRoster || 'roster';
    
    const exportBoard = document.createElement('div');
    exportBoard.style.cssText = 'position:absolute;left:-9999px;top:-9999px;width:1400px;background:#0a0a14;padding:50px;box-sizing:border-box;';
    exportBoard.innerHTML = getDraftResultsHTML(currentRoomPlayers);
    document.body.appendChild(exportBoard);
    
    setTimeout(() => {
        const fontsReady = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
        const imagesReady = Promise.all(Array.from(exportBoard.querySelectorAll('img')).map(im => im.complete ? null : new Promise(r => { im.onload = im.onerror = r; })));
        fontsReady.then(() => imagesReady).then(() => HC.crispImages(exportBoard, 2)).then(() => html2canvas(exportBoard, {
            useCORS: true,
            allowTaint: true,
            backgroundColor: '#0a0a14',
            scale: 2
        })).then(canvas => {
            const link = document.createElement('a');
            link.download = `${gameId}_multiplayer_draft.png`;
            link.href = canvas.toDataURL('image/png');
            link.click();
            document.body.removeChild(exportBoard);
        }).catch(err => {
            console.error(err);
            showToast('Error generating image.', 'error');
            document.body.removeChild(exportBoard);
        });
    }, 600);
}

function exportToExcel() {
    if (typeof XLSX === 'undefined') {
        showToast("XLSX library not loaded!", "error");
        return;
    }
    if (!currentRoomPlayers) return;
    
    const wb = XLSX.utils.book_new();
    
    Object.values(currentRoomPlayers).forEach(player => {
        const data = [];
        if (player.draftedSuperstars) {
            player.draftedSuperstars.forEach(s => data.push([s.name]));
        }
        
        if (data.length > 0) {
            const ws = XLSX.utils.aoa_to_sheet([["Superstar Name"], ...data]);
            XLSX.utils.book_append_sheet(wb, ws, player.brandName);
        }
    });
    
    XLSX.writeFile(wb, 'Multiplayer_Draft_Results.xlsx');
}

let currentRoomPlayers = {};

function renderEndScreen(players) {
    currentRoomPlayers = players;
    
    const container = document.getElementById('mp-final-rosters');
    if (!container) return;
    container.innerHTML = '';
    
    // Export buttons
    const actionsDiv = document.createElement('div');
    actionsDiv.className = 'draft-preview-actions';
    actionsDiv.style.cssText = 'display:flex; gap:14px; justify-content:center; margin-top:40px; margin-bottom:24px;';
    
    const btnImg = document.createElement('button');
    btnImg.className = 'export-action-btn eab-download';
    btnImg.textContent = 'DOWNLOAD IMAGE';
    btnImg.onclick = downloadDraftImage;
    
    const btnXls = document.createElement('button');
    btnXls.className = 'export-action-btn eab-excel';
    btnXls.textContent = 'EXPORT EXCEL';
    btnXls.onclick = exportToExcel;
    
    actionsDiv.appendChild(btnImg);
    actionsDiv.appendChild(btnXls);
    container.appendChild(actionsDiv);
    
    // Styled photo preview (same look as singleplayer export)
    const previewDiv = document.createElement('div');
    previewDiv.className = 'draft-preview-content';
    previewDiv.id = 'mp-draft-preview';
    previewDiv.innerHTML = getDraftResultsHTML(players);
    container.appendChild(previewDiv);
}

async function joinRoomInFirebase(brandName, brandColor) {
    if (!currentRoomCode) return;
    
    const roomRef = ref(db, `rooms/${currentRoomCode}`);
    const snapshot = await get(roomRef);
    if (!snapshot.exists()) {
        showToast('Room no longer exists.', 'error');
        currentRoomCode = null;
        switchState('state-start');
        return;
    }
    
    const roomData = snapshot.val();
    const currentPlayerCount = roomData.players ? Object.keys(roomData.players).length : 0;
    if (currentPlayerCount >= 4) {
        showToast('This room is full (maximum 4 players).', 'error');
        currentRoomCode = null;
        switchState('state-start');
        return;
    }

    const playerData = {
        id: userId,
        brandName: brandName,
        brandColor: brandColor,
        isHost: false,
        draftedSuperstars: []
    };
    
    await update(ref(db, `rooms/${currentRoomCode}/players/${userId}`), playerData);
    onDisconnect(ref(db, `rooms/${currentRoomCode}/players/${userId}`)).remove();
    listenToRoom(currentRoomCode);
    switchState('state-lobby');
    
    const roomCodeEl = document.getElementById('room-code');
    if (roomCodeEl) roomCodeEl.textContent = currentRoomCode;
}

function leaveRoom() {
    if (currentRoomCode) {
        if (isHost) {
            remove(ref(db, `rooms/${currentRoomCode}`)).catch(err => console.error(err));
        } else {
            remove(ref(db, `rooms/${currentRoomCode}/players/${userId}`)).catch(err => console.error(err));
        }
    }
    window.location.reload();
}

document.addEventListener('DOMContentLoaded', async () => {
    
    const btnHost = document.getElementById('btn-host');
    if (btnHost) {
        btnHost.addEventListener('click', () => {
            hostRoom();
        });
    }
    
    const btnJoin = document.getElementById('btn-join');
    if (btnJoin) {
        btnJoin.addEventListener('click', () => {
            const code = document.getElementById('join-code-input').value.trim();
            joinRoom(code);
        });
    }
    
    // Brand setup screen - Enter Lobby button
    const btnEnterLobby = document.getElementById('btn-enter-lobby');
    if (btnEnterLobby) {
        btnEnterLobby.addEventListener('click', async () => {
            const brandName = document.getElementById('setup-brand-name').value.trim();
            const brandColor = document.getElementById('setup-brand-color').value;
            
            if (!brandName) {
                showToast('Please enter a brand name.', 'warning');
                return;
            }
            
            if (isHost && !document.getElementById('mp-roster-select').value) {
                showToast('Add a roster first on the Rosters page.', 'warning');
                return;
            }
            
            if (isHost) {
                await createRoomInFirebase(brandName, brandColor);
            } else {
                await joinRoomInFirebase(brandName, brandColor);
            }
        });
    }
    
    // Update color preview text when color picker changes
    const colorPicker = document.getElementById('setup-brand-color');
    const colorPreview = document.getElementById('color-preview-text');
    if (colorPicker && colorPreview) {
        colorPicker.addEventListener('input', (e) => {
            colorPreview.textContent = e.target.value;
        });
    }
    
    const btnAddBrand = document.getElementById('btn-add-brand');
    if (btnAddBrand) {
        btnAddBrand.addEventListener('click', addBrand);
    }
    
    const btnStartDraft = document.getElementById('btn-start-draft');
    if (btnStartDraft) {
        btnStartDraft.addEventListener('click', async () => {
            if (!isHost) {
                showToast('Only the host can start the draft.', 'warning');
                return;
            }
            
            if (!currentRoomCode) {
                showToast('Not connected to a room.', 'error');
                return;
            }
            
            // Get current room data
            const roomRef = ref(db, `rooms/${currentRoomCode}`);
            const snapshot = await get(roomRef);
            const roomData = snapshot.val();
            
            const playerCount = roomData.players ? Object.keys(roomData.players).length : 0;
            if (playerCount < 2) {
                showToast('At least 2 players are required to start the draft.', 'warning');
                return;
            }

            // Use selected roster from lobby creation
            const selectedRosterValue = roomData.selectedRoster || '';
            if (!selectedRosterValue) { showToast('Pick a roster first.', 'warning'); return; }
            await loadRosterData(selectedRosterValue);
            
            // Construct brandsConfig from players (each player is a brand)
            const newBrandsConfig = [];
            const updatedPlayers = { ...roomData.players };
            
            Object.entries(updatedPlayers).forEach(([pid, pData]) => {
                newBrandsConfig.push({
                    id: pid, // Use playerId as brandId
                    name: pData.brandName,
                    color: pData.brandColor,
                    picks: []
                });
                
                // Ensure brandId is set on player
                updatedPlayers[pid].brandId = pid;
                // Initialize drafted superstars array if needed
                if (!updatedPlayers[pid].draftedSuperstars) {
                    updatedPlayers[pid].draftedSuperstars = [];
                }
            });
            
            // Update room with drafting status, roster, brands, and player assignments
            await update(roomRef, {
                status: 'drafting',
                selectedRoster: selectedRosterValue,
                brandsConfig: newBrandsConfig,
                availableRoster: superstars,
                teams: teamsOfRoster().map(t => ({ id: t.id, name: window.TagTeams.displayName(t), members: t.members.map(m => ({ name: m.name, img: m.img || '', sex: m.sex || 'man', tier: m.tier || 'mid' })) }))
                    .filter(t => t.members.every(m => superstars.some(s => s.name === m.name))),
                currentTurn: userId,
                players: updatedPlayers
            });
            
            // No local state switch here, listenToRoom handles it
        });
    }
    
    const btnLeaveRoom = document.getElementById('btn-leave-room');
    if (btnLeaveRoom) {
        btnLeaveRoom.addEventListener('click', () => {
            showConfirm(
                { title: 'Leave Room', message: 'Are you sure you want to leave the room?', okLabel: 'Leave' },
                leaveRoom
            );
        });
    }
    
    const btnSimulateEnd = document.getElementById('btn-simulate-end');
    if (btnSimulateEnd) {
        btnSimulateEnd.addEventListener('click', async () => {
            if (!isHost) return;
            const roomRef = ref(db, `rooms/${currentRoomCode}`);
            await update(roomRef, { status: 'finished' });
        });
    }
    
    const btnBackLobby = document.getElementById('btn-back-lobby');
    if (btnBackLobby) {
        btnBackLobby.addEventListener('click', () => {
            // Simple reload to reset state
            window.location.reload();
        });
    }
    
    const searchInput = document.getElementById('search-input');
    if (searchInput) {
        searchInput.addEventListener('input', () => {
            renderSuperstarList();
        });
    }
    
    initRosterPicker();
    updateTurnBanner();
    updateRosterCount();
});


// Men / Women / Teams, and the tag team manager
document.addEventListener('click', (e) => {
    const vb = e.target.closest('#mp-view button');
    if (vb) {
        poolView = vb.dataset.v;
        document.querySelectorAll('#mp-view button').forEach(b => b.classList.toggle('on', b === vb));
        renderSuperstarList();
        updateRosterCount();
        return;
    }
    if (e.target.closest('#btn-teams')) openTeamsManager();
});
