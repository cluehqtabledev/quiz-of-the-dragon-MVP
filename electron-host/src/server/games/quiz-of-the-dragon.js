/**
 * Quiz of the Dragon - Phase 4 Implementation
 * A mini-game where players answer numerical questions
 * The dragon burns incorrect segments, safe segment survives
 * 
 * Phase 4 Features:
 * - 6 questions maximum
 * - 20-second timer per question
 * - Answer Line visualization (min → max clockwise)
 * - Black Knight sees correct answer secretly
 * - Coin awards based on distance from correct answer
 * - Ring-of-fire countdown animation
 * - Dragon fire sweep animation
 */

import { IMiniGame } from './mini-game-interface.js';
import { MINIGAME_STATES, MINIGAME_IDS, ECONOMY_CONFIG } from '../../../../shared/types.js';
import { SERVER_EVENTS } from '../../../../shared/events.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export class QuizOfTheDragon extends IMiniGame {
  constructor(sessionManager) {
    super(sessionManager, MINIGAME_IDS.QUIZ_OF_THE_DRAGON, 'Quiz of the Dragon', 15);  // 15 min required
    
    this.maxQuestions = 8;  // Full 8 questions
    this.questionTimeLimit = 20000;  // 20 seconds
    this.questions = [];
    this.shuffledQuestions = [];
    this.currentQuestionData = null;
    this.questionTimer = null;
    this.questionStartTime = null;
  }

  // ============================================
  // LIFECYCLE METHODS
  // ============================================

  /**
   * Initialize game - load and shuffle questions
   */
  async initialize() {
    this.loadQuestions();
    this.shuffleQuestions();
    this.currentQuestion = 0;
    this.submissions.clear();
    this.results = [];
    this.transitionTo(MINIGAME_STATES.INIT);
    
    console.log(`[QOD] Initialized with ${this.maxQuestions} questions`);
  }

  /**
   * Start the game
   */
  async start() {
    // Transition through states
    this.transitionTo(MINIGAME_STATES.INSTRUCTIONS);
    
    // Wait 3 seconds for instructions, then go to ready
    await this.wait(3000);
    this.transitionTo(MINIGAME_STATES.READY);
    
    // Wait for all players to ready up (or auto-start after 5s)
    await this.wait(5000);
    
    // Start first question
    this.startQuestion();
  }

  /**
   * End the game
   */
  async end() {
    this.clearTimer(this.questionTimer);
    this.transitionTo(MINIGAME_STATES.END);
    
    // Calculate final results
    const finalResults = this.calculateFinalResults();
    
    // Award coins based on performance
    await this.awardCoins();
    
    // Notify session manager
    this.sessionManager.onMiniGameComplete();
    
    console.log('[QOD] Game ended');
  }

  // ============================================
  // QUESTION MANAGEMENT
  // ============================================

  /**
   * Load questions from JSON file
   */
  loadQuestions() {
    try {
      // Path: src/server/games/ up 3 levels to electron-host/, then into data/
      const questionsPath = path.join(__dirname, '../../../data/questions.json');
      const data = fs.readFileSync(questionsPath, 'utf8');
      const questions = JSON.parse(data);

      if (!Array.isArray(questions)) {
        throw new Error('Questions must be an array');
      }

      this.questions = questions;
      console.log(`[QOD] Loaded ${this.questions.length} questions`);
    } catch (error) {
      console.error('[QOD] Failed to load questions:', error);
      this.questions = [];
      throw error;
    }
  }

  /**
   * Shuffle questions using Fisher-Yates
   */
  shuffleQuestions() {
    const shuffled = [...this.questions];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    this.shuffledQuestions = shuffled.slice(0, this.maxQuestions);
  }

  /**
   * Start a question round
   */
  startQuestion() {
    if (this.currentQuestion >= this.maxQuestions) {
      this.end();
      return;
    }

    this.transitionTo(MINIGAME_STATES.QUESTION);
    this.currentQuestionData = this.shuffledQuestions[this.currentQuestion];
    this.submissions.clear();
    this.questionStartTime = Date.now();

    // Get break phase manager for hint checking
    const breakPhase = this.sessionManager.breakPhaseManager;

    // Send question to all players
    const players = this.getPlayers();
    players.forEach(player => {
      // Check if player has EXTRA_TIME hint
      const hasExtraTime = breakPhase.hasActiveHint(player.id, 'EXTRA_TIME');
      const timeLimit = hasExtraTime ? this.questionTimeLimit + 10000 : this.questionTimeLimit;
      
      // Base question data
      const questionData = {
        roundNumber: this.currentQuestion + 1,
        totalRounds: this.maxQuestions,
        question: {
          text: this.currentQuestionData.text,
          minValue: this.currentQuestionData.minValue,
          maxValue: this.currentQuestionData.maxValue,
          unit: this.currentQuestionData.unit
        },
        timeLimit
      };
      
      // Check if player has REVEAL_ANSWER hint
      if (breakPhase.hasActiveHint(player.id, 'REVEAL_ANSWER')) {
        questionData.hintRevealAnswer = this.currentQuestionData.correctAnswer;
        breakPhase.consumeHint(player.id, 'REVEAL_ANSWER');
      }
      
      // Check if player has ELIMINATE_WRONG hint
      if (breakPhase.hasActiveHint(player.id, 'ELIMINATE_WRONG')) {
        // For numerical questions, narrow the range
        const correctAnswer = this.currentQuestionData.correctAnswer;
        const range = this.currentQuestionData.maxValue - this.currentQuestionData.minValue;
        const narrowRange = range * 0.3; // Show 30% of range around answer
        questionData.question.hintMinValue = Math.max(this.currentQuestionData.minValue, correctAnswer - narrowRange / 2);
        questionData.question.hintMaxValue = Math.min(this.currentQuestionData.maxValue, correctAnswer + narrowRange / 2);
        breakPhase.consumeHint(player.id, 'ELIMINATE_WRONG');
      }
      
      // Consume EXTRA_TIME hint
      if (hasExtraTime) {
        breakPhase.consumeHint(player.id, 'EXTRA_TIME');
      }
      
      // Send to individual player
      this.sessionManager.sendToPlayer(player.id, SERVER_EVENTS.QUESTION_START, questionData);
    });

    // Send correct answer privately to Black Knight
    const blackKnightId = this.sessionManager.roleManager.getBlackKnightId();
    if (blackKnightId) {
      this.sendPrivateInfo(blackKnightId, {
        type: 'CORRECT_ANSWER',
        correctAnswer: this.currentQuestionData.correctAnswer,
        roundNumber: this.currentQuestion + 1
      });
    }

    // Start countdown timer (use base time for game flow)
    this.questionTimer = this.startTimer(this.questionTimeLimit, () => {
      this.handleQuestionTimeout();
    });

    // Trigger ring-of-fire countdown animation on projector
    this.triggerAnimation('RING_OF_FIRE_START', {
      duration: this.questionTimeLimit,
      questionNumber: this.currentQuestion + 1
    });

    console.log(`[QOD] Question ${this.currentQuestion + 1} started with ${this.questionTimeLimit}ms timer`);
  }

  /**
   * Handle question timeout
   */
  handleQuestionTimeout() {
    if (this.state !== MINIGAME_STATES.QUESTION) {
      return;
    }

    console.log('[QOD] Question timeout - auto-submitting');
    
    // Auto-submit zeros for players who didn't answer
    const players = this.getPlayers();
    players.forEach(player => {
      if (!this.submissions.has(player.id)) {
        this.submissions.set(player.id, {
          value: this.currentQuestionData.minValue,  // Default to min value
          timestamp: Date.now(),
          autoSubmitted: true
        });
      }
    });

    this.resolveQuestion();
  }

  // ============================================
  // PLAYER INTERACTION
  // ============================================

  /**
   * Handle player answer submission
   * @param {string} playerId
   * @param {Object} inputData - { value: number }
   */
  async handlePlayerInput(playerId, inputData) {
    if (this.state !== MINIGAME_STATES.QUESTION) {
      throw new Error('Cannot submit answer: not in QUESTION state');
    }

    const player = this.getPlayer(playerId);
    if (!player) {
      throw new Error('Player not found');
    }

    // Check if player is frozen by sabotage
    const breakPhase = this.sessionManager.breakPhaseManager;
    const activeSabotages = breakPhase.getActiveSabotages(playerId);
    const isFrozen = activeSabotages.some(s => s.type === 'FREEZE_PLAYER');
    
    if (isFrozen) {
      throw new Error('You are frozen and cannot submit!');
    }

    const { value } = inputData;

    // Validate answer is within range
    if (value < this.currentQuestionData.minValue || value > this.currentQuestionData.maxValue) {
      throw new Error(`Answer must be between ${this.currentQuestionData.minValue} and ${this.currentQuestionData.maxValue}`);
    }

    // Store submission
    this.submissions.set(playerId, {
      value,
      timestamp: Date.now(),
      autoSubmitted: false
    });

    console.log(`[QOD] ${player.name} submitted: ${value}`);

    // Broadcast submission update
    this.broadcastState();

    // Check if all players submitted
    const allSubmitted = this.submissions.size === this.getPlayers().length;
    if (allSubmitted) {
      // Clear timer and resolve immediately
      this.clearTimer(this.questionTimer);
      await this.wait(1000);  // Brief delay
      this.resolveQuestion();
    }
  }

  // ============================================
  // RESULTS CALCULATION
  // ============================================

  /**
   * Resolve question and calculate results
   */
  async resolveQuestion() {
    if (this.state !== MINIGAME_STATES.QUESTION) {
      return;
    }

    this.transitionTo(MINIGAME_STATES.RESOLUTION);
    this.clearTimer(this.questionTimer);

    // Apply SWAP_ANSWER sabotages before calculating results
    this.applySwapAnswerSabotages();

    const correctAnswer = this.currentQuestionData.correctAnswer;
    const minValue = this.currentQuestionData.minValue;
    const maxValue = this.currentQuestionData.maxValue;

    // Calculate results using segment-based logic
    const roundResults = await this.calculateResults();

    // Store results
    this.results.push({
      questionNumber: this.currentQuestion + 1,
      question: this.currentQuestionData.text,
      correctAnswer,
      results: roundResults
    });

    // Calculate safe segment for animation
    const safeSegment = this.calculateSafeSegment(correctAnswer, minValue, maxValue, 8);

    // Broadcast results with answer line data
    this.broadcast(SERVER_EVENTS.ROUND_RESULTS, {
      questionNumber: this.currentQuestion + 1,
      correctAnswer,
      minValue,
      maxValue,
      safeSegment,
      results: roundResults,
      submissions: Array.from(this.submissions.entries())
    });

    // Send PEEK_OTHERS data to players who have the hint
    this.applyPeekOthersHint(roundResults);

    // Trigger dragon fire sweep animation
    this.triggerAnimation('DRAGON_FIRE_SWEEP', {
      correctAnswer,
      minValue,
      maxValue,
      safeSegmentIndex: safeSegment.index,
      playerCount: this.getPlayers().length,
      submissions: Array.from(this.submissions.entries())
    });

    // Wait for animation and display
    await this.wait(5000);

    // Move to next question or end
    this.currentQuestion++;

















    
    if (this.currentQuestion < this.maxQuestions) {
      this.startQuestion();
    } else {
      this.end();
    }
  }

  /**
   * Calculate results for current round
   */
  async calculateResults() {
    const correctAnswer = this.currentQuestionData.correctAnswer;
    const minValue = this.currentQuestionData.minValue;
    const maxValue = this.currentQuestionData.maxValue;
    const playerCount = this.getPlayers().length;

    // Calculate safe segment (8 segments, not based on player count)
    const safeSegment = this.calculateSafeSegment(correctAnswer, minValue, maxValue, 8);

    const results = [];

    this.submissions.forEach((submission, playerId) => {
      const player = this.getPlayer(playerId);
      const isSafe = this.isValueInSegment(submission.value, safeSegment);
      const distance = Math.abs(submission.value - correctAnswer);
      const distancePercentage = (distance / (maxValue - minValue)) * 100;

      results.push({
        playerId: player.id,
        playerName: player.name,
        submittedValue: submission.value,
        correctAnswer,
        isSafe,
        distance,
        distancePercentage: distancePercentage.toFixed(1),
        // For answer line positioning
        positionPercentage: ((submission.value - minValue) / (maxValue - minValue)) * 100
      });
    });

    return results;
  }

  /**
   * Calculate safe segment containing correct answer
   * Divides range into 8 equal segments (for 8-player Round Table)
   */
  calculateSafeSegment(correctAnswer, minValue, maxValue, segmentCount = 8) {
    const range = maxValue - minValue;
    const segmentSize = range / segmentCount;

    for (let i = 0; i < segmentCount; i++) {
      const segmentMin = minValue + (i * segmentSize);
      const segmentMax = minValue + ((i + 1) * segmentSize);

      if (correctAnswer >= segmentMin && correctAnswer <= segmentMax) {
        return {
          index: i,
          min: segmentMin,
          max: segmentMax
        };
      }
    }

    // Fallback
    return {
      index: 0,
      min: minValue,
      max: minValue + segmentSize
    };
  }

  /**
   * Check if value is in segment
   */
  isValueInSegment(value, segment) {
    return value >= segment.min && value <= segment.max;
  }

  /**
   * Calculate final results
   */
  calculateFinalResults() {
    // Aggregate player performance
    const playerStats = new Map();

    this.results.forEach(roundResult => {
      roundResult.results.forEach(playerResult => {
        if (!playerStats.has(playerResult.playerId)) {
          playerStats.set(playerResult.playerId, {
            playerId: playerResult.playerId,
            playerName: playerResult.playerName,
            correctAnswers: 0,
            totalDistance: 0
          });
        }

        const stats = playerStats.get(playerResult.playerId);
        if (playerResult.isSafe) {
          stats.correctAnswers++;
        }
        stats.totalDistance += playerResult.distance;
      });
    });

    return Array.from(playerStats.values()).sort((a, b) => {
      // Sort by correct answers first, then by total distance
      if (b.correctAnswers !== a.correctAnswers) {
        return b.correctAnswers - a.correctAnswers;
      }
      return a.totalDistance - b.totalDistance;
    });
  }

  // ============================================
  // COIN AWARDS
  // ============================================

  /**
   * Award coins based on performance
   * Uses stone position system from QOD spec
   */
  async awardCoins() {
    const finalResults = this.calculateFinalResults();

    finalResults.forEach((playerStats, index) => {
      // Award coins based on ranking (stone position)
      let coinAmount = 0;
      
      switch (index) {
        case 0:  // 1st place - Center stone
          coinAmount = ECONOMY_CONFIG.QOD_STONE_REWARDS.CENTER;
          break;
        case 1:  // 2nd place - Stone 5
          coinAmount = ECONOMY_CONFIG.QOD_STONE_REWARDS[5];
          break;
        case 2:  // 3rd place - Stone 4
          coinAmount = ECONOMY_CONFIG.QOD_STONE_REWARDS[4];
          break;
        case 3:  // 4th place - Stone 3
          coinAmount = ECONOMY_CONFIG.QOD_STONE_REWARDS[3];
          break;
        case 4:  // 5th place - Stone 2
          coinAmount = ECONOMY_CONFIG.QOD_STONE_REWARDS[2];
          break;
        default:  // 6th+ place - Stone 1
          coinAmount = ECONOMY_CONFIG.QOD_STONE_REWARDS[1];
      }

      this.awardCoinsToPlayer(
        playerStats.playerId,
        coinAmount,
        `Quiz of the Dragon - Rank ${index + 1}`
      );

      console.log(`[QOD] ${playerStats.playerName} awarded ${coinAmount} coins (rank ${index + 1})`);
    });

    // Apply STEAL_COINS sabotages after coin awards
    this.applyStealCoinsSabotages();
  }

  /**
   * Apply SWAP_ANSWER sabotages before resolution
   */
  applySwapAnswerSabotages() {
    const breakPhase = this.sessionManager.breakPhaseManager;
    const allPlayers = this.getPlayers();

    allPlayers.forEach(player => {
      const sabotages = breakPhase.getActiveSabotages(player.id);
      const swapSabotage = sabotages.find(s => s.type === 'SWAP_ANSWER');

      if (swapSabotage && swapSabotage.target) {
        const attackerSubmission = this.submissions.get(player.id);
        const targetSubmission = this.submissions.get(swapSabotage.target);

        if (attackerSubmission && targetSubmission) {
          // Swap the answers
          this.submissions.set(player.id, targetSubmission);
          this.submissions.set(swapSabotage.target, attackerSubmission);

          console.log(`[QOD] SWAP_ANSWER: ${player.name} swapped answers with target`);

          // Notify players privately
          this.sessionManager.sendPrivate(player.id, SERVER_EVENTS.PRIVATE_INFO, {
            message: 'Your SWAP_ANSWER sabotage was activated!',
            detail: 'Answers have been swapped'
          });

          // Consume sabotage
          breakPhase.consumeSabotage(player.id, 'SWAP_ANSWER');
        }
      }
    });
  }

  /**
   * Apply STEAL_COINS sabotages after coin awards
   */
  applyStealCoinsSabotages() {
    const breakPhase = this.sessionManager.breakPhaseManager;
    const economyManager = this.sessionManager.economyManager;
    const allPlayers = this.getPlayers();

    allPlayers.forEach(player => {
      const sabotages = breakPhase.getActiveSabotages(player.id);
      const stealSabotage = sabotages.find(s => s.type === 'STEAL_COINS');

      if (stealSabotage && stealSabotage.target) {
        const stealAmount = 25;
        const targetBalance = economyManager.getPlayerBalance(stealSabotage.target);

        if (targetBalance >= stealAmount) {
          // Transfer coins from target to attacker
          economyManager.spendCoins(stealSabotage.target, stealAmount, 'Coins stolen by sabotage');
          economyManager.awardCoins(player.id, stealAmount, 'Stolen from another player', false);

          console.log(`[QOD] STEAL_COINS: ${player.name} stole ${stealAmount} coins from target`);

          // Notify players
          this.sessionManager.sendPrivate(player.id, SERVER_EVENTS.PRIVATE_INFO, {
            message: `You stole ${stealAmount} coins!`,
            detail: 'STEAL_COINS sabotage successful'
          });

          this.sessionManager.sendPrivate(stealSabotage.target, SERVER_EVENTS.PRIVATE_INFO, {
            message: `${stealAmount} coins were stolen from you!`,
            detail: 'You were hit by STEAL_COINS sabotage'
          });

          // Consume sabotage
          breakPhase.consumeSabotage(player.id, 'STEAL_COINS');
        }
      }
    });
  }

  /**
   * Apply PEEK_OTHERS hint - send other players' answers privately
   */
  applyPeekOthersHint(roundResults) {
    const breakPhase = this.sessionManager.breakPhaseManager;
    const allPlayers = this.getPlayers();

    allPlayers.forEach(player => {
      if (breakPhase.hasActiveHint(player.id, 'PEEK_OTHERS')) {
        // Get other players' submissions
        const otherSubmissions = roundResults
          .filter(r => r.playerId !== player.id)
          .map(r => ({
            playerName: this.getPlayer(r.playerId)?.name || 'Unknown',
            submittedValue: r.submittedValue
          }));

        // Send privately
        this.sessionManager.sendPrivate(player.id, SERVER_EVENTS.PRIVATE_INFO, {
          message: 'PEEK_OTHERS activated! Here are other players\' answers:',
          detail: 'Other submissions',
          data: otherSubmissions
        });

        console.log(`[QOD] PEEK_OTHERS: ${player.name} can see other players' submissions`);

        // Consume hint
        breakPhase.consumeHint(player.id, 'PEEK_OTHERS');
      }
    });
  }

  // ============================================
  // HELPER METHODS
  // ============================================

  /**
   * Broadcast game state update
   */
  broadcast(event, data) {
    this.sessionManager.broadcast(event, data);
  }

  /**
   * Wait for specified duration
   */
  wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Get remaining time for current question
   */
  getRemainingTime() {
    if (!this.questionStartTime) return 0;
    const elapsed = Date.now() - this.questionStartTime;
    return Math.max(0, this.questionTimeLimit - elapsed);
  }

  /**
   * Get game state for broadcasting
   */
  getState() {
    return {
      ...super.getState(),
      currentQuestionData: this.currentQuestionData ? {
        text: this.currentQuestionData.text,
        minValue: this.currentQuestionData.minValue,
        maxValue: this.currentQuestionData.maxValue,
        unit: this.currentQuestionData.unit
      } : null,
      remainingTime: this.getRemainingTime(),
      submissionCount: this.submissions.size,
      totalPlayers: this.getPlayers().length
    };
  }
}
