(() => {
  // State
  const state = {
    mode: null, // 'online' | 'local'
    presets: {},
    avatars: [],
    allLetters: [],
    defaultExcludedLetters: [],
    botWords: {},
    selectedAvatar: 'rex',
    playerName: 'Jugador 1',

    // Online WS state
    ws: null,
    playerId: null,
    room: null,

    // Local Pass-and-Play / Bots state
    localPlayers: [],
    localTurnIndex: 0,
    localTimerId: null,
    localTimeLeft: 0,

    // Current round inputs
    answers: {}
  };

  // DOM helpers
  const $ = (id) => document.getElementById(id);
  const views = {
    home: $('view-home'),
    localSetup: $('view-local-setup'),
    lobby: $('view-lobby'),
    curtain: $('view-curtain'),
    play: $('view-play'),
    voting: $('view-voting'),
    results: $('view-results'),
    gameover: $('view-gameover')
  };

  function showView(name) {
    Object.entries(views).forEach(([k, el]) => {
      if (el) el.classList.toggle('active', k === name);
    });
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 3500);
  }

  function normalizeText(str) {
    if (!str || typeof str !== 'string') return '';
    return str
      .trim()
      .toUpperCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  function startsWithLetter(word, letter) {
    const nw = normalizeText(word);
    const nl = normalizeText(letter);
    return nw.length >= 2 && nw.startsWith(nl);
  }

  function getAvatar(id) {
    return state.avatars.find((a) => a.id === id) || { emoji: '🎮', name: 'Arcade', color: '#F59E0B' };
  }

  // Init
  async function init() {
    try {
      const res = await fetch('/api/presets');
      const data = await res.json();
      state.presets = data.presets;
      state.avatars = data.avatars;
      state.allLetters = data.allLetters;
      state.defaultExcludedLetters = data.defaultExcludedLetters;
      state.botWords = data.botWords || {};
    } catch {
      showToast('No se pudieron cargar las plantillas del servidor.');
    }

    renderAvatarPicker();
    bindEvents();
  }

  function renderAvatarPicker() {
    const container = $('avatar-picker');
    container.innerHTML = '';
    state.avatars.forEach((av) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `avatar-option ${state.selectedAvatar === av.id ? 'selected' : ''}`;
      btn.innerHTML = `<span class="avatar-emoji">${av.emoji}</span><span class="avatar-name">${av.name}</span>`;
      btn.addEventListener('click', () => {
        state.selectedAvatar = av.id;
        renderAvatarPicker();
      });
      container.appendChild(btn);
    });
  }

  function readProfile() {
    const name = ($('player-name').value || '').trim();
    state.playerName = name || 'Jugador 1';
  }

  // WebSocket connection
  function connectWS(onOpen) {
    if (state.ws && state.ws.readyState === WebSocket.OPEN) {
      onOpen();
      return;
    }
    try {
      const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${location.host}`);
      state.ws = ws;
      let opened = false;

      ws.onopen = () => {
        opened = true;
        onOpen();
      };
      ws.onmessage = (ev) => {
        const msg = JSON.parse(ev.data);
        handleWSMessage(msg);
      };
      ws.onerror = () => {
        showToast('No se pudo conectar al servidor WebSocket. Prueba Solo vs Bots o Modo Local.');
      };
      ws.onclose = () => {
        if (!opened) {
          showToast('No se pudo conectar al servidor WebSocket. Prueba Solo vs Bots o Modo Local.');
        } else if (state.mode === 'online' && state.room) {
          showToast('Conexión cerrada con el servidor.');
        }
      };
    } catch {
      showToast('Error al abrir conexión WebSocket.');
    }
  }

  function sendWS(payload) {
    if (state.ws && state.ws.readyState === WebSocket.OPEN) {
      state.ws.send(JSON.stringify(payload));
    }
  }

  function handleWSMessage(msg) {
    if (msg.type === 'error_msg') {
      showToast(msg.message);
      return;
    }

    if (msg.room) {
      state.room = msg.room;
    }

    switch (msg.type) {
      case 'room_joined':
        state.playerId = msg.playerId;
        if (state.autoStartBots) {
          state.autoStartBots = false;
          sendWS({ type: 'add_bot' });
          sendWS({ type: 'add_bot' });
          sendWS({ type: 'add_bot' });
        }
        renderLobby();
        showView('lobby');
        break;

      case 'room_updated':
        if (state.room.phase === 'lobby') {
          renderLobby();
          showView('lobby');
        } else if (state.room.phase === 'voting') {
          renderVoting();
        }
        break;

      case 'round_started':
        state.answers = {};
        renderPlayScreen();
        showView('play');
        break;

      case 'timer_tick':
        updateTimerDisplay(state.room.timeLeft, state.room.rules.roundTime);
        break;

      case 'stop_called': {
        const stopper = state.room.players.find((p) => p.id === msg.stoppedBy);
        showToast(`¡${stopper ? stopper.name : 'Alguien'} gritó STOP!`);
        sendWS({ type: 'update_answers', answers: state.answers });
        break;
      }

      case 'voting_started':
        renderVoting();
        showView('voting');
        break;

      case 'round_results':
        renderResults();
        showView('results');
        break;

      case 'game_over':
        renderGameOver();
        showView('gameover');
        break;
    }
  }

  // Default rules helper
  function createDefaultRules() {
    const col = state.presets.colombia;
    return {
      presetId: 'colombia',
      categories: col ? [...col.categories] : ['Nombre', 'Animal', 'Cosa', 'País', 'Color'],
      minToStop: '0',
      roundTime: 60,
      totalRounds: 5,
      scoringMode: 'arcade',
      validationMode: 'auto',
      excludedLetters: [...state.defaultExcludedLetters]
    };
  }

  function isHost() {
    if (state.mode === 'local') return true;
    return state.room && state.playerId === state.room.hostId;
  }

  function updateRules(partial) {
    if (!isHost()) return;
    state.room.rules = { ...state.room.rules, ...partial };
    if (state.mode === 'online') {
      sendWS({ type: 'update_rules', rules: partial });
    }
    renderLobby();
  }

  // Render Lobby
  function renderLobby() {
    const room = state.room;
    if (!room) return;
    const host = isHost();

    $('lobby-title').textContent =
      state.mode === 'local' ? 'Sala Local (Por Turnos)' : 'Sala Multijugador';
    $('topbar-meta').textContent =
      state.mode === 'online' ? `Sala ${room.code}` : 'Modo Local';

    if (state.mode === 'online') {
      $('room-code-box').classList.remove('hidden');
      $('room-code-display').textContent = room.code;
    } else {
      $('room-code-box').classList.add('hidden');
    }

    // Players
    $('player-count').textContent = room.players.length;
    const pList = $('lobby-players-list');
    pList.innerHTML = '';
    room.players.forEach((p) => {
      const av = getAvatar(p.avatarId);
      const li = document.createElement('li');
      li.className = 'player-item';
      li.innerHTML = `
        <div class="player-item-left">
          <span class="player-avatar-dot">${av.emoji}</span>
          <span>${escapeHtml(p.name)}</span>
          ${p.id === room.hostId ? '<span class="player-role-badge">Anfitrión</span>' : ''}
          ${p.isBot ? '<span class="player-bot-badge">BOT</span>' : ''}
        </div>
      `;
      if (host && p.id !== room.hostId) {
        const rm = document.createElement('button');
        rm.className = 'btn-remove-sm';
        rm.textContent = '×';
        rm.title = 'Quitar';
        rm.addEventListener('click', () => {
          if (state.mode === 'online') {
            sendWS({ type: 'remove_player', targetId: p.id });
          } else {
            room.players = room.players.filter((x) => x.id !== p.id);
            renderLobby();
          }
        });
        li.appendChild(rm);
      }
      pList.appendChild(li);
    });

    $('btn-add-bot').classList.toggle('hidden', !host || state.mode === 'local');
    $('btn-start-game').classList.toggle('hidden', !host);
    $('rules-lock-hint').textContent = host ? 'Personalizable' : 'Solo el anfitrión edita';

    // Presets
    const presetContainer = $('preset-buttons');
    presetContainer.innerHTML = '';
    Object.values(state.presets).forEach((preset) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.disabled = !host;
      btn.className = `preset-btn ${room.rules.presetId === preset.id ? 'active' : ''}`;
      btn.textContent = `${preset.flag} ${preset.name}`;
      btn.addEventListener('click', () => {
        updateRules({ presetId: preset.id, categories: [...preset.categories] });
      });
      presetContainer.appendChild(btn);
    });

    // Categories
    $('cat-add-controls').classList.toggle('hidden', !host);
    $('cat-count').textContent = room.rules.categories.length;
    const catList = $('categories-list');
    catList.innerHTML = '';
    room.rules.categories.forEach((cat, idx) => {
      const chip = document.createElement('span');
      chip.className = 'cat-chip';
      chip.innerHTML = `<span>${escapeHtml(cat)}</span>`;
      if (host) {
        const del = document.createElement('button');
        del.type = 'button';
        del.textContent = '×';
        del.addEventListener('click', () => {
          const next = room.rules.categories.filter((_, i) => i !== idx);
          updateRules({ presetId: 'custom', categories: next });
        });
        chip.appendChild(del);
      }
      catList.appendChild(chip);
    });

    // Rule selects
    const minStop = $('rule-min-stop');
    const timeSel = $('rule-time');
    const roundsSel = $('rule-rounds');
    const scoreSel = $('rule-scoring');
    const valSel = $('rule-validation');

    minStop.value = String(room.rules.minToStop);
    timeSel.value = String(room.rules.roundTime);
    roundsSel.value = String(room.rules.totalRounds);
    scoreSel.value = room.rules.scoringMode;
    valSel.value = room.rules.validationMode;

    [minStop, timeSel, roundsSel, scoreSel, valSel].forEach((el) => {
      el.disabled = !host;
    });

    // Letters
    const lettersGrid = $('letters-grid');
    lettersGrid.innerHTML = '';
    const excluded = new Set(room.rules.excludedLetters || []);
    state.allLetters.forEach((letter) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.disabled = !host;
      btn.className = `letter-toggle ${excluded.has(letter) ? 'excluded' : ''}`;
      btn.textContent = letter;
      btn.addEventListener('click', () => {
        const nextSet = new Set(room.rules.excludedLetters || []);
        if (nextSet.has(letter)) nextSet.delete(letter);
        else nextSet.add(letter);
        updateRules({ excludedLetters: Array.from(nextSet) });
      });
      lettersGrid.appendChild(btn);
    });
  }

  // Play Screen
  function renderPlayScreen() {
    const room = state.room;
    $('play-letter').textContent = room.currentLetter;
    $('play-round-badge').textContent = `Ronda ${room.currentRound} / ${room.rules.totalRounds}`;

    const turnBadge = $('play-player-badge');
    if (state.mode === 'local') {
      const activePlayer = room.players[state.localTurnIndex];
      turnBadge.textContent = `Turno: ${activePlayer.name}`;
      turnBadge.classList.remove('hidden');
    } else {
      turnBadge.classList.add('hidden');
    }

    updateTimerDisplay(room.timeLeft, room.rules.roundTime);

    const form = $('answers-form');
    form.innerHTML = '';

    room.rules.categories.forEach((cat, idx) => {
      const card = document.createElement('div');
      card.className = 'answer-card';
      const inputId = `ans-input-${idx}`;
      card.innerHTML = `
        <label for="${inputId}">
          <span>${escapeHtml(cat)}</span>
          <span class="answer-status-dot" id="dot-${idx}"></span>
        </label>
        <input type="text" id="${inputId}" placeholder="Con ${room.currentLetter}..." value="${escapeHtml(state.answers[cat] || '')}" />
      `;
      const input = card.querySelector('input');
      const dot = card.querySelector('.answer-status-dot');

      input.addEventListener('input', () => {
        state.answers[cat] = input.value;
        const val = input.value.trim();
        dot.classList.remove('valid', 'mismatch');
        if (val.length > 0) {
          dot.classList.add(startsWithLetter(val, room.currentLetter) ? 'valid' : 'mismatch');
        }
        updateStopButtonState();
        if (state.mode === 'online') {
          sendWS({ type: 'update_answers', answers: state.answers });
        }
      });

      form.appendChild(card);
    });

    const firstInput = form.querySelector('input');
    if (firstInput) firstInput.focus();
    updateStopButtonState();
  }

  function updateStopButtonState() {
    const room = state.room;
    const total = room.rules.categories.length;
    const filled = Object.values(state.answers).filter((v) => v && v.trim().length > 0).length;

    let required = 0;
    if (room.rules.minToStop === 'half') required = Math.ceil(total / 2);
    else if (room.rules.minToStop === 'all') required = total;

    const btn = $('btn-stop');
    const hint = $('stop-requirement-hint');

    if (state.mode === 'local') {
      btn.textContent =
        state.localTurnIndex < room.players.length - 1 ? 'Terminar Turno →' : '¡STOP / Finalizar!';
    } else {
      btn.textContent = '¡STOP!';
    }

    if (required === 0) {
      hint.textContent = `Modo libre: puedes presionar cuando quieras (${filled}/${total})`;
      btn.disabled = false;
    } else {
      const ok = filled >= required;
      hint.textContent = ok
        ? `¡Listo! Cumples el mínimo (${filled}/${required})`
        : `Llena al menos ${required} categorías para continuar (${filled}/${required})`;
      btn.disabled = !ok;
    }
  }

  function updateTimerDisplay(timeLeft, totalTime) {
    const timerEl = $('play-timer');
    const barEl = $('timer-bar-fill');
    if (!totalTime || totalTime <= 0) {
      timerEl.textContent = '∞';
      timerEl.classList.remove('urgent');
      barEl.style.width = '100%';
      barEl.classList.remove('urgent');
      return;
    }
    timerEl.textContent = `${timeLeft}s`;
    const pct = Math.max(0, Math.min(100, (timeLeft / totalTime) * 100));
    barEl.style.width = `${pct}%`;
    const isUrgent = timeLeft <= 10;
    timerEl.classList.toggle('urgent', isUrgent);
    barEl.classList.toggle('urgent', isUrgent);
  }

  // Voting Screen
  function renderVoting() {
    const room = state.room;
    $('vote-letter').textContent = room.currentLetter;
    $('btn-finish-voting').classList.toggle('hidden', !isHost());

    const wrap = $('voting-table-wrap');
    const table = document.createElement('table');
    table.className = 'score-table';

    let thead = '<thead><tr><th>Jugador</th>';
    room.rules.categories.forEach((c) => {
      thead += `<th>${escapeHtml(c)}</th>`;
    });
    thead += '</tr></thead>';

    const tbody = document.createElement('tbody');
    room.players.forEach((p) => {
      const tr = document.createElement('tr');
      const av = getAvatar(p.avatarId);
      tr.innerHTML = `<td><strong>${av.emoji} ${escapeHtml(p.name)}</strong></td>`;

      room.rules.categories.forEach((cat) => {
        const td = document.createElement('td');
        const word = (room.roundAnswers[p.id] && room.roundAnswers[p.id][cat]) || '';
        const key = `${p.id}::${cat}`;
        const isValid = room.votes[key] !== false && word.trim().length > 0;

        if (!word.trim()) {
          td.innerHTML = '<span class="word-pill empty">—</span>';
        } else {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `vote-btn ${isValid ? 'valid' : 'invalid'}`;
          btn.textContent = `${isValid ? '✓' : '✕'} ${word}`;
          btn.addEventListener('click', () => {
            if (state.mode === 'online') {
              sendWS({ type: 'toggle_vote', targetId: p.id, category: cat });
            } else {
              room.votes[key] = !room.votes[key];
              renderVoting();
            }
          });
          td.appendChild(btn);
        }
        tr.appendChild(td);
      });

      tbody.appendChild(tr);
    });

    table.innerHTML = thead;
    table.appendChild(tbody);
    wrap.innerHTML = '';
    wrap.appendChild(table);
  }

  // Results Screen
  function renderResults() {
    const room = state.room;
    $('results-title').textContent = `Resultados — Ronda ${room.currentRound} (Letra ${room.currentLetter})`;
    const stopper = room.players.find((p) => p.id === room.stoppedBy);
    $('results-subtitle').textContent = stopper
      ? `${stopper.name} presionó STOP`
      : 'Tiempo terminado';

    const nextBtn = $('btn-next-round');
    nextBtn.classList.toggle('hidden', !isHost());
    nextBtn.textContent =
      room.currentRound >= room.rules.totalRounds ? 'Ver Podio Final →' : 'Siguiente Ronda →';

    const wrap = $('results-table-wrap');
    let html = '<table class="score-table"><thead><tr><th>Jugador</th>';
    room.rules.categories.forEach((c) => {
      html += `<th>${escapeHtml(c)}</th>`;
    });
    html += '<th>Ronda</th></tr></thead><tbody>';

    room.players.forEach((p) => {
      const av = getAvatar(p.avatarId);
      const rs = room.roundScores[p.id] || { total: 0, byCategory: {} };
      html += `<tr><td><strong>${av.emoji} ${escapeHtml(p.name)}</strong></td>`;
      room.rules.categories.forEach((cat) => {
        const item = rs.byCategory[cat] || { word: '', pts: 0, status: 'empty' };
        const label = item.word ? `${escapeHtml(item.word)} (${item.pts > 0 ? '+' + item.pts : item.pts})` : `— (${item.pts})`;
        html += `<td><span class="word-pill ${item.status}">${label}</span></td>`;
      });
      const bonusTxt = rs.stopBonus ? ` (+${rs.stopBonus} STOP)` : '';
      html += `<td><strong>${rs.total} pts</strong><br><small class="muted-text-sm">${bonusTxt}</small></td></tr>`;
    });
    html += '</tbody></table>';
    wrap.innerHTML = html;

    // Standings
    const sorted = [...room.players].sort((a, b) => b.score - a.score);
    const sList = $('standings-list');
    sList.innerHTML = '';
    sorted.forEach((p, idx) => {
      const av = getAvatar(p.avatarId);
      const li = document.createElement('li');
      li.className = 'standing-row';
      li.innerHTML = `
        <span>#${idx + 1} ${av.emoji} ${escapeHtml(p.name)}</span>
        <span class="standing-score">${p.score} pts</span>
      `;
      sList.appendChild(li);
    });
  }

  function renderGameOver() {
    const sorted = [...state.room.players].sort((a, b) => b.score - a.score);
    const list = $('podium-list');
    list.innerHTML = '';
    const medals = ['🥇', '🥈', '🥉'];
    sorted.forEach((p, idx) => {
      const av = getAvatar(p.avatarId);
      const li = document.createElement('div');
      li.className = 'standing-row';
      li.innerHTML = `
        <span>${medals[idx] || `#${idx + 1}`} ${av.emoji} <strong>${escapeHtml(p.name)}</strong></span>
        <span class="standing-score">${p.score} pts</span>
      `;
      list.appendChild(li);
    });
    $('btn-play-again').classList.toggle('hidden', !isHost());
  }

  // LOCAL PASS-AND-PLAY ENGINE
  function initLocalSetup() {
    readProfile();
    state.mode = 'local';
    state.localPlayers = [
      { id: 'loc_1', name: state.playerName, avatarId: state.selectedAvatar, score: 0 },
      { id: 'loc_2', name: 'Jugador 2', avatarId: state.avatars[1]?.id || 'neko', score: 0 }
    ];
    renderLocalPlayersChips();
    showView('localSetup');
  }

  function renderLocalPlayersChips() {
    const wrap = $('local-players-list');
    wrap.innerHTML = '';
    state.localPlayers.forEach((p, idx) => {
      const av = getAvatar(p.avatarId);
      const chip = document.createElement('span');
      chip.className = 'cat-chip';
      chip.innerHTML = `<span>${av.emoji} ${escapeHtml(p.name)}</span>`;
      if (state.localPlayers.length > 2) {
        const del = document.createElement('button');
        del.textContent = '×';
        del.addEventListener('click', () => {
          state.localPlayers.splice(idx, 1);
          renderLocalPlayersChips();
        });
        chip.appendChild(del);
      }
      wrap.appendChild(chip);
    });
  }

  function generateLocalBotAnswers(letter, categories) {
    const pool = state.botWords[letter] || [];
    const answers = {};
    categories.forEach((cat) => {
      if (Math.random() < 0.82 && pool.length > 0) {
        answers[cat] = pool[Math.floor(Math.random() * pool.length)];
      } else {
        answers[cat] = '';
      }
    });
    return answers;
  }

  function startLocalRound() {
    const room = state.room;
    room.currentRound += 1;
    const excluded = new Set(room.rules.excludedLetters || []);
    const avail = state.allLetters.filter((l) => !excluded.has(l) && !room.usedLetters.includes(l));
    const pool = avail.length ? avail : state.allLetters.filter((l) => !excluded.has(l));
    const letter = pool[Math.floor(Math.random() * pool.length)] || 'A';
    room.usedLetters.push(letter);
    room.currentLetter = letter;
    room.roundAnswers = {};
    room.votes = {};
    room.stoppedBy = null;
    state.localTurnIndex = 0;

    // If only 1 human + bots, skip curtain and start immediately!
    const humanCount = room.players.filter((p) => !p.isBot).length;
    if (humanCount === 1 && !room.players[0].isBot) {
      startLocalTurn();
    } else {
      showLocalCurtain();
    }
  }

  function showLocalCurtain() {
    const player = state.room.players[state.localTurnIndex];
    const av = getAvatar(player.avatarId);
    $('curtain-avatar').textContent = av.emoji;
    $('curtain-title').textContent = `Turno de ${player.name}`;
    $('curtain-letter').textContent = state.room.currentLetter;
    showView('curtain');
  }

  function startLocalTurn() {
    const room = state.room;
    state.answers = {};
    clearInterval(state.localTimerId);
    state.localTimeLeft = room.rules.roundTime || 0;
    room.timeLeft = state.localTimeLeft;
    renderPlayScreen();
    showView('play');

    if (room.rules.roundTime > 0) {
      state.localTimerId = setInterval(() => {
        state.localTimeLeft -= 1;
        room.timeLeft = state.localTimeLeft;
        updateTimerDisplay(state.localTimeLeft, room.rules.roundTime);
        if (state.localTimeLeft <= 0) {
          finishLocalTurn(false);
        }
      }, 1000);
    }
  }

  function finishLocalTurn(byStop) {
    clearInterval(state.localTimerId);
    const room = state.room;
    const player = room.players[state.localTurnIndex];
    room.roundAnswers[player.id] = { ...state.answers };
    if (byStop) room.stoppedBy = player.id;

    // Advance to next human player or finalize if remaining are bots
    let nextIdx = state.localTurnIndex + 1;
    while (nextIdx < room.players.length && room.players[nextIdx].isBot) {
      const bot = room.players[nextIdx];
      room.roundAnswers[bot.id] = generateLocalBotAnswers(
        room.currentLetter,
        room.rules.categories
      );
      nextIdx += 1;
    }

    if (nextIdx < room.players.length) {
      state.localTurnIndex = nextIdx;
      showLocalCurtain();
    } else {
      if (room.rules.validationMode === 'vote') {
        room.votes = {};
        room.players.forEach((p) => {
          room.rules.categories.forEach((cat) => {
            const raw = (room.roundAnswers[p.id] && room.roundAnswers[p.id][cat]) || '';
            room.votes[`${p.id}::${cat}`] = startsWithLetter(raw, room.currentLetter);
          });
        });
        renderVoting();
        showView('voting');
      } else {
        computeLocalScores();
        renderResults();
        showView('results');
      }
    }
  }

  function computeLocalScores() {
    const room = state.room;
    const cats = room.rules.categories;
    const letter = room.currentLetter;
    const mode = room.rules.scoringMode;
    const roundScores = {};
    room.players.forEach((p) => (roundScores[p.id] = { total: 0, byCategory: {} }));

    cats.forEach((cat) => {
      const counts = {};
      const validMap = {};
      room.players.forEach((p) => {
        const raw = (room.roundAnswers[p.id] && room.roundAnswers[p.id][cat]) || '';
        const vKey = `${p.id}::${cat}`;
        const voteOk = room.rules.validationMode === 'vote' ? room.votes[vKey] !== false : true;
        const ok = startsWithLetter(raw, letter) && voteOk;
        validMap[p.id] = { raw: raw.trim(), ok };
        if (ok) {
          const norm = normalizeText(raw);
          counts[norm] = (counts[norm] || 0) + 1;
        }
      });

      room.players.forEach((p) => {
        const entry = validMap[p.id];
        let pts = 0;
        let status = 'invalid';
        if (!entry.raw) {
          status = 'empty';
          if (mode === 'strict') pts = -2;
        } else if (!entry.ok) {
          status = 'invalid';
        } else {
          const norm = normalizeText(entry.raw);
          if ((counts[norm] || 1) > 1) {
            status = 'duplicate';
            pts = mode === 'strict' ? 0 : 5;
          } else {
            status = 'unique';
            pts = mode === 'arcade' ? 15 : 10;
          }
        }
        roundScores[p.id].byCategory[cat] = { word: entry.raw, pts, status };
        roundScores[p.id].total += pts;
      });
    });

    if (mode === 'arcade' && room.stoppedBy && roundScores[room.stoppedBy]) {
      roundScores[room.stoppedBy].stopBonus = 5;
      roundScores[room.stoppedBy].total += 5;
    }

    room.players.forEach((p) => (p.score += roundScores[p.id].total));
    room.roundScores = roundScores;
  }

  // Event Bindings
  function bindEvents() {
    $('btn-home').addEventListener('click', () => {
      clearInterval(state.localTimerId);
      if (state.ws) state.ws.close();
      state.room = null;
      $('topbar-meta').textContent = '';
      showView('home');
    });

    $('btn-create-online').addEventListener('click', () => {
      readProfile();
      state.mode = 'online';
      state.autoStartBots = false;
      connectWS(() => {
        sendWS({
          type: 'create_room',
          name: state.playerName,
          avatarId: state.selectedAvatar,
          rules: createDefaultRules()
        });
      });
    });

    $('btn-join-online').addEventListener('click', () => {
      readProfile();
      const code = ($('join-code-input').value || '').trim().toUpperCase();
      if (code.length < 4) {
        showToast('Ingresa un código de sala válido.');
        return;
      }
      state.mode = 'online';
      connectWS(() => {
        sendWS({
          type: 'join_room',
          code,
          name: state.playerName,
          avatarId: state.selectedAvatar
        });
      });
    });

    $('btn-solo-bots').addEventListener('click', () => {
      readProfile();
      state.mode = 'local';
      const botAvatars = state.avatars.filter((a) => a.id !== state.selectedAvatar);
      const players = [
        { id: 'loc_human', name: state.playerName, avatarId: state.selectedAvatar, isBot: false, score: 0 }
      ];
      for (let i = 0; i < 3; i++) {
        const av = botAvatars[i % botAvatars.length] || { id: 'rex', name: 'Bot' };
        players.push({
          id: `bot_${i + 1}`,
          name: `Bot ${av.name}`,
          avatarId: av.id,
          isBot: true,
          score: 0
        });
      }
      state.room = {
        code: 'BOTS',
        hostId: 'loc_human',
        phase: 'lobby',
        rules: createDefaultRules(),
        currentRound: 0,
        usedLetters: [],
        players
      };
      renderLobby();
      showView('lobby');
    });

    $('btn-local-pass').addEventListener('click', initLocalSetup);
    $('btn-local-back').addEventListener('click', () => showView('home'));

    $('btn-add-local-player').addEventListener('click', () => {
      const inp = $('local-player-input');
      const name = inp.value.trim();
      if (!name) return;
      if (state.localPlayers.length >= 8) {
        showToast('Máximo 8 jugadores locales.');
        return;
      }
      const av = state.avatars[state.localPlayers.length % state.avatars.length];
      state.localPlayers.push({
        id: 'loc_' + Date.now() + Math.random(),
        name: name.slice(0, 18),
        avatarId: av ? av.id : 'rex',
        score: 0
      });
      inp.value = '';
      renderLocalPlayersChips();
    });

    $('btn-local-to-lobby').addEventListener('click', () => {
      state.room = {
        code: 'LOCAL',
        hostId: state.localPlayers[0].id,
        phase: 'lobby',
        rules: createDefaultRules(),
        currentRound: 0,
        usedLetters: [],
        players: state.localPlayers
      };
      renderLobby();
      showView('lobby');
    });

    $('btn-copy-code').addEventListener('click', () => {
      if (state.room && state.room.code) {
        navigator.clipboard?.writeText(state.room.code);
        showToast(`Código ${state.room.code} copiado`);
      }
    });

    $('btn-leave-lobby').addEventListener('click', () => {
      if (state.ws) state.ws.close();
      state.room = null;
      $('topbar-meta').textContent = '';
      showView('home');
    });

    $('btn-add-bot').addEventListener('click', () => {
      if (state.mode === 'online') sendWS({ type: 'add_bot' });
    });

    const addCat = () => {
      const inp = $('new-category-input');
      const val = inp.value.trim();
      if (!val || !state.room) return;
      if (state.room.rules.categories.length >= 15) {
        showToast('Máximo 15 categorías por ronda.');
        return;
      }
      const next = [...state.room.rules.categories, val];
      inp.value = '';
      updateRules({ presetId: 'custom', categories: next });
    };

    $('btn-add-category').addEventListener('click', addCat);
    $('new-category-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addCat();
      }
    });

    $('rule-min-stop').addEventListener('change', (e) => updateRules({ minToStop: e.target.value }));
    $('rule-time').addEventListener('change', (e) => updateRules({ roundTime: parseInt(e.target.value, 10) }));
    $('rule-rounds').addEventListener('change', (e) => updateRules({ totalRounds: parseInt(e.target.value, 10) }));
    $('rule-scoring').addEventListener('change', (e) => updateRules({ scoringMode: e.target.value }));
    $('rule-validation').addEventListener('change', (e) => updateRules({ validationMode: e.target.value }));

    $('btn-start-game').addEventListener('click', () => {
      if (!state.room.rules.categories.length) {
        showToast('Agrega al menos 1 categoría para empezar.');
        return;
      }
      if (state.mode === 'online') {
        sendWS({ type: 'start_game' });
      } else {
        state.room.currentRound = 0;
        state.room.usedLetters = [];
        state.room.players.forEach((p) => (p.score = 0));
        startLocalRound();
      }
    });

    $('btn-curtain-ready').addEventListener('click', startLocalTurn);

    $('btn-stop').addEventListener('click', () => {
      if (state.mode === 'online') {
        sendWS({ type: 'trigger_stop', answers: state.answers });
      } else {
        finishLocalTurn(true);
      }
    });

    $('btn-finish-voting').addEventListener('click', () => {
      if (state.mode === 'online') {
        sendWS({ type: 'finish_voting' });
      } else {
        computeLocalScores();
        renderResults();
        showView('results');
      }
    });

    $('btn-next-round').addEventListener('click', () => {
      if (state.mode === 'online') {
        sendWS({ type: 'next_round' });
      } else {
        if (state.room.currentRound >= state.room.rules.totalRounds) {
          renderGameOver();
          showView('gameover');
        } else {
          startLocalRound();
        }
      }
    });

    $('btn-play-again').addEventListener('click', () => {
      if (state.mode === 'online') {
        sendWS({ type: 'play_again' });
      } else {
        state.room.currentRound = 0;
        state.room.usedLetters = [];
        state.room.players.forEach((p) => (p.score = 0));
        renderLobby();
        showView('lobby');
      }
    });

    $('btn-back-home').addEventListener('click', () => {
      if (state.ws) state.ws.close();
      state.room = null;
      $('topbar-meta').textContent = '';
      showView('home');
    });
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  init();
})();
