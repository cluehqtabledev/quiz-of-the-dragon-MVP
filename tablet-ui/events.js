/**
 * WebSocket Event Type Definitions
 * Shared between Electron host and tablet clients
 */

// ============================================
// CLIENT → SERVER EVENTS
// ============================================

export const CLIENT_EVENTS = {
  PLAYER_CONNECT: 'PLAYER_CONNECT',
  SUBMIT_ANSWER: 'SUBMIT_ANSWER',
  PLAYER_DISCONNECT: 'PLAYER_DISCONNECT'
};

// ============================================
// SERVER → CLIENT EVENTS
// ============================================

export const SERVER_EVENTS = {
  CONNECTION_ACK: 'CONNECTION_ACK',
  GAME_STATE_UPDATE: 'GAME_STATE_UPDATE',
  QUESTION_START: 'QUESTION_START',
  ROUND_RESULTS: 'ROUND_RESULTS',
  GAME_END: 'GAME_END',
  SESSION_ENDED: 'SESSION_ENDED',
  ERROR: 'ERROR'
};
