/**
 * Game Constants
 * Shared configuration for Phase 1 MVP
 */

// Game states
export const GAME_STATES = {
  IDLE: 'IDLE',
  LOBBY: 'LOBBY',
  QUESTION: 'QUESTION',
  RESOLUTION: 'RESOLUTION',
  RESULTS: 'RESULTS'
};

// Phase 1 MVP constraints
export const GAME_CONFIG = {
  MIN_PLAYERS: 2,
  MAX_PLAYERS: 3,  // MVP supports 2-3, but architecture allows expansion to 8
  TOTAL_ROUNDS: 3,
  QUESTION_TIME_LIMIT: null,  // null = unlimited for MVP
  RESOLUTION_DISPLAY_TIME: 5000  // 5 seconds (can be manually skipped)
};

// WebSocket configuration
export const WS_CONFIG = {
  PORT: 8080,
  HOST: '0.0.0.0'  // Listen on all network interfaces
};
