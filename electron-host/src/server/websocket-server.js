/**
 * WebSocket Server
 * Handles real-time communication between host and tablets
 */

import { WebSocketServer } from 'ws';
import { CLIENT_EVENTS, SERVER_EVENTS } from '../../../shared/events.js';
import { WS_CONFIG } from '../../../shared/game-constants.js';
import { GameStateManager } from './game-state-manager.js';

export class GameWebSocketServer {
  constructor() {
    this.wss = null;
    this.gameState = new GameStateManager();
    this.clients = new Map();  // playerId -> WebSocket connection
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
    const { playerName, deviceId } = payload;
    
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
  }

  /**
   * Handle answer submission
   */
  handleSubmitAnswer(ws, payload) {
    const { playerId, value, timestamp } = payload;
    
    this.gameState.submitAnswer(playerId, value, timestamp);

    // Broadcast updated game state
    this.broadcastGameState();

    // Check if all players submitted (optional auto-progression trigger)
    if (this.gameState.allPlayersSubmitted()) {
      console.log('All players submitted - ready for resolution');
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
      console.log(`Player ${ws.playerId} disconnected`);
      this.gameState.removePlayer(ws.playerId);
      this.clients.delete(ws.playerId);
      this.broadcastGameState();
    }
  }

  /**
   * Send message to a specific client
   */
  send(ws, message) {
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify(message));
    }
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
    this.clients.forEach((ws) => {
      this.send(ws, message);
    });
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
    
    if (this.gameState.state === 'RESULTS') {
      // Game ended
      this.broadcastGameState();
      this.broadcastGameEnd(result);
    } else {
      // Next question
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
   * Stop the WebSocket server
   */
  stop() {
    if (this.wss) {
      this.wss.close();
      console.log('WebSocket server stopped');
    }
  }
}
