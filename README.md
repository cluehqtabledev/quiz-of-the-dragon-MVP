Quiz of the Dragon - Phase 1 MVP

A multiplayer tabletop quiz game built with Electron and WebSockets.

Phase 1 Scope

This is a prototype/MVP designed to validate:
- Real-time multiplayer communication
- Game state synchronization
- Overall architecture

NOT included in Phase 1:
- Production polish
- Advanced animations
- Cloud services
- Authentication

Requirements

- Windows OS (Electron host)
- Node.js (v18 or higher recommended)
- Browser-enabled devices for tablets (Raspberry Pi touchscreens, tablets, or any device with a web browser)
- All devices must be on the same local network

Setup Instructions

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
6. Click Connect

Serving tablet-ui locally (optional):

You can use Python's built-in HTTP server:

cd tablet-ui
python -m http.server 8000

Then on tablets, navigate to: http://YOUR_IP:8000

How to Play

Host Controls

1. Start Session - Allows players to connect
2. Start Game - Begins the first question (requires 2+ players)
3. Resolve Round - Calculates and displays results after players submit answers
4. Continue - Advances to next round or shows final results
5. End Session - Ends the game and returns to idle state

Gameplay Flow

1. Host starts a session
2. Players connect from tablets
3. Host starts the game when ready
4. Question appears on projector and tablets
5. Players submit numerical guesses using slider
6. Host resolves the round
7. System calculates which **segment** contains the correct answer
8. Players in the safe segment survive; others are "burned"
9. Results displayed
10. Continue to next round or view final results

---

Project Structure

QuizOfTheDragon-MVP/
  electron-host/ (Electron app for host and projector)
    main.js (Electron main process)
    preload.js (Context bridge)
    package.json
    src/
      server/
        websocket-server.js (WebSocket server)
        game-state-manager.js (Authoritative game state)
      renderer/
        projector.html (Main game board view)
        projector.js
        host-panel.html (Admin control panel)
        host-panel.js
        styles.css
    data/
      questions.json (Hardcoded questions)
  tablet-ui/ (Browser UI for players)
    index.html
    app.js (Client WebSocket and UI logic)
    styles.css
  shared/ (Shared constants and types)
    events.js (WebSocket event definitions)
    game-constants.js (Game rules and states)
  README.md

Configuration

Change WebSocket Port

Edit shared/game-constants.js:

export const WS_CONFIG = {
  PORT: 8080,
  HOST: '0.0.0.0'
};

Change Number of Rounds

Edit shared/game-constants.js:

export const GAME_CONFIG = {
  MIN_PLAYERS: 2,
  MAX_PLAYERS: 3,
  TOTAL_ROUNDS: 3,
};

Add or Edit Questions

Edit electron-host/data/questions.json:

{
  "text": "Your question here?",
  "minValue": 0,
  "maxValue": 100,
  "correctAnswer": 42,
  "unit": "units"
}

Game Logic (Safe Segment Calculation)

The game divides the answer range into equal segments (one per player).

Example with 3 players:
- Question: "How many km to the Moon?" (Range: 100,000 - 500,000)
- Segment 1: 100,000 - 233,333
- Segment 2: 233,333 - 366,666
- Segment 3: 366,666 - 500,000

If the correct answer is 384,400 km, it falls in Segment 3.

Players who submitted values in Segment 3 are SAFE. Others are BURNED.

Session Data

Session results are automatically saved to:

electron-host/data/session_<timestamp>.json

This includes:
- Questions asked
- Player submissions
- Round results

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

Known Limitations (Phase 1 MVP)

- No authentication or player validation
- No persistence beyond in-memory state
- No recovery from disconnections
- Placeholder visuals only
- Manual progression required (no timers)
- Fixed to 2-3 players (architecture supports 8)

Next Steps (Phase 2+)

Not included in this MVP:
- Auto-progression with timers
- Enhanced animations and visual effects
- Support for 4-8 players
- Multiple mini-games
- Persistent leaderboards
- Reconnection handling
- Admin tooling

License

This is a prototype project. No license specified.

Testing Checklist

- Electron host starts successfully
- Control panel and projector windows appear
- WebSocket server starts on port 8080
- Players can connect from tablets
- Player names appear in lobby
- Game starts when host clicks "Start Game"
- Questions display on both projector and tablets
- Players can submit answers via slider
- Round resolves correctly with safe/burned results
- Multiple rounds progress correctly
- Final results display at end of game
- Session data is saved to JSON

Built for Phase 1 MVP - Quiz of the Dragon
