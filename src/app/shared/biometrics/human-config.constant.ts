import { Config } from '@vladmandic/human';

export const OPTIMIZED_HUMAN_CONFIG: Partial<Config> = {
    modelBasePath: '/assets/human-models/',
    backend: 'webgl',
    async: true,
    warmup: 'face',
    face: {
        enabled: true,
        detector: { return: true, rotation: true, maxDetected: 1, minConfidence: 0.5 },
        mesh: { enabled: false },        // Tắt lưới 468 điểm để nhẹ máy (chỉ cần detector & bounding box)
        iris: { enabled: false },        // Tắt quét tròng mắt
        antispoof: { enabled: false },   // Đã có Backend MiniFASNetV2 đảm nhiệm
        liveness: { enabled: false },    // Đã có Backend MiniFASNetV2 đảm nhiệm
        emotion: { enabled: false },     // Tắt nhận diện cảm xúc
        description: { enabled: false }  // Tắt tạo vector ở FE (Backend EdgeFace-XS tự trích xuất)
    },
    body: { enabled: false },
    hand: { enabled: false },
    gesture: { enabled: false },
    object: { enabled: false }
};