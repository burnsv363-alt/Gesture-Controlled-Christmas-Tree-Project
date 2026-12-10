import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import type { CameraStatus, GestureType, HandLandmark, HandTrackingFrame } from '../types';

const HAND_CONNECTIONS: ReadonlyArray<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

export const GESTURE_LABELS: Record<GestureType, string> = {
  NONE: '待识别',
  FIST: '握拳 · 聚合圣诞树',
  OPEN_PALM: '张手 · 星云散开',
  PINCH: '捏合 · 聚焦照片',
  VICTORY: '比耶 · 切换主题',
  POINTING: '指点 · 星尘魔法光轨',
  THUMBS_UP: '点赞 · 流星许愿雨',
  LOVE: '摇滚/比心 · 开关八音盒',
};

export interface GestureCallbacks {
  onFrame: (frame: HandTrackingFrame) => void;
  onStableGesture: (gesture: GestureType) => void;
  onStatusChange: (status: CameraStatus, message?: string) => void;
}

export class HandGestureController {
  private readonly video: HTMLVideoElement;
  private readonly overlayCanvas: HTMLCanvasElement;
  private readonly overlayCtx: CanvasRenderingContext2D;
  private readonly callbacks: GestureCallbacks;

  private landmarker: HandLandmarker | null = null;
  private stream: MediaStream | null = null;
  private rafId: number | null = null;
  private running = false;
  private lastVideoTime = -1;

  // Smoothing & hysteresis
  private smoothPalmX = 0.5;
  private smoothPalmY = 0.5;
  private smoothIndexX = 0.5;
  private smoothIndexY = 0.5;
  private smoothHandSize = 0.22;
  private candidateGesture: GestureType = 'NONE';
  private candidateCount = 0;
  private activeStableGesture: GestureType = 'NONE';
  private lastCooldownTrigger = new Map<GestureType, number>();

  constructor(
    video: HTMLVideoElement,
    overlayCanvas: HTMLCanvasElement,
    callbacks: GestureCallbacks
  ) {
    this.video = video;
    this.overlayCanvas = overlayCanvas;
    this.overlayCtx = overlayCanvas.getContext('2d')!;
    this.callbacks = callbacks;
  }

  public async start(): Promise<void> {
    if (this.running) return;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.callbacks.onStatusChange('unavailable', '当前浏览器不支持摄像头访问，已启用鼠标/触控交互');
      return;
    }

    this.callbacks.onStatusChange('initializing', '正在唤醒摄像头与手势模型...');

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user',
        },
        audio: false,
      });

      this.video.srcObject = this.stream;
      await this.video.play();

      this.overlayCanvas.width = this.video.videoWidth || 640;
      this.overlayCanvas.height = this.video.videoHeight || 480;

      if (!this.landmarker) {
        this.landmarker = await this.createLandmarker();
      }

      this.running = true;
      this.callbacks.onStatusChange('ready', '手势追踪已就绪');
      this.detectLoop();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('notallowed')) {
        this.callbacks.onStatusChange('denied', '未授予摄像头权限，可使用鼠标/触控或底部按钮交互');
      } else {
        this.callbacks.onStatusChange('error', '未检测到可用摄像头，已切换至鼠标/触控交互');
      }
      this.stopStreamOnly();
    }
  }

  public stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.stopStreamOnly();
    this.overlayCtx.clearRect(0, 0, this.overlayCanvas.width, this.overlayCanvas.height);
    this.callbacks.onStatusChange('idle', '摄像头已关闭');
  }

  public dispose(): void {
    this.stop();
    this.landmarker?.close();
    this.landmarker = null;
  }

  private stopStreamOnly(): void {
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.video.srcObject = null;
  }

  private async createLandmarker(): Promise<HandLandmarker> {
    const wasmRoot = new URL('mediapipe/wasm', document.baseURI).href.replace(/\/$/, '');
    const vision = await FilesetResolver.forVisionTasks(wasmRoot);
    const localModelPath = new URL('mediapipe/hand_landmarker.task', document.baseURI).href;
    const cdnModelPath =
      'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

    let modelAssetPath = cdnModelPath;
    try {
      const head = await fetch(localModelPath, { method: 'HEAD' });
      const contentType = head.headers.get('content-type') || '';
      if (head.ok && !contentType.includes('text/html')) {
        modelAssetPath = localModelPath;
      }
    } catch {
      modelAssetPath = cdnModelPath;
    }

    return HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath,
        delegate: 'GPU',
      },
      runningMode: 'VIDEO',
      numHands: 1,
      minHandDetectionConfidence: 0.55,
      minHandPresenceConfidence: 0.55,
      minTrackingConfidence: 0.55,
    });
  }

  private detectLoop = (): void => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.detectLoop);

    if (!this.landmarker || this.video.readyState < 2) return;
    if (this.video.currentTime === this.lastVideoTime) return;
    this.lastVideoTime = this.video.currentTime;

    const result = this.landmarker.detectForVideo(this.video, performance.now());
    this.overlayCtx.clearRect(0, 0, this.overlayCanvas.width, this.overlayCanvas.height);

    if (!result.landmarks || result.landmarks.length === 0) {
      this.candidateGesture = 'NONE';
      this.candidateCount = 0;
      this.callbacks.onFrame({
        detected: false,
        gesture: 'NONE',
        confidence: 0,
        palmX: this.smoothPalmX,
        palmY: this.smoothPalmY,
        indexX: this.smoothIndexX,
        indexY: this.smoothIndexY,
        handSize: this.smoothHandSize,
        landmarks: [],
      });
      return;
    }

    const landmarks = result.landmarks[0] as HandLandmark[];
    const wrist = landmarks[0];
    const middleMcp = landmarks[9];
    const indexTip = landmarks[8];

    const rawPalmX = 1 - (wrist.x + middleMcp.x) * 0.5;
    const rawPalmY = (wrist.y + middleMcp.y) * 0.5;
    const rawIndexX = 1 - indexTip.x;
    const rawIndexY = indexTip.y;
    const rawHandSize = Math.hypot(middleMcp.x - wrist.x, middleMcp.y - wrist.y);

    this.smoothPalmX += (rawPalmX - this.smoothPalmX) * 0.25;
    this.smoothPalmY += (rawPalmY - this.smoothPalmY) * 0.25;
    this.smoothIndexX += (rawIndexX - this.smoothIndexX) * 0.45;
    this.smoothIndexY += (rawIndexY - this.smoothIndexY) * 0.45;
    this.smoothHandSize += (rawHandSize - this.smoothHandSize) * 0.2;

    const { gesture, confidence } = this.classifyGesture(landmarks, rawHandSize);
    this.drawHandOverlay(landmarks, gesture);

    if (gesture === this.candidateGesture) {
      this.candidateCount++;
    } else {
      this.candidateGesture = gesture;
      this.candidateCount = 1;
    }

    if (this.candidateCount >= 4 && gesture !== 'NONE') {
      const isTriggerAction = gesture === 'VICTORY' || gesture === 'THUMBS_UP' || gesture === 'LOVE';
      if (isTriggerAction) {
        const now = performance.now();
        const prev = this.lastCooldownTrigger.get(gesture) ?? 0;
        if (now - prev > 1400) {
          this.lastCooldownTrigger.set(gesture, now);
          this.activeStableGesture = gesture;
          this.callbacks.onStableGesture(gesture);
        }
      } else if (gesture !== this.activeStableGesture) {
        this.activeStableGesture = gesture;
        this.callbacks.onStableGesture(gesture);
      }
    }

    this.callbacks.onFrame({
      detected: true,
      gesture,
      confidence,
      palmX: this.smoothPalmX,
      palmY: this.smoothPalmY,
      indexX: this.smoothIndexX,
      indexY: this.smoothIndexY,
      handSize: this.smoothHandSize,
      landmarks,
    });
  };

  private classifyGesture(
    lm: HandLandmark[],
    palmScale: number
  ): { gesture: GestureType; confidence: number } {
    if (palmScale < 0.02) {
      return { gesture: 'NONE', confidence: 0 };
    }

    const wrist = lm[0];
    const dist = (a: HandLandmark, b: HandLandmark): number =>
      Math.hypot(a.x - b.x, a.y - b.y);

    const isExtended = (tipIdx: number, pipIdx: number): boolean =>
      dist(lm[tipIdx], wrist) > dist(lm[pipIdx], wrist) * 1.14;

    const indexOpen = isExtended(8, 6);
    const middleOpen = isExtended(12, 10);
    const ringOpen = isExtended(16, 14);
    const pinkyOpen = isExtended(20, 18);
    const thumbOpen = dist(lm[4], lm[17]) > palmScale * 1.15;
    const pinchDist = dist(lm[4], lm[8]) / palmScale;

    // 1. Pinch: thumb & index touching while other fingers open
    if (pinchDist < 0.42 && (middleOpen || ringOpen || pinkyOpen)) {
      return { gesture: 'PINCH', confidence: Math.min(1, 0.95 - pinchDist) };
    }

    // 2. ILY / Love gesture: thumb + index + pinky extended
    if (thumbOpen && indexOpen && !middleOpen && !ringOpen && pinkyOpen) {
      return { gesture: 'LOVE', confidence: 0.9 };
    }

    // 3. Victory: index & middle extended
    if (indexOpen && middleOpen && !ringOpen && !pinkyOpen) {
      return { gesture: 'VICTORY', confidence: 0.92 };
    }

    // 4. Pointing: only index extended
    if (indexOpen && !middleOpen && !ringOpen && !pinkyOpen) {
      return { gesture: 'POINTING', confidence: 0.9 };
    }

    const openCount = [indexOpen, middleOpen, ringOpen, pinkyOpen].filter(Boolean).length;

    // 5. Open Palm
    if (openCount === 4) {
      return { gesture: 'OPEN_PALM', confidence: thumbOpen ? 0.95 : 0.85 };
    }

    // 6. Thumbs Up vs Fist
    if (openCount === 0) {
      const thumbRaised = lm[4].y < wrist.y - palmScale * 0.65 && dist(lm[4], lm[9]) > palmScale * 0.82;
      if (thumbRaised) {
        return { gesture: 'THUMBS_UP', confidence: 0.88 };
      }
      return { gesture: 'FIST', confidence: 0.94 };
    }

    return { gesture: 'NONE', confidence: 0.4 };
  }

  private drawHandOverlay(lm: HandLandmark[], gesture: GestureType): void {
    const w = this.overlayCanvas.width;
    const h = this.overlayCanvas.height;
    const ctx = this.overlayCtx;

    ctx.lineWidth = 2.2;
    ctx.strokeStyle =
      gesture === 'PINCH' || gesture === 'POINTING' ? '#7cf0ff' : 'rgba(245, 208, 118, 0.88)';

    for (const [a, b] of HAND_CONNECTIONS) {
      ctx.beginPath();
      ctx.moveTo(lm[a].x * w, lm[a].y * h);
      ctx.lineTo(lm[b].x * w, lm[b].y * h);
      ctx.stroke();
    }

    for (let i = 0; i < lm.length; i++) {
      const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
      ctx.fillStyle = isTip ? '#fff6d1' : '#f5c85c';
      ctx.beginPath();
      ctx.arc(lm[i].x * w, lm[i].y * h, isTip ? 4.2 : 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    if (gesture === 'PINCH') {
      const mx = ((lm[4].x + lm[8].x) * 0.5) * w;
      const my = ((lm[4].y + lm[8].y) * 0.5) * h;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(mx, my, 12, 0, Math.PI * 2);
      ctx.stroke();
    } else if (gesture === 'POINTING') {
      ctx.strokeStyle = '#7cf0ff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(lm[8].x * w, lm[8].y * h, 10, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}
