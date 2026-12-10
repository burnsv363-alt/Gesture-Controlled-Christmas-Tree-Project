import { GESTURE_LABELS } from '../gestures/HandGestureController';
import { THEMES, THEME_ORDER } from '../themes';
import type { CameraStatus, GestureType, ThemeId, TreeMode } from '../types';

export interface HudActions {
  onToggleCamera: () => void;
  onSelectMode: (mode: TreeMode) => void;
  onFocusNextPhoto: () => void;
  onCycleTheme: () => void;
  onSelectTheme: (themeId: ThemeId) => void;
  onToggleMusic: () => boolean;
  onTriggerFirework: () => void;
  onToggleBlizzard: () => boolean;
  onUploadPhotos: (files: FileList) => void;
  onSendWish: (text: string) => void;
  onTriggerMeteor: () => void;
}

const MODE_LABELS: Record<TreeMode, string> = {
  TREE: '聚合圣诞树',
  SCATTER: '星云散开态',
  FOCUS: '记忆聚焦态',
};

const MODE_CSS: Record<TreeMode, string> = {
  TREE: '',
  SCATTER: 'scatter',
  FOCUS: 'focus',
};

export class HudController {
  private readonly root: HTMLElement;
  private readonly actions: HudActions;

  public readonly videoEl: HTMLVideoElement;
  public readonly overlayCanvas: HTMLCanvasElement;

  private modeBadge!: HTMLElement;
  private statusDot!: HTMLElement;
  private statusText!: HTMLElement;
  private cameraBtn!: HTMLButtonElement;
  private musicBtn!: HTMLButtonElement;
  private blizzardBtn!: HTMLButtonElement;
  private meteorBtn!: HTMLButtonElement;
  private cameraPanel!: HTMLElement;
  private cameraPlaceholder!: HTMLElement;
  private gestureReadout!: HTMLElement;
  private toastEl!: HTMLElement;
  private focusCaptionEl!: HTMLElement;
  private focusTitleEl!: HTMLElement;
  private focusHintEl!: HTMLElement;
  private wishInput!: HTMLInputElement;
  private fileInput!: HTMLInputElement;

  private gestureChips = new Map<string, HTMLButtonElement>();
  private themeBtns = new Map<ThemeId, HTMLButtonElement>();
  private toastTimer: number | null = null;
  private cameraRunning = false;

  constructor(root: HTMLElement, actions: HudActions) {
    this.root = root;
    this.actions = actions;
    this.render();
    this.videoEl = this.root.querySelector('#hand-video') as HTMLVideoElement;
    this.overlayCanvas = this.root.querySelector('#hand-overlay') as HTMLCanvasElement;
    this.bindEvents();
  }

  public setMode(mode: TreeMode): void {
    this.modeBadge.textContent = MODE_LABELS[mode];
    this.modeBadge.className = 'mode-badge ' + MODE_CSS[mode];
    this.highlightModeChip(mode);
  }

  public setTheme(themeId: ThemeId): void {
    this.themeBtns.forEach((btn, id) => btn.classList.toggle('active', id === themeId));
  }

  public setCameraStatus(status: CameraStatus, message?: string): void {
    this.statusDot.className = 'status-dot';
    this.cameraRunning = status === 'ready' || status === 'initializing';

    if (status === 'ready') {
      this.statusDot.classList.add('active');
      this.cameraPlaceholder.style.display = 'none';
      this.cameraBtn.classList.add('active');
      this.cameraBtn.innerHTML = '📷 关闭摄像头';
    } else if (status === 'initializing') {
      this.statusDot.classList.add('loading');
      this.cameraPlaceholder.style.display = 'flex';
      this.cameraPlaceholder.textContent = message ?? '正在初始化手势识别...';
      this.cameraBtn.innerHTML = '⏳ 初始化中...';
    } else {
      this.statusDot.classList.add(status === 'denied' || status === 'error' ? 'error' : '');
      this.cameraPlaceholder.style.display = 'flex';
      this.cameraPlaceholder.textContent = message ?? '点击右上角"开启手势识别"\n即可隔空操控';
      this.cameraBtn.classList.remove('active');
      this.cameraBtn.innerHTML = '📷 开启手势识别';
    }
    if (message) this.statusText.textContent = message;
  }

  public updateGestureReadout(gesture: GestureType, detected: boolean): void {
    if (!this.cameraRunning) {
      this.gestureReadout.textContent = '鼠标/触控模式';
      return;
    }
    this.gestureReadout.textContent = detected ? GESTURE_LABELS[gesture] : '请将手掌置于镜头前';
  }

  public setFocusCaption(title: string, subtitle: string, visible: boolean): void {
    this.focusTitleEl.textContent = title;
    this.focusHintEl.textContent = `${subtitle} · 再捏合可切换下一张`;
    this.focusCaptionEl.classList.toggle('visible', visible);
  }

  public showToast(msg: string): void {
    this.toastEl.textContent = msg;
    this.toastEl.classList.add('visible');
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('visible'), 2600);
  }

  private highlightModeChip(mode: TreeMode): void {
    const map: Record<TreeMode, string> = { TREE: 'fist', SCATTER: 'palm', FOCUS: 'pinch' };
    this.gestureChips.forEach((btn, key) => {
      btn.classList.remove('active', 'active-gold');
      if (key === map[mode]) btn.classList.add('active');
    });
  }

  private render(): void {
    this.root.innerHTML = `
      <header class="hud-header">
        <div class="brand-card hud-interactive">
          <div class="brand-title-row">
            <span class="brand-title">✦ 星愿手势圣诞树</span>
            <span class="mode-badge" id="mode-badge">聚合圣诞树</span>
          </div>
          <div class="brand-subtitle">
            <span class="status-dot" id="status-dot"></span>
            <span id="status-text">拖拽旋转 · 滚轮缩放 · <span class="shortcut-pill">Shift</span>+移动画星尘</span>
          </div>
        </div>

        <div class="action-bar hud-interactive">
          <button class="hud-btn sky" id="btn-camera" type="button">📷 开启手势识别</button>
          <button class="hud-btn" id="btn-upload" type="button">🖼️ 添加照片</button>
          <button class="hud-btn" id="btn-music" type="button">🎵 八音盒</button>
          <button class="hud-btn" id="btn-blizzard" type="button">❄️ 暴雪</button>
          <button class="hud-btn" id="btn-meteor" type="button">🌠 流星雨</button>
          <button class="hud-btn" id="btn-firework" type="button">✨ 烟花</button>
          <input id="photo-file-input" type="file" accept="image/*" multiple hidden />
        </div>
      </header>

      <div class="hud-toast" id="hud-toast"></div>

      <div class="focus-caption" id="focus-caption">
        <div class="focus-caption-title" id="focus-title"></div>
        <div class="focus-caption-hint" id="focus-hint"></div>
      </div>

      <!-- Wish Bar (floats above dock, center) -->
      <div style="position:absolute;left:50%;bottom:72px;transform:translateX(-50%);pointer-events:auto;z-index:12;">
        <div class="wish-bar hud-interactive" id="wish-bar">
          <input class="wish-input" id="wish-input" type="text"
            placeholder="🕯️ 在这里写下你的圣诞愿望…" maxlength="30" autocomplete="off" />
          <button class="wish-send-btn" id="wish-send" type="button">放飞 ✦</button>
        </div>
      </div>

      <aside class="camera-panel hud-interactive" id="camera-panel">
        <div class="camera-header">
          <span>🤚 手势感应视窗</span>
          <button class="camera-toggle-mini" id="btn-collapse-cam" type="button">收起</button>
        </div>
        <div class="camera-viewport">
          <video id="hand-video" class="camera-video" playsinline muted></video>
          <canvas id="hand-overlay" class="camera-overlay"></canvas>
          <div class="camera-placeholder" id="camera-placeholder">
            点击右上角<br/>"开启手势识别"<br/>隔空操控圣诞树
          </div>
        </div>
        <div class="camera-footer">
          <span>识别</span>
          <span class="detected-gesture-pill" id="gesture-readout">鼠标/触控模式</span>
        </div>
      </aside>

      <!-- Gesture Dock -->
      <nav class="gesture-dock hud-interactive" aria-label="手势指令">
        <button class="gesture-chip active" data-key="fist" type="button">
          <span class="gesture-emoji">✊</span>
          <span class="gesture-text"><span class="gesture-name">握拳</span><span class="gesture-desc">聚合圣诞树</span></span>
        </button>
        <button class="gesture-chip" data-key="palm" type="button">
          <span class="gesture-emoji">🖐️</span>
          <span class="gesture-text"><span class="gesture-name">张手</span><span class="gesture-desc">星云散开</span></span>
        </button>
        <button class="gesture-chip" data-key="pinch" type="button">
          <span class="gesture-emoji">👌</span>
          <span class="gesture-text"><span class="gesture-name">捏合</span><span class="gesture-desc">聚焦照片</span></span>
        </button>
        <button class="gesture-chip" data-key="point" type="button">
          <span class="gesture-emoji">👆</span>
          <span class="gesture-text"><span class="gesture-name">指点</span><span class="gesture-desc">星尘光轨</span></span>
        </button>
        <button class="gesture-chip" data-key="victory" type="button">
          <span class="gesture-emoji">✌️</span>
          <span class="gesture-text"><span class="gesture-name">比耶</span><span class="gesture-desc">换色与烟花</span></span>
        </button>
        <button class="gesture-chip" data-key="thumbsup" type="button">
          <span class="gesture-emoji">👍</span>
          <span class="gesture-text"><span class="gesture-name">点赞</span><span class="gesture-desc">流星许愿雨</span></span>
        </button>
        <button class="gesture-chip" data-key="love" type="button">
          <span class="gesture-emoji">🤟</span>
          <span class="gesture-text"><span class="gesture-name">爱你</span><span class="gesture-desc">开关音乐</span></span>
        </button>
      </nav>

      <!-- Theme Swatches -->
      <div class="side-panel hud-interactive">
        <div class="theme-pills" id="theme-pills">
          ${THEME_ORDER.map(
            (id) => `
            <button class="theme-dot-btn ${id === 'classic' ? 'active' : ''}"
              data-theme="${id}" title="${THEMES[id].name}"
              style="background:${THEMES[id].swatch};" type="button"></button>
          `
          ).join('')}
        </div>
      </div>
    `;

    this.modeBadge       = this.root.querySelector('#mode-badge')!;
    this.statusDot       = this.root.querySelector('#status-dot')!;
    this.statusText      = this.root.querySelector('#status-text')!;
    this.cameraBtn       = this.root.querySelector('#btn-camera') as HTMLButtonElement;
    this.musicBtn        = this.root.querySelector('#btn-music') as HTMLButtonElement;
    this.blizzardBtn     = this.root.querySelector('#btn-blizzard') as HTMLButtonElement;
    this.meteorBtn       = this.root.querySelector('#btn-meteor') as HTMLButtonElement;
    this.cameraPanel     = this.root.querySelector('#camera-panel')!;
    this.cameraPlaceholder = this.root.querySelector('#camera-placeholder')!;
    this.gestureReadout  = this.root.querySelector('#gesture-readout')!;
    this.toastEl         = this.root.querySelector('#hud-toast')!;
    this.focusCaptionEl  = this.root.querySelector('#focus-caption')!;
    this.focusTitleEl    = this.root.querySelector('#focus-title')!;
    this.focusHintEl     = this.root.querySelector('#focus-hint')!;
    this.wishInput       = this.root.querySelector('#wish-input') as HTMLInputElement;
    this.fileInput       = this.root.querySelector('#photo-file-input') as HTMLInputElement;

    this.root.querySelectorAll<HTMLButtonElement>('.gesture-chip').forEach((btn) => {
      this.gestureChips.set(btn.dataset.key!, btn);
    });
    this.root.querySelectorAll<HTMLButtonElement>('.theme-dot-btn').forEach((btn) => {
      this.themeBtns.set(btn.dataset.theme as ThemeId, btn);
    });
  }

  private bindEvents(): void {
    this.cameraBtn.addEventListener('click', () => this.actions.onToggleCamera());

    this.root.querySelector('#btn-upload')?.addEventListener('click', () => this.fileInput.click());
    this.fileInput.addEventListener('change', () => {
      if (this.fileInput.files?.length) {
        this.actions.onUploadPhotos(this.fileInput.files);
        this.fileInput.value = '';
      }
    });

    this.musicBtn.addEventListener('click', () => {
      const playing = this.actions.onToggleMusic();
      this.musicBtn.classList.toggle('active', playing);
      this.musicBtn.innerHTML = playing ? '🎶 音乐中' : '🎵 八音盒';
    });

    this.blizzardBtn.addEventListener('click', () => {
      const on = this.actions.onToggleBlizzard();
      this.blizzardBtn.classList.toggle('active', on);
      this.blizzardBtn.innerHTML = on ? '🌨️ 暴雪中' : '❄️ 暴雪';
      this.showToast(on ? '❄️ 暴风雪来袭！' : '☀️ 雪停了~');
    });

    this.meteorBtn.addEventListener('click', () => this.actions.onTriggerMeteor());
    this.root.querySelector('#btn-firework')?.addEventListener('click', () => {
      this.actions.onTriggerFirework();
    });

    const collapseBtn = this.root.querySelector('#btn-collapse-cam') as HTMLButtonElement;
    collapseBtn.addEventListener('click', () => {
      const c = this.cameraPanel.classList.toggle('collapsed');
      collapseBtn.textContent = c ? '展开' : '收起';
    });

    // Gesture dock chips
    const chipActions: Record<string, () => void> = {
      fist:     () => this.actions.onSelectMode('TREE'),
      palm:     () => this.actions.onSelectMode('SCATTER'),
      pinch:    () => this.actions.onFocusNextPhoto(),
      point:    () => this.showToast('👆 Shift+移动鼠标 或 手势指点画星尘'),
      victory:  () => this.actions.onCycleTheme(),
      thumbsup: () => this.actions.onTriggerMeteor(),
      love:     () => {
        const playing = this.actions.onToggleMusic();
        this.musicBtn.classList.toggle('active', playing);
        this.musicBtn.innerHTML = playing ? '🎶 音乐中' : '🎵 八音盒';
      },
    };
    this.gestureChips.forEach((btn, key) => {
      btn.addEventListener('click', () => chipActions[key]?.());
    });

    this.themeBtns.forEach((btn, themeId) => {
      btn.addEventListener('click', () => this.actions.onSelectTheme(themeId));
    });

    // Wish sending
    const sendWish = (): void => {
      const text = this.wishInput.value.trim();
      if (!text) return;
      this.actions.onSendWish(text);
      this.wishInput.value = '';
      this.showToast(`🕯️ 愿望"${text.slice(0, 10)}…"已飞向星空 ✦`);
    };
    this.root.querySelector('#wish-send')?.addEventListener('click', sendWish);
    this.wishInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') sendWish();
      e.stopPropagation();
    });
  }
}
