Phase 4: Round Table Framework

What We Built

Phase 4 takes the basic Quiz of the Dragon game and turns it into a full game show system. We now support multiple mini-games, player roles like the Black Knight, a coin economy, and a big circular game board that shows on the projector.

Why We Built It This Way

We designed the system around a few key ideas. First, adding new games should be easy - just plug them in without changing existing code. Second, we separated the big picture stuff (managing sessions, tracking roles and money) from individual game logic. Third, everything follows clear state machines so you always know what's happening next. Fourth, all the real logic happens on the server - the tablets and projector just show what the server tells them. Finally, everything reacts to events from the server automatically.

How a Session Flows

When you start a game, it goes: waiting in lobby, assigning roles, playing a mini-game, taking a break, playing another game, break, more games until time runs out, final results.

Each mini-game internally goes through: setup, showing instructions, getting ready, actual gameplay, showing results, cleanup.

The Big Picture Components

Session Manager runs the whole show. It keeps track of time (60 minutes total), picks which game to play next based on how much time is left, and handles moving between games and breaks.

Mini-Game Interface is what all games follow. Every game implements the same basic methods so the Session Manager can control any game the same way. Games are completely isolated from each other.

Player Roles happen at session start. One random player becomes the Black Knight and gets advantages like seeing correct answers early. Only the server knows who it is, and only that player's tablet shows the role card.

Economy System tracks coins. You earn coins by doing well in games. There's also a shared team bank. Right now coins bank automatically, but later you'll spend them on hints or sabotages during breaks.

Round Table Board is the circular display on the projector. It has 8 fixed spots arranged like a clock, starting with Player 1 at the top. The board shows animations like fire effects and highlights different segments based on what's happening.

File Organization

electron-host is the main app with:
- session-manager.js running everything
- games folder with quiz-of-the-dragon.js and future game stubs
- systems folder with role-manager.js, economy-manager.js, and break-phase-manager.js  
- renderer folder with projector.js and round-table-renderer.js for the circular display

tablet-ui is what players see on their devices with app.js, index.html, and styles.

shared has code used by both server and client like events.js and game-constants.js.

Session States

IDLE - no game running
LOBBY - waiting for players
ROLE_ASSIGNMENT - picking the Black Knight
MINIGAME_ACTIVE - a game is playing
BREAK - rest time between games
END_GAME - wrapping up

Game States

Every game goes: INIT, INSTRUCTIONS, READY, QUESTION, RESOLUTION, RESULTS, END

Making a Game

To create a mini-game, extend IMiniGame and implement:
- initialize for setup
- start to begin
- handlePlayerInput to process what players do
- calculateResults to figure out who won
- awardCoins to give rewards
- end to clean up

The Black Knight Role

At session start, we randomly pick one player to be the Black Knight. They get special powers. In Quiz of the Dragon, they see the right answer before submitting. The role is secret - only that player's tablet shows it. The server keeps the role mapping secure and sends a private message just to that player.

Coin Economy

You earn coins by doing well in games. In Quiz of the Dragon, placement determines coins: 1st gets 150, 2nd gets 100, 3rd gets 75, 4th gets 50, 5th gets 25, 6th gets 10.

Coins automatically go into the shared team bank after each round. You can't lose banked coins. Later we'll add spending coins on hints or sabotages during breaks.

Break Phases

After each game, there's a 5-minute break. The screen shows a countdown timer, the bank total, and each player's coins. When time runs out, the next game starts automatically. The host can also skip the break manually.

Round Table Details

The table has 8 segments in a circle. Player 1 sits at 12 o'clock, then others go clockwise. Empty spots if fewer than 8 players. The center shows the bank total and animations.

Each segment can light up in different ways: active (it's their turn), safe (protected), burned (hit by dragon fire), or eliminated (out). The segment shows the player's avatar and current coins.

For Quiz of the Dragon specifically, there's an Answer Line that wraps around the circle showing where everyone's answer falls between min and max values. A ring of fire counts down around the edge during questions. The dragon sweeps from the center burning segments.

How Everything Talks

The Session Manager calls game.initialize to start a game. When done, the game emits an event back. Session Manager decides whether to go to break or start the next game.

Games award coins by calling economyManager.awardCoins. The break screen asks economyManager.getBalances to show totals.

Games check roleManager.getPlayerRole to see if someone is the Black Knight. Private data goes through roleManager.sendPrivateInfo so only the right player sees it.

The WebSocket server broadcasts state changes to everyone and routes private messages to specific players.

Implementation Steps

First we created session-manager.js with all the states, then mini-game-interface.js as the base class. Updated events.js with new message types.

Built role-manager.js and the random Black Knight picker. Added the role card UI on tablets.

Created economy-manager.js for tracking coins and the bank. Updated displays to show coin amounts.

Made round-table-renderer.js for the circular board with SVG. Set up the 8-segment layout.

Built break-phase-manager.js with the 5-minute countdown and auto-advance.

Extracted all Quiz of the Dragon logic into its own file implementing IMiniGame. Added 8 questions instead of 3. Added Answer Line, ring of fire, dragon fire animations. Wired up Black Knight answer reveals and distance feedback. Implemented the coin awards.

Finally connected everything through the Session Manager, tested the full flow from lobby to game end, and verified with different player counts.

Adding New Games

Create a new file in the games folder extending IMiniGame. Implement all the required methods. Register it in session-manager.js. Add any data files to the data folder. That's it.

Performance Notes

SVG animations run at 60fps using requestAnimationFrame. State updates are debounced so we don't spam the network. Game modules load lazily. WebSocket messages batch efficiently.

Current Limits

8 players max because of the 8-segment table. WebSocket server handles around 100 concurrent connections. Question bank can grow to 1000+ questions easily. Session data lives in memory with no persistence yet.

Error handling includes graceful degradation on network problems, state recovery if clients desync, timeouts on all async operations, and comprehensive logging.

That's the architecture. It's extensible, maintainable, and ready for the next mini-games.

To add a new mini-game to the system, create a new file in the games directory with your game name. The new game should extend the IMiniGame base class. Implement all required methods including initialize, start, handlePlayerInput, calculateResults, awardCoins, and end. Register your game in the session-manager.js game pool so it can be selected during sessions. Add any game-specific questions or data files to the data directory.

Adding New Roles

To add roles beyond Black Knight, extend the role-manager.js file with the new role type. Add role-specific logic to relevant games that should interact with that role. Update the tablet UI to show the new role reveal screen with appropriate graphics and description.

Adding Hints and Sabotages

To implement the hint and sabotage system, start by extending break-phase-manager.js with UI and logic for browsing available options. Add purchase logic to economy-manager.js that deducts coins and grants the purchase. Implement the actual effects of hints and sabotages in the relevant games. Update the break phase UI with buttons and descriptions for available purchases.

Optimizations

SVG animations use requestAnimationFrame for smooth rendering at 60 frames per second. State updates are debounced to prevent flooding the network with rapid changes. Game modules are lazy loaded only when needed rather than all at startup. WebSocket messages are batched efficiently to reduce network overhead.

Browser Compatibility

The system requires modern browsers with SVG support for the circular table visualization. CSS Grid is used for layouts which is supported in all current browsers. The Web Audio API provides sound effects. Fallbacks for older browsers are not a priority as the game targets current devices.

Scalability Limits

The current implementation supports up to 8 players per session due to the 8-segment table design. The WebSocket server can handle approximately 100 concurrent connections, allowing multiple simultaneous game sessions. The question bank can scale to 1000 or more questions without performance issues. Session data is currently stored in memory with no persistence, meaning data is lost if the server restarts.

Error Handling

The system includes graceful degradation when network issues occur. State recovery mechanisms attempt to resynchronize clients if they fall out of sync. All asynchronous operations have timeout handling to prevent hanging. Comprehensive error logging helps with debugging and monitoring.
