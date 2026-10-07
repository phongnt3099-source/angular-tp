import { Injectable } from '@angular/core';

@Injectable({
    providedIn: 'root'
})
export class CameraStreamService {
    private mediaStream: MediaStream | null = null;

    async startCamera(videoElement: HTMLVideoElement): Promise<MediaStream> {
        this.stopCamera();

        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            throw new Error('Trình duyệt không hỗ trợ truy cập máy ảnh.');
        }

        const stream = await navigator.mediaDevices.getUserMedia({
            video: {
                width: { ideal: 1280 },
                height: { ideal: 720 },
                facingMode: 'user'
            },
            audio: false
        });

        this.mediaStream = stream;
        videoElement.srcObject = stream;
        return stream;
    }

    captureBase64(videoElement: HTMLVideoElement, quality = 0.9): string {
        const canvas = document.createElement('canvas');
        canvas.width = videoElement.videoWidth;
        canvas.height = videoElement.videoHeight;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
            throw new Error('Không thể khởi tạo Canvas Context.');
        }

        // Đảo chiều ảnh mirror cho tự nhiên
        ctx.translate(canvas.width, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(videoElement, 0, 0, canvas.width, canvas.height);

        // Trả về chuỗi base64 loại bỏ tiền tố data:image/jpeg;base64,
        return canvas.toDataURL('image/jpeg', quality).split(',')[1];
    }

    stopCamera(): void {
        if (this.mediaStream) {
            this.mediaStream.getTracks().forEach((track) => track.stop());
            this.mediaStream = null;
        }
    }
}