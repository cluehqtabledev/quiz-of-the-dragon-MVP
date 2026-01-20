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
  QUESTION_TIMEOUT: 'QUESTION_TIMEOUT',
  ERROR: 'ERROR'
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
