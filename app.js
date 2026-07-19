// ============================================================
// SipSync — app.js
// ============================================================

// ── Supabase init ─────────────────────────────────────────────
const { createClient } = supabase;
const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ── App state ─────────────────────────────────────────────────
let currentUser  = null; // e.g. "John S"
let events       = [];   // array of event objects with .votes[]
let activeEventId = null; // id of event currently shown in detail modal

// ── DOM refs ──────────────────────────────────────────────────
const loginScreen   = document.getElementById('login-screen');
const appScreen     = document.getElementById('app-screen');
const loginForm     = document.getElementById('login-form');
const firstNameEl   = document.getElementById('first-name');
const lastInitialEl = document.getElementById('last-initial');
const userDisplay   = document.getElementById('user-display');

const eventListEl   = document.getElementById('event-list');
const emptyStateEl  = document.getElementById('empty-state');

const addEventBtn   = document.getElementById('add-event-btn');
const addModal      = document.getElementById('add-modal');
const cancelAddBtn  = document.getElementById('cancel-add-btn');
const saveAddBtn    = document.getElementById('save-add-btn');
const newDateEl     = document.getElementById('new-date');
const newTimeEl     = document.getElementById('new-time');

const detailModal   = document.getElementById('detail-modal');
const detailContent = document.getElementById('detail-content');

const toastEl       = document.getElementById('toast');

// ── Utilities ─────────────────────────────────────────────────

/**
 * Parse a "YYYY-MM-DD" date string into a local Date object,
 * avoiding timezone-shift issues from `new Date("YYYY-MM-DD")`.
 */
function parseLocalDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/**
 * Return display-friendly strings for an event date.
 * e.g. { weekday: "Friday", display: "Feb 21, 2026" }
 */
function formatDate(dateStr) {
  const date     = parseLocalDate(dateStr);
  const weekdays = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const months   = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return {
    weekday: weekdays[date.getDay()],
    display: `${months[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`
  };
}

/**
 * Format a "HH:MM" or "HH:MM:SS" time string to "H:MM AM/PM".
 */
function formatTime(timeStr) {
  const [h, m] = timeStr.split(':').map(Number);
  const ampm   = h >= 12 ? 'PM' : 'AM';
  const hour   = h % 12 || 12;
  return `${hour}:${String(m).padStart(2, '0')} ${ampm}`;
}

/** Escape text to prevent injection via innerHTML. */
function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Show a brief toast message. */
let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2400);
}

// ── Auth / Session ─────────────────────────────────────────────

function initSession() {
  const saved = sessionStorage.getItem('sipsync_user');
  if (saved) {
    currentUser = saved;
    showApp();
  }
}

loginForm.addEventListener('submit', (e) => {
  e.preventDefault();

  const first = firstNameEl.value.trim();
  const last  = lastInitialEl.value.trim().toUpperCase();

  if (!first) {
    firstNameEl.focus();
    return;
  }
  if (!last || !/^[A-Z]$/.test(last)) {
    lastInitialEl.focus();
    return;
  }

  currentUser = `${first} ${last}`;
  sessionStorage.setItem('sipsync_user', currentUser);
  showApp();
});

// Move focus from first name field → last initial on Enter
firstNameEl.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); lastInitialEl.focus(); }
});

function showApp() {
  loginScreen.classList.add('hidden');
  appScreen.classList.remove('hidden');
  userDisplay.textContent = currentUser;
  loadEvents();
}

// ── Data Loading ───────────────────────────────────────────────

async function loadEvents() {
  eventListEl.innerHTML = '<p class="loading-text">Loading…</p>';
  emptyStateEl.classList.add('hidden');

  const [{ data: evRows, error: evErr }, { data: vRows }] = await Promise.all([
    db.from('events').select('*').order('date', { ascending: true }).order('time', { ascending: true }),
    db.from('votes').select('*')
  ]);

  if (evErr) {
    eventListEl.innerHTML = '<p class="error-text">Could not load events. Check your connection.</p>';
    console.error('loadEvents error:', evErr);
    return;
  }

  const votes = vRows || [];

  events = (evRows || []).map(ev => ({
    ...ev,
    votes: votes.filter(v => v.event_id === ev.id)
  }));

  renderEventList();

  // If the detail modal is open, re-render it with fresh data
  if (activeEventId && !detailModal.classList.contains('hidden')) {
    renderDetail();
  }
}

// ── Event List ─────────────────────────────────────────────────

function renderEventList() {
  eventListEl.innerHTML = '';

  if (events.length === 0) {
    emptyStateEl.classList.remove('hidden');
    return;
  }

  emptyStateEl.classList.add('hidden');

  for (const ev of events) {
    const yesCount = ev.votes.filter(v => v.vote === true).length;
    const noCount  = ev.votes.filter(v => v.vote === false).length;
    const myVote   = ev.votes.find(v => v.user_name === currentUser);

    const { weekday, display } = formatDate(ev.date);
    const timeStr = formatTime(ev.time);

    let cardClass = 'event-card';
    if (myVote != null) cardClass += myVote.vote ? ' voted-yes' : ' voted-no';

    const yesActive = myVote?.vote === true  ? ' active' : '';
    const noActive  = myVote?.vote === false ? ' active' : '';

    const card = document.createElement('div');
    card.className = cardClass;
    card.innerHTML = `
      <div class="event-info">
        <div class="event-weekday">${esc(weekday)}</div>
        <div class="event-date-text">${esc(display)}</div>
        <div class="event-time-text">${esc(timeStr)}</div>
      </div>
      <div class="vote-pill" role="group" aria-label="${esc(weekday)} ${esc(display)} at ${esc(timeStr)}">
        <button type="button" class="pill-seg pill-view" aria-label="View details">View</button>
        <button type="button" class="pill-seg pill-yes${yesActive}" aria-label="Vote yes" aria-pressed="${myVote?.vote === true}">👍 ${yesCount}</button>
        <button type="button" class="pill-seg pill-no${noActive}" aria-label="Vote no" aria-pressed="${myVote?.vote === false}">👎 ${noCount}</button>
      </div>
    `;

    card.querySelector('.pill-view').addEventListener('click', () => openDetail(ev.id));
    card.querySelector('.pill-yes').addEventListener('click', () => castVote(ev.id, true));
    card.querySelector('.pill-no').addEventListener('click', () => castVote(ev.id, false));
    eventListEl.appendChild(card);
  }
}

// ── Add Event Modal ────────────────────────────────────────────

addEventBtn.addEventListener('click', () => {
  // Default the date picker to today
  const now  = new Date();
  const yyyy = now.getFullYear();
  const mm   = String(now.getMonth() + 1).padStart(2, '0');
  const dd   = String(now.getDate()).padStart(2, '0');
  newDateEl.value = `${yyyy}-${mm}-${dd}`;
  newTimeEl.value = '17:00';

  addModal.classList.remove('hidden');
  // Focus the date input on next tick (sheet animation)
  setTimeout(() => newDateEl.focus(), 50);
});

cancelAddBtn.addEventListener('click', closeAddModal);

// Tap the backdrop to dismiss
addModal.addEventListener('click', (e) => {
  if (e.target === addModal) closeAddModal();
});

function closeAddModal() {
  addModal.classList.add('hidden');
}

saveAddBtn.addEventListener('click', async () => {
  const date = newDateEl.value;
  const time = newTimeEl.value;

  if (!date || !time) {
    showToast('Please pick a date and time!');
    return;
  }

  saveAddBtn.disabled = true;
  saveAddBtn.textContent = 'Saving…';

  const { error } = await db.from('events').insert([{ date, time }]);

  saveAddBtn.disabled = false;
  saveAddBtn.textContent = 'Add It!';

  if (error) {
    showToast('Error saving — please try again.');
    console.error('saveEvent error:', error);
    return;
  }

  closeAddModal();
  showToast('Happy hour added! 🎉');
  await loadEvents();
});

// ── Event Detail Modal ─────────────────────────────────────────

function openDetail(eventId) {
  activeEventId = eventId;
  detailModal.classList.remove('hidden');
  renderDetail();
}

function renderDetail() {
  const ev = events.find(e => e.id === activeEventId);
  if (!ev) return;

  const { weekday, display } = formatDate(ev.date);
  const timeStr = formatTime(ev.time);
  const myVote  = ev.votes.find(v => v.user_name === currentUser);

  // Sort: yes votes first, then no votes; alphabetical within each group
  const sorted = [...ev.votes].sort((a, b) => {
    if (a.vote !== b.vote) return (b.vote ? 1 : 0) - (a.vote ? 1 : 0);
    return a.user_name.localeCompare(b.user_name);
  });

  const voterRowsHTML = sorted.length === 0
    ? '<p class="no-voters-text">No votes yet — be the first!</p>'
    : sorted.map(v => {
        const isYou  = v.user_name === currentUser;
        const nameClass = isYou ? 'voter-name is-you' : 'voter-name';
        const label  = isYou ? ` (you)` : '';
        return `
          <div class="voter-row">
            <span class="${nameClass}">${esc(v.user_name)}${label}</span>
            <span class="voter-emoji">${v.vote ? '👍' : '👎'}</span>
          </div>`;
      }).join('');

  detailContent.innerHTML = `
    <div class="detail-meta">
      <div class="detail-weekday">${esc(weekday)}</div>
      <div class="detail-date">${esc(display)}</div>
      <div class="detail-time">${esc(timeStr)}</div>
    </div>

    <div class="section-label">Your Vote</div>
    <div class="vote-row">
      <button class="vote-choice ${myVote?.vote === true ? 'active-yes' : ''}" id="btn-vote-yes">
        <span class="vote-choice-emoji">👍</span>
        <span>I'm In!</span>
      </button>
      <button class="vote-choice ${myVote?.vote === false ? 'active-no' : ''}" id="btn-vote-no">
        <span class="vote-choice-emoji">👎</span>
        <span>Can't Make It</span>
      </button>
    </div>

    <div class="section-label">Who's Voted (${ev.votes.length})</div>
    <div id="voter-list">
      ${voterRowsHTML}
    </div>

    <button id="btn-close-detail" class="btn-ghost" style="width:100%; margin-top:24px;">
      Close
    </button>
  `;

  document.getElementById('btn-vote-yes').addEventListener('click', () => castVote(activeEventId, true));
  document.getElementById('btn-vote-no').addEventListener('click',  () => castVote(activeEventId, false));
  document.getElementById('btn-close-detail').addEventListener('click', closeDetail);
}

let isVoting = false;

async function castVote(eventId, voteValue) {
  if (isVoting) return;

  const ev = events.find(e => e.id === eventId);
  if (!ev) return;

  const existing = ev.votes.find(v => v.user_name === currentUser);

  // Tapping your already-selected vote removes it
  const removing = existing && existing.vote === voteValue;

  isVoting = true;

  const { error } = removing
    ? await db.from('votes')
        .delete()
        .match({ event_id: eventId, user_name: currentUser })
    : await db.from('votes').upsert(
        { event_id: eventId, user_name: currentUser, vote: voteValue },
        { onConflict: 'event_id,user_name' }
      );

  isVoting = false;

  if (error) {
    showToast('Error saving vote — please try again.');
    console.error('castVote error:', error);
    return;
  }

  showToast(removing
    ? 'Vote removed 🤷'
    : (voteValue ? "You're in! 🎉" : "Noted — next time! 👋"));

  // Reload all data, then re-render the list and the open detail
  await loadEvents();
  // loadEvents calls renderDetail() automatically if modal is open
}

function closeDetail() {
  detailModal.classList.add('hidden');
  activeEventId = null;
}

// Tap the backdrop to dismiss
detailModal.addEventListener('click', (e) => {
  if (e.target === detailModal) closeDetail();
});

// Close (✕) button in the top-right of the detail sheet
document.getElementById('detail-close-x').addEventListener('click', closeDetail);

// ── Boot ───────────────────────────────────────────────────────
initSession();
