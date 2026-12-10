export enum OdontogramDisplayMode {
    Permanent = 'permanent',
    Deciduous = 'deciduous',
    Mixed = 'mixed',
}

export enum FdiQuadrant {
    UpperRightPermanent = 1,
    UpperLeftPermanent = 2,
    LowerLeftPermanent = 3,
    LowerRightPermanent = 4,
    UpperRightDeciduous = 5,
    UpperLeftDeciduous = 6,
    LowerLeftDeciduous = 7,
    LowerRightDeciduous = 8,
}

export class FdiToothConstants {
    // 4 cung răng vĩnh viễn (32 răng)
    static readonly UPPER_RIGHT_PERMANENT = ['18', '17', '16', '15', '14', '13', '12', '11'] as const;
    static readonly UPPER_LEFT_PERMANENT = ['21', '22', '23', '24', '25', '26', '27', '28'] as const;
    static readonly LOWER_RIGHT_PERMANENT = ['48', '47', '46', '45', '44', '43', '42', '41'] as const;
    static readonly LOWER_LEFT_PERMANENT = ['31', '32', '33', '34', '35', '36', '37', '38'] as const;

    // 4 cung răng trẻ em / răng sữa (20 răng)
    static readonly UPPER_RIGHT_DECIDUOUS = ['55', '54', '53', '52', '51'] as const;
    static readonly UPPER_LEFT_DECIDUOUS = ['61', '62', '63', '64', '65'] as const;
    static readonly LOWER_RIGHT_DECIDUOUS = ['85', '84', '83', '82', '81'] as const;
    static readonly LOWER_LEFT_DECIDUOUS = ['71', '72', '73', '74', '75'] as const;

    // Tập hợp tất cả mã răng hợp lệ
    static readonly ALL_PERMANENT_TEETH: readonly string[] = [
        ...FdiToothConstants.UPPER_RIGHT_PERMANENT,
        ...FdiToothConstants.UPPER_LEFT_PERMANENT,
        ...FdiToothConstants.LOWER_RIGHT_PERMANENT,
        ...FdiToothConstants.LOWER_LEFT_PERMANENT,
    ];

    static readonly ALL_DECIDUOUS_TEETH: readonly string[] = [
        ...FdiToothConstants.UPPER_RIGHT_DECIDUOUS,
        ...FdiToothConstants.UPPER_LEFT_DECIDUOUS,
        ...FdiToothConstants.LOWER_RIGHT_DECIDUOUS,
        ...FdiToothConstants.LOWER_LEFT_DECIDUOUS,
    ];

    static readonly ALL_TEETH: readonly string[] = [
        ...FdiToothConstants.ALL_PERMANENT_TEETH,
        ...FdiToothConstants.ALL_DECIDUOUS_TEETH,
    ];

    // Regex dùng chung để nhận diện răng vĩnh viễn / răng sữa / chuỗi "R54 (M, O, D)"
    static readonly PERMANENT_TOOTH_REGEX = /^[1-4][1-8]$/;
    static readonly DECIDUOUS_TOOTH_REGEX = /^[5-8][1-5]$/;
    static readonly TOOTH_SURFACE_TOKEN_REGEX = /R?([1-8][1-8])\s*(?:\(([^)]+)\))?/gi;

    // Helper kiểm tra nhanh
    static isPermanent(toothNo: string): boolean {
        return FdiToothConstants.PERMANENT_TOOTH_REGEX.test(String(toothNo || '').trim());
    }

    static isDeciduous(toothNo: string): boolean {
        return FdiToothConstants.DECIDUOUS_TOOTH_REGEX.test(String(toothNo || '').trim());
    }

    static isValidTooth(toothNo: string): boolean {
        return FdiToothConstants.isPermanent(toothNo) || FdiToothConstants.isDeciduous(toothNo);
    }
}