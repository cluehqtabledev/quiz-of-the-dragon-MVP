/**
 * Memory Jousting
 * Players watch a sequence of highlighted segments, then must recall and input the correct order
 * Difficulty increases with sequence length across multiple rounds
 */

import { IMiniGame } from './mini-game-interface.js';
import { MINIGAME_STATES, MINIGAME_IDS } from '../../../../shared/types.js';

export class MemoryJousting extends IMiniGame {
  constructor(sessionManager) {
    super(sessionManager, MINIGAME_IDS.MEMORY_JOUSTING, 'Memory Jousting', 8); // 8 minutes min
    
    this.maxRounds = 4; // 4 rounds with increasing difficulty
    this.currentRound = 0;
    this.sequence = [];
    this.playerSubmissions = new Map();
    this.roundScores = new Map();
    this.sequenceDisplayTime = 1000; // ms per segment in sequence
    this.submissionTimeout = 15000; // 15 seconds to submit
  }

  async initialize() {
    console.log('[MemoryJousting] Initializing...');
    this.transitionTo(MINIGAME_STATES.INIT);
    
    // Initialize player submissions
    const players = this.getPlayers();
    players.forEach(player => {
      this.playerSubmissions.set(player.id, null);
      this.roundScores.set(player.id, 0);
    });

    this.transitionTo(MINIGAME_STATES.INSTRUCTIONS);
    console.log('[MemoryJousting] Initialized');
  }

  async start() {
    console.log('[MemoryJousting] Starting Memory Jousting...');
    
    // Send instructions
    this.broadcastGameState({
      type: 'INSTRUCTIONS',
      message: 'Watch the sequence of highlighted segments, then tap them in the correct order!',
      rounds: this.maxRounds
    });

    await this.wait(5000);
    this.transitionTo(MINIGAME_STATES.READY);
    
    // Start first round
    this.currentRound = 1;
    await this.playRound();
  }

  async playRound() {
    console.log(`[MemoryJousting] Starting round ${this.currentRound}/${this.maxRounds}`);
    
    // Generate sequence (length increases with round: 3, 4, 5, 6)
    const sequenceLength = 2 + this.currentRound;
    this.sequence = this.generateSequence(sequenceLength);
    
    console.log(`[MemoryJousting] Generated sequence of length ${sequenceLength}:`, this.sequence);

    // Broadcast sequence start
    this.broadcastGameState({
      type: 'ROUND_START',
      round: this.currentRound,
      maxRounds: this.maxRounds,
      message: `Round ${this.currentRound}: Remember this sequence!`,
      sequenceLength: sequenceLength
    });

    // Display sequence
    await this.displaySequence();

    // Collection phase
    await this.collectSubmissions();

    // Results
    await this.showRoundResults();

    // Next round or end
    if (this.currentRound < this.maxRounds) {
      this.currentRound++;
      await this.wait(2000);
      await this.playRound();
    } else {
      await this.endGame();
    }
  }

  generateSequence(length) {
    const sequence = [];
    const maxSegments = 8;
    
    for (let i = 0; i < length; i++) {
      // Ensure no consecutive repeats
      let segment;
      do {
        segment = Math.floor(Math.random() * maxSegments);
      } while (i > 0 && segment === sequence[i - 1]);
      
      sequence.push(segment);
    }
    
    return sequence;
  }

  async displaySequence() {
    console.log('[MemoryJousting] Displaying sequence...');
    
    for (let i = 0; i < this.sequence.length; i++) {
      const segmentIndex = this.sequence[i];
      
      // Send to tablets
      this.broadcastGameState({
        type: 'SEQUENCE_STEP',
        segmentIndex: segmentIndex,
        step: i + 1,
        totalSteps: this.sequence.length
      });
      
      // Highlight segment on projector
      this.triggerAnimation('HIGHLIGHT_SEGMENT', {
        segmentIndex: segmentIndex,
        highlightType: 'active',
        step: i + 1,
        totalSteps: this.sequence.length
      });

      await this.wait(this.sequenceDisplayTime);

      // Clear highlight on projector
      this.triggerAnimation('CLEAR_SEGMENT', {
        segmentIndex: segmentIndex
      });

      await this.wait(300); // Brief pause between segments
    }

    console.log('[MemoryJousting] Sequence display complete');
  }

  async collectSubmissions() {
    console.log('[MemoryJousting] Collecting submissions...');
    
    // Clear previous submissions
    this.playerSubmissions.forEach((value, key) => {
      this.playerSubmissions.set(key, null);
    });

    // Trigger countdown animation on projector
    this.triggerAnimation('RING_OF_FIRE_START', {
      duration: this.submissionTimeout
    });

    // Broadcast input prompt
    this.broadcastGameState({
      type: 'INPUT_PROMPT',
      message: 'Now tap the segments in the correct order!',
      sequenceLength: this.sequence.length,
      timeout: this.submissionTimeout,
      timeLimit: this.submissionTimeout
    });

    // Wait for submissions
    await this.wait(this.submissionTimeout);
    
    console.log('[MemoryJousting] Submission time ended');
  }

  handlePlayerInput(playerId, inputData) {
    const { type, sequence } = inputData;
    
    // Check if player is frozen by sabotage
    const breakPhase = this.sessionManager.breakPhaseManager;
    const activeSabotages = breakPhase.getActiveSabotages(playerId);
    const isFrozen = activeSabotages.some(s => s.type === 'FREEZE_PLAYER');
    
    if (isFrozen) {
      throw new Error('You are frozen and cannot submit!');
    }
    
    if (type === 'SEQUENCE_SUBMISSION' && sequence) {
      console.log(`[MemoryJousting] Player ${playerId} submitted sequence:`, sequence);
      this.playerSubmissions.set(playerId, sequence);
      
      // Send confirmation
      this.sendPrivateMessage(playerId, {
        type: 'SUBMISSION_RECEIVED',
        message: 'Sequence received!'
      });
    }
  }

  async showRoundResults() {
    console.log('[MemoryJousting] Calculating round results...');
    
    const results = [];
    const players = this.getPlayers();

    players.forEach(player => {
      const submission = this.playerSubmissions.get(player.id);
      const score = this.calculatePlayerScore(submission);
      
      // Add to total score
      const currentTotal = this.roundScores.get(player.id) || 0;
      this.roundScores.set(player.id, currentTotal + score);

      results.push({
        playerId: player.id,
        playerName: player.name,
        submission: submission,
        correct: this.arraysEqual(submission, this.sequence),
        score: score,
        totalScore: this.roundScores.get(player.id)
      });
    });

    // Sort by score
    results.sort((a, b) => b.totalScore - a.totalScore);

    // Broadcast results
    this.broadcastGameState({
      type: 'ROUND_RESULTS',
      round: this.currentRound,
      correctSequence: this.sequence,
      results: results
    });

    await this.wait(4000);
  }

  calculatePlayerScore(submission) {
    if (!submission || !Array.isArray(submission)) {
      return 0;
    }

    // Full match bonus
    if (this.arraysEqual(submission, this.sequence)) {
      return 100 + (this.sequence.length * 10); // Bonus for longer sequences
    }

    // Partial credit for correct positions
    let correct = 0;
    for (let i = 0; i < Math.min(submission.length, this.sequence.length); i++) {
      if (submission[i] === this.sequence[i]) {
        correct++;
      }
    }

    return correct * 10;
  }

  arraysEqual(arr1, arr2) {
    if (!arr1 || !arr2) return false;
    if (arr1.length !== arr2.length) return false;
    return arr1.every((val, index) => val === arr2[index]);
  }

  async endGame() {
    console.log('[MemoryJousting] Game ending...');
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
    console.log('[MemoryJousting] Game complete, notified session manager');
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
    // Coin distribution based on rank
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
        this.sessionManager.economyManager.awardCoins(result.playerId, coins, 'Memory Jousting performance');
      }
    });

    console.log('[MemoryJousting] Coins awarded:', results.map(r => ({ name: r.playerName, coins: r.coinsEarned })));
  }
}
