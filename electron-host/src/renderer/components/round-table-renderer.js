/**
 * Round Table Renderer
 * Manages circular board visualization with 8 player segments
 * Handles animations, highlighting, and avatar placement
 */

import { ROUND_TABLE_CONFIG } from '../../../../shared/types.js';

export class RoundTableRenderer {
  constructor(containerElement) {
    this.container = containerElement;
    this.segments = [];
    this.players = [];
    this.svg = null;
    this.centerX = 0;
    this.centerY = 0;
    this.initialized = false;
  }

  // ============================================
  // INITIALIZATION
  // ============================================

  /**
   * Initialize the round table SVG
   * @param {number} width - Container width
   * @param {number} height - Container height
   */
  initialize(width = 800, height = 800) {
    // Use container dimensions or defaults - ensure square aspect ratio
    const actualWidth = width || this.container.clientWidth || 800;
    const actualHeight = height || this.container.clientHeight || 800;
    
    // Force square dimensions for circular table
    const size = Math.min(actualWidth, actualHeight);
    
    // Add padding for labels outside the table
    const padding = 100;
    const viewBoxSize = size + (padding * 2);
    this.centerX = viewBoxSize / 2;
    this.centerY = viewBoxSize / 2;
    
    // Store the actual table size for scale calculations
    this.tableSize = size;

    // Create SVG element with expanded viewBox for labels
    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.svg.setAttribute('width', '100%');
    this.svg.setAttribute('height', '100%');
    this.svg.setAttribute('viewBox', `0 0 ${viewBoxSize} ${viewBoxSize}`);
    this.svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    this.svg.classList.add('round-table-svg');

    console.log('[RoundTableRenderer] Initializing with size:', size, 'viewBox:', viewBoxSize, 'center:', this.centerX, this.centerY);

    // Clear container and add SVG
    this.container.innerHTML = '';
    this.container.appendChild(this.svg);

    // Create table structure
    this.createTableStructure();
    this.createSegments();

    this.initialized = true;
    console.log('[RoundTableRenderer] Initialized');
  }

  /**
   * Create base table structure (center and rings)
   */
  createTableStructure() {
    // Calculate scaled radii based on actual table size (not viewBox which includes padding)
    // Base design is 800x800 with center at 400, so scale based on tableSize
    const scale = this.tableSize / 800;
    this.scale = scale;  // Store for use in other methods
    const centerRadius = ROUND_TABLE_CONFIG.CENTER_RADIUS * scale;
    const outerRadius = ROUND_TABLE_CONFIG.OUTER_RADIUS * scale;
    
    console.log('[RoundTableRenderer] Table size:', this.tableSize, 'Scale:', scale, 'Center radius:', centerRadius, 'Outer radius:', outerRadius);
    
    // Store scaled values for segment creation
    this.scaledCenterRadius = centerRadius;
    this.scaledOuterRadius = outerRadius;
    
    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');

    // Gradient for table center
    const gradient = document.createElementNS('http://www.w3.org/2000/svg', 'radialGradient');
    gradient.setAttribute('id', 'centerGradient');
    const stop1 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
    stop1.setAttribute('offset', '0%');
    stop1.setAttribute('stop-color', '#2a1810');
    const stop2 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
    stop2.setAttribute('offset', '100%');
    stop2.setAttribute('stop-color', '#1a0e08');
    gradient.appendChild(stop1);
    gradient.appendChild(stop2);
    defs.appendChild(gradient);
    this.svg.appendChild(defs);

    // Table center circle
    const centerCircle = this.createCircle(
      this.centerX,
      this.centerY,
      centerRadius,
      'table-center'
    );
    centerCircle.setAttribute('fill', 'url(#centerGradient)');
    centerCircle.setAttribute('stroke', '#ff6600');
    centerCircle.setAttribute('stroke-width', '3');
    this.svg.appendChild(centerCircle);

    // Outer ring
    const outerRing = this.createCircle(
      this.centerX,
      this.centerY,
      outerRadius,
      'table-outer-ring'
    );
    outerRing.setAttribute('fill', 'none');
    outerRing.setAttribute('stroke', '#ff6600');
    outerRing.setAttribute('stroke-width', '2');
    outerRing.setAttribute('opacity', '0.5');
    this.svg.appendChild(outerRing);
  }

  /**
   * Create 8 player segments
   */
  createSegments() {
    for (let i = 0; i < ROUND_TABLE_CONFIG.MAX_SEGMENTS; i++) {
      const segment = this.createSegment(i);
      this.segments.push(segment);
      this.svg.appendChild(segment.group);
    }
  }

  /**
   * Create individual segment
   * @param {number} index - Segment index (0-7)
   * @returns {Object}
   */
  createSegment(index) {
    // Calculate angle (start at top, clockwise)
    const angleStart = (index * ROUND_TABLE_CONFIG.SEGMENT_ANGLE) - 90;  // -90 to start at top
    const angleEnd = angleStart + ROUND_TABLE_CONFIG.SEGMENT_ANGLE;
    const angleMid = angleStart + (ROUND_TABLE_CONFIG.SEGMENT_ANGLE / 2);

    // Create group for this segment
    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    group.classList.add('table-segment');
    group.setAttribute('data-segment-index', index);

    // Create wedge path using scaled radii
    const wedge = this.createWedgePath(
      this.centerX,
      this.centerY,
      this.scaledCenterRadius,
      this.scaledOuterRadius,
      angleStart,
      angleEnd
    );
    wedge.classList.add('segment-wedge');
    wedge.setAttribute('fill', 'rgba(139, 69, 19, 0.3)');
    wedge.setAttribute('stroke', '#ff6600');
    wedge.setAttribute('stroke-width', '1');
    group.appendChild(wedge);

    // Calculate label position (outside outer ring) - scaled
    const labelRadius = this.scaledOuterRadius + (40 * this.scale);
    const labelX = this.centerX + labelRadius * Math.cos(angleMid * Math.PI / 180);
    const labelY = this.centerY + labelRadius * Math.sin(angleMid * Math.PI / 180);

    // Segment label
    const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    label.setAttribute('x', labelX);
    label.setAttribute('y', labelY);
    label.setAttribute('text-anchor', 'middle');
    label.setAttribute('dominant-baseline', 'middle');
    label.classList.add('segment-label');
    label.textContent = `Player ${index + 1}`;
    label.setAttribute('fill', '#ffffff');
    label.setAttribute('font-size', `${16 * this.scale}`);
    label.setAttribute('font-weight', 'bold');
    group.appendChild(label);

    // Avatar placeholder position (mid-segment) - scaled
    const avatarRadius = (this.scaledCenterRadius + this.scaledOuterRadius) / 2;
    const avatarX = this.centerX + avatarRadius * Math.cos(angleMid * Math.PI / 180);
    const avatarY = this.centerY + avatarRadius * Math.sin(angleMid * Math.PI / 180);

    // Avatar circle (hidden by default) - scaled size
    const avatarSize = 30 * this.scale;
    const avatar = this.createCircle(avatarX, avatarY, avatarSize, 'segment-avatar');
    avatar.setAttribute('fill', '#4a4a4a');
    avatar.setAttribute('stroke', '#ff6600');
    avatar.setAttribute('stroke-width', '2');
    avatar.setAttribute('opacity', '0');
    group.appendChild(avatar);

    // Avatar text - scaled font
    const avatarText = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    avatarText.setAttribute('x', avatarX);
    avatarText.setAttribute('y', avatarY);
    avatarText.setAttribute('text-anchor', 'middle');
    avatarText.setAttribute('dominant-baseline', 'middle');
    avatarText.classList.add('segment-avatar-text');
    avatarText.setAttribute('fill', '#ffffff');
    avatarText.setAttribute('font-size', `${14 * this.scale}`);
    avatarText.setAttribute('opacity', '0');
    group.appendChild(avatarText);

    return {
      index,
      group,
      wedge,
      label,
      avatar,
      avatarText,
      angleStart,
      angleEnd,
      angleMid,
      player: null
    };
  }

  // ============================================
  // PLAYER MANAGEMENT
  // ============================================

  /**
   * Assign players to segments
   * @param {Array<Object>} players - Player objects with segmentIndex
   */
  assignPlayers(players) {
    console.log('[RoundTableRenderer] assignPlayers called with:', players);
    this.players = players;

    // Clear existing assignments
    this.segments.forEach(segment => {
      segment.player = null;
      segment.avatar.setAttribute('opacity', '0');
      segment.avatarText.setAttribute('opacity', '0');
      segment.label.textContent = `Player ${segment.index + 1}`;
    });

    // Assign players to their segments (only show connected players)
    const connectedPlayers = players.filter(p => p.connected);
    console.log(`[RoundTableRenderer] Connected players:`, connectedPlayers);
    
    connectedPlayers.forEach(player => {
      console.log(`[RoundTableRenderer] Assigning player ${player.name} to segment ${player.segmentIndex}`);
      const segment = this.segments[player.segmentIndex];
      if (segment) {
        segment.player = player;
        segment.label.textContent = player.name;
        segment.avatar.setAttribute('opacity', '1');
        segment.avatar.setAttribute('fill', player.eliminated ? '#666666' : '#4a4a4a');
        segment.avatarText.textContent = player.name.substring(0, 2).toUpperCase();
        segment.avatarText.setAttribute('opacity', '1');
      } else {
        console.warn(`[RoundTableRenderer] No segment found for index ${player.segmentIndex}`);
      }
    });

    console.log(`[RoundTableRenderer] Assigned ${connectedPlayers.length} players to segments`);
  }

  /**
   * Update specific player's segment
   * @param {string} playerId
   * @param {Object} updates
   */
  updatePlayer(playerId, updates) {
    const player = this.players.find(p => p.id === playerId);
    if (!player) return;

    Object.assign(player, updates);
    this.assignPlayers(this.players);
  }

  // ============================================
  // HIGHLIGHTING
  // ============================================

  /**
   * Highlight segment
   * @param {number} segmentIndex
   * @param {string} highlightType - 'active'|'safe'|'burned'|'eliminated'
   */
  highlightSegment(segmentIndex, highlightType) {
    const segment = this.segments[segmentIndex];
    if (!segment) return;

    // Remove previous highlights
    segment.wedge.classList.remove('highlight-active', 'highlight-safe', 'highlight-burned', 'highlight-eliminated');

    // Add new highlight
    if (highlightType !== 'none') {
      segment.wedge.classList.add(`highlight-${highlightType}`);
    }

    // Update colors based on type
    switch (highlightType) {
      case 'active':
        segment.wedge.setAttribute('fill', 'rgba(255, 165, 0, 0.6)');
        break;
      case 'safe':
        segment.wedge.setAttribute('fill', 'rgba(0, 255, 0, 0.5)');
        break;
      case 'burned':
        segment.wedge.setAttribute('fill', 'rgba(255, 0, 0, 0.6)');
        break;
      case 'eliminated':
        segment.wedge.setAttribute('fill', 'rgba(50, 50, 50, 0.8)');
        segment.avatar.setAttribute('fill', '#333333');
        break;
      default:
        segment.wedge.setAttribute('fill', 'rgba(139, 69, 19, 0.3)');
    }
  }

  /**
   * Clear all highlights
   */
  clearHighlights() {
    this.segments.forEach((segment, index) => {
      this.highlightSegment(index, 'none');
    });
  }

  // ============================================
  // ANIMATIONS
  // ============================================

  /**
   * Display Answer Line with player submissions
   * @param {number} minValue - Question min value
   * @param {number} maxValue - Question max value
   * @param {Array} submissions - Array of {playerId, value, playerName}
   * @param {number} correctAnswer - Correct answer value
   */
  displayAnswerLine(minValue, maxValue, submissions, correctAnswer = null) {
    // Clear any existing answer line
    this.clearAnswerLine();

    // Create answer line group
    const answerLineGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    answerLineGroup.setAttribute('id', 'answer-line-group');

    // Draw the answer line arc (from segment 0 to segment 7, clockwise) - scaled
    const lineRadius = this.scaledOuterRadius + (80 * this.scale);
    const startAngle = -90;  // Top (12 o'clock)
    const endAngle = startAngle + 360;  // Full circle

    // Create the arc path
    const answerArc = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    const startRad = startAngle * Math.PI / 180;
    const endRad = endAngle * Math.PI / 180;
    
    const x1 = this.centerX + lineRadius * Math.cos(startRad);
    const y1 = this.centerY + lineRadius * Math.sin(startRad);
    const x2 = this.centerX + lineRadius * Math.cos(endRad);
    const y2 = this.centerY + lineRadius * Math.sin(endRad);

    answerArc.setAttribute('d', `M ${x1} ${y1} A ${lineRadius} ${lineRadius} 0 1 1 ${x2} ${y2}`);
    answerArc.setAttribute('stroke', '#FFD700');
    answerArc.setAttribute('stroke-width', '4');
    answerArc.setAttribute('fill', 'none');
    answerArc.setAttribute('opacity', '0.8');
    answerLineGroup.appendChild(answerArc);

    // Add min/max labels
    const minLabelAngle = startAngle;
    const maxLabelAngle = endAngle - 0.1;  // Slightly before end
    
    const minLabel = this.createAnswerLabel(minValue.toString(), minLabelAngle, lineRadius + 30);
    const maxLabel = this.createAnswerLabel(maxValue.toString(), maxLabelAngle, lineRadius + 30);
    answerLineGroup.appendChild(minLabel);
    answerLineGroup.appendChild(maxLabel);

    // Place player avatars along the answer line
    submissions.forEach(submission => {
      const { playerId, value, playerName } = submission;
      const player = this.players.find(p => p.id === playerId);
      
      if (player && value !== undefined) {
        // Calculate position along arc (0-360 degrees)
        const percentage = (value - minValue) / (maxValue - minValue);
        const angle = startAngle + (percentage * 360);
        
        // Create avatar marker
        const avatarMarker = this.createAvatarOnAnswerLine(
          playerName, 
          angle, 
          lineRadius,
          player.id === playerId ? player.segmentIndex : 0
        );
        answerLineGroup.appendChild(avatarMarker);
      }
    });

    // If correct answer provided, mark it
    if (correctAnswer !== null) {
      const percentage = (correctAnswer - minValue) / (maxValue - minValue);
      const angle = startAngle + (percentage * 360);
      
      const correctMarker = this.createCorrectAnswerMarker(correctAnswer, angle, lineRadius);
      answerLineGroup.appendChild(correctMarker);
    }

    this.svg.appendChild(answerLineGroup);
    console.log('[RoundTableRenderer] Answer line displayed');
  }

  /**
   * Create avatar marker on answer line
   */
  createAvatarOnAnswerLine(playerName, angle, radius, segmentIndex) {
    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    
    const angleRad = angle * Math.PI / 180;
    const x = this.centerX + radius * Math.cos(angleRad);
    const y = this.centerY + radius * Math.sin(angleRad);

    // Avatar circle
    const circle = this.createCircle(x, y, 20, 'answer-line-avatar');
    circle.setAttribute('fill', this.getSegmentColor(segmentIndex));
    circle.setAttribute('stroke', '#FFD700');
    circle.setAttribute('stroke-width', '3');
    group.appendChild(circle);

    // Player initials
    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    text.setAttribute('x', x);
    text.setAttribute('y', y + 5);
    text.setAttribute('text-anchor', 'middle');
    text.setAttribute('fill', '#FFFFFF');
    text.setAttribute('font-size', '12');
    text.setAttribute('font-weight', 'bold');
    text.textContent = playerName.substring(0, 2).toUpperCase();
    group.appendChild(text);

    return group;
  }

  /**
   * Create correct answer marker
   */
  createCorrectAnswerMarker(value, angle, radius) {
    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    
    const angleRad = angle * Math.PI / 180;
    const x = this.centerX + radius * Math.cos(angleRad);
    const y = this.centerY + radius * Math.sin(angleRad);

    // Star marker for correct answer
    const star = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
    const points = this.generateStarPoints(x, y, 15, 5);
    star.setAttribute('points', points);
    star.setAttribute('fill', '#00FF00');
    star.setAttribute('stroke', '#FFFFFF');
    star.setAttribute('stroke-width', '2');
    group.appendChild(star);

    // Label
    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    text.setAttribute('x', x);
    text.setAttribute('y', y - 25);
    text.setAttribute('text-anchor', 'middle');
    text.setAttribute('fill', '#00FF00');
    text.setAttribute('font-size', '14');
    text.setAttribute('font-weight', 'bold');
    text.textContent = `✓ ${value}`;
    group.appendChild(text);

    return group;
  }

  /**
   * Create text label for answer line
   */
  createAnswerLabel(text, angle, radius) {
    const angleRad = angle * Math.PI / 180;
    const x = this.centerX + radius * Math.cos(angleRad);
    const y = this.centerY + radius * Math.sin(angleRad);

    const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    label.setAttribute('x', x);
    label.setAttribute('y', y);
    label.setAttribute('text-anchor', 'middle');
    label.setAttribute('fill', '#FFD700');
    label.setAttribute('font-size', '16');
    label.setAttribute('font-weight', 'bold');
    label.textContent = text;
    
    return label;
  }

  /**
   * Clear answer line display
   */
  clearAnswerLine() {
    const existing = this.svg.querySelector('#answer-line-group');
    if (existing) {
      existing.remove();
    }
  }

  /**
   * Get segment color by index
   */
  getSegmentColor(index) {
    const colors = [
      '#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A',
      '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E2'
    ];
    return colors[index % colors.length];
  }

  /**
   * Generate star points for polygon
   */
  generateStarPoints(cx, cy, outerRadius, points) {
    const innerRadius = outerRadius / 2;
    const angle = Math.PI / points;
    const coords = [];
    
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outerRadius : innerRadius;
      const a = angle * i - Math.PI / 2;
      coords.push(`${cx + r * Math.cos(a)},${cy + r * Math.sin(a)}`);
    }
    
    return coords.join(' ');
  }

  /**
   * Ring of fire countdown animation
   * @param {number} duration - Duration in milliseconds
   * @param {Function} onWarning - Callback at 10 seconds remaining
   * @param {Function} onComplete - Callback when complete
   */
  startRingOfFireCountdown(duration, onWarning, onComplete) {
    // Create countdown circle - scaled
    const ringRadius = this.scaledOuterRadius + (10 * this.scale);
    const countdownCircle = this.createCircle(
      this.centerX,
      this.centerY,
      ringRadius,
      'ring-of-fire'
    );
    countdownCircle.setAttribute('fill', 'none');
    countdownCircle.setAttribute('stroke', '#ff6600');
    countdownCircle.setAttribute('stroke-width', '8');
    countdownCircle.setAttribute('stroke-linecap', 'round');
    
    // Calculate circumference
    const circumference = 2 * Math.PI * ringRadius;
    
    countdownCircle.setAttribute('stroke-dasharray', circumference);
    countdownCircle.setAttribute('stroke-dashoffset', '0');
    countdownCircle.style.transformOrigin = 'center';
    countdownCircle.style.transform = 'rotate(-90deg)';
    
    this.svg.appendChild(countdownCircle);

    const startTime = Date.now();
    const warningThreshold = duration - 10000;  // 10 seconds before end
    let warningTriggered = false;

    const animate = () => {
      const elapsed = Date.now() - startTime;
      const remaining = Math.max(0, duration - elapsed);
      const progress = remaining / duration;
      
      // Update dash offset
      const offset = circumference * (1 - progress);
      countdownCircle.setAttribute('stroke-dashoffset', offset);
      
      // Change color at warning threshold
      if (remaining <= warningThreshold && !warningTriggered) {
        countdownCircle.setAttribute('stroke', '#ff0000');
        warningTriggered = true;
        if (onWarning) onWarning();
      }
      
      if (remaining > 0) {
        requestAnimationFrame(animate);
      } else {
        countdownCircle.remove();
        if (onComplete) onComplete();
      }
    };

    animate();
  }

  /**
   * Dragon fire sweep animation
   * @param {number} startSegment - Starting segment index
   * @param {number} safeSegmentIndex - Safe segment that stops the fire
   * @param {Function} onComplete
   */
  dragonFireSweep(startSegment, safeSegmentIndex, onComplete) {
    let currentSegment = startSegment;
    const sweepInterval = 300;  // ms per segment

    const sweep = () => {
      if (currentSegment === safeSegmentIndex) {
        // Reached safe segment
        this.highlightSegment(currentSegment, 'safe');
        setTimeout(() => {
          if (onComplete) onComplete();
        }, 1000);
        return;
      }

      // Burn this segment
      this.highlightSegment(currentSegment, 'burned');

      // Move to next segment
      currentSegment = (currentSegment + 1) % ROUND_TABLE_CONFIG.MAX_SEGMENTS;
      setTimeout(sweep, sweepInterval);
    };

    sweep();
  }

  // ============================================
  // SVG HELPER METHODS
  // ============================================

  /**
   * Create SVG circle
   */
  createCircle(cx, cy, r, className) {
    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('cx', cx);
    circle.setAttribute('cy', cy);
    circle.setAttribute('r', r);
    if (className) circle.classList.add(className);
    return circle;
  }

  /**
   * Create SVG wedge path
   */
  createWedgePath(cx, cy, innerRadius, outerRadius, angleStart, angleEnd) {
    const startRadians = angleStart * Math.PI / 180;
    const endRadians = angleEnd * Math.PI / 180;

    // Outer arc points
    const x1 = cx + outerRadius * Math.cos(startRadians);
    const y1 = cy + outerRadius * Math.sin(startRadians);
    const x2 = cx + outerRadius * Math.cos(endRadians);
    const y2 = cy + outerRadius * Math.sin(endRadians);

    // Inner arc points
    const x3 = cx + innerRadius * Math.cos(endRadians);
    const y3 = cy + innerRadius * Math.sin(endRadians);
    const x4 = cx + innerRadius * Math.cos(startRadians);
    const y4 = cy + innerRadius * Math.sin(startRadians);

    // Create path
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    const d = [
      `M ${x1} ${y1}`,  // Start at outer arc start
      `A ${outerRadius} ${outerRadius} 0 0 1 ${x2} ${y2}`,  // Outer arc
      `L ${x3} ${y3}`,  // Line to inner arc
      `A ${innerRadius} ${innerRadius} 0 0 0 ${x4} ${y4}`,  // Inner arc (reverse)
      `Z`  // Close path
    ].join(' ');

    path.setAttribute('d', d);
    return path;
  }

  /**
   * Clean up and remove all elements
   */
  destroy() {
    if (this.svg) {
      this.svg.remove();
    }
    this.segments = [];
    this.players = [];
    this.initialized = false;
  }
}
