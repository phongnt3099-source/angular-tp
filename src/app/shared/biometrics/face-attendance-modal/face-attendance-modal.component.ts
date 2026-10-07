import { Component, ViewChild, ElementRef, OnDestroy } from '@angular/core';
import { ModalDirective } from 'ngx-bootstrap/modal';
import { AttendanceServiceProxy, AttendanceInputDto, AttendanceResultDto } from '@shared/service-proxies/service-proxies';
import { NotifyService } from 'abp-ng2-module';
import { Human } from '@vladmandic/human';
import { OPTIMIZED_HUMAN_CONFIG } from '../human-config.constant';

@Component({
    selector: 'face-attendance-modal',
    templateUrl: './face-attendance-modal.component.html',
    styleUrls: ['./face-attendance-modal.component.scss']
})
export class FaceAttendanceModalComponent implements OnDestroy {
    @ViewChild('attendanceModal', { static: true }) modal: ModalDirective;
    @ViewChild('videoElement') videoElement: ElementRef<HTMLVideoElement>;
    @ViewChild('canvasElement') canvasElement: ElementRef<HTMLCanvasElement>;

    mediaStream: MediaStream | null = null;
    human: Human | null = null;

    checkType: string = 'IN';
    fullName: string = '';
    isModelLoading: boolean = true;
    isProcessing: boolean = false;
    cameraReady: boolean = false;
    cameraError: string | null = null;
    confidenceScore: number | null = null;
    currentTime: Date = new Date();
    scanStepText: string = 'Đang khởi động AI camera...';
    isFaceValid: boolean = false;

    private clockTimer: any;
    private animationFrameId: number | null = null;
    private stableFramesCount: number = 0;
    private readonly REQUIRED_STABLE_FRAMES = 12; // ~0.4s - 0.6s giữ yên mặt
    

    constructor(
        private _attendanceService: AttendanceServiceProxy,
        private _notifyService: NotifyService
    ) {
        this.clockTimer = setInterval(() => {
            this.currentTime = new Date();
        }, 1000);
    }

    async show(data: { checkType: string; fullName: string }): Promise<void> {
        this.checkType = data.checkType || 'IN';
        this.fullName = data.fullName || 'Quý Bác sĩ/Nhân viên';
        this.cameraError = null;
        this.confidenceScore = null;
        this.stableFramesCount = 0;
        this.isFaceValid = false;
        this.modal.show();

        await this.initHumanAndCamera();
    }

    captureAndVerify(): void {
        if (this.isProcessing || !this.cameraReady) return;

        const video = this.videoElement?.nativeElement;
        const canvas = this.canvasElement?.nativeElement;
        if (!video || !canvas) return;

        // Chuẩn hóa kích thước gửi đi: Max 640px (giảm 80% dung lượng base64)
        const targetW = 640;
        const targetH = Math.round((video.videoHeight / video.videoWidth) * targetW) || 480;
        
        canvas.width = targetW;
        canvas.height = targetH;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        // Vẽ chuẩn (giữ chiều thực, lật lại camera selfie)
        ctx.save();
        ctx.translate(canvas.width, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(video, 0, 0, targetW, targetH);
        ctx.restore();

        // Nén JPEG 0.85 chất lượng cao nhưng nhẹ (~80KB - 120KB)
        const base64Data = canvas.toDataURL('image/jpeg', 0.85).split(',')[1];

        this.isProcessing = true;
        this.scanStepText = 'Đang nhận diện sinh trắc học...';

        const input = new AttendanceInputDto();
        input.base64Image = base64Data;
        input.checkType = this.checkType;

        this._attendanceService.processFaceAttendance(input).subscribe({
            next: (res: AttendanceResultDto) => {
                this.isProcessing = false;
                if (res.result === '1') {
                    this.confidenceScore = res.confidenceScore;
                    this._notifyService.success(res.message || 'Xác thực thành công!');
                    sessionStorage.setItem('ATTENDANCE_CHECKED_TODAY', 'true');
                    setTimeout(() => this.close(), 1200);
                } else {
                    this._notifyService.warn(res.message || 'Khuôn mặt không trùng khớp.');
                    this.stableFramesCount = 0; // Reset để thử lại
                }
            },
            error: () => {
                this.isProcessing = false;
                this.stableFramesCount = 0;
            }
        });
    }

    close(): void {
        this.stopCamera();
        this.modal.hide();
    }

    ngOnDestroy(): void {
        this.stopCamera();
        if (this.clockTimer) clearInterval(this.clockTimer);
        if (this.human) {
            if ((this.human as any).tf?.disposeVariables) {
                (this.human as any).tf.disposeVariables();
            }
            this.human = null;
        }
    }

    private async initHumanAndCamera(): Promise<void> {
        try {
            this.isModelLoading = true;
            this.scanStepText = 'Đang kết nối camera...';
            
            if (!this.human) {
                this.human = new Human(OPTIMIZED_HUMAN_CONFIG);
                await this.human.load();
                await this.human.warmup();
            }
            
            this.isModelLoading = false;
            await this.initCamera();
        } catch {
            this.isModelLoading = false;
            this.cameraError = 'Không thể nạp AI camera. Vui lòng thử lại!';
            this._notifyService.error(this.cameraError);
        }
    }

    private async initCamera(): Promise<void> {
        this.cameraReady = false;
        try {
            this.mediaStream = await navigator.mediaDevices.getUserMedia({
                video: {
                    width: { ideal: 1280 },
                    height: { ideal: 720 },
                    facingMode: 'user'
                },
                audio: false
            });

            setTimeout(() => {
                if (this.videoElement?.nativeElement) {
                    this.videoElement.nativeElement.srcObject = this.mediaStream;
                    this.videoElement.nativeElement.play();
                    this.cameraReady = true;
                    this.startBiometricLoop();
                }
            }, 300);
        } catch {
            this.cameraError = 'Không thể mở Camera hoặc chưa được cấp quyền.';
            this._notifyService.error(this.cameraError);
        }
    }

    private async startBiometricLoop(): Promise<void> {
        if (!this.human || !this.videoElement || !this.cameraReady || this.isProcessing) return;

        const video = this.videoElement.nativeElement;
        if (video.readyState >= 2) {
            const result = await this.human.detect(video);

            if (result.face && result.face.length > 0) {
                const face = result.face[0];
                const box = face.box;
                const vh = video.videoHeight;
                const faceRatio = box[3] / vh;

                // Kiểm tra góc nghiêng
                const rotation = face.rotation;
                const yaw = rotation ? Math.abs(rotation.angle?.yaw || 0) : 0;
                const pitch = rotation ? Math.abs(rotation.angle?.pitch || 0) : 0;

                if (yaw > 0.35 || pitch > 0.35) {
                    this.scanStepText = 'Vui lòng nhìn thẳng trực diện';
                    this.isFaceValid = false;
                    this.stableFramesCount = 0;
                } else if (faceRatio < 0.25) {
                    this.scanStepText = 'Vui lòng lại gần camera hơn';
                    this.isFaceValid = false;
                    this.stableFramesCount = 0;
                } else {
                    this.isFaceValid = true;
                    this.stableFramesCount++;
                    this.scanStepText = 'Giữ nguyên tư thế...';

                    // Đủ số frame ổn định -> Tự động kích hoạt chụp chấm công
                    if (this.stableFramesCount >= this.REQUIRED_STABLE_FRAMES) {
                        this.captureAndVerify();
                        return; // Dừng vòng lặp loop trong lúc chờ kết quả API
                    }
                }
            } else {
                this.scanStepText = 'Vui lòng đưa khuôn mặt vào giữa khung oval';
                this.isFaceValid = false;
                this.stableFramesCount = 0;
            }
        }

        this.animationFrameId = requestAnimationFrame(() => this.startBiometricLoop());
    }

    private stopCamera(): void {
        if (this.animationFrameId) {
            cancelAnimationFrame(this.animationFrameId);
            this.animationFrameId = null;
        }
        if (this.mediaStream) {
            this.mediaStream.getTracks().forEach(t => t.stop());
            this.mediaStream = null;
        }
        this.cameraReady = false;
    }
}