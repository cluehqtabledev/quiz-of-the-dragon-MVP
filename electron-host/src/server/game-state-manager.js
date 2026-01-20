/**
 * Game State Manager
 * Authoritative game state for Phase 1 MVP
 * Handles all game logic, state transitions, and result calculations
 */

import { GAME_STATES, GAME_CONFIG } from '../../../shared/game-constants.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export class GameStateManager {
  constructor() {
    this.state = GAME_STATES.IDLE;
    this.players = new Map();  // playerId -> player object
    this.currentRound = 0;
    this.totalRounds = GAME_CONFIG.TOTAL_ROUNDS;
    this.questions = [];
    this.shuffledQuestions = [];  // Randomized questions for current game
    this.currentQuestion = null;
    this.submissions = new Map();  // playerId -> submitted value
    this.roundHistory = [];  // Array of round results
    this.questionTimer = null;  // Timer for auto-progression
    this.questionStartTime = null;  // Track when question started
    this.loadQuestions();
  }

  /**
   * Load questions from JSON file
   */
  loadQuestions() {
    try {
      const questionsPath = path.join(__dirname, '../../data/questions.json');
      const data = fs.readFileSync(questionsPath, 'utf8');
      const questions = JSON.parse(data);

      // Validate questions structure
      if (!Array.isArray(questions)) {
        throw new Error('Questions must be an array');
      }

      questions.forEach((q, index) => {
        if (!q.text || typeof q.text !== 'string') {
          throw new Error(`Question ${index + 1}: missing or invalid text`);
        }
        if (typeof q.minValue !== 'number' || typeof q.maxValue !== 'number') {
          throw new Error(`Question ${index + 1}: invalid minValue or maxValue`);
        }
        if (q.minValue >= q.maxValue) {
          throw new Error(`Question ${index + 1}: minValue must be less than maxValue`);
        }
        if (typeof q.correctAnswer !== 'number') {
          throw new Error(`Question ${index + 1}: invalid correctAnswer`);
        }
        if (q.correctAnswer < q.minValue || q.correctAnswer > q.maxValue) {
          throw new Error(`Question ${index + 1}: correctAnswer must be within range`);
        }
      });

      this.questions = questions;
      console.log(`Loaded and validated ${this.questions.length} questions`);
    } catch (error) {
      console.error('Failed to load questions:', error);
      this.questions = [];
      throw error;  // Re-throw to notify about critical failure
    }
  }

  /**
   * Shuffle array using Fisher-Yates algorithm
   */
  shuffleArray(array) {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }

  /**
   * Start a new game session
   */
  startSession() {
    if (this.state !== GAME_STATES.IDLE) {
      throw new Error('Cannot start session: game already in progress');
    }
    
    this.state = GAME_STATES.LOBBY;
    this.currentRound = 0;
    this.roundHistory = [];
    
    // Shuffle questions for this session
    this.shuffledQuestions = this.shuffleArray(this.questions);
    
    console.log('Session started - now in LOBBY');
    return this.getGameState();
  }

  /**
   * Sanitize player name
   */
  sanitizePlayerName(name) {
    // Remove any HTML tags
    let sanitized = name.replace(/<[^>]*>/g, '');
    // Remove special characters except letters, numbers, spaces, underscores
    sanitized = sanitized.replace(/[^a-zA-Z0-9\s_-]/g, '');
    // Trim and limit length
    sanitized = sanitized.trim().substring(0, 20);
    return sanitized;
  }

  /**
   * Add a player to the session
   */
  addPlayer(playerName, deviceId) {
    // Sanitize input
    const sanitizedName = this.sanitizePlayerName(playerName);
    
    if (!sanitizedName || sanitizedName.length === 0) {
      throw new Error('Invalid player name');
    }
    
    // Enforce max players
    const connectedPlayers = Array.from(this.players.values()).filter(p => p.connected);
    if (connectedPlayers.length >= GAME_CONFIG.MAX_PLAYERS) {
      throw new Error(`Maximum ${GAME_CONFIG.MAX_PLAYERS} players allowed`);
    }

    // Handle duplicate names by appending a number
    let finalName = sanitizedName;
    let counter = 2;
    while (Array.from(this.players.values()).some(p => p.name === finalName && p.connected)) {
      finalName = `${sanitizedName}_${counter}`;
      counter++;
    }

    const playerId = `player_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    const player = {
      id: playerId,
      name: finalName,
      deviceId: deviceId,
      connected: true,
      submitted: false,
      roundsSurvived: 0,
      isAlive: true  // Track if player is still in the game
    };

    this.players.set(playerId, player);
    console.log(`Player added: ${finalName} (${playerId})`);
    return { playerId, playerName: finalName };
  }

  /**
   * Remove a player from the session
   */
  removePlayer(playerId) {
    const player = this.players.get(playerId);
    if (player) {
      player.connected = false;
      console.log(`Player disconnected: ${player.name}`);
    }
  }

  /**
   * Start the game (transition from LOBBY to first QUESTION)
   */
  startGame() {
    if (this.state !== GAME_STATES.LOBBY) {
      throw new Error('Cannot start game: not in LOBBY state');
    }

    const connectedPlayers = Array.from(this.players.values()).filter(p => p.connected);
    if (connectedPlayers.length < GAME_CONFIG.MIN_PLAYERS) {
      throw new Error(`Need at least ${GAME_CONFIG.MIN_PLAYERS} players to start`);
    }

    this.currentRound = 1;
    this.state = GAME_STATES.QUESTION;
    this.currentQuestion = this.getQuestionForRound(this.currentRound);
    this.submissions.clear();
    
    // Reset submitted flags and set all players as alive
    this.players.forEach(player => {
      player.submitted = false;
      player.isAlive = true;
      player.roundsSurvived = 0;
    });

    // Start countdown timer
    this.startQuestionTimer();

    console.log(`Game started - Round ${this.currentRound}`);
    return this.getCurrentQuestion();
  }

  /**
   * Start countdown timer for current question
   */
  startQuestionTimer() {
    this.clearQuestionTimer();
    this.questionStartTime = Date.now();

    if (GAME_CONFIG.AUTO_PROGRESS_ENABLED && GAME_CONFIG.QUESTION_TIME_LIMIT) {
      this.questionTimer = setTimeout(() => {
        console.log('Question time expired - auto-resolving');
        this.resolveRound();
        
        // Broadcast timeout event
        if (this.onTimeout) {
          this.onTimeout();
        }
      }, GAME_CONFIG.QUESTION_TIME_LIMIT);
    }
  }

  /**
   * Clear question timer
   */
  clearQuestionTimer() {
    if (this.questionTimer) {
      clearTimeout(this.questionTimer);
      this.questionTimer = null;
    }
  }

  /**
   * Get remaining time for current question
   */
  getRemainingTime() {
    if (!GAME_CONFIG.QUESTION_TIME_LIMIT || !this.questionStartTime) {
      return null;
    }
    const elapsed = Date.now() - this.questionStartTime;
    const remaining = Math.max(0, GAME_CONFIG.QUESTION_TIME_LIMIT - elapsed);
    return remaining;
  }

  /**
   * Get question for a specific round
   */
  getQuestionForRound(roundNumber) {
    if (roundNumber <= 0 || roundNumber > this.shuffledQuestions.length) {
      return null;
    }
    return this.shuffledQuestions[roundNumber - 1];
  }

  /**
   * Submit a player's answer
   */
  submitAnswer(playerId, value, timestamp) {
    if (this.state !== GAME_STATES.QUESTION) {
      throw new Error('Cannot submit answer: not in QUESTION state');
    }

    const player = this.players.get(playerId);
    if (!player) {
      throw new Error('Player not found');
    }

    // Prevent eliminated players from submitting
    if (!player.isAlive) {
      throw new Error('Eliminated players cannot submit answers');
    }

    // Validate answer is within question range
    if (!this.currentQuestion) {
      throw new Error('No active question');
    }

    if (value < this.currentQuestion.minValue || value > this.currentQuestion.maxValue) {
      throw new Error(`Answer must be between ${this.currentQuestion.minValue} and ${this.currentQuestion.maxValue}`);
    }

    this.submissions.set(playerId, {
      value: value,
      timestamp: timestamp
    });

    player.submitted = true;
    console.log(`Answer submitted: ${player.name} = ${value}`);

    return this.getGameState();
  }

  /**
   * Check if all connected players have submitted
   */
  allPlayersSubmitted() {
    const connectedPlayers = Array.from(this.players.values()).filter(p => p.connected);
    return connectedPlayers.every(p => p.submitted);
  }

  /**
   * Resolve the current round and calculate results
   */
  resolveRound() {
    if (this.state !== GAME_STATES.QUESTION) {
      throw new Error('Cannot resolve: not in QUESTION state');
    }

    // Clear timer
    this.clearQuestionTimer();

    this.state = GAME_STATES.RESOLUTION;

    const correctAnswer = this.currentQuestion.correctAnswer;
    const minValue = this.currentQuestion.minValue;
    const maxValue = this.currentQuestion.maxValue;

    // Calculate safe segment based on wedge division
    const safeSegment = this.calculateSafeSegment(
      correctAnswer,
      minValue,
      maxValue,
      this.players.size
    );

    // Evaluate each submission
    const results = [];
    this.submissions.forEach((submission, playerId) => {
      const player = this.players.get(playerId);
      const isSafe = this.isValueInSegment(submission.value, safeSegment);

      results.push({
        playerId: player.id,
        playerName: player.name,
        submittedValue: submission.value,
        isSafe: isSafe
      });

      if (isSafe) {
        player.roundsSurvived++;
      } else {
        player.isAlive = false;  // Mark player as eliminated
      }
    });

    // Mark players who didn't submit as eliminated
    this.players.forEach(player => {
      if (player.connected && player.isAlive && !this.submissions.has(player.id)) {
        player.isAlive = false;
      }
    });

    // Store round history
    this.roundHistory.push({
      roundNumber: this.currentRound,
      question: this.currentQuestion.text,
      correctAnswer: correctAnswer,
      safeSegment: safeSegment,
      results: results
    });

    console.log(`Round ${this.currentRound} resolved. Safe segment: ${safeSegment.min} - ${safeSegment.max}`);

    // Auto-progress after display time
    if (GAME_CONFIG.AUTO_PROGRESS_ENABLED) {
      setTimeout(() => {
        if (this.state === GAME_STATES.RESOLUTION && this.onAutoProgress) {
          this.onAutoProgress();
        }
      }, GAME_CONFIG.RESOLUTION_DISPLAY_TIME);
    }

    return {
      correctAnswer,
      safeSegment,
      results
    };
  }

  /**
   * Calculate the safe segment (wedge containing correct answer)
   * Divides the range into equal wedges based on player count
   */
  calculateSafeSegment(correctAnswer, minValue, maxValue, playerCount) {
    const range = maxValue - minValue;
    const segmentSize = range / playerCount;

    // Find which segment contains the correct answer
    for (let i = 0; i < playerCount; i++) {
      const segmentMin = minValue + (i * segmentSize);
      const segmentMax = minValue + ((i + 1) * segmentSize);

      if (correctAnswer >= segmentMin && correctAnswer <= segmentMax) {
        return {
          min: segmentMin,
          max: segmentMax
        };
      }
    }

    // Fallback (shouldn't happen if correct answer is within range)
    return {
      min: minValue,
      max: minValue + segmentSize
    };
  }

  /**
   * Check if a value falls within a segment
   */
  isValueInSegment(value, segment) {
    return value >= segment.min && value <= segment.max;
  }

  /**
   * Continue to next round or end game
   */
  continueGame() {
    if (this.state !== GAME_STATES.RESOLUTION) {
      throw new Error('Cannot continue: not in RESOLUTION state');
    }

    if (this.currentRound >= this.totalRounds) {
      // Game is over
      this.state = GAME_STATES.RESULTS;
      return this.getFinalResults();
    } else {
      // Start next round
      this.currentRound++;
      this.state = GAME_STATES.QUESTION;
      this.currentQuestion = this.getQuestionForRound(this.currentRound);
      this.submissions.clear();

      // Reset submitted flags (but keep isAlive status)
      this.players.forEach(player => {
        player.submitted = false;
      });

      // Start timer for new question
      this.startQuestionTimer();

      console.log(`Starting round ${this.currentRound}`);
      return this.getCurrentQuestion();
    }
  }

  /**
   * Get final results
   */
  getFinalResults() {
    const finalStandings = Array.from(this.players.values())
      .map(player => ({
        playerId: player.id,
        playerName: player.name,
        roundsSurvived: player.roundsSurvived
      }))
      .sort((a, b) => b.roundsSurvived - a.roundsSurvived);

    return { finalStandings };
  }

  /**
   * End the session and return to IDLE
   */
  endSession() {
    this.clearQuestionTimer();
    this.state = GAME_STATES.IDLE;
    this.players.clear();
    this.submissions.clear();
    this.currentRound = 0;
    this.currentQuestion = null;
    this.shuffledQuestions = [];
    
    // Optional: Save session data to JSON
    this.saveSessionData();
    
    console.log('Session ended');
    return this.getGameState();
  }

  /**
   * Save session data to JSON file (optional)
   */
  saveSessionData() {
    if (this.roundHistory.length === 0) return;

    const sessionData = {
      timestamp: new Date().toISOString(),
      totalRounds: this.totalRounds,
      rounds: this.roundHistory
    };

    try {
      const dataDir = path.join(__dirname, '../../data');
      const filename = `session_${Date.now()}.json`;
      const filepath = path.join(dataDir, filename);
      
      fs.writeFileSync(filepath, JSON.stringify(sessionData, null, 2));
      console.log(`Session data saved to ${filename}`);
    } catch (error) {
      console.error('Failed to save session data:', error);
    }
  }

  /**
   * Get current game state snapshot
   */
  getGameState() {
    return {
      state: this.state,
      players: Array.from(this.players.values()).map(p => ({
        id: p.id,
        name: p.name,
        connected: p.connected,
        submitted: p.submitted
      })),
      currentRound: this.currentRound,
      totalRounds: this.totalRounds
    };
  }

  /**
   * Get current question data
   */
  getCurrentQuestion() {
    if (!this.currentQuestion) return null;

    return {
      roundNumber: this.currentRound,
      question: {
        text: this.currentQuestion.text,
        minValue: this.currentQuestion.minValue,
        maxValue: this.currentQuestion.maxValue,
        unit: this.currentQuestion.unit
      },
      timeLimit: GAME_CONFIG.QUESTION_TIME_LIMIT,
      remainingTime: this.getRemainingTime()
    };
  }
}
