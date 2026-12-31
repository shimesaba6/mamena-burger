import './style.css';
import { preloadAllSprites } from './assets/spriteLoader';
import { soundEngine } from './audio/soundEngine';
import { loadSavedCatId, saveSelectedCatId } from './data/cats';
import { recordResultToRanking } from './data/ranking';
import { BurgerGameEngine, computeActionHintFromSnapshot } from './engine/gameEngine';
import { MultiplayerManager } from './net/multiplayerManager';
import { OverlayRenderer } from './render/overlayRenderer';
import { ThreeGameRenderer } from './render/three/threeGameRenderer';
import type {
  DailySpecialId,
  DifficultyId,
  EmoteType,
  GameSnapshot,
  ResultData,
} from './types/game';
import { TouchControls } from './ui/touchControls';
import { UIController } from './ui/uiController';

function bootstrap(): void {
  const appRoot = document.getElementById('app');
  if (!appRoot) throw new Error('#app mount element not found');

  let selectedCatId = loadSavedCatId();
  let selectedDifficulty: DifficultyId = 'normal';
  let latestGuestSnapshot: GameSnapshot | null = null;
  let resultRecordedForShift = false;
  let activePhase: 'title' | 'lobby' | 'menu_preview' | 'playing' | 'result' = 'title';

  // Unlock mobile audio on first interaction anywhere
  const firstUnlock = () => {
    soundEngine.unlock();
  };
  window.addEventListener('pointerdown', firstUnlock, { passive: true });
  window.addEventListener('keydown', firstUnlock, { passive: true });

  // Engine (Host / Solo)
  const engine = new BurgerGameEngine({
    onRegisterPrompt: (playerId, prompt) => {
      if (playerId === net.getLocalPlayerId()) {
        ui.setRegisterPrompt(prompt);
      } else if (net.isHost()) {
        net.hostSendRegisterPrompt(playerId, prompt);
      }
    },
    onShiftFinished: (result) => {
      handleShiftResultIdempotent(result);
      if (net.isHost()) {
        net.hostBroadcastGameResult(result, engine.getSnapshot());
      }
    },
  });

  // Multiplayer Manager (PeerJS JSON + Backpressure + Heartbeat)
  const net = new MultiplayerManager({
    onLobbyUpdated: (members, diff, spId) => {
      selectedDifficulty = diff;
      ui.updateLobbyState(members, diff, spId, net.getPasscode(), net.isHost());
    },
    onStatusMessage: (msg) => {
      ui.showToastModal(msg);
    },
    onOpenMenuPreview: (diff, spId) => {
      selectedDifficulty = diff;
      activePhase = 'menu_preview';
      ui.setPhase('menu_preview', {
        isMultiplayer: true,
        isHost: false,
        difficulty: diff,
        dailySpecialId: spId,
      });
    },
    onGameStarted: (diff, spId) => {
      selectedDifficulty = diff;
      latestGuestSnapshot = null;
      resultRecordedForShift = false;
      activePhase = 'playing';
      renderer.resetFxCursor();
      controls.resetMovement();
      ui.setPhase('playing', {
        isMultiplayer: true,
        isHost: false,
        difficulty: diff,
        dailySpecialId: spId,
      });
      soundEngine.startBgm();
    },
    onSnapshotReceived: (snapshot) => {
      latestGuestSnapshot = snapshot;
    },
    onRegisterPromptReceived: (prompt) => {
      ui.setRegisterPrompt(prompt);
    },
    onGameResultReceived: (result) => {
      handleShiftResultIdempotent(result);
    },
    onReturnToLobby: () => {
      soundEngine.stopBgm();
      latestGuestSnapshot = null;
      controls.resetMovement();
      activePhase = 'lobby';
      ui.setPhase('lobby', { isMultiplayer: true, isHost: false });
      ui.updateLobbyState(
        net.getMembers(),
        net.getDifficulty(),
        engine.getDailySpecialId(),
        net.getPasscode(),
        false,
      );
    },
    onDisconnected: (reason) => {
      soundEngine.stopBgm();
      latestGuestSnapshot = null;
      controls.resetMovement();
      activePhase = 'title';
      engine.setPhase('title');
      ui.setPhase('title', { isMultiplayer: false, isHost: true });
      ui.showToastModal(reason);
    },
    onGuestInput: (pid, vx, vz) => engine.setPlayerInput(pid, vx, vz),
    onGuestMoveTarget: (pid, x, z) => engine.setPlayerMoveTarget(pid, x, z),
    onGuestAction: (pid) => engine.triggerAction(pid),
    onGuestEmote: (pid, emote) => engine.triggerEmote(pid, emote),
    onGuestRegisterAnswer: (pid, cid, isCoupon) => engine.submitRegisterAnswer(pid, cid, isCoupon),
    onGuestRegisterCancel: (pid, cid) => engine.cancelRegisterPrompt(pid, cid),
    onGuestCatChanged: (pid, catId) => engine.updatePlayerCat(pid, catId),
    onGuestDisconnected: (pid) => engine.handlePlayerDisconnect(pid),
  });

  function handleShiftResultIdempotent(result: ResultData): void {
    if (resultRecordedForShift) return;
    resultRecordedForShift = true;
    activePhase = 'result';
    soundEngine.stopBgm();
    controls.resetMovement();

    const { isNewRecord } = recordResultToRanking(result);
    ui.showResult({ ...result, isNewRecord });
  }

  function startShiftAsLocalOrHost(spId: DailySpecialId): void {
    resultRecordedForShift = false;
    latestGuestSnapshot = null;
    renderer.resetFxCursor();
    controls.resetMovement();

    const isMulti = net.isHost();
    const players = isMulti
      ? net.getMembers().map((m) => ({
          id: m.id,
          slot: m.slot,
          catId: m.catId,
          isHost: m.isHost,
        }))
      : [
          {
            id: 'p_host',
            slot: 0 as const,
            catId: selectedCatId,
            isHost: true,
          },
        ];

    engine.startNewShift({
      difficulty: selectedDifficulty,
      dailySpecialId: spId,
      players,
      isMultiplayer: isMulti,
    });

    activePhase = 'playing';
    ui.setPhase('playing', {
      isMultiplayer: isMulti,
      isHost: true,
      difficulty: selectedDifficulty,
      dailySpecialId: spId,
    });

    if (isMulti) {
      net.hostStartGame(spId, () => engine.getSnapshot());
    }
    soundEngine.startBgm();
  }

  // UI Controller
  const ui = new UIController(
    appRoot,
    {
      onSelectDifficulty: (diff) => {
        selectedDifficulty = diff;
        if (net.isHost()) {
          net.setHostDifficulty(diff);
        }
      },
      onSelectCat: (catId) => {
        selectedCatId = catId;
        saveSelectedCatId(catId);
        if (net.isMultiplayer()) {
          net.setLocalCat(catId);
        }
      },
      onStartSoloMenu: () => {
        net.leaveRoom();
        const sp = engine.prepareDailySpecial();
        activePhase = 'menu_preview';
        engine.setPhase('menu_preview');
        ui.setPhase('menu_preview', {
          isMultiplayer: false,
          isHost: true,
          difficulty: selectedDifficulty,
          dailySpecialId: sp,
        });
      },
      onOpenStoreFromMenu: () => {
        startShiftAsLocalOrHost(engine.getDailySpecialId());
      },
      onBackFromMenu: () => {
        if (net.isMultiplayer()) {
          if (net.isHost()) {
            net.hostReturnToLobby();
          }
          activePhase = 'lobby';
          ui.setPhase('lobby', { isMultiplayer: true, isHost: net.isHost() });
        } else {
          activePhase = 'title';
          engine.setPhase('title');
          ui.setPhase('title', { isMultiplayer: false, isHost: true });
        }
      },
      onCreateRoom: async (passcode) => {
        const sp = engine.prepareDailySpecial();
        await net.createRoom(passcode, selectedCatId, selectedDifficulty, sp);
        activePhase = 'lobby';
        ui.setPhase('lobby', { isMultiplayer: true, isHost: true, dailySpecialId: sp });
        ui.updateLobbyState(net.getMembers(), selectedDifficulty, sp, passcode, true);
      },
      onJoinRoom: async (passcode) => {
        await net.joinRoom(passcode, selectedCatId);
        activePhase = 'lobby';
        ui.setPhase('lobby', { isMultiplayer: true, isHost: false });
        ui.updateLobbyState(
          net.getMembers(),
          net.getDifficulty(),
          engine.getDailySpecialId(),
          passcode,
          false,
        );
      },
      onLeaveLobby: () => {
        net.leaveRoom();
        activePhase = 'title';
        engine.setPhase('title');
        ui.setPhase('title', { isMultiplayer: false, isHost: true });
      },
      onHostProceedMenuFromLobby: () => {
        if (!net.isHost()) return;
        const sp = engine.prepareDailySpecial();
        net.hostOpenMenuPreview(sp);
        activePhase = 'menu_preview';
        ui.setPhase('menu_preview', {
          isMultiplayer: true,
          isHost: true,
          difficulty: selectedDifficulty,
          dailySpecialId: sp,
        });
      },
      onTriggerEmote: (emote: EmoteType) => {
        if (activePhase !== 'playing') return;
        if (net.isGuest()) {
          net.sendGuestEmote(emote);
        } else {
          engine.triggerEmote(net.getLocalPlayerId(), emote);
        }
      },
      onSubmitRegisterAnswer: (customerId, selectedCoupon) => {
        if (net.isGuest()) {
          net.sendGuestRegisterAnswer(customerId, selectedCoupon);
        } else {
          engine.submitRegisterAnswer(net.getLocalPlayerId(), customerId, selectedCoupon);
        }
      },
      onCancelRegisterPrompt: (customerId) => {
        if (net.isGuest()) {
          net.sendGuestRegisterCancel(customerId);
        } else {
          engine.cancelRegisterPrompt(net.getLocalPlayerId(), customerId);
        }
      },
      onPlayAgain: () => {
        const sp = engine.prepareDailySpecial();
        activePhase = 'menu_preview';
        engine.setPhase('menu_preview');
        ui.setPhase('menu_preview', {
          isMultiplayer: false,
          isHost: true,
          difficulty: selectedDifficulty,
          dailySpecialId: sp,
        });
      },
      onReturnToLobbyFromResult: () => {
        if (net.isHost()) {
          net.hostReturnToLobby();
          activePhase = 'lobby';
          ui.setPhase('lobby', { isMultiplayer: true, isHost: true });
        }
      },
      onReturnToTitle: () => {
        soundEngine.stopBgm();
        net.leaveRoom();
        latestGuestSnapshot = null;
        controls.resetMovement();
        activePhase = 'title';
        engine.setPhase('title');
        ui.setPhase('title', { isMultiplayer: false, isHost: true });
      },
      onViewportLayoutChanged: () => {
        renderer.resize();
        overlay.resize();
      },
    },
    selectedCatId,
  );

  // 3D Renderer & 2D Overlay
  const renderer = new ThreeGameRenderer(ui.stageWrap);
  const overlay = new OverlayRenderer(ui.stageWrap);

  // Touch & Keyboard Controls
  const controls = new TouchControls({
    joyZone: ui.joyZone,
    joyKnob: ui.joyKnob,
    actionBtn: ui.actionBtn,
    canvasHost: ui.stageWrap,
    callbacks: {
      onAction: () => {
        if (activePhase !== 'playing') return;
        if (net.isGuest()) {
          net.sendGuestAction();
        } else {
          engine.triggerAction(net.getLocalPlayerId());
        }
      },
      onEmote: (emote) => {
        if (activePhase !== 'playing') return;
        if (net.isGuest()) {
          net.sendGuestEmote(emote);
        } else {
          engine.triggerEmote(net.getLocalPlayerId(), emote);
        }
      },
      onCanvasTap: (clientX, clientY) => {
        if (activePhase !== 'playing') return;
        const hit = renderer.screenToWorld(clientX, clientY, ui.isVirtualLandscape());
        if (!hit) return;
        if (net.isGuest()) {
          net.sendGuestMoveTarget(hit.x, hit.z);
        } else {
          engine.setPlayerMoveTarget(net.getLocalPlayerId(), hit.x, hit.z);
        }
      },
      isVirtualLandscape: () => ui.isVirtualLandscape(),
      isPlaying: () => activePhase === 'playing',
    },
  });

  // Preload all 13 cat sprites with safe white-cat flood-fill transparency
  void preloadAllSprites().then(() => {
    ui.refreshSprites();
  });

  // Main Animation Loop (Section 1-5: Schedule next frame at start + try/catch protection!)
  let lastTs = performance.now();
  function loop(now: number): void {
    requestAnimationFrame(loop);

    try {
      const dt = Math.min(0.08, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      let snapshot: GameSnapshot | null = null;
      const localId = net.getLocalPlayerId();

      if (activePhase === 'playing') {
        const move = controls.getMoveVector();
        if (net.isGuest()) {
          net.sendGuestInput(move.vx, move.vz);
          snapshot = latestGuestSnapshot;
        } else {
          engine.setPlayerInput(localId, move.vx, move.vz);
          engine.step(dt);
          snapshot = engine.getSnapshot();
        }
      } else if (activePhase === 'result') {
        snapshot = net.isGuest() ? latestGuestSnapshot : engine.getSnapshot();
      }

      const hint =
        snapshot && activePhase === 'playing'
          ? net.isGuest()
            ? computeActionHintFromSnapshot(snapshot, localId)
            : engine.computeActionHint(localId)
          : null;

      if (hint) {
        controls.updateActionHint(hint);
      }

      if (snapshot && activePhase === 'playing') {
        ui.updateHud(snapshot, localId);
      }

      renderer.renderFrame(dt, snapshot, localId, hint);
      overlay.render(snapshot, renderer, localId, controls.isTouchUiActive());
    } catch (err) {
      console.error('[MainLoop] Recovered from frame error:', err);
    }
  }

  requestAnimationFrame(loop);
}

bootstrap();
