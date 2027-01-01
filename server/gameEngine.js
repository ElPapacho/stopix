const crypto = require('crypto');
const analytics = require('../data/analytics');
const { getPoolForCategory } = require('../data/bot_dictionary');
const { VOTING_SECONDS_PER_CAT, RESULTS_SECONDS } = require('./state');
const {
  normalizeText,
  startsWithLetter,
  broadcastRoom,
  pickLetter
} = require('./helpers');
const { recordInvalidVoteAnswer } = require('./moderation');

let resetOfficialRoomHook = null;
let drawEngineHooks = {
  startDrawRound: null,
  clearDrawTimers: null
};

function setOfficialResetHook(fn) {
  resetOfficialRoomHook = fn;
}

function setDrawHooks(h) {
  drawEngineHooks = { ...drawEngineHooks, ...h };
}

function generateBotAnswers(letter, categories) {
  // Human-like fill rate per bot per round (52%–72%), leaving some categories blank so bots don't always win
  const fillChance = 0.52 + (crypto.randomInt(0, 21) / 100);
  const answers = {};
  for (const cat of categories) {
    const pool = getPoolForCategory(letter, cat);
    if (pool.length > 0 && Math.random() < fillChance) {
      answers[cat] = pool[crypto.randomInt(0, pool.length)];
    } else {
      answers[cat] = '';
    }
  }
  return answers;
}

function computeScores(room) {
  const categories = room.rules.categories;
  const letter = room.currentLetter;
  const ptsUnique = Number.isFinite(Number(room.rules.ptsUnique)) ? Number(room.rules.ptsUnique) : 10;
  const ptsDuplicate = Number.isFinite(Number(room.rules.ptsDuplicate)) ? Number(room.rules.ptsDuplicate) : 5;
  const ptsStopBonus = Number.isFinite(Number(room.rules.ptsStopBonus)) ? Number(room.rules.ptsStopBonus) : 0;
  const ptsEmpty = Number.isFinite(Number(room.rules.ptsEmpty)) ? Number(room.rules.ptsEmpty) : 0;
  const roundScores = {};

  for (const p of room.players) {
    roundScores[p.id] = { total: 0, byCategory: {} };
  }

  for (const cat of categories) {
    const wordCounts = {};
    const validByPlayer = {};

    for (const p of room.players) {
      const raw = (room.roundAnswers[p.id] && room.roundAnswers[p.id][cat]) || '';
      const voteKey = `${p.id}::${cat}`;
      const isVoteValid =
        room.rules.validationMode === 'vote'
          ? room.votes[voteKey] !== false
          : true;

      const isValid = startsWithLetter(raw, letter) && isVoteValid;
      validByPlayer[p.id] = { raw: raw.trim(), isValid };

      if (isValid) {
        const norm = normalizeText(raw);
        wordCounts[norm] = (wordCounts[norm] || 0) + 1;
      }
    }

    for (const p of room.players) {
      const entry = validByPlayer[p.id];
      let pts = 0;
      let status = 'invalid';

      if (!entry.raw) {
        status = 'empty';
        pts = ptsEmpty;
      } else if (!entry.isValid) {
        status = 'invalid';
        pts = 0;
      } else {
        const norm = normalizeText(entry.raw);
        const count = wordCounts[norm] || 1;
        if (count > 1) {
          status = 'duplicate';
          pts = ptsDuplicate;
        } else {
          status = 'unique';
          pts = ptsUnique;
        }
      }

      roundScores[p.id].byCategory[cat] = { word: entry.raw, pts, status };
      roundScores[p.id].total += pts;
    }
  }

  if (ptsStopBonus !== 0 && room.stoppedBy && roundScores[room.stoppedBy]) {
    roundScores[room.stoppedBy].stopBonus = ptsStopBonus;
    roundScores[room.stoppedBy].total += ptsStopBonus;
  }

  for (const p of room.players) {
    p.score += roundScores[p.id].total;
  }

  room.roundScores = roundScores;
  analytics.recordRoundCompleted(room.currentLetter, roundScores, normalizeText);

  // Subtle natural bot emote reaction on round results (35% chance per bot)
  const botEmotes = ['🔥', '😂', '👏', '😱', '😤'];
  room.players.filter((p) => p.isBot).forEach((bot) => {
    if (crypto.randomInt(0, 100) < 35) {
      const delay = 1400 + crypto.randomInt(0, 2600);
      setTimeout(() => {
        if (room.phase !== 'results' && room.phase !== 'gameover') return;
        const emoji = botEmotes[crypto.randomInt(0, botEmotes.length)];
        broadcastRoom(room, 'player_emote', {
          playerId: bot.id,
          name: bot.name,
          avatarId: bot.avatarId,
          avatarVariant: bot.avatarVariant || 'base',
          emoji
        });
      }, delay);
    }
  });
}

function clearVotingTimers(room) {
  if (room.votingInterval) {
    clearInterval(room.votingInterval);
    room.votingInterval = null;
  }
  if (room.votingAdvanceTimeout) {
    clearTimeout(room.votingAdvanceTimeout);
    room.votingAdvanceTimeout = null;
  }
  if (room.resultsInterval) {
    clearInterval(room.resultsInterval);
    room.resultsInterval = null;
  }
  if (drawEngineHooks.clearDrawTimers) {
    drawEngineHooks.clearDrawTimers(room);
  }
}

function advanceFromResults(room) {
  if (room.phase !== 'results') return;
  clearVotingTimers(room);
  const maxRounds = Number(room.effectiveTotalRounds || room.rules.totalRounds) || 5;
  if (room.currentRound >= maxRounds) {
    room.phase = 'gameover';
    analytics.recordMatchCompleted();
    broadcastRoom(room, 'game_over');
    if (room.isOfficial && resetOfficialRoomHook) {
      if (room.officialResetTimeout) clearTimeout(room.officialResetTimeout);
      room.officialResetTimeout = setTimeout(() => {
        resetOfficialRoomHook(room);
      }, 12000);
    }
  } else {
    startRound(room);
  }
}

function checkAllHumansReadyForNext(room) {
  if (room.phase !== 'results') return;
  const connectedHumans = room.players.filter((p) => !p.isBot && p.connected);
  if (connectedHumans.length === 0) return;
  const allReady = connectedHumans.every((p) => room.resultsReady && room.resultsReady.has(p.id));
  if (allReady) {
    clearVotingTimers(room);
    broadcastRoom(room, 'room_updated');
    room.votingAdvanceTimeout = setTimeout(() => {
      advanceFromResults(room);
    }, 350);
  }
}

function findNextVotableCategoryIndex(room, startIdx) {
  const cats = room.rules.categories || [];
  for (let i = startIdx; i < cats.length; i++) {
    const cat = cats[i];
    const hasAnyAnswer = room.players.some((p) => {
      const raw = (room.roundAnswers[p.id] && room.roundAnswers[p.id][cat]) || '';
      return raw.trim().length > 0;
    });
    if (hasAnyAnswer) return i;
    for (const p of room.players) {
      room.votes[`${p.id}::${cat}`] = false;
    }
  }
  return -1;
}

function finishVotingPhase(room) {
  clearVotingTimers(room);
  computeScores(room);
  room.phase = 'results';
  room.resultsTimeLeft = RESULTS_SECONDS;
  room.resultsReady = new Set();
  broadcastRoom(room, 'round_results');

  room.resultsInterval = setInterval(() => {
    if (room.phase !== 'results') {
      clearVotingTimers(room);
      return;
    }
    room.resultsTimeLeft -= 1;
    if (room.resultsTimeLeft <= 0) {
      room.resultsTimeLeft = 0;
      advanceFromResults(room);
    } else {
      broadcastRoom(room, 'results_tick');
    }
  }, 1000);
}

function resolveCurrentVotingCategory(room) {
  if (room.phase !== 'voting' || room.resolvingVoteStep) return;
  room.resolvingVoteStep = true;
  clearVotingTimers(room);

  const cat = room.rules.categories[room.votingIndex];
  const connectedHumans = room.players.filter((p) => !p.isBot && p.connected);

  if (cat) {
    for (const p of room.players) {
      const raw = (room.roundAnswers[p.id] && room.roundAnswers[p.id][cat]) || '';
      const key = `${p.id}::${cat}`;
      if (!raw.trim()) {
        room.votes[key] = false;
        continue;
      }
      const defaultValid = startsWithLetter(raw, room.currentLetter);
      let validVotes = 0;
      let invalidVotes = 0;
      for (const voter of connectedHumans) {
        const ballot = room.playerVotes && room.playerVotes[voter.id];
        const v = ballot && typeof ballot[key] === 'boolean' ? ballot[key] : defaultValid;
        if (v) validVotes++;
        else invalidVotes++;
      }
      room.votes[key] = validVotes >= invalidVotes;
      if (!room.votes[key] && !p.isBot) {
        recordInvalidVoteAnswer(room, p.id);
      }
    }
  }

  const nextIdx = findNextVotableCategoryIndex(room, (room.votingIndex || 0) + 1);
  const nextCategory = nextIdx !== -1 ? room.rules.categories[nextIdx] : null;

  broadcastRoom(room, 'voting_cat_done', {
    completedCategory: cat || '',
    nextCategory,
    isLast: nextIdx === -1
  });

  room.votingAdvanceTimeout = setTimeout(() => {
    room.resolvingVoteStep = false;
    if (room.phase !== 'voting') return;
    if (nextIdx === -1) {
      finishVotingPhase(room);
    } else {
      startVotingCategory(room, nextIdx, false);
    }
  }, 1000);
}

function startVotingCategory(room, catIdx, isFirst) {
  clearVotingTimers(room);
  room.resolvingVoteStep = false;
  room.votingIndex = catIdx;
  room.votingTimeLeft = VOTING_SECONDS_PER_CAT;
  room.votingReady = new Set();

  const cat = room.rules.categories[catIdx];
  room.playerVotes = room.playerVotes || {};
  for (const voter of room.players) {
    if (voter.isBot) continue;
    if (!room.playerVotes[voter.id]) room.playerVotes[voter.id] = {};
    for (const target of room.players) {
      const raw = (room.roundAnswers[target.id] && room.roundAnswers[target.id][cat]) || '';
      const key = `${target.id}::${cat}`;
      if (typeof room.playerVotes[voter.id][key] !== 'boolean') {
        room.playerVotes[voter.id][key] = startsWithLetter(raw, room.currentLetter);
      }
    }
  }

  broadcastRoom(room, isFirst ? 'voting_started' : 'voting_step');

  room.votingInterval = setInterval(() => {
    if (room.phase !== 'voting') {
      clearVotingTimers(room);
      return;
    }
    room.votingTimeLeft -= 1;
    if (room.votingTimeLeft <= 0) {
      room.votingTimeLeft = 0;
      resolveCurrentVotingCategory(room);
    } else {
      broadcastRoom(room, 'voting_tick');
    }
  }, 1000);
}

function checkAllHumansValidated(room) {
  if (room.phase !== 'voting' || room.resolvingVoteStep) return;
  const connectedHumans = room.players.filter((p) => !p.isBot && p.connected);
  if (connectedHumans.length === 0) return;
  const allReady = connectedHumans.every((p) => room.votingReady && room.votingReady.has(p.id));
  if (allReady) {
    resolveCurrentVotingCategory(room);
  }
}

function finalizeRound(room, stoppedById) {
  if (room.phase !== 'playing') return;
  room.stoppingRound = false;
  if (room.timerInterval) {
    clearInterval(room.timerInterval);
    room.timerInterval = null;
  }

  room.stoppedBy = stoppedById || null;

  for (const p of room.players) {
    if (p.isBot) {
      room.roundAnswers[p.id] = generateBotAnswers(
        room.currentLetter,
        room.rules.categories
      );
    } else if (!room.roundAnswers[p.id]) {
      room.roundAnswers[p.id] = {};
    }
  }

  if (room.rules.validationMode === 'vote') {
    room.phase = 'voting';
    room.votes = {};
    room.playerVotes = {};
    for (const p of room.players) {
      for (const cat of room.rules.categories) {
        const raw = (room.roundAnswers[p.id] && room.roundAnswers[p.id][cat]) || '';
        room.votes[`${p.id}::${cat}`] = startsWithLetter(raw, room.currentLetter);
      }
    }
    const firstIdx = findNextVotableCategoryIndex(room, 0);
    if (firstIdx === -1) {
      finishVotingPhase(room);
    } else {
      startVotingCategory(room, firstIdx, true);
    }
  } else {
    finishVotingPhase(room);
  }
}

function startRound(room) {
  if (room.gameMode === 'draw' && drawEngineHooks.startDrawRound) {
    drawEngineHooks.startDrawRound(room);
    return;
  }
  if (room.timerInterval) {
    clearInterval(room.timerInterval);
    room.timerInterval = null;
  }
  clearVotingTimers(room);
  room.stoppingRound = false;
  room.resolvingVoteStep = false;
  room.currentRound += 1;
  if (room.currentRound === 1) {
    analytics.recordMatchStarted(room.rules);
  }
  room.currentLetter = pickLetter(room);
  room.phase = 'playing';
  room.stoppedBy = null;
  room.roundAnswers = {};
  room.votes = {};
  room.playerVotes = {};
  room.votingReady = new Set();
  room.roundScores = null;
  room.timeLeft = room.rules.roundTime || 0;

  for (const p of room.players) {
    p.filledCount = 0;
  }

  broadcastRoom(room, 'round_started');

  if (room.rules.roundTime > 0) {
    if (room.startDelayTimeout) clearTimeout(room.startDelayTimeout);
    const revealDelayMs = room.currentRound === 1 ? 6800 : 3800;
    room.startDelayTimeout = setTimeout(() => {
      if (room.phase !== 'playing' || room.stoppingRound) return;
      room.timerInterval = setInterval(() => {
        if (room.phase !== 'playing' || room.stoppingRound) {
          clearInterval(room.timerInterval);
          room.timerInterval = null;
          return;
        }
        room.timeLeft -= 1;
        if (room.timeLeft <= 0) {
          room.timeLeft = 0;
          room.stoppingRound = true;
          clearInterval(room.timerInterval);
          room.timerInterval = null;
          broadcastRoom(room, 'round_time_up');
          room.votingAdvanceTimeout = setTimeout(() => {
            finalizeRound(room, null);
          }, 2000);
        } else {
          broadcastRoom(room, 'timer_tick');
        }
      }, 1000);
    }, revealDelayMs);
  }
}

module.exports = {
  setOfficialResetHook,
  setDrawHooks,
  generateBotAnswers,
  computeScores,
  clearVotingTimers,
  advanceFromResults,
  checkAllHumansReadyForNext,
  findNextVotableCategoryIndex,
  finishVotingPhase,
  resolveCurrentVotingCategory,
  startVotingCategory,
  checkAllHumansValidated,
  finalizeRound,
  startRound
};
