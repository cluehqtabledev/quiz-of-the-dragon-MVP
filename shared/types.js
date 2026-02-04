/**
 * Shared Type Definitions for Round Table Game System
 * TypeScript-style interfaces for documentation and validation
 */

// ============================================
// SESSION STATES
// ============================================

export const SESSION_STATES = {
  IDLE: 'IDLE',
  LOBBY: 'LOBBY',
  ROLE_ASSIGNMENT: 'ROLE_ASSIGNMENT',
  RULES_VIDEO: 'RULES_VIDEO',
  MINIGAME_ACTIVE: 'MINIGAME_ACTIVE',
  BREAK: 'BREAK',
  END_GAME: 'END_GAME'
};

// ============================================
// MINIGAME STATES
// ============================================

export const MINIGAME_STATES = {
  INIT: 'INIT',
  INSTRUCTIONS: 'INSTRUCTIONS',
  READY: 'READY',
  QUESTION: 'QUESTION',
  RESOLUTION: 'RESOLUTION',
  RESULTS: 'RESULTS',
  END: 'END'
};

// ============================================
// PLAYER ROLES
// ============================================

export const PLAYER_ROLES = {
  REGULAR: 'REGULAR',
  BLACK_KNIGHT: 'BLACK_KNIGHT'
};

// ============================================
// MINIGAME IDS
// ============================================

export const MINIGAME_IDS = {
  QUIZ_OF_THE_DRAGON: 'QUIZ_OF_THE_DRAGON',
  MEMORY_JOUSTING: 'MEMORY_JOUSTING',
  HOLY_HAND_GRENADE: 'HOLY_HAND_GRENADE',
  SPELL_WEAVING: 'SPELL_WEAVING',
  LADY_OF_THE_LAKE: 'LADY_OF_THE_LAKE',
  DUNGEONS_OF_CAMELOT: 'DUNGEONS_OF_CAMELOT',
  SWORDS_IN_THE_STONE: 'SWORDS_IN_THE_STONE'
};

// ============================================
// ROUND TABLE CONFIGURATION
// ============================================

export const ROUND_TABLE_CONFIG = {
  MAX_SEGMENTS: 8,
  SEGMENT_ANGLE: 45,  // 360 / 8
  CENTER_RADIUS: 100,
  OUTER_RADIUS: 400,
  ANIMATION_DURATION: 2000  // ms
};

// ============================================
// SESSION CONFIGURATION
// ============================================

export const SESSION_CONFIG = {
  TOTAL_TIME: 60,  // minutes
  BREAK_DURATION: 5,  // minutes
  MIN_PLAYERS: 2,
  MAX_PLAYERS: 8,
  BLACK_KNIGHT_COUNT: 1
};

// ============================================
// ECONOMY CONFIGURATION
// ============================================

export const ECONOMY_CONFIG = {
  // Quiz of the Dragon coin awards by stone position
  QOD_STONE_REWARDS: {
    1: 10,
    2: 25,
    3: 50,
    4: 75,
    5: 100,
    CENTER: 150
  },
  // Hint costs (future)
  HINT_COST: 50,
  // Sabotage costs (future)
  SABOTAGE_COST: 100
};

// ============================================
// TYPE DEFINITIONS (Documentation)
// ============================================

/**
 * @typedef {Object} Player
 * @property {string} id - Unique player identifier
 * @property {string} name - Player display name
 * @property {number} segmentIndex - Round table segment (0-7)
 * @property {string} role - PLAYER_ROLES value
 * @property {number} coins - Current coin balance
 * @property {boolean} connected - Connection status
 * @property {boolean} eliminated - Elimination status
 */

/**
 * @typedef {Object} SessionState
 * @property {string} state - SESSION_STATES value
 * @property {number} elapsedTime - Minutes elapsed
 * @property {number} remainingTime - Minutes remaining
 * @property {string} currentMiniGame - Active minigame ID or null
 * @property {number} bankTotal - Shared bank coins
 * @property {Array<Player>} players - Array of player objects
 */

/**
 * @typedef {Object} MiniGameState
 * @property {string} id - MINIGAME_IDS value
 * @property {string} name - Display name
 * @property {string} state - MINIGAME_STATES value
 * @property {number} currentQuestion - Question index
 * @property {number} totalQuestions - Total questions
 * @property {Object} questionData - Current question details
 * @property {Map<string, any>} submissions - Player submissions
 */

/**
 * @typedef {Object} RoundTableSegment
 * @property {number} index - Segment index (0-7)
 * @property {number} angle - Rotation angle in degrees
 * @property {Player|null} player - Assigned player or null
 * @property {string} highlightState - 'none'|'active'|'safe'|'burned'|'eliminated'
 * @property {number} x - Center X coordinate
 * @property {number} y - Center Y coordinate
 */

/**
 * @typedef {Object} EconomyTransaction
 * @property {string} playerId - Player receiving coins
 * @property {number} amount - Coin amount
 * @property {string} reason - Award reason
 * @property {number} timestamp - Transaction time
 * @property {boolean} banked - Whether coins are banked
 */
