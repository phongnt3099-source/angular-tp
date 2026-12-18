/**
 * Helper chuyển đổi đơn vị hành chính Việt Nam từ trước sáp nhập sang sau sáp nhập (2025)
 * - Cấp Tỉnh/Thành phố: Nghị quyết 202/2025/QH15 (63 -> 34 tỉnh/thành phố, hiệu lực 01/07/2025)
 * - Cấp Xã/Phường toàn quốc (34 tỉnh/thành phố, 10.972 bản ghi ánh xạ):
 *   tải lazy từ assets/data/vn-admin-merger-2025.json
 */

export interface VnProvinceWardMergerBucket {
    /** Map theo "ten_quan_huyen_cu|ten_xa_phuong_cu" -> "ten_xa_phuong_moi" */
    dw: Record<string, string>;
    /** Map fallback theo "ten_xa_phuong_cu" -> "ten_xa_phuong_moi" */
    w: Record<string, string>;
}

export type VnNationwideWardMergerMap = Record<string, VnProvinceWardMergerBucket>;

export function normalizeVnText(value: string): string {
    if (!value) {
        return '';
    }
    return value
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/\s+/g, ' ')
        .trim();
}

export function normalizeVnAdminName(value: string): string {
    if (!value) {
        return '';
    }
    return normalizeVnText(value)
        .replace(/^(tinh|thanh pho|tp\.?|quan|q\.?|huyen|h\.?|thi xa|tx\.?|phuong|p\.?|xa|thi tran|tt\.?)\s+/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}

/**
 * Bản đồ tỉnh/thành phố TRƯỚC sáp nhập -> TÊN tỉnh/thành phố SAU sáp nhập (đã chuẩn hóa không dấu)
 * Bao phủ đầy đủ 63 -> 34 tỉnh/thành phố toàn quốc theo Nghị quyết 202/2025/QH15
 */
export const VN_PRE_TO_POST_PROVINCE_MAP: Record<string, string> = {
    // 1. Tuyên Quang = Hà Giang + Tuyên Quang
    'ha giang': 'tuyen quang',
    // 2. Lào Cai = Yên Bái + Lào Cai
    'yen bai': 'lao cai',
    // 3. Thái Nguyên = Bắc Kạn + Thái Nguyên
    'bac kan': 'thai nguyen',
    'bac can': 'thai nguyen',
    // 4. Phú Thọ = Vĩnh Phúc + Hòa Bình + Phú Thọ
    'vinh phuc': 'phu tho',
    'hoa binh': 'phu tho',
    // 5. Bắc Ninh = Bắc Giang + Bắc Ninh
    'bac giang': 'bac ninh',
    // 6. Hưng Yên = Thái Bình + Hưng Yên
    'thai binh': 'hung yen',
    // 7. Hải Phòng = Hải Dương + Hải Phòng
    'hai duong': 'hai phong',
    // 8. Ninh Bình = Hà Nam + Nam Định + Ninh Bình
    'ha nam': 'ninh binh',
    'nam dinh': 'ninh binh',
    // 9. Quảng Trị = Quảng Bình + Quảng Trị
    'quang binh': 'quang tri',
    // 10. Huế = Thừa Thiên Huế (đổi tên thành TP Huế)
    'thua thien hue': 'hue',
    'thua thien - hue': 'hue',
    // 11. Đà Nẵng = Quảng Nam + Đà Nẵng
    'quang nam': 'da nang',
    // 12. Quảng Ngãi = Kon Tum + Quảng Ngãi
    'kon tum': 'quang ngai',
    // 13. Gia Lai = Bình Định + Gia Lai
    'binh dinh': 'gia lai',
    // 14. Khánh Hòa = Ninh Thuận + Khánh Hòa
    'ninh thuan': 'khanh hoa',
    // 15. Lâm Đồng = Đắk Nông + Bình Thuận + Lâm Đồng
    'dak nong': 'lam dong',
    'dac nong': 'lam dong',
    'binh thuan': 'lam dong',
    // 16. Đắk Lắk = Phú Yên + Đắk Lắk
    'phu yen': 'dak lak',
    // 17. TP. Hồ Chí Minh = Bình Dương + Bà Rịa - Vũng Tàu + TP. Hồ Chí Minh
    'binh duong': 'ho chi minh',
    'ba ria vung tau': 'ho chi minh',
    'ba ria - vung tau': 'ho chi minh',
    // 18. Đồng Nai = Bình Phước + Đồng Nai
    'binh phuoc': 'dong nai',
    // 19. Tây Ninh = Long An + Tây Ninh
    'long an': 'tay ninh',
    // 20. Đồng Tháp = Tiền Giang + Đồng Tháp
    'tien giang': 'dong thap',
    // 21. Vĩnh Long = Bến Tre + Trà Vinh + Vĩnh Long
    'ben tre': 'vinh long',
    'tra vinh': 'vinh long',
    // 22. Cần Thơ = Sóc Trăng + Hậu Giang + Cần Thơ
    'soc trang': 'can tho',
    'hau giang': 'can tho',
    // 23. Cà Mau = Bạc Liêu + Cà Mau
    'bac lieu': 'ca mau',
    // 24. An Giang = Kiên Giang + An Giang
    'kien giang': 'an giang',
};

const DISTRICT_PREFIX_REGEX = /^(quan|q\.?|huyen|h\.?|thi xa|tx\.?|thanh pho|tp\.?)\s+/i;
const WARD_PREFIX_REGEX = /^(phuong|p\.?|xa|thi tran|tt\.?)\s+/i;

export function isDistrictLikeSegment(rawSegment: string): boolean {
    return DISTRICT_PREFIX_REGEX.test(normalizeVnText(rawSegment));
}

export function isWardSegment(rawSegment: string): boolean {
    return WARD_PREFIX_REGEX.test(normalizeVnText(rawSegment));
}

const PROVINCE_ALIASES: Record<string, string[]> = {
    'ho chi minh': ['ho chi minh', 'hcm', 'tphcm', 'tp hcm'],
    'hue': ['hue', 'thua thien hue', 'thua thien - hue'],
};

export function findBestAdminItem(normalizedTarget: string, list: any[]): any {
    if (!normalizedTarget || !list || list.length === 0) {
        return null;
    }
    const targets = PROVINCE_ALIASES[normalizedTarget] || [normalizedTarget];
    for (const target of targets) {
        const exact = list.find((item) => normalizeVnAdminName(item?.content) === target);
        if (exact) {
            return exact;
        }
    }
    for (const target of targets) {
        const fuzzy = list.find((item) => {
            const itemName = normalizeVnAdminName(item?.content);
            return itemName.length > 1 && (target.includes(itemName) || itemName.includes(target));
        });
        if (fuzzy) {
            return fuzzy;
        }
    }
    return null;
}

export interface ProvinceResolutionResult {
    province: any;
    segmentIndex: number;
    postProvinceNorm: string;
    wasConverted: boolean;
}

/**
 * Tự nhận diện Tỉnh/Thành phố từ chuỗi địa chỉ QR CCCD (toàn quốc 63 -> 34 tỉnh/thành phố):
 * - Nếu là tỉnh thuộc diện sáp nhập (trước 01/07/2025) -> tự chuyển sang tỉnh sau sáp nhập.
 * - Nếu đã là tỉnh sau sáp nhập -> giữ nguyên.
 */
export function resolveProvinceFromAddress(
    rawSegments: string[],
    provinces: any[]
): ProvinceResolutionResult | null {
    if (!rawSegments.length || !provinces?.length) {
        return null;
    }

    for (let i = rawSegments.length - 1; i >= 0; i--) {
        const norm = normalizeVnAdminName(rawSegments[i]);
        if (!norm) {
            continue;
        }

        // 1. Kiểm tra nếu là tỉnh trước sáp nhập -> chuyển sang tỉnh sau sáp nhập
        const mappedPostProvince = VN_PRE_TO_POST_PROVINCE_MAP[norm];
        if (mappedPostProvince) {
            const matchedPost = findBestAdminItem(mappedPostProvince, provinces);
            if (matchedPost) {
                return {
                    province: matchedPost,
                    segmentIndex: i,
                    postProvinceNorm: mappedPostProvince,
                    wasConverted: true,
                };
            }
        }

        // 2. Nếu đã là tỉnh sau sáp nhập -> giữ nguyên
        const directMatch = findBestAdminItem(norm, provinces);
        if (directMatch) {
            const canonicalNorm =
                Object.keys(PROVINCE_ALIASES).find((k) =>
                    PROVINCE_ALIASES[k].includes(normalizeVnAdminName(directMatch.content))
                ) || normalizeVnAdminName(directMatch.content);
            return {
                province: directMatch,
                segmentIndex: i,
                postProvinceNorm: canonicalNorm,
                wasConverted: false,
            };
        }
    }

    return null;
}

export interface WardResolutionResult {
    ward: any;
    wasConverted: boolean;
    matchedSegmentIndex: number;
}

/**
 * Tự nhận diện Xã/Phường toàn quốc (34 tỉnh/thành phố, 10.972 ánh xạ xã/phường cũ -> mới):
 * - Nếu địa chỉ đã là sau sáp nhập (không có cấp quận/huyện cũ, không đổi tỉnh, khớp trực tiếp danh sách hiện tại) -> giữ nguyên.
 * - Nếu là địa chỉ trước sáp nhập -> ưu tiên tra chính xác cặp "quận/huyện cũ | xã/phường cũ" để tránh trùng tên phường/xã
 *   (ví dụ: Phường 1 Quận 3 khác Phường 1 Quận 5), sau đó fallback theo tên xã/phường cũ trong tỉnh.
 */
export function resolveWardFromAddress(
    rawSegments: string[],
    provinceSegIndex: number,
    postProvinceNorm: string,
    wards: any[],
    provinceWasConverted: boolean,
    nationwideWardMap?: VnNationwideWardMergerMap | null
): WardResolutionResult | null {
    if (!wards?.length || provinceSegIndex <= 0) {
        return null;
    }

    const beforeProvince = rawSegments.slice(0, provinceSegIndex);
    const bucket = nationwideWardMap?.[postProvinceNorm];

    // Tìm các segment mang tính cấp quận/huyện/thị xã/TP thuộc tỉnh đứng trước Tỉnh/Thành phố
    const districtIndices = new Set<number>();
    const districtNorms: string[] = [];

    for (let i = beforeProvince.length - 1; i >= 0; i--) {
        if (isDistrictLikeSegment(beforeProvince[i])) {
            districtIndices.add(i);
            const dn = normalizeVnAdminName(beforeProvince[i]);
            if (dn) {
                districtNorms.push(dn);
            }
        }
    }

    // Nếu không có tiền tố Quận/Huyện nhưng có >= 2 segment trước tỉnh và segment ngay sát tỉnh khớp 1 quận cũ trong bucket
    if (districtNorms.length === 0 && beforeProvince.length >= 2 && bucket?.dw) {
        const nearIdx = beforeProvince.length - 1;
        const nearProvinceNorm = normalizeVnAdminName(beforeProvince[nearIdx]);
        const hasAsDistrict = Object.keys(bucket.dw).some((k) => k.startsWith(nearProvinceNorm + '|'));
        if (hasAsDistrict) {
            districtIndices.add(nearIdx);
            districtNorms.push(nearProvinceNorm);
        }
    }

    const hasOldDistrict = districtNorms.length > 0;

    // Ưu tiên segment có tiền tố Phường/Xã/Thị trấn trước, loại trừ các segment đã nhận diện là Quận/Huyện cũ
    const explicitWardCandidates: { raw: string; idx: number }[] = [];
    const otherCandidates: { raw: string; idx: number }[] = [];
    for (let i = beforeProvince.length - 1; i >= 0; i--) {
        if (districtIndices.has(i)) {
            continue;
        }
        if (isWardSegment(beforeProvince[i])) {
            explicitWardCandidates.push({ raw: beforeProvince[i], idx: i });
        } else {
            otherCandidates.push({ raw: beforeProvince[i], idx: i });
        }
    }

    const orderedCandidates = [...explicitWardCandidates, ...otherCandidates];

    for (const candidate of orderedCandidates) {
        const norm = normalizeVnAdminName(candidate.raw);
        if (!norm) {
            continue;
        }

        const exactCurrentWard = wards.find((w) => normalizeVnAdminName(w?.content) === norm);

        // 1. Nếu địa chỉ đã là sau sáp nhập (không có quận/huyện cũ, không đổi tỉnh) và khớp trực tiếp -> giữ nguyên
        if (exactCurrentWard && !hasOldDistrict && !provinceWasConverted) {
            return { ward: exactCurrentWard, wasConverted: false, matchedSegmentIndex: candidate.idx };
        }

        // 2. Tra cứu chính xác theo cặp "quận/huyện cũ | xã/phường cũ" trên toàn quốc
        if (bucket?.dw && districtNorms.length > 0) {
            for (const distNorm of districtNorms) {
                const mappedByDistWard = bucket.dw[`${distNorm}|${norm}`];
                if (mappedByDistWard) {
                    const matchedPostWard = findBestAdminItem(mappedByDistWard, wards);
                    if (matchedPostWard) {
                        const changedName = normalizeVnAdminName(matchedPostWard.content) !== norm;
                        return {
                            ward: matchedPostWard,
                            wasConverted: changedName || hasOldDistrict || provinceWasConverted,
                            matchedSegmentIndex: candidate.idx,
                        };
                    }
                }
            }
        }

        // 3. Tra cứu fallback theo "xã/phường cũ" trong tỉnh sau sáp nhập
        if (bucket?.w) {
            const mappedByWard = bucket.w[norm];
            if (mappedByWard) {
                const matchedPostWard = findBestAdminItem(mappedByWard, wards);
                if (matchedPostWard) {
                    const changedName = normalizeVnAdminName(matchedPostWard.content) !== norm;
                    return {
                        ward: matchedPostWard,
                        wasConverted: changedName || hasOldDistrict || provinceWasConverted,
                        matchedSegmentIndex: candidate.idx,
                    };
                }
            }
        }

        // 4. Nếu khớp chính xác với danh sách xã/phường hiện tại
        if (exactCurrentWard) {
            return {
                ward: exactCurrentWard,
                wasConverted: hasOldDistrict || provinceWasConverted,
                matchedSegmentIndex: candidate.idx,
            };
        }

        // 5. Khớp gần đúng với danh sách xã/phường hiện tại
        const fuzzyCurrentWard = findBestAdminItem(norm, wards);
        if (fuzzyCurrentWard) {
            return {
                ward: fuzzyCurrentWard,
                wasConverted: hasOldDistrict || provinceWasConverted,
                matchedSegmentIndex: candidate.idx,
            };
        }
    }

    // Fallback cuối: thử khớp theo tên quận/huyện cũ (nhiều quận cũ đổi thành tên phường mới)
    for (const idx of Array.from(districtIndices)) {
        const distNorm = normalizeVnAdminName(beforeProvince[idx]);
        const matched = findBestAdminItem(distNorm, wards);
        if (matched) {
            return { ward: matched, wasConverted: true, matchedSegmentIndex: idx };
        }
    }

    return null;
}
