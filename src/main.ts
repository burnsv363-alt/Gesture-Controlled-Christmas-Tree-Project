import './style.css';
import { ChristmasMusicBox } from './audio/musicBox';
import { HandGestureController } from './gestures/HandGestureController';
import { THEME_ORDER } from './themes';
import { ChristmasTreeScene } from './tree/ChristmasTreeScene';
import type { GestureType, ThemeId, TreeMode } from './types';
import { HudController } from './ui/HudController';

const canvas = document.getElementById('scene-canvas') as HTMLCanvasElement;
const hudRoot = document.getElementById('hud-root') as HTMLElement;

const musicBox = new ChristmasMusicBox();
let currentThemeIndex = 0;
let cameraActive = false;

let hud!: HudController;

const treeScene = new ChristmasTreeScene(canvas, (title, subtitle, visible) => {
  hud?.setFocusCaption(title, subtitle, visible);
});

// Wire music beat → tree particle pulse
musicBox.setOnPulse((intensity) => {
  treeScene.pulseBeat(intensity);
});

const applyMode = (mode: TreeMode, toast?: string): void => {
  treeScene.setMode(mode);
  hud.setMode(mode);
  if (toast) hud.showToast(toast);
};

const applyThemeById = (themeId: ThemeId): void => {
  currentThemeIndex = Math.max(0, THEME_ORDER.indexOf(themeId));
  treeScene.setTheme(themeId);
  hud.setTheme(themeId);
  musicBox.playSparkleChime();
  hud.showToast(`✦ 已切换主题：${treeScene.getTheme().name}`);
};

const cycleTheme = (): void => {
  currentThemeIndex = (currentThemeIndex + 1) % THEME_ORDER.length;
  applyThemeById(THEME_ORDER[currentThemeIndex]);
};

hud = new HudController(hudRoot, {
  onToggleCamera: () => {
    if (cameraActive) {
      gestureCtrl.stop();
      cameraActive = false;
    } else {
      cameraActive = true;
      void gestureCtrl.start();
    }
  },
  onSelectMode: (mode) => applyMode(mode),
  onFocusNextPhoto: () => {
    treeScene.focusNextPhoto();
    hud.setMode('FOCUS');
  },
  onCycleTheme: () => cycleTheme(),
  onSelectTheme: (themeId) => applyThemeById(themeId),
  onToggleMusic: () => {
    const playing = musicBox.toggle();
    hud.showToast(playing ? '🎶 圣诞八音盒已奏响' : '🎵 八音盒已暂停');
    return playing;
  },
  onTriggerFirework: () => {
    treeScene.triggerFireworkBurst();
    musicBox.playSparkleChime();
  },
  onToggleBlizzard: () => treeScene.toggleBlizzard(),
  onTriggerMeteor: () => {
    treeScene.triggerMeteorShower(5);
    musicBox.playSparkleChime();
    hud.showToast('🌠 流星许愿雨划过星空！');
  },
  onSendWish: (text) => treeScene.addWishLantern(text),
  onUploadPhotos: async (files) => {
    for (const file of Array.from(files)) {
      await treeScene.addUserPhoto(file);
    }
    hud.setMode('FOCUS');
    hud.showToast(`🖼️ 已将 ${files.length} 张照片挂上圣诞树 ✨`);
  },
});

const gestureCtrl = new HandGestureController(hud.videoEl, hud.overlayCanvas, {
  onFrame: (frame) => {
    treeScene.applyHandTracking(frame);
    hud.updateGestureReadout(frame.gesture, frame.detected);
  },
  onStableGesture: (gesture: GestureType) => {
    switch (gesture) {
      case 'FIST':
        applyMode('TREE', '✊ 聚合圣诞树');
        break;
      case 'OPEN_PALM':
        applyMode('SCATTER', '🖐️ 星云散开');
        break;
      case 'PINCH':
        treeScene.focusNextPhoto();
        hud.setMode('FOCUS');
        hud.showToast('👌 聚焦记忆挂饰');
        break;
      case 'VICTORY':
        cycleTheme();
        break;
      case 'THUMBS_UP':
        treeScene.triggerMeteorShower(5);
        musicBox.playSparkleChime();
        hud.showToast('🌠 流星许愿雨！');
        break;
      case 'LOVE':
        {
          const playing = musicBox.toggle();
          hud.showToast(playing ? '🎶 音乐开启' : '🎵 音乐暂停');
        }
        break;
      default:
        break;
    }
  },
  onStatusChange: (status, message) => {
    if (['denied', 'error', 'unavailable', 'idle'].includes(status)) {
      cameraActive = false;
    }
    hud.setCameraStatus(status, message);
    if (message && ['denied', 'error', 'unavailable'].includes(status)) {
      hud.showToast(message);
    }
  },
});

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).tagName === 'INPUT') return;
  switch (e.key) {
    case '1': applyMode('TREE', '切换至：聚合圣诞树'); break;
    case '2': applyMode('SCATTER', '切换至：星云散开'); break;
    case '3': treeScene.focusNextPhoto(); hud.setMode('FOCUS'); break;
    case '4': cycleTheme(); break;
    case '5': treeScene.triggerMeteorShower(6); hud.showToast('🌠 流星雨！'); break;
    case ' ':
      e.preventDefault();
      treeScene.triggerFireworkBurst();
      musicBox.playSparkleChime();
      break;
    case 'b': case 'B': {
      const on = treeScene.toggleBlizzard();
      hud.showToast(on ? '❄️ 暴风雪！' : '☀️ 雪停了~');
      break;
    }
  }
});

declare global {
  interface Window {
    __christmasTree?: { treeScene: ChristmasTreeScene; hud: HudController };
  }
}
window.__christmasTree = { treeScene, hud };
