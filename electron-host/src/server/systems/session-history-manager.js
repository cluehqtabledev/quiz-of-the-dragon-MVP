/**
 * Session History Manager
 * Persists and retrieves session data
 */

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export class SessionHistoryManager {
  constructor() {
    this.sessionsDir = path.join(__dirname, '../../../data/sessions');
    this.currentSession = null;
    this.ensureDirectoryExists();
  }

  /**
   * Ensure sessions directory exists
   */
  async ensureDirectoryExists() {
    try {
      await fs.mkdir(this.sessionsDir, { recursive: true });
    } catch (error) {
      console.error('[SessionHistory] Failed to create directory:', error);
    }
  }

  /**
   * Start tracking a new session
   * @param {Object} sessionData - Initial session data
   */
  startSession(sessionData) {
    this.currentSession = {
      sessionId: `session_${Date.now()}`,
      startTime: Date.now(),
      endTime: null,
      ...sessionData,
      players: new Map(sessionData.players || []),
      gameHistory: [],
      economyHistory: [],
      events: []
    };

    console.log(`[SessionHistory] Started tracking session: ${this.currentSession.sessionId}`);
    return this.currentSession.sessionId;
  }

  /**
   * Log a session event
   * @param {string} type - Event type
   * @param {Object} data - Event data
   */
  logEvent(type, data) {
    if (!this.currentSession) return;

    this.currentSession.events.push({
      type,
      data,
      timestamp: Date.now()
    });
  }

  /**
   * Log game completion
   * @param {Object} gameData
   */
  logGameComplete(gameData) {
    if (!this.currentSession) return;

    this.currentSession.gameHistory.push({
      ...gameData,
      timestamp: Date.now()
    });
  }

  /**
   * Log economy transaction
   * @param {Object} transaction
   */
  logTransaction(transaction) {
    if (!this.currentSession) return;

    this.currentSession.economyHistory.push({
      ...transaction,
      timestamp: Date.now()
    });
  }

  /**
   * End current session and save to disk
   * @param {Object} finalData - Final session state
   */
  async endSession(finalData) {
    if (!this.currentSession) {
      console.warn('[SessionHistory] No active session to end');
      return null;
    }

    this.currentSession.endTime = Date.now();
    this.currentSession.duration = this.currentSession.endTime - this.currentSession.startTime;
    this.currentSession = {
      ...this.currentSession,
      ...finalData,
      players: Array.from(this.currentSession.players.entries())
    };

    const fileName = `${this.currentSession.sessionId}.json`;
    const filePath = path.join(this.sessionsDir, fileName);

    try {
      await fs.writeFile(filePath, JSON.stringify(this.currentSession, null, 2));
      console.log(`[SessionHistory] Saved session to ${fileName}`);

      const sessionData = this.currentSession;
      this.currentSession = null;

      return sessionData;
    } catch (error) {
      console.error('[SessionHistory] Failed to save session:', error);
      return null;
    }
  }

  /**
   * Load a session from disk
   * @param {string} sessionId
   * @returns {Object|null}
   */
  async loadSession(sessionId) {
    const filePath = path.join(this.sessionsDir, `${sessionId}.json`);

    try {
      const data = await fs.readFile(filePath, 'utf-8');
      return JSON.parse(data);
    } catch (error) {
      console.error(`[SessionHistory] Failed to load ${sessionId}:`, error);
      return null;
    }
  }

  /**
   * List all saved sessions
   * @returns {Array<string>} - Session IDs
   */
  async listSessions() {
    try {
      const files = await fs.readdir(this.sessionsDir);
      return files
        .filter(file => file.endsWith('.json'))
        .map(file => file.replace('.json', ''))
        .sort()
        .reverse(); // Most recent first
    } catch (error) {
      console.error('[SessionHistory] Failed to list sessions:', error);
      return [];
    }
  }

  /**
   * Get summary of recent sessions
   * @param {number} limit - Number of sessions to retrieve
   * @returns {Array}
   */
  async getRecentSessions(limit = 10) {
    const sessionIds = await this.listSessions();
    const recentIds = sessionIds.slice(0, limit);

    const summaries = await Promise.all(
      recentIds.map(async id => {
        const session = await this.loadSession(id);
        if (!session) return null;

        return {
          sessionId: id,
          startTime: session.startTime,
          duration: session.duration,
          playerCount: session.players.length,
          gamesPlayed: session.gameHistory.length,
          totalCoins: session.economyHistory.reduce((sum, t) => sum + Math.abs(t.amount || 0), 0)
        };
      })
    );

    return summaries.filter(s => s !== null);
  }

  /**
   * Delete a session
   * @param {string} sessionId
   */
  async deleteSession(sessionId) {
    const filePath = path.join(this.sessionsDir, `${sessionId}.json`);

    try {
      await fs.unlink(filePath);
      console.log(`[SessionHistory] Deleted session: ${sessionId}`);
      return true;
    } catch (error) {
      console.error(`[SessionHistory] Failed to delete ${sessionId}:`, error);
      return false;
    }
  }

  /**
   * Delete old sessions (keep last N)
   * @param {number} keepCount - Number of recent sessions to keep
   */
  async pruneOldSessions(keepCount = 50) {
    const sessionIds = await this.listSessions();

    if (sessionIds.length <= keepCount) {
      return 0;
    }

    const toDelete = sessionIds.slice(keepCount);
    let deleted = 0;

    for (const id of toDelete) {
      if (await this.deleteSession(id)) {
        deleted++;
      }
    }

    console.log(`[SessionHistory] Pruned ${deleted} old sessions`);
    return deleted;
  }
}
