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
  PLAYER_DISCONNECT: 'PLAYER_DISCONNECT',
  ACCEPT_ROLE: 'ACCEPT_ROLE',
  PLAYER_READY: 'PLAYER_READY',
  SKIP_VIDEO: 'SKIP_VIDEO',
  PURCHASE_HINT: 'PURCHASE_HINT',
  ACTIVATE_SABOTAGE: 'ACTIVATE_SABOTAGE',
  CHOOSE_COIN_DESTINATION: 'CHOOSE_COIN_DESTINATION',
  // Memory Jousting events
  SUBMIT_SEQUENCE: 'SUBMIT_SEQUENCE',
  // Holy Hand Grenade events
  PASS_GRENADE: 'PASS_GRENADE',
  // Spell Weaving events
  SUBMIT_PATTERN: 'SUBMIT_PATTERN'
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
  QUESTION_TIMEOUT: 'QUESTION_TIMEOUT',
  ERROR: 'ERROR',
  // Phase 4: Round Table events
  SESSION_STATE_UPDATE: 'SESSION_STATE_UPDATE',
  ROLE_REVEAL: 'ROLE_REVEAL',
  MINIGAME_START: 'MINIGAME_START',
  MINIGAME_END: 'MINIGAME_END',
  BREAK_START: 'BREAK_START',
  BREAK_END: 'BREAK_END',
  COINS_AWARDED: 'COINS_AWARDED',
  BANK_UPDATE: 'BANK_UPDATE',
  SEGMENT_UPDATE: 'SEGMENT_UPDATE',
  ANIMATION_TRIGGER: 'ANIMATION_TRIGGER',
  PRIVATE_INFO: 'PRIVATE_INFO'
};

// ============================================
// EVENT PAYLOAD TYPES (Documentation)
// ============================================

/**
 * PLAYER_CONNECT
 * @payload {
 *   playerName: string,
 *   deviceId: string
 * }
 */

/**
 * SUBMIT_ANSWER
 * @payload {
 *   playerId: string,
 *   value: number,
 *   timestamp: number
 * }
 */

/**
 * CONNECTION_ACK
 * @payload {
 *   playerId: string,
 *   playerName: string
 * }
 */

/**
 * GAME_STATE_UPDATE
 * @payload {
 *   state: 'IDLE' | 'LOBBY' | 'QUESTION' | 'RESOLUTION' | 'RESULTS',
 *   players: Array<{
 *     id: string,
 *     name: string,
 *     connected: boolean,
 *     submitted: boolean
 *   }>,
 *   currentRound: number,
 *   totalRounds: number
 * }
 */

/**
 * QUESTION_START
 * @payload {
 *   roundNumber: number,
 *   question: {
 *     text: string,
 *     minValue: number,
 *     maxValue: number,
 *     unit: string
 *   },
 *   timeLimit: number | null
 * }
 */

/**
 * ROUND_RESULTS
 * @payload {
 *   correctAnswer: number,
 *   safeSegment: { min: number, max: number },
 *   results: Array<{
 *     playerId: string,
 *     playerName: string,
 *     submittedValue: number,
 *     isSafe: boolean
 *   }>
 * }
 */

/**
 * GAME_END
 * @payload {
 *   finalStandings: Array<{
 *     playerId: string,
 *     playerName: string,
 *     roundsSurvived: number
 *   }>
 * }
 */
