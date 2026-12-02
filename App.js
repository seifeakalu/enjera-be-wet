import React, { useState, useEffect, useCallback, useLayoutEffect, useRef } from 'react';

// ============================================================
// Deck helpers
// ============================================================
const buildDeck = (totalNeeded) => {
  const suits = ['♠', '♥', '♦', '♣'];
  const values = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const deck = [];
  let deckIndex = 0;
  while (deck.length < totalNeeded) {
    for (let value of values) {
      for (let suit of suits) {
        if (deck.length >= totalNeeded) break;
        let numericValue;
        if (value === 'A') numericValue = 1;
        else if (value === 'J') numericValue = 11;
        else if (value === 'Q') numericValue = 12;
        else if (value === 'K') numericValue = 13;
        else numericValue = parseInt(value);

        deck.push({
          value: numericValue,
          displayValue: value,
          suit,
          id: `${value}-${suit}-d${deckIndex}`,
        });
      }
    }
    deckIndex++;
  }
  return shuffleArray(deck);
};

const shuffleArray = (array) => {
  const newArr = [...array];
  for (let i = newArr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [newArr[i], newArr[j]] = [newArr[j], newArr[i]];
  }
  return newArr;
};

// ============================================================
// Responsive helpers
// ============================================================
const MOBILE_BREAKPOINT = 768;

const useWindowWidth = () => {
  const [width, setWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1024
  );

  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  return width;
};

// ============================================================
// Partition helper
// ============================================================
const findBestPartition = (cards, target) => {
  if (!cards || cards.length === 0) return { count: 0, groups: [] };

  const dfs = (remainingCards) => {
    if (remainingCards.length === 0) return { count: 0, groups: [] };

    const skipFirst = dfs(remainingCards.slice(1));
    const first = remainingCards[0];
    const rest = remainingCards.slice(1);
    let best = skipFirst;

    const need = target - first.value;
    if (need === 0) {
      const restBest = dfs(rest);
      const candidate = {
        count: 1 + restBest.count,
        groups: [[first], ...restBest.groups],
      };
      if (candidate.count > best.count) best = candidate;
    } else if (need > 0) {
      const subsets = [];
      const explore = (i, curr, currSum) => {
        if (currSum === need) {
          subsets.push([...curr]);
          return;
        }
        if (i >= rest.length || currSum > need) return;
        for (let j = i; j < rest.length; j++) {
          curr.push(rest[j]);
          explore(j + 1, curr, currSum + rest[j].value);
          curr.pop();
        }
      };
      explore(0, [], 0);

      for (const subset of subsets) {
        const subsetIds = new Set(subset.map((c) => c.id));
        const newRest = rest.filter((c) => !subsetIds.has(c.id));
        const restBest = dfs(newRest);
        const candidate = {
          count: 1 + subset.length + restBest.count,
          groups: [[first, ...subset], ...restBest.groups],
        };
        if (candidate.count > best.count) best = candidate;
      }
    }
    return best;
  };

  return dfs(cards);
};

const hasPlayableCardFor = (openDeck, target) => {
  if (!openDeck || openDeck.length === 0) return false;
  return findBestPartition(openDeck, target).count > 0;
};

const isPerfectSelection = (selectedCards, target) => {
  if (!selectedCards || selectedCards.length === 0) return false;
  const best = findBestPartition(selectedCards, target);
  if (best.groups.length === 0) return false;
  const used = new Set();
  best.groups.forEach((g) => g.forEach((c) => used.add(c.id)));
  return used.size === selectedCards.length;
};

const canExtendPerfectly = (selected, remaining, target) => {
  if (remaining.length === 0) return false;

  const currentBest = findBestPartition(selected, target).count;
  const n = remaining.length;
  for (let mask = 1; mask < (1 << n); mask++) {
    const subset = [];
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i)) subset.push(remaining[i]);
    }
    const combined = [...selected, ...subset];
    if (isPerfectSelection(combined, target)) {
      const cnt = findBestPartition(combined, target).count;
      if (cnt > currentBest) return true;
    }
  }
  return false;
};

// ============================================================
// Initialize
// ============================================================
const OPEN_DECK_SIZE = 6;
const TURN_TIME = 10;

const initializeGame = (playerCount, closedDeckSize) => {
  const totalNeeded = OPEN_DECK_SIZE + closedDeckSize;
  const fullDeck = buildDeck(totalNeeded);
  const openDeck = fullDeck.slice(0, OPEN_DECK_SIZE);
  const closedDeck = fullDeck.slice(OPEN_DECK_SIZE, totalNeeded);

  const collected = {};
  for (let p = 1; p <= playerCount; p++) collected[`player${p}Collected`] = [];

  return { openDeck, closedDeck, ...collected, playerCount, initialTotal: totalNeeded };
};

const verifyConservation = (state, label) => {
  let total =
    state.openDeck.length + state.closedDeck.length + (state.currentDraw ? 1 : 0);
  for (let p = 1; p <= state.playerCount; p++) {
    total += state[`player${p}Collected`]?.length || 0;
  }
  if (total !== state.initialTotal) {
    console.error(`[CARD LOSS] ${label}: total=${total}, expected=${state.initialTotal}`);
  }
  return state;
};

// ============================================================
// Game icon: a single sample card (used in the title and as favicon)
// ============================================================
const SampleCard = () => (
  <span style={setupStyles.sampleCard} aria-hidden="true">
    <span style={setupStyles.sampleCardValue}>A</span>
    <span style={setupStyles.sampleCardSuit}>♠</span>
  </span>
);

const FAVICON_SVG =
  "data:image/svg+xml," +
  encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'>` +
      `<rect x='14' y='4' width='36' height='56' rx='6' fill='#fff' stroke='#f9ca24' stroke-width='4'/>` +
      `<text x='32' y='30' font-family='Arial' font-size='22' font-weight='bold' text-anchor='middle' fill='#222'>A</text>` +
      `<text x='32' y='50' font-family='Arial' font-size='20' text-anchor='middle' fill='#222'>♠</text>` +
      `</svg>`
  );

// ============================================================
// Setup screen
// ============================================================
const SetupScreen = ({ onStart }) => {
  const isMobile = useWindowWidth() < MOBILE_BREAKPOINT;
  const [playerCount, setPlayerCount] = useState(2);
  const [closedDeckSize, setClosedDeckSize] = useState(46);
  const maxClosed = 50;
  const minClosed = 6;

  const S = (key) =>
    isMobile && setupMobile[key]
      ? { ...setupStyles[key], ...setupMobile[key] }
      : setupStyles[key];

  const handleStart = () => {
    const clamped = Math.max(
      minClosed,
      Math.min(maxClosed, parseInt(closedDeckSize) || minClosed)
    );
    onStart({ playerCount, closedDeckSize: clamped });
  };

  return (
    <div style={S('container')}>
      <h1 style={S('title')}>
        <SampleCard />
        <span style={setupStyles.titleText}>እንጀራ በ ወጥ / Enjera with Wet by Seife Akalu</span>
      </h1>
      <p style={S('subtitle')}>Configure your game before starting</p>

      <div style={S('field')}>
        <label style={setupStyles.label}>Number of Players</label>
        <div style={setupStyles.buttonRow}>
          {[2, 3, 4].map((n) => (
            <button
              key={n}
              onClick={() => setPlayerCount(n)}
              style={{
                ...setupStyles.optionButton,
                ...(isMobile ? setupMobile.optionButton : {}),
                backgroundColor: playerCount === n ? '#f9ca24' : '#2d4059',
                color: playerCount === n ? '#1a1a2e' : '#fff',
                borderColor: playerCount === n ? '#f9ca24' : '#444',
              }}
            >
              {n}
            </button>
          ))}
        </div>
        <div style={setupStyles.hint}>Choose between 2 and 4 players.</div>
      </div>

      <div style={S('field')}>
        <label style={setupStyles.label}>
          Closed Deck Size: <strong style={{ color: '#f9ca24' }}>{closedDeckSize}</strong> cards
        </label>
        <input
          type="range"
          min={minClosed}
          max={maxClosed}
          value={closedDeckSize}
          onChange={(e) => setClosedDeckSize(parseInt(e.target.value))}
          style={setupStyles.slider}
        />
        <div style={setupStyles.rangeLabels}>
          <span>{minClosed}</span>
          <span>{maxClosed}</span>
        </div>
        <div style={setupStyles.hint}>
          Open deck always holds {OPEN_DECK_SIZE} cards. Total in play:{' '}
          {OPEN_DECK_SIZE + closedDeckSize}.
        </div>
      </div>

      <div style={S('summary')}>
        <div>🃏 Open deck: <strong>{OPEN_DECK_SIZE}</strong></div>
        <div>🎴 Closed deck: <strong>{closedDeckSize}</strong></div>
        <div>👥 Players: <strong>{playerCount}</strong></div>
        <div>📦 Total in play: <strong>{OPEN_DECK_SIZE + closedDeckSize}</strong></div>
      </div>

      <button onClick={handleStart} style={S('startButton')}>▶ Start Game</button>
    </div>
  );
};

// ============================================================
// Main App
// ============================================================
const App = () => {
  const width = useWindowWidth();
  const isMobile = width < MOBILE_BREAKPOINT;
  const [setup, setSetup] = useState(null);
  const [gameState, setGameState] = useState(null);
  const [timerActive, setTimerActive] = useState(false);

  // Used to measure card positions so cards can animate from their
  // previous spot (closed ring) into the open deck.
  const rootRef = useRef(null);
  const rectsRef = useRef(new Map());
  const openIdsRef = useRef(new Set());

  // Use the sample card as the page icon
  useEffect(() => {
    if (typeof document === 'undefined') return;
    let link = document.querySelector("link[rel~='icon']");
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.type = 'image/svg+xml';
    link.href = FAVICON_SVG;
  }, []);

  // Inject keyframes used by the animations so no external CSS is required
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (document.getElementById('enjera-keyframes')) return;
    const styleEl = document.createElement('style');
    styleEl.id = 'enjera-keyframes';
    styleEl.textContent = `
      @keyframes pulse {
        0%, 100% { opacity: 1; transform: scale(1); }
        50% { opacity: 0.6; transform: scale(1.08); }
      }
      @keyframes ringSpin {
        0% {
          transform: translate(var(--tx), var(--ty)) rotateY(0deg) scale(0.7);
          opacity: 0.4;
        }
        50% {
          transform: translate(calc(var(--tx) * 1.05), calc(var(--ty) * 1.05)) rotateY(180deg) scale(1.15);
          opacity: 1;
        }
        100% {
          transform: translate(var(--tx), var(--ty)) rotateY(360deg) scale(1);
          opacity: 1;
        }
      }
    `;
    document.head.appendChild(styleEl);
  }, []);

  // After every render, measure the cards and animate any card that has
  // newly entered the open deck from where it was last seen (closed ring
  // or revealed card). Uses the Web Animations API (FLIP technique).
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) {
      rectsRef.current = new Map();
      openIdsRef.current = new Set();
      return;
    }

    const prevRects = rectsRef.current;
    const prevOpen = openIdsRef.current;
    const nextRects = new Map();
    const nextOpen = new Set();

    root.querySelectorAll('[data-card-id]').forEach((node) => {
      const id = node.dataset.cardId;
      const rect = node.getBoundingClientRect();

      if (node.dataset.zone === 'open') {
        nextOpen.add(id);
        const from = prevRects.get(id);
        if (!prevOpen.has(id) && from && typeof node.animate === 'function') {
          const dx = from.left + from.width / 2 - (rect.left + rect.width / 2);
          const dy = from.top + from.height / 2 - (rect.top + rect.height / 2);
          const sx = rect.width ? from.width / rect.width : 1;
          const sy = rect.height ? from.height / rect.height : 1;
          if (Math.abs(dx) + Math.abs(dy) > 2) {
            node.animate(
              [
                { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` },
                { transform: 'translate(0px, 0px) scale(1, 1)' },
              ],
              { duration: 600, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
            );
          }
        }
      }

      nextRects.set(id, rect);
    });

    rectsRef.current = nextRects;
    openIdsRef.current = nextOpen;
  });

  const startGame = (config) => {
    const initial = initializeGame(config.playerCount, config.closedDeckSize);
    const state = {
      ...initial,
      currentPlayer: 1,
      currentDraw: null,
      selectedCards: [],
      timeLeft: TURN_TIME,
      gameOver: false,
      isDrawing: false,
      revealedCardId: null,
      revealedCardIndex: null,
      turnPhase: 'idle',
      consecutiveWins: 0,
      needsNewCard: false,
    };
    verifyConservation(state, 'startGame');
    setSetup(config);
    setGameState(state);
    setTimerActive(false);
  };

  const nextPlayerNumber = (current, total) => (current % total) + 1;

  const prepareNextCard = useCallback(() => {
    setGameState((prev) => {
      if (!prev || prev.gameOver) return prev;

      const pendingCard = prev.currentDraw;
      const safeOpenDeck = pendingCard ? [...prev.openDeck, pendingCard] : prev.openDeck;

      if (prev.closedDeck.length === 0) {
        return verifyConservation(
          { ...prev, gameOver: true, currentDraw: null, selectedCards: [] },
          'prepareNextCard (closed empty → game over)'
        );
      }

      return verifyConservation(
        {
          ...prev,
          openDeck: safeOpenDeck,
          needsNewCard: true,
          turnPhase: 'idle',
          currentDraw: null,
          revealedCardId: null,
          revealedCardIndex: null,
          selectedCards: [],
        },
        'prepareNextCard'
      );
    });
  }, []);

  const drawFromClosedDeck = useCallback((index) => {
    setGameState((prev) => {
      if (!prev || prev.gameOver || prev.isDrawing || prev.closedDeck.length === 0)
        return prev;

      const drawnCard = prev.closedDeck[index];
      if (!drawnCard) return prev;

      const baseOpenDeck = prev.currentDraw
        ? [...prev.openDeck, prev.currentDraw]
        : prev.openDeck;

      const nextPlayer = nextPlayerNumber(prev.currentPlayer, prev.playerCount);

      if (baseOpenDeck.length === 0) {
        const newClosedDeck = [...prev.closedDeck];
        newClosedDeck.splice(index, 1);
        const newOpenDeck = [drawnCard];

        if (newClosedDeck.length === 0) {
          return verifyConservation(
            {
              ...prev,
              closedDeck: newClosedDeck,
              openDeck: newOpenDeck,
              currentDraw: null,
              isDrawing: false,
              revealedCardId: null,
              revealedCardIndex: null,
              turnPhase: 'idle',
              consecutiveWins: 0,
              needsNewCard: false,
              selectedCards: [],
              gameOver: true,
            },
            'draw (empty open + closed empty → game over)'
          );
        }

        return verifyConservation(
          {
            ...prev,
            closedDeck: newClosedDeck,
            openDeck: newOpenDeck,
            currentDraw: null,
            isDrawing: false,
            revealedCardId: null,
            revealedCardIndex: null,
            turnPhase: 'idle',
            consecutiveWins: 0,
            needsNewCard: newClosedDeck.length > 0,
            selectedCards: [],
          },
          'draw (empty open)'
        );
      }

      const canCalculate = hasPlayableCardFor(baseOpenDeck, drawnCard.value);

      if (!canCalculate) {
        const newClosedDeck = [...prev.closedDeck];
        newClosedDeck.splice(index, 1);
        const newOpenDeck = [...baseOpenDeck, drawnCard];

        if (newClosedDeck.length === 0) {
          return verifyConservation(
            {
              ...prev,
              closedDeck: newClosedDeck,
              openDeck: newOpenDeck,
              currentDraw: null,
              isDrawing: false,
              revealedCardId: null,
              revealedCardIndex: null,
              turnPhase: 'idle',
              consecutiveWins: 0,
              needsNewCard: false,
              selectedCards: [],
              currentPlayer: nextPlayer,
              gameOver: true,
            },
            'draw (no combo + closed empty → game over)'
          );
        }

        return verifyConservation(
          {
            ...prev,
            closedDeck: newClosedDeck,
            openDeck: newOpenDeck,
            currentDraw: null,
            isDrawing: false,
            revealedCardId: null,
            revealedCardIndex: null,
            turnPhase: 'idle',
            consecutiveWins: 0,
            needsNewCard: newClosedDeck.length > 0,
            selectedCards: [],
            currentPlayer: nextPlayer,
          },
          'draw (no combo → switch)'
        );
      }

      const newClosedDeck = [...prev.closedDeck];
      newClosedDeck.splice(index, 1);

      return verifyConservation(
        {
          ...prev,
          openDeck: baseOpenDeck,
          closedDeck: newClosedDeck,
          currentDraw: drawnCard,
          revealedCardId: drawnCard.id,
          revealedCardIndex: index,
          selectedCards: [],
          timeLeft: TURN_TIME,
          isDrawing: true,
          turnPhase: 'calculating',
          needsNewCard: false,
        },
        'draw (calculating)'
      );
    });

    setTimeout(() => {
      setGameState((prev) => {
        if (prev && prev.turnPhase === 'calculating') setTimerActive(true);
        return prev;
      });
    }, 100);
  }, []);

  // ============================================================
  // collectSelectedAndContinue — End Turn / Auto-end path.
  //
  // RULE: any invalid selection (even 1 leftover card) → SWITCH
  // player, collect NOTHING. Only a perfect selection counts.
  //
  // When the closed deck is empty, this is the LAST card: after it
  // resolves (valid or invalid) the game ends.
  // ============================================================
  const collectSelectedAndContinue = useCallback(() => {
    setGameState((prev) => {
      if (!prev || prev.gameOver || !prev.currentDraw || prev.turnPhase !== 'calculating')
        return prev;

      const nextPlayer = nextPlayerNumber(prev.currentPlayer, prev.playerCount);

      // --- Nothing selected ---
      if (prev.selectedCards.length === 0) {
        const openWithTarget = [...prev.openDeck, prev.currentDraw];

        if (prev.closedDeck.length === 0) {
          return verifyConservation(
            {
              ...prev,
              openDeck: openWithTarget,
              selectedCards: [],
              currentDraw: null,
              timeLeft: TURN_TIME,
              isDrawing: false,
              revealedCardId: null,
              revealedCardIndex: null,
              turnPhase: 'idle',
              currentPlayer: nextPlayer,
              consecutiveWins: 0,
              needsNewCard: false,
              gameOver: true,
            },
            'collect (nothing selected + closed empty → game over)'
          );
        }

        return verifyConservation(
          {
            ...prev,
            openDeck: openWithTarget,
            selectedCards: [],
            currentDraw: null,
            timeLeft: TURN_TIME,
            isDrawing: false,
            revealedCardId: null,
            revealedCardIndex: null,
            turnPhase: 'idle',
            currentPlayer: nextPlayer,
            consecutiveWins: 0,
            needsNewCard: prev.closedDeck.length > 0,
          },
          'collect (nothing selected → switch)'
        );
      }

      const target = prev.currentDraw.value;
      const perfect = isPerfectSelection(prev.selectedCards, target);

      // ============================================================
      // INVALID selection (even 1 leftover card) → switch, collect NOTHING
      // ============================================================
      if (!perfect) {
        const openWithTarget = [...prev.openDeck, prev.currentDraw];

        if (prev.closedDeck.length === 0) {
          return verifyConservation(
            {
              ...prev,
              openDeck: openWithTarget,
              selectedCards: [],
              currentDraw: null,
              timeLeft: TURN_TIME,
              isDrawing: false,
              revealedCardId: null,
              revealedCardIndex: null,
              turnPhase: 'idle',
              currentPlayer: nextPlayer,
              consecutiveWins: 0,
              needsNewCard: false,
              gameOver: true,
            },
            'collect (invalid + closed empty → game over)'
          );
        }

        return verifyConservation(
          {
            ...prev,
            openDeck: openWithTarget,
            selectedCards: [],
            currentDraw: null,
            timeLeft: TURN_TIME,
            isDrawing: false,
            revealedCardId: null,
            revealedCardIndex: null,
            turnPhase: 'idle',
            currentPlayer: nextPlayer,
            consecutiveWins: 0,
            needsNewCard: prev.closedDeck.length > 0,
          },
          'collect (invalid → switch, nothing collected)'
        );
      }

      // ============================================================
      // PERFECT selection → collect all + target; same player continues
      // ============================================================
      const best = findBestPartition(prev.selectedCards, target);
      const collectedIds = new Set();
      best.groups.forEach((group) => group.forEach((c) => collectedIds.add(c.id)));

      const collectedCards = prev.selectedCards.filter((c) => collectedIds.has(c.id));

      const collectedKey = `player${prev.currentPlayer}Collected`;
      const remainingOpenDeck = prev.openDeck.filter(
        (card) => !collectedIds.has(card.id)
      );

      const allCollected = [...collectedCards, prev.currentDraw];

      const updatedState = {
        ...prev,
        [collectedKey]: [...prev[collectedKey], ...allCollected],
        openDeck: remainingOpenDeck,
        selectedCards: [],
        currentDraw: null,
        timeLeft: TURN_TIME,
        isDrawing: false,
        revealedCardId: null,
        revealedCardIndex: null,
        turnPhase: 'idle',
        consecutiveWins: prev.consecutiveWins + 1,
        needsNewCard: true,
      };

      if (prev.closedDeck.length === 0) {
        setTimerActive(false);
        return verifyConservation(
          { ...updatedState, gameOver: true },
          'collect (valid + closed empty → game over)'
        );
      }

      setTimerActive(false);
      setTimeout(() => prepareNextCard(), 400);
      return verifyConservation(updatedState, 'collect (valid → continue)');
    });
  }, [prepareNextCard]);

  // ============================================================
  // handleTimerExpired — timer ended while player still selecting.
  // Apply the SAME rule: invalid → switch, collect nothing.
  // Perfect → collect, same player continues.
  // ============================================================
  const handleTimerExpired = useCallback(() => {
    setGameState((prev) => {
      if (!prev || prev.gameOver || !prev.currentDraw || prev.turnPhase !== 'calculating')
        return prev;

      const nextPlayer = nextPlayerNumber(prev.currentPlayer, prev.playerCount);
      const target = prev.currentDraw.value;
      const perfect = isPerfectSelection(prev.selectedCards, target);

      // Invalid or empty → switch, collect nothing
      if (!perfect) {
        const openWithTarget = [...prev.openDeck, prev.currentDraw];

        if (prev.closedDeck.length === 0) {
          return verifyConservation(
            {
              ...prev,
              openDeck: openWithTarget,
              selectedCards: [],
              currentDraw: null,
              timeLeft: TURN_TIME,
              isDrawing: false,
              revealedCardId: null,
              revealedCardIndex: null,
              turnPhase: 'idle',
              currentPlayer: nextPlayer,
              consecutiveWins: 0,
              needsNewCard: false,
              gameOver: true,
            },
            'timer expired (invalid + closed empty → game over)'
          );
        }

        return verifyConservation(
          {
            ...prev,
            openDeck: openWithTarget,
            selectedCards: [],
            currentDraw: null,
            timeLeft: TURN_TIME,
            isDrawing: false,
            revealedCardId: null,
            revealedCardIndex: null,
            turnPhase: 'idle',
            currentPlayer: nextPlayer,
            consecutiveWins: 0,
            needsNewCard: prev.closedDeck.length > 0,
          },
          'timer expired (invalid → switch, nothing collected)'
        );
      }

      // Perfect → collect all + target, same player continues
      const best = findBestPartition(prev.selectedCards, target);
      const collectedIds = new Set();
      best.groups.forEach((group) => group.forEach((c) => collectedIds.add(c.id)));

      const collectedCards = prev.selectedCards.filter((c) => collectedIds.has(c.id));

      const collectedKey = `player${prev.currentPlayer}Collected`;
      const remainingOpenDeck = prev.openDeck.filter(
        (card) => !collectedIds.has(card.id)
      );

      const allCollected = [...collectedCards, prev.currentDraw];

      const updatedState = {
        ...prev,
        [collectedKey]: [...prev[collectedKey], ...allCollected],
        openDeck: remainingOpenDeck,
        selectedCards: [],
        currentDraw: null,
        timeLeft: TURN_TIME,
        isDrawing: false,
        revealedCardId: null,
        revealedCardIndex: null,
        turnPhase: 'idle',
        consecutiveWins: prev.consecutiveWins + 1,
        needsNewCard: true,
      };

      if (prev.closedDeck.length === 0) {
        setTimerActive(false);
        return verifyConservation(
          { ...updatedState, gameOver: true },
          'timer expired (valid + closed empty → game over)'
        );
      }

      setTimerActive(false);
      setTimeout(() => prepareNextCard(), 400);
      return verifyConservation(updatedState, 'timer expired (valid → continue)');
    });
  }, [prepareNextCard]);

  const handleCardClick = useCallback((cardIndex) => {
    setGameState((prev) => {
      if (!prev || prev.gameOver || !prev.currentDraw || prev.turnPhase !== 'calculating')
        return prev;
      const card = prev.openDeck[cardIndex];
      if (!card) return prev;

      const isSelected = prev.selectedCards.some((c) => c.id === card.id);
      if (isSelected) {
        return {
          ...prev,
          selectedCards: prev.selectedCards.filter((c) => c.id !== card.id),
        };
      }
      return { ...prev, selectedCards: [...prev.selectedCards, card] };
    });
  }, []);

  const endTurn = useCallback(() => {
    collectSelectedAndContinue();
  }, [collectSelectedAndContinue]);

  // Timer tick
  useEffect(() => {
    if (!timerActive || !gameState || gameState.gameOver || gameState.turnPhase !== 'calculating')
      return;
    const timer = setInterval(() => {
      setGameState((prev) => {
        if (!prev) return prev;
        if (prev.timeLeft <= 1) return { ...prev, timeLeft: 0 };
        return { ...prev, timeLeft: prev.timeLeft - 1 };
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [timerActive, gameState?.gameOver, gameState?.turnPhase]);

  // Timer reached 0
  useEffect(() => {
    if (
      gameState &&
      gameState.timeLeft === 0 &&
      timerActive &&
      gameState.turnPhase === 'calculating'
    ) {
      setTimerActive(false);
      handleTimerExpired();
    }
  }, [gameState?.timeLeft, timerActive, gameState?.turnPhase, handleTimerExpired]);

  // Auto-end: only fires on PERFECT selections when no subset can extend them
  useEffect(() => {
    if (!gameState) return;
    if (gameState.gameOver || !gameState.currentDraw || gameState.turnPhase !== 'calculating')
      return;
    if (gameState.selectedCards.length === 0) return;

    const target = gameState.currentDraw.value;
    if (!isPerfectSelection(gameState.selectedCards, target)) return;

    const selectedIds = new Set(gameState.selectedCards.map((c) => c.id));
    const remaining = gameState.openDeck.filter((c) => !selectedIds.has(c.id));

    if (remaining.length === 0) {
      setTimerActive(false);
      const t = setTimeout(() => collectSelectedAndContinue(), 400);
      return () => clearTimeout(t);
    }

    if (!canExtendPerfectly(gameState.selectedCards, remaining, target)) {
      setTimerActive(false);
      const t = setTimeout(() => collectSelectedAndContinue(), 600);
      return () => clearTimeout(t);
    }
  }, [
    gameState?.openDeck,
    gameState?.selectedCards,
    gameState?.currentDraw,
    gameState?.turnPhase,
    gameState?.gameOver,
    collectSelectedAndContinue,
  ]);

  // Game over when the closed deck is empty AND the last card has been
  // played out. While the last drawn card is being calculated
  // (currentDraw set / phase 'calculating'), the game keeps going so that
  // card can be played.
  useEffect(() => {
    if (!gameState || gameState.gameOver) return;
    if (
      gameState.closedDeck.length === 0 &&
      !gameState.currentDraw &&
      gameState.turnPhase !== 'calculating'
    ) {
      setGameState((prev) =>
        prev && !prev.gameOver && !prev.currentDraw && prev.turnPhase !== 'calculating'
          ? { ...prev, gameOver: true }
          : prev
      );
    }
  }, [
    gameState?.closedDeck.length,
    gameState?.currentDraw,
    gameState?.turnPhase,
    gameState?.gameOver,
  ]);

  // ====== RENDER ======
  if (!gameState) return <SetupScreen onStart={startGame} />;

  const S = (key) =>
    isMobile && mobileStyles[key]
      ? { ...styles[key], ...mobileStyles[key] }
      : styles[key];

  // ------------------------------------------------------------
  // Dynamic ring sizing
  // The closed-card circle grows with the open deck so the open
  // deck always sits inside the ring without overlapping it.
  // ------------------------------------------------------------
  const closedW = isMobile ? 34 : 40;
  const closedH = isMobile ? 48 : 55;
  const revealW = isMobile ? 48 : 55;
  const revealH = isMobile ? 66 : 75;
  const maxCardHalf = Math.max(closedW, closedH, revealW, revealH) / 2;

  // Size of the open deck grid (3 columns, same numbers as the styles)
  const openCols = 3;
  const openRows = Math.max(1, Math.ceil(gameState.openDeck.length / openCols));
  const openCardH = isMobile ? 62 : 80;
  const openGap = isMobile ? 6 : 10;
  const openPad = isMobile ? 8 : 15;
  const openBoxW = openCols * (isMobile ? 46 : 60) + (openCols - 1) * openGap + openPad * 2 + 4;
  const openBoxH = Math.max(
    isMobile ? 60 : 160,
    openRows * openCardH + (openRows - 1) * openGap + openPad * 2 + 4
  );

  // Everything stacked in the middle of the ring (label, open deck,
  // and on desktop the info text)
  const labelH = 24;
  const stackGap = 15;
  const infoH = isMobile ? 0 : 90;
  const contentW = openBoxW;
  const contentH = openBoxH + labelH + stackGap + (isMobile ? 0 : infoH + stackGap);

  // Radius must clear the center block's corner, plus half a card and a margin
  const baseRadius = isMobile ? Math.min(200, Math.floor(width / 2 - 36)) : 260;
  const clearance =
    Math.hypot(contentW / 2, contentH / 2) + maxCardHalf + (isMobile ? 8 : 16);
  const ringRadius = Math.ceil(Math.max(baseRadius, clearance));

  const ringExtent = ringRadius + maxCardHalf + 10;
  const stageW = isMobile ? ringExtent * 2 : Math.max(800, ringExtent * 2);
  const stageH = isMobile ? ringExtent * 2 : Math.max(650, ringExtent * 2);
  // On phones, shrink the whole table if the enlarged ring is wider than the screen
  const stageScale = isMobile ? Math.min(1, (width - 20) / (ringExtent * 2)) : 1;

  const getPosition = (index, total, radius) => {
    const totalCards = Math.max(total, 16);
    const angle = (index / totalCards) * 360 - 90;
    const x = Math.cos((angle * Math.PI) / 180) * radius;
    const y = Math.sin((angle * Math.PI) / 180) * radius;
    return { x, y };
  };

  // Places a card on the ring around the center of the game area.
  // Left/top offsets center the card on its slot.
  const ringCardStyle = (x, y, w, h) => ({
    ...styles.closedCard,
    left: -w / 2,
    top: -h / 2,
    width: w,
    height: h,
    transform: `translate(${x}px, ${y}px)`,
  });

  const getPlayerScore = (p) => gameState[`player${p}Collected`]?.length || 0;
  const getTotalInPlay = () =>
    gameState.openDeck.length + gameState.closedDeck.length + (gameState.currentDraw ? 1 : 0);
  const getGrandTotal = () => {
    let total = getTotalInPlay();
    for (let p = 1; p <= gameState.playerCount; p++) total += getPlayerScore(p);
    return total;
  };

  if (gameState.gameOver) {
    const scores = [];
    for (let p = 1; p <= gameState.playerCount; p++) scores.push(getPlayerScore(p));
    const maxScore = Math.max(...scores);
    const winners = scores
      .map((s, i) => ({ s, p: i + 1 }))
      .filter((x) => x.s === maxScore)
      .map((x) => x.p);
    const totalCollected = scores.reduce((a, b) => a + b, 0);
    const winnerText = winners.length > 1 ? `🤝 It's a Tie!` : `🏆 Player ${winners[0]} Wins!`;

    return (
      <div style={S('gameOverContainer')}>
        <div style={S('notificationBanner')}>
          <span style={styles.bannerIcon}>🎉</span>
          <span style={styles.bannerText}>Closed deck is empty — game over!</span>
        </div>
        <h1 style={S('gameOverTitle')}>Game Over!</h1>
        <h2 style={S('winnerText')}>{winnerText}</h2>
        {winners.length > 1 && (
          <p style={styles.tieDetail}>
            Players {winners.join(', ')} tied with {maxScore} cards each
          </p>
        )}
        <div style={S('totalCollectedBox')}>
          <span style={styles.totalCollectedLabel}>Total cards collected:</span>
          <span style={styles.totalCollectedValue}>{totalCollected}</span>
        </div>
        <div style={S('finalScores')}>
          {Array.from({ length: gameState.playerCount }, (_, i) => i + 1).map((p) => {
            const isWinner = winners.includes(p);
            return (
              <div
                key={p}
                style={{
                  ...S('finalScoreBox'),
                  borderColor: isWinner ? '#f9ca24' : '#444',
                  backgroundColor: isWinner ? 'rgba(249,202,36,0.15)' : 'rgba(255,255,255,0.03)',
                  transform: isWinner ? 'scale(1.05)' : 'scale(1)',
                }}
              >
                {isWinner && <span style={styles.crownIcon}>👑</span>}
                <span style={styles.finalLabel}>Player {p}</span>
                <span style={S('finalCount')}>{getPlayerScore(p)}</span>
                <span style={styles.finalSubLabel}>cards</span>
              </div>
            );
          })}
        </div>
        <div style={S('grandTotalNote')}>
          Total cards accounted for: {getGrandTotal()} / {gameState.initialTotal}
        </div>
        <div
          style={{
            display: 'flex',
            gap: 12,
            flexWrap: 'wrap',
            justifyContent: 'center',
            width: '100%',
          }}
        >
          <button onClick={() => window.location.reload()} style={S('playAgainButton')}>
            🔄 Play Again
          </button>
          <button
            onClick={() => {
              setSetup(null);
              setGameState(null);
            }}
            style={{ ...S('playAgainButton'), backgroundColor: '#4ecdc4' }}
          >
            ⚙ Change Setup
          </button>
        </div>
      </div>
    );
  }

  const getDisplayValue = (card) => card.displayValue || card.value;

  const previewBest = gameState.currentDraw
    ? findBestPartition(gameState.selectedCards, gameState.currentDraw.value)
    : { count: 0, groups: [] };

  const selectionIsPerfect = gameState.currentDraw
    ? isPerfectSelection(gameState.selectedCards, gameState.currentDraw.value)
    : false;

  const playerColors = ['#ff6b6b', '#4ecdc4', '#f9ca24', '#a29bfe'];
  const currentColor = playerColors[(gameState.currentPlayer - 1) % playerColors.length];
  const isClosedDeckEmpty = gameState.closedDeck.length === 0;
  const canDraw = gameState.turnPhase === 'idle' && gameState.closedDeck.length > 0;
  const isCalculating = gameState.currentDraw && gameState.turnPhase === 'calculating';

  const revealedFace = gameState.currentDraw && (
    <div style={styles.revealedCardContent}>
      <span style={styles.revealedValue}>{getDisplayValue(gameState.currentDraw)}</span>
      <span style={styles.revealedSuit}>{gameState.currentDraw.suit}</span>
    </div>
  );

  // Status / breakdown text. Desktop renders it inside the center column;
  // mobile renders it below the ring so it doesn't overlap the circle.
  const infoBlock = (
    <div style={S('centerInfo')}>
      <div style={styles.remainingCards}>
        🃏 Total in play: <strong>{getTotalInPlay()}</strong>
      </div>
      <div style={S('breakdown')}>
        open {gameState.openDeck.length} + closed {gameState.closedDeck.length}
        {gameState.currentDraw ? ' + target 1' : ''} = {getTotalInPlay()}
        {' · '}collected{' '}
        {Array.from({ length: gameState.playerCount }, (_, i) => i + 1).reduce(
          (sum, p) => sum + getPlayerScore(p),
          0
        )}
        {' · '}grand total {getGrandTotal()} / {gameState.initialTotal}
      </div>
      <div style={S('statusMessage')}>
        {gameState.turnPhase === 'idle'
          ? isClosedDeckEmpty
            ? '🏁 Closed deck empty! Game ending...'
            : '💡 Click a "?" card to draw'
          : gameState.turnPhase === 'calculating'
          ? gameState.currentDraw?.value >= 11
            ? `👑 Select ALL ${getDisplayValue(
                gameState.currentDraw
              )} cards — every selected card must match!`
            : `⏱️ Select ALL cards that sum to ${gameState.currentDraw?.value} — extra cards invalidate the selection`
          : '⏳ Processing...'}
      </div>
    </div>
  );

  return (
    <div ref={rootRef} style={S('container')}>
      {isClosedDeckEmpty && (
        <div style={S('closedEmptyBanner')}>
          {isCalculating
            ? '🃏 Last card drawn — play it to finish the game!'
            : '🃏 Closed deck is empty — game ending!'}
        </div>
      )}

      <div style={S('header')}>
        <div style={S('playerInfo')}>
          {Array.from({ length: gameState.playerCount }, (_, i) => i + 1).map((p) => {
            const color = playerColors[(p - 1) % playerColors.length];
            const isActive = gameState.currentPlayer === p;
            return (
              <div
                key={p}
                style={{
                  ...S('playerBox'),
                  borderColor: isActive ? color : '#444',
                  backgroundColor: isActive ? `${color}22` : 'transparent',
                }}
              >
                <span style={styles.playerLabel}>👤 Player {p}</span>
                <span style={styles.playerScore}>{getPlayerScore(p)} cards</span>
                {isActive && <span style={{ ...styles.activeIndicator, color }}>● Active</span>}
                {isActive && gameState.consecutiveWins > 0 && (
                  <span style={styles.streakIndicator}>
                    🔥 {gameState.consecutiveWins} in a row!
                  </span>
                )}
              </div>
            );
          })}
        </div>

        <div style={S('turnInfo')}>
          <div style={{ ...S('turnBadge'), color: currentColor }}>
            ⏳ Player {gameState.currentPlayer}'s Turn
          </div>
          {isCalculating ? (
            <>
              <div style={styles.drawDisplay}>
                <span style={styles.drawLabel}>🎯 Target:</span>
                <span style={styles.drawValue}>
                  {getDisplayValue(gameState.currentDraw)} {gameState.currentDraw.suit}
                  {gameState.currentDraw.value >= 11 && (
                    <span style={styles.faceCardLabel}> (Match exact)</span>
                  )}
                </span>
              </div>
              <div style={styles.timerContainer}>
                <div style={styles.timerBar}>
                  <div
                    style={{
                      ...styles.timerFill,
                      width: `${(gameState.timeLeft / TURN_TIME) * 100}%`,
                      backgroundColor:
                        gameState.timeLeft <= 3
                          ? '#ff6b6b'
                          : gameState.timeLeft <= 6
                          ? '#f9ca24'
                          : '#4ecdc4',
                    }}
                  />
                </div>
                <span style={styles.timerText}>{gameState.timeLeft}s</span>
              </div>
              <div style={S('sumDisplay')}>
                Selected: {gameState.selectedCards.reduce((s, c) => s + c.value, 0)}
                {gameState.selectedCards.length > 0 && (
                  <span style={styles.cardCount}> ({gameState.selectedCards.length} cards)</span>
                )}
                <span style={styles.comboHint}>
                  {' '}|{' '}
                  {selectionIsPerfect
                    ? `✅ Valid selection (${previewBest.count} in ${previewBest.groups.length} group(s))`
                    : `⚠️ Invalid — ${previewBest.count} of ${gameState.selectedCards.length} match`}
                </span>
              </div>
              <button onClick={endTurn} style={S('endTurnButton')}>⏹ End Turn</button>
            </>
          ) : (
            <div style={S('waitingDisplay')}>
              <span style={styles.waitingText}>
                {isClosedDeckEmpty
                  ? 'Closed deck empty — game ending!'
                  : gameState.openDeck.length === 0
                  ? 'No cards in open deck — drawing from closed...'
                  : 'Click a "?" card to draw'}
              </span>
              <span style={styles.deckCount}>🃏 {gameState.closedDeck.length} cards left</span>
              <span style={styles.openDeckCount}>
                📋 {gameState.openDeck.length} cards in open deck
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Outer wrapper reserves the scaled height; inner stage holds the ring */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: stageH * stageScale,
          marginTop: isMobile ? 4 : 0,
        }}
      >
        <div
          style={{
            ...styles.gameArea,
            position: 'absolute',
            left: '50%',
            top: 0,
            width: stageW,
            height: stageH,
            maxWidth: 'none',
            margin: 0,
            marginLeft: -stageW / 2,
            transform: `scale(${stageScale})`,
            transformOrigin: 'top center',
            transition: 'transform 0.3s ease',
          }}
        >
          <div style={styles.closedDeckRing}>
            {isCalculating &&
              gameState.revealedCardIndex !== null &&
              (() => {
                const { x, y } = getPosition(
                  gameState.revealedCardIndex,
                  gameState.closedDeck.length + 1,
                  ringRadius
                );
                return (
                  <div
                    key={`reveal-${gameState.currentDraw.id}`}
                    data-card-id={gameState.currentDraw.id}
                    data-zone="reveal"
                    style={{
                      ...ringCardStyle(x, y, revealW, revealH),
                      opacity: 1,
                      borderColor: '#f9ca24',
                      borderWidth: '3px',
                      zIndex: 10,
                      boxShadow: '0 0 30px rgba(249,202,36,0.6)',
                      '--tx': `${x}px`,
                      '--ty': `${y}px`,
                      animation: 'ringSpin 0.6s ease',
                    }}
                  >
                    {revealedFace}
                  </div>
                );
              })()}

            {gameState.closedDeck.map((card, index) => {
              const { x, y } = getPosition(index, gameState.closedDeck.length, ringRadius);
              return (
                <div
                  key={card.id}
                  data-card-id={card.id}
                  data-zone="closed"
                  style={{
                    ...ringCardStyle(x, y, closedW, closedH),
                    opacity: 0.9,
                    pointerEvents: canDraw ? 'auto' : 'none',
                    cursor: canDraw ? 'pointer' : 'default',
                    borderColor: '#2d4059',
                    borderWidth: '2px',
                    zIndex: 1,
                    boxShadow: '0 2px 10px rgba(0,0,0,0.5)',
                    touchAction: 'manipulation',
                  }}
                  onClick={() => {
                    if (canDraw) drawFromClosedDeck(index);
                  }}
                >
                  <div style={styles.closedCardBack}>
                    <span style={{ ...styles.closedCardText, fontSize: isMobile ? '0.75em' : '0.9em' }}>
                      ?
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div style={styles.centerContainer}>
            <div style={S('openDeckLabel')}>📋 Open Deck ({gameState.openDeck.length} cards)</div>
            <div style={S('openDeck')}>
              {gameState.openDeck.length > 0 ? (
                gameState.openDeck.map((card, index) => {
                  const isSelected = gameState.selectedCards.some((c) => c.id === card.id);
                  const isCollectedPreview =
                    isCalculating &&
                    selectionIsPerfect &&
                    previewBest.groups.some((g) => g.some((c) => c.id === card.id));
                  const isLeftover =
                    isCalculating &&
                    isSelected &&
                    !previewBest.groups.some((g) => g.some((c) => c.id === card.id));
                  const isRed = card.suit === '♥' || card.suit === '♦';
                  const cardColor = isRed ? '#cc0000' : '#222';
                  const canSelect = isCalculating;

                  return (
                    <div
                      key={card.id}
                      data-card-id={card.id}
                      data-zone="open"
                      style={{
                        ...S('centerCard'),
                        color: cardColor,
                        opacity: isSelected ? 0.5 : 1,
                        transform: isSelected ? 'scale(0.92)' : 'scale(1)',
                        borderColor: isLeftover
                          ? '#e94560'
                          : isCollectedPreview
                          ? '#4ecdc4'
                          : isSelected
                          ? '#f9ca24'
                          : currentColor,
                        borderWidth: isSelected ? '4px' : '3px',
                        boxShadow: isLeftover
                          ? '0 0 20px rgba(233,69,96,0.7)'
                          : isCollectedPreview
                          ? '0 0 20px rgba(78,205,196,0.7)'
                          : isSelected
                          ? '0 0 20px rgba(249,202,36,0.5)'
                          : '0 4px 15px rgba(0,0,0,0.3)',
                        backgroundColor: isSelected ? 'rgba(249,202,36,0.2)' : '#ffffff',
                        cursor: canSelect ? 'pointer' : 'default',
                        touchAction: 'manipulation',
                        transition: 'all 0.2s ease',
                      }}
                      onClick={() => {
                        if (canSelect) handleCardClick(index);
                      }}
                    >
                      <span style={S('centerCardValue')}>{getDisplayValue(card)}</span>
                      <span style={S('centerCardSuit')}>{card.suit}</span>
                      {isSelected && <div style={styles.checkmark}>✓</div>}
                    </div>
                  );
                })
              ) : (
                <div style={S('emptyDeckMessage')}>
                  <span>No cards available</span>
                  <span style={styles.emptySubMessage}>
                    {gameState.closedDeck.length > 0
                      ? 'Draw from closed deck to continue'
                      : 'Game Over!'}
                  </span>
                </div>
              )}
            </div>

            {!isMobile && infoBlock}
          </div>
        </div>
      </div>

      {isMobile && <div style={{ marginTop: '12px' }}>{infoBlock}</div>}
    </div>
  );
};

// ============================================================
// Setup screen styles
// ============================================================
const setupStyles = {
  container: { fontFamily: 'Arial, sans-serif', minHeight: '100vh', backgroundColor: '#0a0a1a', color: '#fff', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '30px' },
  title: { fontSize: '2.5em', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '14px', marginBottom: '8px' },
  titleText: { background: 'linear-gradient(45deg, #f9ca24, #f0932b)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' },
  sampleCard: { display: 'inline-flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flexShrink: 0, width: '36px', height: '50px', backgroundColor: '#fff', color: '#222', border: '3px solid #f9ca24', borderRadius: '6px', boxShadow: '0 4px 15px rgba(249,202,36,0.35)', fontFamily: 'Arial, sans-serif', fontWeight: 'bold', lineHeight: 1 },
  sampleCardValue: { fontSize: '20px', lineHeight: 1 },
  sampleCardSuit: { fontSize: '16px', lineHeight: 1, marginTop: '2px' },
  subtitle: { color: '#888', marginBottom: '40px' },
  field: { backgroundColor: '#1a1a2e', padding: '20px 25px', borderRadius: '15px', border: '1px solid #2d4059', width: '100%', maxWidth: '460px', marginBottom: '20px' },
  label: { display: 'block', marginBottom: '12px', fontSize: '1.05em', color: '#ccc' },
  buttonRow: { display: 'flex', gap: '10px' },
  optionButton: { flex: 1, padding: '12px 0', borderRadius: '8px', border: '2px solid', fontSize: '1em', fontWeight: 'bold', cursor: 'pointer', transition: 'all 0.2s' },
  slider: { width: '100%', accentColor: '#f9ca24', cursor: 'pointer' },
  rangeLabels: { display: 'flex', justifyContent: 'space-between', color: '#666', fontSize: '0.85em', marginTop: '4px' },
  hint: { color: '#666', fontSize: '0.8em', marginTop: '10px', lineHeight: 1.4 },
  summary: { backgroundColor: 'rgba(249,202,36,0.08)', border: '1px solid rgba(249,202,36,0.3)', borderRadius: '12px', padding: '16px 22px', marginBottom: '25px', width: '100%', maxWidth: '460px', display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.95em', color: '#ddd' },
  startButton: { padding: '14px 50px', fontSize: '1.2em', backgroundColor: '#f9ca24', color: '#1a1a2e', border: 'none', borderRadius: '10px', fontWeight: 'bold', cursor: 'pointer', transition: '0.3s' },
};

const setupMobile = {
  container: { padding: '16px', paddingTop: '32px', justifyContent: 'flex-start', boxSizing: 'border-box', width: '100%' },
  title: { fontSize: '1.5em', textAlign: 'left', lineHeight: 1.3, gap: '10px' },
  subtitle: { marginBottom: '24px', textAlign: 'center' },
  field: { padding: '16px', maxWidth: '100%', boxSizing: 'border-box' },
  summary: { maxWidth: '100%', boxSizing: 'border-box' },
  optionButton: { padding: '14px 0' },
  startButton: { width: '100%', padding: '14px 0', boxSizing: 'border-box' },
};

// ============================================================
// Game styles (desktop)
// ============================================================
const styles = {
  container: { fontFamily: 'Arial, sans-serif', padding: '20px', maxWidth: '1200px', margin: '0 auto', backgroundColor: '#0a0a1a', minHeight: '100vh', color: '#fff' },
  closedEmptyBanner: { backgroundColor: 'rgba(249,202,36,0.15)', border: '1px solid rgba(249,202,36,0.5)', color: '#f9ca24', padding: '10px 20px', borderRadius: '10px', textAlign: 'center', fontWeight: 'bold', marginBottom: '15px', animation: 'pulse 1.5s ease-in-out infinite' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', backgroundColor: '#1a1a2e', padding: '15px 25px', borderRadius: '15px', marginBottom: '30px', border: '1px solid #2d4059', gap: '15px' },
  playerInfo: { display: 'flex', gap: '10px', flexWrap: 'wrap' },
  playerBox: { padding: '8px 14px', borderRadius: '10px', border: '2px solid #444', display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: '95px', position: 'relative', transition: 'all 0.3s ease' },
  playerLabel: { fontSize: '0.75em', color: '#aaa' },
  playerScore: { fontSize: '1.2em', fontWeight: 'bold', marginTop: '2px' },
  activeIndicator: { fontSize: '0.65em', marginTop: '4px', animation: 'pulse 1s ease-in-out infinite' },
  streakIndicator: { fontSize: '0.65em', color: '#ff6b6b', marginTop: '2px', fontWeight: 'bold' },
  turnInfo: { display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '5px', minWidth: '220px' },
  turnBadge: { fontSize: '1.1em', fontWeight: 'bold' },
  drawDisplay: { display: 'flex', gap: '8px', alignItems: 'center', backgroundColor: 'rgba(249,202,36,0.15)', padding: '4px 14px', borderRadius: '8px', border: '1px solid rgba(249,202,36,0.3)' },
  drawLabel: { color: '#aaa', fontSize: '0.9em' },
  drawValue: { fontSize: '1.4em', fontWeight: 'bold', color: '#f9ca24' },
  faceCardLabel: { fontSize: '0.7em', color: '#ff6b6b', fontWeight: 'normal' },
  cardCount: { fontSize: '0.7em', color: '#aaa', marginLeft: '5px' },
  comboHint: { fontSize: '0.7em', color: '#4ecdc4', marginLeft: '5px' },
  timerContainer: { display: 'flex', alignItems: 'center', gap: '10px', width: '100%' },
  timerBar: { flex: 1, height: '6px', backgroundColor: '#333', borderRadius: '3px', overflow: 'hidden', minWidth: '80px' },
  timerFill: { height: '100%', transition: 'width 0.3s ease', borderRadius: '3px' },
  timerText: { fontSize: '0.9em', color: '#aaa', minWidth: '30px', textAlign: 'center' },
  sumDisplay: { fontSize: '0.9em', color: '#ccc', alignSelf: 'flex-start' },
  endTurnButton: { padding: '5px 16px', backgroundColor: '#e94560', border: 'none', borderRadius: '6px', color: '#fff', fontWeight: 'bold', cursor: 'pointer', fontSize: '0.9em', transition: '0.2s', alignSelf: 'flex-start' },
  waitingDisplay: { display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' },
  waitingText: { fontSize: '0.9em', color: '#888' },
  deckCount: { fontSize: '0.8em', color: '#f9ca24' },
  openDeckCount: { fontSize: '0.7em', color: '#aaa', marginTop: '2px' },
  gameArea: { position: 'relative', width: '100%', maxWidth: '800px', height: '650px', margin: '0 auto' },
  closedDeckRing: { position: 'absolute', top: '50%', left: '50%', width: '0', height: '0', transform: 'translate(-50%, -50%)', zIndex: 2 },
  closedCard: { position: 'absolute', top: '-27px', left: '-20px', width: '40px', height: '55px', borderRadius: '6px', border: '2px solid #2d4059', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.3s ease', cursor: 'pointer', boxShadow: '0 2px 10px rgba(0,0,0,0.5)', fontSize: '0.8em', fontWeight: 'bold' },
  closedCardBack: { width: '100%', height: '100%', backgroundColor: '#2d4059', borderRadius: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundImage: 'repeating-linear-gradient(45deg, #3b4b6b 0px, #3b4b6b 4px, #2d4059 4px, #2d4059 8px)' },
  closedCardText: { color: '#f9ca24', fontSize: '0.9em', fontWeight: 'bold' },
  revealedCardContent: { width: '100%', height: '100%', backgroundColor: '#fff', borderRadius: '4px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '2px' },
  revealedValue: { fontSize: '1.3em', fontWeight: 'bold', color: '#222', lineHeight: 1 },
  revealedSuit: { fontSize: '0.8em', color: '#666', lineHeight: 1 },
  centerContainer: { position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '15px', zIndex: 1 },
  openDeckLabel: { fontSize: '0.9em', color: '#888', fontWeight: 'bold', letterSpacing: '2px' },
  openDeck: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px', backgroundColor: 'rgba(30, 30, 50, 0.5)', padding: '15px', borderRadius: '15px', border: '2px solid #2d4059', minWidth: '200px', minHeight: '160px' },
  centerCard: { width: '60px', height: '80px', color: '#222', borderRadius: '8px', border: '3px solid #4ecdc4', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', fontSize: '1.1em', transition: 'all 0.2s ease', boxShadow: '0 4px 15px rgba(0,0,0,0.3)', cursor: 'pointer', position: 'relative', backgroundColor: '#ffffff' },
  centerCardValue: { fontSize: '1.6em', lineHeight: 1 },
  centerCardSuit: { fontSize: '0.8em', lineHeight: 1, marginTop: '2px' },
  checkmark: { position: 'absolute', top: '-10px', right: '-10px', backgroundColor: '#f9ca24', color: '#1a1a2e', borderRadius: '50%', width: '24px', height: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '16px', fontWeight: 'bold', boxShadow: '0 2px 10px rgba(249,202,36,0.6)', border: '2px solid #fff', animation: 'pulse 0.8s ease-in-out infinite' },
  emptyDeckMessage: { gridColumn: 'span 3', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#666', fontSize: '0.9em', gap: '5px', padding: '20px' },
  emptySubMessage: { fontSize: '0.7em', color: '#444' },
  centerInfo: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', marginTop: '5px' },
  remainingCards: { color: '#f9ca24', fontSize: '1em' },
  breakdown: { color: '#888', fontSize: '0.72em', letterSpacing: '0.5px', textAlign: 'center' },
  statusMessage: { color: '#4ecdc4', fontSize: '0.85em', textAlign: 'center', minHeight: '20px' },
  grandTotalNote: { color: '#aaa', fontSize: '0.9em', marginBottom: '20px' },
  notificationBanner: { display: 'flex', alignItems: 'center', gap: '10px', backgroundColor: 'rgba(78,205,196,0.15)', border: '1px solid rgba(78,205,196,0.5)', color: '#4ecdc4', padding: '12px 24px', borderRadius: '12px', fontWeight: 'bold', marginBottom: '25px', animation: 'pulse 1.5s ease-in-out infinite' },
  bannerIcon: { fontSize: '1.6em' },
  bannerText: { fontSize: '1.05em' },
  gameOverContainer: { display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', backgroundColor: '#0a0a1a', color: '#fff', textAlign: 'center', padding: '20px' },
  gameOverTitle: { fontSize: '3em', marginBottom: '10px', background: 'linear-gradient(45deg, #f9ca24, #f0932b)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' },
  winnerText: { fontSize: '2.4em', marginBottom: '10px', fontWeight: 'bold' },
  tieDetail: { color: '#aaa', fontSize: '1em', marginBottom: '15px' },
  totalCollectedBox: { display: 'flex', alignItems: 'center', gap: '12px', backgroundColor: 'rgba(249,202,36,0.1)', border: '1px solid rgba(249,202,36,0.4)', padding: '10px 22px', borderRadius: '10px', marginBottom: '25px' },
  totalCollectedLabel: { color: '#ccc', fontSize: '1em' },
  totalCollectedValue: { color: '#f9ca24', fontSize: '1.6em', fontWeight: 'bold' },
  finalScores: { display: 'flex', gap: '20px', marginBottom: '20px', flexWrap: 'wrap', justifyContent: 'center', maxWidth: '800px' },
  finalScoreBox: { display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '18px 28px', borderRadius: '12px', border: '2px solid #444', minWidth: '120px', transition: 'all 0.3s ease', position: 'relative' },
  crownIcon: { position: 'absolute', top: '-16px', fontSize: '1.5em', animation: 'pulse 1s ease-in-out infinite' },
  finalLabel: { fontSize: '0.9em', color: '#aaa' },
  finalCount: { fontSize: '2.2em', fontWeight: 'bold', marginTop: '5px', color: '#f9ca24' },
  finalSubLabel: { fontSize: '0.75em', color: '#888' },
  playAgainButton: { padding: '12px 30px', fontSize: '1.1em', backgroundColor: '#f9ca24', border: 'none', borderRadius: '10px', color: '#1a1a2e', fontWeight: 'bold', cursor: 'pointer', transition: '0.3s' },
};

// ============================================================
// Mobile style overrides (applied when viewport < 768px)
// The closed deck keeps its circular layout; only sizing changes.
// ============================================================
const mobileStyles = {
  container: { padding: '10px', maxWidth: '100%', boxSizing: 'border-box', overflowX: 'hidden' },
  closedEmptyBanner: { fontSize: '0.9em', padding: '8px 12px' },
  header: { flexDirection: 'column', alignItems: 'stretch', padding: '12px', marginBottom: '16px', gap: '12px', boxSizing: 'border-box', width: '100%' },
  playerInfo: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '8px', width: '100%' },
  playerBox: { minWidth: 0, padding: '6px 8px', width: '100%', boxSizing: 'border-box' },
  turnInfo: { alignItems: 'stretch', minWidth: 0, width: '100%', gap: '8px' },
  turnBadge: { fontSize: '1em', textAlign: 'center' },
  waitingDisplay: { alignItems: 'center', textAlign: 'center' },
  sumDisplay: { fontSize: '0.85em', wordBreak: 'break-word' },
  endTurnButton: { alignSelf: 'center', padding: '5px 14px', fontSize: '0.8em' },
  openDeckLabel: { fontSize: '0.7em', letterSpacing: '1px', whiteSpace: 'nowrap' },
  openDeck: { gridTemplateColumns: 'repeat(3, 46px)', gap: '6px', padding: '8px', minWidth: 0, minHeight: 0, justifyContent: 'center' },
  centerCard: { width: '46px', height: '62px' },
  centerCardValue: { fontSize: '1.2em' },
  centerCardSuit: { fontSize: '0.7em' },
  emptyDeckMessage: { gridColumn: '1 / -1' },
  centerInfo: { alignItems: 'center', marginTop: 0 },
  breakdown: { fontSize: '0.7em' },
  statusMessage: { fontSize: '0.8em' },
  gameOverContainer: { padding: '16px', boxSizing: 'border-box', width: '100%' },
  gameOverTitle: { fontSize: '2.2em' },
  winnerText: { fontSize: '1.7em' },
  notificationBanner: { padding: '10px 14px', fontSize: '0.9em', textAlign: 'center' },
  totalCollectedBox: { padding: '8px 16px' },
  finalScores: { gap: '12px', width: '100%' },
  finalScoreBox: { minWidth: 0, flex: '1 1 130px', padding: '14px 12px', boxSizing: 'border-box' },
  finalCount: { fontSize: '1.8em' },
  playAgainButton: { flex: '1 1 140px', padding: '12px 16px', fontSize: '1em' },
  grandTotalNote: { fontSize: '0.8em', textAlign: 'center' },
};

export default App;
