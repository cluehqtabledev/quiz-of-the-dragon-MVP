/**
 * Holy Hand Grenade
 * A hot-potato style game where players pass a ticking grenade around the table
 * The grenade explodes at a random time, eliminating nearby players
 * Players must decide when to pass and to whom
 */

import { IMiniGame } from './mini-game-interface.js';
import { MINIGAME_STATES, MINIGAME_IDS } from '../../../../shared/types.js';

export class HolyHandGrenade extends IMiniGame {
  constructor(sessionManager) {
    super(sessionManager, MINIGAME_IDS.HOLY_HAND_GRENADE, 'Holy Hand Grenade', 6); // 6 minutes min
    
    this.maxRounds = 3; // 3 rounds
    this.currentRound = 0;
    this.grenadeHolder = null;
    this.explosionTime = null;
    this.passHistory = [];
    this.eliminatedPlayers = new Set();
    this.roundScores = new Map();
    this.passTimeout = 5000; // 5 seconds to pass
  }

  async initialize() {
    console.log('[HolyHandGrenade] Initializing...');
    this.transitionTo(MINIGAME_STATES.INIT);
    
    // Initialize scores
    const players = this.getPlayers();
    players.forEach(player => {
      this.roundScores.set(player.id, 0);
    });

    this.transitionTo(MINIGAME_STATES.INSTRUCTIONS);
    console.log('[HolyHandGrenade] Initialized');
  }

  async start() {
    console.log('[HolyHandGrenade] Starting Holy Hand Grenade...');
    
    // Send instructions
    this.broadcastGameState({
      type: 'INSTRUCTIONS',
      message: 'Pass the Holy Hand Grenade before it explodes! The longer you hold it, the more points you risk!',
      rounds: this.maxRounds
    });

    await this.wait(5000);
    this.transitionTo(MINIGAME_STATES.READY);
    
    // Start first round
    this.currentRound = 1;
    await this.playRound();
  }

  async playRound() {
    console.log(`[HolyHandGrenade] Starting round ${this.currentRound}/${this.maxRounds}`);
    
    // Reset for this round
    this.passHistory = [];
    this.eliminatedPlayers.clear();
    
    // Pick random starting player
    const activePlayers = this.getPlayers().filter(p => !this.isPlayerEliminated(p.id));
    this.grenadeHolder = activePlayers[Math.floor(Math.random() * activePlayers.length)].id;
    
    // Set random explosion time (15-30 seconds)
    const explosionDelay = 15000 + Math.random() * 15000;
    this.explosionTime = Date.now() + explosionDelay;
    
    console.log(`[HolyHandGrenade] Grenade starts with ${this.getPlayer(this.grenadeHolder).name}, explodes in ${explosionDelay}ms`);

    // Broadcast round start to tablets
    this.broadcastGameState({
      type: 'ROUND_START',
      round: this.currentRound,
      maxRounds: this.maxRounds,
      grenadeHolder: this.grenadeHolder,
      grenadeHolderName: this.getPlayer(this.grenadeHolder).name,
      timeLimit: Math.ceil(this.explosionTime - Date.now()),
      availablePlayers: activePlayers.map(p => ({ id: p.id, name: p.name }))
    });

    // Trigger countdown animation on projector
    this.triggerAnimation('RING_OF_FIRE_START', {
      duration: explosionDelay
    });

    // Trigger animation on projector
    this.triggerAnimation('GRENADE_SPAWN', {
      playerId: this.grenadeHolder,
      segmentIndex: this.getPlayer(this.grenadeHolder).segmentIndex
    });

    // Pass loop until explosion
    await this.passLoop();

    // Show round results
    await this.showRoundResults();

    // Next round or end
    if (this.currentRound < this.maxRounds) {
      this.currentRound++;
      await this.wait(3000);
      await this.playRound();
    } else {
      await this.endGame();
    }
  }

  async passLoop() {
    while (Date.now() < this.explosionTime) {
      const timeRemaining = this.explosionTime - Date.now();
      
      if (timeRemaining <= 0) {
        break;
      }

      // Notify current holder
      this.sendPrivateMessage(this.grenadeHolder, {
        type: 'YOUR_TURN',
        message: 'You have the grenade! Pass it quickly!',
        timeRemaining: timeRemaining
      });

      // Broadcast grenade position
      this.broadcastGameState({
        type: 'GRENADE_UPDATE',
        grenadeHolder: this.grenadeHolder,
        grenadeHolderName: this.getPlayer(this.grenadeHolder).name,
        passCount: this.passHistory.length,
        timeRemaining: timeRemaining,
        availablePlayers: this.getPlayers().filter(p => !this.isPlayerEliminated(p.id)).map(p => ({ id: p.id, name: p.name }))
      });

      // Wait for pass or timeout
      const waitTime = Math.min(this.passTimeout, timeRemaining);
      await this.wait(waitTime);

      // Check if grenade was passed (would be handled in handlePlayerInput)
      // If not passed, it stays with current player
    }

    // BOOM!
    await this.explode();
  }

  async explode() {
    console.log(`[HolyHandGrenade] BOOM! Grenade exploded with ${this.getPlayer(this.grenadeHolder).name}`);
    
    const holder = this.getPlayer(this.grenadeHolder);
    const holderSegment = holder.segmentIndex;
    
    // Eliminate holder and adjacent players
    this.eliminatedPlayers.add(this.grenadeHolder);
    
    const adjacentLeft = (holderSegment - 1 + 8) % 8;
    const adjacentRight = (holderSegment + 1) % 8;
    
    const leftPlayer = this.getPlayerBySegment(adjacentLeft);
    const rightPlayer = this.getPlayerBySegment(adjacentRight);
    
    if (leftPlayer) this.eliminatedPlayers.add(leftPlayer.id);
    if (rightPlayer) this.eliminatedPlayers.add(rightPlayer.id);

    // Broadcast explosion
    this.broadcastGameState({
      type: 'EXPLOSION',
      explodedWithPlayer: this.grenadeHolder,
      explodedWithName: holder.name,
      eliminatedPlayers: Array.from(this.eliminatedPlayers),
      blastRadius: [holderSegment, adjacentLeft, adjacentRight]
    });

    // Trigger explosion animation
    this.triggerAnimation('EXPLOSION_BLAST', {
      epicenterSegment: holderSegment,
      affectedSegments: [holderSegment, adjacentLeft, adjacentRight]
    });

    await this.wait(3000);
  }

  handlePlayerInput(playerId, inputData) {
    const { type, targetPlayerId } = inputData;
    
    // Check if player is frozen by sabotage
    const breakPhase = this.sessionManager.breakPhaseManager;
    const activeSabotages = breakPhase.getActiveSabotages(playerId);
    const isFrozen = activeSabotages.some(s => s.type === 'FREEZE_PLAYER');
    
    if (isFrozen) {
      throw new Error('You are frozen and cannot pass the grenade!');
    }
    
    if (type === 'PASS_GRENADE' && playerId === this.grenadeHolder) {
      // Validate target
      const targetPlayer = this.getPlayer(targetPlayerId);
      if (!targetPlayer || this.eliminatedPlayers.has(targetPlayerId)) {
        this.sendPrivateMessage(playerId, {
          type: 'INVALID_PASS',
          message: 'Cannot pass to that player!'
        });
        return;
      }

      console.log(`[HolyHandGrenade] ${this.getPlayer(playerId).name} passed to ${targetPlayer.name}`);

      // Record pass
      this.passHistory.push({
        from: playerId,
        to: targetPlayerId,
        timestamp: Date.now()
      });

      // Update holder
      this.grenadeHolder = targetPlayerId;

      // Broadcast pass
      this.broadcastGameState({
        type: 'GRENADE_PASSED',
        fromPlayer: playerId,
        toPlayer: targetPlayerId,
        toPlayerName: targetPlayer.name
      });

      // Trigger animation
      this.triggerAnimation('GRENADE_PASS', {
        fromSegment: this.getPlayer(playerId).segmentIndex,
        toSegment: targetPlayer.segmentIndex
      });
    }
  }

  async showRoundResults() {
    console.log('[HolyHandGrenade] Calculating round results...');
    
    const players = this.getPlayers();
    const results = [];

    players.forEach(player => {
      const wasEliminated = this.eliminatedPlayers.has(player.id);
      const passCount = this.passHistory.filter(p => p.from === player.id).length;
      
      // Score: survivors get points, bonus for passing
      let score = 0;
      if (!wasEliminated) {
        score = 100; // Survival bonus
        score += passCount * 20; // Pass bonus
      }

      // Add to total
      const currentTotal = this.roundScores.get(player.id) || 0;
      this.roundScores.set(player.id, currentTotal + score);

      results.push({
        playerId: player.id,
        playerName: player.name,
        eliminated: wasEliminated,
        passes: passCount,
        roundScore: score,
        totalScore: this.roundScores.get(player.id)
      });
    });

    // Broadcast results
    this.broadcastGameState({
      type: 'ROUND_RESULTS',
      round: this.currentRound,
      results: results,
      passHistory: this.passHistory.map(p => ({
        from: this.getPlayer(p.from).name,
        to: this.getPlayer(p.to).name
      }))
    });

    await this.wait(5000);
  }

  async endGame() {
    console.log('[HolyHandGrenade] Game ending...');
    this.transitionTo(MINIGAME_STATES.RESULTS);

    const finalResults = this.calculateResults();
    
    // Award coins
    this.awardCoins(finalResults);

    // Broadcast final results
    this.broadcastGameState({
      type: 'FINAL_RESULTS',
      results: finalResults
    });

    await this.wait(5000);
    this.transitionTo(MINIGAME_STATES.END);
    
    // Notify session manager
    this.sessionManager.onMiniGameComplete();
    console.log('[HolyHandGrenade] Game complete, notified session manager');
  }

  calculateResults() {
    const players = this.getPlayers();
    const results = [];

    players.forEach(player => {
      results.push({
        playerId: player.id,
        playerName: player.name,
        totalScore: this.roundScores.get(player.id) || 0
      });
    });

    // Sort by score
    results.sort((a, b) => b.totalScore - a.totalScore);

    // Add ranks
    results.forEach((result, index) => {
      result.rank = index + 1;
    });

    return results;
  }

  awardCoins(results) {
    const coinMap = {
      1: 150,
      2: 100,
      3: 75,
      4: 50,
      5: 25,
      6: 10,
      7: 5,
      8: 5
    };

    results.forEach(result => {
      const coins = coinMap[result.rank] || 0;
      result.coinsEarned = coins;
      
      if (coins > 0) {
        this.sessionManager.economyManager.awardCoins(result.playerId, coins, 'Holy Hand Grenade survival');
      }
    });

    console.log('[HolyHandGrenade] Coins awarded:', results.map(r => ({ name: r.playerName, coins: r.coinsEarned })));
  }

  getPlayerBySegment(segmentIndex) {
    return this.getPlayers().find(p => p.segmentIndex === segmentIndex);
  }

  isPlayerEliminated(playerId) {
    return this.eliminatedPlayers.has(playerId);
  }
}
