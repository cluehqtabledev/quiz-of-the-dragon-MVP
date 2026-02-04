/**
 * Sound Effects Manager
 * Manages audio playback for game events
 */

export class SoundManager {
  constructor() {
    this.sounds = new Map();
    this.enabled = true;
    this.volume = 0.5;
    this.audioContext = null;
    this.initialized = false;
  }

  /**
   * Initialize audio context (must be called after user interaction)
   */
  initialize() {
    if (this.initialized) return;

    try {
      this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
      this.initialized = true;
      console.log('[SoundManager] Initialized');
    } catch (error) {
      console.error('[SoundManager] Failed to initialize:', error);
    }
  }

  /**
   * Load a sound
   * @param {string} name - Sound identifier
   * @param {string} url - Path to audio file
   */
  async loadSound(name, url) {
    try {
      const audio = new Audio(url);
      audio.volume = this.volume;
      audio.preload = 'auto';
      this.sounds.set(name, audio);
      console.log(`[SoundManager] Loaded: ${name}`);
    } catch (error) {
      console.error(`[SoundManager] Failed to load ${name}:`, error);
    }
  }

  /**
   * Play a sound
   * @param {string} name - Sound identifier
   * @param {boolean} loop - Whether to loop the sound
   */
  play(name, loop = false) {
    if (!this.enabled) return;

    const sound = this.sounds.get(name);
    if (!sound) {
      console.warn(`[SoundManager] Sound not found: ${name}`);
      return;
    }

    try {
      sound.currentTime = 0;
      sound.loop = loop;
      sound.volume = this.volume;
      sound.play().catch(err => console.error(`[SoundManager] Play error:`, err));
    } catch (error) {
      console.error(`[SoundManager] Error playing ${name}:`, error);
    }
  }

  /**
   * Stop a sound
   * @param {string} name - Sound identifier
   */
  stop(name) {
    const sound = this.sounds.get(name);
    if (sound) {
      sound.pause();
      sound.currentTime = 0;
    }
  }

  /**
   * Set volume (0-1)
   * @param {number} volume
   */
  setVolume(volume) {
    this.volume = Math.max(0, Math.min(1, volume));
    this.sounds.forEach(sound => {
      sound.volume = this.volume;
    });
  }

  /**
   * Toggle sound on/off
   * @param {boolean} enabled
   */
  setEnabled(enabled) {
    this.enabled = enabled;
    if (!enabled) {
      this.sounds.forEach(sound => sound.pause());
    }
  }

  /**
   * Preload all game sounds
   */
  async preloadGameSounds() {
    // Note: In production, these would be actual audio files
    // For now, using placeholder URLs
    const soundFiles = {
      'connect': '/sounds/connect.mp3',
      'question_start': '/sounds/question_start.mp3',
      'countdown_tick': '/sounds/tick.mp3',
      'submit': '/sounds/submit.mp3',
      'correct': '/sounds/correct.mp3',
      'wrong': '/sounds/wrong.mp3',
      'safe': '/sounds/safe.mp3',
      'burned': '/sounds/burned.mp3',
      'dragon_roar': '/sounds/dragon_roar.mp3',
      'coin_earned': '/sounds/coin.mp3',
      'role_reveal': '/sounds/role_reveal.mp3',
      'break_start': '/sounds/break.mp3',
      'game_end': '/sounds/game_end.mp3',
      'victory': '/sounds/victory.mp3',
      'purchase': '/sounds/purchase.mp3',
      'sabotage': '/sounds/sabotage.mp3'
    };

    const loadPromises = Object.entries(soundFiles).map(([name, url]) =>
      this.loadSound(name, url).catch(() => console.log(`Sound ${name} not available`))
    );

    await Promise.allSettled(loadPromises);
  }
}

// Singleton instance
export const soundManager = new SoundManager();
