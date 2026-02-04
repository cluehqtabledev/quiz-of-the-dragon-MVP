/**
 * Session Manager
 * Main orchestrator for Round Table game sessions
 * Manages session lifecycle, mini-game selection, and state transitions
 */

import { SESSION_STATES, SESSION_CONFIG } from '../../../shared/types.js';
import { SERVER_EVENTS } from '../../../shared/events.js';
import { RoleManager } from './systems/role-manager.js';
import { EconomyManager } from './systems/economy-manager.js';
import { BreakPhaseManager } from './systems/break-phase-manager.js';
import { SessionHistoryManager } from './systems/session-history-manager.js';
import { LeaderboardManager } from './systems/leaderboard-manager.js';

export class SessionManager {
  constructor(websocketServer) {
    this.wsServer = websocketServer;
    this.state = SESSION_STATES.IDLE;
    
    // Initialize subsystems
    this.roleManager = new RoleManager(this);
    this.economyManager = new EconomyManager(this);
    this.breakPhaseManager = new BreakPhaseManager(this);
    this.sessionHistory = new SessionHistoryManager();
    this.leaderboard = new LeaderboardManager();
    
    // Session tracking
    this.players = new Map();  // playerId -> player object
    this.sessionStartTime = null;
    this.sessionElapsedTime = 0;  // minutes
    this.totalSessionTime = SESSION_CONFIG.TOTAL_TIME;  // minutes
    
    // Mini-game management
    this.availableGames = new Map();  // gameId -> game instance
    this.completedGames = [];
    this.currentMiniGame = null;
    this.gameHistory = [];
  }

  // ============================================
  // SESSION LIFECYCLE
  // ============================================

  /**
   * Start new session
   */
  startSession() {
    if (this.state !== SESSION_STATES.IDLE) {
      throw new Error('Cannot start session: session already active');
    }

    this.state = SESSION_STATES.LOBBY;
    this.sessionStartTime = Date.now();
    this.sessionElapsedTime = 0;
    this.completedGames = [];
    this.gameHistory = [];

    // Start session history tracking
    this.sessionHistory.startSession({
      players: this.players
    });

    this.broadcastSessionState();
    console.log('[SessionManager] Session started - LOBBY');
  }

  /**
   * Begin game after players ready
   */
  async beginGame() {
    if (this.state !== SESSION_STATES.LOBBY) {
      throw new Error('Cannot begin game: not in LOBBY state');
    }

    const playerIds = Array.from(this.players.keys());
    if (playerIds.length < SESSION_CONFIG.MIN_PLAYERS) {
      throw new Error(`Need at least ${SESSION_CONFIG.MIN_PLAYERS} players to begin`);
    }

    // Assign player roles
    this.transitionTo(SESSION_STATES.ROLE_ASSIGNMENT);
    this.roleManager.assignRoles(playerIds);
    this.roleManager.sendRoleReveals();

    // Initialize economy
    this.economyManager.initialize(playerIds);

    console.log('[SessionManager] Game begun - roles assigned, starting first game in 5 seconds...');

    // Wait for role acceptance, then start first game
    setTimeout(() => {
      console.log('[SessionManager] Role reveal delay complete, starting first mini-game...');
      this.startNextMiniGame();
    }, 5000);  // 5 second delay for role reveals
  }

  /**
   * Start next mini-game
   */
  async startNextMiniGame() {
    // Calculate remaining time
    const elapsed = (Date.now() - this.sessionStartTime) / 60000;  // minutes
    this.sessionElapsedTime = elapsed;
    const remainingTime = this.totalSessionTime - elapsed;

    console.log(`[SessionManager] Remaining session time: ${remainingTime.toFixed(1)} minutes`);

    // Check if session should end
    if (remainingTime < 5) {  // Less than 5 minutes left
      this.endSession();
      return;
    }

    // Select next game based on remaining time
    const nextGame = this.selectNextGame(remainingTime);
    if (!nextGame) {
      console.log('[SessionManager] No suitable game found, ending session');
      this.endSession();
      return;
    }

    // Start the game
    this.currentMiniGame = nextGame;
    this.transitionTo(SESSION_STATES.MINIGAME_ACTIVE);

    console.log(`[SessionManager] ===== STARTING GAME: ${nextGame.name} =====`);
    console.log(`[SessionManager] Broadcasting MINIGAME_START event...`);
    
    // Broadcast BEFORE starting so tablets receive it
    this.broadcastMiniGameStart(nextGame.getMetadata());

    try {
      console.log(`[SessionManager] Initializing ${nextGame.name}...`);
      await nextGame.initialize();
      
      console.log(`[SessionManager] Starting ${nextGame.name}...`);
      await nextGame.start();
      
      console.log(`[SessionManager] Successfully started: ${nextGame.name}`);
      console.log(`[SessionManager] =========================================`);
    } catch (error) {
      console.error('[SessionManager] ===== ERROR STARTING GAME =====');
      console.error('[SessionManager] Game:', nextGame.name);
      console.error('[SessionManager] Error:', error);
      console.error('[SessionManager] Stack:', error.stack);
      console.error('[SessionManager] ================================');
      this.onMiniGameComplete();
    }
  }

  /**
   * Handle mini-game completion
   */
  onMiniGameComplete() {
    if (!this.currentMiniGame) {
      console.log('[SessionManager] onMiniGameComplete called but no current game');
      return;
    }

    const gameId = this.currentMiniGame.id;
    const gameName = this.currentMiniGame.name;
    
    console.log(`[SessionManager] ===== GAME COMPLETION =====`);
    console.log(`[SessionManager] Completed game: ${gameName} (${gameId})`);
    console.log(`[SessionManager] Completed games before adding: [${this.completedGames.join(', ')}]`);
    
    this.completedGames.push(gameId);
    
    console.log(`[SessionManager] Completed games after adding: [${this.completedGames.join(', ')}]`);
    console.log(`[SessionManager] ============================`);
    
    this.gameHistory.push({
      gameId,
      gameName: gameName,
      timestamp: Date.now(),
      elapsedTime: this.sessionElapsedTime
    });

    this.broadcast(SERVER_EVENTS.MINIGAME_END, {
      gameId,
      gameName,
      bankTotal: this.economyManager.getBankTotal()
    });

    console.log(`[SessionManager] Mini-game completed: ${gameName}`);
    this.currentMiniGame = null;

    // Start break phase
    this.transitionTo(SESSION_STATES.BREAK);
    this.breakPhaseManager.start();
  }

  /**
   * Handle break phase completion
   */
  onBreakComplete() {
    console.log('[SessionManager] ===== BREAK COMPLETE =====');
    console.log('[SessionManager] Starting next mini-game after break');
    console.log('[SessionManager] Current completed games:', this.completedGames);
    console.log('[SessionManager] Available games:', Array.from(this.availableGames.keys()));
    
    // Broadcast that break is ending
    this.broadcast(SERVER_EVENTS.BREAK_END, {
      message: 'Break complete, starting next game...'
    });
    
    console.log('[SessionManager] Waiting 2 seconds before starting next game...');
    
    // Longer delay to ensure break end message is received and processed
    setTimeout(() => {
      console.log('[SessionManager] Delay complete, calling startNextMiniGame()');
      this.startNextMiniGame();
    }, 2000);
  }

  /**
   * End session
   */
  endSession() {
    this.transitionTo(SESSION_STATES.END_GAME);

    const playerBalances = this.economyManager.getAllBalances();
    const finalStandings = Object.entries(playerBalances)
      .map(([playerId, coins]) => {
        const player = this.getPlayer(playerId);
        return {
          playerId,
          playerName: player ? player.name : 'Unknown',
          coins,
          bankContribution: coins
        };
      })
      .sort((a, b) => b.coins - a.coins);

    const finalStats = {
      totalTime: this.sessionElapsedTime,
      gamesPlayed: this.completedGames.length,
      bankTotal: this.economyManager.getBankTotal(),
      playerBalances,
      gameHistory: this.gameHistory,
      finalStandings
    };

    // Save session to history
    this.sessionHistory.endSession({
      finalStats,
      economyState: this.economyManager.exportState(),
      roleState: this.roleManager.exportState()
    });

    // Update leaderboard
    finalStandings.forEach((standing, index) => {
      this.leaderboard.addSessionResult({
        playerName: standing.playerName,
        playerId: standing.playerId,
        finalCoins: standing.coins,
        gamesPlayed: this.completedGames.length,
        bankContribution: standing.bankContribution,
        rank: index + 1,
        timestamp: Date.now()
      });
    });

    this.broadcast(SERVER_EVENTS.GAME_END, { finalStats });

    // Send SESSION_ENDED to all tablets to stop the game
    this.broadcast(SERVER_EVENTS.SESSION_ENDED, {
      reason: 'Host ended session',
      finalStats
    });

    console.log('[SessionManager] Session ended');
    console.log('Final stats:', finalStats);

    // Reset after delay
    setTimeout(() => {
      this.reset();
    }, 10000);
  }

  // ============================================
  // GAME SELECTION
  // ============================================

  /**
   * Select next game based on remaining time
   * @param {number} remainingTime - Minutes remaining
   * @returns {IMiniGame|null}
   */
  selectNextGame(remainingTime) {
    console.log('[SessionManager] Selecting next game...');
    console.log('[SessionManager] Completed games:', this.completedGames);
    console.log('[SessionManager] Available games:', Array.from(this.availableGames.keys()));
    console.log('[SessionManager] Remaining time:', remainingTime, 'minutes');
    
    // Get available games that haven't been played and fit in remaining time
    const eligibleGames = [];
    
    this.availableGames.forEach((game, gameId) => {
      const alreadyPlayed = this.completedGames.includes(gameId);
      const fitsInTime = game.minTimeRequired <= remainingTime;
      
      console.log(`[SessionManager] Checking ${game.name} (${gameId}):`, {
        alreadyPlayed,
        minTimeRequired: game.minTimeRequired,
        fitsInTime
      });
      
      if (!alreadyPlayed && fitsInTime) {
        eligibleGames.push(game);
      }
    });

    console.log('[SessionManager] Eligible games:', eligibleGames.map(g => g.name));

    if (eligibleGames.length === 0) {
      console.log('[SessionManager] No eligible games found');
      return null;
    }

    // Randomly select from eligible games for variety
    const randomIndex = Math.floor(Math.random() * eligibleGames.length);
    const selected = eligibleGames[randomIndex];
    console.log(`[SessionManager] Selected game ${randomIndex + 1}/${eligibleGames.length}: ${selected.name} (${selected.id})`);
    return selected;
  }

  /**
   * Register a mini-game
   * @param {IMiniGame} game
   */
  registerGame(game) {
    this.availableGames.set(game.id, game);
    console.log(`[SessionManager] Registered game: ${game.name}`);
  }

  // ============================================
  // STATE MANAGEMENT
  // ============================================

  /**
   * Transition to new session state
   * @param {string} newState - SESSION_STATES value
   */
  transitionTo(newState) {
    const validStates = Object.values(SESSION_STATES);
    if (!validStates.includes(newState)) {
      throw new Error(`Invalid session state: ${newState}`);
    }

    console.log(`[SessionManager] State transition: ${this.state} → ${newState}`);
    this.state = newState;
    this.broadcastSessionState();
  }

  /**
   * Get current session state
   * @returns {Object}
   */
  getSessionState() {
    const players = this.getPlayersArray();
    return {
      state: this.state,
      elapsedTime: this.sessionElapsedTime,
      remainingTime: this.totalSessionTime - this.sessionElapsedTime,
      currentMiniGame: this.currentMiniGame ? this.currentMiniGame.id : null,
      completedGames: this.completedGames,
      bankTotal: this.economyManager.getBankTotal(),
      players: players,
      activePlayers: players.filter(p => p.connected).map(p => ({ id: p.id, name: p.name }))
    };
  }

  // ============================================
  // PLAYER MANAGEMENT
  // ============================================

  /**
   * Add player to session
   * @param {Object} player
   */
  addPlayer(player) {
    console.log('[SessionManager] Adding player:', player);
    
    // Check for duplicate names and auto-rename
    const existingPlayers = Array.from(this.players.values());
    const sameName = existingPlayers.filter(p => p.name === player.name);
    if (sameName.length > 0) {
      player.name = `${player.name}${sameName.length + 1}`;
      console.log('[SessionManager] Duplicate name detected, renamed to:', player.name);
    }
    
    this.players.set(player.id, player);
    console.log('[SessionManager] Total players in Map:', this.players.size);
    console.log('[SessionManager] Players Map contents:', Array.from(this.players.entries()));
    this.broadcastSessionState();
  }

  /**
   * Remove player from session
   * @param {string} playerId
   */
  removePlayer(playerId) {
    this.players.delete(playerId);
    this.broadcastSessionState();
  }

  /**
   * Get player by ID
   * @param {string} playerId
   * @returns {Object|null}
   */
  getPlayer(playerId) {
    return this.players.get(playerId) || null;
  }

  /**
   * Get all players as array
   * @returns {Array<Object>}
   */
  getPlayers() {
    return Array.from(this.players.values());
  }

  /**
   * Get players as array
   * @returns {Array}
   */
  getPlayersArray() {
    const playersArray = Array.from(this.players.values()).map(player => ({
      id: player.id,
      name: player.name,
      segmentIndex: player.segmentIndex,
      role: this.roleManager.getPlayerRole(player.id),
      coins: this.economyManager.getPlayerCoins(player.id),
      connected: player.connected
    }));
    console.log('[SessionManager] getPlayersArray returning:', playersArray.length, 'players');
    return playersArray;
  }

  // ============================================
  // COMMUNICATION
  // ============================================

  /**
   * Broadcast to all clients
   * @param {string} event
   * @param {Object} data
   */
  broadcast(event, data) {
    this.wsServer.broadcast(event, data);
  }

  /**
   * Send to specific player
   * @param {string} playerId
   * @param {string} event
   * @param {Object} data
   */
  sendToPlayer(playerId, event, data) {
    this.wsServer.sendToPlayer(playerId, event, data);
  }

  /**
   * Send private information to player
   * @param {string} playerId
   * @param {Object} data
   */
  sendPrivateInfo(playerId, data) {
    this.sendToPlayer(playerId, SERVER_EVENTS.PRIVATE_INFO, data);
  }

  /**
   * Send private message to player (alias for sendPrivateInfo)
   * @param {string} playerId
   * @param {string} event
   * @param {Object} data
   */
  sendPrivate(playerId, event, data) {
    this.sendToPlayer(playerId, event, data);
  }

  /**
   * Broadcast session state update
   */
  broadcastSessionState() {
    this.broadcast(SERVER_EVENTS.SESSION_STATE_UPDATE, this.getSessionState());
  }

  /**
   * Broadcast mini-game state
   * @param {Object} gameState
   */
  broadcastMiniGameState(gameState) {
    this.broadcast(SERVER_EVENTS.GAME_STATE_UPDATE, gameState);
  }

  /**
   * Broadcast mini-game start
   * @param {Object} metadata
   */
  broadcastMiniGameStart(metadata) {
    this.broadcast(SERVER_EVENTS.MINIGAME_START, metadata);    console.log('[SessionManager] Broadcasted game start:', metadata);  }

  /**
   * Trigger animation on projector
   * @param {string} type
   * @param {Object} data
   */
  triggerAnimation(type, data) {
    this.broadcast(SERVER_EVENTS.ANIMATION_TRIGGER, { type, data });
    
    // Also notify Electron renderer if callback exists
    if (this.wsServer && this.wsServer.notifyRenderer) {
      this.wsServer.notifyRenderer('animation-trigger', { type, data });
    }
  }

  /**
   * Broadcast round results (for answer line display)
   * @param {Object} results
   */
  broadcastRoundResults(results) {
    this.broadcast(SERVER_EVENTS.ROUND_RESULTS, results);
    
    // Also notify Electron renderer
    if (this.wsServer && this.wsServer.notifyRenderer) {
      this.wsServer.notifyRenderer('round-results', results);
    }
  }

  // ============================================
  // RESET & CLEANUP
  // ============================================

  /**
   * Reset session to idle state
   */
  reset() {
    this.state = SESSION_STATES.IDLE;
    // Don't clear players - they should persist for the next session
    // this.players.clear();
    this.sessionStartTime = null;
    this.sessionElapsedTime = 0;
    this.completedGames = [];
    this.gameHistory = [];
    this.currentMiniGame = null;

    // Reset subsystems
    this.roleManager.reset();
    this.economyManager.reset();
    this.breakPhaseManager.reset();

    console.log('[SessionManager] Session reset to IDLE (players preserved)');
    this.broadcastSessionState();
  }

  /**
   * Export session data for logging
   * @returns {Object}
   */
  exportSessionData() {
    return {
      state: this.state,
      duration: this.sessionElapsedTime,
      gameHistory: this.gameHistory,
      completedGames: this.completedGames,
      players: this.getPlayersArray(),
      roles: this.roleManager.exportState(),
      economy: this.economyManager.exportState()
    };
  }
}
