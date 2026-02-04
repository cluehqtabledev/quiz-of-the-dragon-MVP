/**
 * WebSocket Server - Phase 4 Integration
 * Handles real-time communication between host and tablets
 * Integrates with SessionManager for Round Table system
 */

import { WebSocketServer } from 'ws';
import { CLIENT_EVENTS, SERVER_EVENTS } from '../../../shared/events.js';
import { WS_CONFIG, GAME_CONFIG } from '../../../shared/game-constants.js';
import { SessionManager } from './session-manager.js';
import { QuizOfTheDragon } from './games/quiz-of-the-dragon.js';
import { MemoryJousting } from './games/memory-jousting.js';
import { HolyHandGrenade } from './games/holy-hand-grenade.js';
import { SpellWeaving } from './games/spell-weaving.js';

export class RoundTableWebSocketServer {
  constructor() {
    this.wss = null;
    this.sessionManager = new SessionManager(this);
    this.clients = new Map();  // playerId -> WebSocket connection
    this.heartbeatIntervals = new Map();
    this.rateLimiter = new Map();
    this.segmentAssignments = new Map();  // playerId -> segmentIndex
    this.nextSegmentIndex = 0;
    this.electronCallback = null;  // Callback to notify Electron renderer

    // Register all mini-games ONCE - these instances will be reused
    console.log('[WebSocketServer] Registering all mini-games...');
    const qodGame = new QuizOfTheDragon(this.sessionManager);
    this.sessionManager.registerGame(qodGame);
    console.log('[WebSocketServer] Registered:', qodGame.id, qodGame.name);
    
    const memoryGame = new MemoryJousting(this.sessionManager);
    this.sessionManager.registerGame(memoryGame);
    console.log('[WebSocketServer] Registered:', memoryGame.id, memoryGame.name);
    
    const grenadeGame = new HolyHandGrenade(this.sessionManager);
    this.sessionManager.registerGame(grenadeGame);
    console.log('[WebSocketServer] Registered:', grenadeGame.id, grenadeGame.name);
    
    const spellGame = new SpellWeaving(this.sessionManager);
    this.sessionManager.registerGame(spellGame);
    console.log('[WebSocketServer] Registered:', spellGame.id, spellGame.name);
    
    console.log('[WebSocketServer] All games registered. Total:', this.sessionManager.availableGames.size);
  }

  /**
   * Set callback for notifying Electron renderer
   * @param {Function} callback
   */
  setElectronCallback(callback) {
    this.electronCallback = callback;
  }

  /**
   * Notify Electron renderer windows
   * @param {string} event
   * @param {Object} data
   */
  notifyRenderer(event, data) {
    if (this.electronCallback) {
      this.electronCallback(event, data);
    }
  }

  /**
   * Start the WebSocket server
   */
  start() {
    this.wss = new WebSocketServer({
      port: WS_CONFIG.PORT,
      host: WS_CONFIG.HOST
    });

    console.log(`[WebSocket] Server started on ${WS_CONFIG.HOST}:${WS_CONFIG.PORT}`);

    this.wss.on('connection', (ws) => {
      console.log('[WebSocket] New connection received');
      
      ws.isAlive = true;
      ws.on('pong', () => {
        ws.isAlive = true;
      });

      ws.on('message', (data) => {
        try {
          const message = JSON.parse(data.toString());
          this.handleMessage(ws, message);
        } catch (error) {
          console.error('[WebSocket] Failed to parse message:', error);
          this.sendError(ws, 'Invalid message format');
        }
      });

      ws.on('close', () => {
        this.handleDisconnect(ws);
      });

      ws.on('error', (error) => {
        console.error('[WebSocket] Error:', error);
      });
    });
    
    this.startHeartbeat();
  }

  /**
   * Start heartbeat mechanism
   */
  startHeartbeat() {
    setInterval(() => {
      this.wss.clients.forEach((ws) => {
        if (ws.isAlive === false) {
          console.log('[WebSocket] Terminating inactive connection');
          return ws.terminate();
        }
        
        ws.isAlive = false;
        ws.ping();
      });
    }, GAME_CONFIG.HEARTBEAT_INTERVAL);
  }

  /**
   * Handle incoming messages
   */
  handleMessage(ws, message) {
    const { type, payload } = message;

    try {
      switch (type) {
        case CLIENT_EVENTS.PLAYER_CONNECT:
          this.handlePlayerConnect(ws, payload);
          break;

        case CLIENT_EVENTS.SUBMIT_ANSWER:
          this.handleSubmitAnswer(ws, payload);
          break;

        case CLIENT_EVENTS.ACCEPT_ROLE:
          this.handleAcceptRole(ws, payload);
          break;

        case CLIENT_EVENTS.PLAYER_READY:
          this.handlePlayerReady(ws, payload);
          break;

        case CLIENT_EVENTS.SKIP_VIDEO:
          this.handleSkipVideo(ws, payload);
          break;

        case CLIENT_EVENTS.PLAYER_DISCONNECT:
          this.handlePlayerDisconnect(ws, payload);
          break;

        case CLIENT_EVENTS.PURCHASE_HINT:
          this.handlePurchaseHint(ws, payload);
          break;

        case CLIENT_EVENTS.ACTIVATE_SABOTAGE:
          this.handleActivateSabotage(ws, payload);
          break;

        case CLIENT_EVENTS.CHOOSE_COIN_DESTINATION:
          this.handleChooseCoinDestination(ws, payload);
          break;

        case CLIENT_EVENTS.SUBMIT_SEQUENCE:
          this.handleSubmitSequence(ws, payload);
          break;

        case CLIENT_EVENTS.PASS_GRENADE:
          this.handlePassGrenade(ws, payload);
          break;

        case CLIENT_EVENTS.SUBMIT_PATTERN:
          this.handleSubmitPattern(ws, payload);
          break;

        default:
          console.warn('[WebSocket] Unknown message type:', type);
      }
    } catch (error) {
      console.error('[WebSocket] Error handling message:', error);
      this.sendError(ws, error.message);
    }
  }

  /**
   * Handle player connection
   */
  handlePlayerConnect(ws, payload) {
    try {
      const { playerName, deviceId } = payload;

      if (!playerName || typeof playerName !== 'string') {
        throw new Error('Invalid player name');
      }

      // Sanitize name
      const sanitizedName = this.sanitizePlayerName(playerName);

      // Assign segment (0-7, cyclical)
      const segmentIndex = this.nextSegmentIndex % 8;
      this.nextSegmentIndex++;

      // Create player object
      const playerId = `player_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      const player = {
        id: playerId,
        name: sanitizedName,
        deviceId,
        segmentIndex,
        connected: true,
        eliminated: false
      };

      // Store connection
      ws.playerId = playerId;
      this.clients.set(playerId, ws);
      this.segmentAssignments.set(playerId, segmentIndex);

      // Add to session
      this.sessionManager.addPlayer(player);

      // Send acknowledgment
      this.sendToClient(ws, SERVER_EVENTS.CONNECTION_ACK, {
        playerId,
        playerName: sanitizedName,
        segmentIndex
      });

      console.log(`[WebSocket] Player connected: ${sanitizedName} (ID: ${playerId}, Segment ${segmentIndex})`);
      console.log(`[WebSocket] Total players: ${this.sessionManager.players.size}`);

      // Broadcast updated state
      this.sessionManager.broadcastSessionState();
    } catch (error) {
      this.sendError(ws, error.message);
    }
  }

  /**
   * Handle answer submission
   */
  handleSubmitAnswer(ws, payload) {
    if (!ws.playerId) {
      throw new Error('Player not connected');
    }

    // Rate limiting
    if (!this.checkRateLimit(ws.playerId)) {
      throw new Error('Too many requests. Please slow down.');
    }

    const { value, timestamp } = payload;

    // Forward to active mini-game
    if (this.sessionManager.currentMiniGame) {
      this.sessionManager.currentMiniGame.handlePlayerInput(ws.playerId, { value });
    } else {
      throw new Error('No active mini-game');
    }
  }

  /**
   * Handle role acceptance
   */
  handleAcceptRole(ws, payload) {
    if (!ws.playerId) {
      throw new Error('Player not connected');
    }

    console.log(`[WebSocket] ${ws.playerId} accepted role`);
    
    // Could track role acceptance here if needed
    // For now, just acknowledge
  }

  /**
   * Handle player ready signal
   */
  handlePlayerReady(ws, payload) {
    if (!ws.playerId) {
      throw new Error('Player not connected');
    }

    console.log(`[WebSocket] ${ws.playerId} ready`);
    
    // Could use this for mini-game start coordination
  }

  /**
   * Handle skip video request
   */
  handleSkipVideo(ws, payload) {
    if (!ws.playerId) {
      throw new Error('Player not connected');
    }

    console.log(`[WebSocket] ${ws.playerId} requested skip video`);
    
    // Could implement video skip voting
  }

  /**
   * Handle hint purchase
   */
  handlePurchaseHint(ws, payload) {
    if (!ws.playerId) {
      this.sendError(ws, 'Not connected');
      return;
    }

    const { hintType } = payload;
    const result = this.sessionManager.breakPhaseManager.purchaseHint(ws.playerId, hintType);

    if (result.success) {
      this.sendToClient(ws, SERVER_EVENTS.GAME_STATE_UPDATE, {
        type: 'HINT_PURCHASED',
        hintType,
        hint: result.hint
      });
    } else {
      this.sendError(ws, result.error);
    }
  }

  /**
   * Handle sabotage activation
   */
  handleActivateSabotage(ws, payload) {
    if (!ws.playerId) {
      this.sendError(ws, 'Not connected');
      return;
    }

    const { sabotageType, targetPlayerId } = payload;
    const result = this.sessionManager.breakPhaseManager.activateSabotage(ws.playerId, sabotageType, targetPlayerId);

    if (result.success) {
      this.sendToClient(ws, SERVER_EVENTS.GAME_STATE_UPDATE, {
        type: 'SABOTAGE_ACTIVATED',
        sabotageType,
        sabotage: result.sabotage
      });
    } else {
      this.sendError(ws, result.error);
    }
  }

  /**
   * Handle coin destination choice (bank vs keep)
   */
  handleChooseCoinDestination(ws, payload) {
    if (!ws.playerId) {
      this.sendError(ws, 'Not connected');
      return;
    }

    const { amount, destination } = payload; // destination: 'bank' or 'keep'
    const result = this.sessionManager.economyManager.handleCoinChoice(ws.playerId, amount, destination);

    if (result.success) {
      this.broadcast(SERVER_EVENTS.BANK_UPDATE, {
        bankTotal: this.sessionManager.economyManager.getBankTotal(),
        playerBalances: this.sessionManager.economyManager.getAllBalances()
      });
    } else {
      this.sendError(ws, result.error);
    }
  }

  /**
   * Handle player disconnect
   */
  handlePlayerDisconnect(ws, payload) {
    if (!ws.playerId) {
      return;
    }

    this.sessionManager.removePlayer(ws.playerId);
    this.clients.delete(ws.playerId);
    this.segmentAssignments.delete(ws.playerId);

    console.log(`[WebSocket] Player disconnected: ${ws.playerId}`);
  }

  /**
   * Handle connection close
   */
  handleDisconnect(ws) {
    if (ws.playerId) {
      this.handlePlayerDisconnect(ws, {});
    }
  }

  /**
   * Broadcast to all clients
   */
  broadcast(event, payload) {
    const message = JSON.stringify({ type: event, payload });
    
    this.clients.forEach((clientWs, playerId) => {
      if (clientWs.readyState === 1) {  // OPEN
        clientWs.send(message);
      }
    });
  }

  /**
   * Send to specific player
   */
  sendToPlayer(playerId, event, payload) {
    const ws = this.clients.get(playerId);
    if (ws && ws.readyState === 1) {
      this.sendToClient(ws, event, payload);
    }
  }

  /**
   * Send to WebSocket client
   */
  sendToClient(ws, event, payload) {
    const message = JSON.stringify({ type: event, payload });
    ws.send(message);
  }

  /**
   * Send error message
   */
  sendError(ws, errorMessage) {
    this.sendToClient(ws, SERVER_EVENTS.ERROR, { error: errorMessage });
  }

  /**
   * Rate limiting check
   */
  checkRateLimit(playerId) {
    const now = Date.now();
    const limit = this.rateLimiter.get(playerId) || { lastSubmit: 0, count: 0 };

    // Reset count if more than 1 second passed
    if (now - limit.lastSubmit > 1000) {
      limit.count = 0;
    }

    limit.count++;
    limit.lastSubmit = now;
    this.rateLimiter.set(playerId, limit);

    // Allow max 5 requests per second
    return limit.count <= 5;
  }

  /**
   * Sanitize player name
   */
  sanitizePlayerName(name) {
    let sanitized = name.replace(/<[^>]*>/g, '');
    sanitized = sanitized.replace(/[^a-zA-Z0-9\s_-]/g, '');
    sanitized = sanitized.trim().substring(0, 20);
    return sanitized || 'Player';
  }

  /**
   * Get player ID from WebSocket connection
   */
  getPlayerIdBySocket(ws) {
    return ws.playerId || null;
  }

  /**
   * Handle memory sequence submission
   */
  handleSubmitSequence(ws, payload) {
    const playerId = this.getPlayerIdBySocket(ws);
    if (!playerId) {
      this.sendError(ws, 'Not connected');
      return;
    }

    console.log(`[WebSocket] Sequence submission from ${playerId}:`, payload.sequence);
    
    // Forward to session manager's active game
    if (this.sessionManager.currentMiniGame) {
      this.sessionManager.currentMiniGame.handlePlayerInput(playerId, {
        type: 'SEQUENCE_SUBMISSION',
        sequence: payload.sequence,
        timestamp: payload.timestamp
      });
    }
  }

  /**
   * Handle grenade pass
   */
  handlePassGrenade(ws, payload) {
    const playerId = this.getPlayerIdBySocket(ws);
    if (!playerId) {
      this.sendError(ws, 'Not connected');
      return;
    }

    console.log(`[WebSocket] Grenade pass from ${playerId} to ${payload.targetId}`);
    
    // Forward to session manager's active game
    if (this.sessionManager.currentMiniGame) {
      this.sessionManager.currentMiniGame.handlePlayerInput(playerId, {
        type: 'PASS_GRENADE',
        targetId: payload.targetId,
        timestamp: payload.timestamp
      });
    }
  }

  /**
   * Handle spell pattern submission
   */
  handleSubmitPattern(ws, payload) {
    const playerId = this.getPlayerIdBySocket(ws);
    if (!playerId) {
      this.sendError(ws, 'Not connected');
      return;
    }

    console.log(`[WebSocket] Pattern submission from ${playerId}:`, payload.pattern);
    
    // Forward to session manager's active game
    if (this.sessionManager.currentMiniGame) {
      this.sessionManager.currentMiniGame.handlePlayerInput(playerId, {
        type: 'PATTERN_SUBMISSION',
        pattern: payload.pattern,
        timestamp: payload.timestamp
      });
    }
  }

  /**
   * Stop the server
   */
  stop() {
    if (this.wss) {
      this.wss.close();
      console.log('[WebSocket] Server stopped');
    }
  }

  // ============================================
  // HOST CONTROLS (called from host panel)
  // ============================================

  /**
   * Start session (lobby)
   */
  hostStartSession() {
    this.sessionManager.startSession();
  }

  /**
   * Begin game (assign roles and start first mini-game)
   */
  hostBeginGame() {
    this.sessionManager.beginGame();
  }

  /**
   * Skip break
   */
  hostSkipBreak() {
    if (this.sessionManager.breakPhaseManager.isActive) {
      this.sessionManager.breakPhaseManager.skip();
    }
  }

  /**
   * End session
   */
  hostEndSession() {
    this.sessionManager.endSession();
  }

  /**
   * Get session state (for host panel display)
   */
  getSessionState() {
    return this.sessionManager.getSessionState();
  }
}
