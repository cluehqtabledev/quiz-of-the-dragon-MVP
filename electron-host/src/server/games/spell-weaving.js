/**
 * Spell Weaving
 * Players must recreate magical patterns by tracing paths between segments
 * Each spell has a specific pattern that must be matched quickly and accurately
 */

import { IMiniGame } from './mini-game-interface.js';
import { MINIGAME_STATES, MINIGAME_IDS } from '../../../../shared/types.js';

export class SpellWeaving extends IMiniGame {
  constructor(sessionManager) {
    super(sessionManager, MINIGAME_IDS.SPELL_WEAVING, 'Spell Weaving', 10); // 10 minutes min
    
    this.maxSpells = 5; // 5 spells to cast
    this.currentSpell = 0;
    this.spellPattern = [];
    this.playerSubmissions = new Map();
    this.spellScores = new Map();
    this.submissionTimeout = 12000; // 12 seconds per spell
    
    // Predefined spell patterns (sequences of segments)
    this.spellLibrary = [
      { name: 'Fire Bolt', pattern: [0, 2, 4, 6], difficulty: 1 },
      { name: 'Ice Shield', pattern: [1, 3, 5, 7], difficulty: 1 },
      { name: 'Lightning Arc', pattern: [0, 3, 6, 1, 4], difficulty: 2 },
      { name: 'Earth Tremor', pattern: [0, 1, 2, 3, 4, 5], difficulty: 2 },
      { name: 'Wind Spiral', pattern: [0, 2, 4, 6, 0, 2, 4], difficulty: 3 },
      { name: 'Water Wave', pattern: [7, 6, 5, 4, 3, 2, 1], difficulty: 2 },
      { name: 'Shadow Step', pattern: [0, 4, 1, 5, 2, 6, 3, 7], difficulty: 3 },
      { name: 'Light Beam', pattern: [0, 7, 1, 6, 2], difficulty: 2 },
    ];
  }

  async initialize() {
    console.log('[SpellWeaving] Initializing...');
    this.transitionTo(MINIGAME_STATES.INIT);
    
    // Initialize player scores
    const players = this.getPlayers();
    players.forEach(player => {
      this.spellScores.set(player.id, 0);
    });

    this.transitionTo(MINIGAME_STATES.INSTRUCTIONS);
    console.log('[SpellWeaving] Initialized');
  }

  async start() {
    console.log('[SpellWeaving] Starting Spell Weaving...');
    
    // Send instructions
    this.broadcastGameState({
      type: 'INSTRUCTIONS',
      message: 'Trace the magical patterns shown! Follow the glowing path to cast powerful spells!',
      spellCount: this.maxSpells
    });

    await this.wait(5000);
    this.transitionTo(MINIGAME_STATES.READY);
    
    // Start first spell
    this.currentSpell = 1;
    await this.castSpell();
  }

  async castSpell() {
    console.log(`[SpellWeaving] Casting spell ${this.currentSpell}/${this.maxSpells}`);
    
    // Select a random spell from library
    const spell = this.spellLibrary[Math.floor(Math.random() * this.spellLibrary.length)];
    this.spellPattern = spell.pattern;
    
    console.log(`[SpellWeaving] Selected spell: ${spell.name}, pattern:`, spell.pattern);

    // Broadcast spell start
    this.broadcastGameState({
      type: 'SPELL_START',
      spellNumber: this.currentSpell,
      maxSpells: this.maxSpells,
      spellName: spell.name,
      difficulty: spell.difficulty,
      message: `Cast ${spell.name}!`
    });

    // Display pattern
    await this.displayPattern();

    // Collection phase
    await this.collectSubmissions();

    // Results
    await this.showSpellResults(spell);

    // Next spell or end
    if (this.currentSpell < this.maxSpells) {
      this.currentSpell++;
      await this.wait(2000);
      await this.castSpell();
    } else {
      await this.endGame();
    }
  }

  async displayPattern() {
    console.log('[SpellWeaving] Displaying pattern...');
    
    // Show the pattern twice for memorization
    for (let repeat = 0; repeat < 2; repeat++) {
      for (let i = 0; i < this.spellPattern.length; i++) {
        const segmentIndex = this.spellPattern[i];
        const nextSegmentIndex = this.spellPattern[i + 1];
        
        // Send to tablets
        this.broadcastGameState({
          type: 'PATTERN_STEP',
          segmentIndex: segmentIndex,
          step: i + 1,
          totalSteps: this.spellPattern.length,
          repeat: repeat + 1
        });
        
        // Highlight current segment on projector
        this.triggerAnimation('SPELL_NODE', {
          segmentIndex: segmentIndex,
          step: i + 1,
          totalSteps: this.spellPattern.length
        });

        // If there's a next segment, show connection on projector
        if (nextSegmentIndex !== undefined) {
          this.triggerAnimation('SPELL_CONNECTION', {
            fromSegment: segmentIndex,
            toSegment: nextSegmentIndex
          });
        }

        await this.wait(800);
      }

      await this.wait(500);

      // Clear pattern
      this.triggerAnimation('CLEAR_PATTERN', {});

      await this.wait(300);
    }

    console.log('[SpellWeaving] Pattern display complete');
  }

  async collectSubmissions() {
    console.log('[SpellWeaving] Collecting submissions...');
    
    // Clear previous submissions
    this.playerSubmissions.forEach((value, key) => {
      this.playerSubmissions.set(key, null);
    });

    // Trigger countdown animation on projector
    this.triggerAnimation('RING_OF_FIRE_START', {
      duration: this.submissionTimeout
    });

    // Notify tablets that pattern is complete and they can input
    this.broadcastGameState({
      type: 'PATTERN_COMPLETE',
      message: 'Now trace the pattern!',
      timeout: this.submissionTimeout,
      timeLimit: this.submissionTimeout
    });

    // Broadcast input prompt
    this.broadcastGameState({
      type: 'INPUT_PROMPT',
      message: 'Now trace the pattern yourself!',
      patternLength: this.spellPattern.length,
      timeout: this.submissionTimeout,
      timeLimit: this.submissionTimeout
    });

    // Wait for submissions
    await this.wait(this.submissionTimeout);
    
    console.log('[SpellWeaving] Submission time ended');
  }

  handlePlayerInput(playerId, inputData) {
    const { type, pattern } = inputData;
    
    // Check if player is frozen by sabotage
    const breakPhase = this.sessionManager.breakPhaseManager;
    const activeSabotages = breakPhase.getActiveSabotages(playerId);
    const isFrozen = activeSabotages.some(s => s.type === 'FREEZE_PLAYER');
    
    if (isFrozen) {
      throw new Error('You are frozen and cannot cast spells!');
    }
    
    if (type === 'PATTERN_SUBMISSION' && pattern) {
      console.log(`[SpellWeaving] Player ${playerId} submitted pattern:`, pattern);
      this.playerSubmissions.set(playerId, pattern);
      
      // Send confirmation
      this.sendPrivateMessage(playerId, {
        type: 'SUBMISSION_RECEIVED',
        message: 'Spell cast received!'
      });
    }
  }

  async showSpellResults(spell) {
    console.log('[SpellWeaving] Calculating spell results...');
    
    const results = [];
    const players = this.getPlayers();

    players.forEach(player => {
      const submission = this.playerSubmissions.get(player.id);
      const { score, accuracy } = this.calculatePatternScore(submission, spell.difficulty);
      
      // Add to total score
      const currentTotal = this.spellScores.get(player.id) || 0;
      this.spellScores.set(player.id, currentTotal + score);

      results.push({
        playerId: player.id,
        playerName: player.name,
        submission: submission,
        perfect: this.arraysEqual(submission, this.spellPattern),
        accuracy: accuracy,
        score: score,
        totalScore: this.spellScores.get(player.id)
      });
    });

    // Sort by score
    results.sort((a, b) => b.totalScore - a.totalScore);

    // Broadcast results
    this.broadcastGameState({
      type: 'SPELL_RESULTS',
      spellNumber: this.currentSpell,
      spellName: spell.name,
      correctPattern: this.spellPattern,
      results: results
    });

    await this.wait(4000);
  }

  calculatePatternScore(submission, difficulty) {
    if (!submission || !Array.isArray(submission)) {
      return { score: 0, accuracy: 0 };
    }

    // Perfect match bonus
    if (this.arraysEqual(submission, this.spellPattern)) {
      const baseScore = 100;
      const difficultyBonus = difficulty * 20;
      return { 
        score: baseScore + difficultyBonus,
        accuracy: 100
      };
    }

    // Partial credit for correct nodes in correct positions
    let correctNodes = 0;
    let correctSequence = 0;
    
    for (let i = 0; i < Math.min(submission.length, this.spellPattern.length); i++) {
      if (submission[i] === this.spellPattern[i]) {
        correctNodes++;
        // Bonus for maintaining correct sequence
        if (i > 0 && submission[i-1] === this.spellPattern[i-1]) {
          correctSequence++;
        }
      }
    }

    const accuracy = Math.round((correctNodes / this.spellPattern.length) * 100);
    const score = (correctNodes * 10) + (correctSequence * 5);

    return { score, accuracy };
  }

  arraysEqual(arr1, arr2) {
    if (!arr1 || !arr2) return false;
    if (arr1.length !== arr2.length) return false;
    return arr1.every((val, index) => val === arr2[index]);
  }

  async endGame() {
    console.log('[SpellWeaving] Game ending...');
    this.transitionTo(MINIGAME_STATES.RESULTS);

    const finalResults = this.calculateResults();
    
    // Award coins
    this.awardCoins(finalResults);

    // Broadcast final results
    this.broadcastGameState({
      type: 'FINAL_RESULTS',
      results: finalResults,
      message: 'Spell Weaving Complete!'
    });

    await this.wait(5000);
    this.transitionTo(MINIGAME_STATES.END);
    
    // Notify session manager
    this.sessionManager.onMiniGameComplete();
    console.log('[SpellWeaving] Game complete, notified session manager');
  }

  calculateResults() {
    const players = this.getPlayers();
    const results = [];

    players.forEach(player => {
      results.push({
        playerId: player.id,
        playerName: player.name,
        totalScore: this.spellScores.get(player.id) || 0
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
        this.sessionManager.economyManager.awardCoins(result.playerId, coins, 'Spell Weaving mastery');
      }
    });

    console.log('[SpellWeaving] Coins awarded:', results.map(r => ({ name: r.playerName, coins: r.coinsEarned })));
  }
}
