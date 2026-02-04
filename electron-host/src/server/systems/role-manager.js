/**
 * Role Manager
 * Handles player role assignment and management
 * Manages Black Knight selection and private information delivery
 */

import { PLAYER_ROLES } from '../../../../shared/types.js';
import { SERVER_EVENTS } from '../../../../shared/events.js';

export class RoleManager {
  constructor(sessionManager) {
    this.sessionManager = sessionManager;
    this.playerRoles = new Map();  // playerId -> role
    this.blackKnightId = null;
    this.rolesAssigned = false;
  }

  /**
   * Assign roles to all players
   * Randomly selects one player as Black Knight
   * @param {Array<string>} playerIds - Array of player IDs
   */
  assignRoles(playerIds) {
    if (this.rolesAssigned) {
      console.warn('Roles already assigned for this session');
      return;
    }

    if (playerIds.length < 2) {
      throw new Error('Need at least 2 players to assign roles');
    }

    // Clear existing roles
    this.playerRoles.clear();

    // Randomly select Black Knight
    const blackKnightIndex = Math.floor(Math.random() * playerIds.length);
    this.blackKnightId = playerIds[blackKnightIndex];

    // Assign roles
    playerIds.forEach((playerId, index) => {
      const role = index === blackKnightIndex 
        ? PLAYER_ROLES.BLACK_KNIGHT 
        : PLAYER_ROLES.REGULAR;
      
      this.playerRoles.set(playerId, role);
    });

    this.rolesAssigned = true;

    console.log(`[RoleManager] Roles assigned. Black Knight: ${this.blackKnightId}`);
    console.log(`[RoleManager] Total players: ${playerIds.length}`);
  }

  /**
   * Send role reveals to all players
   * Black Knight receives private reveal
   */
  sendRoleReveals() {
    if (!this.rolesAssigned) {
      throw new Error('Cannot send role reveals: roles not assigned');
    }

    this.playerRoles.forEach((role, playerId) => {
      const payload = {
        role: role,
        isBlackKnight: role === PLAYER_ROLES.BLACK_KNIGHT
      };

      this.sessionManager.sendToPlayer(playerId, SERVER_EVENTS.ROLE_REVEAL, payload);
    });

    console.log('[RoleManager] Role reveals sent to all players');
  }

  /**
   * Get player's assigned role
   * @param {string} playerId
   * @returns {string} - PLAYER_ROLES value
   */
  getPlayerRole(playerId) {
    return this.playerRoles.get(playerId) || PLAYER_ROLES.REGULAR;
  }

  /**
   * Check if player is Black Knight
   * @param {string} playerId
   * @returns {boolean}
   */
  isBlackKnight(playerId) {
    return playerId === this.blackKnightId;
  }

  /**
   * Get Black Knight player ID
   * @returns {string|null}
   */
  getBlackKnightId() {
    return this.blackKnightId;
  }

  /**
   * Get Black Knight player object
   * @returns {Object|null}
   */
  getBlackKnightPlayer() {
    if (!this.blackKnightId) return null;
    return this.sessionManager.getPlayer(this.blackKnightId);
  }

  /**
   * Send private information to Black Knight
   * @param {Object} data - Private data payload
   */
  sendToBlackKnight(data) {
    if (!this.blackKnightId) {
      console.warn('[RoleManager] No Black Knight assigned');
      return;
    }

    this.sessionManager.sendToPlayer(
      this.blackKnightId, 
      SERVER_EVENTS.PRIVATE_INFO, 
      data
    );
  }

  /**
   * Get all players by role
   * @param {string} role - PLAYER_ROLES value
   * @returns {Array<string>} - Array of player IDs
   */
  getPlayersByRole(role) {
    const playerIds = [];
    this.playerRoles.forEach((playerRole, playerId) => {
      if (playerRole === role) {
        playerIds.push(playerId);
      }
    });
    return playerIds;
  }

  /**
   * Get role distribution summary
   * @returns {Object}
   */
  getRoleSummary() {
    const summary = {
      totalPlayers: this.playerRoles.size,
      regularCount: 0,
      blackKnightCount: 0,
      blackKnightId: this.blackKnightId
    };

    this.playerRoles.forEach((role) => {
      if (role === PLAYER_ROLES.BLACK_KNIGHT) {
        summary.blackKnightCount++;
      } else {
        summary.regularCount++;
      }
    });

    return summary;
  }

  /**
   * Reset roles for new session
   */
  reset() {
    this.playerRoles.clear();
    this.blackKnightId = null;
    this.rolesAssigned = false;
    console.log('[RoleManager] Roles reset');
  }

  /**
   * Export role state for session data
   * @returns {Object}
   */
  exportState() {
    return {
      rolesAssigned: this.rolesAssigned,
      blackKnightId: this.blackKnightId,
      playerRoles: Array.from(this.playerRoles.entries())
    };
  }
}
