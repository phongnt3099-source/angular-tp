/**
 * Helper chuyên biệt phục vụ In ấn Phiếu Hoá Đơn / Phiếu Khám
 * Khổ giấy chuẩn A5 portrait với đầy đủ chữ ký số điện tử và định dạng răng FDI
 */

export function printExaminationDocument(
  examination: any,
  treatmentDetails: any[],
  patientInfo: any,
  globalDiscountValue: number,
  totalRawBeforeDiscount: number,
  formatMoney: (val: number) => string,
  formatPhoneNumber: (phone: string | null | undefined) => string
): void {
  if (!examination || !treatmentDetails || !patientInfo) return;

  // 1. Tạo hoặc tái sử dụng iframe ẩn phục vụ in ấn
  let iframe = document.getElementById('print-iframe') as HTMLIFrameElement;
  if (!iframe) {
    iframe = document.createElement('iframe');
    iframe.id = 'print-iframe';
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = 'none';
    document.body.appendChild(iframe);
  }

  const doc = iframe.contentWindow?.document || iframe.contentDocument;
  if (!doc) return;

  const todayStr = new Date().toLocaleDateString('vi-VN');

  // 2. Cấu trúc HTML template in ấn chuẩn với khổ giấy A5
  let htmlContent = `
    <html>
    <head>
      <title>In Phiếu Hoá Đơn - ${examination.exM_CODE || ''}</title>
      <style>
        @page { size: A5 portrait; margin: 8mm 10mm 8mm 10mm; }
        
        body { 
            font-family: "Times New Roman", Times, Baskerville, Georgia, serif !important; 
            color: #1e293b; 
            line-height: 1.35; 
            font-size: 12px; 
            margin: 0; 
            padding: 0; 
        }
        
        .header-container { display: flex; justify-content: space-between; border-bottom: 1.5px solid #4f46e5; padding-bottom: 8px; margin-bottom: 12px; }
        .clinic-name { color: #4f46e5; margin: 0 0 3px 0; font-size: 16px; font-weight: bold; }
        .clinic-info { margin: 1px 0; color: #64748b; font-size: 11px; }
        .receipt-title-box { text-align: right; }
        .receipt-title-box h3 { margin: 0 0 3px 0; color: #0f172a; font-size: 15px; font-weight: bold; letter-spacing: 0.3px;}
        .receipt-title-box p { margin: 1px 0; font-family: monospace; font-size: 11px; }
        
        .section-title { font-size: 12px; font-weight: bold; color: #0f172a; border-left: 3px solid #4f46e5; padding-left: 6px; margin: 10px 0 6px 0; text-transform: uppercase; }
        .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; margin-bottom: 12px; }
        .info-item span { color: #64748b; font-weight: bold; }
        .info-item strong { color: #0f172a; }

        .print-table { 
            width: 100%; 
            border-collapse: separate !important; 
            border-spacing: 0 !important; 
            margin-top: 5px; 
            border-top: 1px solid #cbd5e1 !important;
            border-left: 1px solid #cbd5e1 !important;
        }
        
        .print-table th, 
        .print-table td { 
            padding: 6px 8px; 
            border-bottom: 1px solid #cbd5e1 !important; 
            border-right: 1px solid #cbd5e1 !important; 
            font-size: 12px; 
            color: #0f172a;
            vertical-align: middle;
        }

        .print-table th {
            background-color: #f8fafc; 
            color: #475569; 
            font-weight: bold; 
            text-transform: uppercase;
            font-size: 11px;
        }
        
        .cell-end { text-align: right !important; padding-right: 8px !important; }
        .cell-center { text-align: center !important; }
        
        .summary-container { display: flex; justify-content: flex-end; margin-top: 12px; }
        .summary-box { width: 240px; }
        .summary-line { display: flex; justify-content: space-between; padding: 4px 0; border-bottom: 1px dashed #e2e8f0; font-size: 12px; }
        .summary-line.grand-total { border-top: 1.5px solid #0f172a; border-bottom: none; font-weight: bold; font-size: 13px; padding-top: 6px; }
        
        .print-footer-signatures-two-cols {
            display: flex !important;
            justify-content: space-between;
            align-items: flex-start;
            text-align: center;
            margin-top: 15px !important;
            page-break-inside: avoid !important;
        }

        .print-footer-signatures-two-cols .sig-col {
            width: 48%;
            display: flex;
            flex-direction: column;
            align-items: center;
        }

        .print-footer-signatures-two-cols .sig-title {
            font-weight: bold;
            font-size: 11pt;
            text-transform: uppercase;
            display: block;
            margin-bottom: 2px;
            color: #0f172a;
        }

        .print-footer-signatures-two-cols .sig-sub {
            font-size: 9pt;
            font-style: italic;
            margin: 0 0 4px 0 !important;
            color: #64748b;
        }

        .print-footer-signatures-two-cols .customer-sig-zone {
            height: 35px !important;
            display: block;
        }

        .print-footer-signatures-two-cols .fw-bold.text-dark.small {
            display: block;
            margin-top: 40px !important;
            font-size: 10pt;
            text-transform: uppercase;
            font-weight: bold;
        }

        .digital-signature-box {
            position: relative;
            border: 1.5px solid #FF0000;
            padding: 8px 12px;
            width: 100%;
            max-width: 340px;
            background-color: #FFFFFF;
            box-sizing: border-box;
            min-height: 85px;
            display: flex;
            align-items: center;
            overflow: hidden;
        }

        .sig-content {
            display: flex;
            flex-direction: column;
            gap: 2px;
            color: #FF0000;
            font-size: 11px;
            font-weight: bold;
            line-height: 1.4;
            text-align: left;
            width: 100%;
            padding-right: 15px;
            box-sizing: border-box;
            position: relative;
            z-index: 2;
        }

        .sig-valid-text {
            font-size: 12px;
            font-weight: bold;
        }

        .sig-info-line {
            word-break: keep-all !important; 
            word-wrap: break-word !important;
            white-space: normal !important;
            line-height: 1.4;
        }

        .sig-status {
            position: absolute;
            right: 8px;
            top: 50%;
            transform: translateY(-50%);
            width: 70px;
            height: 70px;
            display: flex;
            align-items: center;
            justify-content: center;
            z-index: 1;
            pointer-events: none;
            opacity: 0.15;
        }

        .sig-status svg {
            width: 100%;
            height: 100%;
            filter: drop-shadow(1px 1px 2px rgba(0, 0, 0, 0.05));
        }
      </style>
    </head>
    <body>
      <div class="header-container">
        <div class="clinic-logo-info">
          <h1 class="clinic-name">NHA KHOA THIÊN PHÚC</h1>
          <p class="clinic-info">Tổ 25, Khu phố Phước Kiểng, Phường Nhơn Trạch, TP. Đồng Nai</p>
          <p class="clinic-info">Hotline: 0326.691.112</p>
        </div>
        <div class="receipt-title-box">
          <h3>PHIẾU HOÁ ĐƠN</h3>
          <p>Số phiếu: ${examination.exM_CODE || ''}</p>
          <p>Ngày in: ${todayStr}</p>
        </div>
      </div>

      <div class="section-title">Thông tin bệnh nhân</div>
      <div class="info-grid">
        <div class="info-item"><span>Họ và tên:</span> <strong>${patientInfo.cuS_NAME || ''}</strong></div>
        <div class="info-item"><span>Số điện thoại:</span> <strong>${formatPhoneNumber(patientInfo.cuS_PHONE)}</strong></div>
        <div class="info-item"><span>Mã BN:</span> <strong>${patientInfo.cuS_CODE || ''}</strong></div>
        <div class="info-item"><span>Địa chỉ:</span> <strong>${patientInfo.cuS_ADDRESS_FULL || 'Chưa cập nhật'}</strong></div>
      </div>

      <div class="section-title">Chi tiết dịch vụ điều trị</div>
      <table class="print-table">
        <thead>
          <tr>
            <th style="width: 5%" class="cell-center">STT</th>
            <th style="width: 35%">Tên dịch vụ / Chi tiết</th>
            <th style="width: 12%" class="cell-center">Răng</th>
            <th style="width: 8%" class="cell-center">SL</th>
            <th style="width: 13%" class="cell-end">Đơn giá gốc</th>
            <th style="width: 12%" class="cell-end">Giá sau giảm</th>
            <th style="width: 15%" class="cell-end">Thành tiền</th>
          </tr>
        </thead>
        <tbody>
  `;

  treatmentDetails.forEach((item: any, index: number) => {
    let warrantyStr = '';
    if (item.tD_HAS_WARRANTY && item.tD_WARRANTY_EXPIRED_DATE) {
      const wDate = new Date(item.tD_WARRANTY_EXPIRED_DATE).toLocaleDateString('vi-VN');
      warrantyStr = `<br><span style="font-size: 10px; color: #b49352; font-weight: bold;">[BH đến: ${wDate}]</span>`;
    }

    const qty = item.tD_QUANTITY || 1;
    const priceAfterDiscount = (item.tD_FINAL_PRICE || 0) / qty;

    // Logic biện luận hiển thị răng FDI
    let toothValue = (item.tD_TOOTH_NUMBER || '-').trim();

    if (toothValue !== '-' && toothValue !== '') {
      const toothArray = toothValue.split(',')
        .map((t: string) => t.trim())
        .filter(Boolean)
        .map((t: string) => parseInt(t, 10))
        .filter((t: number) => !isNaN(t));

      const upperTeeth = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28];
      const lowerTeeth = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38];

      const hasAllUpper = upperTeeth.every(t => toothArray.includes(t));
      const hasAllLower = lowerTeeth.every(t => toothArray.includes(t));

      const selectedUpper = toothArray.filter(t => upperTeeth.includes(t));
      const selectedLower = toothArray.filter(t => lowerTeeth.includes(t));

      if (hasAllUpper && hasAllLower) {
        toothValue = 'Toàn hàm';
      } else if (hasAllUpper && selectedLower.length === 0) {
        toothValue = 'Hàm trên';
      } else if (hasAllLower && selectedUpper.length === 0) {
        toothValue = 'Hàm dưới';
      } else if (hasAllUpper && selectedLower.length > 0) {
        toothValue = `Hàm trên + R${selectedLower.sort((a, b) => a - b).join(', ')}`;
      } else if (hasAllLower && selectedUpper.length > 0) {
        toothValue = `Hàm dưới + R${selectedUpper.sort((a, b) => a - b).join(', ')}`;
      } else if (selectedUpper.length >= 12 && !hasAllUpper && selectedLower.length === 0) {
        const missingUpper = upperTeeth.filter(t => !toothArray.includes(t));
        toothValue = `Hàm trên (trừ R${missingUpper.join(', ')})`;
      } else if (selectedLower.length >= 12 && !hasAllLower && selectedUpper.length === 0) {
        const missingLower = lowerTeeth.filter(t => !toothArray.includes(t));
        toothValue = `Hàm dưới (trừ R${missingLower.join(', ')})`;
      } else {
        toothValue = toothArray.sort((a, b) => a - b).join(', ');
      }
    }

    const isTextTooth = /[a-zA-Z]/.test(toothValue);
    const toothStyle = isTextTooth
      ? 'font-weight: bold; color: #0f172a; font-size: 11px; line-height: 1.2;'
      : 'font-weight: bold; color: #4f46e5; font-size: 12px;';

    htmlContent += `
      <tr>
        <td class="cell-center">${index + 1}</td>
        <td>
          <div style="font-weight: bold; color: #0f172a; font-size: 12px;">${item.srV_NAME || ''}</div>
          ${warrantyStr}
        </td>
        <td class="cell-center" style="${toothStyle}">${toothValue}</td>
        <td class="cell-center">${qty}</td>
        <td class="cell-end">${formatMoney(item.tD_UNIT_PRICE)}</td>
        <td class="cell-end" style="color: #16a34a; font-weight: bold;">${formatMoney(priceAfterDiscount)}</td>
        <td class="cell-end" style="font-weight: bold;">${formatMoney(item.tD_FINAL_PRICE)}</td>
      </tr>
    `;
  });

  const serviceDiscountOnly = (examination.exM_TOTAL_DISCOUNT || 0) - (globalDiscountValue || 0);
  htmlContent += `
        </tbody>
      </table>

      <div class="summary-container">
        <div class="summary-box">
          <div class="summary-line">
            <span>Tổng chưa giảm:</span>
            <span>${formatMoney(totalRawBeforeDiscount)} đ</span>
          </div>
         <div class="summary-line">
            <span>Tổng giá giảm (dịch vụ):</span>
            <span style="color: #dc2626;">- ${formatMoney(serviceDiscountOnly)} đ</span>
          </div>
          <div class="summary-line">
            <span>Giảm thêm:</span>
            <span style="color: #ea580c; font-weight: bold;">- ${formatMoney(globalDiscountValue || 0)} đ</span>
          </div>
          <div class="summary-line grand-total">
            <span>TỔNG HOÁ ĐƠN:</span>
            <span style="color: #4f46e5;">${formatMoney(examination.exM_FINAL_AMOUNT)} đ</span>
          </div>
        </div>
      </div>

      <div class="print-footer-signatures-two-cols">
          <div class="sig-col">
              <span class="sig-title">Người lập phiếu</span>
              <span class="sig-sub">(Ký số điện tử)</span>

              <div class="digital-signature-box">
                  <div class="sig-content">
                      <div class="sig-valid-text">Signature Valid</div>
                      <div class="sig-info-line">Ký bởi: CÔNG TY TNHH PHÒNG KHÁM CHUYÊN KHOA RĂNG HÀM MẶT THIÊN PHÚC</div>
                      <div class="sig-info-line">Ký ngày: ${todayStr}</div>
                  </div>
                  
                  <div class="sig-status">
                      <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <path d="M9 16.2L4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4L9 16.2z" fill="#10b981"/>
                      </svg>
                  </div>
              </div>
          </div>

          <div class="sig-col">
              <span class="sig-title">Bệnh nhân / Khách hàng</span>
              <p class="sig-sub">(Ký, họ tên)</p>
              <div class="customer-sig-zone"></div>
              <span class="fw-bold text-dark small">
                  ${patientInfo.cuS_NAME || ''}
              </span>
          </div>
      </div>

    </body>
    </html>
  `;

  // 3. Đẩy nội dung vào iframe và kích hoạt lệnh in
  doc.open();
  doc.write(htmlContent);
  doc.close();

  setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
  }, 250);
}

