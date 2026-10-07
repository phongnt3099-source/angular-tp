import { Component, ElementRef, Injector, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { AppComponentBase } from '@shared/common/app-component-base';
import { AttendanceServiceProxy,RegisterFaceInputDto } from '@shared/service-proxies/service-proxies';
import { Human, Config } from '@vladmandic/human';

export const HUMAN_CONFIG: Partial<Config> = {
    modelBasePath: '/assets/human-models/',
    backend: 'webgl',
    async: true,
    warmup: 'face',
    face: {
        enabled: true,
        detector: { return: true, rotation: true, maxDetected: 1, minConfidence: 0.5 },
        mesh: { enabled: false },        // Tắt lưới 468 điểm để nhẹ máy (chỉ cần detector & box)
        iris: { enabled: false },        // Tắt quét tròng mắt
        antispoof: { enabled: false },   // BE đã có MiniFASNetV2 gánh
        liveness: { enabled: false },    // BE đã có MiniFASNetV2 gánh
        emotion: { enabled: false },
        description: { enabled: false }  // QUAN TRỌNG: Tắt để không tính vector rác trên FE
    },
    body: { enabled: false },
    hand: { enabled: false },
    gesture: { enabled: false },
    object: { enabled: false }
};

@Component({
    selector: 'app-register-face',
    templateUrl: './register-face.component.html',
    styleUrls: ['./register-face.component.scss']
})
export class RegisterFaceComponent extends AppComponentBase implements OnInit, OnDestroy {
    @ViewChild('videoPlayer', { static: false }) videoPlayer!: ElementRef<HTMLVideoElement>;
    @ViewChild('canvasElement', { static: false }) canvasElement!: ElementRef<HTMLCanvasElement>;

    // 1. Định danh & Tham số URL
    c?: string;
    userId?: number;
    token?: string;
    expireDate?: string;
    tenantId?: number;
    isLinkExpired: boolean = false;
    cameraError: string | null = null;

    // 2. Trạng thái AI Engine & Camera
    human: Human | null = null;
    isModelLoading: boolean = true;
    isCameraActive: boolean = false;
    isScanningBiometrics: boolean = false;
    isSubmitting: boolean = false;

    // 3. Tiến trình quét & Dữ liệu đầu ra
    scanProgress: number = 0;
    scanStepText: string = 'Đang khởi động hệ thống nhận diện...';
    capturedImage: string | null = null;
    extractedEmbedding: number[] = [];
    livenessScore: number = 0;
    videoTransformStyle: string = 'scaleX(-1) scale(1.25)';

    private mediaStream: MediaStream | null = null;
    private animationFrameId: number | null = null;
    private smoothedDeltaX: number = 0;
    private smoothedDeltaY: number = 0;

    constructor(
        injector: Injector,
        public _route: ActivatedRoute,
        public _router: Router,
        public _attendanceServiceProxy: AttendanceServiceProxy,
    ) {
        super(injector);
        console.log(this)
    }

    // --- CÁC PHƯƠNG THỨC PUBLIC & LIFECYCLE HOOKS ---

    ngOnInit(): void {
        this.extractAndValidateQueryParams();
    }

    async initHuman(): Promise<void> {
        try {
            this.scanStepText = 'Đang nạp mô hình nhận diện khuôn mặt...';
            this.human = new Human(HUMAN_CONFIG);
            await this.human.load();
            await this.human.warmup();
            this.isModelLoading = false;
            this.scanStepText = 'Sẵn sàng. Vui lòng căn khuôn mặt vào giữa khung tròn.';
            await this.startCamera();
        } catch (err) {
            this.isModelLoading = false;
            this.cameraError = 'Không thể nạp mô hình AI sinh trắc học. Vui lòng tải lại trang.';
        }
    }

    async startCamera(): Promise<void> {
        this.cameraError = null;
        try {
            this.mediaStream = await navigator.mediaDevices.getUserMedia({
                video: {
                    width: { ideal: 720 },
                    height: { ideal: 720 },
                    facingMode: 'user'
                },
                audio: false
            });
            this.isCameraActive = true;

            setTimeout(() => {
                if (this.videoPlayer && this.videoPlayer.nativeElement) {
                    this.videoPlayer.nativeElement.srcObject = this.mediaStream;
                    this.videoPlayer.nativeElement.play();
                    this.startBiometricLoop();
                }
            }, 300);
        } catch (err: any) {
            this.isCameraActive = false;
            this.cameraError = 'Không thể truy cập máy ảnh. Vui lòng kiểm tra quyền camera trên trình duyệt.';
        }
    }

   triggerAutoCapture(): void {
    if (this.animationFrameId) {
        cancelAnimationFrame(this.animationFrameId);
        this.animationFrameId = null;
    }

    if (navigator.vibrate) {
        navigator.vibrate([40, 60]);
    }

    const video = this.videoPlayer?.nativeElement;
    const canvas = this.canvasElement?.nativeElement;
    if (!video || !canvas) return;

    // Giữ khung vuông chuẩn 640x640 cho ảnh đăng ký hồ sơ
    const targetSize = 640;
    canvas.width = targetSize;
    canvas.height = targetSize;

    const ctx = canvas.getContext('2d');
    if (ctx) {
        ctx.save();
        // Lật ảnh gương
        ctx.translate(targetSize, 0);
        ctx.scale(-1, 1);
        
        // Vẽ crop tâm từ video vào canvas vuông 640x640
        const minDim = Math.min(video.videoWidth, video.videoHeight);
        const sx = (video.videoWidth - minDim) / 2;
        const sy = (video.videoHeight - minDim) / 2;
        ctx.drawImage(video, sx, sy, minDim, minDim, 0, 0, targetSize, targetSize);
        ctx.restore();

        // Nén 0.92 chất lượng sắc nét nhưng dung lượng chỉ ~100KB
        this.capturedImage = canvas.toDataURL('image/jpeg', 0.92);
    }

    video.pause();
    setTimeout(() => this.stopCamera(), 200);
}

    retakePhoto(): void {
        this.capturedImage = null;
        this.scanProgress = 0;
        this.extractedEmbedding = [];
        this.smoothedDeltaX = 0;
        this.smoothedDeltaY = 0;
        this.startCamera();
    }

    submitFaceRegistration(): void {
        if (!this.capturedImage) {
            this.notify.warn('Chưa có dữ liệu hình ảnh khuôn mặt.');
            return;
        }

        this.isSubmitting = true;

        const payload = new RegisterFaceInputDto();
        payload.c = this.c;
        payload.userId = this.userId;
        payload.token = this.token;
        payload.imageBase64 = this.capturedImage;

        this._attendanceServiceProxy.registerEmployeeFace(payload)
        .pipe(finalize(() => (this.isSubmitting = false)))
        .subscribe({
            next: (res: any) => {
                if (res && res.result && res.result !== '1') {
                    const errorMsg = res.message || res.errorMessage|| 'Đăng ký khuôn mặt thất bại.';
                    this.message.error(errorMsg, 'Lỗi đăng ký');
                    this.cameraError = errorMsg;
                    return;
                }
                if(res.error.message){
                    this.message.error(res.error.message, 'Lỗi đăng ký');
                    this.cameraError = res.error.message;
                    return;
                }

                this.message.success('Đăng ký Face ID thành công!', 'Thành Công')
                    .then(() => {
                        this._router.navigate(['/account/login']);
                    });
            },
            error: (err: any) => {
                const backendError = err?.error?.error?.message || err?.message || 'Hệ thống gặp sự cố khi lưu khuôn mặt.';
                this.message.error(backendError, 'Thao tác thất bại');
                this.cameraError = backendError;
            }
        });
    }

    stopCamera(): void {
        if (this.animationFrameId) {
            cancelAnimationFrame(this.animationFrameId);
            this.animationFrameId = null;
        }
        if (this.mediaStream) {
            this.mediaStream.getTracks().forEach(t => t.stop());
            this.mediaStream = null;
        }
        this.isCameraActive = false;
    }

    ngOnDestroy(): void {
        this.stopCamera();
        if (this.human) {
            if ((this.human as any).tf?.disposeVariables) {
                (this.human as any).tf.disposeVariables();
            }
            this.human = null;
        }
    }

    // ==========================================
    // TOÀN BỘ PRIVATE FIELD & METHOD Ở CUỐI CÙNG
    // ==========================================

    private extractAndValidateQueryParams(): void {
        this._route.queryParams.subscribe((params) => {
            this.c = params['c'];
            const rawUserId = params['userId'] || params['UserId'];
            this.userId = rawUserId ? Number(rawUserId) : undefined;
            this.token = params['token'] || params['Token'] || params['t'];

            // Nếu thiếu cả 'c' lẫn 'userId + token' -> Chặn ngay
            if (!this.c && (!this.userId || !this.token)) {
                this.isLinkExpired = true;
                this.cameraError = 'Liên kết không hợp lệ hoặc thiếu thông tin định danh.';
                this.isModelLoading = false;
                return;
            }

            // Gọi Backend giải mã và kiểm tra hạn sử dụng / tồn tại User
            this.scanStepText = 'Đang xác thực bảo mật liên kết...';
            this._attendanceServiceProxy.validateFaceRegistrationLink(this.c, this.userId, this.token)
                .subscribe({
                    next: async (res) => {
                        if (!res.isValid) {
                            this.isLinkExpired = true;
                            this.cameraError = res.message || 'Liên kết không hợp lệ hoặc đã hết hạn sử dụng.';
                            this.isModelLoading = false;
                            return;
                        }

                        // Hợp lệ: cập nhật lại thông tin đã giải mã từ server
                        if (res.userId) {
                            this.userId = res.userId;
                        }

                        this.isLinkExpired = false;
                        this.cameraError = null;

                        // Chỉ khi hợp lệ mới tốn tài nguyên tải AI & bật Camera
                        await this.initHuman();
                    },
                    error: (err: any) => {
                        this.isLinkExpired = true;
                        this.cameraError = 'Không thể kết nối máy chủ để xác thực liên kết.';
                        this.isModelLoading = false;
                    }
                });
        });
    }

    

    private async startBiometricLoop(): Promise<void> {
        if (!this.human || !this.videoPlayer || !this.isCameraActive || this.capturedImage) return;

        const video = this.videoPlayer.nativeElement;
        if (video.readyState >= 2) {
            const result = await this.human.detect(video);

            if (result.face && result.face.length > 0) {
                const face = result.face[0];
                this.analyzeFaceFrame(face);
            } else {
                this.setScanFeedback('Không tìm thấy khuôn mặt trong khung hình', false);
            }
        }

        this.animationFrameId = requestAnimationFrame(() => this.startBiometricLoop());
    }

    private analyzeFaceFrame(face: any): void {
        const video = this.videoPlayer?.nativeElement;
        if (!video) return;

        const vw = video.videoWidth;
        const vh = video.videoHeight;
        const box = face.box; // [x, y, width, height]

        if (!box || box.length < 4) return;

        // 1. TÍNH TÂM MẶT & ĐỘ LỆCH SO VỚI TÂM KHUNG HÌNH (Normalized [-1, 1])
        const faceCenterX = box[0] + box[2] / 2;
        const faceCenterY = box[1] + box[3] / 2;

        const offsetX = (faceCenterX - vw / 2) / (vw / 2); // Trục X chuẩn hóa
        const offsetY = (faceCenterY - vh / 2) / (vh / 2); // Trục Y chuẩn hóa

        // 2. TÍNH NĂNG AUTO-CENTER: CAMERA TỰ ĐỘNG LIA/FOCUS THEO KHUÔN MẶT
        const maxShiftPx = 35; // Giới hạn trượt pixel tối đa để không hở viền
        // Do video lật scaleX(-1), đảo chiều offsetX để lia cùng hướng cử động
        const shiftX = Math.round(offsetX * maxShiftPx);
        const shiftY = -Math.round(offsetY * maxShiftPx);
        this.videoTransformStyle = `scaleX(-1) scale(1.25) translate3d(${shiftX}px, ${shiftY}px, 0)`;

        // 3. KIỂM TRA CỰ LY (Tỷ lệ chiều cao khuôn mặt so với video)
        const faceRatio = box[3] / vh;
        if (faceRatio < 0.22) {
            this.setScanFeedback('Lại gần camera hơn chút nữa 🔍', false);
            return;
        }
        if (faceRatio > 0.85) {
            this.setScanFeedback('Lùi xa camera một chút 🔄', false);
            return;
        }

        // 4. KIỂM TRA GÓC XOAY KHUÔN MẶT (Yaw & Pitch)
        const rotation = face.rotation;
        const yaw = rotation ? Math.abs(rotation.angle?.yaw || 0) : 0;
        const pitch = rotation ? Math.abs(rotation.angle?.pitch || 0) : 0;
        if (yaw > 0.35 || pitch > 0.35) {
            this.setScanFeedback('Nhìn thẳng trực diện vào camera', false);
            return;
        }

        // 5. VỊ TRÍ ĐẠT CHUẨN -> TĂNG TIẾN TRÌNH & TRÍCH XUẤT VECTOR
        this.setScanFeedback('Giữ nguyên tư thế...', true);
        this.scanProgress = Math.min(100, this.scanProgress + 3);

        // Trích xuất vector đặc trưng khuôn mặt (MobileFaceNet/FaceRes từ description)
        if (face.embedding && face.embedding.length > 0) {
            this.extractedEmbedding = Array.from(face.embedding);
        }

        // Lấy điểm Liveness (người thật)
        this.livenessScore = face.live || (face.score ? face.score : 0.98);

        // 6. HOÀN THÀNH 100% -> TỰ ĐỘNG CHỤP VÀ DỪNG CAMERA
        if (this.scanProgress >= 100) {
            this.scanStepText = 'Quét hoàn tất!';
            this.triggerAutoCapture();
        }
    }

    private setScanFeedback(text: string, isValid: boolean): void {
        this.scanStepText = text;
        this.isScanningBiometrics = isValid;

        if (!isValid) {
            this.scanProgress = Math.max(0, this.scanProgress - 0.8);
        }
    }
}