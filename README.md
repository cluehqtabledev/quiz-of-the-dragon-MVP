Quiz of the Dragon - Round Table Edition

A multiplayer tabletop game system built with Electron and WebSockets, featuring the iconic Round Table, 4 distinct mini-games, player roles, hints, sabotages, and a dynamic economy system.

Current Status: Phase 4 COMPLETE

All 4 mini-games are now fully playable with complete tablet UIs and server logic.

Phase 4 Features

Four Complete Mini-Games
1. Quiz of the Dragon - Estimation game with 8 questions, 20-second timer
2. Memory Jousting - Sequence memory game with increasing difficulty (3 to 6 segments)
3. Holy Hand Grenade - Hot-potato style game with random explosions
4. Spell Weaving - Pattern tracing game with 8 predefined spells

Economy System
- Individual player coins earned through gameplay
- Shared team bank for strategic pooling
- Coin choice after each game: Keep or Bank

Break Phase Features
- 5-minute breaks between games
- 4 Hints Available:
  - REVEAL_ANSWER (15 coins) - See correct answer in Quiz
  - EXTRA_TIME (10 coins) - Get +10 seconds in Quiz
  - ELIMINATE_WRONG (20 coins) - Remove 2 wrong options in Quiz
  - PEEK_OTHERS (25 coins) - See other players' submissions in Quiz
- 4 Sabotages Available:
  - SWAP_ANSWER (20 coins) - Swap your answer with target's in Quiz
  - FREEZE_PLAYER (15 coins) - Target cannot submit for 1 round
  - SCRAMBLE_UI (10 coins) - Scramble target's interface
  - STEAL_COINS (30 coins) - Steal 25 coins if target answers correctly

Role System
- Random Black Knight assignment with secret advantages
- Role reveal screens at game start
- Special abilities for roleplay

Round Table Visualization
- Circular 8-segment SVG board on projector
- Answer line visualization
- Ring of fire countdown
- Dragon fire sweep animations
- Real-time segment updates (green/red)
- Game-specific animations (grenade, spell patterns)

Session Management
- 60-minute sessions with automatic game cycling
- Random game selection (no repeats until all played)
- Leaderboard with file-based persistence
- Session history saved for every game
- Active player tracking

Phase Evolution

Phase 1 (MVP)
- Basic Quiz of the Dragon gameplay
- WebSocket multiplayer
- Host panel + projector

Phase 2
- Ring-of-fire countdown animations
- Dragon fire sweep visuals
- Enhanced question mechanics

Phase 3
- 8 questions per game
- 20-second timers
- Answer Line visualization
- Distance-based scoring

Phase 4 COMPLETE
- Round Table Framework - Full session orchestration
- 4 Playable Mini-Games - All with complete UIs
- Hints and Sabotages - 8 power-ups total
- Economy System - Coins, bank, purchases
- Break Phases - Strategic intermissions
- Role System - Black Knight mechanics
- Advanced Visualizations - Projector animations
- Game Cycling - Randomized selection
- Session Persistence - History and leaderboards

Phase 5 (Next)
- Professional audio files
- Visual polish and animations
- Automated testing suite
- Configuration UI
- Accessibility features
- Production deployment prep

Documentation

- QUICK_START_TESTING.md - 5-minute test of all 4 games
- PHASE_4_ARCHITECTURE.md - System architecture overview
- MILESTONE_4_DELIVERY.md - Phase 4 documentation
- MILESTONE_1_DELIVERY.md - Phase 1 documentation

Requirements

- Windows OS (Electron host)
- Node.js (v18 or higher recommended)
- Browser-enabled devices for tablets (Raspberry Pi touchscreens, tablets, or any device with a web browser)
- All devices must be on the same local network

Quick Start

1. Install Dependencies (Electron Host)

Navigate to the electron-host folder and install dependencies:

cd electron-host
npm install

2. Start the Electron Host

From the electron-host folder:

npm start

This will:
- Launch the Host Control Panel window
- Launch the Projector Display window (connect to projector/TV)
- Start the WebSocket server on port 8080

3. Get Your Local IP Address

Players need to connect to your host machine's IP address.

On Windows (PowerShell):

ipconfig

Look for your IPv4 Address (e.g., 192.168.1.100)

4. Connect Players (Tablets)

On each tablet/player device:

1. Open a web browser
2. Navigate to the tablet-ui folder path (serve it via a local server, or copy files to the device)
3. Open index.html in the browser
4. Enter player name
5. Enter the host's IP address (e.g., 192.168.1.100)
6. Click "Connect to Game"

Serving tablet-ui locally (optional):

You can use Python's built-in HTTP server:

cd tablet-ui
python -m http.server 8000

Then on tablets, navigate to: http://YOUR_IP:8000

How to Play (Phase 4)

Host Controls

1. Start Session - Opens lobby for player connections
2. Begin Game - Assigns roles and starts first mini-game (requires 2+ players)
3. Skip Break - Skips break phase to start next game immediately
4. End Session - Terminates current session and shows final stats

Complete Session Flow

1. Lobby Phase
   - Host starts session
   - Players connect from tablets
   - Players see waiting screen

2. Role Assignment
   - System randomly selects one Black Knight
   - Role reveal screens shown on tablets for 5 seconds
   - Players automatically accept roles

3. First Mini-Game (Quiz of the Dragon)
   - 6 questions with 20-second timers
   - Players submit numerical answers
   - Black Knight secretly sees correct answer
   - Results calculated based on answer distance
   - Coins awarded (10-150 per player based on rank)
   - Coins auto-banked to shared pool

4. Break Phase
   - 5-minute countdown
   - Players see their coins and bank total
   - Hints/sabotages purchasable here
   - Auto-advances or host can skip

5. Additional Mini-Games
   - System selects next game based on remaining time
   - Repeat game to break cycle

6. Session End
   - Final statistics displayed
   - Player coin totals
   - Bank total
   - Game history
   - Session resets to lobby

Gameplay Details

Quiz of the Dragon
- Questions: 6 per game
- Timer: 20 seconds per question
- Mechanics: Numerical estimation
- Black Knight Advantage: Sees correct answer privately
- Coin Rewards: 
  - 1st place: 150 coins
  - 2nd place: 100 coins
  - 3rd place: 75 coins
  - 4th place: 50 coins
  - 5th place: 25 coins
  - 6th place: 10 coins
- Banking: All earned coins auto-deposit to team bank

Memory Jousting
- 4 rounds with increasing difficulty
- Sequence lengths: 3, 4, 5, 6 segments
- Players must memorize and repeat segment sequences
- Perfect match required for points

Holy Hand Grenade
- 3 rounds of hot-potato gameplay
- Random explosion timer (15-30 seconds)
- Players pass grenade to eliminate opponents
- Survival earns points

Spell Weaving
- 5 spells with varying patterns
- Pattern lengths: 4 to 8 segments
- Players trace spell patterns on canvas
- Accuracy-based scoring (80%+ for max points)

Round Table Visualization
- 8 segments in circular layout
- Players assigned to segments on connection
- Segments highlight during gameplay
- Animations: Ring-of-fire, dragon sweep, grenade pass, spell patterns
- Center displays bank total

Project Structure

QuizOfTheDragon-MVP/
  electron-host/
    main.js
    preload.js
    package.json
    src/
      server/
        round-table-websocket-server.js
        session-manager.js
        break-phase-manager.js
        coin-manager.js
        leaderboard-manager.js
        role-manager.js
        games/
          mini-game-interface.js
          quiz-of-the-dragon.js
          memory-jousting.js
          holy-hand-grenade.js
          spell-weaving.js
      renderer/
        projector.html
        projector.js
        host-panel.html
        host-panel.js
        round-table-renderer.js
        styles.css
    data/
      questions.json
  tablet-ui/
    index.html
    app.js
    styles.css
  shared/
    events.js
    game-constants.js
  README.md

Configuration

Change WebSocket Port

Edit shared/game-constants.js:

export const WS_CONFIG = {
  PORT: 8080,
  HOST: '0.0.0.0'
};

Change Session Duration

Edit electron-host/src/server/session-manager.js:

const SESSION_DURATION_MS = 60 * 60 * 1000; // 60 minutes

Add or Edit Questions

Edit electron-host/data/questions.json:

{
  "text": "Your question here?",
  "minValue": 0,
  "maxValue": 100,
  "correctAnswer": 42,
  "unit": "units"
}

Session Data

Session results are automatically saved to:

electron-host/data/session_[timestamp].json

This includes:
- All games played
- Player submissions
- Round results
- Final leaderboard

Troubleshooting

Players can't connect
- Ensure all devices are on the same network
- Check firewall settings (allow port 8080)
- Verify the IP address is correct
- Try using localhost if testing on the same machine

Electron won't start
- Make sure you ran npm install in the electron-host folder
- Check Node.js version: node --version (should be v18+)

Questions not loading
- Verify electron-host/data/questions.json exists
- Check JSON syntax is valid

Game not progressing
- Check browser console for errors
- Verify WebSocket connection established
- Ensure all players have submitted answers

Known Limitations

- Sound effects use basic oscillator tones (no professional audio)
- Canvas animations could be optimized for lower-end devices
- Error handling is basic (needs retry logic and better messages)
- No offline mode (requires active WebSocket connection)
- Session data stored in memory (lost on server restart)

Testing Checklist

- Electron host starts successfully
- Control panel and projector windows appear
- WebSocket server starts on port 8080
- Players can connect from tablets
- Player names appear in lobby
- Game starts when host clicks "Begin Game"
- All 4 mini-games playable end-to-end
- Questions display on both projector and tablets
- Players can interact with all game UIs
- Round resolves correctly with proper scoring
- Break phases show with purchasing options
- Hints and sabotages work correctly
- Coins awarded and tracked properly
- Session history saved to JSON
- Final leaderboard displays correctly

License

This is a prototype project. No license specified.

Built for Phase 4 - Quiz of the Dragon Round Table Edition


