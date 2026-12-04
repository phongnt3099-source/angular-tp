import { ProcedureGroupRiskTemplate, ProcedureRiskItem } from './procedure-consent.types';

/**
 * 10 Nhóm Thủ Thuật Chuẩn Hóa Y Khoa và Danh Mục Nguy Cơ Tai Biến
 */
export const DENTAL_PROCEDURE_TEMPLATES: ProcedureGroupRiskTemplate[] = [
  {
    groupId: 'WISDOM_TOOTH',
    groupName: 'Nhổ răng khôn, tiểu phẫu răng khôn',
    keywords: ['răng khôn', 'răng số 8', 'tiểu phẫu', 'r48', 'r38', 'r18', 'r28', 'ngầm', 'lệch', 'wisdom'],
    defaultDescription: 'Tiểu phẫu mở xương/chia chân răng để loại bỏ răng khôn mọc ngầm, mọc lệch gây biến chứng hoặc dự phòng chèn ép cung hàm.',
    commonRisks: [
      'Đau và sưng nề vùng góc hàm từ 3 đến 5 ngày sau tiểu phẫu',
      'Chảy máu rỉ tại chỗ trong 12 - 24 giờ đầu',
      'Hạn chế há miệng (khít hàm cơ năng) tạm thời trong vài ngày',
      'Bầm tím dưới da vùng má hoặc dưới hàm (tự tan sau 7 - 10 ngày)'
    ],
    rareSevereRisks: [
      'Tổn thương thần kinh răng dưới gây tê bì môi dưới, cằm cùng bên (đa số hồi phục sau vài tuần đến vài tháng, hiếm khi vĩnh viễn)',
      'Tổn thương thần kinh lưỡi gây mất hoặc giảm cảm giác/vị giác nửa lưỡi',
      'Viêm xương ổ răng khô (Dry socket) gây đau nhức dữ dội lan lên tai sau 3 - 5 ngày',
      'Thủng xoang hàm hoặc gãy củ hàm (đối với răng khôn hàm trên)',
      'Gãy chóp chân răng nhỏ kẹt sâu sát ống thần kinh cần cân nhắc lưu lại hoặc phẫu thuật mở'
    ]
  },
  {
    groupId: 'SIMPLE_EXTRACTION',
    groupName: 'Nhổ răng thông thường',
    keywords: ['nhổ răng', 'nhổ chân răng', 'nhổ r', 'nhổ bỏ', 'extraction'],
    defaultDescription: 'Gây tê tại chỗ và dùng kìm/bẩy chuyên dụng lấy răng/chân răng hư hại không thể bảo tồn ra khỏi cung hàm.',
    commonRisks: [
      'Đau nhẹ và rỉ máu nhẹ tại ổ răng trong 12 - 24 giờ đầu',
      'Sưng nhẹ niêm mạc nướu xung quanh',
      'Khó chịu hoặc nhạy cảm nhẹ khi ăn nhai vùng kế cận trong 2 - 3 ngày'
    ],
    rareSevereRisks: [
      'Chảy máu thứ phát kéo dài sau 24 giờ',
      'Nhiễm trùng ổ răng hoặc viêm xương ổ răng',
      'Gãy xương ổ răng thành ngoài hoặc thành trong',
      'Tổn thương răng kế cận hoặc lung lay răng bên cạnh do chèn ép'
    ]
  },
  {
    groupId: 'ENDODONTICS',
    groupName: 'Điều trị tủy răng (Nội nha)',
    keywords: ['chữa tủy', 'điều trị tủy', 'lấy tủy', 'nội nha', 'endodontic', 'root canal'],
    defaultDescription: 'Làm sạch toàn bộ mô tủy viêm/hoại tử trong hệ thống ống tủy, tạo hình, sát khuẩn và trám bít kín khít ba chiều ống tủy.',
    commonRisks: [
      'Ê buốt, thốn cộm nhẹ khi cắn hoặc gõ vào răng trong vài ngày đầu',
      'Đau nhẹ vùng chóp răng sau mỗi buổi hẹn đặt thuốc hoặc trám bít ống tủy'
    ],
    rareSevereRisks: [
      'Gãy dụng cụ nội nha (trâm gãy) trong lòng ống tủy cong, hẹp hoặc vôi hóa',
      'Thủng sàn tủy hoặc thủng thành/chóp chân răng trong quá trình nong rửa',
      'Bơm rửa dung dịch sát khuẩn trào qua chóp răng gây đau phù nề cấp',
      'Răng sau điều trị tủy bị giòn, dễ nứt vỡ nếu không được bọc mão sứ bảo vệ kịp thời'
    ]
  },
  {
    groupId: 'FILLING',
    groupName: 'Trám răng (Hàn răng)',
    keywords: ['trám', 'hàn răng', 'composite', 'gic', 'sâu răng', 'mòn cổ', 'filling'],
    defaultDescription: 'Nạo sạch ngà sâu hoặc xử lý bề mặt khuyết hổng răng và tái tạo hình thể giải phẫu bằng vật liệu thẩm mỹ Composite/GIC.',
    commonRisks: [
      'Ê buốt thoáng qua khi tiếp xúc với thức ăn nóng, lạnh hoặc chua ngọt trong 1 - 3 ngày đầu',
      'Cảm giác cộm khớp cắn nhẹ cần quay lại phòng khám chỉnh khớp'
    ],
    rareSevereRisks: [
      'Viêm tủy cấp/không hồi phục sau trám (do xoang sâu quá lớn sát buồng tủy) buộc phải chuyển sang điều trị tủy',
      'Bong sút hoặc vỡ miếng trám khi ăn đồ quá dai hoặc cắn vật cứng'
    ]
  },
  {
    groupId: 'SCALING_PERIODONTAL',
    groupName: 'Lấy cao răng, điều trị nha chu',
    keywords: ['cạo vôi', 'lấy cao', 'nha chu', 'đánh bóng', 'scaling', 'prophylaxis', 'periodont'],
    defaultDescription: 'Sử dụng đầu rung siêu âm loại bỏ mảng bám, vôi răng trên và dưới nướu, bơm rửa làm sạch túi nha chu.',
    commonRisks: [
      'Ê buốt nhẹ chân răng khi xịt nước hoặc ăn uống trong 1 - 2 ngày',
      'Rỉ máu nướu nhẹ trong lúc thực hiện và vài giờ sau đó',
      'Cảm giác có kẽ hở giữa các chân răng do vôi răng tích tụ lâu ngày đã được lấy sạch'
    ],
    rareSevereRisks: [
      'Tụt nướu lộ chân răng (thực chất do nướu bớt sưng phù nề sau khi sạch vôi)',
      'Răng lung lay nhiều hơn ban đầu ở những bệnh nhân đã bị tiêu xương nha chu nặng'
    ]
  },
  {
    groupId: 'IMPLANT',
    groupName: 'Cấy ghép Implant',
    keywords: ['implant', 'trồng răng', 'cấy ghép', 'ghép xương', 'nâng xoang', 'abutment'],
    defaultDescription: 'Phẫu thuật khoan đặt trụ Titanium vào trong xương hàm thay thế chân răng đã mất, có thể kết hợp ghép xương hoặc nâng xoang nếu thiếu thể tích xương.',
    commonRisks: [
      'Sưng nề, bầm tím vùng mặt/má từ 3 đến 7 ngày',
      'Đau tức tại vùng phẫu thuật cần dùng thuốc giảm đau theo đơn',
      'Rỉ máu nhẹ quanh vết khâu trong 24 giờ đầu'
    ],
    rareSevereRisks: [
      'Trụ Implant không tích hợp xương (thất bại phải tháo bỏ trụ và chờ lành xương để cấy lại)',
      'Tổn thương dây thần kinh ổ răng dưới gây tê môi, cằm kéo dài',
      'Thủng màng xoang hàm trong quá trình nâng xoang hoặc cấy Implant',
      'Viêm quanh Implant (Peri-implantitis) gây tiêu xương và lung lay trụ sau này'
    ]
  },
  {
    groupId: 'PROSTHETICS',
    groupName: 'Phục hình răng sứ (Bọc răng sứ, Cầu răng, Veneer)',
    keywords: ['răng sứ', 'bọc sứ', 'mão', 'cầu răng', 'veneer', 'dán sứ', 'zirconia', 'cercon'],
    defaultDescription: 'Mài sửa soạn cùi răng có kiểm soát, lấy dấu chính xác và gắn phục hình răng sứ cố định phục hồi thẩm mỹ và chức năng ăn nhai.',
    commonRisks: [
      'Cảm giác lạ miệng, vướng cộm nhẹ trong vài ngày đầu',
      'Ê buốt nhẹ khi mài cùi răng sống (đã được giảm thiểu bằng thuốc tê và gắn răng tạm)'
    ],
    rareSevereRisks: [
      'Viêm tủy kích ứng sau mài cùi buộc phải khoan mở sứ để chữa tủy',
      'Nứt, mẻ sứ khi cắn vật cứng hoặc nghiến răng quá mức',
      'Viêm nướu quanh đường hoàn tất phục hình nếu vệ sinh răng miệng không đúng cách'
    ]
  },
  {
    groupId: 'ORTHODONTICS',
    groupName: 'Chỉnh nha (Niềng răng)',
    keywords: ['chỉnh nha', 'niềng răng', 'mắc cài', 'invisalign', 'khay niềng', 'ortho'],
    defaultDescription: 'Sử dụng hệ thống mắc cài, dây cung hoặc khay trong suốt để di chuyển răng về vị trí chuẩn khớp cắn và thẩm mỹ khuôn mặt.',
    commonRisks: [
      'Đau ê răng 3 - 5 ngày sau mỗi lần thay dây cung hoặc siết lực',
      'Cọ xát mắc cài làm loét niêm mạc môi má (cần dùng sáp nha khoa)'
    ],
    rareSevereRisks: [
      'Tiêu ngót chóp chân răng trong quá trình di chuyển răng kéo dài',
      'Tụt nướu, mất xương ổ răng nếu kiểm soát mảng bám kém',
      'Tái phát xô lệch răng nếu không đeo khí cụ duy trì đều đặn sau khi tháo niềng'
    ]
  },
  {
    groupId: 'PERIODONTAL_SURGERY',
    groupName: 'Phẫu thuật nha chu',
    keywords: ['phẫu thuật nha chu', 'ghép nướu', 'cắt nướu', 'dài thân răng', 'nạo túi'],
    defaultDescription: 'Can thiệp ngoại khoa vi phẫu tái tạo nướu, làm dài thân răng lâm sàng hoặc điều trị tổn thương nha chu sâu.',
    commonRisks: [
      'Đau và phù nề vùng phẫu thuật từ 3 đến 5 ngày',
      'Chảy máu rỉ tại chỗ khâu trong ngày đầu'
    ],
    rareSevereRisks: [
      'Hoại tử mảnh ghép nướu (thất bại phẫu thuật ghép mô mềm)',
      'Nhiễm trùng vết mổ thứ phát',
      'Tê buốt kéo dài vùng răng được phẫu thuật'
    ]
  },
  {
    groupId: 'OTHER',
    groupName: 'Các thủ thuật nha khoa khác',
    keywords: ['cắt chóp', 'tẩy trắng', 'tách kẽ', 'cắt lợi trùm', 'nhổ răng sữa'],
    defaultDescription: 'Thủ thuật can thiệp điều trị răng miệng theo chỉ định chuyên môn của bác sĩ.',
    commonRisks: [
      'Cảm giác châm chích, khó chịu hoặc đau nhẹ tại chỗ sau thủ thuật',
      'Rỉ máu nhẹ trong vài giờ đầu'
    ],
    rareSevereRisks: [
      'Dị ứng thuốc tê, thuốc bôi hoặc thuốc kê đơn (phát ban, ngứa, khó thở)',
      'Phản xạ ngất xỉu do lo lắng, căng thẳng (Vasovagal reaction)'
    ]
  }
];

/**
 * Tự động phát hiện nhóm thủ thuật dựa vào tên dịch vụ hoặc mã loại dịch vụ
 */
export function detectProcedureGroup(serviceName: string, serviceTypeName?: string): ProcedureGroupRiskTemplate {
  const query = `${serviceName || ''} ${serviceTypeName || ''}`.toLowerCase();

  for (const group of DENTAL_PROCEDURE_TEMPLATES) {
    if (group.groupId === 'OTHER') continue;
    const isMatched = group.keywords.some(kw => query.includes(kw.toLowerCase()));
    if (isMatched) {
      return group;
    }
  }

  // Mặc định rơi vào nhóm 'OTHER'
  return DENTAL_PROCEDURE_TEMPLATES.find(g => g.groupId === 'OTHER')!;
}

/**
 * Tự động xây dựng danh mục nguy cơ khởi tạo (kết hợp 3 tầng rủi ro)
 */
export function buildInitialRisks(
  serviceName: string,
  serviceTypeName: string | undefined,
  patientInfo: any
): ProcedureRiskItem[] {
  const group = detectProcedureGroup(serviceName, serviceTypeName);
  const items: ProcedureRiskItem[] = [];
  let counter = 1;

  // 1. Tầng 1: Nguy cơ thường gặp
  group.commonRisks.forEach(desc => {
    items.push({
      id: `comm_${counter++}`,
      description: desc,
      category: 'COMMON',
      selected: true
    });
  });

  // 2. Tầng 2: Nguy cơ ít gặp nhưng nghiêm trọng
  group.rareSevereRisks.forEach(desc => {
    items.push({
      id: `rare_${counter++}`,
      description: desc,
      category: 'RARE_SEVERE',
      selected: true
    });
  });

  // 3. Tầng 3: Nguy cơ đặc thù theo tiền sử bệnh nền của bệnh nhân
  if (patientInfo) {
    if (patientInfo.isHuyetAp) {
      items.push({
        id: `comorb_${counter++}`,
        description: 'Bệnh nền Tăng huyết áp: Nguy cơ huyết áp tăng cao khi lo lắng, rỉ máu sau thủ thuật kéo dài hơn bình thường.',
        category: 'PATIENT_SPECIFIC',
        selected: true,
        relatedComorbidity: 'Tăng huyết áp'
      });
    }

    if (patientInfo.isTieuDuongType1 || patientInfo.isTieuDuongType2) {
      items.push({
        id: `comorb_${counter++}`,
        description: 'Bệnh nền Đái tháo đường: Tăng nguy cơ nhiễm trùng tại chỗ, vết mổ/ổ răng lành thương chậm hơn thông thường.',
        category: 'PATIENT_SPECIFIC',
        selected: true,
        relatedComorbidity: 'Đái tháo đường'
      });
    }

    if (patientInfo.isMauKhongDong) {
      items.push({
        id: `comorb_${counter++}`,
        description: 'Rối loạn đông máu / Dùng thuốc chống đông: Nguy cơ xuất huyết khó cầm, cần ép gạc lâu và theo dõi sát.',
        category: 'PATIENT_SPECIFIC',
        selected: true,
        relatedComorbidity: 'Máu khó đông / Thuốc chống đông'
      });
    }

    if (patientInfo.isBenhTim || patientInfo.isStentVanh) {
      items.push({
        id: `comorb_${counter++}`,
        description: 'Bệnh lý tim mạch / Đặt Stent mạch vành: Cần kiểm soát lượng thuốc tê có chất co mạch, phòng ngừa rối loạn nhịp.',
        category: 'PATIENT_SPECIFIC',
        selected: true,
        relatedComorbidity: 'Bệnh tim mạch'
      });
    }

    if (patientInfo.isDiUng || patientInfo.isSocPhanVe) {
      items.push({
        id: `comorb_${counter++}`,
        description: 'Cơ địa dị ứng / Tiền sử sốc: Nguy cơ dị ứng với thuốc tê, thuốc kháng sinh hoặc dung dịch sát trùng.',
        category: 'PATIENT_SPECIFIC',
        selected: true,
        relatedComorbidity: 'Dị ứng'
      });
    }

    if (patientInfo.isLoangXuong) {
      items.push({
        id: `comorb_${counter++}`,
        description: 'Bệnh lý Loãng xương (đặc biệt nếu dùng thuốc nhóm Bisphosphonate): Nguy cơ hoại tử xương hàm sau can thiệp xương.',
        category: 'PATIENT_SPECIFIC',
        selected: true,
        relatedComorbidity: 'Loãng xương'
      });
    }

    if (patientInfo.cuS_MEDICAL_HISTORY && items.filter(x => x.category === 'PATIENT_SPECIFIC').length === 0) {
      items.push({
        id: `comorb_${counter++}`,
        description: `Ghi chú tiền sử bệnh nhân: ${patientInfo.cuS_MEDICAL_HISTORY} - Bác sĩ lưu ý theo dõi đáp ứng điều trị.`,
        category: 'PATIENT_SPECIFIC',
        selected: true,
        relatedComorbidity: 'Tiền sử bệnh'
      });
    }
  }

  return items;
}

/**
 * Lấy mô tả nội dung thủ thuật mặc định
 */
export function getDefaultTreatmentDescription(serviceName: string, toothNumber?: string): string {
  const group = detectProcedureGroup(serviceName);
  let desc = group.defaultDescription;
  if (toothNumber) {
    desc += ` Áp dụng tại vị trí răng số ${toothNumber}.`;
  }
  return desc;
}
