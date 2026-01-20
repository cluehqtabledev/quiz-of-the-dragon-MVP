/**
 * WebSocket Server
 * Handles real-time communication between host and tablets
 */

import { WebSocketServer } from 'ws';
import { CLIENT_EVENTS, SERVER_EVENTS } from '../../../shared/events.js';
import { WS_CONFIG, GAME_CONFIG, GAME_STATES } from '../../../shared/game-constants.js';
import { GameStateManager } from './game-state-manager.js';

export class GameWebSocketServer {
  constructor() {
    this.wss = null;
    this.gameState = new GameStateManager();
    this.clients = new Map();  // playerId -> WebSocket connection
    this.heartbeatIntervals = new Map();  // playerId -> interval ID
    this.rateLimiter = new Map();  // playerId -> {lastSubmit: timestamp, count: number}
    
    // Set up auto-progress callbacks
    this.gameState.onAutoProgress = () => this.handleAutoProgress();
    this.gameState.onTimeout = () => this.handleQuestionTimeout();
  }

  /**
   * Start the WebSocket server
   */
  start() {
    this.wss = new WebSocketServer({
      port: WS_CONFIG.PORT,
      host: WS_CONFIG.HOST
    });

    console.log(`WebSocket server started on ${WS_CONFIG.HOST}:${WS_CONFIG.PORT}`);

    this.wss.on('connection', (ws) => {
      console.log('New connection received');
      
      // Set up WebSocket ping/pong for connection monitoring
      ws.isAlive = true;
      ws.on('pong', () => {
        ws.isAlive = true;
      });

      ws.on('message', (data) => {
        try {
          const message = JSON.parse(data.toString());
          this.handleMessage(ws, message);
        } catch (error) {
          console.error('Failed to parse message:', error);
          this.sendError(ws, 'Invalid message format');
        }
      });

      ws.on('close', () => {
        this.handleDisconnect(ws);
      });

      ws.on('error', (error) => {
        console.error('WebSocket error:', error);
      });
    });
    
    // Start heartbeat check
    this.startHeartbeat();
  }
  
  /**
   * Start WebSocket heartbeat mechanism
   */
  startHeartbeat() {
    setInterval(() => {
      this.wss.clients.forEach((ws) => {
        if (ws.isAlive === false) {
          console.log('Terminating inactive connection');
          return ws.terminate();
        }
        
        ws.isAlive = false;
        ws.ping();
      });
    }, GAME_CONFIG.HEARTBEAT_INTERVAL);
  }
  
  /**
   * Handle auto-progression to next round
   */
  handleAutoProgress() {
    const questionData = this.gameState.getCurrentQuestion();
    if (questionData) {
      // Broadcast new question
      this.broadcast({
        type: SERVER_EVENTS.QUESTION_START,
        payload: questionData
      });
    } else {
      // Game ended, broadcast final results
      const results = this.gameState.getFinalResults();
      this.broadcast({
        type: SERVER_EVENTS.GAME_END,
        payload: results
      });
    }
  }
  
  /**
   * Handle question timeout
   */
  handleQuestionTimeout() {
    const results = this.gameState.resolveRound();
    this.broadcast({
      type: SERVER_EVENTS.ROUND_RESULTS,
      payload: results
    });
  }

  /**
   * Handle incoming messages from clients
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

        case CLIENT_EVENTS.PLAYER_DISCONNECT:
          this.handlePlayerDisconnect(ws, payload);
          break;

        default:
          console.warn('Unknown message type:', type);
      }
    } catch (error) {
      console.error('Error handling message:', error);
      this.sendError(ws, error.message);
    }
  }

  /**
   * Handle player connection
   */
  handlePlayerConnect(ws, payload) {
    try {
      const { playerName, deviceId } = payload;
      
      if (!playerName || playerName.trim().length === 0) {
        throw new Error('Player name is required');
      }
      
      const { playerId, playerName: confirmedName } = this.gameState.addPlayer(playerName, deviceId);
      
      // Store client connection
      this.clients.set(playerId, ws);
      ws.playerId = playerId;  // Attach playerId to socket for later reference

      // Send acknowledgment to connecting player
      this.send(ws, {
        type: SERVER_EVENTS.CONNECTION_ACK,
        payload: {
          playerId,
          playerName: confirmedName
        }
      });

      // Broadcast updated game state to all clients
      this.broadcastGameState();
    } catch (error) {
      console.error('Failed to connect player:', error);
      this.sendError(ws, error.message);
    }
  }

  /**
   * Handle answer submission
   */
  handleSubmitAnswer(ws, payload) {
    try {
      const { playerId, value, timestamp } = payload;
      
      // Rate limiting - max 5 submissions per second
      const now = Date.now();
      const rateLimit = this.rateLimiter.get(playerId) || { lastSubmit: 0, count: 0 };
      
      if (now - rateLimit.lastSubmit < 1000) {
        rateLimit.count++;
        if (rateLimit.count > 5) {
          throw new Error('Too many requests. Please slow down.');
        }
      } else {
        rateLimit.count = 1;
        rateLimit.lastSubmit = now;
      }
      this.rateLimiter.set(playerId, rateLimit);
      
      if (typeof value !== 'number' || isNaN(value)) {
        throw new Error('Invalid answer value');
      }
      
      this.gameState.submitAnswer(playerId, value, timestamp);

      // Broadcast updated game state
      this.broadcastGameState();

      // Check if all players submitted
      if (this.gameState.allPlayersSubmitted()) {
        console.log('All players submitted - ready for resolution');
      }
    } catch (error) {
      console.error('Failed to submit answer:', error);
      this.sendError(ws, error.message);
    }
  }

  /**
   * Handle player disconnect
   */
  handlePlayerDisconnect(ws, payload) {
    const { playerId } = payload;
    this.gameState.removePlayer(playerId);
    this.clients.delete(playerId);
    this.broadcastGameState();
  }

  /**
   * Handle client disconnect (connection closed)
   */
  handleDisconnect(ws) {
    if (ws.playerId) {
      const player = this.gameState.players.get(ws.playerId);
      const playerName = player ? player.name : ws.playerId;
      console.log(`Player ${playerName} (${ws.playerId}) disconnected`);
      this.gameState.removePlayer(ws.playerId);
      this.clients.delete(ws.playerId);
      this.broadcastGameState();
    } else {
      console.log('Unknown client disconnected');
    }
  }

  /**
   * Send message to a specific client
   */
  send(ws, message) {
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify(message));
      return true;
    }
    return false;
  }

  /**
   * Send error message to a specific client
   */
  sendError(ws, errorMessage) {
    this.send(ws, {
      type: SERVER_EVENTS.ERROR,
      payload: { message: errorMessage }
    });
  }

  /**
   * Broadcast message to all connected clients
   */
  broadcast(message) {
    const clientCount = this.clients.size;
    console.log(`Broadcasting ${message.type} to ${clientCount} clients`);
    let successCount = 0;
    this.clients.forEach((ws) => {
      if (this.send(ws, message)) {
        successCount++;
      }
    });
    console.log(`Successfully sent to ${successCount}/${clientCount} clients`);
  }

  /**
   * Broadcast current game state to all clients
   */
  broadcastGameState() {
    const state = this.gameState.getGameState();
    this.broadcast({
      type: SERVER_EVENTS.GAME_STATE_UPDATE,
      payload: state
    });
  }

  /**
   * Broadcast question start
   */
  broadcastQuestionStart() {
    const questionData = this.gameState.getCurrentQuestion();
    this.broadcast({
      type: SERVER_EVENTS.QUESTION_START,
      payload: questionData
    });
  }

  /**
   * Broadcast round results
   */
  broadcastRoundResults(results) {
    this.broadcast({
      type: SERVER_EVENTS.ROUND_RESULTS,
      payload: results
    });
  }

  /**
   * Broadcast game end
   */
  broadcastGameEnd(finalResults) {
    console.log('Broadcasting GAME_END with results:', finalResults);
    this.broadcast({
      type: SERVER_EVENTS.GAME_END,
      payload: finalResults
    });
  }

  /**
   * HOST CONTROL METHODS (called from Electron main process)
   */

  startSession() {
    const state = this.gameState.startSession();
    this.broadcastGameState();
    return state;
  }

  startGame() {
    const questionData = this.gameState.startGame();
    this.broadcastGameState();
    this.broadcastQuestionStart();
    return questionData;
  }

  resolveRound() {
    const results = this.gameState.resolveRound();
    this.broadcastGameState();
    this.broadcastRoundResults(results);
    return results;
  }

  continueGame() {
    const result = this.gameState.continueGame();
    
    console.log(`Continue game - new state: ${this.gameState.state}`);
    
    if (this.gameState.state === 'RESULTS') {
      // Game ended
      console.log('Game has ended, broadcasting final results');
      this.broadcastGameState();
      this.broadcastGameEnd(result);
    } else {
      // Next question
      console.log('Starting next round');
      this.broadcastGameState();
      this.broadcastQuestionStart();
    }
    
    return result;
  }

  endSession() {
    // Notify all clients that session has ended
    this.broadcast({
      type: SERVER_EVENTS.SESSION_ENDED,
      payload: { message: 'Session ended by host' }
    });
    
    const state = this.gameState.endSession();
    this.broadcastGameState();
    
    // Clear all client connections
    this.clients.clear();
    
    return state;
  }

  getGameState() {
    return this.gameState.getGameState();
  }

  /**
   * Handle auto-progression after resolution display time
   */
  handleAutoProgress() {
    console.log('Auto-progressing to next round');
    this.continueGame();
  }

  /**
   * Handle question timeout
   */
  handleQuestionTimeout() {
    console.log('Question time expired');
    
    // Only resolve if still in QUESTION state (prevent double resolution)
    if (this.gameState.state === GAME_STATES.QUESTION) {
      this.broadcast({
        type: SERVER_EVENTS.QUESTION_TIMEOUT,
        payload: { message: 'Time expired' }
      });
      this.broadcastRoundResults(this.gameState.resolveRound());
    } else {
      console.log('Round already resolved, ignoring timeout');
    }
  }

  /**
   * Stop the WebSocket server
   */
  stop() {
    if (this.wss) {
      this.wss.close();
      console.log('WebSocket server stopped');
    }
  }
}
