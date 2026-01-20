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

// Phase 2 Final MVP Configuration
export const GAME_CONFIG = {
  MIN_PLAYERS: 2,
  MAX_PLAYERS: 3,  // MVP supports 2-3, but architecture allows expansion to 8
  TOTAL_ROUNDS: 3,
  QUESTION_TIME_LIMIT: 30000,  // 30 seconds per question
  COUNTDOWN_WARNING_TIME: 10000,  // Show warning at 10 seconds
  RESOLUTION_DISPLAY_TIME: 8000,  // 8 seconds to view results
  AUTO_PROGRESS_ENABLED: true,  // Auto-advance to next round
  HEARTBEAT_INTERVAL: 30000,  // 30 seconds WebSocket ping
  RECONNECT_ATTEMPTS: 3,
  RECONNECT_DELAY: 2000  // 2 seconds
};

// WebSocket configuration
export const WS_CONFIG = {
  PORT: 8080,
  HOST: '0.0.0.0'  // Listen on all network interfaces
};
