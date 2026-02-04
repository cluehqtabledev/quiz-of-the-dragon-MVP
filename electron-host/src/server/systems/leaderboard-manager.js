/**
 * Leaderboard Manager
 * Tracks player performance across sessions
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export class LeaderboardManager {
  constructor() {
    this.leaderboard = [];
    this.currentSession = null;
    this.leaderboardPath = path.join(__dirname, '../../data/leaderboard.json');
    this.ensureDataDirectory();
    this.loadFromFile();
  }

  /**
   * Ensure data directory exists
   */
  ensureDataDirectory() {
    const dataDir = path.dirname(this.leaderboardPath);
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
      console.log('[Leaderboard] Created data directory:', dataDir);
    }
  }

  /**
   * Load leaderboard from file
   */
  loadFromFile() {
    try {
      if (fs.existsSync(this.leaderboardPath)) {
        const data = fs.readFileSync(this.leaderboardPath, 'utf8');
        this.leaderboard = JSON.parse(data);
        console.log(`[Leaderboard] Loaded ${this.leaderboard.length} entries from file`);
      } else {
        console.log('[Leaderboard] No existing leaderboard file, starting fresh');
      }
    } catch (error) {
      console.error('[Leaderboard] Failed to load from file:', error);
      this.leaderboard = [];
    }
  }

  /**
   * Save leaderboard to file
   */
  saveToFile() {
    try {
      fs.writeFileSync(this.leaderboardPath, JSON.stringify(this.leaderboard, null, 2), 'utf8');
      console.log('[Leaderboard] Saved to file');
    } catch (error) {
      console.error('[Leaderboard] Failed to save to file:', error);
    }
  }

  /**
   * Add session results to leaderboard
   * @param {Object} sessionData
   */
  addSessionResult(sessionData) {
    const { playerName, playerId, finalCoins, gamesPlayed, bankContribution, rank, timestamp } = sessionData;

    // Check if player exists in leaderboard
    const existingIndex = this.leaderboard.findIndex(entry => entry.playerId === playerId);

    if (existingIndex >= 0) {
      // Update existing entry
      const existing = this.leaderboard[existingIndex];
      existing.totalSessions++;
      existing.totalCoins += finalCoins;
      existing.totalGamesPlayed += gamesPlayed;
      existing.totalBankContribution += bankContribution;
      existing.bestRank = Math.min(existing.bestRank || rank, rank);
      existing.lastPlayed = timestamp;
      existing.averageCoins = Math.round(existing.totalCoins / existing.totalSessions);
    } else {
      // Add new entry
      this.leaderboard.push({
        playerId,
        playerName,
        totalSessions: 1,
        totalCoins: finalCoins,
        totalGamesPlayed: gamesPlayed,
        totalBankContribution: bankContribution,
        bestRank: rank,
        lastPlayed: timestamp,
        averageCoins: finalCoins
      });
    }

    this.sortLeaderboard();
    this.saveToFile();

    console.log(`[Leaderboard] Added session for ${playerName}`);
  }

  /**
   * Sort leaderboard by total coins (descending)
   */
  sortLeaderboard() {
    this.leaderboard.sort((a, b) => b.totalCoins - a.totalCoins);
  }

  /**
   * Get top N players
   * @param {number} limit
   * @returns {Array}
   */
  getTopPlayers(limit = 10) {
    return this.leaderboard.slice(0, limit);
  }

  /**
   * Get player stats
   * @param {string} playerId
   * @returns {Object|null}
   */
  getPlayerStats(playerId) {
    return this.leaderboard.find(entry => entry.playerId === playerId) || null;
  }

  /**
   * Get player rank
   * @param {string} playerId
   * @returns {number} 1-based rank, or -1 if not found
   */
  getPlayerRank(playerId) {
    const index = this.leaderboard.findIndex(entry => entry.playerId === playerId);
    return index >= 0 ? index + 1 : -1;
  }

  /**
   * Clear all leaderboard data
   */
  clear() {
    this.leaderboard = [];
    this.saveToStorage();
    console.log('[Leaderboard] Cleared');
  }

  /**
   * Export leaderboard data
   * @returns {Array}
   */
  export() {
    return JSON.parse(JSON.stringify(this.leaderboard));
  }
}
